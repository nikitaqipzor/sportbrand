package storetest

import (
	"context"
	"errors"
	"testing"
	"time"

	"athletica.ai/api/internal/ids"
	"athletica.ai/api/internal/store"
)

// Домен «Профиль и цели» — самые чувствительные строки продукта, и правила у
// них жёстче остальных: чужой профиль неотличим от несуществующего, частичное
// обновление не стирает того, о чём молчит, цель ведёт историю, а ограничение
// закрывается, но не удаляется.

// seedProfileCodes добавляет словари, которые нужны профилю: вид спорта,
// часть тела и цель тренировок.
func seedProfileCodes(t *testing.T, st store.Store) {
	t.Helper()
	codes := append(seedDictionaries(),
		store.ExerciseCode{Kind: store.CodeJoint, Code: "knee", NameRu: "Колено", SortOrder: 1},
		store.ExerciseCode{Kind: store.CodeJoint, Code: "shoulder", NameRu: "Плечо", SortOrder: 2},
		store.ExerciseCode{Kind: store.CodeTrainingGoal, Code: "get-stronger", NameRu: "Стать сильнее", SortOrder: 1},
		store.ExerciseCode{Kind: store.CodeTrainingGoal, Code: "build-muscle", NameRu: "Набрать массу", SortOrder: 2},
	)
	// FileSHA256 обязателен: PostgreSQL держит его CHECK-ограничением, и импорт
	// без контрольной суммы файла туда не приземлится.
	if _, err := st.SeedExercises(context.Background(), store.ExerciseSeed{
		SchemaVersion: 1, ContentVersion: 1, ContentLocale: "ru-RU",
		FileSHA256: hashOf("storetest-profile"), Codes: codes,
	}); err != nil {
		t.Fatalf("seed dictionaries: %v", err)
	}
}

// testProfilePatchKeepsWhatItOmits: тело PATCH, не упомянувшее вес, не имеет
// права его стереть. Это и есть смысл частичного обновления.
func testProfilePatchKeepsWhatItOmits(t *testing.T, newStore Factory) {
	st := newStore(t)
	ctx := context.Background()
	user := mustUser(t, st, "athlete@example.com")

	if _, err := st.UpdateProfile(ctx, user.ID, store.ProfilePatch{
		DisplayName: store.SetField("Никита"),
		HeightCm:    store.SetField(182.0),
		WeightKg:    store.SetField(84.5),
	}); err != nil {
		t.Fatalf("first patch: %v", err)
	}

	after, err := st.UpdateProfile(ctx, user.ID, store.ProfilePatch{DisplayName: store.SetField("Ник")})
	if err != nil {
		t.Fatalf("second patch: %v", err)
	}

	if after.DisplayName != "Ник" {
		t.Fatalf("display name %q, want the new one", after.DisplayName)
	}
	if after.HeightCm == nil || *after.HeightCm != 182.0 {
		t.Fatal("a patch that says nothing about height must not erase it")
	}
	if after.WeightKg == nil || *after.WeightKg != 84.5 {
		t.Fatal("a patch that says nothing about weight must not erase it")
	}

	// А явная очистка — стирает: это другой случай, и различать их обязательно.
	cleared, err := st.UpdateProfile(ctx, user.ID, store.ProfilePatch{WeightKg: store.ClearField[float64]()})
	if err != nil {
		t.Fatalf("clearing patch: %v", err)
	}
	if cleared.WeightKg != nil {
		t.Fatal("an explicit clear must remove the value")
	}
	if cleared.HeightCm == nil {
		t.Fatal("clearing weight must not touch height")
	}
}

// testProfileRejectsImpossibleValues: границы держит хранилище, а не только
// экран. Рост в 3 метра не должен доехать до строки.
func testProfileRejectsImpossibleValues(t *testing.T, newStore Factory) {
	st := newStore(t)
	ctx := context.Background()
	user := mustUser(t, st, "athlete@example.com")

	cases := map[string]store.ProfilePatch{
		"height too small": {HeightCm: store.SetField(10.0)},
		"height too large": {HeightCm: store.SetField(300.0)},
		"weight too small": {WeightKg: store.SetField(1.0)},
		"weight too large": {WeightKg: store.SetField(900.0)},
		"unknown sex":      {Sex: store.SetField("yes")},
		"unknown units":    {Units: store.SetField("stones")},
	}
	for name, patch := range cases {
		if _, err := st.UpdateProfile(ctx, user.ID, patch); !errors.Is(err, store.ErrInvalidValue) {
			t.Fatalf("%s: err %v, want ErrInvalidValue", name, err)
		}
	}

	// Ни одна отклонённая правка не должна была ничего записать.
	if _, err := st.Profile(ctx, user.ID); !errors.Is(err, store.ErrNotFound) {
		t.Fatalf("profile after rejected patches: %v, want ErrNotFound", err)
	}
}

