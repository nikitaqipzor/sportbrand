package store

import "time"

// Тренировки вне зала: плавание, велосипед, игровые виды.
//
// Здесь хранится только то, что человек знает сам. Ни пульса, ни мощности, ни
// каденса, ни «зоны 2» — датчиков у продукта нет, и любое такое число было бы
// выдумано. Прототип показывал их все.

// Bounds of a sport session, mirroring the CHECK constraints of migration 0010.
const (
	MinSessionMinutes = 1
	MaxSessionMinutes = 1440
	MinEffort         = 1
	MaxEffort         = 10
	MinDistanceM      = 1
	MaxDistanceM      = 1_000_000
	MinPoolLengthM    = 5
	MaxPoolLengthM    = 100
	MaxSessionNoteLen = 500
)

// SportSession is one training session outside the gym.
//
// Every measurement except duration is optional, and nil means exactly "not
// stated or not applicable": distance says nothing about basketball, and shots
// say nothing about swimming. One table rather than three because the sports
// differ in which fields make sense, not in the shape of the record.
type SportSession struct {
	ID     string
	UserID string
	// SportCode is a code from the same `sport` dictionary the profile uses.
	SportCode string
	// Date is the athlete's local day, sent by the client.
	Date time.Time
	// DurationMin is the one required measurement: a session nobody can say
	// the length of reports nothing at all.
	DurationMin int
	// Effort is the athlete's own 1–10. Not a physiological measure.
	Effort *int
	// DistanceM is in metres, so a 650 m swim does not become 0.65 km.
	DistanceM      *int
	PoolLengthM    *int
	ShotsMade      *int
	ShotsAttempted *int
	Note           string
	CreatedAt      time.Time
	UpdatedAt      time.Time
}

// Accuracy returns the share of shots made, and false when the session did not
// count shots. It is computed, never stored: a stored percentage would be a
// second source of truth that could disagree with the two numbers beside it.
func (s SportSession) Accuracy() (float64, bool) {
	if s.ShotsMade == nil || s.ShotsAttempted == nil || *s.ShotsAttempted == 0 {
		return 0, false
	}
	return float64(*s.ShotsMade) / float64(*s.ShotsAttempted), true
}

// SportSessionFilter narrows a listing. From is inclusive, To exclusive.
type SportSessionFilter struct {
	SportCode string
	From      *time.Time
	To        *time.Time
	Limit     int
}

// SportTotal is one sport's summary over a window. Every field is a sum of
// stored rows — nothing here is estimated, and nothing is a score.
type SportTotal struct {
	SportCode string
	Sessions  int
	Minutes   int
	// DistanceM is the sum over the sessions that stated a distance; sessions
	// that did not are simply not counted, which is why WithDistance says how
	// many did.
	DistanceM      int
	WithDistance   int
	ShotsMade      int
	ShotsAttempted int
}

// ValidSportSession reports whether every stated value is inside the domain
// bounds.
func ValidSportSession(s SportSession) bool {
	if s.SportCode == "" {
		return false
	}
	if s.DurationMin < MinSessionMinutes || s.DurationMin > MaxSessionMinutes {
		return false
	}
	if s.Effort != nil && (*s.Effort < MinEffort || *s.Effort > MaxEffort) {
		return false
	}
	if s.DistanceM != nil && (*s.DistanceM < MinDistanceM || *s.DistanceM > MaxDistanceM) {
		return false
	}
	if s.PoolLengthM != nil && (*s.PoolLengthM < MinPoolLengthM || *s.PoolLengthM > MaxPoolLengthM) {
		return false
	}
	// Броски приходят парой или не приходят вовсе, и попаданий не больше
	// попыток: иначе точность вышла бы больше ста процентов.
	if (s.ShotsMade == nil) != (s.ShotsAttempted == nil) {
		return false
	}
	if s.ShotsMade != nil {
		if *s.ShotsMade < 0 || *s.ShotsAttempted < 0 || *s.ShotsMade > *s.ShotsAttempted {
			return false
		}
	}
	return len([]rune(s.Note)) <= MaxSessionNoteLen
}
