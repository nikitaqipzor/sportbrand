package store

import "time"

// The recovery check-in: the "Восстановление" screen of the prototype and the
// input half of the readiness domain.
//
// Only the answers are stored. The score and the training decision are
// computed from them on every read and never written down, because a stored
// score is a second source of truth: the day the formula is corrected, the
// history would keep showing numbers the app can no longer explain. What a
// person answered is a fact; what it means is a calculation, and calculations
// belong to internal/readiness.

// Bounds of the check-in, mirroring the CHECK constraints of migration 0008.
const (
	MinCheckInAnswer  = 1
	MaxCheckInAnswer  = 5
	MinCheckInSleep   = 0.0
	MaxCheckInSleep   = 24.0
	MaxCheckInNoteLen = 500
)

// RecoveryCheckIn is one morning, in the athlete's own words and numbers.
type RecoveryCheckIn struct {
	ID     string
	UserID string
	// Date is the athlete's local day, sent by the client. The server does not
	// derive it: a check-in filled at 00:30 belongs to the day the person says
	// it does, and only their device knows their clock.
	Date         time.Time
	SleepHours   float64
	SleepQuality int
	Energy       int
	Stress       int
	Soreness     int
	// Note is free text. Nothing parses it and nothing logs it.
	Note      string
	CreatedAt time.Time
	UpdatedAt time.Time
}

// DateKey renders the check-in day the way the storage layer keys it.
func (c RecoveryCheckIn) DateKey() string { return c.Date.UTC().Format("2006-01-02") }

// ValidCheckIn reports whether every answer is inside the domain bounds. It is
// what makes an impossible value a refusal rather than a stored row.
func ValidCheckIn(c RecoveryCheckIn) bool {
	if c.SleepHours < MinCheckInSleep || c.SleepHours > MaxCheckInSleep {
		return false
	}
	for _, answer := range []int{c.SleepQuality, c.Energy, c.Stress, c.Soreness} {
		if answer < MinCheckInAnswer || answer > MaxCheckInAnswer {
			return false
		}
	}
	return len([]rune(c.Note)) <= MaxCheckInNoteLen
}
