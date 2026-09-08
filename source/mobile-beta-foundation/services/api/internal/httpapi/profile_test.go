package httpapi_test

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"net/http"
	"testing"

	"athletica.ai/api/internal/store"
)

// seedProfileDictionaries добавляет словари, на которые ссылается профиль.
//
// Цели тренировок в PostgreSQL заводит миграция 0006, но in-memory хранилище
// миграций не знает — в тестах их приходится завести явно, иначе проверялась
// бы не изоляция кодов, а их отсутствие.
func (h *harness) seedProfileDictionaries(t *testing.T) {
	t.Helper()
	sum := sha256.Sum256([]byte("httpapi-profile"))
	_, err := h.store.SeedExercises(context.Background(), store.ExerciseSeed{
		SchemaVersion: 1, ContentVersion: 1, ContentLocale: "ru-RU",
		FileSHA256: hex.EncodeToString(sum[:]),
		Codes: []store.ExerciseCode{
			{Kind: store.CodeSport, Code: "strength", NameRu: "Силовая тренировка", SortOrder: 1},
			{Kind: store.CodeSport, Code: "swimming", NameRu: "Плавание", SortOrder: 2},
			{Kind: store.CodeJoint, Code: "shoulder", NameRu: "Плечо", SortOrder: 1},
			{Kind: store.CodeMuscle, Code: "lats", NameRu: "Широчайшие", SortOrder: 1},
			{Kind: store.CodeTrainingGoal, Code: "get-stronger", NameRu: "Стать сильнее", SortOrder: 1},
			{Kind: store.CodeTrainingGoal, Code: "build-muscle", NameRu: "Набрать массу", SortOrder: 2},
		},
	})
	if err != nil {
		t.Fatalf("seed profile dictionaries: %v", err)
	}
}

// Домен «Профиль и цели» через HTTP. Проверяется то же, что и в хранилище, но
// на границе: форма частичного обновления, изоляция по владельцу и то, что
// неизвестный код не приземляется.

func TestProfileStartsEmptyRatherThanMissing(t *testing.T) {
	h := newHarness(t, nil)
	user := h.register("athlete@example.com", "correct-horse-battery")

	res := h.send(request{method: http.MethodGet, path: basePath + "/profile", token: user.accessToken})

	// Незаполненный профиль — обычное состояние нового аккаунта, а не 404:
	// онбординг просто ещё не пройден.
	if res.status != http.StatusOK {
		t.Fatalf("status %d, want 200 (body %s)", res.status, res.body)
	}
	if got := res.str(t, "units"); got != "metric" {
		t.Fatalf("units %q, want metric by default", got)
	}
}

func TestProfilePatchDoesNotEraseWhatItOmits(t *testing.T) {
	h := newHarness(t, nil)
	user := h.register("athlete@example.com", "correct-horse-battery")

	first := h.send(request{method: http.MethodPatch, path: basePath + "/profile", token: user.accessToken,
		body: map[string]any{"displayName": "Никита", "heightCm": 182, "weightKg": 84.5}})
	if first.status != http.StatusOK {
		t.Fatalf("first patch: status %d, body %s", first.status, first.body)
	}

	second := h.send(request{method: http.MethodPatch, path: basePath + "/profile", token: user.accessToken,
		body: map[string]any{"displayName": "Ник"}})
	if second.status != http.StatusOK {
		t.Fatalf("second patch: status %d, body %s", second.status, second.body)
	}

	body := second.json(t)
	if body["displayName"] != "Ник" {
		t.Fatalf("displayName %v, want the new value", body["displayName"])
	}
	if body["heightCm"] == nil {
		t.Fatal("a patch that does not mention height must not erase it")
	}
	if body["weightKg"] == nil {
		t.Fatal("a patch that does not mention weight must not erase it")
	}

	// А явный null — стирает. Различать эти два случая и есть смысл PATCH.
	cleared := h.send(request{method: http.MethodPatch, path: basePath + "/profile", token: user.accessToken,
		body: map[string]any{"weightKg": nil}})
	if cleared.json(t)["weightKg"] != nil {
		t.Fatal("an explicit null must clear the value")
	}
	if cleared.json(t)["heightCm"] == nil {
		t.Fatal("clearing weight must not touch height")
	}
}

