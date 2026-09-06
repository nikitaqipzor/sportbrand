package store

import (
	"errors"
	"sort"
	"strings"
	"time"
)

// Errors specific to the profile domain.
var (
	// ErrInvalidValue is returned when a value cannot be stored because it is
	// outside the domain bounds — a negative height, a weight of two tonnes.
	// It is the store's mirror of the CHECK constraints: PostgreSQL raises
	// 23514 and the in-memory store applies the same predicate, so an
	// impossible value is refused by both even if the service forgot to look.
	ErrInvalidValue = errors.New("store: value is outside the allowed range")
	// ErrUnknownCode is returned when a profile row names a machine code no
	// dictionary defines — a sport that is not in exercise_code, a body part
	// that is neither a muscle nor a joint the catalogue knows. In PostgreSQL
	// the foreign key raises it; the in-memory store checks the same map.
	ErrUnknownCode = errors.New("store: code is not in the dictionary")
)

// The dictionary kind the main training goal is coded with. It is product
// vocabulary rather than imported content, but it lives in the same
// exercise_code table as the other ten, so one endpoint serves them all.
const CodeTrainingGoal = "training_goal"

// Answers to the sex question. "prefer_not_to_say" is a stated answer and is
// deliberately different from the empty string, which means the question was
// never reached.
const (
	SexFemale         = "female"
	SexMale           = "male"
	SexOther          = "other"
	SexPreferNotToSay = "prefer_not_to_say"
)

// SexAnswers is the closed vocabulary of the sex field.
var SexAnswers = []string{SexFemale, SexMale, SexOther, SexPreferNotToSay}

// What the client displays. The server always stores centimetres and
// kilograms; this is a display preference and never a unit of storage.
const (
	UnitsMetric   = "metric"
	UnitsImperial = "imperial"
)

// UnitSystems is the closed vocabulary of the units field.
var UnitSystems = []string{UnitsMetric, UnitsImperial}

// Which side of the body a restriction is on. "unspecified" is the honest
// default for an area that has no left and right.
const (
	SideLeft        = "left"
	SideRight       = "right"
	SideBoth        = "both"
	SideUnspecified = "unspecified"
)

// BodySides is the closed vocabulary of the side field.
var BodySides = []string{SideLeft, SideRight, SideBoth, SideUnspecified}

// Domain bounds. They mirror the CHECK constraints of migration 0006 exactly,
// and they are what makes an impossible value a refusal rather than a stored
// row — the same rule the set write follows.
const (
	MaxDisplayNameLen     = 100
	MaxTimezoneLen        = 64
	MinBirthYear          = 1900
	MaxBirthYear          = 2200
	MinHeightCm           = 50.0
	MaxHeightCm           = 260.0
	MinBodyWeightKg       = 20.0
	MaxBodyWeightKg       = 500.0
	MinSeverity           = 1
	MaxSeverity           = 5
	MaxRestrictionNoteLen = 500
	// MaxUserSports caps the list one person may keep. It matches the priority
	// CHECK, so the two cannot disagree.
	MaxUserSports = 20
)

// Profile is the account's own description of itself: the card behind prototype
// screen 24 and everything the onboarding collects that is not a goal, a sport
// or a restriction.
//
// Every field is optional. The onboarding can be skipped whole and filled in
// months later, so "not stated" must be representable for each field
// independently — which is why the nullable ones are pointers and not zero
// values pretending to be answers.
type Profile struct {
	UserID      string
	DisplayName string
	// BirthDate and BirthYear are two shapes of one answer and are mutually
	// exclusive: a person who gives only an age has it stored as the birth year
	// it implies, because an age is a number that is wrong again next year.
	BirthDate *time.Time
	BirthYear *int
	// Sex is one of SexAnswers, or empty when the question was never reached.
	Sex      string
	HeightCm *float64
	WeightKg *float64
	// Timezone is an IANA name. It is stored, never interpreted here.
	Timezone string
	// Units is one of UnitSystems; it defaults to metric.
	Units     string
	CreatedAt time.Time
	UpdatedAt time.Time
}

// Age returns the person's age in whole years at `at`, or nil when neither
// shape of the answer was given. A birth year alone yields the age they reach
// during that year, which is the number they typed.
func (p Profile) Age(at time.Time) *int {
	switch {
	case p.BirthDate != nil:
		birth := p.BirthDate.UTC()
		now := at.UTC()
		years := now.Year() - birth.Year()
		if now.YearDay() < birth.YearDay() {
			years--
		}
		return &years
	case p.BirthYear != nil:
		years := at.UTC().Year() - *p.BirthYear
		return &years
	default:
		return nil
	}
}

// Field is one field of a partial update, in three states: absent (Present
// false — leave what is stored alone), cleared (Present true, Value nil — the
// person removed the answer) and set.
//
// The three states are the whole point of PATCH: a body that does not mention
// weight must not erase the weight, and a body that says `"weightKg": null`
// must. A plain pointer cannot tell those two apart.
type Field[T any] struct {
	Present bool
	Value   *T
}

