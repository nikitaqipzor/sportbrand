// Package storetest is a conformance suite every Store implementation must
// pass. The in-memory store runs it on every `go test ./...`; the PostgreSQL
// store runs the very same suite when ATHLETICA_TEST_DATABASE_URL is set, so
// the two implementations cannot drift apart (audit finding H3).
package storetest

import (
	"context"
	"errors"
	"sync"
	"testing"
	"time"

	"athletica.ai/api/internal/ids"
	"athletica.ai/api/internal/store"
)

// Factory returns a fresh, empty Store for one subtest.
type Factory func(t *testing.T) store.Store

// Run executes the whole conformance suite against newStore.
func Run(t *testing.T, newStore Factory) {
	t.Helper()

	t.Run("EmailIsUniqueAndCaseInsensitive", func(t *testing.T) { testEmailUnique(t, newStore) })
	t.Run("UserLookups", func(t *testing.T) { testUserLookups(t, newStore) })
	t.Run("RefreshTokenLifecycle", func(t *testing.T) { testRefreshTokens(t, newStore) })
	t.Run("WorkoutOwnershipIsScoped", func(t *testing.T) { testWorkoutOwnership(t, newStore) })
	t.Run("SetWriteIsIdempotent", func(t *testing.T) { testIdempotentSet(t, newStore) })
	t.Run("MutationIdIsScopedToUser", func(t *testing.T) { testMutationScope(t, newStore) })
	t.Run("ForeignWorkoutIsRejected", func(t *testing.T) { testForeignWorkout(t, newStore) })
	t.Run("ListIsUserScoped", func(t *testing.T) { testListScope(t, newStore) })
	t.Run("ConcurrentReplayCreatesOneRow", func(t *testing.T) { testConcurrentReplay(t, newStore) })
	t.Run("ExpiredRefreshTokensAreSwept", func(t *testing.T) { testRefreshTokenSweep(t, newStore) })
	t.Run("StatusTransitionsAreAtomic", func(t *testing.T) { testStatusTransitions(t, newStore) })
	t.Run("WorkoutListingIsScopedFilteredAndPaged", func(t *testing.T) { testWorkoutListing(t, newStore) })
	t.Run("ProgressAggregatesAreScoped", func(t *testing.T) { testProgressAggregates(t, newStore) })

	// Домен «Профиль и цели».
	t.Run("ProfilePatchKeepsWhatItOmits", func(t *testing.T) { testProfilePatchKeepsWhatItOmits(t, newStore) })
	t.Run("ProfileRejectsImpossibleValues", func(t *testing.T) { testProfileRejectsImpossibleValues(t, newStore) })
	t.Run("ProfileIsUserScoped", func(t *testing.T) { testProfileIsUserScoped(t, newStore) })
	t.Run("GoalKeepsHistory", func(t *testing.T) { testGoalKeepsHistory(t, newStore) })
	t.Run("UnknownCodesAreRefused", func(t *testing.T) { testUnknownCodesAreRefused(t, newStore) })
	t.Run("SportsKeepTheirOrder", func(t *testing.T) { testSportsKeepTheirOrder(t, newStore) })
	t.Run("RestrictionIsClosedNotDeleted", func(t *testing.T) { testRestrictionIsClosedNotDeleted(t, newStore) })

	// Домен «Готовность и восстановление».
	t.Run("CheckInIsOnePerDay", func(t *testing.T) { testCheckInIsOnePerDay(t, newStore) })
	t.Run("CheckInRejectsImpossibleAnswers", func(t *testing.T) { testCheckInRejectsImpossibleAnswers(t, newStore) })
	t.Run("CheckInIsUserScoped", func(t *testing.T) { testCheckInIsUserScoped(t, newStore) })
	t.Run("CheckInHistoryIsNewestFirst", func(t *testing.T) { testCheckInHistoryIsNewestFirst(t, newStore) })
	t.Run("CheckInIgnoresTimeOfDay", func(t *testing.T) { testCheckInIgnoresTimeOfDay(t, newStore) })

	// Домен «План».
	t.Run("PlanKeepsOneActiveAndArchivesTheRest", func(t *testing.T) { testPlanKeepsOneActiveAndArchivesTheRest(t, newStore) })
	t.Run("PlanIsUserScoped", func(t *testing.T) { testPlanIsUserScoped(t, newStore) })
	t.Run("PlanDayIsReplacedWhole", func(t *testing.T) { testPlanDayIsReplacedWhole(t, newStore) })
	t.Run("PlanDayCanBeAdded", func(t *testing.T) { testPlanDayCanBeAdded(t, newStore) })
	t.Run("PlanRefusesImpossibleDays", func(t *testing.T) { testPlanRefusesImpossibleDays(t, newStore) })
	t.Run("PlanCannotNameAnUnknownExercise", func(t *testing.T) { testPlanCannotNameAnUnknownExercise(t, newStore) })
	t.Run("ArchivedPlanStaysReadableAsHistory", func(t *testing.T) { testArchivedPlanStaysReadableAsHistory(t, newStore) })

	// Домен «Другие виды спорта».
	t.Run("SportSessionIsIdempotent", func(t *testing.T) { testSportSessionIsIdempotent(t, newStore) })
	t.Run("SportSessionRejectsImpossibleValues", func(t *testing.T) { testSportSessionRejectsImpossibleValues(t, newStore) })
	t.Run("SportSessionNeedsAKnownSport", func(t *testing.T) { testSportSessionNeedsAKnownSport(t, newStore) })
	t.Run("SportSessionsAreUserScoped", func(t *testing.T) { testSportSessionsAreUserScoped(t, newStore) })
	t.Run("SportTotalsSumOnlyWhatWasStated", func(t *testing.T) { testSportTotalsSumOnlyWhatWasStated(t, newStore) })
	t.Run("SportSessionsFilterByDateAndSport", func(t *testing.T) { testSportSessionsFilterByDateAndSport(t, newStore) })
	t.Run("ShotAccuracyIsDerived", func(t *testing.T) { testShotAccuracyIsDerived(t, newStore) })

	// Домен «Питание».
	t.Run("MealEntryIsIdempotent", func(t *testing.T) { testMealEntryIsIdempotent(t, newStore) })
	t.Run("UnknownCaloriesAreNotZero", func(t *testing.T) { testUnknownCaloriesAreNotZero(t, newStore) })
	t.Run("MealsComeInTheOrderOfTheDay", func(t *testing.T) { testMealsComeInTheOrderOfTheDay(t, newStore) })
	t.Run("MealRejectsImpossibleValues", func(t *testing.T) { testMealRejectsImpossibleValues(t, newStore) })
	t.Run("MealIsDeletedOutright", func(t *testing.T) { testMealIsDeletedOutright(t, newStore) })
	t.Run("NutritionIsUserScoped", func(t *testing.T) { testNutritionIsUserScoped(t, newStore) })
	t.Run("WaterIsACounterNotAList", func(t *testing.T) { testWaterIsACounterNotAList(t, newStore) })

	// Удаление аккаунта. Самая важная группа: она читает каждый домен после
	// удаления, потому что «функция вернула nil» ничего не доказывает.
	t.Run("AccountDeletionLeavesNothing", func(t *testing.T) { testAccountDeletionLeavesNothing(t, newStore) })
	t.Run("AccountDeletionSparesEverybodyElse", func(t *testing.T) { testAccountDeletionSparesEverybodyElse(t, newStore) })
	t.Run("DeletedEmailCanRegisterAgain", func(t *testing.T) { testDeletedEmailCanRegisterAgain(t, newStore) })
	t.Run("DeletingTwiceIsHonest", func(t *testing.T) { testDeletingTwiceIsHonest(t, newStore) })

	// Correcting and removing a logged set, and naming a workout afterwards.
	t.Run("SetCorrectionIsIdempotent", func(t *testing.T) { testSetCorrectionIsIdempotent(t, newStore) })
	t.Run("ConcurrentCorrectionAppliesOnce", func(t *testing.T) { testConcurrentCorrectionAppliesOnce(t, newStore) })
	t.Run("SetDeletionIsSoftAndRepeatable", func(t *testing.T) { testSetDeletionIsSoftAndRepeatable(t, newStore) })
	t.Run("DeletedSetLeavesAggregates", func(t *testing.T) { testDeletedSetLeavesAggregates(t, newStore) })
	t.Run("CorrectedSetIsReflectedInAggregates", func(t *testing.T) { testCorrectedSetIsReflectedInAggregates(t, newStore) })
	t.Run("CorrectionsAreUserScoped", func(t *testing.T) { testCorrectionsAreUserScoped(t, newStore) })
	t.Run("MutationIdCannotBeRecycled", func(t *testing.T) { testMutationIdCannotBeRecycled(t, newStore) })
	t.Run("CorrectionStateRules", func(t *testing.T) { testCorrectionStateRules(t, newStore) })
	t.Run("SetNumbersSurviveADeletion", func(t *testing.T) { testSetNumbersSurviveADeletion(t, newStore) })
	t.Run("WorkoutRename", func(t *testing.T) { testWorkoutRename(t, newStore) })

	// The exercise reference book (Э3). Unlike everything above it, these rows
	// belong to nobody — but the guarantees are just as load-bearing, because a
	// renamed identifier would detach recorded sets from the exercise they were
	// performed with.
	t.Run("ExerciseSeedIsIdempotent", func(t *testing.T) { testExerciseSeedIsIdempotent(t, newStore) })
	t.Run("ExerciseRenameIsRefused", func(t *testing.T) { testExerciseRenameIsRefused(t, newStore) })
	t.Run("UnpublishedExercisesAreInvisible", func(t *testing.T) { testUnpublishedExercisesAreInvisible(t, newStore) })
	t.Run("ExerciseFilteringAndPaging", func(t *testing.T) { testExerciseFilteringAndPaging(t, newStore) })
	t.Run("ExerciseCodesExistInDictionaries", func(t *testing.T) { testExerciseCodesExistInDictionaries(t, newStore) })
	t.Run("ExerciseImportNeverDeletes", func(t *testing.T) { testExerciseImportNeverDeletes(t, newStore) })
}

