package readiness_test

import (
	"context"
	"testing"
	"time"

	"athletica.ai/api/internal/readiness"
	"athletica.ai/api/internal/store"
	"athletica.ai/api/internal/store/memory"
)

func today() time.Time { return time.Date(2026, time.September, 7, 0, 0, 0, 0, time.UTC) }

// session записывает завершённую тренировку: два упражнения, у каждого свои
// подходы и свой рабочий вес.
func session(t *testing.T, st *memory.Store, userID string) {
	t.Helper()
	ctx := context.Background()

	workout, _, err := st.CreateWorkout(ctx, store.Workout{
		ID: "workout-1", UserID: userID, Title: "Силовая", Status: store.StatusActive,
	})
	if err != nil {
		t.Fatalf("тренировка: %v", err)
	}

	sets := []struct {
		exercise string
		number   int
		weight   float64
	}{
		{"back-squat", 1, 100},
		{"back-squat", 2, 100},
		{"back-squat", 3, 105},
		{"bench-press", 1, 60},
		{"bench-press", 2, 60},
	}
	for _, entry := range sets {
		_, _, err := st.InsertWorkoutSet(ctx, store.WorkoutSet{
			UserID: userID, WorkoutID: workout.ID, ExerciseID: entry.exercise,
			SetNumber: entry.number, WeightKg: entry.weight, Repetitions: 5,
			ClientMutationID: workout.ID + ":" + entry.exercise + ":" + string(rune('0'+entry.number)),
		})
		if err != nil {
			t.Fatalf("подход: %v", err)
		}
	}
	_, err = st.SetWorkoutStatus(ctx, userID, workout.ID,
		[]string{store.StatusActive, store.StatusPaused}, store.StatusCompleted, time.Now().UTC())
	if err != nil {
		t.Fatalf("завершение: %v", err)
	}
}

func newService(t *testing.T) (*readiness.Service, *memory.Store, store.User) {
	t.Helper()
	st := memory.New()
	user, err := st.CreateUser(context.Background(), store.User{Email: "today@example.com", PasswordHash: "x"})
	if err != nil {
		t.Fatalf("пользователь: %v", err)
	}
	return readiness.NewService(st, func() time.Time { return today() }), st, user
}

func TestWithoutACheckInNothingIsInvented(t *testing.T) {
	service, st, user := newService(t)
	session(t, st, user.ID)

	plan, err := service.Today(context.Background(), user.ID, today())
	if err != nil {
		t.Fatalf("план: %v", err)
	}

	if plan.Assessment != nil || plan.CheckIn != nil {
		t.Fatal("готовность посчиталась без заполненного утра")
	}
	if len(plan.Suggestions) != 2 {
		t.Fatalf("предложений %d, ожидалось два упражнения", len(plan.Suggestions))
	}
	// Без чек-ина предлагается ровно то, что человек делал в прошлый раз:
	// не «примерно столько же», а те же самые цифры из журнала.
	for _, suggestion := range plan.Suggestions {
		if suggestion.Changed() {
			t.Fatalf("%s изменено без единого ответа о самочувствии: %+v", suggestion.ExerciseID, suggestion)
		}
	}
	if plan.Adjusted() {
		t.Fatal("план считается изменённым, хотя ничего не менялось")
	}
}

func TestPreviousFiguresComeFromTheLog(t *testing.T) {
	service, st, user := newService(t)
	session(t, st, user.ID)

	plan, err := service.Today(context.Background(), user.ID, today())
	if err != nil {
		t.Fatalf("план: %v", err)
	}

	byExercise := map[string]readiness.Suggestion{}
	for _, suggestion := range plan.Suggestions {
		byExercise[suggestion.ExerciseID] = suggestion
	}
	if got := byExercise["back-squat"]; got.PreviousWeightKg != 105 || got.PreviousSets != 3 {
		t.Fatalf("приседания: %+v, ожидалось 105 кг и 3 подхода", got)
	}
	if got := byExercise["bench-press"]; got.PreviousWeightKg != 60 || got.PreviousSets != 2 {
		t.Fatalf("жим: %+v, ожидалось 60 кг и 2 подхода", got)
	}
}

