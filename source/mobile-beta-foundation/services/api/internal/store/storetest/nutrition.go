package storetest

import (
	"context"
	"errors"
	"testing"
	"time"

	"athletica.ai/api/internal/ids"
	"athletica.ai/api/internal/store"
)

// Питание. Главное правило домена: неизвестное число — не ноль. Сводка обязана
// говорить, по скольким записям она сложена, иначе она читается как весь день.

func mealDay() time.Time { return time.Date(2026, time.September, 7, 0, 0, 0, 0, time.UTC) }

func kcalPtr(value int) *int { return &value }

func meal(userID, slot, title string, kcal *int) store.MealEntry {
	return store.MealEntry{
		ID: ids.NewUUID(), UserID: userID, Date: mealDay(),
		Slot: slot, Title: title, Kcal: kcal,
	}
}

func testMealEntryIsIdempotent(t *testing.T, newStore Factory) {
	st := newStore(t)
	ctx := context.Background()
	user := mustUser(t, st, "meals@example.com")

	entry := meal(user.ID, store.MealBreakfast, "Творог", kcalPtr(242))
	first, created, err := st.AddMealEntry(ctx, entry)
	if err != nil || !created {
		t.Fatalf("первая запись: created=%v err=%v", created, err)
	}

	repeat := entry
	repeat.Title = "Что-то другое"
	second, created, err := st.AddMealEntry(ctx, repeat)
	if err != nil {
		t.Fatalf("повтор: %v", err)
	}
	if created {
		t.Fatal("повтор завёл вторую порцию")
	}
	if second.Title != first.Title {
		t.Fatalf("повтор переписал запись: %q", second.Title)
	}
}

func testUnknownCaloriesAreNotZero(t *testing.T, newStore Factory) {
	st := newStore(t)
	ctx := context.Background()
	user := mustUser(t, st, "unknown-kcal@example.com")

	// Два приёма с числами и один без: базы продуктов нет, и человек не обязан
	// знать калорийность всего.
	for _, entry := range []store.MealEntry{
		meal(user.ID, store.MealBreakfast, "Творог", kcalPtr(242)),
		meal(user.ID, store.MealLunch, "Рис с курицей", kcalPtr(615)),
		meal(user.ID, store.MealDinner, "Ужин у мамы", nil),
	} {
		if _, _, err := st.AddMealEntry(ctx, entry); err != nil {
			t.Fatalf("запись: %v", err)
		}
	}

	day, err := st.NutritionDay(ctx, user.ID, mealDay())
	if err != nil {
		t.Fatalf("день: %v", err)
	}
	totals := day.Totals()

	if totals.Entries != 3 {
		t.Fatalf("записей %d", totals.Entries)
	}
	// Сумма сложена по двум записям из трёх, и сводка обязана это сказать:
	// иначе 857 ккал читались бы как весь день.
	if totals.WithNumbers != 2 {
		t.Fatalf("записей с числами %d, ожидалось две", totals.WithNumbers)
	}
	if totals.Kcal != 857 {
		t.Fatalf("калорий %d, ожидалось 857", totals.Kcal)
	}
	// Запись без чисел сохранилась целиком: она всё равно факт дня.
	for _, entry := range day.Meals {
		if entry.Title == "Ужин у мамы" && entry.HasNumbers() {
			t.Fatal("у записи без чисел появились числа")
		}
	}
}

func testMealsComeInTheOrderOfTheDay(t *testing.T, newStore Factory) {
	st := newStore(t)
	ctx := context.Background()
	user := mustUser(t, st, "order@example.com")

	// Записаны вразнобой — вернуться должны по порядку дня.
	for _, slot := range []string{store.MealSnack, store.MealDinner, store.MealBreakfast, store.MealLunch} {
		if _, _, err := st.AddMealEntry(ctx, meal(user.ID, slot, slot, nil)); err != nil {
			t.Fatalf("запись %s: %v", slot, err)
		}
	}

	day, err := st.NutritionDay(ctx, user.ID, mealDay())
	if err != nil {
		t.Fatalf("день: %v", err)
	}
	got := make([]string, 0, len(day.Meals))
	for _, entry := range day.Meals {
		got = append(got, entry.Slot)
	}
	want := []string{store.MealBreakfast, store.MealLunch, store.MealDinner, store.MealSnack}
	for i := range want {
		if i >= len(got) || got[i] != want[i] {
			t.Fatalf("порядок приёмов: %v, ожидался %v", got, want)
		}
	}
}

