package postgres

import (
	"context"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"

	"athletica.ai/api/internal/ids"
	"athletica.ai/api/internal/store"
)

// Тренировки вне зала поверх PostgreSQL.

const sportSessionColumns = `id, user_id, sport_code, session_date, duration_min,
	effort, distance_m, pool_length_m, shots_made, shots_attempted, note, created_at, updated_at`

func scanSportSession(row pgx.Row) (store.SportSession, error) {
	var s store.SportSession
	err := row.Scan(&s.ID, &s.UserID, &s.SportCode, &s.Date, &s.DurationMin,
		&s.Effort, &s.DistanceM, &s.PoolLengthM, &s.ShotsMade, &s.ShotsAttempted,
		&s.Note, &s.CreatedAt, &s.UpdatedAt)
	if err != nil {
		return store.SportSession{}, err
	}
	s.Date = s.Date.UTC()
	return s, nil
}

// CreateSportSession records one session, idempotently by client-generated id.
//
// The insert is the same shape as the workout write: ON CONFLICT DO NOTHING and
// then a read, so a repeat of a request whose answer never arrived returns the
// stored row rather than a second session. A session can be logged at the
// poolside with no signal, and the retry must be safe.
func (s *Store) CreateSportSession(ctx context.Context, in store.SportSession) (store.SportSession, bool, error) {
	if !ids.IsUUID(in.UserID) {
		return store.SportSession{}, false, store.ErrNotFound
	}
	if in.ID == "" || !store.ValidSportSession(in) {
		return store.SportSession{}, false, store.ErrInvalidValue
	}
	if in.CreatedAt.IsZero() {
		in.CreatedAt = time.Now()
	}
	day := in.Date.UTC().Format("2006-01-02")

	const insert = `INSERT INTO sport_session (id, user_id, sport_code, session_date,
	                    duration_min, effort, distance_m, pool_length_m,
	                    shots_made, shots_attempted, note, created_at, updated_at)
	                VALUES ($1, $2, $3, $4::date, $5, $6, $7, $8, $9, $10, $11, $12, $12)
	                ON CONFLICT (id) DO NOTHING
	                RETURNING ` + sportSessionColumns

	saved, err := scanSportSession(s.pool.QueryRow(ctx, insert, in.ID, in.UserID, in.SportCode, day,
		in.DurationMin, in.Effort, in.DistanceM, in.PoolLengthM,
		in.ShotsMade, in.ShotsAttempted, in.Note, in.CreatedAt.UTC()))
	switch {
	case err == nil:
		return saved, true, nil
	case isCode(err, codeForeignKeyViolation):
		// Либо пользователя нет, либо вида спорта нет в словаре. Первое —
		// ErrNotFound, второе — ErrUnknownCode; различаем по тому, какой
		// внешний ключ нарушен.
		return store.SportSession{}, false, sportForeignKeyError(err)
	case isCode(err, codeCheckViolation):
		return store.SportSession{}, false, store.ErrInvalidValue
	case err != pgx.ErrNoRows:
		return store.SportSession{}, false, fmt.Errorf("postgres: insert sport session: %w", err)
	}

	// Строка уже существовала: возвращаем сохранённую в области владельца.
	const read = `SELECT ` + sportSessionColumns + ` FROM sport_session WHERE id = $1 AND user_id = $2`
	existing, err := scanSportSession(s.pool.QueryRow(ctx, read, in.ID, in.UserID))
	if err == pgx.ErrNoRows {
		// Идентификатор занят чужой записью — тот же ответ, что и у
		// несуществующей: угадав UUID, нельзя узнать о её существовании.
		return store.SportSession{}, false, store.ErrNotFound
	}
	if err != nil {
		return store.SportSession{}, false, fmt.Errorf("postgres: read sport session: %w", err)
	}
	return existing, false, nil
}

func sportForeignKeyError(err error) error {
	// Ключ на словарь называется sport_session_sport_kind_sport_code_fkey;
	// на пользователя — sport_session_user_id_fkey.
	if pgErrConstraint(err) == "sport_session_user_id_fkey" {
		return store.ErrNotFound
	}
	return store.ErrUnknownCode
}

// ListSportSessions returns the caller's sessions, newest first.
func (s *Store) ListSportSessions(ctx context.Context, userID string, filter store.SportSessionFilter) ([]store.SportSession, error) {
	if !ids.IsUUID(userID) {
		return []store.SportSession{}, nil
	}

	query := `SELECT ` + sportSessionColumns + ` FROM sport_session WHERE user_id = $1`
	args := []any{userID}
	if filter.SportCode != "" {
		args = append(args, filter.SportCode)
		query += fmt.Sprintf(" AND sport_code = $%d", len(args))
	}
	if filter.From != nil {
		args = append(args, filter.From.UTC().Format("2006-01-02"))
		query += fmt.Sprintf(" AND session_date >= $%d::date", len(args))
	}
	if filter.To != nil {
		args = append(args, filter.To.UTC().Format("2006-01-02"))
		query += fmt.Sprintf(" AND session_date < $%d::date", len(args))
	}
	query += " ORDER BY session_date DESC, created_at DESC"
	if filter.Limit > 0 {
		args = append(args, filter.Limit)
		query += fmt.Sprintf(" LIMIT $%d", len(args))
	}

	rows, err := s.pool.Query(ctx, query, args...)
	if err != nil {
		return nil, fmt.Errorf("postgres: list sport sessions: %w", err)
	}
	defer rows.Close()

	out := make([]store.SportSession, 0, 8)
	for rows.Next() {
		session, err := scanSportSession(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, session)
	}
	return out, rows.Err()
}

// SportTotals sums the caller's sessions per sport over a window.
func (s *Store) SportTotals(ctx context.Context, userID string, from, to time.Time) ([]store.SportTotal, error) {
	if !ids.IsUUID(userID) {
		return []store.SportTotal{}, nil
	}

	// Суммирование делает база: тянуть все занятия в Go, чтобы сложить их
	// там, значит платить памятью за то, что SQL умеет сам.
	const q = `SELECT sport_code,
	                  count(*)                                        AS sessions,
	                  coalesce(sum(duration_min), 0)                  AS minutes,
	                  coalesce(sum(distance_m), 0)                    AS distance_m,
	                  count(distance_m)                               AS with_distance,
	                  coalesce(sum(shots_made), 0)                    AS shots_made,
	                  coalesce(sum(shots_attempted), 0)               AS shots_attempted
	           FROM sport_session
	           WHERE user_id = $1 AND session_date >= $2::date AND session_date < $3::date
	           GROUP BY sport_code
	           ORDER BY sport_code`

	rows, err := s.pool.Query(ctx, q, userID,
		from.UTC().Format("2006-01-02"), to.UTC().Format("2006-01-02"))
	if err != nil {
		return nil, fmt.Errorf("postgres: sport totals: %w", err)
	}
	defer rows.Close()

	out := make([]store.SportTotal, 0, 4)
	for rows.Next() {
		var total store.SportTotal
		if err := rows.Scan(&total.SportCode, &total.Sessions, &total.Minutes,
			&total.DistanceM, &total.WithDistance, &total.ShotsMade, &total.ShotsAttempted); err != nil {
			return nil, fmt.Errorf("postgres: scan sport total: %w", err)
		}
		out = append(out, total)
	}
	return out, rows.Err()
}
