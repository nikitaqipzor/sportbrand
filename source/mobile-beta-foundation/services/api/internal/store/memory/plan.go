package memory

import (
	"context"
	"sort"
	"time"

	"athletica.ai/api/internal/ids"
	"athletica.ai/api/internal/store"
)

// Программа тренировок в памяти.
//
// Планы лежат списком, а не картой по пользователю: у них есть история —
// архивированный план остаётся, потому что по нему уже тренировались.

func (s *Store) activePlanIndexLocked(userID string) int {
	for i, plan := range s.plans {
		if plan.UserID == userID && plan.Active() {
			return i
		}
	}
	return -1
}

// clonePlan returns a deep copy so a caller cannot reach into stored state.
func clonePlan(plan store.TrainingPlan) store.TrainingPlan {
	out := plan
	out.Days = make([]store.PlanDay, 0, len(plan.Days))
	for _, day := range plan.Days {
		copied := day
		copied.Exercises = append([]store.PlanExercise(nil), day.Exercises...)
		out.Days = append(out.Days, copied)
	}
	return out
}

// ActivePlan returns the plan in force.
func (s *Store) ActivePlan(_ context.Context, userID string) (store.TrainingPlan, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()

	index := s.activePlanIndexLocked(userID)
	if index < 0 {
		return store.TrainingPlan{}, store.ErrNotFound
	}
	return clonePlan(s.plans[index]), nil
}

func (s *Store) buildDayLocked(planID string, in store.PlanDayInput, at time.Time) (store.PlanDay, error) {
	day := store.PlanDay{
		ID: ids.NewUUID(), PlanID: planID, Weekday: in.Weekday,
		Kind: in.Kind, Title: in.Title,
		Exercises: make([]store.PlanExercise, 0, len(in.Exercises)),
	}
	// Вид дня и упражнения обязаны существовать в словаре и каталоге: план,
	// называющий упражнение, которого нет, не сможет стать тренировкой.
	if !day.Rest() && !s.codeExistsLocked(store.CodeSport, day.Kind) {
		return store.PlanDay{}, store.ErrUnknownCode
	}
	for i, input := range in.Exercises {
		if _, ok := s.exercises[input.ExerciseID]; !ok {
			return store.PlanDay{}, store.ErrUnknownCode
		}
		day.Exercises = append(day.Exercises, store.PlanExercise{
			ID: ids.NewUUID(), PlanDayID: day.ID, ExerciseID: input.ExerciseID,
			Position: i + 1, TargetSets: input.TargetSets,
			RepMin: input.RepMin, RepMax: input.RepMax, Note: input.Note,
		})
	}
	return day, nil
}

// CreatePlan archives the plan in force and stores a new one.
func (s *Store) CreatePlan(_ context.Context, userID, name, origin string, days []store.PlanDayInput, at time.Time) (store.TrainingPlan, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	if _, ok := s.users[userID]; !ok {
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

	at = at.UTC()
	plan := store.TrainingPlan{
		ID: ids.NewUUID(), UserID: userID, Name: name, Origin: origin,
		CreatedAt: at, UpdatedAt: at,
		Days: make([]store.PlanDay, 0, len(days)),
	}
	for _, input := range days {
		day, err := s.buildDayLocked(plan.ID, input, at)
		if err != nil {
			// Ни одна строка не записана: план приземляется целиком или никак.
			return store.TrainingPlan{}, err
		}
		plan.Days = append(plan.Days, day)
	}
	sort.Slice(plan.Days, func(i, j int) bool { return plan.Days[i].Weekday < plan.Days[j].Weekday })

	if index := s.activePlanIndexLocked(userID); index >= 0 {
		archived := at
		s.plans[index].ArchivedAt = &archived
		s.plans[index].UpdatedAt = at
	}
	s.plans = append(s.plans, plan)
	return clonePlan(plan), nil
}

// ReplacePlanDay rewrites one day of the plan in force.
func (s *Store) ReplacePlanDay(_ context.Context, userID, planID string, in store.PlanDayInput, at time.Time) (store.PlanDay, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	if !store.ValidPlanDay(in) {
		return store.PlanDay{}, store.ErrInvalidValue
	}
	index := s.activePlanIndexLocked(userID)
	// Чужой план и несуществующий отвечают одинаково.
	if index < 0 || s.plans[index].ID != planID {
		return store.PlanDay{}, store.ErrNotFound
	}

	day, err := s.buildDayLocked(planID, in, at.UTC())
	if err != nil {
		return store.PlanDay{}, err
	}

	plan := s.plans[index]
	replaced := false
	for i, existing := range plan.Days {
		if existing.Weekday == in.Weekday {
			day.ID = existing.ID
			for j := range day.Exercises {
				day.Exercises[j].PlanDayID = day.ID
			}
			plan.Days[i] = day
			replaced = true
			break
		}
	}
	if !replaced {
		plan.Days = append(plan.Days, day)
		sort.Slice(plan.Days, func(i, j int) bool { return plan.Days[i].Weekday < plan.Days[j].Weekday })
	}
	plan.UpdatedAt = at.UTC()
	s.plans[index] = plan

	out := day
	out.Exercises = append([]store.PlanExercise(nil), day.Exercises...)
	return out, nil
}

// ArchivePlan ends the plan in force.
func (s *Store) ArchivePlan(_ context.Context, userID, planID string, at time.Time) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	index := s.activePlanIndexLocked(userID)
	if index < 0 || s.plans[index].ID != planID {
		return store.ErrNotFound
	}
	archived := at.UTC()
	s.plans[index].ArchivedAt = &archived
	s.plans[index].UpdatedAt = archived
	return nil
}
