package postgres

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"

	"athletica.ai/api/internal/ids"
	"athletica.ai/api/internal/store"
)

// Чек-ин восстановления поверх PostgreSQL.
//
// Ни балла, ни полосы в таблице нет: хранятся только ответы. Правило то же,
// что и у остального домена — считать значит считать сейчас, а не помнить
// вчерашний результат вчерашней формулы.

const checkInColumns = `id, user_id, checkin_date, sleep_hours, sleep_quality,
	energy, stress, soreness, note, created_at, updated_at`

func scanCheckIn(row pgx.Row) (store.RecoveryCheckIn, error) {
	var c store.RecoveryCheckIn
	err := row.Scan(&c.ID, &c.UserID, &c.Date, &c.SleepHours, &c.SleepQuality,
		&c.Energy, &c.Stress, &c.Soreness, &c.Note, &c.CreatedAt, &c.UpdatedAt)
	if err != nil {
		return store.RecoveryCheckIn{}, err
	}
	c.Date = c.Date.UTC()
	return c, nil
}

// SaveRecoveryCheckIn records or corrects one morning.
//
// The upsert keys on the unique index, so "answered twice" is decided by the
// database rather than by a read-then-write in Go that two requests could
// interleave. xmax = 0 is PostgreSQL's own answer to "was this row inserted or
// updated" — asking the row itself is exact, while comparing timestamps is a
// guess.
func (s *Store) SaveRecoveryCheckIn(ctx context.Context, in store.RecoveryCheckIn) (store.RecoveryCheckIn, bool, error) {
	if !store.ValidCheckIn(in) {
		return store.RecoveryCheckIn{}, false, store.ErrInvalidValue
	}
	if in.ID == "" {
		in.ID = ids.NewUUID()
	}
	day := in.Date.UTC().Format("2006-01-02")

	const q = `INSERT INTO recovery_checkin (id, user_id, checkin_date, sleep_hours,
	               sleep_quality, energy, stress, soreness, note)
	           VALUES ($1, $2, $3::date, $4, $5, $6, $7, $8, $9)
	           ON CONFLICT (user_id, checkin_date) DO UPDATE SET
	               sleep_hours   = EXCLUDED.sleep_hours,
	               sleep_quality = EXCLUDED.sleep_quality,
	               energy        = EXCLUDED.energy,
	               stress        = EXCLUDED.stress,
	               soreness      = EXCLUDED.soreness,
	               note          = EXCLUDED.note,
	               updated_at    = now()
	           RETURNING ` + checkInColumns + `, (xmax = 0) AS inserted`

	var (
		c        store.RecoveryCheckIn
		inserted bool
	)
	err := s.pool.QueryRow(ctx, q, in.ID, in.UserID, day, in.SleepHours,
		in.SleepQuality, in.Energy, in.Stress, in.Soreness, in.Note).
		Scan(&c.ID, &c.UserID, &c.Date, &c.SleepHours, &c.SleepQuality,
			&c.Energy, &c.Stress, &c.Soreness, &c.Note, &c.CreatedAt, &c.UpdatedAt, &inserted)
	switch {
	case isCode(err, codeForeignKeyViolation):
		// Такого пользователя нет — тот же ответ, что и у остального домена.
		return store.RecoveryCheckIn{}, false, store.ErrNotFound
	case isCode(err, codeCheckViolation):
		return store.RecoveryCheckIn{}, false, store.ErrInvalidValue
	case err != nil:
		return store.RecoveryCheckIn{}, false, err
	}
	c.Date = c.Date.UTC()
	return c, inserted, nil
}

// RecoveryCheckInOn returns one local day.
func (s *Store) RecoveryCheckInOn(ctx context.Context, userID string, date time.Time) (store.RecoveryCheckIn, error) {
	const q = `SELECT ` + checkInColumns + `
	           FROM recovery_checkin WHERE user_id = $1 AND checkin_date = $2::date`
	c, err := scanCheckIn(s.pool.QueryRow(ctx, q, userID, date.UTC().Format("2006-01-02")))
	if errors.Is(err, pgx.ErrNoRows) {
		return store.RecoveryCheckIn{}, store.ErrNotFound
	}
	return c, err
}

// RecentRecoveryCheckIns returns the caller's mornings, newest first. A limit
// of zero or less means the whole history, matching the memory store.
func (s *Store) RecentRecoveryCheckIns(ctx context.Context, userID string, limit int) ([]store.RecoveryCheckIn, error) {
	q := `SELECT ` + checkInColumns + `
	      FROM recovery_checkin WHERE user_id = $1
	      ORDER BY checkin_date DESC`
	args := []any{userID}
	if limit > 0 {
		q += ` LIMIT $2`
		args = append(args, limit)
	}

	rows, err := s.pool.Query(ctx, q, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := make([]store.RecoveryCheckIn, 0, 8)
	for rows.Next() {
		c, err := scanCheckIn(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, c)
	}
	return out, rows.Err()
}
