package httpapi_test

import (
	"net/http"
	"testing"
)

// Домен «Другие виды спорта» через HTTP.
//
// Проверяется прежде всего то, чего в ответах быть не должно: ни пульса, ни
// мощности, ни зон — датчиков у продукта нет, и такие числа были бы выдуманы.

func swimBody(over map[string]any) map[string]any {
	body := map[string]any{
		"id":          "44444444-4444-4444-8444-444444444444",
		"sport":       "swimming",
		"date":        "2026-09-07",
		"durationMin": 45,
		"effort":      6,
		"distanceM":   1500,
		"poolLengthM": 25,
	}
	for key, value := range over {
		body[key] = value
	}
	return body
}

func TestSportSessionRetryDoesNotDuplicate(t *testing.T) {
	h := newHarness(t, nil)
	h.seedProfileDictionaries(t)
	user := h.register("swim@example.com", "correct-horse-battery")

	first := h.send(request{
		method: http.MethodPost, path: basePath + "/sport-sessions",
		token: user.accessToken, body: swimBody(nil),
	})
	// Тот же идентификатор: клиент не увидел ответа и повторил запрос у
	// бортика, где связи нет.
	second := h.send(request{
		method: http.MethodPost, path: basePath + "/sport-sessions",
		token: user.accessToken, body: swimBody(map[string]any{"durationMin": 999}),
	})

	if first.status != http.StatusCreated {
		t.Fatalf("первая запись: %d %s", first.status, first.body)
	}
	if second.status != http.StatusOK {
		t.Fatalf("повтор: %d, want 200 (body %s)", second.status, second.body)
	}

	list := h.send(request{method: http.MethodGet, path: basePath + "/sport-sessions", token: user.accessToken})
	items := list.json(t)["items"].([]any)
	if len(items) != 1 {
		t.Fatalf("записей %d, ожидалась одна: %s", len(items), list.body)
	}
	if items[0].(map[string]any)["durationMin"].(float64) != 45 {
		t.Fatalf("повтор изменил сохранённое: %s", list.body)
	}
}

func TestSportSessionNeedsAnIdentifier(t *testing.T) {
	h := newHarness(t, nil)
	h.seedProfileDictionaries(t)
	user := h.register("swim@example.com", "correct-horse-battery")

	res := h.send(request{
		method: http.MethodPost, path: basePath + "/sport-sessions",
		token: user.accessToken, body: swimBody(map[string]any{"id": ""}),
	})

	// Без идентификатора клиента повтор завёл бы вторую запись.
	if res.status != http.StatusUnprocessableEntity {
		t.Fatalf("status %d, want 422 (body %s)", res.status, res.body)
	}
}

func TestSportSessionReportsOnlyWhatWasEntered(t *testing.T) {
	h := newHarness(t, nil)
	h.seedProfileDictionaries(t)
	user := h.register("swim@example.com", "correct-horse-battery")

	res := h.send(request{
		method: http.MethodPost, path: basePath + "/sport-sessions",
		token: user.accessToken, body: swimBody(nil),
	})

	body := res.json(t)
	// Ни одного придуманного показателя: пульса, мощности и зон в ответе нет.
	for _, invented := range []string{"heartRate", "power", "cadence", "calories", "zone", "speed"} {
		if _, present := body[invented]; present {
			t.Errorf("в ответе есть %q — датчика для него не существует", invented)
		}
	}
	// Броски не считали — точности нет. Ноль означал бы «ни разу не попал».
	if body["accuracy"] != nil {
		t.Fatalf("у заплыва нашлась точность бросков: %s", res.body)
	}
	if body["distanceM"].(float64) != 1500 {
		t.Fatalf("дистанция потерялась: %s", res.body)
	}
}

func TestShotAccuracyIsComputedFromTwoNumbers(t *testing.T) {
	h := newHarness(t, nil)
	h.seedProfileDictionaries(t)
	user := h.register("basket@example.com", "correct-horse-battery")

	res := h.send(request{
		method: http.MethodPost, path: basePath + "/sport-sessions", token: user.accessToken,
		body: swimBody(map[string]any{
			"sport": "strength", "distanceM": nil, "poolLengthM": nil,
			"shotsMade": 7, "shotsAttempted": 10,
		}),
	})

	body := res.json(t)
	if body["accuracy"] == nil {
		t.Fatalf("точность не посчитана: %s", res.body)
	}
	// Она выведена из двух чисел, стоящих рядом, и не может с ними разойтись.
	if body["accuracy"].(float64) != 0.7 {
		t.Fatalf("точность %v", body["accuracy"])
	}
}

