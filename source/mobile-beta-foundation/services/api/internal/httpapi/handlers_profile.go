package httpapi

import (
	"encoding/json"
	"errors"
	"net/http"
	"time"

	"athletica.ai/api/internal/store"
)

// Домен «Профиль и цели»: экраны 2, 3, 4 и 24 прототипа.
//
// Самые чувствительные данные продукта живут здесь, поэтому ни одно поле не
// попадает в логи и в метрики: обработчики не логируют тела, а метрики
// размечены шаблоном маршрута.

// profileBody — карточка профиля. Каждое поле необязательно: онбординг можно
// пропустить целиком и заполнить через месяц, поэтому «не указано» обязано
// выражаться отдельно для каждого поля.
type profileBody struct {
	DisplayName string   `json:"displayName"`
	BirthDate   *string  `json:"birthDate"`
	BirthYear   *int     `json:"birthYear"`
	Age         *int     `json:"age"`
	Sex         *string  `json:"sex"`
	HeightCm    *float64 `json:"heightCm"`
	WeightKg    *float64 `json:"weightKg"`
	Timezone    string   `json:"timezone"`
	Units       string   `json:"units"`
	UpdatedAt   string   `json:"updatedAt"`
}

func toProfileBody(p store.Profile, at time.Time) profileBody {
	body := profileBody{
		DisplayName: p.DisplayName,
		BirthYear:   p.BirthYear,
		Age:         p.Age(at),
		HeightCm:    p.HeightCm,
		WeightKg:    p.WeightKg,
		Timezone:    p.Timezone,
		Units:       p.Units,
	}
	if p.BirthDate != nil {
		date := p.BirthDate.UTC().Format("2006-01-02")
		body.BirthDate = &date
	}
	if p.Sex != "" {
		sex := p.Sex
		body.Sex = &sex
	}
	if !p.UpdatedAt.IsZero() {
		body.UpdatedAt = p.UpdatedAt.UTC().Format(time.RFC3339)
	}
	return body
}

// field читает одно поле частичного обновления в три состояния: не упомянуто,
// очищено (null) и задано. Различать их обязательно: тело, не упомянувшее вес,
// не должно его стирать, а `"weightKg": null` — должно.
func field[T any](raw map[string]json.RawMessage, name string) (store.Field[T], error) {
	value, present := raw[name]
	if !present {
		return store.Field[T]{}, nil
	}
	if string(value) == "null" {
		return store.ClearField[T](), nil
	}
	var parsed T
	if err := json.Unmarshal(value, &parsed); err != nil {
		return store.Field[T]{}, err
	}
	return store.SetField(parsed), nil
}

func (s *Server) handleGetProfile(w http.ResponseWriter, r *http.Request, user store.User) {
	profile, err := s.store.Profile(r.Context(), user.ID)
	switch {
	case errors.Is(err, store.ErrNotFound):
		// Профиля ещё нет — это нормальное состояние нового аккаунта, а не
		// ошибка: онбординг просто не пройден.
		writeJSON(w, s.log, http.StatusOK, toProfileBody(store.Profile{Units: store.UnitsMetric}, s.now()))
	case err != nil:
		s.internal(w, r, "load profile failed", err)
	default:
		writeJSON(w, s.log, http.StatusOK, toProfileBody(profile, s.now()))
	}
}