// SetField builds a field that assigns v.
func SetField[T any](v T) Field[T] { return Field[T]{Present: true, Value: &v} }

// ClearField builds a field that removes whatever is stored.
func ClearField[T any]() Field[T] { return Field[T]{Present: true} }

// ProfilePatch is a partial update of the profile card.
type ProfilePatch struct {
	DisplayName Field[string]
	BirthDate   Field[time.Time]
	BirthYear   Field[int]
	Sex         Field[string]
	HeightCm    Field[float64]
	WeightKg    Field[float64]
	Timezone    Field[string]
	Units       Field[string]
	At          time.Time
}

// Empty reports whether the patch would change nothing at all.
func (p ProfilePatch) Empty() bool {
	return !p.DisplayName.Present && !p.BirthDate.Present && !p.BirthYear.Present &&
		!p.Sex.Present && !p.HeightCm.Present && !p.WeightKg.Present &&
		!p.Timezone.Present && !p.Units.Present
}

// Apply folds the patch into a stored profile and returns the result.
//
// It is defined once, here, and both store implementations call it, so the
// in-memory store and PostgreSQL cannot disagree about what a partial update
// means. Fields the patch does not mention keep the value they had.
func (p ProfilePatch) Apply(in Profile) Profile {
	out := in
	if p.DisplayName.Present {
		if p.DisplayName.Value == nil {
			out.DisplayName = ""
		} else {
			out.DisplayName = strings.TrimSpace(*p.DisplayName.Value)
		}
	}
	// The two shapes of the age answer replace each other: stating a date drops
	// a year that was inferred from an age, and stating an age drops a date.
	if p.BirthDate.Present {
		out.BirthDate = cloneField(p.BirthDate)
		if out.BirthDate != nil {
			out.BirthYear = nil
		}
	}
	if p.BirthYear.Present {
		out.BirthYear = cloneField(p.BirthYear)
		if out.BirthYear != nil {
			out.BirthDate = nil
		}
	}
	if p.Sex.Present {
		if p.Sex.Value == nil {
			out.Sex = ""
		} else {
			out.Sex = *p.Sex.Value
		}
	}
	if p.HeightCm.Present {
		out.HeightCm = cloneField(p.HeightCm)
	}
	if p.WeightKg.Present {
		out.WeightKg = cloneField(p.WeightKg)
	}
	if p.Timezone.Present {
		if p.Timezone.Value == nil {
			out.Timezone = ""
		} else {
			out.Timezone = strings.TrimSpace(*p.Timezone.Value)
		}
	}
	if p.Units.Present {
		if p.Units.Value == nil || *p.Units.Value == "" {
			out.Units = UnitsMetric
		} else {
			out.Units = *p.Units.Value
		}
	}
	if out.Units == "" {
		out.Units = UnitsMetric
	}
	if !p.At.IsZero() {
		out.UpdatedAt = p.At.UTC()
	}
	return out
}

func cloneField[T any](f Field[T]) *T {
	if f.Value == nil {
		return nil
	}
	value := *f.Value
	return &value
}

// ProfileValuesOK reports whether every stated value is inside the bounds the
// CHECK constraints enforce. The in-memory store calls it so an impossible
// value is refused there too, instead of only in PostgreSQL.
func ProfileValuesOK(p Profile) bool {
	if len(p.DisplayName) > MaxDisplayNameLen || len(p.Timezone) > MaxTimezoneLen {
		return false
	}
	if p.BirthDate != nil && p.BirthYear != nil {
		return false
	}
	if p.BirthDate != nil {
		year := p.BirthDate.UTC().Year()
		if year < MinBirthYear || year > MaxBirthYear {
			return false
		}
	}
	if p.BirthYear != nil && (*p.BirthYear < MinBirthYear || *p.BirthYear > MaxBirthYear) {
		return false
	}
	if p.Sex != "" && !containsAny([]string{p.Sex}, SexAnswers) {
		return false
	}
	if p.HeightCm != nil && (*p.HeightCm < MinHeightCm || *p.HeightCm > MaxHeightCm) {
		return false
	}
	if p.WeightKg != nil && (*p.WeightKg < MinBodyWeightKg || *p.WeightKg > MaxBodyWeightKg) {
		return false
	}
	if p.Units != "" && !containsAny([]string{p.Units}, UnitSystems) {
		return false
	}
	return true
}

// Goal is one period during which one main training goal was in force.
//
// The goal is a history rather than a column because a person changes it and
// the progress screens have to be able to say when: a chart of strength that
// silently spans a switch from "вернуться в форму" to "стать сильнее" is a
// chart of two different things.
type Goal struct {
	ID     string
	UserID string
	// Code is a machine code of the training_goal dictionary.
	Code      string
	StartedAt time.Time
	// EndedAt is nil for the goal in force. A partial unique index guarantees
	// there is at most one such row per person.
	EndedAt *time.Time
}

