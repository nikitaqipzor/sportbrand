package httpapi

import (
	"errors"
	"net/http"
	"time"

	"athletica.ai/api/internal/plans"
	"athletica.ai/api/internal/store"
)

// Домен «План»: экраны 5, 10, 11 и 12 прототипа.
//
// Главное здесь — что план и журнал не смешиваются. Неделя отдаёт две
// независимые вещи: что собирались сделать и что сделали. Их слияние сделало
// бы фразу «в четверг пропустил» непредставимой: неделя выглядела бы ровно так,
// как сложилось.
//
// Ни «нагрузки 312 / 420», ни «баланса 92%» из прототипа здесь нет. Это были
// числа без определения и без источника. Отдаётся то, что человек может
// пересчитать: сколько тренировок запланировано и сколько завершено.

type planExerciseBody struct {
	ExerciseID string `json:"exerciseId"`
	Position   int    `json:"position"`
	TargetSets int    `json:"targetSets"`
	RepMin     int    `json:"repMin"`
	RepMax     int    `json:"repMax"`
	Note       string `json:"note"`
}

type planDayBody struct {
	Weekday int    `json:"weekday"`
	Kind    string `json:"kind"`
	Title   string `json:"title"`
	// Rest продублирован полем, а не выведен из kind, потому что клиент рисует
	// день отдыха иначе и не должен знать про строку "rest".
	Rest      bool               `json:"rest"`
	Exercises []planExerciseBody `json:"exercises"`
}

func toPlanDayBody(day store.PlanDay) planDayBody {
	body := planDayBody{
		Weekday: day.Weekday, Kind: day.Kind, Title: day.Title, Rest: day.Rest(),
		Exercises: make([]planExerciseBody, 0, len(day.Exercises)),
	}
	for _, exercise := range day.Exercises {
		body.Exercises = append(body.Exercises, planExerciseBody{
			ExerciseID: exercise.ExerciseID, Position: exercise.Position,
			TargetSets: exercise.TargetSets, RepMin: exercise.RepMin,
			RepMax: exercise.RepMax, Note: exercise.Note,
		})
	}
	return body
}

type planBody struct {
	ID        string        `json:"id"`
	Name      string        `json:"name"`
	Origin    string        `json:"origin"`
	CreatedAt string        `json:"createdAt"`
	Days      []planDayBody `json:"days"`
}

func toPlanBody(plan store.TrainingPlan) planBody {
	body := planBody{
		ID: plan.ID, Name: plan.Name, Origin: plan.Origin,
		CreatedAt: plan.CreatedAt.UTC().Format(time.RFC3339),
		Days:      make([]planDayBody, 0, len(plan.Days)),
	}
	for _, day := range plan.Days {
		body.Days = append(body.Days, toPlanDayBody(day))
	}
	return body
}

type planResponse struct {
	// Plan отсутствует, пока программы нет. Это обычное состояние нового
	// аккаунта, и 404 заставил бы клиент разбирать ошибку там, где ответ —
	// «ещё не собрана».
	Plan *planBody `json:"plan"`
}

func (s *Server) handleGetPlan(w http.ResponseWriter, r *http.Request, user store.User) {
	plan, err := s.plans.Plan(r.Context(), user.ID)
	switch {
	case errors.Is(err, plans.ErrNoPlan):
		writeJSON(w, s.log, http.StatusOK, planResponse{})
	case err != nil:
		s.internal(w, r, "load plan failed", err)
	default:
		body := toPlanBody(plan)
		writeJSON(w, s.log, http.StatusOK, planResponse{Plan: &body})
	}
}

type planDayRequest struct {
	Weekday   int    `json:"weekday"`
	Kind      string `json:"kind"`
	Title     string `json:"title"`
	Exercises []struct {
		ExerciseID string `json:"exerciseId"`
		TargetSets int    `json:"targetSets"`
		RepMin     int    `json:"repMin"`
		RepMax     int    `json:"repMax"`
		Note       string `json:"note"`
	} `json:"exercises"`
}

func (in planDayRequest) toInput() store.PlanDayInput {
	day := store.PlanDayInput{
		Weekday: in.Weekday, Kind: in.Kind, Title: in.Title,
		Exercises: make([]store.PlanExerciseInput, 0, len(in.Exercises)),
	}
	for _, exercise := range in.Exercises {
		day.Exercises = append(day.Exercises, store.PlanExerciseInput{
			ExerciseID: exercise.ExerciseID, TargetSets: exercise.TargetSets,
			RepMin: exercise.RepMin, RepMax: exercise.RepMax, Note: exercise.Note,
		})
	}
	return day
}

