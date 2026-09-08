package exercises

import (
	"context"
	"os"
	"path/filepath"
	"testing"

	"athletica.ai/api/internal/store"
	"athletica.ai/api/internal/store/memory"
	"athletica.ai/api/seed"
)

func TestGeneratedCatalogMatchesSeedImportContract(t *testing.T) {
	raw, err := os.ReadFile(filepath.Join("..", "..", "seed", "exercises.generated.json"))
	if err != nil {
		t.Fatalf("read generated catalog: %v", err)
	}

	seed, err := ParseSeed("exercises.generated.json", raw)
	if err != nil {
		t.Fatalf("generated catalog must satisfy the API importer: %v", err)
	}
	if len(seed.Exercises) != 918 {
		t.Fatalf("expected 918 exercises, got %d", len(seed.Exercises))
	}
	if seed.Exercises[0].ID != "exercise_0001" {
		t.Fatalf("first exercise ID changed: %q", seed.Exercises[0].ID)
	}
}

func TestEmbeddedCatalogUsesGeneratedArtifact(t *testing.T) {
	parsed, err := ParseSeed(seed.CatalogSource, seed.CatalogExercises)
	if err != nil {
		t.Fatalf("embedded catalog must satisfy the API importer: %v", err)
	}
	if len(parsed.Exercises) != 918 {
		t.Fatalf("expected embedded catalog to contain 918 exercises, got %d", len(parsed.Exercises))
	}
}

func TestGeneratedSeedExerciseIsVisibleToPublishedQueries(t *testing.T) {
	raw, err := os.ReadFile(filepath.Join("..", "..", "seed", "exercises.generated.json"))
	if err != nil {
		t.Fatalf("read generated catalog: %v", err)
	}
	parsed, err := ParseSeed("exercises.generated.json", raw)
	if err != nil {
		t.Fatalf("parse generated seed: %v", err)
	}

	st := memory.New()
	if _, err := st.SeedExercises(context.Background(), parsed); err != nil {
		t.Fatalf("import generated seed: %v", err)
	}

	rows, err := st.ListExercises(context.Background(), store.ExerciseFilter{Limit: 1000})
	if err != nil {
		t.Fatalf("list published exercises: %v", err)
	}
	var exercise *store.Exercise
	for i := range rows {
		if rows[i].ID == "exercise_0001" {
			exercise = &rows[i]
			break
		}
	}
	if exercise == nil {
		t.Fatalf("published query returned %d rows without exercise_0001", len(rows))
	}
	if exercise.PublicationStatus != store.PublicationPublished {
		t.Fatalf("publication status = %q, want published", exercise.PublicationStatus)
	}
	if exercise.ReviewStatus != store.ReviewDraft || exercise.MediaStatus != store.MediaDraft {
		t.Fatalf("review/media statuses = %q/%q, want draft/draft", exercise.ReviewStatus, exercise.MediaStatus)
	}
}
