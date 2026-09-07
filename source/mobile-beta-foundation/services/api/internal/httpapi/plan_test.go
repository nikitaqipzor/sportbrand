package httpapi_test

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"net/http"
	"testing"

	"athletica.ai/api/internal/store"
)

// Домен «План» через HTTP. Проверяется то же, что и в сервисе, но на границе:
// форма дня, изоляция по владельцу и главное — что план и журнал приходят
// раздельно.

func (h *harness) seedPlanCatalogue(t *testing.T) {
	t.Helper()
	sum := sha256.Sum256([]byte("httpapi-plan"))
	exercise := func(id, name string) store.Exercise {
		return store.Exercise{
			ID: id, Slug: id, SchemaVersion: 1, ContentVersion: 1, ContentLocale: "ru-RU",
			ContentHash: id, Revision: 1, NameRu: name, Sport: "strength", Section: "legs",
			SortKey: name + "|" + id, SearchText: "\n" + name + "\n",
			PublicationStatus: store.PublicationPublished, ReviewStatus: store.ReviewApproved,
			MediaStatus: store.MediaApproved, Published: true,
		}
	}
	_, err := h.store.SeedExercises(context.Background(), store.ExerciseSeed{
		SchemaVersion: 1, ContentVersion: 1, ContentLocale: "ru-RU",
		FileSHA256: hex.EncodeToString(sum[:]),
		Codes: []store.ExerciseCode{
			{Kind: store.CodeSport, Code: "strength", NameRu: "Силовая", SortOrder: 1},
			{Kind: store.CodeSection, Code: "legs", NameRu: "Ноги", SortOrder: 1},
			{Kind: store.CodeTrainingGoal, Code: "get-stronger", NameRu: "Стать сильнее", SortOrder: 1},
		},
		Exercises: []store.Exercise{
			exercise("back-squat", "Приседания"),
			exercise("bench-press", "Жим лёжа"),
			exercise("row", "Тяга"),
			exercise("deadlift", "Становая"),
			exercise("press", "Жим стоя"),
		},
	})
	if err != nil {
		t.Fatalf("seed plan catalogue: %v", err)
	}
}

func planDay(weekday int, exerciseID string) map[string]any {
	return map[string]any{
		"weekday": weekday, "kind": "strength", "title": "Силовая",
		"exercises": []map[string]any{
			{"exerciseId": exerciseID, "targetSets": 3, "repMin": 8, "repMax": 10},
		},
	}
}

func TestPlanStartsAbsentRatherThanMissing(t *testing.T) {
	h := newHarness(t, nil)
	user := h.register("plan@example.com", "correct-horse-battery")

	res := h.send(request{method: http.MethodGet, path: basePath + "/plan", token: user.accessToken})

	// Программы ещё нет — это обычное состояние нового аккаунта, а не 404.
	if res.status != http.StatusOK {
		t.Fatalf("status %d, want 200 (body %s)", res.status, res.body)
	}
	if res.json(t)["plan"] != nil {
		t.Fatalf("программа взялась из ниоткуда: %s", res.body)
	}
}

func TestPlanIsCreatedAndReadBack(t *testing.T) {
	h := newHarness(t, nil)
	h.seedPlanCatalogue(t)
	user := h.register("plan@example.com", "correct-horse-battery")

	created := h.send(request{
		method: http.MethodPost, path: basePath + "/plan", token: user.accessToken,
		body: map[string]any{"name": "База", "days": []map[string]any{
			planDay(1, "back-squat"),
			{"weekday": 2, "kind": "rest", "title": "Отдых"},
		}},
	})
	if created.status != http.StatusCreated {
		t.Fatalf("status %d, want 201 (body %s)", created.status, created.body)
	}

	res := h.send(request{method: http.MethodGet, path: basePath + "/plan", token: user.accessToken})
	plan := res.json(t)["plan"].(map[string]any)
	days := plan["days"].([]any)
	if len(days) != 2 {
		t.Fatalf("дней %d, ожидалось два: %s", len(days), res.body)
	}
	// День отдыха приходит с отдельным признаком: клиент рисует его иначе и не
	// обязан знать про строку "rest".
	rest := days[1].(map[string]any)
	if rest["rest"] != true {
		t.Fatalf("день отдыха не помечен: %s", res.body)
	}
	if len(rest["exercises"].([]any)) != 0 {
		t.Fatalf("в дне отдыха есть упражнения: %s", res.body)
	}
}

