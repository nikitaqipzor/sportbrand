package storetest

import (
	"context"
	"errors"
	"testing"
	"time"

	"athletica.ai/api/internal/ids"
	"athletica.ai/api/internal/store"
)

// Удаление аккаунта.
//
// Это самая важная группа во всём наборе. Google Play требует, чтобы удаление
// было доступно из приложения, но дело не в требовании: человек, попросивший
// себя удалить, просит удалить себя, а не спрятать. Поэтому тест не проверяет
// «функция вернула nil» — он заново читает каждый домен и убеждается, что не
// осталось ничего.
//
// В PostgreSQL всё это делает один DELETE через ON DELETE CASCADE, в памяти —
// написанный руками код. Именно здесь две реализации могут молча разойтись:
// добавили таблицу, забыли строку в памяти — и данные пережили удаление.

// fillEverything записывает по одной строке в каждый домен, какой у человека
// может быть.
func fillEverything(t *testing.T, st store.Store, userID string) string {
	t.Helper()
	ctx := context.Background()
	at := time.Date(2026, time.September, 7, 10, 0, 0, 0, time.UTC)

	workout, _, err := st.CreateWorkout(ctx, store.Workout{
		ID: ids.NewUUID(), UserID: userID, Title: "Силовая", Status: store.StatusActive, CreatedAt: at,
	})
	if err != nil {
		t.Fatalf("тренировка: %v", err)
	}
	if _, _, err := st.InsertWorkoutSet(ctx, store.WorkoutSet{
		ID: ids.NewUUID(), UserID: userID, WorkoutID: workout.ID, ExerciseID: "back-squat",
		SetNumber: 1, WeightKg: 100, Repetitions: 5, ClientMutationID: workout.ID + ":back-squat:1",
	}); err != nil {
		t.Fatalf("подход: %v", err)
	}
	if err := st.CreateRefreshToken(ctx, store.RefreshToken{
		ID: ids.NewUUID(), UserID: userID, TokenHash: ids.NewUUID(),
		IssuedAt: at, ExpiresAt: at.Add(24 * time.Hour),
	}); err != nil {
		t.Fatalf("refresh-токен: %v", err)
	}
	if _, err := st.UpdateProfile(ctx, userID, store.ProfilePatch{
		DisplayName: store.SetField("Ника"), At: at,
	}); err != nil {
		t.Fatalf("профиль: %v", err)
	}
	if _, _, err := st.SetUserGoal(ctx, userID, "get-stronger", at); err != nil {
		t.Fatalf("цель: %v", err)
	}
	if _, err := st.ReplaceUserSports(ctx, userID, []store.UserSport{
		{UserID: userID, Code: "strength", Priority: 1},
	}, at); err != nil {
		t.Fatalf("виды спорта: %v", err)
	}
	if _, err := st.AddUserRestriction(ctx, store.UserRestriction{
		UserID: userID, BodyKind: store.CodeJoint, BodyCode: "knee",
		Side: store.SideLeft, Severity: 3, CreatedAt: at,
	}); err != nil {
		t.Fatalf("ограничение: %v", err)
	}
	if _, _, err := st.SaveRecoveryCheckIn(ctx, store.RecoveryCheckIn{
		UserID: userID, Date: at, SleepHours: 7, SleepQuality: 4, Energy: 4, Stress: 2, Soreness: 2,
	}); err != nil {
		t.Fatalf("чек-ин: %v", err)
	}
	if _, err := st.CreatePlan(ctx, userID, "База", store.PlanOriginCustom, []store.PlanDayInput{
		{Weekday: 1, Kind: "strength", Title: "Силовая", Exercises: []store.PlanExerciseInput{
			{ExerciseID: "back-squat", TargetSets: 3, RepMin: 8, RepMax: 10},
		}},
	}, at); err != nil {
		t.Fatalf("программа: %v", err)
	}
	if _, _, err := st.AddMealEntry(ctx, store.MealEntry{
		ID: ids.NewUUID(), UserID: userID, Date: at, Slot: store.MealBreakfast,
		Title: "Творог", CreatedAt: at,
	}); err != nil {
		t.Fatalf("еда: %v", err)
	}
	if _, err := st.SetWater(ctx, userID, at, 1500); err != nil {
		t.Fatalf("вода: %v", err)
	}
	if _, _, err := st.CreateSportSession(ctx, store.SportSession{
		ID: ids.NewUUID(), UserID: userID, SportCode: "swimming", Date: at,
		DurationMin: 45, CreatedAt: at,
	}); err != nil {
		t.Fatalf("заплыв: %v", err)
	}
	return workout.ID
}