func TestImpossibleShotCountIsRefused(t *testing.T) {
	h := newHarness(t, nil)
	h.seedProfileDictionaries(t)
	user := h.register("basket@example.com", "correct-horse-battery")

	res := h.send(request{
		method: http.MethodPost, path: basePath + "/sport-sessions", token: user.accessToken,
		body: swimBody(map[string]any{"shotsMade": 12, "shotsAttempted": 3}),
	})

	// Такая запись сделала бы точность больше ста процентов.
	if res.status != http.StatusUnprocessableEntity {
		t.Fatalf("status %d, want 422 (body %s)", res.status, res.body)
	}
}

func TestUnknownSportIsRefused(t *testing.T) {
	h := newHarness(t, nil)
	h.seedProfileDictionaries(t)
	user := h.register("swim@example.com", "correct-horse-battery")

	res := h.send(request{
		method: http.MethodPost, path: basePath + "/sport-sessions", token: user.accessToken,
		body: swimBody(map[string]any{"sport": "quidditch"}),
	})

	if res.status != http.StatusUnprocessableEntity {
		t.Fatalf("status %d, want 422 (body %s)", res.status, res.body)
	}
}

func TestSportSessionsArePrivate(t *testing.T) {
	h := newHarness(t, nil)
	h.seedProfileDictionaries(t)
	mine := h.register("mine-swim@example.com", "correct-horse-battery")
	other := h.register("other-swim@example.com", "correct-horse-battery")

	h.send(request{
		method: http.MethodPost, path: basePath + "/sport-sessions",
		token: mine.accessToken, body: swimBody(nil),
	})

	list := h.send(request{method: http.MethodGet, path: basePath + "/sport-sessions", token: other.accessToken})
	if len(list.json(t)["items"].([]any)) != 0 {
		t.Fatalf("чужие занятия видны: %s", list.body)
	}
}

func TestSportTotalsCountSessionsWithDistanceSeparately(t *testing.T) {
	h := newHarness(t, nil)
	h.seedProfileDictionaries(t)
	user := h.register("totals@example.com", "correct-horse-battery")

	h.send(request{
		method: http.MethodPost, path: basePath + "/sport-sessions", token: user.accessToken,
		body: swimBody(nil),
	})
	// Второй заплыв без дистанции: человек не всегда может её посчитать.
	h.send(request{
		method: http.MethodPost, path: basePath + "/sport-sessions", token: user.accessToken,
		body: swimBody(map[string]any{
			"id":        "55555555-5555-4555-8555-555555555555",
			"distanceM": nil, "durationMin": 30,
		}),
	})

	res := h.send(request{
		method: http.MethodGet, path: basePath + "/sport-totals?from=2026-09-01&to=2026-09-30",
		token: user.accessToken,
	})

	items := res.json(t)["items"].([]any)
	if len(items) != 1 {
		t.Fatalf("видов спорта %d: %s", len(items), res.body)
	}
	total := items[0].(map[string]any)
	if total["sessions"].(float64) != 2 {
		t.Fatalf("занятий %v", total["sessions"])
	}
	if total["minutes"].(float64) != 75 {
		t.Fatalf("минут %v, ожидалось 75", total["minutes"])
	}
	// Дистанция сложена по одному занятию — и сводка это говорит, чтобы
	// средняя дистанция не врала.
	if total["distanceM"].(float64) != 1500 {
		t.Fatalf("дистанция %v", total["distanceM"])
	}
	if total["sessionsWithDistance"].(float64) != 1 {
		t.Fatalf("занятий с дистанцией %v, ожидалось одно", total["sessionsWithDistance"])
	}
}

func TestSportSessionsFilterBySport(t *testing.T) {
	h := newHarness(t, nil)
	h.seedProfileDictionaries(t)
	user := h.register("filter@example.com", "correct-horse-battery")

	h.send(request{
		method: http.MethodPost, path: basePath + "/sport-sessions", token: user.accessToken,
		body: swimBody(nil),
	})
	h.send(request{
		method: http.MethodPost, path: basePath + "/sport-sessions", token: user.accessToken,
		body: swimBody(map[string]any{
			"id": "66666666-6666-4666-8666-666666666666", "sport": "strength",
			"distanceM": nil, "poolLengthM": nil,
		}),
	})

	res := h.send(request{
		method: http.MethodGet, path: basePath + "/sport-sessions?sport=swimming", token: user.accessToken,
	})

	items := res.json(t)["items"].([]any)
	if len(items) != 1 {
		t.Fatalf("после фильтра %d записей: %s", len(items), res.body)
	}
	if items[0].(map[string]any)["sport"] != "swimming" {
		t.Fatalf("фильтр пропустил чужой вид: %s", res.body)
	}
}