func TestSecondPlanReplacesTheFirst(t *testing.T) {
	h := newHarness(t, nil)
	h.seedPlanCatalogue(t)
	user := h.register("plan@example.com", "correct-horse-battery")

	first := h.send(request{
		method: http.MethodPost, path: basePath + "/plan", token: user.accessToken,
		body: map[string]any{"name": "Первая", "days": []map[string]any{planDay(1, "back-squat")}},
	})
	second := h.send(request{
		method: http.MethodPost, path: basePath + "/plan", token: user.accessToken,
		body: map[string]any{"name": "Вторая", "days": []map[string]any{planDay(3, "row")}},
	})
	if second.status != http.StatusCreated {
		t.Fatalf("вторая программа: %d %s", second.status, second.body)
	}

	// Действующая ровно одна, и клиенту не пришлось выстраивать два вызова,
	// чтобы это обеспечить.
	res := h.send(request{method: http.MethodGet, path: basePath + "/plan", token: user.accessToken})
	plan := res.json(t)["plan"].(map[string]any)
	if plan["name"] != "Вторая" {
		t.Fatalf("действует %q", plan["name"])
	}
	if plan["id"] == first.json(t)["plan"].(map[string]any)["id"] {
		t.Fatal("вторая программа переиспользовала идентификатор первой")
	}
}

func TestPlanDayIsReplacedWholeOverHTTP(t *testing.T) {
	h := newHarness(t, nil)
	h.seedPlanCatalogue(t)
	user := h.register("plan@example.com", "correct-horse-battery")

	h.send(request{
		method: http.MethodPost, path: basePath + "/plan", token: user.accessToken,
		body: map[string]any{"name": "База", "days": []map[string]any{planDay(1, "back-squat")}},
	})

	res := h.send(request{
		method: http.MethodPut, path: basePath + "/plan/days/1", token: user.accessToken,
		body: map[string]any{
			"kind": "strength", "title": "Силовая",
			"exercises": []map[string]any{
				{"exerciseId": "row", "targetSets": 4, "repMin": 6, "repMax": 8},
				{"exerciseId": "press", "targetSets": 3, "repMin": 8, "repMax": 12},
			},
		},
	})
	if res.status != http.StatusOK {
		t.Fatalf("status %d, want 200 (body %s)", res.status, res.body)
	}
	exercises := res.json(t)["exercises"].([]any)
	if len(exercises) != 2 {
		t.Fatalf("упражнений %d: %s", len(exercises), res.body)
	}
	// Порядок в теле и есть порядок в дне.
	if exercises[0].(map[string]any)["exerciseId"] != "row" {
		t.Fatalf("первым стоит %v", exercises[0])
	}
}

func TestPlanDayBodyCannotContradictThePath(t *testing.T) {
	h := newHarness(t, nil)
	h.seedPlanCatalogue(t)
	user := h.register("plan@example.com", "correct-horse-battery")
	h.send(request{
		method: http.MethodPost, path: basePath + "/plan", token: user.accessToken,
		body: map[string]any{"name": "База", "days": []map[string]any{planDay(1, "back-squat")}},
	})

	res := h.send(request{
		method: http.MethodPut, path: basePath + "/plan/days/1", token: user.accessToken,
		body: planDay(5, "row"),
	})

	// Адрес — источник истины. Тело, спорящее с ним, отвергается, а не
	// трактуется молча в чью-то пользу.
	if res.status != http.StatusUnprocessableEntity {
		t.Fatalf("status %d, want 422 (body %s)", res.status, res.body)
	}
}