type createPlanRequest struct {
	Name string           `json:"name"`
	Days []planDayRequest `json:"days"`
}

// handleCreatePlan stores a plan the athlete built. Creating a plan archives
// the previous one: "one plan in force" is an invariant, and the client never
// has to sequence two calls to keep it.
func (s *Server) handleCreatePlan(w http.ResponseWriter, r *http.Request, user store.User) {
	var req createPlanRequest
	if err := decodeJSON(w, r, &req); err != nil {
		writeError(w, s.log, http.StatusBadRequest, codeInvalidRequest, "request body must be a JSON object")
		return
	}
	days := make([]store.PlanDayInput, 0, len(req.Days))
	for _, day := range req.Days {
		days = append(days, day.toInput())
	}

	plan, err := s.plans.Create(r.Context(), user.ID, req.Name, days)
	s.writePlanResult(w, r, plan, err, http.StatusCreated)
}

type createFromTemplateRequest struct {
	Template  string   `json:"template"`
	Exercises []string `json:"exercises"`
}

// handleCreatePlanFromTemplate builds a starter week.
//
// The client sends the exercises: which ones a person can do depends on their
// equipment and their injuries, and the server has no business guessing either.
func (s *Server) handleCreatePlanFromTemplate(w http.ResponseWriter, r *http.Request, user store.User) {
	var req createFromTemplateRequest
	if err := decodeJSON(w, r, &req); err != nil {
		writeError(w, s.log, http.StatusBadRequest, codeInvalidRequest, "request body must be a JSON object")
		return
	}

	plan, err := s.plans.CreateFromTemplate(r.Context(), user.ID, req.Template, req.Exercises)
	if errors.Is(err, plans.ErrUnknownTemplate) {
		writeError(w, s.log, http.StatusUnprocessableEntity, codeValidationFailed, "unknown template")
		return
	}
	s.writePlanResult(w, r, plan, err, http.StatusCreated)
}

func (s *Server) writePlanResult(w http.ResponseWriter, r *http.Request, plan store.TrainingPlan, err error, status int) {
	switch {
	case errors.Is(err, store.ErrInvalidValue):
		writeError(w, s.log, http.StatusUnprocessableEntity, codeValidationFailed,
			"a plan day is outside the allowed shape")
	case errors.Is(err, store.ErrUnknownCode):
		writeError(w, s.log, http.StatusUnprocessableEntity, codeValidationFailed,
			"a plan day names an exercise or a sport the catalogue does not have")
	case errors.Is(err, store.ErrNotFound):
		writeError(w, s.log, http.StatusNotFound, codeNotFound, "account not found")
	case err != nil:
		s.internal(w, r, "write plan failed", err)
	default:
		body := toPlanBody(plan)
		writeJSON(w, s.log, status, planResponse{Plan: &body})
	}
}

// handleReplacePlanDay rewrites one day of the plan in force. The builder
// screen edits a whole day at once: an ordered list is not a set of independent
// rows, and applying it piecewise would let the day pass through states that
// are not valid plans.
func (s *Server) handleReplacePlanDay(w http.ResponseWriter, r *http.Request, user store.User) {
	var req planDayRequest
	if err := decodeJSON(w, r, &req); err != nil {
		writeError(w, s.log, http.StatusBadRequest, codeInvalidRequest, "request body must be a JSON object")
		return
	}
	weekday, err := parseWeekday(r.PathValue("weekday"))
	if err != nil {
		writeError(w, s.log, http.StatusBadRequest, codeInvalidRequest, "weekday must be 1…7")
		return
	}
	// Путь — источник истины: тело, спорящее с адресом, отвергается, а не
	// молча трактуется в чью-то пользу.
	if req.Weekday != 0 && req.Weekday != weekday {
		writeError(w, s.log, http.StatusUnprocessableEntity, codeValidationFailed,
			"weekday in the body disagrees with the path")
		return
	}
	req.Weekday = weekday

	day, err := s.plans.ReplaceDay(r.Context(), user.ID, req.toInput())
	switch {
	case errors.Is(err, plans.ErrNoPlan):
		writeError(w, s.log, http.StatusNotFound, codeNotFound, "no active plan")
	case errors.Is(err, store.ErrInvalidValue):
		writeError(w, s.log, http.StatusUnprocessableEntity, codeValidationFailed,
			"the day is outside the allowed shape")
	case errors.Is(err, store.ErrUnknownCode):
		writeError(w, s.log, http.StatusUnprocessableEntity, codeValidationFailed,
			"the day names an exercise or a sport the catalogue does not have")
	case errors.Is(err, store.ErrNotFound):
		writeError(w, s.log, http.StatusNotFound, codeNotFound, "no active plan")
	case err != nil:
		s.internal(w, r, "replace plan day failed", err)
	default:
		writeJSON(w, s.log, http.StatusOK, toPlanDayBody(day))
	}
}

