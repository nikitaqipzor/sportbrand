package store

import "time"

// The training plan: what the athlete intends to do in a week.
//
// A plan is a template, never a record. Nothing here says what happened —
// that is what Workout and WorkoutSet are for. Keeping them apart is what makes
// "I skipped Thursday" representable at all: the plan still says Thursday, the
// log says nothing, and the difference is the answer.

// Plan bounds, mirroring the CHECK constraints of migration 0009.
const (
	MaxPlanNameLen     = 120
	MaxPlanDayTitleLen = 120
	MaxPlanNoteLen     = 200
	MinTargetSets      = 1
	MaxTargetSets      = 20
	MinPlanReps        = 1
	MaxPlanReps        = 100
	// MaxPlanExercises caps one day. It is a product limit, not a schema one:
	// a day with forty exercises is not a plan anybody follows.
	MaxPlanExercises = 20
)

// How a plan came to be. Descriptive only — the app never treats a generated
// plan as more authoritative than a hand-made one.
const (
	PlanOriginTemplate = "template"
	PlanOriginCustom   = "custom"
)

// PlanKindRest marks a day the plan deliberately leaves free. A rest day is a
// row, not a missing one: "we rest on Wednesday" is a decision and has to be
// visible on the week screen rather than inferred from emptiness.
const PlanKindRest = "rest"

// TrainingPlan is one weekly programme.
type TrainingPlan struct {
	ID         string
	UserID     string
	Name       string
	Origin     string
	CreatedAt  time.Time
	UpdatedAt  time.Time
	ArchivedAt *time.Time
	Days       []PlanDay
}

// Active reports whether this is the plan in force.
func (p TrainingPlan) Active() bool { return p.ArchivedAt == nil }

// PlanDay is one weekday of the plan. Weekday is ISO: Monday 1, Sunday 7.
type PlanDay struct {
	ID        string
	PlanID    string
	Weekday   int
	Kind      string
	Title     string
	Exercises []PlanExercise
}

// Rest reports whether the day is a deliberate rest day.
func (d PlanDay) Rest() bool { return d.Kind == PlanKindRest }

// PlanExercise is one exercise inside a day.
//
// The rep range is two numbers rather than the string "8–10" because the screen
// compares it with what was actually logged, and a string cannot be compared.
type PlanExercise struct {
	ID         string
	PlanDayID  string
	ExerciseID string
	Position   int
	TargetSets int
	RepMin     int
	RepMax     int
	Note       string
}

// PlanDayInput is one day as the builder screen edits it: the whole day at
// once. A list with an order is not a set of independent rows, and editing it
// piecewise would let the list pass through states that are not valid plans.
type PlanDayInput struct {
	Weekday   int
	Kind      string
	Title     string
	Exercises []PlanExerciseInput
}

// PlanExerciseInput is one row of the builder.
type PlanExerciseInput struct {
	ExerciseID string
	TargetSets int
	RepMin     int
	RepMax     int
	Note       string
}

// ValidPlanDay reports whether a day is inside the domain bounds. Position is
// not checked here: it is the index in the list, assigned by the store.
func ValidPlanDay(in PlanDayInput) bool {
	if in.Weekday < 1 || in.Weekday > 7 {
		return false
	}
	if in.Kind == "" || len([]rune(in.Title)) > MaxPlanDayTitleLen {
		return false
	}
	if in.Kind == PlanKindRest && len(in.Exercises) > 0 {
		// День отдыха с упражнениями — не день отдыха.
		return false
	}
	if len(in.Exercises) > MaxPlanExercises {
		return false
	}
	seen := make(map[string]bool, len(in.Exercises))
	for _, exercise := range in.Exercises {
		if exercise.ExerciseID == "" || seen[exercise.ExerciseID] {
			// Одно упражнение дважды за день — это ошибка ввода, а не план:
			// подходы к нему всё равно считались бы вместе.
			return false
		}
		seen[exercise.ExerciseID] = true
		if exercise.TargetSets < MinTargetSets || exercise.TargetSets > MaxTargetSets {
			return false
		}
		if exercise.RepMin < MinPlanReps || exercise.RepMax > MaxPlanReps || exercise.RepMin > exercise.RepMax {
			return false
		}
		if len([]rune(exercise.Note)) > MaxPlanNoteLen {
			return false
		}
	}
	return true
}
