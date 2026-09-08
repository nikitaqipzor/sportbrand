package plans_test

import (
	"context"
	"errors"
	"testing"
	"time"

	"athletica.ai/api/internal/plans"
	"athletica.ai/api/internal/store"
	"athletica.ai/api/internal/store/memory"
)

// Понедельник 7 сентября 2026 — вся арифметика недели считается от него.
func monday() time.Time { return time.Date(2026, time.September, 7, 0, 0, 0, 0, time.UTC) }

func setup(t *testing.T) (*plans.Service, *memory.Store, store.User) {
	t.Helper()
	st := memory.New()
	ctx := context.Background()

	seed := store.ExerciseSeed{
		SchemaVersion: 1, ContentVersion: 1, ContentLocale: "ru-RU",
		FileSHA256: "0000000000000000000000000000000000000000000000000000000000000001",
		Codes: []store.ExerciseCode{
			{Kind: store.CodeSport, Code: "strength", NameRu: "Силовая", SortOrder: 1},
			{Kind: store.CodeSection, Code: "legs", NameRu: "Ноги", SortOrder: 1},
			{Kind: store.CodeTrainingGoal, Code: "get-stronger", NameRu: "Стать сильнее", SortOrder: 1},
			{Kind: store.CodeTrainingGoal, Code: "build-muscle", NameRu: "Набрать массу", SortOrder: 2},
		},
		Exercises: []store.Exercise{
			exercise("back-squat", "Приседания"),
			exercise("bench-press", "Жим лёжа"),
			exercise("row", "Тяга"),
			exercise("deadlift", "Становая"),
			exercise("press", "Жим стоя"),
		},
	}
	if _, err := st.SeedExercises(ctx, seed); err != nil {
		t.Fatalf("каталог: %v", err)
	}
	user, err := st.CreateUser(ctx, store.User{Email: "plan@example.com", PasswordHash: "x"})
	if err != nil {
		t.Fatalf("пользователь: %v", err)
	}
	return plans.NewService(st, monday), st, user
}

func exercise(id, name string) store.Exercise {
	return store.Exercise{
		ID: id, Slug: id, SchemaVersion: 1, ContentVersion: 1, ContentLocale: "ru-RU",
		ContentHash: id, Revision: 1, NameRu: name, Sport: "strength", Section: "legs",
		SortKey: name + "|" + id, SearchText: "\n" + name + "\n",
		PublicationStatus: store.PublicationPublished, ReviewStatus: store.ReviewApproved,
		MediaStatus: store.MediaApproved, Published: true,
	}
}

func catalogue() []string {
	return []string{"back-squat", "bench-press", "row", "deadlift", "press"}
}

func TestWithoutAPlanTheWeekIsStillAWeek(t *testing.T) {
	service, _, user := setup(t)

	week, err := service.Week(context.Background(), user.ID, monday().AddDate(0, 0, 3))
	if err != nil {
		t.Fatalf("неделя: %v", err)
	}

	// Программы нет — это состояние, а не ошибка: экран предложит её собрать.
	if week.Plan != nil {
		t.Fatal("программа взялась из ниоткуда")
	}
	if len(week.Days) != 7 {
		t.Fatalf("дней в неделе %d", len(week.Days))
	}
	if week.From != monday() {
		t.Fatalf("неделя начинается с %s, ожидался понедельник", week.From.Format("2006-01-02"))
	}
	if week.PlannedSessions() != 0 {
		t.Fatalf("запланировано %d тренировок без программы", week.PlannedSessions())
	}
}

func TestPlanAndLogStaySeparate(t *testing.T) {
	service, st, user := setup(t)
	ctx := context.Background()

	if _, err := service.CreateFromTemplate(ctx, user.ID, "strength-3", catalogue()); err != nil {
		t.Fatalf("шаблон: %v", err)
	}
	// Понедельник запланирован, тренировка сделана в среду — то есть
	// понедельник пропущен, и это обязано быть видно.
	workout, _, err := st.CreateWorkout(ctx, store.Workout{
		ID: "22222222-2222-4222-8222-222222222222", UserID: user.ID,
		Status: store.StatusActive, CreatedAt: monday().AddDate(0, 0, 2).Add(18 * time.Hour),
	})
	if err != nil {
		t.Fatalf("тренировка: %v", err)
	}
	if _, err := st.SetWorkoutStatus(ctx, user.ID, workout.ID,
		[]string{store.StatusActive}, store.StatusCompleted, monday().AddDate(0, 0, 2)); err != nil {
		t.Fatalf("завершение: %v", err)
	}

	week, err := service.Week(ctx, user.ID, monday())
	if err != nil {
		t.Fatalf("неделя: %v", err)
	}

	if week.PlannedSessions() != 3 {
		t.Fatalf("запланировано %d, шаблон обещал три", week.PlannedSessions())
	}
	if week.CompletedSessions() != 1 {
		t.Fatalf("выполнено %d, сделана одна", week.CompletedSessions())
	}

	// Понедельник: план есть, тренировки нет — пропуск.
	if week.Days[0].Planned == nil || len(week.Days[0].Workouts) != 0 {
		t.Fatalf("понедельник: %+v", week.Days[0])
	}
	// Среда: и план, и тренировка.
	if week.Days[2].Planned == nil || len(week.Days[2].Workouts) != 1 {
		t.Fatalf("среда: %+v", week.Days[2])
	}
}

