// Package readiness turns a person's own check-in into a training decision.
//
// Two rules shape everything here.
//
// The first: the number is never a black box. Every component of a score is
// returned alongside it — what was answered, how much it weighed, how much it
// contributed. A fitness app that shows "готовность 78" and cannot say where 78
// came from is asking someone to plan physical load on a number nobody can
// check. This package exists precisely because the prototype did that.
//
// The second: readiness must change the work, not decorate the screen. Score
// alone is a number; Decision is what the app does differently today because of
// it. They are computed together and travel together.
package readiness

import "math"

// The answer scale. One to five, and the wording on the client says what each
// step means — a bare number is interpreted differently by everyone.
const (
	MinAnswer = 1
	MaxAnswer = 5
)

// Sleep is answered in hours, not on a scale: it is the one input a person
// knows exactly.
const (
	MinSleepHours = 0.0
	MaxSleepHours = 24.0
	// TargetSleepHours is what the duration component is measured against. It
	// is a constant, not a personal norm, because the product has no way to
	// learn a personal norm yet — and inventing one would be inventing data.
	TargetSleepHours = 8.0
)

// CheckIn is what the person answered. Nothing here is measured by a device and
// nothing is inferred: these are five statements someone made about their own
// morning.
type CheckIn struct {
	// SleepHours is what they slept, in hours.
	SleepHours float64
	// SleepQuality, Energy: higher is better.
	SleepQuality int
	Energy       int
	// Stress, Soreness: higher is worse. The inversion happens here, once, so
	// no screen has to remember which way a scale runs.
	Stress   int
	Soreness int
}

// Component is one input's contribution to the score, in the units of the
// score itself. Points is what this answer added out of MaxPoints.
type Component struct {
	// Key is stable across languages; the client renders its own wording.
	Key       string  `json:"key"`
	Answer    float64 `json:"answer"`
	Points    float64 `json:"points"`
	MaxPoints float64 `json:"maxPoints"`
}

// Weights out of 100. Sleep is split into duration and quality because they
// fail independently: eight restless hours and four good ones are different
// mornings and must not average into the same number.
const (
	weightSleepDuration = 25.0
	weightSleepQuality  = 15.0
	weightEnergy        = 25.0
	weightStress        = 15.0
	weightSoreness      = 20.0
)

// Band is the training decision the score maps to.
type Band string

const (
	// BandFull — train as planned.
	BandFull Band = "full"
	// BandSteady — the ordinary day: nothing special, no heroics.
	BandSteady Band = "steady"
	// BandEasier — same session, less of it.
	BandEasier Band = "easier"
	// BandLight — a deliberately light session.
	BandLight Band = "light"
	// BandRest — the app says out loud that today is not a training day.
	BandRest Band = "rest"
)

// Decision is what changes today because of the check-in.
//
// IntensityFactor multiplies the working weight, SetFactor the number of
// working sets. Both are exact decimals so that "было → станет" on the screen
// is arithmetic the person can redo in their head.
type Decision struct {
	Band            Band    `json:"band"`
	IntensityFactor float64 `json:"intensityFactor"`
	SetFactor       float64 `json:"setFactor"`
	// Cap names the answer that limited the band on its own, empty when the
	// band came from the score. A single severe answer is not allowed to be
	// averaged away by four good ones.
	Cap string `json:"cap,omitempty"`
}

// Assessment is the whole result: the number, where it came from, and what it
// changes.
type Assessment struct {
	Score      int         `json:"score"`
	Components []Component `json:"components"`
	Decision   Decision    `json:"decision"`
}

func clampAnswer(value int) int {
	if value < MinAnswer {
		return MinAnswer
	}
	if value > MaxAnswer {
		return MaxAnswer
	}
	return value
}

// scaleShare maps a 1–5 answer onto 0…1, where 1 is the worst answer and 5 the
// best. An answer of 1 is worth zero points, not "a fifth of the points": the
// worst answer must be able to pull the score all the way down.
func scaleShare(answer int) float64 {
	return float64(clampAnswer(answer)-MinAnswer) / float64(MaxAnswer-MinAnswer)
}

// invertedShare does the same for a scale where 5 is the worst answer.
func invertedShare(answer int) float64 {
	return 1 - scaleShare(answer)
}

func sleepShare(hours float64) float64 {
	if hours < 0 {
		hours = 0
	}
	share := hours / TargetSleepHours
	// Sleeping longer than the target does not earn extra points: there is no
	// evidence in this product that it should, and inventing a bonus would be
	// inventing data.
	return math.Min(share, 1)
}

func round1(value float64) float64 { return math.Round(value*10) / 10 }