// testProfileIsUserScoped: чужой профиль отвечает тем же, что и никогда не
// существовавший.
func testProfileIsUserScoped(t *testing.T, newStore Factory) {
	st := newStore(t)
	ctx := context.Background()
	owner := mustUser(t, st, "owner@example.com")
	stranger := mustUser(t, st, "stranger@example.com")

	if _, err := st.UpdateProfile(ctx, owner.ID, store.ProfilePatch{DisplayName: store.SetField("Никита")}); err != nil {
		t.Fatalf("owner patch: %v", err)
	}

	foreign := profileErr(ctx, st, stranger.ID)
	missing := profileErr(ctx, st, ids.NewUUID())
	if foreign != missing {
		t.Fatalf("foreign profile %q, missing profile %q — they must be indistinguishable", foreign, missing)
	}
}

// profileErr — текст ошибки чтения профиля: сравниваем именно его, потому что
// «чужой» и «несуществующий» обязаны быть неотличимы для вызывающего.
func profileErr(ctx context.Context, st store.Store, userID string) string {
	if _, err := st.Profile(ctx, userID); err != nil {
		return err.Error()
	}
	return "<no error>"
}

// testGoalKeepsHistory: смена цели закрывает прошлую, а не затирает её.
func testGoalKeepsHistory(t *testing.T, newStore Factory) {
	st := newStore(t)
	ctx := context.Background()
	seedProfileCodes(t, st)
	user := mustUser(t, st, "athlete@example.com")

	first, changed, err := st.SetUserGoal(ctx, user.ID, "get-stronger", time.Now().UTC().Add(-48*time.Hour))
	if err != nil || !changed {
		t.Fatalf("first goal: (%+v, %v, %v)", first, changed, err)
	}

	// Та же цель ещё раз — цель не менялась, второй строки быть не должно.
	again, changed, err := st.SetUserGoal(ctx, user.ID, "get-stronger", time.Now().UTC())
	if err != nil {
		t.Fatalf("repeat goal: %v", err)
	}
	if changed {
		t.Fatal("re-stating the same goal is not a change and must not open a second row")
	}
	if again.ID != first.ID {
		t.Fatal("re-stating the same goal must return the row already in force")
	}

	second, changed, err := st.SetUserGoal(ctx, user.ID, "build-muscle", time.Now().UTC())
	if err != nil || !changed {
		t.Fatalf("second goal: (%+v, %v, %v)", second, changed, err)
	}

	current, err := st.CurrentUserGoal(ctx, user.ID)
	if err != nil {
		t.Fatalf("current goal: %v", err)
	}
	if current.Code != "build-muscle" || !current.InForce() {
		t.Fatalf("current goal %+v, want build-muscle in force", current)
	}

	history, err := st.UserGoalHistory(ctx, user.ID, 0)
	if err != nil {
		t.Fatalf("history: %v", err)
	}
	if len(history) != 2 {
		t.Fatalf("history has %d rows, want 2 — the previous goal must survive the change", len(history))
	}
	for _, goal := range history {
		if goal.Code == "get-stronger" && goal.InForce() {
			t.Fatal("the superseded goal must be closed, not left in force")
		}
	}
}

// testUnknownCodesAreRefused: код, которого нет в справочнике, не записывается
// ни как цель, ни как вид спорта, ни как часть тела.
func testUnknownCodesAreRefused(t *testing.T, newStore Factory) {
	st := newStore(t)
	ctx := context.Background()
	seedProfileCodes(t, st)
	user := mustUser(t, st, "athlete@example.com")

	if _, _, err := st.SetUserGoal(ctx, user.ID, "become-a-bird", time.Now().UTC()); !errors.Is(err, store.ErrUnknownCode) {
		t.Fatalf("unknown goal: %v, want ErrUnknownCode", err)
	}
	if _, err := st.ReplaceUserSports(ctx, user.ID,
		[]store.UserSport{{UserID: user.ID, Code: "quidditch", Priority: 1}}, time.Now().UTC()); !errors.Is(err, store.ErrUnknownCode) {
		t.Fatalf("unknown sport: %v, want ErrUnknownCode", err)
	}
	if _, err := st.AddUserRestriction(ctx, store.UserRestriction{
		UserID: user.ID, BodyKind: store.CodeJoint, BodyCode: "tail", Severity: 3,
	}); !errors.Is(err, store.ErrUnknownCode) {
		t.Fatalf("unknown body code: %v, want ErrUnknownCode", err)
	}
}

