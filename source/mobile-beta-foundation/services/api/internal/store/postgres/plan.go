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

// Программа тренировок поверх PostgreSQL.
//
// План приземляется целиком или никак: и создание, и правка дня идут одной
// транзакцией. Наполовину записанная неделя — это неделя, по которой кто-то
// начнёт тренировку.

// ActivePlan reads the plan in force with its days and exercises.
//
// Three queries in one transaction rather than one join: a join would repeat
// the plan row for every exercise, and assembling it back is more code than
// reading three flat lists. The transaction is what makes the three consistent
// with each other — without it a concurrent day replacement could be observed
// half applied.
func (s *Store) ActivePlan(ctx context.Context, userID string) (store.TrainingPlan, error) {
	if !ids.IsUUID(userID) {
		return store.TrainingPlan{}, store.ErrNotFound
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return store.TrainingPlan{}, fmt.Errorf("postgres: begin plan read: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	const planQuery = `SELECT id, user_id, name, origin, created_at, updated_at, archived_at
	                   FROM training_plan WHERE user_id = $1 AND archived_at IS NULL`
	var plan store.TrainingPlan
	err = tx.QueryRow(ctx, planQuery, userID).Scan(&plan.ID, &plan.UserID, &plan.Name,
		&plan.Origin, &plan.CreatedAt, &plan.UpdatedAt, &plan.ArchivedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return store.TrainingPlan{}, store.ErrNotFound
	}
	if err != nil {
		return store.TrainingPlan{}, fmt.Errorf("postgres: read plan: %w", err)
	}

	days, err := readPlanDays(ctx, tx, plan.ID)
	if err != nil {
		return store.TrainingPlan{}, err
	}
	plan.Days = days
	if err := tx.Commit(ctx); err != nil {
		return store.TrainingPlan{}, fmt.Errorf("postgres: commit plan read: %w", err)
	}
	return plan, nil
}

func readPlanDays(ctx context.Context, tx pgx.Tx, planID string) ([]store.PlanDay, error) {
	// NULL в sport_code — это день отдыха. Наружу домен отдаёт его как
	// PlanKindRest, чтобы обе реализации хранилища говорили одинаково.
	const dayQuery = `SELECT id, plan_id, weekday, sport_code, title
	                  FROM plan_day WHERE plan_id = $1 ORDER BY weekday`
	rows, err := tx.Query(ctx, dayQuery, planID)
	if err != nil {
		return nil, fmt.Errorf("postgres: read plan days: %w", err)
	}
	days := make([]store.PlanDay, 0, 7)
	byID := map[string]int{}
	for rows.Next() {
		var (
			day  store.PlanDay
			kind *string
		)
		if err := rows.Scan(&day.ID, &day.PlanID, &day.Weekday, &kind, &day.Title); err != nil {
			rows.Close()
			return nil, fmt.Errorf("postgres: scan plan day: %w", err)
		}
		day.Kind = store.PlanKindRest
		if kind != nil {
			day.Kind = *kind
		}
		day.Exercises = []store.PlanExercise{}
		byID[day.ID] = len(days)
		days = append(days, day)
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("postgres: read plan days: %w", err)
	}
	if len(days) == 0 {
		return days, nil
	}

	const exerciseQuery = `SELECT e.id, e.plan_day_id, e.exercise_id, e.position,
	                              e.target_sets, e.rep_min, e.rep_max, e.note
	                       FROM plan_exercise e
	                       JOIN plan_day d ON d.id = e.plan_day_id
	                       WHERE d.plan_id = $1
	                       ORDER BY d.weekday, e.position`
	exerciseRows, err := tx.Query(ctx, exerciseQuery, planID)
	if err != nil {
		return nil, fmt.Errorf("postgres: read plan exercises: %w", err)
	}
	defer exerciseRows.Close()
	for exerciseRows.Next() {
		var exercise store.PlanExercise
		if err := exerciseRows.Scan(&exercise.ID, &exercise.PlanDayID, &exercise.ExerciseID,
			&exercise.Position, &exercise.TargetSets, &exercise.RepMin, &exercise.RepMax, &exercise.Note); err != nil {
			return nil, fmt.Errorf("postgres: scan plan exercise: %w", err)
		}
		if index, ok := byID[exercise.PlanDayID]; ok {
			days[index].Exercises = append(days[index].Exercises, exercise)
		}
	}
	return days, exerciseRows.Err()
}

// CreatePlan archives the plan in force and stores a new one, whole.
func (s *Store) CreatePlan(ctx context.Context, userID, name, origin string, days []store.PlanDayInput, at time.Time) (store.TrainingPlan, error) {
	if !ids.IsUUID(userID) {
		return store.TrainingPlan{}, store.ErrNotFound
	}
	if len([]rune(name)) > store.MaxPlanNameLen {
		return store.TrainingPlan{}, store.ErrInvalidValue
	}
	if origin != store.PlanOriginTemplate && origin != store.PlanOriginCustom {
		return store.TrainingPlan{}, store.ErrInvalidValue
	}
	seen := map[int]bool{}
	for _, day := range days {
		if !store.ValidPlanDay(day) || seen[day.Weekday] {
			return store.TrainingPlan{}, store.ErrInvalidValue
		}
		seen[day.Weekday] = true
	}
	if at.IsZero() {
		at = time.Now()
	}
	at = at.UTC()

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return store.TrainingPlan{}, fmt.Errorf("postgres: begin plan create: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	// Прошлый план закрывается в той же транзакции: частичный уникальный
	// индекс не позволил бы двум действующим планам сосуществовать даже на
	// мгновение, и это правильно.
	if _, err := tx.Exec(ctx,
		`UPDATE training_plan SET archived_at = $2, updated_at = $2
		 WHERE user_id = $1 AND archived_at IS NULL`, userID, at); err != nil {
		return store.TrainingPlan{}, fmt.Errorf("postgres: archive previous plan: %w", err)
	}

	planID := ids.NewUUID()
	_, err = tx.Exec(ctx,
		`INSERT INTO training_plan (id, user_id, name, origin, created_at, updated_at)
		 VALUES ($1, $2, $3, $4, $5, $5)`, planID, userID, name, origin, at)
	switch {
	case isCode(err, codeForeignKeyViolation):
		return store.TrainingPlan{}, store.ErrNotFound
	case isCode(err, codeCheckViolation):
		return store.TrainingPlan{}, store.ErrInvalidValue
	case err != nil:
		return store.TrainingPlan{}, fmt.Errorf("postgres: insert plan: %w", err)
	}

	for _, day := range days {
		if err := insertPlanDay(ctx, tx, planID, day, at); err != nil {
			return store.TrainingPlan{}, err
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return store.TrainingPlan{}, fmt.Errorf("postgres: commit plan create: %w", err)
	}
	return s.ActivePlan(ctx, userID)
}

func insertPlanDay(ctx context.Context, tx pgx.Tx, planID string, in store.PlanDayInput, at time.Time) error {
	dayID := ids.NewUUID()
	// День отдыха уезжает как NULL: строка есть, вида активности нет.
	var sportCode *string
	if in.Kind != store.PlanKindRest {
		kind := in.Kind
		sportCode = &kind
	}
	_, err := tx.Exec(ctx,
		`INSERT INTO plan_day (id, plan_id, weekday, sport_code, title, created_at, updated_at)
		 VALUES ($1, $2, $3, $4, $5, $6, $6)`, dayID, planID, in.Weekday, sportCode, in.Title, at)
	switch {
	case isCode(err, codeForeignKeyViolation):
		// Такого вида активности нет в словаре.
		return store.ErrUnknownCode
	case isCode(err, codeCheckViolation), isCode(err, codeUniqueViolation):
		return store.ErrInvalidValue
	case err != nil:
		return fmt.Errorf("postgres: insert plan day: %w", err)
	}
	return insertPlanExercises(ctx, tx, dayID, in, at)
}

func insertPlanExercises(ctx context.Context, tx pgx.Tx, dayID string, in store.PlanDayInput, at time.Time) error {
	for i, exercise := range in.Exercises {
		_, err := tx.Exec(ctx,
			`INSERT INTO plan_exercise (id, plan_day_id, exercise_id, position,
			     target_sets, rep_min, rep_max, note, created_at)
			 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
			ids.NewUUID(), dayID, exercise.ExerciseID, i+1,
			exercise.TargetSets, exercise.RepMin, exercise.RepMax, exercise.Note, at)
		switch {
		case isCode(err, codeForeignKeyViolation):
			// Упражнения нет в каталоге: план, называющий несуществующее
			// упражнение, не смог бы стать тренировкой.
			return store.ErrUnknownCode
		case isCode(err, codeCheckViolation), isCode(err, codeUniqueViolation):
			return store.ErrInvalidValue
		case err != nil:
			return fmt.Errorf("postgres: insert plan exercise: %w", err)
		}
	}
	return nil
}