// InForce reports whether this is the goal that currently holds.
func (g Goal) InForce() bool { return g.EndedAt == nil }

// UserSport is one sport the person practises, with the rank they gave it.
// Code is a machine code of the same `sport` dictionary the catalogue
// classifies exercises with — there is deliberately no second list of sports.
type UserSport struct {
	UserID    string
	Code      string
	Priority  int
	CreatedAt time.Time
}

// SortUserSports puts a person's sports into the order the screen shows them:
// by priority, with the code as a tiebreaker so two implementations cannot
// disagree.
func SortUserSports(rows []UserSport) {
	sort.Slice(rows, func(i, j int) bool {
		if rows[i].Priority != rows[j].Priority {
			return rows[i].Priority < rows[j].Priority
		}
		return rows[i].Code < rows[j].Code
	})
}

// UserRestriction is an injury or a problem area, exactly as the athlete
// described it.
//
// It is not a diagnosis and the server never turns it into one: Severity is the
// 1–5 they themselves chose and Note is their own words. Nothing parses either,
// and nothing logs or counts them.
type UserRestriction struct {
	ID     string
	UserID string
	// BodyKind is CodeMuscle or CodeJoint — which dictionary BodyCode is from.
	BodyKind string
	BodyCode string
	// Side is one of BodySides.
	Side      string
	Severity  int
	Note      string
	CreatedAt time.Time
	UpdatedAt time.Time
	// ResolvedAt is set when the athlete closed the restriction. The row is
	// never deleted: a plan built last month was built against it.
	ResolvedAt *time.Time
}

// Active reports whether the restriction still applies.
func (r UserRestriction) Active() bool { return r.ResolvedAt == nil }

// RestrictionValuesOK mirrors the CHECK constraints on user_restriction.
func RestrictionValuesOK(r UserRestriction) bool {
	if r.BodyKind != CodeMuscle && r.BodyKind != CodeJoint {
		return false
	}
	if !containsAny([]string{r.Side}, BodySides) {
		return false
	}
	if r.Severity < MinSeverity || r.Severity > MaxSeverity {
		return false
	}
	return len([]rune(r.Note)) <= MaxRestrictionNoteLen
}

// RestrictionPatch is a partial change to one restriction: the athlete moved
// the severity, rewrote the note, or closed it.
type RestrictionPatch struct {
	UserID string
	ID     string
	Side   Field[string]
	// Severity and Note cannot be cleared — a restriction with no severity is
	// not a restriction — so only the set state is meaningful for Severity.
	Severity Field[int]
	Note     Field[string]
	// Active false closes the restriction, true reopens one that was closed.
	// Neither deletes anything.
	Active Field[bool]
	At     time.Time
}

// Empty reports whether the patch would change nothing at all.
func (p RestrictionPatch) Empty() bool {
	return !p.Side.Present && !p.Severity.Present && !p.Note.Present && !p.Active.Present
}

// Apply folds the patch into a stored restriction. Like ProfilePatch.Apply it
// is the single definition both store implementations use.
func (p RestrictionPatch) Apply(in UserRestriction) UserRestriction {
	out := in
	if p.Side.Present && p.Side.Value != nil {
		out.Side = *p.Side.Value
	}
	if p.Severity.Present && p.Severity.Value != nil {
		out.Severity = *p.Severity.Value
	}
	if p.Note.Present {
		if p.Note.Value == nil {
			out.Note = ""
		} else {
			out.Note = strings.TrimSpace(*p.Note.Value)
		}
	}
	if p.Active.Present && p.Active.Value != nil {
		switch {
		case *p.Active.Value:
			out.ResolvedAt = nil
		case out.ResolvedAt == nil:
			resolved := p.At.UTC()
			out.ResolvedAt = &resolved
		}
	}
	if !p.At.IsZero() {
		out.UpdatedAt = p.At.UTC()
	}
	return out
}

// SortRestrictions puts restrictions into the order they are served: newest
// first, with the identifier as a tiebreaker.
func SortRestrictions(rows []UserRestriction) {
	sort.Slice(rows, func(i, j int) bool {
		if !rows[i].CreatedAt.Equal(rows[j].CreatedAt) {
			return rows[i].CreatedAt.After(rows[j].CreatedAt)
		}
		return rows[i].ID > rows[j].ID
	})
}

// SortGoals puts a goal history into the order it is served: newest first.
func SortGoals(rows []Goal) {
	sort.Slice(rows, func(i, j int) bool {
		if !rows[i].StartedAt.Equal(rows[j].StartedAt) {
			return rows[i].StartedAt.After(rows[j].StartedAt)
		}
		return rows[i].ID > rows[j].ID
	})
}