// assertNothingLeft читает каждый домен и требует пустоты.
func assertNothingLeft(t *testing.T, st store.Store, userID, workoutID string) {
	t.Helper()
	ctx := context.Background()

	if _, err := st.UserByID(ctx, userID); !errors.Is(err, store.ErrNotFound) {
		t.Errorf("пользователь: err = %v, ожидался ErrNotFound", err)
	}
	if workouts, err := st.ListWorkouts(ctx, userID, store.WorkoutFilter{Limit: 10}); err != nil || len(workouts) != 0 {
		t.Errorf("тренировки: %d, err = %v", len(workouts), err)
	}
	// Тренировки больше нет, поэтому и её подходов нет: хранилище вправе
	// ответить и пустым списком, и «не найдено» — не вправе оно вернуть строки.
	sets, err := st.ListWorkoutSets(ctx, userID, workoutID)
	if len(sets) != 0 || (err != nil && !errors.Is(err, store.ErrNotFound)) {
		t.Errorf("подходы: %d, err = %v", len(sets), err)
	}
	if _, err := st.Profile(ctx, userID); !errors.Is(err, store.ErrNotFound) {
		t.Errorf("профиль: err = %v, ожидался ErrNotFound", err)
	}
	if _, err := st.CurrentUserGoal(ctx, userID); !errors.Is(err, store.ErrNotFound) {
		t.Errorf("цель: err = %v, ожидался ErrNotFound", err)
	}
	if history, err := st.UserGoalHistory(ctx, userID, 0); err != nil || len(history) != 0 {
		t.Errorf("история целей: %d, err = %v", len(history), err)
	}
	if sports, err := st.UserSports(ctx, userID); err != nil || len(sports) != 0 {
		t.Errorf("виды спорта: %d, err = %v", len(sports), err)
	}
	if restrictions, err := st.UserRestrictions(ctx, userID); err != nil || len(restrictions) != 0 {
		t.Errorf("ограничения: %d, err = %v", len(restrictions), err)
	}
	if checkIns, err := st.RecentRecoveryCheckIns(ctx, userID, 0); err != nil || len(checkIns) != 0 {
		t.Errorf("чек-ины: %d, err = %v", len(checkIns), err)
	}
	if _, err := st.ActivePlan(ctx, userID); !errors.Is(err, store.ErrNotFound) {
		t.Errorf("программа: err = %v, ожидался ErrNotFound", err)
	}
	if sessions, err := st.ListSportSessions(ctx, userID, store.SportSessionFilter{}); err != nil || len(sessions) != 0 {
		t.Errorf("занятия вне зала: %d, err = %v", len(sessions), err)
	}
	if day, err := st.NutritionDay(ctx, userID, time.Date(2026, time.September, 7, 0, 0, 0, 0, time.UTC)); err != nil ||
		len(day.Meals) != 0 || day.WaterMl != 0 {
		t.Errorf("питание: %d записей, вода %d, err = %v", len(day.Meals), day.WaterMl, err)
	}
	if totals, err := st.SportTotals(ctx, userID,
		time.Date(2020, time.January, 1, 0, 0, 0, 0, time.UTC),
		time.Date(2030, time.January, 1, 0, 0, 0, 0, time.UTC)); err != nil || len(totals) != 0 {
		t.Errorf("сводка по видам спорта: %d, err = %v", len(totals), err)
	}
}

