package storetest

import (
	"context"
	"errors"
	"testing"
	"time"

	"athletica.ai/api/internal/store"
)

// Чек-ин восстановления. Хранилище обязано вести себя одинаково в обеих
// реализациях ровно в трёх вещах: одно утро на день, повтор исправляет, а не
// дублирует, и невозможный ответ не сохраняется вовсе.

func day(year int, month time.Month, date int) time.Time {
	return time.Date(year, month, date, 0, 0, 0, 0, time.UTC)
}

func sampleCheckIn(userID string, on time.Time) store.RecoveryCheckIn {
	return store.RecoveryCheckIn{
		UserID: userID, Date: on,
		SleepHours: 7.5, SleepQuality: 4, Energy: 4, Stress: 2, Soreness: 2,
	}
}

func testCheckInIsOnePerDay(t *testing.T, newStore Factory) {
	st := newStore(t)
	ctx := context.Background()
	user := mustUser(t, st, "checkin@example.com")

	first, created, err := st.SaveRecoveryCheckIn(ctx, sampleCheckIn(user.ID, day(2026, time.September, 7)))
	if err != nil || !created {
		t.Fatalf("первый чек-ин: created=%v err=%v", created, err)
	}

	// То же утро, исправленные ответы: человек вспомнил, что спал меньше.
	corrected := sampleCheckIn(user.ID, day(2026, time.September, 7))
	corrected.SleepHours = 5
	corrected.Note = "проснулся ночью"

	second, created, err := st.SaveRecoveryCheckIn(ctx, corrected)
	if err != nil {
		t.Fatalf("исправление: %v", err)
	}
	if created {
		t.Fatal("повторный ответ завёл второе утро вместо исправления первого")
	}
	if second.ID != first.ID {
		t.Fatalf("идентификатор сменился: %s -> %s", first.ID, second.ID)
	}
	if second.SleepHours != 5 || second.Note != "проснулся ночью" {
		t.Fatalf("ответы не заменились: %+v", second)
	}
	if !second.CreatedAt.Equal(first.CreatedAt) {
		t.Fatal("время создания сдвинулось: это то же утро, а не новое")
	}

	history, err := st.RecentRecoveryCheckIns(ctx, user.ID, 0)
	if err != nil {
		t.Fatalf("история: %v", err)
	}
	if len(history) != 1 {
		t.Fatalf("в истории %d записей за один день, ожидалась одна", len(history))
	}
}

func testCheckInRejectsImpossibleAnswers(t *testing.T, newStore Factory) {
	st := newStore(t)
	ctx := context.Background()
	user := mustUser(t, st, "impossible@example.com")

	cases := map[string]func(c *store.RecoveryCheckIn){
		"сон длиннее суток": func(c *store.RecoveryCheckIn) { c.SleepHours = 25 },
		"отрицательный сон": func(c *store.RecoveryCheckIn) { c.SleepHours = -1 },
		"энергия вне шкалы": func(c *store.RecoveryCheckIn) { c.Energy = 9 },
		"боль вне шкалы":    func(c *store.RecoveryCheckIn) { c.Soreness = 0 },
		"слишком длинный текст": func(c *store.RecoveryCheckIn) {
			c.Note = string(make([]rune, store.MaxCheckInNoteLen+1))
		},
	}
	for name, break_ := range cases {
		checkIn := sampleCheckIn(user.ID, day(2026, time.September, 8))
		break_(&checkIn)
		if _, _, err := st.SaveRecoveryCheckIn(ctx, checkIn); !errors.Is(err, store.ErrInvalidValue) {
			t.Errorf("%s: err = %v, ожидался ErrInvalidValue", name, err)
		}
	}

	// Ни одна из попыток не должна была ничего записать.
	if _, err := st.RecoveryCheckInOn(ctx, user.ID, day(2026, time.September, 8)); !errors.Is(err, store.ErrNotFound) {
		t.Fatalf("после отказов день существует: %v", err)
	}
}

func testCheckInIsUserScoped(t *testing.T, newStore Factory) {
	st := newStore(t)
	ctx := context.Background()
	mine := mustUser(t, st, "mine-checkin@example.com")
	other := mustUser(t, st, "other-checkin@example.com")

	if _, _, err := st.SaveRecoveryCheckIn(ctx, sampleCheckIn(mine.ID, day(2026, time.September, 7))); err != nil {
		t.Fatalf("чек-ин: %v", err)
	}

	// Чужое утро неотличимо от несуществующего.
	if _, err := st.RecoveryCheckInOn(ctx, other.ID, day(2026, time.September, 7)); !errors.Is(err, store.ErrNotFound) {
		t.Fatalf("чужой чек-ин виден: %v", err)
	}
	history, err := st.RecentRecoveryCheckIns(ctx, other.ID, 0)
	if err != nil {
		t.Fatalf("история: %v", err)
	}
	if len(history) != 0 {
		t.Fatalf("в чужой истории %d записей", len(history))
	}
}

func testCheckInHistoryIsNewestFirst(t *testing.T, newStore Factory) {
	st := newStore(t)
	ctx := context.Background()
	user := mustUser(t, st, "history-checkin@example.com")

	for _, date := range []int{5, 7, 6} {
		if _, _, err := st.SaveRecoveryCheckIn(ctx, sampleCheckIn(user.ID, day(2026, time.September, date))); err != nil {
			t.Fatalf("чек-ин %d сентября: %v", date, err)
		}
	}

	history, err := st.RecentRecoveryCheckIns(ctx, user.ID, 0)
	if err != nil {
		t.Fatalf("история: %v", err)
	}
	if len(history) != 3 {
		t.Fatalf("записей %d, ожидалось 3", len(history))
	}
	for i := 1; i < len(history); i++ {
		if !history[i-1].Date.After(history[i].Date) {
			t.Fatalf("порядок нарушен: %s стоит перед %s", history[i-1].DateKey(), history[i].DateKey())
		}
	}

	// Лимит отрезает от свежего конца, а не от старого.
	limited, err := st.RecentRecoveryCheckIns(ctx, user.ID, 2)
	if err != nil {
		t.Fatalf("история с лимитом: %v", err)
	}
	if len(limited) != 2 || limited[0].DateKey() != "2026-09-07" {
		t.Fatalf("лимит вернул %d записей, первая %s", len(limited), limited[0].DateKey())
	}
}

// Время суток в дате не должно расщеплять один день на два.
func testCheckInIgnoresTimeOfDay(t *testing.T, newStore Factory) {
	st := newStore(t)
	ctx := context.Background()
	user := mustUser(t, st, "midnight@example.com")

	morning := sampleCheckIn(user.ID, time.Date(2026, time.September, 7, 6, 30, 0, 0, time.UTC))
	if _, created, err := st.SaveRecoveryCheckIn(ctx, morning); err != nil || !created {
		t.Fatalf("утро: created=%v err=%v", created, err)
	}

	evening := sampleCheckIn(user.ID, time.Date(2026, time.September, 7, 23, 45, 0, 0, time.UTC))
	evening.Energy = 2
	if _, created, err := st.SaveRecoveryCheckIn(ctx, evening); err != nil || created {
		t.Fatalf("вечер того же дня: created=%v err=%v", created, err)
	}

	history, err := st.RecentRecoveryCheckIns(ctx, user.ID, 0)
	if err != nil {
		t.Fatalf("история: %v", err)
	}
	if len(history) != 1 {
		t.Fatalf("один день распался на %d записей", len(history))
	}
	if history[0].Energy != 2 {
		t.Fatalf("исправление не применилось: energy = %d", history[0].Energy)
	}
}