// testSportsKeepTheirOrder: список видов спорта упорядочен, и два вида не могут
// делить один ранг.
func testSportsKeepTheirOrder(t *testing.T, newStore Factory) {
	st := newStore(t)
	ctx := context.Background()
	seedProfileCodes(t, st)
	user := mustUser(t, st, "athlete@example.com")
	at := time.Now().UTC()

	stored, err := st.ReplaceUserSports(ctx, user.ID, []store.UserSport{
		{UserID: user.ID, Code: "swimming", Priority: 2},
		{UserID: user.ID, Code: "strength", Priority: 1},
	}, at)
	if err != nil {
		t.Fatalf("replace sports: %v", err)
	}
	if len(stored) != 2 || stored[0].Code != "strength" {
		t.Fatalf("sports %+v, want strength first", stored)
	}

	// Один ранг на два вида — это не список.
	if _, err := st.ReplaceUserSports(ctx, user.ID, []store.UserSport{
		{UserID: user.ID, Code: "strength", Priority: 1},
		{UserID: user.ID, Code: "swimming", Priority: 1},
	}, at); !errors.Is(err, store.ErrInvalidValue) {
		t.Fatalf("duplicate priority: %v, want ErrInvalidValue", err)
	}

	// Отклонённая замена не должна была снести прошлый список.
	after, err := st.UserSports(ctx, user.ID)
	if err != nil {
		t.Fatalf("sports after rejected replace: %v", err)
	}
	if len(after) != 2 {
		t.Fatalf("sports %+v — a rejected replace must leave the list intact", after)
	}
}

// testRestrictionIsClosedNotDeleted: заживший сустав закрывают, а строку
// сохраняют — план прошлого месяца строился с её учётом.
func testRestrictionIsClosedNotDeleted(t *testing.T, newStore Factory) {
	st := newStore(t)
	ctx := context.Background()
	seedProfileCodes(t, st)
	owner := mustUser(t, st, "owner@example.com")
	stranger := mustUser(t, st, "stranger@example.com")

	added, err := st.AddUserRestriction(ctx, store.UserRestriction{
		UserID: owner.ID, BodyKind: store.CodeJoint, BodyCode: "shoulder",
		Side: store.SideLeft, Severity: 3, Note: "тянет после жима",
	})
	if err != nil {
		t.Fatalf("add restriction: %v", err)
	}
	if !added.Active() {
		t.Fatal("a new restriction is active")
	}

	closed, err := st.UpdateUserRestriction(ctx, store.RestrictionPatch{
		UserID: owner.ID, ID: added.ID, Active: store.SetField(false), At: time.Now().UTC(),
	})
	if err != nil {
		t.Fatalf("close restriction: %v", err)
	}
	if closed.Active() || closed.ResolvedAt == nil {
		t.Fatal("closing must set resolvedAt")
	}

	all, err := st.UserRestrictions(ctx, owner.ID)
	if err != nil {
		t.Fatalf("list restrictions: %v", err)
	}
	if len(all) != 1 {
		t.Fatalf("restrictions %+v — closing must not delete the row", all)
	}

	// Чужое ограничение нельзя ни прочитать, ни поправить.
	foreign, err := st.UserRestrictions(ctx, stranger.ID)
	if err != nil {
		t.Fatalf("stranger restrictions: %v", err)
	}
	if len(foreign) != 0 {
		t.Fatalf("stranger sees %d restrictions, want 0", len(foreign))
	}
	if _, err := st.UpdateUserRestriction(ctx, store.RestrictionPatch{
		UserID: stranger.ID, ID: added.ID, Severity: store.SetField(1), At: time.Now().UTC(),
	}); !errors.Is(err, store.ErrNotFound) {
		t.Fatalf("foreign update: %v, want ErrNotFound", err)
	}

	// Тяжесть вне шкалы 1–5 — не тяжесть.
	if _, err := st.UpdateUserRestriction(ctx, store.RestrictionPatch{
		UserID: owner.ID, ID: added.ID, Severity: store.SetField(9), At: time.Now().UTC(),
	}); !errors.Is(err, store.ErrInvalidValue) {
		t.Fatalf("severity out of range: %v, want ErrInvalidValue", err)
	}
}
