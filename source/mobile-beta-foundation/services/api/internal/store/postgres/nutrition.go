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

// Питание поверх PostgreSQL.

const mealColumns = `id, user_id, entry_date, slot, title, kcal, protein_g, fat_g, carbs_g, note, created_at`

func scanMeal(row pgx.Row) (store.MealEntry, error) {
	var m store.MealEntry
	err := row.Scan(&m.ID, &m.UserID, &m.Date, &m.Slot, &m.Title,
		&m.Kcal, &m.ProteinG, &m.FatG, &m.CarbsG, &m.Note, &m.CreatedAt)
	if err != nil {
		return store.MealEntry{}, err
	}
	m.Date = m.Date.UTC()
	return m, nil
}

// AddMealEntry records one meal, idempotently by client-generated id.
func (s *Store) AddMealEntry(ctx context.Context, in store.MealEntry) (store.MealEntry, bool, error) {
	if !ids.IsUUID(in.UserID) {
		return store.MealEntry{}, false, store.ErrNotFound
	}
	if in.ID == "" || !store.ValidMealEntry(in) {
		return store.MealEntry{}, false, store.ErrInvalidValue
	}
	if in.CreatedAt.IsZero() {
		in.CreatedAt = time.Now()
	}

	const insert = `INSERT INTO meal_entry (id, user_id, entry_date, slot, title,
	                    kcal, protein_g, fat_g, carbs_g, note, created_at)
	                VALUES ($1, $2, $3::date, $4, $5, $6, $7, $8, $9, $10, $11)
	                ON CONFLICT (id) DO NOTHING
	                RETURNING ` + mealColumns

	saved, err := scanMeal(s.pool.QueryRow(ctx, insert, in.ID, in.UserID,
		in.Date.UTC().Format("2006-01-02"), in.Slot, in.Title,
		in.Kcal, in.ProteinG, in.FatG, in.CarbsG, in.Note, in.CreatedAt.UTC()))
	switch {
	case err == nil:
		return saved, true, nil
	case isCode(err, codeForeignKeyViolation):
		return store.MealEntry{}, false, store.ErrNotFound
	case isCode(err, codeCheckViolation):
		return store.MealEntry{}, false, store.ErrInvalidValue
	case !errors.Is(err, pgx.ErrNoRows):
		return store.MealEntry{}, false, fmt.Errorf("postgres: insert meal: %w", err)
	}

	const read = `SELECT ` + mealColumns + ` FROM meal_entry WHERE id = $1 AND user_id = $2`
	existing, err := scanMeal(s.pool.QueryRow(ctx, read, in.ID, in.UserID))
	if errors.Is(err, pgx.ErrNoRows) {
		return store.MealEntry{}, false, store.ErrNotFound
	}
	if err != nil {
		return store.MealEntry{}, false, fmt.Errorf("postgres: read meal: %w", err)
	}
	return existing, false, nil
}

// DeleteMealEntry removes one of the caller's own entries.
func (s *Store) DeleteMealEntry(ctx context.Context, userID, entryID string) error {
	if !ids.IsUUID(userID) || !ids.IsUUID(entryID) {
		return store.ErrNotFound
	}
	// Владелец в условии, а не в проверке после чтения: чужая запись обязана
	// отвечать тем же, чем несуществующая.
	tag, err := s.pool.Exec(ctx, `DELETE FROM meal_entry WHERE id = $1 AND user_id = $2`, entryID, userID)
	if err != nil {
		return fmt.Errorf("postgres: delete meal: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return store.ErrNotFound
	}
	return nil
}

// NutritionDay returns one local day: the meals and the water.
func (s *Store) NutritionDay(ctx context.Context, userID string, date time.Time) (store.NutritionDay, error) {
	day := time.Date(date.Year(), date.Month(), date.Day(), 0, 0, 0, 0, time.UTC)
	out := store.NutritionDay{Date: day, Meals: []store.MealEntry{}}
	if !ids.IsUUID(userID) {
		return out, nil
	}
	key := day.Format("2006-01-02")

	// Порядок приёмов пищи — порядок дня, а не алфавит: сортировка задаётся
	// здесь, чтобы экран не раскладывал их сам.
	const q = `SELECT ` + mealColumns + ` FROM meal_entry
	           WHERE user_id = $1 AND entry_date = $2::date
	           ORDER BY array_position(ARRAY['breakfast','lunch','dinner','snack'], slot), created_at`
	rows, err := s.pool.Query(ctx, q, userID, key)
	if err != nil {
		return store.NutritionDay{}, fmt.Errorf("postgres: list meals: %w", err)
	}
	defer rows.Close()
	for rows.Next() {
		meal, err := scanMeal(rows)
		if err != nil {
			return store.NutritionDay{}, err
		}
		out.Meals = append(out.Meals, meal)
	}
	if err := rows.Err(); err != nil {
		return store.NutritionDay{}, err
	}

	err = s.pool.QueryRow(ctx,
		`SELECT water_ml FROM hydration_day WHERE user_id = $1 AND entry_date = $2::date`,
		userID, key).Scan(&out.WaterMl)
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return store.NutritionDay{}, fmt.Errorf("postgres: read water: %w", err)
	}
	return out, nil
}

// SetWater replaces the water counter for one day.
func (s *Store) SetWater(ctx context.Context, userID string, date time.Time, ml int) (int, error) {
	if !ids.IsUUID(userID) {
		return 0, store.ErrNotFound
	}
	if ml < 0 || ml > store.MaxWaterMl {
		return 0, store.ErrInvalidValue
	}
	day := date.UTC().Format("2006-01-02")

	const q = `INSERT INTO hydration_day (user_id, entry_date, water_ml, updated_at)
	           VALUES ($1, $2::date, $3, now())
	           ON CONFLICT (user_id, entry_date) DO UPDATE
	               SET water_ml = EXCLUDED.water_ml, updated_at = now()
	           RETURNING water_ml`
	var stored int
	err := s.pool.QueryRow(ctx, q, userID, day, ml).Scan(&stored)
	switch {
	case isCode(err, codeForeignKeyViolation):
		return 0, store.ErrNotFound
	case isCode(err, codeCheckViolation):
		return 0, store.ErrInvalidValue
	case err != nil:
		return 0, fmt.Errorf("postgres: set water: %w", err)
	}
	return stored, nil
}
