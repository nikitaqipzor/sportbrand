package httpapi

import (
	"errors"
	"net/http"

	"athletica.ai/api/internal/auth"
	"athletica.ai/api/internal/store"
)

// Удаление аккаунта (Э8).
//
// Google Play требует, чтобы удаление можно было запросить из приложения. Но
// требование здесь не главное: человек, попросивший себя удалить, просит
// удалить себя, а не спрятать. Поэтому в схеме нет ни одного флага
// «удалён» — есть каскад от таблицы users, и конформанс-набор перечитывает
// после удаления каждый домен.
//
// Пароль спрашивается заново. Токена доступа хватает, чтобы читать и писать,
// но не чтобы уничтожать: телефон, оставленный разблокированным на скамейке,
// не должен стирать чужую историю тренировок.

type deleteAccountRequest struct {
	Password string `json:"password"`
	// Confirm — осознанное подтверждение с клиента. Слово, а не галочка:
	// случайный POST с пустым телом не должен стирать аккаунт.
	Confirm string `json:"confirm"`
}

// DeleteAccountConfirmation is the word the client must send. It is part of the
// contract so the phrase cannot drift between the app and the server.
const DeleteAccountConfirmation = "УДАЛИТЬ"

func (s *Server) handleDeleteAccount(w http.ResponseWriter, r *http.Request, user store.User) {
	var req deleteAccountRequest
	if err := decodeJSON(w, r, &req); err != nil {
		writeError(w, s.log, http.StatusBadRequest, codeInvalidRequest, "request body must be a JSON object")
		return
	}
	if req.Confirm != DeleteAccountConfirmation {
		writeError(w, s.log, http.StatusUnprocessableEntity, codeValidationFailed,
			"confirm must be the exact confirmation word: this action cannot be undone")
		return
	}
	if req.Password == "" {
		writeError(w, s.log, http.StatusUnprocessableEntity, codeValidationFailed,
			"password is required: an access token alone may not delete an account")
		return
	}

	err := s.auth.DeleteAccount(r.Context(), user.ID, req.Password)
	switch {
	case errors.Is(err, auth.ErrInvalidCredentials):
		// 403, а не 401. Токен здесь исправен — отказано именно в действии,
		// потому что пароль не подтвердил его.
		//
		// Разница не формальная. Клиент трактует 401 как «токен протух» и
		// уходит его обновлять, а не сумев — завершает сессию. То есть при
		// 401 человек, ошибшийся паролем в диалоге удаления, вылетал бы из
		// аккаунта. Это нашлось тестом клиента, а не рассуждением.
		writeError(w, s.log, http.StatusForbidden, codeInvalidCreds, "password is incorrect")
	case errors.Is(err, store.ErrNotFound):
		writeError(w, s.log, http.StatusNotFound, codeNotFound, "account not found")
	case err != nil:
		s.internal(w, r, "delete account failed", err)
	default:
		// 204: тела нет, потому что рассказывать больше нечего — аккаунта нет.
		w.WriteHeader(http.StatusNoContent)
	}
}
