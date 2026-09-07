package httpapi_test

import (
	"net/http"
	"testing"
)

// Удаление аккаунта через HTTP.
//
// Проверяется не только «вернулось 204»: после удаления сессия обязана
// перестать работать, а адрес — освободиться.

func deleteBody(over map[string]any) map[string]any {
	body := map[string]any{"password": "correct-horse-battery", "confirm": "УДАЛИТЬ"}
	for key, value := range over {
		body[key] = value
	}
	return body
}

func TestAccountDeletionEndsTheSession(t *testing.T) {
	h := newHarness(t, nil)
	user := h.register("bye@example.com", "correct-horse-battery")

	res := h.send(request{
		method: http.MethodDelete, path: basePath + "/account",
		token: user.accessToken, body: deleteBody(nil),
	})
	if res.status != http.StatusNoContent {
		t.Fatalf("status %d, want 204 (body %s)", res.status, res.body)
	}

	// Токен пережил аккаунт лишь формально: за ним больше нет человека.
	after := h.send(request{method: http.MethodGet, path: basePath + "/auth/me", token: user.accessToken})
	if after.status != http.StatusUnauthorized {
		t.Fatalf("после удаления /auth/me отвечает %d, want 401 (body %s)", after.status, after.body)
	}
}

func TestAccountDeletionNeedsThePassword(t *testing.T) {
	h := newHarness(t, nil)
	user := h.register("bye@example.com", "correct-horse-battery")

	res := h.send(request{
		method: http.MethodDelete, path: basePath + "/account",
		token: user.accessToken, body: deleteBody(map[string]any{"password": "not-my-password"}),
	})

	// Украденного токена мало: телефон, оставленный разблокированным, не
	// должен стирать историю тренировок.
	//
	// И именно 403, а не 401: 401 клиент читает как «токен протух» и
	// завершает сессию, то есть опечатка в пароле выкидывала бы человека из
	// аккаунта вместо того, чтобы просто не удалять его.
	if res.status != http.StatusForbidden {
		t.Fatalf("status %d, want 403 (body %s)", res.status, res.body)
	}
	alive := h.send(request{method: http.MethodGet, path: basePath + "/auth/me", token: user.accessToken})
	if alive.status != http.StatusOK {
		t.Fatalf("аккаунт пострадал от неудачной попытки: %d", alive.status)
	}
}

func TestAccountDeletionNeedsTheConfirmationWord(t *testing.T) {
	h := newHarness(t, nil)
	user := h.register("bye@example.com", "correct-horse-battery")

	for name, body := range map[string]map[string]any{
		"без подтверждения":      deleteBody(map[string]any{"confirm": ""}),
		"чужое слово":            deleteBody(map[string]any{"confirm": "удалить"}),
		"подтверждение галочкой": deleteBody(map[string]any{"confirm": "true"}),
	} {
		res := h.send(request{
			method: http.MethodDelete, path: basePath + "/account",
			token: user.accessToken, body: body,
		})
		if res.status != http.StatusUnprocessableEntity {
			t.Errorf("%s: status %d, want 422 (body %s)", name, res.status, res.body)
		}
	}

	alive := h.send(request{method: http.MethodGet, path: basePath + "/auth/me", token: user.accessToken})
	if alive.status != http.StatusOK {
		t.Fatalf("аккаунт удалён без подтверждения: %d", alive.status)
	}
}

func TestDeletedAccountCannotLogIn(t *testing.T) {
	h := newHarness(t, nil)
	user := h.register("bye@example.com", "correct-horse-battery")

	h.send(request{
		method: http.MethodDelete, path: basePath + "/account",
		token: user.accessToken, body: deleteBody(nil),
	})

	res := h.send(request{
		method: http.MethodPost, path: basePath + "/auth/login",
		body: map[string]any{"email": "bye@example.com", "password": "correct-horse-battery"},
	})
	if res.status != http.StatusUnauthorized {
		t.Fatalf("вход в удалённый аккаунт: %d (body %s)", res.status, res.body)
	}
}

func TestDeletedEmailIsFreeAgain(t *testing.T) {
	h := newHarness(t, nil)
	user := h.register("bye@example.com", "correct-horse-battery")

	h.send(request{
		method: http.MethodDelete, path: basePath + "/account",
		token: user.accessToken, body: deleteBody(nil),
	})

	// Удаление — это удаление, а не бан адреса: человек вправе вернуться.
	res := h.send(request{
		method: http.MethodPost, path: basePath + "/auth/register",
		body: map[string]any{"email": "bye@example.com", "password": "correct-horse-battery"},
	})
	if res.status != http.StatusCreated {
		t.Fatalf("повторная регистрация: %d (body %s)", res.status, res.body)
	}
}

// Данные соседа удаление не касается — и это проверяется на границе, а не
// только в хранилище.
func TestDeletionDoesNotTouchAnotherAccount(t *testing.T) {
	h := newHarness(t, nil)
	leaving := h.register("leaving@example.com", "correct-horse-battery")
	staying := h.register("staying@example.com", "correct-horse-battery")

	workout := h.send(request{
		method: http.MethodPost, path: basePath + "/workouts", token: staying.accessToken,
		body: map[string]any{"id": "77777777-7777-4777-8777-777777777777", "title": "Силовая"},
	})
	if workout.status != http.StatusCreated {
		t.Fatalf("тренировка соседа: %d", workout.status)
	}

	h.send(request{
		method: http.MethodDelete, path: basePath + "/account",
		token: leaving.accessToken, body: deleteBody(nil),
	})

	list := h.send(request{method: http.MethodGet, path: basePath + "/workouts", token: staying.accessToken})
	if list.status != http.StatusOK {
		t.Fatalf("сосед потерял доступ: %d", list.status)
	}
	if len(list.json(t)["items"].([]any)) != 1 {
		t.Fatalf("тренировки соседа пропали: %s", list.body)
	}
}
