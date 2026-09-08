// Package plans turns a person's answers into a first week of training, and
// reads a plan back together with what actually happened against it.
//
// The prototype's "Первый план" screen promised an AI that balanced the week
// and scored it 92%. There is no such model, and inventing the number would be
// the same lie as "готовность 78". What this package does instead is
// deterministic and explainable: a small set of templates chosen by the goal
// and the number of days a person is willing to train, and a screen that says
// exactly that.
package plans

import (
	"context"
	"errors"
	"fmt"
	"sort"
	"time"

	"athletica.ai/api/internal/store"
)

// Store is the slice of storage this service needs.
type Store interface {
	ActivePlan(ctx context.Context, userID string) (store.TrainingPlan, error)
	CreatePlan(ctx context.Context, userID, name, origin string, days []store.PlanDayInput, at time.Time) (store.TrainingPlan, error)
	ReplacePlanDay(ctx context.Context, userID, planID string, in store.PlanDayInput, at time.Time) (store.PlanDay, error)
	ArchivePlan(ctx context.Context, userID, planID string, at time.Time) error
	ListWorkouts(ctx context.Context, userID string, filter store.WorkoutFilter) ([]store.Workout, error)
	ExerciseByID(ctx context.Context, id string, includeUnpublished bool) (store.Exercise, error)
	CurrentUserGoal(ctx context.Context, userID string) (store.Goal, error)
}

// Service is the plan use cases.
type Service struct {
	store Store
	now   func() time.Time
}

// NewService wires the service.
func NewService(st Store, now func() time.Time) *Service {
	if now == nil {
		now = time.Now
	}
	return &Service{store: st, now: now}
}

// ErrNoPlan is returned when the athlete has no plan in force. It is a normal
// state — every account starts there — and never something the client shows as
// a failure.
var ErrNoPlan = errors.New("plans: no active plan")

// ErrUnknownTemplate is returned when a client asks for a template that does
// not exist.
var ErrUnknownTemplate = errors.New("plans: unknown template")

// Plan returns the plan in force.
func (s *Service) Plan(ctx context.Context, userID string) (store.TrainingPlan, error) {
	plan, err := s.store.ActivePlan(ctx, userID)
	if errors.Is(err, store.ErrNotFound) {
		return store.TrainingPlan{}, ErrNoPlan
	}
	return plan, err
}

// Create stores a plan the athlete built.
func (s *Service) Create(ctx context.Context, userID, name string, days []store.PlanDayInput) (store.TrainingPlan, error) {
	return s.store.CreatePlan(ctx, userID, name, store.PlanOriginCustom, days, s.now())
}

// ReplaceDay rewrites one day of the plan in force.
func (s *Service) ReplaceDay(ctx context.Context, userID string, in store.PlanDayInput) (store.PlanDay, error) {
	plan, err := s.Plan(ctx, userID)
	if err != nil {
		return store.PlanDay{}, err
	}
	return s.store.ReplacePlanDay(ctx, userID, plan.ID, in, s.now())
}

// Archive ends the plan in force.
func (s *Service) Archive(ctx context.Context, userID string) error {
	plan, err := s.Plan(ctx, userID)
	if err != nil {
		return err
	}
	return s.store.ArchivePlan(ctx, userID, plan.ID, s.now())
}

// WeekDay is one day of the week screen: what was planned and what happened.
//
// Planned and done are separate fields on purpose. A day with a plan and no
// session is a day that was skipped, and that has to stay visible — merging the
// two would make the week look like whatever actually occurred.
type WeekDay struct {
	Date     time.Time
	Weekday  int
	Planned  *store.PlanDay
	Workouts []store.Workout
}

// Week is one calendar week of the plan against the log.
type Week struct {
	// From is Monday, To Sunday. Both are local days.
	From time.Time
	To   time.Time
	Plan *store.TrainingPlan
	Days []WeekDay
}

// PlannedSessions counts the days the plan asks for training. It is a count of
// rows, not a load score: the number means exactly what it says.
func (w Week) PlannedSessions() int {
	total := 0
	for _, day := range w.Days {
		if day.Planned != nil && !day.Planned.Rest() {
			total++
		}
	}
	return total
}