func TestPlanRefusesAnExerciseTheCatalogueDoesNotHave(t *testing.T) {
	h := newHarness(t, nil)
	h.seedPlanCatalogue(t)
	user := h.register("plan@example.com", "correct-horse-battery")

	res := h.send(request{
		method: http.MethodPost, path: basePath + "/plan", token: user.accessToken,
		body: map[string]any{"name": "База", "days": []map[string]any{planDay(1, "no-such-exercise")}},
	})

	if res.status != http.StatusUnprocessableEntity {
		t.Fatalf("status %d, want 422 (body %s)", res.status, res.body)
	}
	// Отклонённая программа не должна была появиться даже частично.
	after := h.send(request{method: http.MethodGet, path: basePath + "/plan", token: user.accessToken})
	if after.json(t)["plan"] != nil {
		t.Fatalf("отклонённая программа записалась: %s", after.body)
	}
}

func TestPlanIsPrivateToItsOwner(t *testing.T) {
	h := newHarness(t, nil)
	h.seedPlanCatalogue(t)
	mine := h.register("mine@example.com", "correct-horse-battery")
	other := h.register("other@example.com", "correct-horse-battery")

	h.send(request{
		method: http.MethodPost, path: basePath + "/plan", token: mine.accessToken,
		body: map[string]any{"name": "Моя", "days": []map[string]any{planDay(1, "back-squat")}},
	})

	res := h.send(request{method: http.MethodGet, path: basePath + "/plan", token: other.accessToken})
	if res.json(t)["plan"] != nil {
		t.Fatalf("чужая программа видна: %s", res.body)
	}
	// И чужой день нельзя переписать: ответ тот же, что у несуществующего.
	replaced := h.send(request{
		method: http.MethodPut, path: basePath + "/plan/days/1", token: other.accessToken,
		body: map[string]any{"kind": "rest", "title": "Отдых"},
	})
	if replaced.status != http.StatusNotFound {
		t.Fatalf("status %d, want 404 (body %s)", replaced.status, replaced.body)
	}
}

// Самая важная проверка домена: неделя показывает и план, и журнал, не
// смешивая их. Пропущенный день обязан быть отличим от незапланированного.
func TestWeekShowsPlanAndLogSeparately(t *testing.T) {
	h := newHarness(t, nil)
	h.seedPlanCatalogue(t)
	user := h.register("week@example.com", "correct-horse-battery")

	h.send(request{
		method: http.MethodPost, path: basePath + "/plan", token: user.accessToken,
		body: map[string]any{"name": "База", "days": []map[string]any{
			planDay(1, "back-squat"), planDay(3, "row"),
		}},
	})

	res := h.send(request{method: http.MethodGet, path: basePath + "/week?date=2026-09-09", token: user.accessToken})
	if res.status != http.StatusOK {
		t.Fatalf("status %d (body %s)", res.status, res.body)
	}
	body := res.json(t)
	if body["from"] != "2026-09-07" {
		t.Fatalf("неделя начинается с %v, ожидался понедельник", body["from"])
	}
	days := body["days"].([]any)
	if len(days) != 7 {
		t.Fatalf("дней %d", len(days))
	}
	if body["plannedSessions"].(float64) != 2 {
		t.Fatalf("запланировано %v", body["plannedSessions"])
	}
	// Тренировок не было — и число это говорит прямо, а не подставляет план.
	if body["completedSessions"].(float64) != 0 {
		t.Fatalf("выполнено %v без единой тренировки", body["completedSessions"])
	}
	monday := days[0].(map[string]any)
	if monday["planned"] == nil {
		t.Fatalf("понедельник без плана: %s", res.body)
	}
	if len(monday["workouts"].([]any)) != 0 {
		t.Fatalf("в понедельник нашлись тренировки: %s", res.body)
	}
	// Вторник планом не описан — это не то же самое, что пропуск.
	if days[1].(map[string]any)["planned"] != nil {
		t.Fatalf("вторник описан планом: %s", res.body)
	}
}