func (s *Server) handlePatchProfile(w http.ResponseWriter, r *http.Request, user store.User) {
	var raw map[string]json.RawMessage
	if err := decodeJSON(w, r, &raw); err != nil {
		writeError(w, s.log, http.StatusBadRequest, codeInvalidRequest, "request body must be a JSON object")
		return
	}

	patch := store.ProfilePatch{At: s.now()}
	var err error
	if patch.DisplayName, err = field[string](raw, "displayName"); err != nil {
		writeError(w, s.log, http.StatusUnprocessableEntity, codeValidationFailed, "displayName must be a string")
		return
	}
	if patch.BirthYear, err = field[int](raw, "birthYear"); err != nil {
		writeError(w, s.log, http.StatusUnprocessableEntity, codeValidationFailed, "birthYear must be a number")
		return
	}
	if patch.Sex, err = field[string](raw, "sex"); err != nil {
		writeError(w, s.log, http.StatusUnprocessableEntity, codeValidationFailed, "sex must be a string")
		return
	}
	if patch.HeightCm, err = field[float64](raw, "heightCm"); err != nil {
		writeError(w, s.log, http.StatusUnprocessableEntity, codeValidationFailed, "heightCm must be a number")
		return
	}
	if patch.WeightKg, err = field[float64](raw, "weightKg"); err != nil {
		writeError(w, s.log, http.StatusUnprocessableEntity, codeValidationFailed, "weightKg must be a number")
		return
	}
	if patch.Timezone, err = field[string](raw, "timezone"); err != nil {
		writeError(w, s.log, http.StatusUnprocessableEntity, codeValidationFailed, "timezone must be a string")
		return
	}
	if patch.Units, err = field[string](raw, "units"); err != nil {
		writeError(w, s.log, http.StatusUnprocessableEntity, codeValidationFailed, "units must be a string")
		return
	}

	// Дата рождения приходит как YYYY-MM-DD: время суток здесь не значит ничего.
	if rawDate, present := raw["birthDate"]; present {
		if string(rawDate) == "null" {
			patch.BirthDate = store.ClearField[time.Time]()
		} else {
			var text string
			if err := json.Unmarshal(rawDate, &text); err != nil {
				writeError(w, s.log, http.StatusUnprocessableEntity, codeValidationFailed, "birthDate must be a string")
				return
			}
			parsed, err := time.Parse("2006-01-02", text)
			if err != nil {
				writeError(w, s.log, http.StatusUnprocessableEntity, codeValidationFailed, "birthDate must be YYYY-MM-DD")
				return
			}
			patch.BirthDate = store.SetField(parsed.UTC())
		}
	}

	updated, err := s.store.UpdateProfile(r.Context(), user.ID, patch)
	switch {
	case errors.Is(err, store.ErrInvalidValue):
		writeError(w, s.log, http.StatusUnprocessableEntity, codeValidationFailed, "a value is outside the allowed range")
	case errors.Is(err, store.ErrNotFound):
		writeError(w, s.log, http.StatusNotFound, codeNotFound, "profile not found")
	case err != nil:
		s.internal(w, r, "update profile failed", err)
	default:
		writeJSON(w, s.log, http.StatusOK, toProfileBody(updated, s.now()))
	}
}

type goalBody struct {
	Code      string  `json:"code"`
	StartedAt string  `json:"startedAt"`
	EndedAt   *string `json:"endedAt"`
}

func toGoalBody(g store.Goal) goalBody {
	body := goalBody{Code: g.Code, StartedAt: g.StartedAt.UTC().Format(time.RFC3339)}
	if g.EndedAt != nil {
		ended := g.EndedAt.UTC().Format(time.RFC3339)
		body.EndedAt = &ended
	}
	return body
}

type goalStateResponse struct {
	Current *goalBody  `json:"current"`
	History []goalBody `json:"history"`
}

func (s *Server) handleGetGoal(w http.ResponseWriter, r *http.Request, user store.User) {
	history, err := s.store.UserGoalHistory(r.Context(), user.ID, 0)
	if err != nil {
		s.internal(w, r, "load goal history failed", err)
		return
	}
	body := goalStateResponse{History: make([]goalBody, 0, len(history))}
	for _, goal := range history {
		out := toGoalBody(goal)
		body.History = append(body.History, out)
		if goal.InForce() {
			current := out
			body.Current = &current
		}
	}
	writeJSON(w, s.log, http.StatusOK, body)
}

type setGoalRequest struct {
	Code string `json:"code"`
}

// handleSetGoal закрывает действующую цель и открывает новую.
//
// Повтор той же цели — не изменение: история не должна узнавать о том, чего не
// было. Ответ в этом случае 200, а не 201.
func (s *Server) handleSetGoal(w http.ResponseWriter, r *http.Request, user store.User) {
	var req setGoalRequest
	if err := decodeJSON(w, r, &req); err != nil {
		writeError(w, s.log, http.StatusBadRequest, codeInvalidRequest, "request body must be a JSON object")
		return
	}
	goal, changed, err := s.store.SetUserGoal(r.Context(), user.ID, req.Code, s.now())
	switch {
	case errors.Is(err, store.ErrUnknownCode):
		writeError(w, s.log, http.StatusUnprocessableEntity, codeValidationFailed, "goal code is not in the dictionary")
	case errors.Is(err, store.ErrNotFound):
		writeError(w, s.log, http.StatusNotFound, codeNotFound, "profile not found")
	case err != nil:
		s.internal(w, r, "set goal failed", err)
	case changed:
		writeJSON(w, s.log, http.StatusCreated, toGoalBody(goal))
	default:
		writeJSON(w, s.log, http.StatusOK, toGoalBody(goal))
	}
}

type sportBody struct {
	Code     string `json:"code"`
	Priority int    `json:"priority"`
}

type sportsResponse struct {
	Items []sportBody `json:"items"`
}

type replaceSportsRequest struct {
	Items []sportBody `json:"items"`
}

func (s *Server) handleGetSports(w http.ResponseWriter, r *http.Request, user store.User) {
	sports, err := s.store.UserSports(r.Context(), user.ID)
	if err != nil {
		s.internal(w, r, "list sports failed", err)
		return
	}
	body := sportsResponse{Items: make([]sportBody, 0, len(sports))}
	for _, sport := range sports {
		body.Items = append(body.Items, sportBody{Code: sport.Code, Priority: sport.Priority})
	}
	writeJSON(w, s.log, http.StatusOK, body)
}

