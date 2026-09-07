package readiness

import (
	"context"
	"errors"
	"sort"
	"time"

	"athletica.ai/api/internal/store"
)

// The "Сегодня" answer: what the app proposes to do today, and why.
//
// This is the half of Э4 that makes readiness more than decoration. A score is
// a number; a Plan is the session that number changed. The two are computed in
// one place so they cannot disagree, and every suggestion carries the previous
// figure next to the new one — "было → станет" is the only honest way to show
// an adjustment the athlete did not ask for.

// Store is the slice of storage this service needs.
type Store interface {
	RecoveryCheckInOn(ctx context.Context, userID string, date time.Time) (store.RecoveryCheckIn, error)
	ListWorkouts(ctx context.Context, userID string, filter store.WorkoutFilter) ([]store.Workout, error)
	ListWorkoutSets(ctx context.Context, userID, workoutID string) ([]store.WorkoutSet, error)
}

// Service answers "what should I do today".
type Service struct {
	store Store
	now   func() time.Time
}

// NewService wires the service. now is injectable so tests do not depend on
// the wall clock.
func NewService(st Store, now func() time.Time) *Service {
	if now == nil {
		now = time.Now
	}
	return &Service{store: st, now: now}
}

// Suggestion is one exercise carried over from the last session, with the
// adjustment applied.
type Suggestion struct {
	ExerciseID string
	// PreviousWeightKg and PreviousSets are what actually happened last time.
	// They are facts from the log, never estimates.
	PreviousWeightKg float64
	PreviousSets     int
	// SuggestedWeightKg and SuggestedSets are those facts put through the
	// decision. When readiness is unknown they equal the previous figures: no
	// check-in means no adjustment, not a guessed one.
	SuggestedWeightKg float64
	SuggestedSets     int
}

// Changed reports whether this suggestion differs from what was done last time.
func (s Suggestion) Changed() bool {
	return s.SuggestedWeightKg != s.PreviousWeightKg || s.SuggestedSets != s.PreviousSets
}

// Plan is the whole answer for one day.
type Plan struct {
	// Date is the local day the plan is for.
	Date time.Time
	// CheckIn and Assessment are present only when the day was filled in.
	// Absence is a first-class state: the app shows "не заполнено" rather than
	// a made-up score, and the suggestions fall back to last session's figures.
	CheckIn    *store.RecoveryCheckIn
	Assessment *Assessment
	// LastWorkoutID is where the suggestions came from; empty when the athlete
	// has no completed session yet.
	LastWorkoutID string
	LastWorkoutAt *time.Time
	Suggestions   []Suggestion
}

// Adjusted reports whether readiness actually changed anything today. It is
// what lets the screen say "тренировка изменена" instead of showing a number
// that led to nothing.
func (p Plan) Adjusted() bool {
	for _, suggestion := range p.Suggestions {
		if suggestion.Changed() {
			return true
		}
	}
	return false
}

// Today builds the plan for one local day.
func (s *Service) Today(ctx context.Context, userID string, date time.Time) (Plan, error) {
	day := time.Date(date.Year(), date.Month(), date.Day(), 0, 0, 0, 0, time.UTC)
	plan := Plan{Date: day, Suggestions: []Suggestion{}}

	checkIn, err := s.store.RecoveryCheckInOn(ctx, userID, day)
	switch {
	case err == nil:
		assessment := Assess(CheckIn{
			SleepHours:   checkIn.SleepHours,
			SleepQuality: checkIn.SleepQuality,
			Energy:       checkIn.Energy,
			Stress:       checkIn.Stress,
			Soreness:     checkIn.Soreness,
		})
		plan.CheckIn = &checkIn
		plan.Assessment = &assessment
	case errors.Is(err, store.ErrNotFound):
		// Утро не заполнено — это состояние, а не ошибка.
	default:
		return Plan{}, err
	}

	last, sets, err := s.lastSession(ctx, userID)
	if err != nil {
		return Plan{}, err
	}
	if last == nil {
		return plan, nil
	}
	plan.LastWorkoutID = last.ID
	completed := last.EndedAt
	if completed == nil {
		completed = &last.CreatedAt
	}
	at := completed.UTC()
	plan.LastWorkoutAt = &at
	plan.Suggestions = suggest(sets, plan.Assessment)
	return plan, nil
}

// lastSession returns the most recent completed workout and its sets.
//
// Only a completed session is used: an abandoned one says nothing about what
// the athlete can lift, and a session still in progress is today's own.
func (s *Service) lastSession(ctx context.Context, userID string) (*store.Workout, []store.WorkoutSet, error) {
	workouts, err := s.store.ListWorkouts(ctx, userID, store.WorkoutFilter{
		Statuses: []string{store.StatusCompleted},
		Limit:    1,
	})
	if err != nil {
		return nil, nil, err
	}
	if len(workouts) == 0 {
		return nil, nil, nil
	}
	last := workouts[0]
	sets, err := s.store.ListWorkoutSets(ctx, userID, last.ID)
	if err != nil {
		return nil, nil, err
	}
	return &last, sets, nil
}

// suggest turns last session's sets into today's proposal.
func suggest(sets []store.WorkoutSet, assessment *Assessment) []Suggestion {
	type tally struct {
		heaviest float64
		sets     int
	}
	byExercise := map[string]*tally{}
	order := make([]string, 0, 4)

	for _, set := range sets {
		if set.DeletedAt != nil {
			// Удалённый подход — не факт: человек сказал, что его не было.
			continue
		}
		entry, seen := byExercise[set.ExerciseID]
		if !seen {
			entry = &tally{}
			byExercise[set.ExerciseID] = entry
			order = append(order, set.ExerciseID)
		}
		entry.sets++
		if set.WeightKg > entry.heaviest {
			entry.heaviest = set.WeightKg
		}
	}

	sort.Strings(order)
	out := make([]Suggestion, 0, len(order))
	for _, exerciseID := range order {
		entry := byExercise[exerciseID]
		suggestion := Suggestion{
			ExerciseID:        exerciseID,
			PreviousWeightKg:  entry.heaviest,
			PreviousSets:      entry.sets,
			SuggestedWeightKg: entry.heaviest,
			SuggestedSets:     entry.sets,
		}
		if assessment != nil {
			suggestion.SuggestedWeightKg = Adjust(entry.heaviest, assessment.Decision)
			suggestion.SuggestedSets = AdjustSets(entry.sets, assessment.Decision)
		}
		out = append(out, suggestion)
	}
	return out
}
