package storetest

import (
	"context"
	"errors"
	"testing"
	"time"

	"athletica.ai/api/internal/store"
)

// Программа тренировок. Хранилища обязаны сойтись в четырёх вещах: действующая
// программа ровно одна, старая архивируется, а не исчезает, день переписывается
// целиком, и план не может назвать упражнение, которого нет в каталоге.

func seedPlanCatalogue(t *testing.T, st store.Store) {
	t.Helper()
	_, err := st.SeedExercises(context.Background(), baseSeed(
		fixtureExercise("back-squat", "Приседания со штангой", "legs"),
		fixtureExercise("bench-press", "Жим лёжа", "back"),
		fixtureExercise("row", "Тяга в наклоне", "back"),
	))
	if err != nil {
		t.Fatalf("seed catalogue: %v", err)
	}
}

func strengthDay(weekday int, exercises ...store.PlanExerciseInput) store.PlanDayInput {
	return store.PlanDayInput{
		Weekday: weekday, Kind: "strength", Title: "Силовая", Exercises: exercises,
	}
}

func planExercise(id string, sets, min, max int) store.PlanExerciseInput {
	return store.PlanExerciseInput{ExerciseID: id, TargetSets: sets, RepMin: min, RepMax: max}
}

func planTime() time.Time { return time.Date(2026, time.September, 7, 9, 0, 0, 0, time.UTC) }

func testPlanKeepsOneActiveAndArchivesTheRest(t *testing.T, newStore Factory) {
	st := newStore(t)
	ctx := context.Background()
	seedPlanCatalogue(t, st)
	user := mustUser(t, st, "plan@example.com")

	first, err := st.CreatePlan(ctx, user.ID, "База", store.PlanOriginTemplate,
		[]store.PlanDayInput{strengthDay(1, planExercise("back-squat", 3, 8, 10))}, planTime())
	if err != nil {
		t.Fatalf("первая программа: %v", err)
	}

	second, err := st.CreatePlan(ctx, user.ID, "Вторая", store.PlanOriginCustom,
		[]store.PlanDayInput{strengthDay(2, planExercise("bench-press", 4, 5, 5))}, planTime().Add(time.Hour))
	if err != nil {
		t.Fatalf("вторая программа: %v", err)
	}
	if second.ID == first.ID {
		t.Fatal("вторая программа переиспользовала идентификатор первой")
	}

	active, err := st.ActivePlan(ctx, user.ID)
	if err != nil {
		t.Fatalf("действующая программа: %v", err)
	}
	// Действующая ровно одна, и это последняя созданная.
	if active.ID != second.ID {
		t.Fatalf("действует %s, ожидалась %s", active.ID, second.ID)
	}
	if !active.Active() {
		t.Fatal("действующая программа помечена архивной")
	}
	if len(active.Days) != 1 || active.Days[0].Weekday != 2 {
		t.Fatalf("дни второй программы: %+v", active.Days)
	}
}

func testPlanIsUserScoped(t *testing.T, newStore Factory) {
	st := newStore(t)
	ctx := context.Background()
	seedPlanCatalogue(t, st)
	mine := mustUser(t, st, "mine-plan@example.com")
	other := mustUser(t, st, "other-plan@example.com")

	plan, err := st.CreatePlan(ctx, mine.ID, "Моя", store.PlanOriginCustom,
		[]store.PlanDayInput{strengthDay(1, planExercise("back-squat", 3, 8, 10))}, planTime())
	if err != nil {
		t.Fatalf("программа: %v", err)
	}

	if _, err := st.ActivePlan(ctx, other.ID); !errors.Is(err, store.ErrNotFound) {
		t.Fatalf("чужая программа видна: %v", err)
	}
	// Чужой план нельзя ни изменить, ни закрыть — и ответ тот же, что у
	// несуществующего.
	if _, err := st.ReplacePlanDay(ctx, other.ID, plan.ID, strengthDay(1), planTime()); !errors.Is(err, store.ErrNotFound) {
		t.Fatalf("чужой день переписан: %v", err)
	}
	if err := st.ArchivePlan(ctx, other.ID, plan.ID, planTime()); !errors.Is(err, store.ErrNotFound) {
		t.Fatalf("чужая программа закрыта: %v", err)
	}
}

