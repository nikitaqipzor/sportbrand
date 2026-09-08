package httpapi_test

import (
	"net/http"
	"testing"
)

// Питание через HTTP.
//
// Главное здесь — то, чего в ответе нет: цели дня, целей по макросам и
// придуманной калорийности. Всё это рисовал прототип, и ничего из этого никто
// не считал.

func mealBody(over map[string]any) map[string]any {
	body := map[string]any{
		"id":    "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
		"date":  "2026-09-07",
		"slot":  "breakfast",
		"title": "Творог",
		"kcal":  242,
	}
	for key, value := range over {
		body[key] = value
	}
	return body
}

func TestNutritionDayStartsEmpty(t *testing.T) {
	h := newHarness(t, nil)
	user := h.register("food@example.com", "correct-horse-battery")

	res := h.send(request{method: http.MethodGet, path: basePath + "/nutrition?date=2026-09-07", token: user.accessToken})

	if res.status != http.StatusOK {
		t.Fatalf("status %d (body %s)", res.status, res.body)
	}
	body := res.json(t)
	if len(body["meals"].([]any)) != 0 {
		t.Fatalf("еда взялась из ниоткуда: %s", res.body)
	}
	// Цели дня нет и быть не может: приложение не знает, сколько человеку есть.
	for _, invented := range []string{"kcalTarget", "target", "goalKcal", "macroTargets"} {
		if _, present := body[invented]; present {
			t.Errorf("в ответе есть %q — этого числа никто не считал", invented)
		}
	}
}

func TestMealWithoutNumbersIsStillRecorded(t *testing.T) {
	h := newHarness(t, nil)
	user := h.register("food@example.com", "correct-horse-battery")

	h.send(request{
		method: http.MethodPost, path: basePath + "/nutrition/meals", token: user.accessToken,
		body: mealBody(nil),
	})
	// Базы продуктов нет, и человек не обязан знать калорийность всего.
	h.send(request{
		method: http.MethodPost, path: basePath + "/nutrition/meals", token: user.accessToken,
		body: mealBody(map[string]any{
			"id": "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", "slot": "dinner",
			"title": "Ужин у мамы", "kcal": nil,
		}),
	})

	res := h.send(request{method: http.MethodGet, path: basePath + "/nutrition?date=2026-09-07", token: user.accessToken})
	body := res.json(t)
	totals := body["totals"].(map[string]any)

	if totals["entries"].(float64) != 2 {
		t.Fatalf("записей %v", totals["entries"])
	}
	// Итог сложен по одной записи из двух — и сводка обязана это сказать,
	// иначе 242 ккал читаются как весь день.
	if totals["entriesWithNumbers"].(float64) != 1 {
		t.Fatalf("записей с числами %v, ожидалась одна: %s", totals["entriesWithNumbers"], res.body)
	}
	if totals["kcal"].(float64) != 242 {
		t.Fatalf("калорий %v", totals["kcal"])
	}
	// Неизвестная калорийность осталась null, а не превратилась в ноль.
	meals := body["meals"].([]any)
	for _, raw := range meals {
		meal := raw.(map[string]any)
		if meal["title"] == "Ужин у мамы" && meal["kcal"] != nil {
			t.Fatalf("неизвестные калории стали числом: %v", meal["kcal"])
		}
	}
}

func TestMealRetryDoesNotDuplicate(t *testing.T) {
	h := newHarness(t, nil)
	user := h.register("food@example.com", "correct-horse-battery")

	first := h.send(request{
		method: http.MethodPost, path: basePath + "/nutrition/meals", token: user.accessToken,
		body: mealBody(nil),
	})
	second := h.send(request{
		method: http.MethodPost, path: basePath + "/nutrition/meals", token: user.accessToken,
		body: mealBody(map[string]any{"kcal": 999}),
	})

	if first.status != http.StatusCreated {
		t.Fatalf("первая запись: %d", first.status)
	}
	if second.status != http.StatusOK {
		t.Fatalf("повтор: %d, want 200 (body %s)", second.status, second.body)
	}

	res := h.send(request{method: http.MethodGet, path: basePath + "/nutrition?date=2026-09-07", token: user.accessToken})
	if len(res.json(t)["meals"].([]any)) != 1 {
		t.Fatalf("повтор завёл вторую порцию: %s", res.body)
	}
}

