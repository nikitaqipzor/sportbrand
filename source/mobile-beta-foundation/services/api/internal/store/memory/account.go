package memory

import (
	"context"

	"athletica.ai/api/internal/store"
)

// DeleteAccount removes the person and every row that belongs to them.
//
// In PostgreSQL one DELETE does this through ON DELETE CASCADE. Here the same
// erasure has to be written out by hand, and that is exactly why the
// conformance suite reads every domain afterwards: the day a new table is
// added, this function is where the two stores can silently diverge — and the
// difference would be data that survived a person asking to be forgotten.
func (s *Store) DeleteAccount(_ context.Context, userID string) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	user, ok := s.users[userID]
	if !ok {
		return store.ErrNotFound
	}

	delete(s.users, userID)
	delete(s.usersByEmail, store.NormalizeEmail(user.Email))
	delete(s.profiles, userID)

	for hash, id := range s.refreshByHash {
		if token, ok := s.refresh[id]; ok && token.UserID == userID {
			delete(s.refreshByHash, hash)
			delete(s.refresh, id)
		}
	}
	for id, token := range s.refresh {
		if token.UserID == userID {
			delete(s.refresh, id)
		}
	}

	for id, set := range s.sets {
		if set.UserID == userID {
			delete(s.sets, id)
		}
	}
	s.setOrder = keepIDs(s.setOrder, func(id string) bool { _, ok := s.sets[id]; return ok })

	for id, workout := range s.workouts {
		if workout.UserID == userID {
			delete(s.workouts, id)
		}
	}
	s.workoutOrder = keepIDs(s.workoutOrder, func(id string) bool { _, ok := s.workouts[id]; return ok })

	for key := range s.setsByMutKey {
		if key.userID == userID {
			delete(s.setsByMutKey, key)
		}
	}
	for key := range s.mutations {
		if key.userID == userID {
			delete(s.mutations, key)
		}
	}

	for id, restriction := range s.restrictions {
		if restriction.UserID == userID {
			delete(s.restrictions, id)
		}
	}
	for key := range s.checkIns {
		if key.userID == userID {
			delete(s.checkIns, key)
		}
	}
	for id, session := range s.sportSessions {
		if session.UserID == userID {
			delete(s.sportSessions, id)
		}
	}
	for id, meal := range s.meals {
		if meal.UserID == userID {
			delete(s.meals, id)
		}
	}
	for key := range s.water {
		if key.userID == userID {
			delete(s.water, key)
		}
	}

	s.goals = keepRows(s.goals, func(goal store.Goal) bool { return goal.UserID != userID })
	s.sports = keepRows(s.sports, func(sport store.UserSport) bool { return sport.UserID != userID })
	s.plans = keepRows(s.plans, func(plan store.TrainingPlan) bool { return plan.UserID != userID })
	return nil
}

// keepIDs filters an order slice, preserving order.
func keepIDs(ids []string, keep func(string) bool) []string {
	out := make([]string, 0, len(ids))
	for _, id := range ids {
		if keep(id) {
			out = append(out, id)
		}
	}
	return out
}

// keepRows is the same for a slice of rows.
func keepRows[T any](rows []T, keep func(T) bool) []T {
	out := make([]T, 0, len(rows))
	for _, row := range rows {
		if keep(row) {
			out = append(out, row)
		}
	}
	return out
}