func testPlanDayIsReplacedWhole(t *testing.T, newStore Factory) {
	st := newStore(t)
	ctx := context.Background()
	seedPlanCatalogue(t, st)
	user := mustUser(t, st, "day@example.com")

	plan, err := st.CreatePlan(ctx, user.ID, "База", store.PlanOriginCustom, []store.PlanDayInput{
		strengthDay(1, planExercise("back-squat", 3, 8, 10), planExercise("bench-press", 3, 8, 10)),
	}, planTime())
	if err != nil {
		t.Fatalf("программа: %v", err)
	}

	// Порядок в списке и есть порядок в дне: конструктор редактирует день
	// целиком, а не по строкам.
	day, err := st.ReplacePlanDay(ctx, user.ID, plan.ID, strengthDay(1,
		planExercise("row", 4, 6, 8),
		planExercise("back-squat", 5, 3, 5),
	), planTime().Add(time.Hour))
	if err != nil {
		t.Fatalf("замена дня: %v", err)
	}
	if len(day.Exercises) != 2 {
		t.Fatalf("упражнений %d, ожидалось два", len(day.Exercises))
	}
	if day.Exercises[0].ExerciseID != "row" || day.Exercises[0].Position != 1 {
		t.Fatalf("первое упражнение: %+v", day.Exercises[0])
	}
	if day.Exercises[1].ExerciseID != "back-squat" || day.Exercises[1].TargetSets != 5 {
		t.Fatalf("второе упражнение: %+v", day.Exercises[1])
	}

	active, err := st.ActivePlan(ctx, user.ID)
	if err != nil {
		t.Fatalf("перечитать программу: %v", err)
	}
	if len(active.Days) != 1 || len(active.Days[0].Exercises) != 2 {
		t.Fatalf("после замены день выглядит так: %+v", active.Days)
	}
	// Выпавшего упражнения в дне быть не должно — ни в каком виде.
	for _, exercise := range active.Days[0].Exercises {
		if exercise.ExerciseID == "bench-press" {
			t.Fatal("удалённое из дня упражнение осталось")
		}
	}
}

func testPlanDayCanBeAdded(t *testing.T, newStore Factory) {
	st := newStore(t)
	ctx := context.Background()
	seedPlanCatalogue(t, st)
	user := mustUser(t, st, "add-day@example.com")

	plan, err := st.CreatePlan(ctx, user.ID, "База", store.PlanOriginCustom,
		[]store.PlanDayInput{strengthDay(1, planExercise("back-squat", 3, 8, 10))}, planTime())
	if err != nil {
		t.Fatalf("программа: %v", err)
	}

	if _, err := st.ReplacePlanDay(ctx, user.ID, plan.ID, store.PlanDayInput{
		Weekday: 3, Kind: store.PlanKindRest, Title: "Отдых",
	}, planTime()); err != nil {
		t.Fatalf("день отдыха: %v", err)
	}

	active, err := st.ActivePlan(ctx, user.ID)
	if err != nil {
		t.Fatalf("программа: %v", err)
	}
	if len(active.Days) != 2 {
		t.Fatalf("дней %d, ожидалось два", len(active.Days))
	}
	// Дни приходят по возрастанию дня недели: экран недели не должен их
	// сортировать сам.
	if active.Days[0].Weekday != 1 || active.Days[1].Weekday != 3 {
		t.Fatalf("порядок дней: %d, %d", active.Days[0].Weekday, active.Days[1].Weekday)
	}
	if !active.Days[1].Rest() {
		t.Fatalf("день отдыха потерял вид: %+v", active.Days[1])
	}
}

