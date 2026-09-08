package postgres_test

import (
	"context"
	"fmt"
	neturl "net/url"
	"os"
	"strings"
	"testing"
	"time"

	"athletica.ai/api/internal/store"
	"athletica.ai/api/internal/store/postgres"
	"athletica.ai/api/internal/store/storetest"
	"athletica.ai/api/migrations"
)

// TestEmbeddedMigrationsArePaired needs no database: it guards the invariant
// that every migration ships both halves and that versions are ordered.
func TestEmbeddedMigrationsArePaired(t *testing.T) {
	loaded, err := postgres.LoadMigrations(migrations.FS)
	if err != nil {
		t.Fatalf("load migrations: %v", err)
	}
	if len(loaded) == 0 {
		t.Fatal("no migrations were embedded")
	}
	for i, m := range loaded {
		if strings.TrimSpace(m.Up) == "" || strings.TrimSpace(m.Down) == "" {
			t.Fatalf("migration %04d_%s is missing a half", m.Version, m.Name)
		}
		if i > 0 && loaded[i-1].Version >= m.Version {
			t.Fatalf("migrations are not strictly ordered: %d then %d", loaded[i-1].Version, m.Version)
		}
	}
	// The idempotency guarantee must live in SQL, not only in Go.
	if !strings.Contains(loaded[0].Up, "workout_sets_user_mutation_key") {
		t.Fatal("the unique index on (user_id, client_mutation_id) is missing from the schema")
	}
}

// TestPostgresStoreConformance runs the shared suite against a real database.
// Set ATHLETICA_TEST_DATABASE_URL to enable it, e.g.
//
//	ATHLETICA_TEST_DATABASE_URL=postgres://athletica:local-development-only@localhost:5432/athletica go test ./...
func TestPostgresStoreConformance(t *testing.T) {
	url := strings.TrimSpace(os.Getenv("ATHLETICA_TEST_DATABASE_URL"))
	if url == "" {
		t.Skip("ATHLETICA_TEST_DATABASE_URL is not set; skipping the PostgreSQL conformance suite")
	}

	ctx, cancel := context.WithTimeout(context.Background(), time.Minute)
	defer cancel()

	pg, err := postgres.Open(ctx, url)
	if err != nil {
		t.Fatalf("open: %v", err)
	}
	t.Cleanup(pg.Close)

	if _, err := postgres.MigrateUp(ctx, pg.Pool(), nil); err != nil {
		t.Fatalf("migrate up: %v", err)
	}

	storetest.Run(t, func(t *testing.T) store.Store {
		truncate(t, pg)
		return pg
	})
}

func truncate(t *testing.T, pg *postgres.Store) {
	t.Helper()
	// The catalogue tables are truncated too: they hold no user data, but a
	// conformance subtest must start from an empty reference book.
	const q = `TRUNCATE exercise_import, exercise_code_link, exercise, exercise_code,
	                    hydration_day, meal_entry, sport_session,
	                    plan_exercise, plan_day, training_plan,
	                    recovery_checkin, client_mutations, workout_sets, workouts,
	                    refresh_tokens, users
	           RESTART IDENTITY CASCADE`
	if _, err := pg.Pool().Exec(context.Background(), q); err != nil {
		t.Fatalf("truncate: %v", err)
	}
}

// TestProfileVocabularyIsSeededByMigrations guards the fix for a gap the live
// walk-through found: the sports and joints the onboarding offers used to come
// from the content import, so a narrow import left the sports screen with one
// option and the injuries screen with no joints at all — no knee, no shoulder.
//
// Product vocabulary must not depend on which exercises happened to be
// imported. The test therefore migrates a scratch database and reads the
// dictionaries with no import run at all.
func TestProfileVocabularyIsSeededByMigrations(t *testing.T) {
	url := strings.TrimSpace(os.Getenv("ATHLETICA_TEST_DATABASE_URL"))
	if url == "" {
		t.Skip("ATHLETICA_TEST_DATABASE_URL is not set; skipping the PostgreSQL vocabulary check")
	}

	ctx, cancel := context.WithTimeout(context.Background(), time.Minute)
	defer cancel()

	scratch, drop := scratchDatabase(ctx, t, url)
	defer drop()

	pg, err := postgres.Open(ctx, scratch)
	if err != nil {
		t.Fatalf("open scratch: %v", err)
	}
	t.Cleanup(pg.Close)
	if _, err := postgres.MigrateUp(ctx, pg.Pool(), nil); err != nil {
		t.Fatalf("migrate up: %v", err)
	}

	codes, err := pg.ExerciseCodes(ctx)
	if err != nil {
		t.Fatalf("exercise codes: %v", err)
	}
	byKind := map[string]map[string]bool{}
	for _, code := range codes {
		if byKind[code.Kind] == nil {
			byKind[code.Kind] = map[string]bool{}
		}
		byKind[code.Kind][code.Code] = true
	}

	// The four sports the product names, and the two joints people report first.
	required := map[string][]string{
		store.CodeSport:        {"strength", "swimming", "cycling", "basketball"},
		store.CodeJoint:        {"knee", "shoulder"},
		store.CodeTrainingGoal: {"get-stronger", "build-muscle"},
	}
	for kind, wanted := range required {
		for _, code := range wanted {
			if !byKind[kind][code] {
				t.Errorf("dictionary %q has no %q after migrations alone", kind, code)
			}
		}
	}
}

// scratchDatabase creates an empty database next to the test one and returns a
// URL for it plus a function that drops it. A vocabulary check cannot run in
// the conformance database: that one is truncated between subtests, which
// removes the very rows the migrations seeded.
func scratchDatabase(ctx context.Context, t *testing.T, adminURL string) (string, func()) {
	t.Helper()

	parsed, err := neturl.Parse(adminURL)
	if err != nil {
		t.Fatalf("parse database url: %v", err)
	}
	name := fmt.Sprintf("athletica_vocab_%d", time.Now().UnixNano())

	admin, err := postgres.Open(ctx, adminURL)
	if err != nil {
		t.Fatalf("open admin connection: %v", err)
	}
	defer admin.Close()
	if _, err := admin.Pool().Exec(ctx, `CREATE DATABASE "`+name+`"`); err != nil {
		t.Fatalf("create scratch database: %v", err)
	}

	scratch := *parsed
	scratch.Path = "/" + name
	return scratch.String(), func() {
		cleanup, cancel := context.WithTimeout(context.Background(), 30*time.Second)
		defer cancel()
		pool, err := postgres.Open(cleanup, adminURL)
		if err != nil {
			t.Logf("drop scratch database: %v", err)
			return
		}
		defer pool.Close()
		if _, err := pool.Pool().Exec(cleanup, `DROP DATABASE IF EXISTS "`+name+`" WITH (FORCE)`); err != nil {
			t.Logf("drop scratch database: %v", err)
		}
	}
}