// Ради этого правила и существует Э4: готовность обязана менять работу.
func TestABadMorningChangesTheSession(t *testing.T) {
	service, st, user := newService(t)
	session(t, st, user.ID)
	ctx := context.Background()

	_, _, err := st.SaveRecoveryCheckIn(ctx, store.RecoveryCheckIn{
		UserID: user.ID, Date: today(),
		SleepHours: 5, SleepQuality: 2, Energy: 2, Stress: 4, Soreness: 3,
	})
	if err != nil {
		t.Fatalf("чек-ин: %v", err)
	}

	plan, err := service.Today(ctx, user.ID, today())
	if err != nil {
		t.Fatalf("план: %v", err)
	}

	if plan.Assessment == nil {
		t.Fatal("готовность не посчитана при заполненном утре")
	}
	if !plan.Adjusted() {
		t.Fatal("плохое утро не изменило ни одного упражнения — это украшение, а не адаптация")
	}
	for _, suggestion := range plan.Suggestions {
		if suggestion.SuggestedWeightKg >= suggestion.PreviousWeightKg {
			t.Errorf("%s: вес не снижен (%v → %v)", suggestion.ExerciseID,
				suggestion.PreviousWeightKg, suggestion.SuggestedWeightKg)
		}
		// «Было» обязано остаться рядом с «станет»: иначе человек не поймёт,
		// что именно у него изменили.
		if suggestion.PreviousWeightKg == 0 {
			t.Errorf("%s: прошлая цифра потеряна", suggestion.ExerciseID)
		}
	}
}

func TestAGoodMorningLeavesTheSessionAlone(t *testing.T) {
	service, st, user := newService(t)
	session(t, st, user.ID)
	ctx := context.Background()

	if _, _, err := st.SaveRecoveryCheckIn(ctx, store.RecoveryCheckIn{
		UserID: user.ID, Date: today(),
		SleepHours: 8, SleepQuality: 5, Energy: 5, Stress: 1, Soreness: 1,
	}); err != nil {
		t.Fatalf("чек-ин: %v", err)
	}

	plan, err := service.Today(ctx, user.ID, today())
	if err != nil {
		t.Fatalf("план: %v", err)
	}
	if plan.Adjusted() {
		t.Fatalf("отличное утро урезало тренировку: %+v", plan.Suggestions)
	}
}

func TestAnEmptyLogGivesNoSuggestions(t *testing.T) {
	service, _, user := newService(t)

	plan, err := service.Today(context.Background(), user.ID, today())
	if err != nil {
		t.Fatalf("план: %v", err)
	}
	if len(plan.Suggestions) != 0 || plan.LastWorkoutID != "" {
		t.Fatalf("предложения появились без единой тренировки: %+v", plan)
	}
}

// Незавершённая тренировка — не источник рабочих весов: она либо сегодняшняя,
// либо брошенная.
func TestOnlyCompletedSessionsAreUsed(t *testing.T) {
	service, st, user := newService(t)
	ctx := context.Background()

	workout, _, err := st.CreateWorkout(ctx, store.Workout{
		ID: "in-progress", UserID: user.ID, Status: store.StatusActive,
	})
	if err != nil {
		t.Fatalf("тренировка: %v", err)
	}
	if _, _, err := st.InsertWorkoutSet(ctx, store.WorkoutSet{
		UserID: user.ID, WorkoutID: workout.ID, ExerciseID: "deadlift",
		SetNumber: 1, WeightKg: 140, Repetitions: 3,
		ClientMutationID: "in-progress:deadlift:1",
	}); err != nil {
		t.Fatalf("подход: %v", err)
	}

	plan, err := service.Today(ctx, user.ID, today())
	if err != nil {
		t.Fatalf("план: %v", err)
	}
	if len(plan.Suggestions) != 0 {
		t.Fatalf("незавершённая тренировка попала в предложения: %+v", plan.Suggestions)
	}
}

func TestDeletedSetsAreNotFacts(t *testing.T) {
	service, st, user := newService(t)
	session(t, st, user.ID)
	ctx := context.Background()

	sets, err := st.ListWorkoutSets(ctx, user.ID, "workout-1")
	if err != nil {
		t.Fatalf("подходы: %v", err)
	}
	var heaviest store.WorkoutSet
	for _, set := range sets {
		if set.ExerciseID == "back-squat" && set.WeightKg > heaviest.WeightKg {
			heaviest = set
		}
	}
	if _, _, err := st.DeleteWorkoutSet(ctx, store.SetDeletion{
		UserID: user.ID, WorkoutID: "workout-1", SetID: heaviest.ID,
		ClientMutationID: "workout-1:back-squat:3:delete", At: time.Now().UTC(),
	}); err != nil {
		t.Fatalf("удаление: %v", err)
	}

	plan, err := service.Today(ctx, user.ID, today())
	if err != nil {
		t.Fatalf("план: %v", err)
	}
	for _, suggestion := range plan.Suggestions {
		if suggestion.ExerciseID != "back-squat" {
			continue
		}
		// Человек сказал, что подхода не было. Значит, его не было.
		if suggestion.PreviousWeightKg != 100 || suggestion.PreviousSets != 2 {
			t.Fatalf("удалённый подход всё ещё считается: %+v", suggestion)
		}
	}
}
