package httpapi

import (
	"errors"
	"net/http"
	"time"

	"athletica.ai/api/internal/store"
)

// Домен «Другие виды спорта»: экраны 17, 18, 19 и 22.
//
// Приложение мультиспортивное с первого экрана онбординга, но до сих пор ничего
// не делало с ответом «я плаваю». Здесь этот разрыв закрывается.
//
// Главное — чего в ответах НЕТ. Прототип показывал на этих экранах пульс,
// мощность в ваттах, каденс, скорость и «зону 2». Датчиков у продукта нет, и
// каждое из этих чисел было бы выдумано. Отдаётся ровно то, что человек ввёл
// сам, и точность бросков, посчитанная из двух его же чисел.

type sportSessionBody struct {
	ID          string `json:"id"`
	Sport       string `json:"sport"`
	Date        string `json:"date"`
	DurationMin int    `json:"durationMin"`
	Effort      *int   `json:"effort"`
	DistanceM   *int   `json:"distanceM"`
	PoolLengthM *int   `json:"poolLengthM"`
	ShotsMade   *int   `json:"shotsMade"`
	ShotsTried  *int   `json:"shotsAttempted"`
	// Accuracy отсутствует, когда броски не считали. Ноль означал бы «ни разу
	// не попал» — это другое утверждение.
	Accuracy  *float64 `json:"accuracy"`
	Note      string   `json:"note"`
	CreatedAt string   `json:"createdAt"`
}

func toSportSessionBody(s store.SportSession) sportSessionBody {
	body := sportSessionBody{
		ID: s.ID, Sport: s.SportCode, Date: s.Date.UTC().Format("2006-01-02"),
		DurationMin: s.DurationMin, Effort: s.Effort, DistanceM: s.DistanceM,
		PoolLengthM: s.PoolLengthM, ShotsMade: s.ShotsMade, ShotsTried: s.ShotsAttempted,
		Note: s.Note, CreatedAt: s.CreatedAt.UTC().Format(time.RFC3339),
	}
	if accuracy, ok := s.Accuracy(); ok {
		body.Accuracy = &accuracy
	}
	return body
}

type sportSessionsResponse struct {
	Items []sportSessionBody `json:"items"`
}

type createSportSessionRequest struct {
	ID          string `json:"id"`
	Sport       string `json:"sport"`
	Date        string `json:"date"`
	DurationMin int    `json:"durationMin"`
	Effort      *int   `json:"effort"`
	DistanceM   *int   `json:"distanceM"`
	PoolLengthM *int   `json:"poolLengthM"`
	ShotsMade   *int   `json:"shotsMade"`
	ShotsTried  *int   `json:"shotsAttempted"`
	Note        string `json:"note"`
}

// handleCreateSportSession records one session outside the gym.
//
// The client generates the identifier, exactly as it does for a workout: a
// session gets logged at the poolside or at the edge of a court, where there is
// often no signal, and a repeat of a request whose answer never arrived must
// return the stored session rather than create a second one. That is why the
// repeat answers 200 and the first write 201.
func (s *Server) handleCreateSportSession(w http.ResponseWriter, r *http.Request, user store.User) {
	var req createSportSessionRequest
	if err := decodeJSON(w, r, &req); err != nil {
		writeError(w, s.log, http.StatusBadRequest, codeInvalidRequest, "request body must be a JSON object")
		return
	}
	if req.ID == "" {
		writeError(w, s.log, http.StatusUnprocessableEntity, codeValidationFailed,
			"id is required: the client names the session so a retry cannot duplicate it")
		return
	}
	day, err := s.requestedDay(req.Date)
	if err != nil {
		writeError(w, s.log, http.StatusUnprocessableEntity, codeValidationFailed, "date must be YYYY-MM-DD")
		return
	}

	saved, created, err := s.store.CreateSportSession(r.Context(), store.SportSession{
		ID: req.ID, UserID: user.ID, SportCode: req.Sport, Date: day,
		DurationMin: req.DurationMin, Effort: req.Effort, DistanceM: req.DistanceM,
		PoolLengthM: req.PoolLengthM, ShotsMade: req.ShotsMade, ShotsAttempted: req.ShotsTried,
		Note: req.Note, CreatedAt: s.now(),
	})
	switch {
	case errors.Is(err, store.ErrInvalidValue):
		writeError(w, s.log, http.StatusUnprocessableEntity, codeValidationFailed,
			"a value is outside the allowed range, or shots made exceed shots attempted")
	case errors.Is(err, store.ErrUnknownCode):
		writeError(w, s.log, http.StatusUnprocessableEntity, codeValidationFailed,
			"sport is not in the dictionary")
	case errors.Is(err, store.ErrNotFound):
		writeError(w, s.log, http.StatusNotFound, codeNotFound, "account not found")
	case err != nil:
		s.internal(w, r, "create sport session failed", err)
	case created:
		writeJSON(w, s.log, http.StatusCreated, toSportSessionBody(saved))
	default:
		writeJSON(w, s.log, http.StatusOK, toSportSessionBody(saved))
	}
}

