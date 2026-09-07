package store

import "time"

// Питание.
//
// Базы продуктов у проекта нет, и придумывать калорийность съеденного сервер
// не вправе. Человек записывает, что он съел, и — если знает — числа с
// упаковки. Не знает: запись всё равно сохраняется, а сводка говорит, по
// скольким приёмам она сложена.

// Приёмы пищи. Закрытый список: экран группирует записи по нему.
const (
	MealBreakfast = "breakfast"
	MealLunch     = "lunch"
	MealDinner    = "dinner"
	MealSnack     = "snack"
)

// MealSlots is the closed vocabulary, in the order a day runs.
var MealSlots = []string{MealBreakfast, MealLunch, MealDinner, MealSnack}

// Bounds mirroring the CHECK constraints of migration 0011.
const (
	MaxMealTitleLen = 200
	MaxMealNoteLen  = 500
	MaxKcal         = 10000
	MaxMacroGrams   = 1000
	MaxWaterMl      = 20000
	// GlassMl is what one tap on the water counter adds. It is a constant of
	// the interface, not of nutrition science.
	GlassMl = 250
)

// MealEntry is one thing a person ate.
//
// Every number is optional and nil means "I do not know" — which is different
// from zero. Zero kilocalories is a claim, and almost always a false one.
type MealEntry struct {
	ID        string
	UserID    string
	Date      time.Time
	Slot      string
	Title     string
	Kcal      *int
	ProteinG  *float64
	FatG      *float64
	CarbsG    *float64
	Note      string
	CreatedAt time.Time
}

// HasNumbers reports whether the entry carries any figures at all.
func (m MealEntry) HasNumbers() bool {
	return m.Kcal != nil || m.ProteinG != nil || m.FatG != nil || m.CarbsG != nil
}

// NutritionDay is one day: what was eaten and how much water was drunk.
type NutritionDay struct {
	Date    time.Time
	Meals   []MealEntry
	WaterMl int
}

// NutritionTotals sums a day. WithNumbers is not a detail: without it the sums
// would read as the whole day's intake, when they are only the part somebody
// could put a number on.
type NutritionTotals struct {
	Kcal        int
	ProteinG    float64
	FatG        float64
	CarbsG      float64
	Entries     int
	WithNumbers int
}

// Totals sums the meals of a day.
func (d NutritionDay) Totals() NutritionTotals {
	totals := NutritionTotals{Entries: len(d.Meals)}
	for _, meal := range d.Meals {
		if meal.HasNumbers() {
			totals.WithNumbers++
		}
		if meal.Kcal != nil {
			totals.Kcal += *meal.Kcal
		}
		if meal.ProteinG != nil {
			totals.ProteinG += *meal.ProteinG
		}
		if meal.FatG != nil {
			totals.FatG += *meal.FatG
		}
		if meal.CarbsG != nil {
			totals.CarbsG += *meal.CarbsG
		}
	}
	return totals
}

// IsMealSlot reports whether slot is one of the four.
func IsMealSlot(slot string) bool {
	for _, known := range MealSlots {
		if known == slot {
			return true
		}
	}
	return false
}

// ValidMealEntry reports whether every stated value is inside the bounds.
func ValidMealEntry(m MealEntry) bool {
	if !IsMealSlot(m.Slot) {
		return false
	}
	length := len([]rune(m.Title))
	if length < 1 || length > MaxMealTitleLen {
		return false
	}
	if m.Kcal != nil && (*m.Kcal < 0 || *m.Kcal > MaxKcal) {
		return false
	}
	for _, macro := range []*float64{m.ProteinG, m.FatG, m.CarbsG} {
		if macro != nil && (*macro < 0 || *macro > MaxMacroGrams) {
			return false
		}
	}
	return len([]rune(m.Note)) <= MaxMealNoteLen
}