func mustUser(t *testing.T, st store.Store, email string) store.User {
	t.Helper()
	user, err := st.CreateUser(context.Background(), store.User{
		ID:           ids.NewUUID(),
		Email:        email,
		PasswordHash: "$2a$04$notarealhashbutlongenoughvaluehere.................",
	})
	if err != nil {
		t.Fatalf("create user %s: %v", email, err)
	}
	return user
}

func mustWorkout(t *testing.T, st store.Store, userID string) store.Workout {
	t.Helper()
	workout, _, err := st.CreateWorkout(context.Background(), store.Workout{
		ID:     ids.NewUUID(),
		UserID: userID,
		Title:  "Push day",
		Status: "active",
	})
	if err != nil {
		t.Fatalf("create workout: %v", err)
	}
	return workout
}

func sampleSet(userID, workoutID, mutationID string) store.WorkoutSet {
	return store.WorkoutSet{
		ID:               ids.NewUUID(),
		UserID:           userID,
		WorkoutID:        workoutID,
		ExerciseID:       "lat-pulldown",
		SetNumber:        2,
		WeightKg:         62.5,
		Repetitions:      10,
		RIR:              2,
		ClientMutationID: mutationID,
	}
}

func testEmailUnique(t *testing.T, newStore Factory) {
	st := newStore(t)
	mustUser(t, st, "athlete@example.com")

	_, err := st.CreateUser(context.Background(), store.User{ID: ids.NewUUID(), Email: "ATHLETE@Example.com", PasswordHash: "x"})
	if !errors.Is(err, store.ErrEmailTaken) {
		t.Fatalf("err = %v, want ErrEmailTaken for a differently-cased duplicate", err)
	}
}

