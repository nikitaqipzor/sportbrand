package memory

import (
	"context"
	"sort"
	"time"

	"athletica.ai/api/internal/store"
)

// Питание в памяти.

type waterKey struct {
	userID string
	date   string
}

// AddMealEntry records one meal, idempotently by client-generated id.
func (s *Store) AddMealEntry(_ context.Context, in store.MealEntry) (store.MealEntry, bool, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	if _, ok := s.users[in.UserID]; !ok {
		return store.MealEntry{}, false, store.ErrNotFound
	}
	if in.ID == "" || !store.ValidMealEntry(in) {
		return store.MealEntry{}, false, store.ErrInvalidValue
	}

	if existing, ok := s.meals[in.ID]; ok {
		if existing.UserID != in.UserID {
			return store.MealEntry{}, false, store.ErrNotFound
		}
		return existing, false, nil
	}

	in.Date = dayOf(in.Date)
	if in.CreatedAt.IsZero() {
		in.CreatedAt = s.now().UTC()
	}
	s.meals[in.ID] = in
	return in, true, nil
}

// DeleteMealEntry removes one of the caller's own entries.
func (s *Store) DeleteMealEntry(_ context.Context, userID, entryID string) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	entry, ok := s.meals[entryID]
	// Чужая запись отвечает так же, как несуществующая.
	if !ok || entry.UserID != userID {
		return store.ErrNotFound
	}
	delete(s.meals, entryID)
	return nil
}

// NutritionDay returns one local day.
func (s *Store) NutritionDay(_ context.Context, userID string, date time.Time) (store.NutritionDay, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()

	day := dayOf(date)
	out := store.NutritionDay{Date: day, Meals: []store.MealEntry{}}
	for _, meal := range s.meals {
		if meal.UserID == userID && meal.Date.Equal(day) {
			out.Meals = append(out.Meals, meal)
		}
	}
	// Порядок приёмов пищи — порядок дня, а внутри приёма — порядок записи.
	sort.Slice(out.Meals, func(i, j int) bool {
		left, right := slotOrder(out.Meals[i].Slot), slotOrder(out.Meals[j].Slot)
		if left != right {
			return left < right
		}
		return out.Meals[i].CreatedAt.Before(out.Meals[j].CreatedAt)
	})
	out.WaterMl = s.water[waterKey{userID: userID, date: day.Format("2006-01-02")}]
	return out, nil
}

func slotOrder(slot string) int {
	for i, known := range store.MealSlots {
		if known == slot {
			return i
		}
	}
	return len(store.MealSlots)
}

// SetWater replaces the water counter for one day.
func (s *Store) SetWater(_ context.Context, userID string, date time.Time, ml int) (int, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	if _, ok := s.users[userID]; !ok {
		return 0, store.ErrNotFound
	}
	if ml < 0 || ml > store.MaxWaterMl {
		return 0, store.ErrInvalidValue
	}
	s.water[waterKey{userID: userID, date: dayOf(date).Format("2006-01-02")}] = ml
	return ml, nil
}
