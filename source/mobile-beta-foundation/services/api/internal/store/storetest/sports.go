package storetest

import (
	"context"
	"errors"
	"testing"
	"time"

	"athletica.ai/api/internal/ids"
	"athletica.ai/api/internal/store"
)

// Тренировки вне зала. Хранилища обязаны сойтись в трёх вещах: повтор с тем же
// идентификатором не заводит вторую запись, невозможные значения не
// сохраняются вовсе, и сводка складывает только то, что действительно указано.

func sportDay() time.Time { return time.Date(2026, time.September, 7, 0, 0, 0, 0, time.UTC) }

func intPtr(value int) *int { return &value }

func swim(userID string, over func(*store.SportSession)) store.SportSession {
	session := store.SportSession{
		ID: ids.NewUUID(), UserID: userID, SportCode: "swimming", Date: sportDay(),
		DurationMin: 45, Effort: intPtr(6), DistanceM: intPtr(1500), PoolLengthM: intPtr(25),
	}
	if over != nil {
		over(&session)
	}
	return session
}

func testSportSessionIsIdempotent(t *testing.T, newStore Factory) {
	st := newStore(t)
	ctx := context.Background()
	seedProfileCodes(t, st)
	user := mustUser(t, st, "swim@example.com")

	session := swim(user.ID, nil)
	first, created, err := st.CreateSportSession(ctx, session)
	if err != nil || !created {
		t.Fatalf("первая запись: created=%v err=%v", created, err)
	}

	// Повтор запроса, ответа на который клиент не увидел: то же занятие, а не
	// второе. Записать заплыв у бортика без связи — обычное дело.
	repeat := session
	repeat.DurationMin = 999
	second, created, err := st.CreateSportSession(ctx, repeat)
	if err != nil {
		t.Fatalf("повтор: %v", err)
	}
	if created {
		t.Fatal("повтор завёл вторую запись")
	}
	if second.ID != first.ID || second.DurationMin != first.DurationMin {
		t.Fatalf("повтор изменил сохранённое: %+v", second)
	}

	list, err := st.ListSportSessions(ctx, user.ID, store.SportSessionFilter{})
	if err != nil {
		t.Fatalf("лента: %v", err)
	}
	if len(list) != 1 {
		t.Fatalf("записей %d, ожидалась одна", len(list))
	}
}

func testSportSessionRejectsImpossibleValues(t *testing.T, newStore Factory) {
	st := newStore(t)
	ctx := context.Background()
	seedProfileCodes(t, st)
	user := mustUser(t, st, "impossible-sport@example.com")

	cases := map[string]func(*store.SportSession){
		"нулевая длительность":      func(s *store.SportSession) { s.DurationMin = 0 },
		"длительность больше суток": func(s *store.SportSession) { s.DurationMin = 2000 },
		"тяжесть вне шкалы":         func(s *store.SportSession) { s.Effort = intPtr(11) },
		"отрицательная дистанция":   func(s *store.SportSession) { s.DistanceM = intPtr(-100) },
		"бассейн длиной в метр":     func(s *store.SportSession) { s.PoolLengthM = intPtr(1) },
		"попаданий больше попыток": func(s *store.SportSession) {
			s.ShotsMade, s.ShotsAttempted = intPtr(10), intPtr(3)
		},
		"попадания без попыток": func(s *store.SportSession) { s.ShotsMade = intPtr(3) },
	}
	for name, breakIt := range cases {
		if _, _, err := st.CreateSportSession(ctx, swim(user.ID, breakIt)); !errors.Is(err, store.ErrInvalidValue) {
			t.Errorf("%s: err = %v, ожидался ErrInvalidValue", name, err)
		}
	}

	list, err := st.ListSportSessions(ctx, user.ID, store.SportSessionFilter{})
	if err != nil {
		t.Fatalf("лента: %v", err)
	}
	if len(list) != 0 {
		t.Fatalf("после отказов сохранилось %d записей", len(list))
	}
}

func testSportSessionNeedsAKnownSport(t *testing.T, newStore Factory) {
	st := newStore(t)
	ctx := context.Background()
	seedProfileCodes(t, st)
	user := mustUser(t, st, "unknown-sport@example.com")

	_, _, err := st.CreateSportSession(ctx, swim(user.ID, func(s *store.SportSession) {
		s.SportCode = "quidditch"
	}))

	if !errors.Is(err, store.ErrUnknownCode) {
		t.Fatalf("err = %v, ожидался ErrUnknownCode", err)
	}
}

func testSportSessionsAreUserScoped(t *testing.T, newStore Factory) {
	st := newStore(t)
	ctx := context.Background()
	seedProfileCodes(t, st)
	mine := mustUser(t, st, "mine-sport@example.com")
	other := mustUser(t, st, "other-sport@example.com")

	session := swim(mine.ID, nil)
	if _, _, err := st.CreateSportSession(ctx, session); err != nil {
		t.Fatalf("запись: %v", err)
	}

	list, err := st.ListSportSessions(ctx, other.ID, store.SportSessionFilter{})
	if err != nil {
		t.Fatalf("чужая лента: %v", err)
	}
	if len(list) != 0 {
		t.Fatalf("в чужой ленте %d записей", len(list))
	}

	// Даже угадав идентификатор, о чужой записи узнать нельзя.
	stolen := session
	stolen.UserID = other.ID
	if _, _, err := st.CreateSportSession(ctx, stolen); !errors.Is(err, store.ErrNotFound) {
		t.Fatalf("чужой идентификатор: err = %v, ожидался ErrNotFound", err)
	}
}