func TestProfileRefusesImpossibleValues(t *testing.T) {
	h := newHarness(t, nil)
	user := h.register("athlete@example.com", "correct-horse-battery")

	for name, body := range map[string]map[string]any{
		"height":    {"heightCm": 300},
		"weight":    {"weightKg": 900},
		"sex":       {"sex": "yes"},
		"units":     {"units": "stones"},
		"birthDate": {"birthDate": "not-a-date"},
	} {
		res := h.send(request{method: http.MethodPatch, path: basePath + "/profile", token: user.accessToken, body: body})
		if res.status != http.StatusUnprocessableEntity {
			t.Fatalf("%s: status %d, want 422 (body %s)", name, res.status, res.body)
		}
	}
}

// Профиль одного человека не виден другому: у каждого свой, и запрос всегда
// про того, чей токен предъявлен.
func TestProfileIsScopedToTheToken(t *testing.T) {
	h := newHarness(t, nil)
	owner := h.register("owner@example.com", "correct-horse-battery")
	stranger := h.register("stranger@example.com", "correct-horse-battery")

	h.send(request{method: http.MethodPatch, path: basePath + "/profile", token: owner.accessToken,
		body: map[string]any{"displayName": "Никита"}})

	res := h.send(request{method: http.MethodGet, path: basePath + "/profile", token: stranger.accessToken})
	if res.json(t)["displayName"] != "" {
		t.Fatalf("stranger sees %v — a profile belongs to exactly one person", res.json(t)["displayName"])
	}
}

func TestGoalKeepsItsHistoryOverHTTP(t *testing.T) {
	h := newHarness(t, nil)
	h.seedProfileDictionaries(t)
	user := h.register("athlete@example.com", "correct-horse-battery")

	first := h.send(request{method: http.MethodPut, path: basePath + "/profile/goal", token: user.accessToken,
		body: map[string]any{"code": "get-stronger"}})
	if first.status != http.StatusCreated {
		t.Fatalf("first goal: status %d, body %s", first.status, first.body)
	}

	// Та же цель ещё раз — не изменение, поэтому 200, а не 201.
	again := h.send(request{method: http.MethodPut, path: basePath + "/profile/goal", token: user.accessToken,
		body: map[string]any{"code": "get-stronger"}})
	if again.status != http.StatusOK {
		t.Fatalf("re-stating the goal: status %d, want 200 (body %s)", again.status, again.body)
	}

	second := h.send(request{method: http.MethodPut, path: basePath + "/profile/goal", token: user.accessToken,
		body: map[string]any{"code": "build-muscle"}})
	if second.status != http.StatusCreated {
		t.Fatalf("second goal: status %d, body %s", second.status, second.body)
	}

	state := h.send(request{method: http.MethodGet, path: basePath + "/profile/goal", token: user.accessToken})
	history, _ := state.json(t)["history"].([]any)
	if len(history) != 2 {
		t.Fatalf("history has %d entries, want 2 — changing a goal must not erase the previous one", len(history))
	}
	current, _ := state.json(t)["current"].(map[string]any)
	if current == nil || current["code"] != "build-muscle" {
		t.Fatalf("current goal %v, want build-muscle", current)
	}
}

func TestUnknownCodesAreRefusedOverHTTP(t *testing.T) {
	h := newHarness(t, nil)
	h.seedProfileDictionaries(t)
	user := h.register("athlete@example.com", "correct-horse-battery")

	goal := h.send(request{method: http.MethodPut, path: basePath + "/profile/goal", token: user.accessToken,
		body: map[string]any{"code": "become-a-bird"}})
	if goal.status != http.StatusUnprocessableEntity {
		t.Fatalf("unknown goal: status %d, want 422 (body %s)", goal.status, goal.body)
	}

	sports := h.send(request{method: http.MethodPut, path: basePath + "/profile/sports", token: user.accessToken,
		body: map[string]any{"items": []map[string]any{{"code": "quidditch", "priority": 1}}}})
	if sports.status != http.StatusUnprocessableEntity {
		t.Fatalf("unknown sport: status %d, want 422 (body %s)", sports.status, sports.body)
	}
}

