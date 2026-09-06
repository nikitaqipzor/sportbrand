package postgres

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"

	"athletica.ai/api/internal/ids"
	"athletica.ai/api/internal/store"
)

// Домен «Профиль и цели» поверх PostgreSQL.
//
// Свод правил тот же, что у остальных адаптеров: владелец — всегда отдельный
// аргумент, чужая строка неотличима от несуществующей, а инварианты («одна
// цель в силе», «два вида спорта не делят ранг») держит база, а не проверка в
// Go. Сложение частичного обновления живёт в store.ProfilePatch.Apply — общее
// с in-memory реализацией, чтобы две реализации не разошлись в том, что
// значит PATCH.

const profileColumns = `user_id, display_name, birth_date, birth_year, sex,
	height_cm, weight_kg, timezone, units, created_at, updated_at`

func scanProfile(row pgx.Row) (store.Profile, error) {
	var (
		p         store.Profile
		birthDate *time.Time
		birthYear *int32
		sex       *string
		height    *float64
		weight    *float64
	)
	err := row.Scan(&p.UserID, &p.DisplayName, &birthDate, &birthYear, &sex,
		&height, &weight, &p.Timezone, &p.Units, &p.CreatedAt, &p.UpdatedAt)
	if err != nil {
		return store.Profile{}, err
	}
	p.BirthDate = birthDate
	if birthYear != nil {
		year := int(*birthYear)
		p.BirthYear = &year
	}
	if sex != nil {
		p.Sex = *sex
	}
	p.HeightCm = height
	p.WeightKg = weight
	return p, nil
}

// nullableSex превращает «вопрос не задавали» в NULL, сохраняя при этом
// prefer_not_to_say — это данный ответ, а не его отсутствие.
func nullableSex(sex string) any {
	if sex == "" {
		return nil
	}
	return sex
}

func (s *Store) Profile(ctx context.Context, userID string) (store.Profile, error) {
	if !ids.IsUUID(userID) {
		return store.Profile{}, store.ErrNotFound
	}
	const q = `SELECT ` + profileColumns + ` FROM user_profile WHERE user_id = $1`
	profile, err := scanProfile(s.pool.QueryRow(ctx, q, userID))
	switch {
	case errors.Is(err, pgx.ErrNoRows):
		return store.Profile{}, store.ErrNotFound
	case err != nil:
		return store.Profile{}, fmt.Errorf("postgres: load profile: %w", err)
	}
	return profile, nil
}

