package memory

import (
	"context"
	"time"

	"athletica.ai/api/internal/ids"
	"athletica.ai/api/internal/store"
)

// The profile domain, in process.
//
// Every guarantee the SQL schema makes is reproduced here inside the same
// critical section the writes happen in, so the two implementations cannot
// drift: the foreign keys into exercise_code become lookups in s.exerciseCodes,
// the CHECK constraints become store.ProfileValuesOK and
// store.RestrictionValuesOK, and the partial unique index that allows one goal
// in force per person becomes a scan under the write lock.

// Profile returns the caller's card, or ErrNotFound when nothing was written.
func (s *Store) Profile(_ context.Context, userID string) (store.Profile, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()

	profile, ok := s.profiles[userID]
	if !ok {
		return store.Profile{}, store.ErrNotFound
	}
	return profile, nil
}

// UpdateProfile folds a partial update into the stored row, creating it on
// first use. The fold itself is store.ProfilePatch.Apply — shared with the SQL
// adapter, so "a patch does not erase what it does not mention" has one
// definition and not two.
func (s *Store) UpdateProfile(_ context.Context, userID string, patch store.ProfilePatch) (store.Profile, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	if _, ok := s.users[userID]; !ok {
		return store.Profile{}, store.ErrNotFound
	}

	now := patch.At
	if now.IsZero() {
		now = s.now()
	}
	now = now.UTC()

	current, ok := s.profiles[userID]
	if !ok {
		current = store.Profile{UserID: userID, Units: store.UnitsMetric, CreatedAt: now, UpdatedAt: now}
	}
	patch.At = now
	next := patch.Apply(current)
	next.UserID = userID
	if next.CreatedAt.IsZero() {
		next.CreatedAt = now
	}
	// The in-memory mirror of the CHECK constraints. Nothing is written when it
	// fires, exactly as a refused statement writes nothing.
	if !store.ProfileValuesOK(next) {
		return store.Profile{}, store.ErrInvalidValue
	}
	s.profiles[userID] = next
	return next, nil
}

// codeExistsLocked is the in-process foreign key into exercise_code. The caller
// must already hold the lock.
func (s *Store) codeExistsLocked(kind, code string) bool {
	_, ok := s.exerciseCodes[store.CodeKey{Kind: kind, Code: code}]
	return ok
}

// SetUserGoal closes the goal in force and opens a new period. Asking for the
// goal that already holds writes nothing and reports changed=false.
func (s *Store) SetUserGoal(_ context.Context, userID, code string, at time.Time) (store.Goal, bool, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	if _, ok := s.users[userID]; !ok {
		return store.Goal{}, false, store.ErrNotFound
	}
	if !s.codeExistsLocked(store.CodeTrainingGoal, code) {
		return store.Goal{}, false, store.ErrUnknownCode
	}
	if at.IsZero() {
		at = s.now()
	}
	at = at.UTC()

	for i, goal := range s.goals {
		if goal.UserID != userID || !goal.InForce() {
			continue
		}
		if goal.Code == code {
			return goal, false, nil
		}
		ended := at
		s.goals[i].EndedAt = &ended
	}

	goal := store.Goal{ID: ids.NewUUID(), UserID: userID, Code: code, StartedAt: at}
	s.goals = append(s.goals, goal)
	return goal, true, nil
}

// CurrentUserGoal returns the one period with no end.
func (s *Store) CurrentUserGoal(_ context.Context, userID string) (store.Goal, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()

	for _, goal := range s.goals {
		if goal.UserID == userID && goal.InForce() {
			return goal, nil
		}
	}
	return store.Goal{}, store.ErrNotFound
}

// UserGoalHistory returns every period of one person, newest first.
func (s *Store) UserGoalHistory(_ context.Context, userID string, limit int) ([]store.Goal, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()

	out := []store.Goal{}
	for _, goal := range s.goals {
		if goal.UserID == userID {
			out = append(out, goal)
		}
	}
	store.SortGoals(out)
	if limit > 0 && len(out) > limit {
		out = out[:limit]
	}
	return out, nil
}