// Порядок в теле — это приоритет, когда клиент его не назвал: список на экране
// упорядочен, и «просто перечислить» должно работать.
func TestSportsTakeTheirOrderFromTheBody(t *testing.T) {
	h := newHarness(t, nil)
	h.seedProfileDictionaries(t)
	user := h.register("athlete@example.com", "correct-horse-battery")

	res := h.send(request{method: http.MethodPut, path: basePath + "/profile/sports", token: user.accessToken,
		body: map[string]any{"items": []map[string]any{{"code": "strength"}, {"code": "swimming"}}}})
	if res.status != http.StatusOK {
		t.Fatalf("status %d, body %s", res.status, res.body)
	}

	items, _ := res.json(t)["items"].([]any)
	if len(items) != 2 {
		t.Fatalf("items %v, want 2", items)
	}
	first, _ := items[0].(map[string]any)
	if first["code"] != "strength" || first["priority"].(float64) != 1 {
		t.Fatalf("first sport %v, want strength at rank 1", first)
	}
}

func TestRestrictionIsClosedNotDeletedOverHTTP(t *testing.T) {
	h := newHarness(t, nil)
	h.seedProfileDictionaries(t)
	owner := h.register("owner@example.com", "correct-horse-battery")
	stranger := h.register("stranger@example.com", "correct-horse-battery")

	added := h.send(request{method: http.MethodPost, path: basePath + "/profile/restrictions", token: owner.accessToken,
		body: map[string]any{"bodyKind": "joint", "bodyCode": "shoulder", "side": "left", "severity": 3, "note": "тянет после жима"}})
	if added.status != http.StatusCreated {
		t.Fatalf("add: status %d, body %s", added.status, added.body)
	}
	id := added.str(t, "id")

	closed := h.send(request{method: http.MethodPatch, path: basePath + "/profile/restrictions/" + id,
		token: owner.accessToken, body: map[string]any{"active": false}})
	if closed.status != http.StatusOK {
		t.Fatalf("close: status %d, body %s", closed.status, closed.body)
	}
	if closed.json(t)["resolvedAt"] == nil {
		t.Fatal("closing must set resolvedAt")
	}

	list := h.send(request{method: http.MethodGet, path: basePath + "/profile/restrictions", token: owner.accessToken})
	items, _ := list.json(t)["items"].([]any)
	if len(items) != 1 {
		t.Fatalf("items %d, want 1 — closing must not delete the row", len(items))
	}

	// Чужое ограничение неотличимо от несуществующего.
	foreign := h.send(request{method: http.MethodPatch, path: basePath + "/profile/restrictions/" + id,
		token: stranger.accessToken, body: map[string]any{"severity": 1}})
	if foreign.status != http.StatusNotFound {
		t.Fatalf("foreign patch: status %d, want 404 (body %s)", foreign.status, foreign.body)
	}
	strangerList := h.send(request{method: http.MethodGet, path: basePath + "/profile/restrictions", token: stranger.accessToken})
	if strangerItems, _ := strangerList.json(t)["items"].([]any); len(strangerItems) != 0 {
		t.Fatalf("stranger sees %d restrictions, want 0", len(strangerItems))
	}
}

// Онбординг: клиенту нужен один ответ на вопрос «показывать ли его».
func TestOnboardingReportsWhatIsStillMissing(t *testing.T) {
	h := newHarness(t, nil)
	h.seedProfileDictionaries(t)
	user := h.register("athlete@example.com", "correct-horse-battery")

	fresh := h.send(request{method: http.MethodGet, path: basePath + "/onboarding", token: user.accessToken})
	if fresh.json(t)["complete"] != false {
		t.Fatal("a fresh account has not completed onboarding")
	}

	h.send(request{method: http.MethodPut, path: basePath + "/profile/goal", token: user.accessToken,
		body: map[string]any{"code": "get-stronger"}})
	h.send(request{method: http.MethodPut, path: basePath + "/profile/sports", token: user.accessToken,
		body: map[string]any{"items": []map[string]any{{"code": "strength"}}}})

	done := h.send(request{method: http.MethodGet, path: basePath + "/onboarding", token: user.accessToken})
	body := done.json(t)
	if body["goalSet"] != true || body["sportsChosen"] != true {
		t.Fatalf("onboarding %v, want goal and sports set", body)
	}
	if body["complete"] != true {
		t.Fatal("goal and sports are what onboarding needs; adding no injuries is a valid answer")
	}
}