func testAccountDeletionLeavesNothing(t *testing.T, newStore Factory) {
	st := newStore(t)
	ctx := context.Background()
	seedProfileCodes(t, st)
	if _, err := st.SeedExercises(ctx, baseSeed(
		fixtureExercise("back-squat", "Приседания со штангой", "legs"),
	)); err != nil {
		t.Fatalf("каталог: %v", err)
	}
	user := mustUser(t, st, "forget-me@example.com")

	workoutID := fillEverything(t, st, user.ID)

	if err := st.DeleteAccount(ctx, user.ID); err != nil {
		t.Fatalf("удаление: %v", err)
	}

	assertNothingLeft(t, st, user.ID, workoutID)
}

func testAccountDeletionSparesEverybodyElse(t *testing.T, newStore Factory) {
	st := newStore(t)
	ctx := context.Background()
	seedProfileCodes(t, st)
	if _, err := st.SeedExercises(ctx, baseSeed(
		fixtureExercise("back-squat", "Приседания со штангой", "legs"),
	)); err != nil {
		t.Fatalf("каталог: %v", err)
	}
	leaving := mustUser(t, st, "leaving@example.com")
	staying := mustUser(t, st, "staying@example.com")

	fillEverything(t, st, leaving.ID)
	stayingWorkout := fillEverything(t, st, staying.ID)

	if err := st.DeleteAccount(ctx, leaving.ID); err != nil {
		t.Fatalf("удаление: %v", err)
	}

	// Соседа удаление не касается — ни одной его строки.
	if _, err := st.UserByID(ctx, staying.ID); err != nil {
		t.Fatalf("оставшийся пользователь: %v", err)
	}
	if workouts, err := st.ListWorkouts(ctx, staying.ID, store.WorkoutFilter{Limit: 10}); err != nil || len(workouts) != 1 {
		t.Fatalf("тренировки соседа: %d, err = %v", len(workouts), err)
	}
	if sets, err := st.ListWorkoutSets(ctx, staying.ID, stayingWorkout); err != nil || len(sets) != 1 {
		t.Fatalf("подходы соседа: %d, err = %v", len(sets), err)
	}
	if _, err := st.ActivePlan(ctx, staying.ID); err != nil {
		t.Fatalf("программа соседа: %v", err)
	}
	if sessions, err := st.ListSportSessions(ctx, staying.ID, store.SportSessionFilter{}); err != nil || len(sessions) != 1 {
		t.Fatalf("занятия соседа: %d, err = %v", len(sessions), err)
	}
}

func testDeletedEmailCanRegisterAgain(t *testing.T, newStore Factory) {
	st := newStore(t)
	ctx := context.Background()
	user := mustUser(t, st, "again@example.com")

	if err := st.DeleteAccount(ctx, user.ID); err != nil {
		t.Fatalf("удаление: %v", err)
	}

	// Адрес освободился: удаление — это удаление, а не бан почты.
	fresh, err := st.CreateUser(ctx, store.User{Email: "again@example.com", PasswordHash: "x"})
	if err != nil {
		t.Fatalf("повторная регистрация: %v", err)
	}
	if fresh.ID == user.ID {
		t.Fatal("новый аккаунт получил идентификатор удалённого")
	}
}

func testDeletingTwiceIsHonest(t *testing.T, newStore Factory) {
	st := newStore(t)
	ctx := context.Background()
	user := mustUser(t, st, "twice@example.com")

	if err := st.DeleteAccount(ctx, user.ID); err != nil {
		t.Fatalf("первое удаление: %v", err)
	}
	// Второй запрос не имеет права отчитаться об успехе, которого не было.
	if err := st.DeleteAccount(ctx, user.ID); !errors.Is(err, store.ErrNotFound) {
		t.Fatalf("второе удаление: err = %v, ожидался ErrNotFound", err)
	}
	if err := st.DeleteAccount(ctx, ids.NewUUID()); !errors.Is(err, store.ErrNotFound) {
		t.Fatalf("удаление несуществующего: err = %v", err)
	}
}