// UserSports returns the caller's sports in priority order.
func (s *Store) UserSports(_ context.Context, userID string) ([]store.UserSport, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()

	out := []store.UserSport{}
	for _, sport := range s.sports {
		if sport.UserID == userID {
			out = append(out, sport)
		}
	}
	store.SortUserSports(out)
	return out, nil
}

// ReplaceUserSports writes the whole list, or none of it. Every code is checked
// against the `sport` dictionary before anything is touched, so a list with one
// bad entry leaves the stored list exactly as it was.
func (s *Store) ReplaceUserSports(_ context.Context, userID string, sports []store.UserSport, at time.Time) ([]store.UserSport, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	if _, ok := s.users[userID]; !ok {
		return nil, store.ErrNotFound
	}
	if len(sports) > store.MaxUserSports {
		return nil, store.ErrInvalidValue
	}
	if at.IsZero() {
		at = s.now()
	}
	at = at.UTC()

	seenCode := map[string]bool{}
	seenPriority := map[int]bool{}
	next := make([]store.UserSport, 0, len(sports))
	for _, sport := range sports {
		if !s.codeExistsLocked(store.CodeSport, sport.Code) {
			return nil, store.ErrUnknownCode
		}
		if sport.Priority < 1 || sport.Priority > store.MaxUserSports {
			return nil, store.ErrInvalidValue
		}
		// The primary key and the unique index on (user_id, priority).
		if seenCode[sport.Code] || seenPriority[sport.Priority] {
			return nil, store.ErrInvalidValue
		}
		seenCode[sport.Code] = true
		seenPriority[sport.Priority] = true

		created := at
		// A sport that was already on the list keeps the day it was added.
		for _, stored := range s.sports {
			if stored.UserID == userID && stored.Code == sport.Code {
				created = stored.CreatedAt
				break
			}
		}
		next = append(next, store.UserSport{UserID: userID, Code: sport.Code, Priority: sport.Priority, CreatedAt: created})
	}

	kept := make([]store.UserSport, 0, len(s.sports))
	for _, sport := range s.sports {
		if sport.UserID != userID {
			kept = append(kept, sport)
		}
	}
	s.sports = append(kept, next...)

	store.SortUserSports(next)
	return next, nil
}

// UserRestrictions returns everything the caller recorded, closed ones
// included: a healed shoulder is part of the history, not an absence.
func (s *Store) UserRestrictions(_ context.Context, userID string) ([]store.UserRestriction, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()

	out := []store.UserRestriction{}
	for _, restriction := range s.restrictions {
		if restriction.UserID == userID {
			out = append(out, restriction)
		}
	}
	store.SortRestrictions(out)
	return out, nil
}

// AddUserRestriction records one injury or problem area.
func (s *Store) AddUserRestriction(_ context.Context, in store.UserRestriction) (store.UserRestriction, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	if _, ok := s.users[in.UserID]; !ok {
		return store.UserRestriction{}, store.ErrNotFound
	}
	if in.Side == "" {
		in.Side = store.SideUnspecified
	}
	if !store.RestrictionValuesOK(in) {
		return store.UserRestriction{}, store.ErrInvalidValue
	}
	if !s.codeExistsLocked(in.BodyKind, in.BodyCode) {
		return store.UserRestriction{}, store.ErrUnknownCode
	}
	if in.ID == "" {
		in.ID = ids.NewUUID()
	}
	if in.CreatedAt.IsZero() {
		in.CreatedAt = s.now().UTC()
	}
	if in.UpdatedAt.IsZero() {
		in.UpdatedAt = in.CreatedAt
	}
	s.restrictions[in.ID] = in
	return in, nil
}

// UpdateUserRestriction changes or closes one of the caller's own. A row that
// belongs to somebody else answers ErrNotFound, byte-identical to one that
// never existed.
func (s *Store) UpdateUserRestriction(_ context.Context, in store.RestrictionPatch) (store.UserRestriction, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	stored, ok := s.restrictions[in.ID]
	if !ok || stored.UserID != in.UserID {
		return store.UserRestriction{}, store.ErrNotFound
	}
	if in.At.IsZero() {
		in.At = s.now()
	}
	next := in.Apply(stored)
	if !store.RestrictionValuesOK(next) {
		return store.UserRestriction{}, store.ErrInvalidValue
	}
	s.restrictions[in.ID] = next
	return next, nil
}