func TestRestDayIsARowNotAnAbsence(t *testing.T) {
	service, _, user := setup(t)
	ctx := context.Background()

	if _, err := service.CreateFromTemplate(ctx, user.ID, "strength-3", catalogue()); err != nil {
		t.Fatalf("шаблон: %v", err)
	}

	week, err := service.Week(ctx, user.ID, monday())
	if err != nil {
		t.Fatalf("неделя: %v", err)
	}

	// Вторник — заявленный день отдыха: строка есть, и она это говорит.
	tuesday := week.Days[1]
	if tuesday.Planned == nil {
		t.Fatal("день отдыха пропал из недели")
	}
	if !tuesday.Planned.Rest() {
		t.Fatalf("вторник: %+v, ожидался отдых", tuesday.Planned)
	}
	// Суббота планом не описана вовсе — это другое состояние.
	if week.Days[5].Planned != nil {
		t.Fatalf("суббота описана планом: %+v", week.Days[5].Planned)
	}
}

func TestTemplateWritesOnlyExercisesThatExist(t *testing.T) {
	service, _, user := setup(t)
	ctx := context.Background()

	_, err := service.CreateFromTemplate(ctx, user.ID, "strength-3", []string{"no-such-exercise"})

	if !errors.Is(err, store.ErrUnknownCode) {
		t.Fatalf("err = %v, ожидался ErrUnknownCode", err)
	}
	// План не должен был появиться даже частично.
	if _, err := service.Plan(ctx, user.ID); !errors.Is(err, plans.ErrNoPlan) {
		t.Fatalf("после отказа программа существует: %v", err)
	}
}

func TestUnknownTemplateIsRefused(t *testing.T) {
	service, _, user := setup(t)

	_, err := service.CreateFromTemplate(context.Background(), user.ID, "ai-generated-perfect-week", catalogue())

	if !errors.Is(err, plans.ErrUnknownTemplate) {
		t.Fatalf("err = %v, ожидался ErrUnknownTemplate", err)
	}
}

func TestTemplatesMatchingTheGoalComeFirst(t *testing.T) {
	service, st, user := setup(t)
	ctx := context.Background()

	if _, _, err := st.SetUserGoal(ctx, user.ID, "build-muscle", monday()); err != nil {
		t.Fatalf("цель: %v", err)
	}

	offered, goal, err := service.SuggestTemplates(ctx, user.ID)
	if err != nil {
		t.Fatalf("шаблоны: %v", err)
	}

	if goal != "build-muscle" {
		t.Fatalf("цель %q", goal)
	}
	if offered[0].Goal != "build-muscle" {
		t.Fatalf("первым предложен %q", offered[0].Key)
	}
	// Ничего не скрыто: человек с целью «масса» вправе выбрать два дня.
	if len(offered) != len(plans.Templates) {
		t.Fatalf("предложено %d шаблонов из %d", len(offered), len(plans.Templates))
	}
}

func TestEveryTemplateExplainsItself(t *testing.T) {
	for _, template := range plans.Templates {
		if template.Explanation == "" {
			t.Errorf("шаблон %q не объясняет, что он такое", template.Key)
		}
		// Заявленное число тренировочных дней обязано совпадать с планом,
		// иначе экран пообещает одно, а создаст другое.
		days := template.Build([]string{"back-squat", "bench-press", "row", "deadlift", "press"})
		training := 0
		for _, day := range days {
			if day.Kind != store.PlanKindRest {
				training++
			}
			if !store.ValidPlanDay(day) {
				t.Errorf("шаблон %q строит недопустимый день: %+v", template.Key, day)
			}
		}
		if training != template.Days {
			t.Errorf("шаблон %q обещает %d дней, строит %d", template.Key, template.Days, training)
		}
	}
}

func TestDayReturnsNothingForAnUnplannedWeekday(t *testing.T) {
	service, _, user := setup(t)
	ctx := context.Background()

	if _, err := service.CreateFromTemplate(ctx, user.ID, "general-2", catalogue()); err != nil {
		t.Fatalf("шаблон: %v", err)
	}

	// Вторник шаблон описывает, понедельник — нет.
	planned, err := service.Day(ctx, user.ID, monday().AddDate(0, 0, 1))
	if err != nil || planned == nil {
		t.Fatalf("вторник: %+v, err = %v", planned, err)
	}
	empty, err := service.Day(ctx, user.ID, monday())
	if err != nil {
		t.Fatalf("понедельник: %v", err)
	}
	if empty != nil {
		t.Fatalf("понедельник описан планом: %+v", empty)
	}
}

func TestWeekStartsOnMondayWhicheverDayIsAsked(t *testing.T) {
	service, _, user := setup(t)

	for offset := 0; offset < 7; offset++ {
		week, err := service.Week(context.Background(), user.ID, monday().AddDate(0, 0, offset))
		if err != nil {
			t.Fatalf("неделя +%d: %v", offset, err)
		}
		if !week.From.Equal(monday()) {
			t.Fatalf("день +%d дал неделю с %s", offset, week.From.Format("2006-01-02"))
		}
	}

	// Воскресенье принадлежит уходящей неделе, а не следующей: в ISO это
	// седьмой день, а не первый.
	sunday := monday().AddDate(0, 0, 6)
	if plans.ISOWeekday(sunday) != 7 {
		t.Fatalf("воскресенье = %d", plans.ISOWeekday(sunday))
	}
	week, err := service.Week(context.Background(), user.ID, sunday)
	if err != nil {
		t.Fatalf("неделя: %v", err)
	}
	if !week.From.Equal(monday()) {
		t.Fatalf("воскресенье отнесено к неделе с %s", week.From.Format("2006-01-02"))
	}
}