// CompletedSessions counts the sessions actually finished that week.
func (w Week) CompletedSessions() int {
	total := 0
	for _, day := range w.Days {
		for _, workout := range day.Workouts {
			if workout.Status == store.StatusCompleted {
				total++
			}
		}
	}
	return total
}

// MondayOf returns the Monday of the week the date falls in.
func MondayOf(date time.Time) time.Time {
	day := time.Date(date.Year(), date.Month(), date.Day(), 0, 0, 0, 0, time.UTC)
	// Go counts Sunday as 0; ISO counts it as 7, and the plan is stored in ISO.
	offset := (int(day.Weekday()) + 6) % 7
	return day.AddDate(0, 0, -offset)
}

// ISOWeekday returns the ISO weekday of a date: Monday 1 … Sunday 7.
func ISOWeekday(date time.Time) int {
	weekday := int(date.Weekday())
	if weekday == 0 {
		return 7
	}
	return weekday
}

// Week assembles the plan and the log for the week containing date.
func (s *Service) Week(ctx context.Context, userID string, date time.Time) (Week, error) {
	from := MondayOf(date)
	to := from.AddDate(0, 0, 7)

	week := Week{From: from, To: to.AddDate(0, 0, -1), Days: make([]WeekDay, 0, 7)}
	plan, err := s.Plan(ctx, userID)
	switch {
	case err == nil:
		week.Plan = &plan
	case errors.Is(err, ErrNoPlan):
		// Программы нет — это состояние, а не ошибка: экран предложит собрать.
	default:
		return Week{}, err
	}

	// Лимит с запасом: в один день может быть несколько тренировок, и обрезать
	// их числом дней было бы неверно.
	workouts, err := s.store.ListWorkouts(ctx, userID, store.WorkoutFilter{
		From: &from, To: &to, Limit: 100,
	})
	if err != nil {
		return Week{}, err
	}
	byWeekday := map[int][]store.Workout{}
	for _, workout := range workouts {
		weekday := ISOWeekday(workout.CreatedAt.UTC())
		byWeekday[weekday] = append(byWeekday[weekday], workout)
	}

	plannedByWeekday := map[int]store.PlanDay{}
	if week.Plan != nil {
		for _, day := range week.Plan.Days {
			plannedByWeekday[day.Weekday] = day
		}
	}

	for offset := 0; offset < 7; offset++ {
		date := from.AddDate(0, 0, offset)
		weekday := ISOWeekday(date)
		entry := WeekDay{Date: date, Weekday: weekday, Workouts: byWeekday[weekday]}
		if planned, ok := plannedByWeekday[weekday]; ok {
			day := planned
			entry.Planned = &day
		}
		week.Days = append(week.Days, entry)
	}
	return week, nil
}

// Day returns the plan for one date, or nil when the plan says nothing about
// that weekday.
func (s *Service) Day(ctx context.Context, userID string, date time.Time) (*store.PlanDay, error) {
	plan, err := s.Plan(ctx, userID)
	if err != nil {
		return nil, err
	}
	weekday := ISOWeekday(date)
	for _, day := range plan.Days {
		if day.Weekday == weekday {
			found := day
			return &found, nil
		}
	}
	return nil, nil
}

// Template is one starter week the app can offer.
//
// Templates are data, not a model. Each one names the goal it suits and how
// many days it asks for, and the screen shows both — a person choosing a plan
// is entitled to know why this one was offered.
type Template struct {
	Key  string
	Name string
	// Goal is the training_goal code this template suits; empty means any goal.
	Goal string
	// Days is how many training days the week contains.
	Days        int
	Explanation string
	Build       func(catalogue []string) []store.PlanDayInput
}

func strengthDay(weekday int, title string, exercises []store.PlanExerciseInput) store.PlanDayInput {
	return store.PlanDayInput{Weekday: weekday, Kind: "strength", Title: title, Exercises: exercises}
}

func restDay(weekday int) store.PlanDayInput {
	return store.PlanDayInput{Weekday: weekday, Kind: store.PlanKindRest, Title: "Отдых"}
}

func pick(catalogue []string, count, sets, repMin, repMax int) []store.PlanExerciseInput {
	out := make([]store.PlanExerciseInput, 0, count)
	for i := 0; i < count && i < len(catalogue); i++ {
		out = append(out, store.PlanExerciseInput{
			ExerciseID: catalogue[i], TargetSets: sets, RepMin: repMin, RepMax: repMax,
		})
	}
	return out
}