func (s *Server) handleListSportSessions(w http.ResponseWriter, r *http.Request, user store.User) {
	query := r.URL.Query()
	filter := store.SportSessionFilter{SportCode: query.Get("sport")}

	if raw := query.Get("from"); raw != "" {
		from, err := time.Parse("2006-01-02", raw)
		if err != nil {
			writeError(w, s.log, http.StatusBadRequest, codeInvalidRequest, "from must be YYYY-MM-DD")
			return
		}
		filter.From = &from
	}
	if raw := query.Get("to"); raw != "" {
		to, err := time.Parse("2006-01-02", raw)
		if err != nil {
			writeError(w, s.log, http.StatusBadRequest, codeInvalidRequest, "to must be YYYY-MM-DD")
			return
		}
		filter.To = &to
	}
	limit, err := optionalInt(query.Get("limit"), 50)
	if err != nil || limit < 0 {
		writeError(w, s.log, http.StatusBadRequest, codeInvalidRequest, "limit must be a non-negative integer")
		return
	}
	filter.Limit = limit

	sessions, err := s.store.ListSportSessions(r.Context(), user.ID, filter)
	if err != nil {
		s.internal(w, r, "list sport sessions failed", err)
		return
	}
	body := sportSessionsResponse{Items: make([]sportSessionBody, 0, len(sessions))}
	for _, session := range sessions {
		body.Items = append(body.Items, toSportSessionBody(session))
	}
	writeJSON(w, s.log, http.StatusOK, body)
}

type sportTotalBody struct {
	Sport     string `json:"sport"`
	Sessions  int    `json:"sessions"`
	Minutes   int    `json:"minutes"`
	DistanceM int    `json:"distanceM"`
	// WithDistance говорит, по скольким занятиям сложена дистанция. Без него
	// средняя дистанция врала бы: занятия без неё не считаются нулями.
	WithDistance   int      `json:"sessionsWithDistance"`
	ShotsMade      int      `json:"shotsMade"`
	ShotsAttempted int      `json:"shotsAttempted"`
	Accuracy       *float64 `json:"accuracy"`
}

type sportTotalsResponse struct {
	From  string           `json:"from"`
	To    string           `json:"to"`
	Items []sportTotalBody `json:"items"`
}

// handleSportTotals sums the caller's sessions per sport — screen 22.
//
// Every number here is a sum of rows the athlete entered. There is no training
// load, no fitness score and no trend: the product has nothing to compute them
// from that a person could check.
func (s *Server) handleSportTotals(w http.ResponseWriter, r *http.Request, user store.User) {
	query := r.URL.Query()
	to := s.now().UTC().AddDate(0, 0, 1)
	from := to.AddDate(0, 0, -29)

	if raw := query.Get("from"); raw != "" {
		parsed, err := time.Parse("2006-01-02", raw)
		if err != nil {
			writeError(w, s.log, http.StatusBadRequest, codeInvalidRequest, "from must be YYYY-MM-DD")
			return
		}
		from = parsed
	}
	if raw := query.Get("to"); raw != "" {
		parsed, err := time.Parse("2006-01-02", raw)
		if err != nil {
			writeError(w, s.log, http.StatusBadRequest, codeInvalidRequest, "to must be YYYY-MM-DD")
			return
		}
		to = parsed
	}

	totals, err := s.store.SportTotals(r.Context(), user.ID, from, to)
	if err != nil {
		s.internal(w, r, "sport totals failed", err)
		return
	}
	body := sportTotalsResponse{
		From:  from.UTC().Format("2006-01-02"),
		To:    to.UTC().AddDate(0, 0, -1).Format("2006-01-02"),
		Items: make([]sportTotalBody, 0, len(totals)),
	}
	for _, total := range totals {
		entry := sportTotalBody{
			Sport: total.SportCode, Sessions: total.Sessions, Minutes: total.Minutes,
			DistanceM: total.DistanceM, WithDistance: total.WithDistance,
			ShotsMade: total.ShotsMade, ShotsAttempted: total.ShotsAttempted,
		}
		if total.ShotsAttempted > 0 {
			accuracy := float64(total.ShotsMade) / float64(total.ShotsAttempted)
			entry.Accuracy = &accuracy
		}
		body.Items = append(body.Items, entry)
	}
	writeJSON(w, s.log, http.StatusOK, body)
}
