package exercises

import (
	"os"
	"path/filepath"
	"testing"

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