func testUserLookups(t *testing.T, newStore Factory) {
	st := newStore(t)
	ctx := context.Background()
	user := mustUser(t, st, "athlete@example.com")

	byEmail, err := st.UserByEmail(ctx, "  ATHLETE@example.com ")
	if err != nil || byEmail.ID != user.ID {
		t.Fatalf("UserByEmail = (%+v, %v)", byEmail, err)
	}
	byID, err := st.UserByID(ctx, user.ID)
	if err != nil || byID.Email != "athlete@example.com" {
		t.Fatalf("UserByID = (%+v, %v)", byID, err)
	}
	if _, err := st.UserByEmail(ctx, "nobody@example.com"); !errors.Is(err, store.ErrNotFound) {
		t.Fatalf("err = %v, want ErrNotFound", err)
	}
	if _, err := st.UserByID(ctx, ids.NewUUID()); !errors.Is(err, store.ErrNotFound) {
		t.Fatalf("err = %v, want ErrNotFound", err)
	}
}

func testRefreshTokens(t *testing.T, newStore Factory) {
	st := newStore(t)
	ctx := context.Background()
	user := mustUser(t, st, "athlete@example.com")

	now := time.Now().UTC()
	token := store.RefreshToken{
		ID:        ids.NewUUID(),
		UserID:    user.ID,
		TokenHash: "hash-1",
		IssuedAt:  now,
		ExpiresAt: now.Add(time.Hour),
	}
	if err := st.CreateRefreshToken(ctx, token); err != nil {
		t.Fatalf("create refresh token: %v", err)
	}

	loaded, err := st.RefreshTokenByHash(ctx, "hash-1")
	if err != nil {
		t.Fatalf("load refresh token: %v", err)
	}
	if !loaded.Active(now) {
		t.Fatal("a fresh token must be active")
	}

	if err := st.RevokeRefreshToken(ctx, token.ID, store.RevokeReasonLogout); err != nil {
		t.Fatalf("revoke: %v", err)
	}
	loaded, err = st.RefreshTokenByHash(ctx, "hash-1")
	if err != nil {
		t.Fatalf("reload: %v", err)
	}
	if loaded.RevokedAt == nil || loaded.Active(now) {
		t.Fatal("a revoked token must not be active")
	}
	// The reason must survive the round trip: auth.Refresh uses it to tell a
	// logged-out token (refuse) from a replayed rotation (revoke the family).
	if loaded.RevokedReason != store.RevokeReasonLogout {
		t.Fatalf("revoked reason = %q, want %q", loaded.RevokedReason, store.RevokeReasonLogout)
	}

	if _, err := st.RefreshTokenByHash(ctx, "unknown"); !errors.Is(err, store.ErrNotFound) {
		t.Fatalf("err = %v, want ErrNotFound", err)
	}

	second := store.RefreshToken{ID: ids.NewUUID(), UserID: user.ID, TokenHash: "hash-2", IssuedAt: now, ExpiresAt: now.Add(time.Hour)}
	if err := st.CreateRefreshToken(ctx, second); err != nil {
		t.Fatalf("create second token: %v", err)
	}
	if err := st.RevokeUserRefreshTokens(ctx, user.ID, store.RevokeReasonReuse); err != nil {
		t.Fatalf("revoke all: %v", err)
	}
	loaded, _ = st.RefreshTokenByHash(ctx, "hash-2")
	if loaded.RevokedAt == nil {
		t.Fatal("revoking the family must revoke every token of the user")
	}
	if loaded.RevokedReason != store.RevokeReasonReuse {
		t.Fatalf("family revocation reason = %q, want %q", loaded.RevokedReason, store.RevokeReasonReuse)
	}
}