func testSportTotalsSumOnlyWhatWasStated(t *testing.T, newStore Factory) {
	st := newStore(t)
	ctx := context.Background()
	seedProfileCodes(t, st)
	user := mustUser(t, st, "totals@example.com")

	// Два заплыва с дистанцией и один без неё: у человека не всегда есть
	// возможность её посчитать, и это не повод выдумывать число.
	for _, distance := range []*int{intPtr(1500), intPtr(1000), nil} {
		session := swim(user.ID, func(s *store.SportSession) { s.DistanceM = distance })
		if _, _, err := st.CreateSportSession(ctx, session); err != nil {
			t.Fatalf("заплыв: %v", err)
		}
	}
	strength := swim(user.ID, func(s *store.SportSession) {
		s.SportCode = "strength"
		s.DistanceM, s.PoolLengthM = nil, nil
		s.DurationMin = 60
	})
	if _, _, err := st.CreateSportSession(ctx, strength); err != nil {
		t.Fatalf("силовая: %v", err)
	}

	totals, err := st.SportTotals(ctx, user.ID, sportDay(), sportDay().AddDate(0, 0, 1))
	if err != nil {
		t.Fatalf("сводка: %v", err)
	}
	if len(totals) != 2 {
		t.Fatalf("видов спорта в сводке %d, ожидалось два: %+v", len(totals), totals)
	}

	byCode := map[string]store.SportTotal{}
	for _, total := range totals {
		byCode[total.SportCode] = total
	}
	swimming := byCode["swimming"]
	if swimming.Sessions != 3 {
		t.Fatalf("заплывов %d", swimming.Sessions)
	}
	if swimming.Minutes != 135 {
		t.Fatalf("минут %d, ожидалось 135", swimming.Minutes)
	}
	// Дистанция сложена только по тем занятиям, где она указана, и сводка
	// говорит, сколько их было: иначе средняя дистанция врала бы.
	if swimming.DistanceM != 2500 {
		t.Fatalf("дистанция %d, ожидалось 2500", swimming.DistanceM)
	}
	if swimming.WithDistance != 2 {
		t.Fatalf("занятий с дистанцией %d, ожидалось два", swimming.WithDistance)
	}
}

func testSportSessionsFilterByDateAndSport(t *testing.T, newStore Factory) {
	st := newStore(t)
	ctx := context.Background()
	seedProfileCodes(t, st)
	user := mustUser(t, st, "filter-sport@example.com")

	for _, offset := range []int{0, -1, -8} {
		session := swim(user.ID, func(s *store.SportSession) { s.Date = sportDay().AddDate(0, 0, offset) })
		if _, _, err := st.CreateSportSession(ctx, session); err != nil {
			t.Fatalf("заплыв %d: %v", offset, err)
		}
	}
	if _, _, err := st.CreateSportSession(ctx, swim(user.ID, func(s *store.SportSession) {
		s.SportCode = "strength"
		s.DistanceM, s.PoolLengthM = nil, nil
	})); err != nil {
		t.Fatalf("силовая: %v", err)
	}

	from := sportDay().AddDate(0, 0, -6)
	to := sportDay().AddDate(0, 0, 1)
	window, err := st.ListSportSessions(ctx, user.ID, store.SportSessionFilter{
		SportCode: "swimming", From: &from, To: &to,
	})
	if err != nil {
		t.Fatalf("лента: %v", err)
	}
	if len(window) != 2 {
		t.Fatalf("в окне %d заплывов, ожидалось два: %+v", len(window), window)
	}
	// Свежие сверху: лента читается сверху вниз.
	if window[0].Date.Before(window[1].Date) {
		t.Fatalf("порядок нарушен: %s перед %s",
			window[0].Date.Format("2006-01-02"), window[1].Date.Format("2006-01-02"))
	}
}

// Точность считается, а не хранится: два числа рядом и процент, выведенный из
// них, не могут разойтись, если процента нет.
func testShotAccuracyIsDerived(t *testing.T, newStore Factory) {
	st := newStore(t)
	ctx := context.Background()
	seedProfileCodes(t, st)
	user := mustUser(t, st, "shots@example.com")

	session := swim(user.ID, func(s *store.SportSession) {
		s.SportCode = "strength"
		s.DistanceM, s.PoolLengthM = nil, nil
		s.ShotsMade, s.ShotsAttempted = intPtr(7), intPtr(10)
	})
	saved, _, err := st.CreateSportSession(ctx, session)
	if err != nil {
		t.Fatalf("запись: %v", err)
	}

	accuracy, ok := saved.Accuracy()
	if !ok || accuracy != 0.7 {
		t.Fatalf("точность %v (%v), ожидалось 0.7", accuracy, ok)
	}

	// Занятие без бросков не имеет точности — и не притворяется, что она ноль.
	plain, _, err := st.CreateSportSession(ctx, swim(user.ID, nil))
	if err != nil {
		t.Fatalf("заплыв: %v", err)
	}
	if _, ok := plain.Accuracy(); ok {
		t.Fatal("у заплыва нашлась точность бросков")
	}
}
