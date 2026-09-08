package memory

import (
	"context"
	"sort"
	"time"

	"athletica.ai/api/internal/store"
)

// Тренировки вне зала в памяти.

func dayOf(date time.Time) time.Time {
	return time.Date(date.Year(), date.Month(), date.Day(), 0, 0, 0, 0, time.UTC)
}

// CreateSportSession records one session, idempotently by client-generated id.
func (s *Store) CreateSportSession(_ context.Context, in store.SportSession) (store.SportSession, bool, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	if _, ok := s.users[in.UserID]; !ok {
		return store.SportSession{}, false, store.ErrNotFound
	}
	if in.ID == "" || !store.ValidSportSession(in) {
		return store.SportSession{}, false, store.ErrInvalidValue
	}
	if !s.codeExistsLocked(store.CodeSport, in.SportCode) {
		return store.SportSession{}, false, store.ErrUnknownCode
	}

	if existing, ok := s.sportSessions[in.ID]; ok {
		// Чужой идентификатор отвечает так же, как несуществующий: узнать о
		// существовании чужой записи нельзя даже угадав UUID.
		if existing.UserID != in.UserID {
			return store.SportSession{}, false, store.ErrNotFound
		}
		return existing, false, nil
	}

	in.Date = dayOf(in.Date)
	now := s.now().UTC()
	if in.CreatedAt.IsZero() {
		in.CreatedAt = now
	}
	in.UpdatedAt = in.CreatedAt
	s.sportSessions[in.ID] = in
	return in, true, nil
}

// ListSportSessions returns the caller's sessions, newest first.
func (s *Store) ListSportSessions(_ context.Context, userID string, filter store.SportSessionFilter) ([]store.SportSession, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()

	out := make([]store.SportSession, 0, len(s.sportSessions))
	for _, session := range s.sportSessions {
		if session.UserID != userID {
			continue
		}
		if filter.SportCode != "" && session.SportCode != filter.SportCode {
			continue
		}
		if filter.From != nil && session.Date.Before(dayOf(*filter.From)) {
			continue
		}
		if filter.To != nil && !session.Date.Before(dayOf(*filter.To)) {
			continue
		}
		out = append(out, session)
	}
	sort.Slice(out, func(i, j int) bool {
		if !out[i].Date.Equal(out[j].Date) {
			return out[i].Date.After(out[j].Date)
		}
		return out[i].CreatedAt.After(out[j].CreatedAt)
	})
	if filter.Limit > 0 && len(out) > filter.Limit {
		out = out[:filter.Limit]
	}
	return out, nil
}

// SportTotals sums the caller's sessions per sport.
func (s *Store) SportTotals(ctx context.Context, userID string, from, to time.Time) ([]store.SportTotal, error) {
	sessions, err := s.ListSportSessions(ctx, userID, store.SportSessionFilter{From: &from, To: &to})
	if err != nil {
		return nil, err
	}

	byCode := map[string]*store.SportTotal{}
	order := make([]string, 0, 4)
	for _, session := range sessions {
		total, seen := byCode[session.SportCode]
		if !seen {
			total = &store.SportTotal{SportCode: session.SportCode}
			byCode[session.SportCode] = total
			order = append(order, session.SportCode)
		}
		total.Sessions++
		total.Minutes += session.DurationMin
		if session.DistanceM != nil {
			total.DistanceM += *session.DistanceM
			total.WithDistance++
		}
		if session.ShotsMade != nil && session.ShotsAttempted != nil {
			total.ShotsMade += *session.ShotsMade
			total.ShotsAttempted += *session.ShotsAttempted
		}
	}

	sort.Strings(order)
	out := make([]store.SportTotal, 0, len(order))
	for _, code := range order {
		out = append(out, *byCode[code])
	}
	return out, nil
}