func (s *Store) UpdateProfile(ctx context.Context, userID string, patch store.ProfilePatch) (store.Profile, error) {
	if !ids.IsUUID(userID) {
		return store.Profile{}, store.ErrNotFound
	}
	if patch.At.IsZero() {
		patch.At = time.Now().UTC()
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return store.Profile{}, fmt.Errorf("postgres: begin profile update: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	// Карточка заводится при первом обращении, поэтому отсутствие строки — это
	// пустой профиль, а не ошибка.
	current, err := scanProfile(tx.QueryRow(ctx, `SELECT `+profileColumns+` FROM user_profile WHERE user_id = $1 FOR UPDATE`, userID))
	switch {
	case errors.Is(err, pgx.ErrNoRows):
		current = store.Profile{UserID: userID, Units: store.UnitsMetric, CreatedAt: patch.At, UpdatedAt: patch.At}
	case err != nil:
		return store.Profile{}, fmt.Errorf("postgres: load profile for update: %w", err)
	}

	next := patch.Apply(current)
	if !store.ProfileValuesOK(next) {
		return store.Profile{}, store.ErrInvalidValue
	}

	const upsert = `
		INSERT INTO user_profile (` + profileColumns + `)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
		ON CONFLICT (user_id) DO UPDATE SET
			display_name = EXCLUDED.display_name,
			birth_date   = EXCLUDED.birth_date,
			birth_year   = EXCLUDED.birth_year,
			sex          = EXCLUDED.sex,
			height_cm    = EXCLUDED.height_cm,
			weight_kg    = EXCLUDED.weight_kg,
			timezone     = EXCLUDED.timezone,
			units        = EXCLUDED.units,
			updated_at   = EXCLUDED.updated_at
		RETURNING ` + profileColumns

	stored, err := scanProfile(tx.QueryRow(ctx, upsert,
		userID, next.DisplayName, next.BirthDate, next.BirthYear, nullableSex(next.Sex),
		next.HeightCm, next.WeightKg, next.Timezone, next.Units, next.CreatedAt, next.UpdatedAt))
	switch {
	case isCode(err, codeForeignKeyViolation):
		// Профиля без пользователя не существует.
		return store.Profile{}, store.ErrNotFound
	case isCode(err, codeCheckViolation):
		return store.Profile{}, store.ErrInvalidValue
	case err != nil:
		return store.Profile{}, fmt.Errorf("postgres: upsert profile: %w", err)
	}
	if err := tx.Commit(ctx); err != nil {
		return store.Profile{}, fmt.Errorf("postgres: commit profile update: %w", err)
	}
	return stored, nil
}

const goalColumns = `id, user_id, goal_code, started_at, ended_at`

func scanGoal(row pgx.Row) (store.Goal, error) {
	var g store.Goal
	if err := row.Scan(&g.ID, &g.UserID, &g.Code, &g.StartedAt, &g.EndedAt); err != nil {
		return store.Goal{}, err
	}
	return g, nil
}

// SetUserGoal закрывает действующую цель и открывает новую.
//
// Запрос той же цели, что уже в силе, — не ошибка и не вторая строка: цель не
// менялась, история не должна об этом узнать. changed=false как раз про это.
func (s *Store) SetUserGoal(ctx context.Context, userID, code string, at time.Time) (store.Goal, bool, error) {
	if !ids.IsUUID(userID) {
		return store.Goal{}, false, store.ErrNotFound
	}
	if at.IsZero() {
		at = time.Now().UTC()
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return store.Goal{}, false, fmt.Errorf("postgres: begin goal change: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	current, err := scanGoal(tx.QueryRow(ctx,
		`SELECT `+goalColumns+` FROM user_goal WHERE user_id = $1 AND ended_at IS NULL FOR UPDATE`, userID))
	switch {
	case err == nil && current.Code == code:
		return current, false, nil
	case err != nil && !errors.Is(err, pgx.ErrNoRows):
		return store.Goal{}, false, fmt.Errorf("postgres: load goal in force: %w", err)
	}

	if err == nil {
		if _, err := tx.Exec(ctx, `UPDATE user_goal SET ended_at = $2 WHERE id = $1`, current.ID, at); err != nil {
			return store.Goal{}, false, fmt.Errorf("postgres: close goal: %w", err)
		}
	}

	opened, err := scanGoal(tx.QueryRow(ctx,
		`INSERT INTO user_goal (id, user_id, goal_code, started_at) VALUES ($1, $2, $3, $4) RETURNING `+goalColumns,
		ids.NewUUID(), userID, code, at))
	switch {
	case isCode(err, codeForeignKeyViolation):
		// Либо нет такого пользователя, либо кода нет в справочнике.
		return store.Goal{}, false, store.ErrUnknownCode
	case err != nil:
		return store.Goal{}, false, fmt.Errorf("postgres: open goal: %w", err)
	}
	if err := tx.Commit(ctx); err != nil {
		return store.Goal{}, false, fmt.Errorf("postgres: commit goal change: %w", err)
	}
	return opened, true, nil
}

func (s *Store) CurrentUserGoal(ctx context.Context, userID string) (store.Goal, error) {
	if !ids.IsUUID(userID) {
		return store.Goal{}, store.ErrNotFound
	}
	goal, err := scanGoal(s.pool.QueryRow(ctx,
		`SELECT `+goalColumns+` FROM user_goal WHERE user_id = $1 AND ended_at IS NULL`, userID))
	switch {
	case errors.Is(err, pgx.ErrNoRows):
		return store.Goal{}, store.ErrNotFound
	case err != nil:
		return store.Goal{}, fmt.Errorf("postgres: load current goal: %w", err)
	}
	return goal, nil
}

func (s *Store) UserGoalHistory(ctx context.Context, userID string, limit int) ([]store.Goal, error) {
	if !ids.IsUUID(userID) {
		return []store.Goal{}, nil
	}
	// limit <= 0 означает «вся история» — ровно как в in-memory реализации.
	// Разойтись здесь значило бы отдавать разные ответы на один запрос в
	// зависимости от хранилища.
	query := `SELECT ` + goalColumns + ` FROM user_goal WHERE user_id = $1 ORDER BY started_at DESC, id DESC`
	args := []any{userID}
	if limit > 0 {
		query += ` LIMIT $2`
		args = append(args, limit)
	}
	rows, err := s.pool.Query(ctx, query, args...)
	if err != nil {
		return nil, fmt.Errorf("postgres: goal history: %w", err)
	}
	defer rows.Close()

	out := []store.Goal{}
	for rows.Next() {
		goal, err := scanGoal(rows)
		if err != nil {
			return nil, fmt.Errorf("postgres: scan goal: %w", err)
		}
		out = append(out, goal)
	}
	return out, rows.Err()
}

func (s *Store) UserSports(ctx context.Context, userID string) ([]store.UserSport, error) {
	if !ids.IsUUID(userID) {
		return []store.UserSport{}, nil
	}
	rows, err := s.pool.Query(ctx,
		`SELECT user_id, sport_code, priority, created_at FROM user_sport WHERE user_id = $1`, userID)
	if err != nil {
		return nil, fmt.Errorf("postgres: list sports: %w", err)
	}
	defer rows.Close()

	out := []store.UserSport{}
	for rows.Next() {
		var sport store.UserSport
		if err := rows.Scan(&sport.UserID, &sport.Code, &sport.Priority, &sport.CreatedAt); err != nil {
			return nil, fmt.Errorf("postgres: scan sport: %w", err)
		}
		out = append(out, sport)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	store.SortUserSports(out)
	return out, nil
}

// ReplaceUserSports переписывает список целиком: экран показывает
// упорядоченный набор, и «добавить один» без перестановки остальных не бывает.
// Замена идёт одной транзакцией, поэтому промежуточное состояние с половиной
// списка не наблюдается.
func (s *Store) ReplaceUserSports(ctx context.Context, userID string, sports []store.UserSport, at time.Time) ([]store.UserSport, error) {
	if !ids.IsUUID(userID) {
		return nil, store.ErrNotFound
	}
	if len(sports) > store.MaxUserSports {
		return nil, store.ErrInvalidValue
	}
	if at.IsZero() {
		at = time.Now().UTC()
	}

	seen := map[string]bool{}
	ranks := map[int]bool{}
	for _, sport := range sports {
		if sport.Priority < 1 || sport.Priority > store.MaxUserSports {
			return nil, store.ErrInvalidValue
		}
		if seen[sport.Code] || ranks[sport.Priority] {
			return nil, store.ErrInvalidValue
		}
		seen[sport.Code] = true
		ranks[sport.Priority] = true
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, fmt.Errorf("postgres: begin sports replace: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	if _, err := tx.Exec(ctx, `DELETE FROM user_sport WHERE user_id = $1`, userID); err != nil {
		return nil, fmt.Errorf("postgres: clear sports: %w", err)
	}
	for _, sport := range sports {
		_, err := tx.Exec(ctx,
			`INSERT INTO user_sport (user_id, sport_code, priority, created_at) VALUES ($1, $2, $3, $4)`,
			userID, sport.Code, sport.Priority, at)
		switch {
		case isCode(err, codeForeignKeyViolation):
			return nil, store.ErrUnknownCode
		case isCode(err, codeCheckViolation), isCode(err, codeUniqueViolation):
			return nil, store.ErrInvalidValue
		case err != nil:
			return nil, fmt.Errorf("postgres: insert sport: %w", err)
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, fmt.Errorf("postgres: commit sports replace: %w", err)
	}
	return s.UserSports(ctx, userID)
}

const restrictionColumns = `id, user_id, body_kind, body_code, side, severity, note, created_at, updated_at, resolved_at`

func scanRestriction(row pgx.Row) (store.UserRestriction, error) {
	var r store.UserRestriction
	err := row.Scan(&r.ID, &r.UserID, &r.BodyKind, &r.BodyCode, &r.Side,
		&r.Severity, &r.Note, &r.CreatedAt, &r.UpdatedAt, &r.ResolvedAt)
	if err != nil {
		return store.UserRestriction{}, err
	}
	return r, nil
}

func (s *Store) UserRestrictions(ctx context.Context, userID string) ([]store.UserRestriction, error) {
	if !ids.IsUUID(userID) {
		return []store.UserRestriction{}, nil
	}
	rows, err := s.pool.Query(ctx, `SELECT `+restrictionColumns+` FROM user_restriction WHERE user_id = $1`, userID)
	if err != nil {
		return nil, fmt.Errorf("postgres: list restrictions: %w", err)
	}
	defer rows.Close()

	out := []store.UserRestriction{}
	for rows.Next() {
		restriction, err := scanRestriction(rows)
		if err != nil {
			return nil, fmt.Errorf("postgres: scan restriction: %w", err)
		}
		out = append(out, restriction)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	store.SortRestrictions(out)
	return out, nil
}

func (s *Store) AddUserRestriction(ctx context.Context, in store.UserRestriction) (store.UserRestriction, error) {
	if !ids.IsUUID(in.UserID) {
		return store.UserRestriction{}, store.ErrNotFound
	}
	if in.Side == "" {
		in.Side = store.SideUnspecified
	}
	if !store.RestrictionValuesOK(in) {
		return store.UserRestriction{}, store.ErrInvalidValue
	}
	if in.ID == "" {
		in.ID = ids.NewUUID()
	}
	if in.CreatedAt.IsZero() {
		in.CreatedAt = time.Now().UTC()
	}
	if in.UpdatedAt.IsZero() {
		in.UpdatedAt = in.CreatedAt
	}

	stored, err := scanRestriction(s.pool.QueryRow(ctx,
		`INSERT INTO user_restriction (id, user_id, body_kind, body_code, side, severity, note, created_at, updated_at, resolved_at)
		 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING `+restrictionColumns,
		in.ID, in.UserID, in.BodyKind, in.BodyCode, in.Side, in.Severity, in.Note, in.CreatedAt, in.UpdatedAt, in.ResolvedAt))
	switch {
	case isCode(err, codeForeignKeyViolation):
		// Нет такого пользователя либо кода части тела нет в справочнике.
		return store.UserRestriction{}, store.ErrUnknownCode
	case isCode(err, codeCheckViolation):
		return store.UserRestriction{}, store.ErrInvalidValue
	case err != nil:
		return store.UserRestriction{}, fmt.Errorf("postgres: insert restriction: %w", err)
	}
	return stored, nil
}

// UpdateUserRestriction меняет или закрывает ограничение владельца.
//
// Строка не удаляется никогда: план, построенный месяц назад, строился с её
// учётом. Закрытие — это resolved_at, а не DELETE.
func (s *Store) UpdateUserRestriction(ctx context.Context, in store.RestrictionPatch) (store.UserRestriction, error) {
	if !ids.IsUUID(in.UserID) || !ids.IsUUID(in.ID) {
		return store.UserRestriction{}, store.ErrNotFound
	}
	if in.At.IsZero() {
		in.At = time.Now().UTC()
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return store.UserRestriction{}, fmt.Errorf("postgres: begin restriction update: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	// Владелец в условии: чужая строка неотличима от несуществующей.
	current, err := scanRestriction(tx.QueryRow(ctx,
		`SELECT `+restrictionColumns+` FROM user_restriction WHERE id = $1 AND user_id = $2 FOR UPDATE`, in.ID, in.UserID))
	switch {
	case errors.Is(err, pgx.ErrNoRows):
		return store.UserRestriction{}, store.ErrNotFound
	case err != nil:
		return store.UserRestriction{}, fmt.Errorf("postgres: load restriction: %w", err)
	}

	next := in.Apply(current)
	if !store.RestrictionValuesOK(next) {
		return store.UserRestriction{}, store.ErrInvalidValue
	}

	stored, err := scanRestriction(tx.QueryRow(ctx,
		`UPDATE user_restriction SET side = $3, severity = $4, note = $5, updated_at = $6, resolved_at = $7
		 WHERE id = $1 AND user_id = $2 RETURNING `+restrictionColumns,
		in.ID, in.UserID, next.Side, next.Severity, next.Note, next.UpdatedAt, next.ResolvedAt))
	switch {
	case isCode(err, codeCheckViolation):
		return store.UserRestriction{}, store.ErrInvalidValue
	case err != nil:
		return store.UserRestriction{}, fmt.Errorf("postgres: update restriction: %w", err)
	}
	if err := tx.Commit(ctx); err != nil {
		return store.UserRestriction{}, fmt.Errorf("postgres: commit restriction update: %w", err)
	}
	return stored, nil
}