func TestTemplatesExplainThemselves(t *testing.T) {
	h := newHarness(t, nil)
	h.seedPlanCatalogue(t)
	user := h.register("templates@example.com", "correct-horse-battery")

	res := h.send(request{method: http.MethodGet, path: basePath + "/plan/templates", token: user.accessToken})

	if res.status != http.StatusOK {
		t.Fatalf("status %d (body %s)", res.status, res.body)
	}
	items := res.json(t)["items"].([]any)
	if len(items) == 0 {
		t.Fatalf("шаблонов нет: %s", res.body)
	}
	for _, raw := range items {
		item := raw.(map[string]any)
		// Человек, которому предлагают программу, вправе знать, почему её.
		if item["explanation"] == "" || item["explanation"] == nil {
			t.Fatalf("шаблон без объяснения: %v", item)
		}
		if item["days"] == nil {
			t.Fatalf("шаблон не говорит, сколько дней: %v", item)
		}
	}
}

func TestPlanFromTemplateBuildsARealWeek(t *testing.T) {
	h := newHarness(t, nil)
	h.seedPlanCatalogue(t)
	user := h.register("template@example.com", "correct-horse-battery")

	res := h.send(request{
		method: http.MethodPost, path: basePath + "/plan/from-template", token: user.accessToken,
		body: map[string]any{
			"template":  "strength-3",
			"exercises": []string{"back-squat", "bench-press", "row", "deadlift"},
		},
	})

	if res.status != http.StatusCreated {
		t.Fatalf("status %d, want 201 (body %s)", res.status, res.body)
	}
	plan := res.json(t)["plan"].(map[string]any)
	if plan["origin"] != "template" {
		t.Fatalf("origin %v", plan["origin"])
	}
	days := plan["days"].([]any)
	training := 0
	for _, raw := range days {
		if raw.(map[string]any)["rest"] != true {
			training++
		}
	}
	if training != 3 {
		t.Fatalf("тренировочных дней %d, шаблон обещал три: %s", training, res.body)
	}
}

func TestUnknownTemplateIsRefusedOverHTTP(t *testing.T) {
	h := newHarness(t, nil)
	h.seedPlanCatalogue(t)
	user := h.register("template@example.com", "correct-horse-battery")

	res := h.send(request{
		method: http.MethodPost, path: basePath + "/plan/from-template", token: user.accessToken,
		body: map[string]any{"template": "perfect-ai-week", "exercises": []string{"back-squat"}},
	})

	if res.status != http.StatusUnprocessableEntity {
		t.Fatalf("status %d, want 422 (body %s)", res.status, res.body)
	}
}

func TestArchivingLeavesNoActivePlan(t *testing.T) {
	h := newHarness(t, nil)
	h.seedPlanCatalogue(t)
	user := h.register("archive@example.com", "correct-horse-battery")
	h.send(request{
		method: http.MethodPost, path: basePath + "/plan", token: user.accessToken,
		body: map[string]any{"name": "База", "days": []map[string]any{planDay(1, "back-squat")}},
	})

	archived := h.send(request{method: http.MethodDelete, path: basePath + "/plan", token: user.accessToken})
	if archived.status != http.StatusNoContent {
		t.Fatalf("status %d, want 204 (body %s)", archived.status, archived.body)
	}

	after := h.send(request{method: http.MethodGet, path: basePath + "/plan", token: user.accessToken})
	if after.json(t)["plan"] != nil {
		t.Fatalf("после закрытия программа всё ещё действует: %s", after.body)
	}
	// Повторное закрытие честно говорит, что закрывать нечего.
	again := h.send(request{method: http.MethodDelete, path: basePath + "/plan", token: user.accessToken})
	if again.status != http.StatusNotFound {
		t.Fatalf("повторное закрытие: %d", again.status)
	}
}