func testWorkoutOwnership(t *testing.T, newStore Factory) {
	st := newStore(t)
	ctx := context.Background()
	owner := mustUser(t, st, "owner@example.com")
	intruder := mustUser(t, st, "intruder@example.com")
	workout := mustWorkout(t, st, owner.ID)

	if _, err := st.WorkoutForUser(ctx, owner.ID, workout.ID); err != nil {
		t.Fatalf("the owner must see their workout: %v", err)
	}
	if _, err := st.WorkoutForUser(ctx, intruder.ID, workout.ID); !errors.Is(err, store.ErrNotFound) {
		t.Fatalf("err = %v, want ErrNotFound so existence does not leak", err)
	}
	if _, err := st.WorkoutForUser(ctx, owner.ID, ids.NewUUID()); !errors.Is(err, store.ErrNotFound) {
		t.Fatalf("err = %v, want ErrNotFound", err)
	}
}

func testIdempotentSet(t *testing.T, newStore Factory) {
	st := newStore(t)
	ctx := context.Background()
	user := mustUser(t, st, "athlete@example.com")
	workout := mustWorkout(t, st, user.ID)

	first, created, err := st.InsertWorkoutSet(ctx, sampleSet(user.ID, workout.ID, "mutation-1"))
	if err != nil || !created {
		t.Fatalf("first insert = (%+v, %v, %v), want created", first, created, err)
	}

	replay := sampleSet(user.ID, workout.ID, "mutation-1")
	replay.Repetitions = 99 // even a changed payload must not create a row
	second, created, err := st.InsertWorkoutSet(ctx, replay)
	if err != nil {
		t.Fatalf("replay: %v", err)
	}
	if created {
		t.Fatal("a replayed clientMutationId must not create a second row")
	}
	if second.ID != first.ID || second.Repetitions != first.Repetitions {
		t.Fatalf("replay returned %+v, want the originally stored %+v", second, first)
	}

	sets, err := st.ListWorkoutSets(ctx, user.ID, workout.ID)
	if err != nil {
		t.Fatalf("list: %v", err)
	}
	if len(sets) != 1 {
		t.Fatalf("stored %d rows, want exactly 1", len(sets))
	}
}