func (s *Server) handleArchivePlan(w http.ResponseWriter, r *http.Request, user store.User) {
	err := s.plans.Archive(r.Context(), user.ID)
	switch {
	case errors.Is(err, plans.ErrNoPlan), errors.Is(err, store.ErrNotFound):
		writeError(w, s.log, http.StatusNotFound, codeNotFound, "no active plan")
	case err != nil:
		s.internal(w, r, "archive plan failed", err)
	default:
		w.WriteHeader(http.StatusNoContent)
	}
}

func parseWeekday(raw string) (int, error) {
	value, err := optionalInt(raw, 0)
	if err != nil || value < 1 || value > 7 {
		return 0, errors.New("weekday out of range")
	}
	return value, nil
}

type weekDayBody struct {
	Date    string       `json:"date"`
	Weekday int          `json:"weekday"`
	Planned *planDayBody `json:"planned"`
	// Workouts — то, что действительно произошло. Отдельно от плана: день с
	// планом и без тренировки — это пропуск, и он обязан быть виден.
	Workouts []weekWorkoutBody `json:"workouts"`
}

type weekWorkoutBody struct {
	ID     string `json:"id"`
	Title  string `json:"title"`
	Status string `json:"status"`
}

type weekResponse struct {
	From string        `json:"from"`
	To   string        `json:"to"`
	Plan *planBody     `json:"plan"`
	Days []weekDayBody `json:"days"`
	// Оба числа — счёт строк, а не оценка нагрузки. Их можно пересчитать
	// глазами по этому же ответу.
	PlannedSessions   int `json:"plannedSessions"`
	CompletedSessions int `json:"completedSessions"`
}

func (s *Server) handleWeek(w http.ResponseWriter, r *http.Request, user store.User) {
	day, err := s.requestedDay(r.URL.Query().Get("date"))
	if err != nil {
		writeError(w, s.log, http.StatusBadRequest, codeInvalidRequest, "date must be YYYY-MM-DD")
		return
	}

	week, err := s.plans.Week(r.Context(), user.ID, day)
	if err != nil {
		s.internal(w, r, "week failed", err)
		return
	}

	body := weekResponse{
		From:              week.From.Format("2006-01-02"),
		To:                week.To.Format("2006-01-02"),
		Days:              make([]weekDayBody, 0, len(week.Days)),
		PlannedSessions:   week.PlannedSessions(),
		CompletedSessions: week.CompletedSessions(),
	}
	if week.Plan != nil {
		plan := toPlanBody(*week.Plan)
		body.Plan = &plan
	}
	for _, day := range week.Days {
		entry := weekDayBody{
			Date: day.Date.Format("2006-01-02"), Weekday: day.Weekday,
			Workouts: make([]weekWorkoutBody, 0, len(day.Workouts)),
		}
		if day.Planned != nil {
			planned := toPlanDayBody(*day.Planned)
			entry.Planned = &planned
		}
		for _, workout := range day.Workouts {
			entry.Workouts = append(entry.Workouts, weekWorkoutBody{
				ID: workout.ID, Title: workout.Title, Status: workout.Status,
			})
		}
		body.Days = append(body.Days, entry)
	}
	writeJSON(w, s.log, http.StatusOK, body)
}

type templateBody struct {
	Key  string `json:"key"`
	Name string `json:"name"`
	Goal string `json:"goal"`
	Days int    `json:"days"`
	// Explanation обязателен: человек, которому предлагают программу, вправе
	// знать, почему предложили именно её.
	Explanation string `json:"explanation"`
}

type templatesResponse struct {
	// Goal — цель, по которой отсортирован список. Пусто, когда цель не
	// выбрана: тогда порядок обычный, и экран так и говорит.
	Goal  string         `json:"goal"`
	Items []templateBody `json:"items"`
}

func (s *Server) handlePlanTemplates(w http.ResponseWriter, r *http.Request, user store.User) {
	offered, goal, err := s.plans.SuggestTemplates(r.Context(), user.ID)
	if err != nil {
		s.internal(w, r, "plan templates failed", err)
		return
	}
	body := templatesResponse{Goal: goal, Items: make([]templateBody, 0, len(offered))}
	for _, template := range offered {
		body.Items = append(body.Items, templateBody{
			Key: template.Key, Name: template.Name, Goal: template.Goal,
			Days: template.Days, Explanation: template.Explanation,
		})
	}
	writeJSON(w, s.log, http.StatusOK, body)
}