// handlePutSports заменяет список целиком: экран показывает упорядоченный
// набор, и «добавить один» без перестановки остальных не бывает.
func (s *Server) handlePutSports(w http.ResponseWriter, r *http.Request, user store.User) {
	var req replaceSportsRequest
	if err := decodeJSON(w, r, &req); err != nil {
		writeError(w, s.log, http.StatusBadRequest, codeInvalidRequest, "request body must be a JSON object")
		return
	}
	sports := make([]store.UserSport, 0, len(req.Items))
	for i, item := range req.Items {
		priority := item.Priority
		if priority == 0 {
			// Порядок в теле — это и есть приоритет, когда клиент его не назвал.
			priority = i + 1
		}
		sports = append(sports, store.UserSport{UserID: user.ID, Code: item.Code, Priority: priority})
	}

	stored, err := s.store.ReplaceUserSports(r.Context(), user.ID, sports, s.now())
	switch {
	case errors.Is(err, store.ErrUnknownCode):
		writeError(w, s.log, http.StatusUnprocessableEntity, codeValidationFailed, "sport code is not in the dictionary")
	case errors.Is(err, store.ErrInvalidValue):
		writeError(w, s.log, http.StatusUnprocessableEntity, codeValidationFailed, "sports must have distinct codes and ranks")
	case errors.Is(err, store.ErrNotFound):
		writeError(w, s.log, http.StatusNotFound, codeNotFound, "profile not found")
	case err != nil:
		s.internal(w, r, "replace sports failed", err)
	default:
		body := sportsResponse{Items: make([]sportBody, 0, len(stored))}
		for _, sport := range stored {
			body.Items = append(body.Items, sportBody{Code: sport.Code, Priority: sport.Priority})
		}
		writeJSON(w, s.log, http.StatusOK, body)
	}
}

// restrictionBody — травма или проблемная зона ровно так, как её описал
// человек. Это не диагноз: severity — число, которое он сам подвинул на шкале
// 1–5, note — его собственные слова. Сервер ничего из этого не толкует.
type restrictionBody struct {
	ID         string  `json:"id"`
	BodyKind   string  `json:"bodyKind"`
	BodyCode   string  `json:"bodyCode"`
	Side       string  `json:"side"`
	Severity   int     `json:"severity"`
	Note       string  `json:"note"`
	Active     bool    `json:"active"`
	CreatedAt  string  `json:"createdAt"`
	ResolvedAt *string `json:"resolvedAt"`
}

func toRestrictionBody(r store.UserRestriction) restrictionBody {
	body := restrictionBody{
		ID: r.ID, BodyKind: r.BodyKind, BodyCode: r.BodyCode, Side: r.Side,
		Severity: r.Severity, Note: r.Note, Active: r.Active(),
		CreatedAt: r.CreatedAt.UTC().Format(time.RFC3339),
	}
	if r.ResolvedAt != nil {
		resolved := r.ResolvedAt.UTC().Format(time.RFC3339)
		body.ResolvedAt = &resolved
	}
	return body
}

type restrictionsResponse struct {
	Items []restrictionBody `json:"items"`
}

type addRestrictionRequest struct {
	BodyKind string `json:"bodyKind"`
	BodyCode string `json:"bodyCode"`
	Side     string `json:"side"`
	Severity int    `json:"severity"`
	Note     string `json:"note"`
}

func (s *Server) handleGetRestrictions(w http.ResponseWriter, r *http.Request, user store.User) {
	restrictions, err := s.store.UserRestrictions(r.Context(), user.ID)
	if err != nil {
		s.internal(w, r, "list restrictions failed", err)
		return
	}
	body := restrictionsResponse{Items: make([]restrictionBody, 0, len(restrictions))}
	for _, restriction := range restrictions {
		body.Items = append(body.Items, toRestrictionBody(restriction))
	}
	writeJSON(w, s.log, http.StatusOK, body)
}

func (s *Server) handleAddRestriction(w http.ResponseWriter, r *http.Request, user store.User) {
	var req addRestrictionRequest
	if err := decodeJSON(w, r, &req); err != nil {
		writeError(w, s.log, http.StatusBadRequest, codeInvalidRequest, "request body must be a JSON object")
		return
	}
	added, err := s.store.AddUserRestriction(r.Context(), store.UserRestriction{
		UserID: user.ID, BodyKind: req.BodyKind, BodyCode: req.BodyCode,
		Side: req.Side, Severity: req.Severity, Note: req.Note, CreatedAt: s.now(),
	})
	switch {
	case errors.Is(err, store.ErrUnknownCode):
		writeError(w, s.log, http.StatusUnprocessableEntity, codeValidationFailed, "body code is not in the dictionary")
	case errors.Is(err, store.ErrInvalidValue):
		writeError(w, s.log, http.StatusUnprocessableEntity, codeValidationFailed, "a value is outside the allowed range")
	case errors.Is(err, store.ErrNotFound):
		writeError(w, s.log, http.StatusNotFound, codeNotFound, "profile not found")
	case err != nil:
		s.internal(w, r, "add restriction failed", err)
	default:
		writeJSON(w, s.log, http.StatusCreated, toRestrictionBody(added))
	}
}

