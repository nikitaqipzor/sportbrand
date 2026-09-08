package httpapi

import (
	"errors"
	"net/http"
	"time"

	"athletica.ai/api/internal/readiness"
	"athletica.ai/api/internal/store"
)

// Домен «Готовность и восстановление»: экраны 6, 7 и 8 прототипа.
//
// Здесь действует правило проекта в самой строгой форме. Балл готовности
// возвращается только вместе с составляющими — каждый ответ, его вес и его
// вклад, — и только когда утро действительно заполнено. Незаполненное утро
// отвечает `readiness: null`: экран обязан сказать «не заполнено», а не
// показать правдоподобное число. Именно за это из прототипа была вырезана
// «ГОТОВНОСТЬ 78».

// checkInBody — ответы человека о своём утре ровно так, как он их дал.
type checkInBody struct {
	Date         string  `json:"date"`
	SleepHours   float64 `json:"sleepHours"`
	SleepQuality int     `json:"sleepQuality"`
	Energy       int     `json:"energy"`
	Stress       int     `json:"stress"`
	Soreness     int     `json:"soreness"`
	Note         string  `json:"note"`
	UpdatedAt    string  `json:"updatedAt"`
}

func toCheckInBody(c store.RecoveryCheckIn) checkInBody {
	return checkInBody{
		Date: c.DateKey(), SleepHours: c.SleepHours, SleepQuality: c.SleepQuality,
		Energy: c.Energy, Stress: c.Stress, Soreness: c.Soreness, Note: c.Note,
		UpdatedAt: c.UpdatedAt.UTC().Format(time.RFC3339),
	}
}

// readinessBody — балл, его слагаемые и решение. Слагаемые не необязательная
// подробность: без них число нечем проверить.
type readinessBody struct {
	Score      int                   `json:"score"`
	Components []readiness.Component `json:"components"`
	Decision   readiness.Decision    `json:"decision"`
}

func toReadinessBody(a readiness.Assessment) readinessBody {
	return readinessBody{Score: a.Score, Components: a.Components, Decision: a.Decision}
}

type suggestionBody struct {
	ExerciseID        string  `json:"exerciseId"`
	PreviousWeightKg  float64 `json:"previousWeightKg"`
	PreviousSets      int     `json:"previousSets"`
	SuggestedWeightKg float64 `json:"suggestedWeightKg"`
	SuggestedSets     int     `json:"suggestedSets"`
	Changed           bool    `json:"changed"`
}

// todayResponse — ответ на единственный вопрос главного экрана: что делать
// сегодня и почему именно это.
type todayResponse struct {
	Date      string           `json:"date"`
	CheckIn   *checkInBody     `json:"checkIn"`
	Readiness *readinessBody   `json:"readiness"`
	Session   *sessionBody     `json:"session"`
	Adjusted  bool             `json:"adjusted"`
	Items     []suggestionBody `json:"suggestions"`
}

type sessionBody struct {
	WorkoutID   string `json:"workoutId"`
	CompletedAt string `json:"completedAt"`
}

// requestedDay reads the ?date= parameter.
//
// The day comes from the client because only the client knows the athlete's
// clock: a check-in filled at half past midnight belongs to the day the person
// says it does. Without the parameter the server falls back to its own UTC day
// — documented, and the only thing it can honestly assume.
func (s *Server) requestedDay(raw string) (time.Time, error) {
	if raw == "" {
		now := s.now().UTC()
		return time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, time.UTC), nil
	}
	return time.Parse("2006-01-02", raw)
}

func (s *Server) handleGetCheckIn(w http.ResponseWriter, r *http.Request, user store.User) {
	day, err := s.requestedDay(r.URL.Query().Get("date"))
	if err != nil {
		writeError(w, s.log, http.StatusBadRequest, codeInvalidRequest, "date must be YYYY-MM-DD")
		return
	}

	checkIn, err := s.store.RecoveryCheckInOn(r.Context(), user.ID, day)
	switch {
	case errors.Is(err, store.ErrNotFound):
		// Незаполненное утро — не ошибка, а состояние. 404 заставил бы клиент
		// разбирать ошибку там, где ответ на вопрос — «ещё нет».
		writeJSON(w, s.log, http.StatusOK, todayResponse{Date: day.Format("2006-01-02"), Items: []suggestionBody{}})
	case err != nil:
		s.internal(w, r, "load check-in failed", err)
	default:
		assessment := assess(checkIn)
		body := toCheckInBody(checkIn)
		readinessOut := toReadinessBody(assessment)
		writeJSON(w, s.log, http.StatusOK, todayResponse{
			Date: checkIn.DateKey(), CheckIn: &body, Readiness: &readinessOut, Items: []suggestionBody{},
		})
	}
}

func assess(c store.RecoveryCheckIn) readiness.Assessment {
	return readiness.Assess(readiness.CheckIn{
		SleepHours:   c.SleepHours,
		SleepQuality: c.SleepQuality,
		Energy:       c.Energy,
		Stress:       c.Stress,
		Soreness:     c.Soreness,
	})
}

type saveCheckInRequest struct {
	Date         string  `json:"date"`
	SleepHours   float64 `json:"sleepHours"`
	SleepQuality int     `json:"sleepQuality"`
	Energy       int     `json:"energy"`
	Stress       int     `json:"stress"`
	Soreness     int     `json:"soreness"`
	Note         string  `json:"note"`
}

