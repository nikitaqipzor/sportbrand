package readiness_test

import (
	"math"
	"testing"

	"athletica.ai/api/internal/readiness"
)

func good() readiness.CheckIn {
	return readiness.CheckIn{SleepHours: 8, SleepQuality: 5, Energy: 5, Stress: 1, Soreness: 1}
}

func TestPerfectMorningScoresAHundred(t *testing.T) {
	got := readiness.Assess(good())

	if got.Score != 100 {
		t.Fatalf("score = %d, want 100", got.Score)
	}
	if got.Decision.Band != readiness.BandFull {
		t.Fatalf("band = %q, want full", got.Decision.Band)
	}
}

func TestWorstMorningScoresZeroAndSaysRest(t *testing.T) {
	got := readiness.Assess(readiness.CheckIn{SleepHours: 0, SleepQuality: 1, Energy: 1, Stress: 5, Soreness: 5})

	if got.Score != 0 {
		t.Fatalf("score = %d, want 0", got.Score)
	}
	if got.Decision.Band != readiness.BandRest {
		t.Fatalf("band = %q, want rest", got.Decision.Band)
	}
	// Отдых — это отсутствие нагрузки, а не «поменьше».
	if got.Decision.IntensityFactor != 0 || got.Decision.SetFactor != 0 {
		t.Fatalf("rest still prescribes work: %+v", got.Decision)
	}
}

// Число обязано раскладываться на слагаемые: экран показывает, из чего оно
// собрано, и сумма частей должна сходиться с целым.
func TestComponentsAddUpToTheScore(t *testing.T) {
	got := readiness.Assess(readiness.CheckIn{SleepHours: 6.5, SleepQuality: 3, Energy: 4, Stress: 2, Soreness: 3})

	total := 0.0
	maximum := 0.0
	for _, component := range got.Components {
		if component.Points < 0 || component.Points > component.MaxPoints {
			t.Errorf("%s: %v points out of %v", component.Key, component.Points, component.MaxPoints)
		}
		total += component.Points
		maximum += component.MaxPoints
	}
	if maximum != 100 {
		t.Fatalf("components can score %v in total, want 100", maximum)
	}
	if math.Abs(total-float64(got.Score)) > 0.5 {
		t.Fatalf("components sum to %v but score is %d", total, got.Score)
	}
}

func TestEveryAnswerIsReported(t *testing.T) {
	got := readiness.Assess(good())

	seen := map[string]bool{}
	for _, component := range got.Components {
		seen[component.Key] = true
	}
	for _, key := range []string{"sleepDuration", "sleepQuality", "energy", "stress", "soreness"} {
		if !seen[key] {
			t.Errorf("ответ %q не показан пользователю", key)
		}
	}
}

// Самое важное правило домена: одна тяжёлая жалоба не усредняется четырьмя
// бодрыми ответами.
func TestSevereSorenessOverridesAGoodScore(t *testing.T) {
	almostPerfect := good()
	almostPerfect.Soreness = 5

	got := readiness.Assess(almostPerfect)

	if got.Score < 70 {
		t.Fatalf("подготовка теста: ожидался высокий балл, получено %d", got.Score)
	}
	if got.Decision.Band != readiness.BandRest {
		t.Fatalf("band = %q при боли 5/5, want rest", got.Decision.Band)
	}
	if got.Decision.Cap != "soreness" {
		t.Fatalf("cap = %q, экран обязан назвать причину", got.Decision.Cap)
	}
}

func TestThreeHoursOfSleepCapsTheSession(t *testing.T) {
	sleepless := good()
	sleepless.SleepHours = 3

	got := readiness.Assess(sleepless)

	if got.Decision.Band != readiness.BandLight {
		t.Fatalf("band = %q после трёх часов сна, want light", got.Decision.Band)
	}
	if got.Decision.Cap != "sleepDuration" {
		t.Fatalf("cap = %q, want sleepDuration", got.Decision.Cap)
	}
}

// Ограничение только опускает полосу и никогда не поднимает.
func TestCapNeverImprovesABadMorning(t *testing.T) {
	bad := readiness.CheckIn{SleepHours: 4.5, SleepQuality: 1, Energy: 1, Stress: 5, Soreness: 2}

	got := readiness.Assess(bad)

	if got.Decision.Band == readiness.BandFull || got.Decision.Band == readiness.BandSteady {
		t.Fatalf("band = %q, ограничение подняло плохой день", got.Decision.Band)
	}
}

func TestSleepingLongerThanTargetEarnsNoBonus(t *testing.T) {
	ten := good()
	ten.SleepHours = 10

	if readiness.Assess(ten).Score != readiness.Assess(good()).Score {
		t.Fatal("десять часов сна дали прибавку, которой продукт не может обосновать")
	}
}

// Готовность обязана менять работу, а не только число на экране.
func TestDecisionChangesTheWorkingWeight(t *testing.T) {
	tired := readiness.Assess(readiness.CheckIn{SleepHours: 5.5, SleepQuality: 2, Energy: 2, Stress: 4, Soreness: 3})

	adjusted := readiness.Adjust(100, tired.Decision)

	if adjusted >= 100 {
		t.Fatalf("вес не изменился: %v при полосе %q", adjusted, tired.Decision.Band)
	}
	// Вес обязан быть набираемым на штанге: 2,5 кг — минимальный реальный шаг.
	if math.Mod(adjusted, 2.5) != 0 {
		t.Fatalf("вес %v нельзя собрать из блинов", adjusted)
	}
}

func TestFullReadinessLeavesTheSessionAlone(t *testing.T) {
	full := readiness.Assess(good())

	if readiness.Adjust(80, full.Decision) != 80 {
		t.Fatal("полная готовность изменила вес")
	}
	if readiness.AdjustSets(4, full.Decision) != 4 {
		t.Fatal("полная готовность изменила число подходов")
	}
}

func TestRestMeansNoSets(t *testing.T) {
	rest := readiness.Assess(readiness.CheckIn{SleepHours: 2, SleepQuality: 1, Energy: 1, Stress: 5, Soreness: 5})

	if readiness.AdjustSets(4, rest.Decision) != 0 {
		t.Fatal("в день отдыха всё ещё назначены подходы")
	}
	if readiness.Adjust(80, rest.Decision) != 0 {
		t.Fatal("в день отдыха всё ещё назначен вес")
	}
}

func TestAWorkingSessionKeepsAtLeastOneSet(t *testing.T) {
	light := readiness.Decision{Band: readiness.BandLight, IntensityFactor: 0.8, SetFactor: 0.7}

	if got := readiness.AdjustSets(1, light); got != 1 {
		t.Fatalf("подходов = %d, тренировка не может состоять из нуля подходов", got)
	}
}

// Ответы вне шкалы не должны ни ломать расчёт, ни давать лишних очков.
func TestOutOfRangeAnswersAreClamped(t *testing.T) {
	wild := readiness.Assess(readiness.CheckIn{SleepHours: -5, SleepQuality: 99, Energy: -3, Stress: 0, Soreness: 42})

	if wild.Score < 0 || wild.Score > 100 {
		t.Fatalf("score = %d вне 0…100", wild.Score)
	}
	if wild.Decision.Band != readiness.BandRest {
		t.Fatalf("band = %q, боль 42/5 обязана читаться как максимальная", wild.Decision.Band)
	}
}
