package httpapi_test

import (
	"net/http"
	"testing"
)

// Домен «Готовность и восстановление» через HTTP.
//
// Главная проверка здесь одна и та же в разных видах: приложение не показывает
// числа, которых никто не считал, и не считает чисел, которые ни на что не
// влияют.

func checkIn(over map[string]any) map[string]any {
	body := map[string]any{
		"date": "2026-09-07", "sleepHours": 7.5, "sleepQuality": 4,
		"energy": 4, "stress": 2, "soreness": 2,
	}
	for key, value := range over {
		body[key] = value
	}
	return body
}

func TestUnfilledMorningHasNoReadiness(t *testing.T) {
	h := newHarness(t, nil)
	user := h.register("recovery@example.com", "correct-horse-battery")

	res := h.send(request{method: http.MethodGet, path: basePath + "/recovery/check-in?date=2026-09-07", token: user.accessToken})

	if res.status != http.StatusOK {
		t.Fatalf("status %d, want 200 (body %s)", res.status, res.body)
	}
	body := res.json(t)
	// Незаполненное утро — состояние, а не ошибка. И готовности у него нет:
	// именно здесь прототип показывал «78».
	if body["readiness"] != nil {
		t.Fatalf("готовность посчитана без чек-ина: %s", res.body)
	}
	if body["checkIn"] != nil {
		t.Fatalf("чек-ин взялся из ниоткуда: %s", res.body)
	}
}

func TestCheckInReturnsTheScoreItProduced(t *testing.T) {
	h := newHarness(t, nil)
	user := h.register("recovery@example.com", "correct-horse-battery")

	res := h.send(request{
		method: http.MethodPut, path: basePath + "/recovery/check-in",
		token: user.accessToken, body: checkIn(nil),
	})

	if res.status != http.StatusCreated {
		t.Fatalf("status %d, want 201 (body %s)", res.status, res.body)
	}
	readiness, ok := res.json(t)["readiness"].(map[string]any)
	if !ok {
		t.Fatalf("в ответе нет готовности: %s", res.body)
	}
	components, ok := readiness["components"].([]any)
	if !ok || len(components) != 5 {
		t.Fatalf("слагаемых %v, ожидалось пять: %s", len(components), res.body)
	}
	// Число обязано раскладываться: экран показывает, из чего оно собрано.
	total := 0.0
	for _, raw := range components {
		component := raw.(map[string]any)
		if _, present := component["key"]; !present {
			t.Fatalf("слагаемое без имени: %s", res.body)
		}
		total += component["points"].(float64)
	}
	score := readiness["score"].(float64)
	if diff := total - score; diff > 0.5 || diff < -0.5 {
		t.Fatalf("сумма слагаемых %v не сходится с баллом %v", total, score)
	}
}

func TestSecondAnswerCorrectsTheSameMorning(t *testing.T) {
	h := newHarness(t, nil)
	user := h.register("recovery@example.com", "correct-horse-battery")

	first := h.send(request{
		method: http.MethodPut, path: basePath + "/recovery/check-in",
		token: user.accessToken, body: checkIn(nil),
	})
	second := h.send(request{
		method: http.MethodPut, path: basePath + "/recovery/check-in",
		token: user.accessToken, body: checkIn(map[string]any{"sleepHours": 5.0}),
	})

	if first.status != http.StatusCreated {
		t.Fatalf("первый ответ: %d", first.status)
	}
	// 201 значит «в истории появился день», 200 — «день изменился». Клиенту
	// эта разница видна только по коду.
	if second.status != http.StatusOK {
		t.Fatalf("повторный ответ: %d, want 200 (body %s)", second.status, second.body)
	}

	history := h.send(request{method: http.MethodGet, path: basePath + "/recovery/history", token: user.accessToken})
	items := history.json(t)["items"].([]any)
	if len(items) != 1 {
		t.Fatalf("в истории %d записей за одно утро", len(items))
	}
}

func TestImpossibleAnswersAreRefused(t *testing.T) {
	h := newHarness(t, nil)
	user := h.register("recovery@example.com", "correct-horse-battery")

	for name, body := range map[string]map[string]any{
		"сон длиннее суток": checkIn(map[string]any{"sleepHours": 26}),
		"энергия вне шкалы": checkIn(map[string]any{"energy": 9}),
		"боль нулевая":      checkIn(map[string]any{"soreness": 0}),
	} {
		res := h.send(request{
			method: http.MethodPut, path: basePath + "/recovery/check-in",
			token: user.accessToken, body: body,
		})
		if res.status != http.StatusUnprocessableEntity {
			t.Errorf("%s: status %d, want 422 (body %s)", name, res.status, res.body)
		}
	}
}