// Assess computes the score, its components and the decision.
func Assess(in CheckIn) Assessment {
	components := []Component{
		{Key: "sleepDuration", Answer: in.SleepHours, Points: round1(sleepShare(in.SleepHours) * weightSleepDuration), MaxPoints: weightSleepDuration},
		{Key: "sleepQuality", Answer: float64(clampAnswer(in.SleepQuality)), Points: round1(scaleShare(in.SleepQuality) * weightSleepQuality), MaxPoints: weightSleepQuality},
		{Key: "energy", Answer: float64(clampAnswer(in.Energy)), Points: round1(scaleShare(in.Energy) * weightEnergy), MaxPoints: weightEnergy},
		{Key: "stress", Answer: float64(clampAnswer(in.Stress)), Points: round1(invertedShare(in.Stress) * weightStress), MaxPoints: weightStress},
		{Key: "soreness", Answer: float64(clampAnswer(in.Soreness)), Points: round1(invertedShare(in.Soreness) * weightSoreness), MaxPoints: weightSoreness},
	}

	total := 0.0
	for _, component := range components {
		total += component.Points
	}
	score := int(math.Round(total))
	if score < 0 {
		score = 0
	}
	if score > 100 {
		score = 100
	}

	return Assessment{Score: score, Components: components, Decision: decide(score, in)}
}

// bandFromScore is the plain mapping, before any cap applies.
func bandFromScore(score int) Band {
	switch {
	case score >= 85:
		return BandFull
	case score >= 70:
		return BandSteady
	case score >= 55:
		return BandEasier
	case score >= 40:
		return BandLight
	default:
		return BandRest
	}
}

// The factors each band applies. Nothing here is multiplied twice: the band is
// the single place a decision is expressed.
var bandFactors = map[Band][2]float64{
	BandFull:   {1.00, 1.00},
	BandSteady: {1.00, 1.00},
	BandEasier: {0.90, 0.85},
	BandLight:  {0.80, 0.70},
	BandRest:   {0.00, 0.00},
}

func bandRank(band Band) int {
	switch band {
	case BandFull:
		return 4
	case BandSteady:
		return 3
	case BandEasier:
		return 2
	case BandLight:
		return 1
	default:
		return 0
	}
}

// capFor returns the best band a single answer still allows.
//
// This is the safety half of the domain. Four cheerful answers must not be able
// to talk someone into a heavy session on three hours of sleep or with muscles
// that hurt at five out of five — an average would let exactly that happen.
func capFor(in CheckIn) (Band, string) {
	worst, reason := BandFull, ""
	consider := func(band Band, key string) {
		if bandRank(band) < bandRank(worst) {
			worst, reason = band, key
		}
	}

	switch {
	case in.SleepHours < 4:
		consider(BandLight, "sleepDuration")
	case in.SleepHours < 6:
		consider(BandEasier, "sleepDuration")
	}
	if clampAnswer(in.Soreness) == MaxAnswer {
		// "Больно даже без нагрузки" is not a number to average — it is a stop
		// sign, and the app says so.
		consider(BandRest, "soreness")
	} else if clampAnswer(in.Soreness) == MaxAnswer-1 {
		consider(BandEasier, "soreness")
	}
	if clampAnswer(in.Energy) == MinAnswer {
		consider(BandLight, "energy")
	}
	if clampAnswer(in.Stress) == MaxAnswer {
		consider(BandEasier, "stress")
	}
	return worst, reason
}

func decide(score int, in CheckIn) Decision {
	band := bandFromScore(score)
	limit, reason := capFor(in)
	capped := ""
	if bandRank(limit) < bandRank(band) {
		band, capped = limit, reason
	}
	factors := bandFactors[band]
	return Decision{Band: band, IntensityFactor: factors[0], SetFactor: factors[1], Cap: capped}
}

// Adjust applies a decision to a working weight, rounded to the nearest 2.5 kg
// — the smallest change a person can actually make on a barbell. Returning
// 71.3 kg would be a number nobody can load.
func Adjust(weightKg float64, decision Decision) float64 {
	if weightKg <= 0 || decision.IntensityFactor <= 0 {
		return 0
	}
	const step = 2.5
	return math.Round(weightKg*decision.IntensityFactor/step) * step
}

// AdjustSets applies a decision to a set count, never dropping a working set
// below one: a session that exists at all has at least one set.
func AdjustSets(sets int, decision Decision) int {
	if sets <= 0 || decision.SetFactor <= 0 {
		return 0
	}
	adjusted := int(math.Round(float64(sets) * decision.SetFactor))
	if adjusted < 1 {
		return 1
	}
	return adjusted
}