// Templates is the whole offer. Three weeks, differing in how often a person
// trains and how heavy the sets are — nothing here pretends to be personalised
// beyond the two answers it reads.
var Templates = []Template{
	{
		Key: "strength-3", Name: "Сила, три дня", Goal: "get-stronger", Days: 3,
		Explanation: "Три дня с тяжёлыми подходами по 3–5 повторений и днями отдыха между ними.",
		Build: func(catalogue []string) []store.PlanDayInput {
			return []store.PlanDayInput{
				strengthDay(1, "Силовая А", pick(catalogue, 4, 4, 3, 5)),
				restDay(2),
				strengthDay(3, "Силовая Б", pick(catalogue, 4, 4, 3, 5)),
				restDay(4),
				strengthDay(5, "Силовая В", pick(catalogue, 4, 4, 3, 5)),
			}
		},
	},
	{
		Key: "muscle-4", Name: "Масса, четыре дня", Goal: "build-muscle", Days: 4,
		Explanation: "Четыре дня со средними весами и диапазоном 8–12 повторений.",
		Build: func(catalogue []string) []store.PlanDayInput {
			return []store.PlanDayInput{
				strengthDay(1, "Верх тела", pick(catalogue, 5, 3, 8, 12)),
				strengthDay(2, "Низ тела", pick(catalogue, 5, 3, 8, 12)),
				restDay(3),
				strengthDay(4, "Верх тела", pick(catalogue, 5, 3, 8, 12)),
				strengthDay(5, "Низ тела", pick(catalogue, 5, 3, 8, 12)),
			}
		},
	},
	{
		Key: "general-2", Name: "Два дня в неделю", Days: 2,
		Explanation: "Две тренировки на всё тело — столько, сколько реально помещается в неделю.",
		Build: func(catalogue []string) []store.PlanDayInput {
			return []store.PlanDayInput{
				strengthDay(2, "Всё тело", pick(catalogue, 5, 3, 6, 10)),
				strengthDay(5, "Всё тело", pick(catalogue, 5, 3, 6, 10)),
			}
		},
	},
}

// SuggestTemplates orders the offer for one person: templates matching their
// stated goal first, the rest after. Nothing is hidden — someone whose goal is
// strength may still want two days a week, and the app has no business deciding
// that for them.
func (s *Service) SuggestTemplates(ctx context.Context, userID string) ([]Template, string, error) {
	goalCode := ""
	goal, err := s.store.CurrentUserGoal(ctx, userID)
	switch {
	case err == nil:
		goalCode = goal.Code
	case errors.Is(err, store.ErrNotFound):
		// Цель не выбрана — предложим всё в обычном порядке.
	default:
		return nil, "", err
	}

	ordered := append([]Template(nil), Templates...)
	sort.SliceStable(ordered, func(i, j int) bool {
		return ordered[i].Goal == goalCode && ordered[j].Goal != goalCode
	})
	return ordered, goalCode, nil
}

// CreateFromTemplate builds a starter week out of the exercises given.
//
// The caller supplies the exercise identifiers rather than the service picking
// them: which exercises a person can do depends on their equipment and their
// injuries, and neither is something this package should guess. What it
// guarantees is that every identifier it writes exists.
func (s *Service) CreateFromTemplate(ctx context.Context, userID, key string, catalogue []string) (store.TrainingPlan, error) {
	var chosen *Template
	for i := range Templates {
		if Templates[i].Key == key {
			chosen = &Templates[i]
			break
		}
	}
	if chosen == nil {
		return store.TrainingPlan{}, ErrUnknownTemplate
	}
	if len(catalogue) == 0 {
		return store.TrainingPlan{}, fmt.Errorf("%w: no exercises to build from", store.ErrInvalidValue)
	}
	for _, id := range catalogue {
		if _, err := s.store.ExerciseByID(ctx, id, false); err != nil {
			return store.TrainingPlan{}, store.ErrUnknownCode
		}
	}
	return s.store.CreatePlan(ctx, userID, chosen.Name, store.PlanOriginTemplate, chosen.Build(catalogue), s.now())
}