func testPlanRefusesImpossibleDays(t *testing.T, newStore Factory) {
	st := newStore(t)
	ctx := context.Background()
	seedPlanCatalogue(t, st)
	user := mustUser(t, st, "invalid-plan@example.com")

	cases := map[string]store.PlanDayInput{
		"день недели вне диапазона":    strengthDay(9, planExercise("back-squat", 3, 8, 10)),
		"подходов больше предела":      strengthDay(1, planExercise("back-squat", 99, 8, 10)),
		"диапазон повторений вывернут": strengthDay(1, planExercise("back-squat", 3, 12, 8)),
		"одно упражнение дважды": strengthDay(1,
			planExercise("back-squat", 3, 8, 10), planExercise("back-squat", 3, 8, 10)),
		"день отдыха с упражнениями": {
			Weekday: 1, Kind: store.PlanKindRest, Title: "Отдых",
			Exercises: []store.PlanExerciseInput{planExercise("back-squat", 3, 8, 10)},
		},
	}
	for name, day := range cases {
		if _, err := st.CreatePlan(ctx, user.ID, "Плохая", store.PlanOriginCustom,
			[]store.PlanDayInput{day}, planTime()); !errors.Is(err, store.ErrInvalidValue) {
			t.Errorf("%s: err = %v, ожидался ErrInvalidValue", name, err)
		}
	}

	// Два дня с одним номером недели — тоже не программа.
	if _, err := st.CreatePlan(ctx, user.ID, "Плохая", store.PlanOriginCustom, []store.PlanDayInput{
		strengthDay(1, planExercise("back-squat", 3, 8, 10)),
		strengthDay(1, planExercise("bench-press", 3, 8, 10)),
	}, planTime()); !errors.Is(err, store.ErrInvalidValue) {
		t.Errorf("повторный день недели: err = %v", err)
	}

	// Ни одна из отклонённых программ не должна была появиться.
	if _, err := st.ActivePlan(ctx, user.ID); !errors.Is(err, store.ErrNotFound) {
		t.Fatalf("после отказов программа существует: %v", err)
	}
}

func testPlanCannotNameAnUnknownExercise(t *testing.T, newStore Factory) {
	st := newStore(t)
	ctx := context.Background()
	seedPlanCatalogue(t, st)
	user := mustUser(t, st, "unknown-exercise@example.com")

	// План, называющий несуществующее упражнение, не смог бы стать
	// тренировкой: подходу не к чему было бы привязаться.
	if _, err := st.CreatePlan(ctx, user.ID, "База", store.PlanOriginCustom,
		[]store.PlanDayInput{strengthDay(1, planExercise("no-such-exercise", 3, 8, 10))},
		planTime()); !errors.Is(err, store.ErrUnknownCode) {
		t.Fatalf("неизвестное упражнение: err = %v, ожидался ErrUnknownCode", err)
	}
	if _, err := st.ActivePlan(ctx, user.ID); !errors.Is(err, store.ErrNotFound) {
		t.Fatalf("отклонённая программа записалась: %v", err)
	}

	// То же для вида дня: он берётся из словаря видов спорта.
	if _, err := st.CreatePlan(ctx, user.ID, "База", store.PlanOriginCustom, []store.PlanDayInput{{
		Weekday: 1, Kind: "quidditch", Title: "Квиддич",
	}}, planTime()); !errors.Is(err, store.ErrUnknownCode) {
		t.Fatalf("неизвестный вид дня: err = %v", err)
	}
}

func testArchivedPlanStaysReadableAsHistory(t *testing.T, newStore Factory) {
	st := newStore(t)
	ctx := context.Background()
	seedPlanCatalogue(t, st)
	user := mustUser(t, st, "archive@example.com")

	plan, err := st.CreatePlan(ctx, user.ID, "База", store.PlanOriginCustom,
		[]store.PlanDayInput{strengthDay(1, planExercise("back-squat", 3, 8, 10))}, planTime())
	if err != nil {
		t.Fatalf("программа: %v", err)
	}

	if err := st.ArchivePlan(ctx, user.ID, plan.ID, planTime().Add(time.Hour)); err != nil {
		t.Fatalf("архивация: %v", err)
	}
	// Действующей больше нет — это нормальное состояние, а не ошибка данных.
	if _, err := st.ActivePlan(ctx, user.ID); !errors.Is(err, store.ErrNotFound) {
		t.Fatalf("после архивации программа всё ещё действует: %v", err)
	}
	// Повторная архивация не находит действующей программы и говорит об этом.
	if err := st.ArchivePlan(ctx, user.ID, plan.ID, planTime().Add(2*time.Hour)); !errors.Is(err, store.ErrNotFound) {
		t.Fatalf("повторная архивация: %v", err)
	}
	// И на месте закрытой можно завести новую.
	if _, err := st.CreatePlan(ctx, user.ID, "Новая", store.PlanOriginCustom,
		[]store.PlanDayInput{strengthDay(2, planExercise("row", 3, 8, 10))}, planTime().Add(3*time.Hour)); err != nil {
		t.Fatalf("новая программа после архивации: %v", err)
	}
}