func TestMealCanBeRemoved(t *testing.T) {
	h := newHarness(t, nil)
	user := h.register("food@example.com", "correct-horse-battery")
	created := h.send(request{
		method: http.MethodPost, path: basePath + "/nutrition/meals", token: user.accessToken,
		body: mealBody(nil),
	})
	id := created.str(t, "id")

	res := h.send(request{
		method: http.MethodDelete, path: basePath + "/nutrition/meals/" + id, token: user.accessToken,
	})
	if res.status != http.StatusNoContent {
		t.Fatalf("удаление: %d (body %s)", res.status, res.body)
	}

	day := h.send(request{method: http.MethodGet, path: basePath + "/nutrition?date=2026-09-07", token: user.accessToken})
	if len(day.json(t)["meals"].([]any)) != 0 {
		t.Fatalf("запись осталась: %s", day.body)
	}
}

func TestWaterIsReplacedNotAccumulated(t *testing.T) {
	h := newHarness(t, nil)
	user := h.register("water@example.com", "correct-horse-battery")

	h.send(request{
		method: http.MethodPut, path: basePath + "/nutrition/water", token: user.accessToken,
		body: map[string]any{"date": "2026-09-07", "waterMl": 750},
	})
	res := h.send(request{
		method: http.MethodPut, path: basePath + "/nutrition/water", token: user.accessToken,
		body: map[string]any{"date": "2026-09-07", "waterMl": 1000},
	})

	if res.status != http.StatusOK {
		t.Fatalf("status %d (body %s)", res.status, res.body)
	}
	if res.json(t)["waterMl"].(float64) != 1000 {
		t.Fatalf("вода %v, ожидалась 1000", res.json(t)["waterMl"])
	}
}

// Единственное расчётное число экрана появляется только когда его есть из чего
// посчитать — и приходит вместе с названием формулы и её входами.
func TestRestingEnergyNeedsTheWholeProfile(t *testing.T) {
	h := newHarness(t, nil)
	user := h.register("energy@example.com", "correct-horse-battery")

	empty := h.send(request{method: http.MethodGet, path: basePath + "/nutrition", token: user.accessToken})
	if empty.json(t)["restingEnergy"] != nil {
		t.Fatalf("расход посчитан по пустому профилю: %s", empty.body)
	}

	// Половина данных — всё ещё нечем считать.
	h.send(request{
		method: http.MethodPatch, path: basePath + "/profile", token: user.accessToken,
		body: map[string]any{"weightKg": 74, "heightCm": 178},
	})
	half := h.send(request{method: http.MethodGet, path: basePath + "/nutrition", token: user.accessToken})
	if half.json(t)["restingEnergy"] != nil {
		t.Fatalf("расход посчитан без возраста и пола: %s", half.body)
	}

	h.send(request{
		method: http.MethodPatch, path: basePath + "/profile", token: user.accessToken,
		body: map[string]any{"birthYear": 1994, "sex": "male"},
	})
	full := h.send(request{method: http.MethodGet, path: basePath + "/nutrition", token: user.accessToken})
	energy, ok := full.json(t)["restingEnergy"].(map[string]any)
	if !ok {
		t.Fatalf("расход не посчитан при полном профиле: %s", full.body)
	}
	// Формула названа, и рядом стоит то, из чего число посчитано: иначе его
	// нельзя проверить.
	if energy["formula"] == "" || energy["formula"] == nil {
		t.Fatalf("формула не названа: %s", full.body)
	}
	inputs := energy["inputs"].(map[string]any)
	for _, key := range []string{"weightKg", "heightCm", "age"} {
		if _, present := inputs[key]; !present {
			t.Errorf("во входах нет %q", key)
		}
	}
	// 10·74 + 6,25·178 − 5·32 + 5 = 1697,5 → 1698. Число проверяется точно:
	// формула названа на экране, и человек вправе пересчитать её сам.
	if energy["kcal"].(float64) != 1698 {
		t.Fatalf("расход %v, ожидалось 1698", energy["kcal"])
	}
}

func TestNutritionIsPrivate(t *testing.T) {
	h := newHarness(t, nil)
	mine := h.register("mine-food@example.com", "correct-horse-battery")
	other := h.register("other-food@example.com", "correct-horse-battery")

	created := h.send(request{
		method: http.MethodPost, path: basePath + "/nutrition/meals", token: mine.accessToken,
		body: mealBody(nil),
	})

	day := h.send(request{method: http.MethodGet, path: basePath + "/nutrition?date=2026-09-07", token: other.accessToken})
	if len(day.json(t)["meals"].([]any)) != 0 {
		t.Fatalf("чужая еда видна: %s", day.body)
	}
	// И чужую запись нельзя удалить, даже зная идентификатор.
	res := h.send(request{
		method: http.MethodDelete, path: basePath + "/nutrition/meals/" + created.str(t, "id"),
		token: other.accessToken,
	})
	if res.status != http.StatusNotFound {
		t.Fatalf("чужая запись удалена: %d", res.status)
	}
}