// ReplacePlanDay rewrites one day of the plan in force.
func (s *Store) ReplacePlanDay(ctx context.Context, userID, planID string, in store.PlanDayInput, at time.Time) (store.PlanDay, error) {
	if !ids.IsUUID(userID) || !ids.IsUUID(planID) {
		return store.PlanDay{}, store.ErrNotFound
	}
	if !store.ValidPlanDay(in) {
		return store.PlanDay{}, store.ErrInvalidValue
	}
	if at.IsZero() {
		at = time.Now()
	}
	at = at.UTC()

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return store.PlanDay{}, fmt.Errorf("postgres: begin day replace: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	// Владелец в условии, а не в проверке после чтения: чужой план обязан
	// отвечать тем же, чем несуществующий.
	var exists string
	err = tx.QueryRow(ctx,
		`SELECT id FROM training_plan WHERE id = $1 AND user_id = $2 AND archived_at IS NULL`,
		planID, userID).Scan(&exists)
	if errors.Is(err, pgx.ErrNoRows) {
		return store.PlanDay{}, store.ErrNotFound
	}
	if err != nil {
		return store.PlanDay{}, fmt.Errorf("postgres: read plan: %w", err)
	}

	if _, err := tx.Exec(ctx, `DELETE FROM plan_day WHERE plan_id = $1 AND weekday = $2`,
		planID, in.Weekday); err != nil {
		return store.PlanDay{}, fmt.Errorf("postgres: clear plan day: %w", err)
	}
	if err := insertPlanDay(ctx, tx, planID, in, at); err != nil {
		return store.PlanDay{}, err
	}
	if _, err := tx.Exec(ctx, `UPDATE training_plan SET updated_at = $2 WHERE id = $1`, planID, at); err != nil {
		return store.PlanDay{}, fmt.Errorf("postgres: touch plan: %w", err)
	}

	days, err := readPlanDays(ctx, tx, planID)
	if err != nil {
		return store.PlanDay{}, err
	}
	if err := tx.Commit(ctx); err != nil {
		return store.PlanDay{}, fmt.Errorf("postgres: commit day replace: %w", err)
	}
	for _, day := range days {
		if day.Weekday == in.Weekday {
			return day, nil
		}
	}
	return store.PlanDay{}, store.ErrNotFound
}

// ArchivePlan ends the plan in force.
func (s *Store) ArchivePlan(ctx context.Context, userID, planID string, at time.Time) error {
	if !ids.IsUUID(userID) || !ids.IsUUID(planID) {
		return store.ErrNotFound
	}
	if at.IsZero() {
		at = time.Now()
	}
	tag, err := s.pool.Exec(ctx,
		`UPDATE training_plan SET archived_at = $3, updated_at = $3
		 WHERE id = $1 AND user_id = $2 AND archived_at IS NULL`, planID, userID, at.UTC())
	if err != nil {
		return fmt.Errorf("postgres: archive plan: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return store.ErrNotFound
	}
	return nil
}