// handleSaveCheckIn records or corrects one morning.
//
// A repeat answer for the same day is a correction, not a second morning, and
// answers 200 rather than 201. The distinction matters to the client: 201 means
// a day appeared in the history, 200 means one changed.
func (s *Server) handleSaveCheckIn(w http.ResponseWriter, r *http.Request, user store.User) {
	var req saveCheckInRequest
	if err := decodeJSON(w, r, &req); err != nil {
		writeError(w, s.log, http.StatusBadRequest, codeInvalidRequest, "request body must be a JSON object")
		return
	}
	day, err := s.requestedDay(req.Date)
	if err != nil {
		writeError(w, s.log, http.StatusUnprocessableEntity, codeValidationFailed, "date must be YYYY-MM-DD")
		return
	}

	saved, created, err := s.store.SaveRecoveryCheckIn(r.Context(), store.RecoveryCheckIn{
		UserID: user.ID, Date: day,
		SleepHours: req.SleepHours, SleepQuality: req.SleepQuality,
		Energy: req.Energy, Stress: req.Stress, Soreness: req.Soreness, Note: req.Note,
	})
	switch {
	case errors.Is(err, store.ErrInvalidValue):
		writeError(w, s.log, http.StatusUnprocessableEntity, codeValidationFailed,
			"sleepHours must be 0…24 and every scale answer 1…5")
	case errors.Is(err, store.ErrNotFound):
		writeError(w, s.log, http.StatusNotFound, codeNotFound, "account not found")
	case err != nil:
		s.internal(w, r, "save check-in failed", err)
	default:
		assessment := assess(saved)
		body := toCheckInBody(saved)
		readinessOut := toReadinessBody(assessment)
		status := http.StatusOK
		if created {
			status = http.StatusCreated
		}
		writeJSON(w, s.log, status, todayResponse{
			Date: saved.DateKey(), CheckIn: &body, Readiness: &readinessOut, Items: []suggestionBody{},
		})
	}
}

type checkInHistoryResponse struct {
	Items []historyEntry `json:"items"`
}

type historyEntry struct {
	CheckIn checkInBody    `json:"checkIn"`
	Score   int            `json:"score"`
	Band    readiness.Band `json:"band"`
}

// handleCheckInHistory returns the recent mornings with the score each one
// produces. The scores are recomputed on read: the stored row holds answers
// only, so a corrected formula corrects the whole history instead of leaving
// numbers nobody can reproduce.
func (s *Server) handleCheckInHistory(w http.ResponseWriter, r *http.Request, user store.User) {
	limit, err := optionalInt(r.URL.Query().Get("limit"), 30)
	if err != nil || limit < 0 {
		writeError(w, s.log, http.StatusBadRequest, codeInvalidRequest, "limit must be a non-negative integer")
		return
	}

	history, err := s.store.RecentRecoveryCheckIns(r.Context(), user.ID, limit)
	if err != nil {
		s.internal(w, r, "load check-in history failed", err)
		return
	}
	body := checkInHistoryResponse{Items: make([]historyEntry, 0, len(history))}
	for _, checkIn := range history {
		assessment := assess(checkIn)
		body.Items = append(body.Items, historyEntry{
			CheckIn: toCheckInBody(checkIn),
			Score:   assessment.Score,
			Band:    assessment.Decision.Band,
		})
	}
	writeJSON(w, s.log, http.StatusOK, body)
}

// handleToday is the main screen's answer: readiness, and the session it
// changed. The two are returned together on purpose — a score that changes
// nothing is decoration, and the client should never have to join them itself.
func (s *Server) handleToday(w http.ResponseWriter, r *http.Request, user store.User) {
	day, err := s.requestedDay(r.URL.Query().Get("date"))
	if err != nil {
		writeError(w, s.log, http.StatusBadRequest, codeInvalidRequest, "date must be YYYY-MM-DD")
		return
	}

	plan, err := s.readiness.Today(r.Context(), user.ID, day)
	if err != nil {
		s.internal(w, r, "today failed", err)
		return
	}

	body := todayResponse{
		Date:     plan.Date.Format("2006-01-02"),
		Adjusted: plan.Adjusted(),
		Items:    make([]suggestionBody, 0, len(plan.Suggestions)),
	}
	if plan.CheckIn != nil {
		checkIn := toCheckInBody(*plan.CheckIn)
		body.CheckIn = &checkIn
	}
	if plan.Assessment != nil {
		assessment := toReadinessBody(*plan.Assessment)
		body.Readiness = &assessment
	}
	if plan.LastWorkoutID != "" {
		session := sessionBody{WorkoutID: plan.LastWorkoutID}
		if plan.LastWorkoutAt != nil {
			session.CompletedAt = plan.LastWorkoutAt.UTC().Format(time.RFC3339)
		}
		body.Session = &session
	}
	for _, suggestion := range plan.Suggestions {
		body.Items = append(body.Items, suggestionBody{
			ExerciseID:        suggestion.ExerciseID,
			PreviousWeightKg:  suggestion.PreviousWeightKg,
			PreviousSets:      suggestion.PreviousSets,
			SuggestedWeightKg: suggestion.SuggestedWeightKg,
			SuggestedSets:     suggestion.SuggestedSets,
			Changed:           suggestion.Changed(),
		})
	}
	writeJSON(w, s.log, http.StatusOK, body)
}
