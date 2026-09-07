package memory

import (
	"context"
	"sort"
	"time"

	"athletica.ai/api/internal/ids"
	"athletica.ai/api/internal/store"
)

// checkInKey is the unique index of the table: one check-in per person per
// local day.
type checkInKey struct {
	userID string
	date   string
}

// SaveRecoveryCheckIn records or replaces one morning.
func (s *Store) SaveRecoveryCheckIn(_ context.Context, in store.RecoveryCheckIn) (store.RecoveryCheckIn, bool, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	if _, ok := s.users[in.UserID]; !ok {
		return store.RecoveryCheckIn{}, false, store.ErrNotFound
	}
	if !store.ValidCheckIn(in) {
		return store.RecoveryCheckIn{}, false, store.ErrInvalidValue
	}

	// Время суток в дате ничего не значит: ключ — календарный день.
	in.Date = time.Date(in.Date.Year(), in.Date.Month(), in.Date.Day(), 0, 0, 0, 0, time.UTC)
	now := s.now().UTC()
	key := checkInKey{userID: in.UserID, date: in.DateKey()}

	if existing, ok := s.checkIns[key]; ok {
		// Ответы заменяются целиком, а идентификатор и время создания
		// остаются: это то же утро, а не второе.
		in.ID = existing.ID
		in.CreatedAt = existing.CreatedAt
		in.UpdatedAt = now
		s.checkIns[key] = in
		return in, false, nil
	}

	if in.ID == "" {
		in.ID = ids.NewUUID()
	}
	if in.CreatedAt.IsZero() {
		in.CreatedAt = now
	}
	in.UpdatedAt = in.CreatedAt
	s.checkIns[key] = in
	return in, true, nil
}

// RecoveryCheckInOn returns one day, or ErrNotFound when it was never filled in.
func (s *Store) RecoveryCheckInOn(_ context.Context, userID string, date time.Time) (store.RecoveryCheckIn, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()

	key := checkInKey{userID: userID, date: date.UTC().Format("2006-01-02")}
	found, ok := s.checkIns[key]
	if !ok {
		return store.RecoveryCheckIn{}, store.ErrNotFound
	}
	return found, nil
}

// RecentRecoveryCheckIns returns the caller's mornings, newest first.
func (s *Store) RecentRecoveryCheckIns(_ context.Context, userID string, limit int) ([]store.RecoveryCheckIn, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()

	out := make([]store.RecoveryCheckIn, 0, len(s.checkIns))
	for key, checkIn := range s.checkIns {
		if key.userID == userID {
			out = append(out, checkIn)
		}
	}
	sort.Slice(out, func(i, j int) bool { return out[i].Date.After(out[j].Date) })
	if limit > 0 && len(out) > limit {
		out = out[:limit]
	}
	return out, nil
}