func testMutationScope(t *testing.T, newStore Factory) {
	st := newStore(t)
	ctx := context.Background()
	alice := mustUser(t, st, "alice@example.com")
	bob := mustUser(t, st, "bob@example.com")
	aliceWorkout := mustWorkout(t, st, alice.ID)
	bobWorkout := mustWorkout(t, st, bob.ID)

	if _, created, err := st.InsertWorkoutSet(ctx, sampleSet(alice.ID, aliceWorkout.ID, "shared-id")); err != nil || !created {
		t.Fatalf("alice insert = (%v, %v)", created, err)
	}
	// The unique key is (user_id, client_mutation_id): the same mutation ID
	// from another user is a different row, not a duplicate.
	if _, created, err := st.InsertWorkoutSet(ctx, sampleSet(bob.ID, bobWorkout.ID, "shared-id")); err != nil || !created {
		t.Fatalf("bob insert = (%v, %v), want an independent row", created, err)
	}
}

func testForeignWorkout(t *testing.T, newStore Factory) {
	st := newStore(t)
	ctx := context.Background()
	owner := mustUser(t, st, "owner@example.com")
	intruder := mustUser(t, st, "intruder@example.com")
	workout := mustWorkout(t, st, owner.ID)

	_, _, err := st.InsertWorkoutSet(ctx, sampleSet(intruder.ID, workout.ID, "mutation-x"))
	if !errors.Is(err, store.ErrNotFound) {
		t.Fatalf("err = %v, want ErrNotFound when writing into somebody else's workout", err)
	}

	sets, err := st.ListWorkoutSets(ctx, owner.ID, workout.ID)
	if err != nil {
		t.Fatalf("list: %v", err)
	}
	if len(sets) != 0 {
		t.Fatalf("the foreign write leaked %d rows into the owner's workout", len(sets))
	}
}

func testListScope(t *testing.T, newStore Factory) {
	st := newStore(t)
	ctx := context.Background()
	alice := mustUser(t, st, "alice@example.com")
	bob := mustUser(t, st, "bob@example.com")
	aliceWorkout := mustWorkout(t, st, alice.ID)

	if _, _, err := st.InsertWorkoutSet(ctx, sampleSet(alice.ID, aliceWorkout.ID, "m1")); err != nil {
		t.Fatalf("insert: %v", err)
	}
	if _, err := st.ListWorkoutSets(ctx, bob.ID, aliceWorkout.ID); !errors.Is(err, store.ErrNotFound) {
		t.Fatalf("err = %v, want ErrNotFound when listing another user's workout", err)
	}
}

func testConcurrentReplay(t *testing.T, newStore Factory) {
	st := newStore(t)
	ctx := context.Background()
	user := mustUser(t, st, "athlete@example.com")
	workout := mustWorkout(t, st, user.ID)

	const attempts = 16
	var (
		wg      sync.WaitGroup
		mu      sync.Mutex
		created int
		failed  error
	)
	for range attempts {
		wg.Add(1)
		go func() {
			defer wg.Done()
			_, ok, err := st.InsertWorkoutSet(ctx, sampleSet(user.ID, workout.ID, "racy-mutation"))
			mu.Lock()
			defer mu.Unlock()
			if err != nil {
				failed = err
				return
			}
			if ok {
				created++
			}
		}()
	}
	wg.Wait()

	if failed != nil {
		t.Fatalf("concurrent insert failed: %v", failed)
	}
	if created != 1 {
		t.Fatalf("%d of %d concurrent replays were treated as new rows, want exactly 1", created, attempts)
	}
	sets, err := st.ListWorkoutSets(ctx, user.ID, workout.ID)
	if err != nil {
		t.Fatalf("list: %v", err)
	}
	if len(sets) != 1 {
		t.Fatalf("stored %d rows, want exactly 1", len(sets))
	}
}