func TestCheckInIsPrivateToItsAuthor(t *testing.T) {
	h := newHarness(t, nil)
	mine := h.register("mine@example.com", "correct-horse-battery")
	other := h.register("other@example.com", "correct-horse-battery")

	h.send(request{
		method: http.MethodPut, path: basePath + "/recovery/check-in",
		token: mine.accessToken, body: checkIn(nil),
	})

	res := h.send(request{
		method: http.MethodGet, path: basePath + "/recovery/check-in?date=2026-09-07",
		token: other.accessToken,
	})
	if res.json(t)["checkIn"] != nil {
		t.Fatalf("чужое утро видно: %s", res.body)
	}
}

func TestTodayWithoutAnythingLoggedInventsNothing(t *testing.T) {
	h := newHarness(t, nil)
	user := h.register("today@example.com", "correct-horse-battery")

	res := h.send(request{method: http.MethodGet, path: basePath + "/today?date=2026-09-07", token: user.accessToken})

	if res.status != http.StatusOK {
		t.Fatalf("status %d, want 200 (body %s)", res.status, res.body)
	}
	body := res.json(t)
	if body["readiness"] != nil {
		t.Fatalf("готовность без чек-ина: %s", res.body)
	}
	if suggestions := body["suggestions"].([]any); len(suggestions) != 0 {
		t.Fatalf("предложения без единой тренировки: %s", res.body)
	}
	if body["adjusted"] != false {
		t.Fatalf("план объявлен изменённым на пустом месте: %s", res.body)
	}
}

// Сквозная проверка правила Э4: плохое утро обязано изменить сегодняшнюю
// работу, и «было» обязано остаться рядом с «станет».
func TestBadMorningChangesTodaysSession(t *testing.T) {
	h := newHarness(t, nil)
	user := h.register("today@example.com", "correct-horse-battery")

	workout := h.send(request{
		method: http.MethodPost, path: basePath + "/workouts", token: user.accessToken,
		body: map[string]any{"id": "11111111-1111-4111-8111-111111111111", "title": "Силовая"},
	})
	if workout.status != http.StatusCreated {
		t.Fatalf("тренировка: %d %s", workout.status, workout.body)
	}
	workoutID := workout.str(t, "id")

	for _, set := range []struct {
		number int
		weight float64
	}{{1, 100}, {2, 100}, {3, 100}} {
		res := h.send(request{
			method: http.MethodPost, path: basePath + "/workouts/" + workoutID + "/sets",
			token: user.accessToken,
			body: map[string]any{
				"exerciseId": "back-squat", "setNumber": set.number,
				"weightKg": set.weight, "repetitions": 5, "rir": 2,
				"clientMutationId": workoutID + ":back-squat:" + string(rune('0'+set.number)),
			},
		})
		if res.status != http.StatusCreated {
			t.Fatalf("подход %d: %d %s", set.number, res.status, res.body)
		}
	}
	done := h.send(request{
		method: http.MethodPost, path: basePath + "/workouts/" + workoutID + "/status",
		token: user.accessToken, body: map[string]any{"status": "completed"},
	})
	if done.status != http.StatusOK {
		t.Fatalf("завершение: %d %s", done.status, done.body)
	}

	// Тяжёлое утро: мало сна, нет сил, стресс, болит.
	h.send(request{
		method: http.MethodPut, path: basePath + "/recovery/check-in", token: user.accessToken,
		body: checkIn(map[string]any{"sleepHours": 4.5, "sleepQuality": 2, "energy": 2, "stress": 5, "soreness": 4}),
	})

	res := h.send(request{method: http.MethodGet, path: basePath + "/today?date=2026-09-07", token: user.accessToken})
	body := res.json(t)

	if body["adjusted"] != true {
		t.Fatalf("готовность ни на что не повлияла — это украшение: %s", res.body)
	}
	suggestions := body["suggestions"].([]any)
	if len(suggestions) != 1 {
		t.Fatalf("предложений %d, ожидалось одно: %s", len(suggestions), res.body)
	}
	suggestion := suggestions[0].(map[string]any)
	previous := suggestion["previousWeightKg"].(float64)
	suggested := suggestion["suggestedWeightKg"].(float64)
	if previous != 100 {
		t.Fatalf("прошлый вес %v, ожидалось 100 — цифра берётся из журнала", previous)
	}
	if suggested >= previous {
		t.Fatalf("вес не снижен: %v → %v", previous, suggested)
	}
	if suggestion["changed"] != true {
		t.Fatalf("изменение не помечено: %s", res.body)
	}
}