// handlePatchRestriction меняет или закрывает ограничение. Удаления нет
// намеренно: план, построенный месяц назад, строился с его учётом.
func (s *Server) handlePatchRestriction(w http.ResponseWriter, r *http.Request, user store.User) {
	var raw map[string]json.RawMessage
	if err := decodeJSON(w, r, &raw); err != nil {
		writeError(w, s.log, http.StatusBadRequest, codeInvalidRequest, "request body must be a JSON object")
		return
	}

	patch := store.RestrictionPatch{UserID: user.ID, ID: r.PathValue("restrictionId"), At: s.now()}
	var err error
	if patch.Side, err = field[string](raw, "side"); err != nil {
		writeError(w, s.log, http.StatusUnprocessableEntity, codeValidationFailed, "side must be a string")
		return
	}
	if patch.Severity, err = field[int](raw, "severity"); err != nil {
		writeError(w, s.log, http.StatusUnprocessableEntity, codeValidationFailed, "severity must be a number")
		return
	}
	if patch.Note, err = field[string](raw, "note"); err != nil {
		writeError(w, s.log, http.StatusUnprocessableEntity, codeValidationFailed, "note must be a string")
		return
	}
	if patch.Active, err = field[bool](raw, "active"); err != nil {
		writeError(w, s.log, http.StatusUnprocessableEntity, codeValidationFailed, "active must be a boolean")
		return
	}

	updated, err := s.store.UpdateUserRestriction(r.Context(), patch)
	switch {
	case errors.Is(err, store.ErrNotFound):
		// Чужое ограничение отвечает тем же, чем несуществующее.
		writeError(w, s.log, http.StatusNotFound, codeNotFound, "restriction not found")
	case errors.Is(err, store.ErrInvalidValue):
		writeError(w, s.log, http.StatusUnprocessableEntity, codeValidationFailed, "a value is outside the allowed range")
	case err != nil:
		s.internal(w, r, "update restriction failed", err)
	default:
		writeJSON(w, s.log, http.StatusOK, toRestrictionBody(updated))
	}
}

// onboardingResponse отвечает на единственный вопрос клиента при запуске:
// показывать онбординг или нет. Отдельный эндпоинт вместо флага в профиле —
// потому что «пройден» складывается из трёх разных сущностей, и считать это
// на клиенте значит повторить правило в двух местах.
type onboardingResponse struct {
	GoalSet          bool `json:"goalSet"`
	SportsChosen     bool `json:"sportsChosen"`
	RestrictionsSeen bool `json:"restrictionsSeen"`
	ProfileStarted   bool `json:"profileStarted"`
	Complete         bool `json:"complete"`
}

func (s *Server) handleOnboarding(w http.ResponseWriter, r *http.Request, user store.User) {
	ctx := r.Context()

	_, goalErr := s.store.CurrentUserGoal(ctx, user.ID)
	if goalErr != nil && !errors.Is(goalErr, store.ErrNotFound) {
		s.internal(w, r, "onboarding: goal failed", goalErr)
		return
	}
	sports, err := s.store.UserSports(ctx, user.ID)
	if err != nil {
		s.internal(w, r, "onboarding: sports failed", err)
		return
	}
	restrictions, err := s.store.UserRestrictions(ctx, user.ID)
	if err != nil {
		s.internal(w, r, "onboarding: restrictions failed", err)
		return
	}
	profile, profileErr := s.store.Profile(ctx, user.ID)
	if profileErr != nil && !errors.Is(profileErr, store.ErrNotFound) {
		s.internal(w, r, "onboarding: profile failed", profileErr)
		return
	}

	body := onboardingResponse{
		GoalSet:      goalErr == nil,
		SportsChosen: len(sports) > 0,
		// Экран ограничений можно пройти, ничего не добавив: «у меня ничего не
		// болит» — это ответ. Поэтому шаг считается пройденным вместе с целью,
		// а не по числу травм.
		RestrictionsSeen: len(restrictions) > 0 || goalErr == nil,
		ProfileStarted:   profileErr == nil && profile.DisplayName != "",
	}
	body.Complete = body.GoalSet && body.SportsChosen
	writeJSON(w, s.log, http.StatusOK, body)
}