func testMealRejectsImpossibleValues(t *testing.T, newStore Factory) {
	st := newStore(t)
	ctx := context.Background()
	user := mustUser(t, st, "bad-meal@example.com")

	cases := map[string]func(*store.MealEntry){
		"неизвестный приём пищи":      func(m *store.MealEntry) { m.Slot = "второй завтрак" },
		"пустое название":             func(m *store.MealEntry) { m.Title = "" },
		"отрицательные калории":       func(m *store.MealEntry) { m.Kcal = kcalPtr(-100) },
		"калорий больше десяти тысяч": func(m *store.MealEntry) { m.Kcal = kcalPtr(50000) },
	}
	for name, breakIt := range cases {
		entry := meal(user.ID, store.MealBreakfast, "Творог", nil)
		breakIt(&entry)
		if _, _, err := st.AddMealEntry(ctx, entry); !errors.Is(err, store.ErrInvalidValue) {
			t.Errorf("%s: err = %v, ожидался ErrInvalidValue", name, err)
		}
	}

	day, err := st.NutritionDay(ctx, user.ID, mealDay())
	if err != nil {
		t.Fatalf("день: %v", err)
	}
	if len(day.Meals) != 0 {
		t.Fatalf("после отказов сохранилось %d записей", len(day.Meals))
	}
}

func testMealIsDeletedOutright(t *testing.T, newStore Factory) {
	st := newStore(t)
	ctx := context.Background()
	user := mustUser(t, st, "delete-meal@example.com")

	entry, _, err := st.AddMealEntry(ctx, meal(user.ID, store.MealBreakfast, "Творог", kcalPtr(242)))
	if err != nil {
		t.Fatalf("запись: %v", err)
	}

	// В отличие от подхода, приём пищи удаляется начисто: на него ничего не
	// ссылается, а «я этого не ел» заслуживает чистого удаления.
	if err := st.DeleteMealEntry(ctx, user.ID, entry.ID); err != nil {
		t.Fatalf("удаление: %v", err)
	}
	day, err := st.NutritionDay(ctx, user.ID, mealDay())
	if err != nil {
		t.Fatalf("день: %v", err)
	}
	if len(day.Meals) != 0 {
		t.Fatalf("после удаления осталось %d записей", len(day.Meals))
	}
	// Повторное удаление честно говорит, что удалять нечего.
	if err := st.DeleteMealEntry(ctx, user.ID, entry.ID); !errors.Is(err, store.ErrNotFound) {
		t.Fatalf("повторное удаление: %v", err)
	}
}

func testNutritionIsUserScoped(t *testing.T, newStore Factory) {
	st := newStore(t)
	ctx := context.Background()
	mine := mustUser(t, st, "mine-meal@example.com")
	other := mustUser(t, st, "other-meal@example.com")

	entry, _, err := st.AddMealEntry(ctx, meal(mine.ID, store.MealBreakfast, "Творог", kcalPtr(242)))
	if err != nil {
		t.Fatalf("запись: %v", err)
	}
	if _, err := st.SetWater(ctx, mine.ID, mealDay(), 1500); err != nil {
		t.Fatalf("вода: %v", err)
	}

	day, err := st.NutritionDay(ctx, other.ID, mealDay())
	if err != nil {
		t.Fatalf("чужой день: %v", err)
	}
	if len(day.Meals) != 0 || day.WaterMl != 0 {
		t.Fatalf("чужое питание видно: %+v", day)
	}
	// И чужую запись нельзя удалить, даже зная идентификатор.
	if err := st.DeleteMealEntry(ctx, other.ID, entry.ID); !errors.Is(err, store.ErrNotFound) {
		t.Fatalf("чужая запись удалена: %v", err)
	}
}

func testWaterIsACounterNotAList(t *testing.T, newStore Factory) {
	st := newStore(t)
	ctx := context.Background()
	user := mustUser(t, st, "water@example.com")

	if _, err := st.SetWater(ctx, user.ID, mealDay(), 750); err != nil {
		t.Fatalf("вода: %v", err)
	}
	// Второй вызов заменяет, а не добавляет: это счётчик, а не список событий.
	stored, err := st.SetWater(ctx, user.ID, mealDay(), 1000)
	if err != nil {
		t.Fatalf("вода: %v", err)
	}
	if stored != 1000 {
		t.Fatalf("вода = %d", stored)
	}

	day, err := st.NutritionDay(ctx, user.ID, mealDay())
	if err != nil {
		t.Fatalf("день: %v", err)
	}
	if day.WaterMl != 1000 {
		t.Fatalf("в дне воды %d", day.WaterMl)
	}
	// Другой день — другой счётчик.
	other, err := st.NutritionDay(ctx, user.ID, mealDay().AddDate(0, 0, 1))
	if err != nil {
		t.Fatalf("следующий день: %v", err)
	}
	if other.WaterMl != 0 {
		t.Fatalf("вода перетекла в следующий день: %d", other.WaterMl)
	}
	if _, err := st.SetWater(ctx, user.ID, mealDay(), -100); !errors.Is(err, store.ErrInvalidValue) {
		t.Fatalf("отрицательная вода: %v", err)
	}
}
