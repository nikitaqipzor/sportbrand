package store_test

import (
	"io/fs"
	"regexp"
	"strconv"
	"strings"
	"testing"

	"athletica.ai/api/internal/store"
	"athletica.ai/api/migrations"
)

// One vocabulary, two representations: SQL for PostgreSQL, a Go slice for the
// in-memory driver. This test is what keeps them from drifting — a code added
// to one and forgotten in the other means a server asks different onboarding
// questions depending on how it was started.
var codeRow = regexp.MustCompile(`\(\s*'([^']*)',\s*'([^']*)',\s*'([^']*)',\s*'([^']*)',\s*(\d+)\s*\)`)

func TestProductVocabularyMatchesMigrations(t *testing.T) {
	seeded := map[store.CodeKey]store.ExerciseCode{}

	entries, err := fs.Glob(migrations.FS, "*.up.sql")
	if err != nil {
		t.Fatalf("glob migrations: %v", err)
	}
	for _, name := range entries {
		raw, err := fs.ReadFile(migrations.FS, name)
		if err != nil {
			t.Fatalf("read %s: %v", name, err)
		}
		// Only the INSERT statements into exercise_code interest us; a schema
		// change elsewhere must not be mistaken for vocabulary.
		for _, statement := range strings.Split(string(raw), ";") {
			if !strings.Contains(statement, "INSERT INTO exercise_code") {
				continue
			}
			for _, match := range codeRow.FindAllStringSubmatch(statement, -1) {
				order, err := strconv.Atoi(match[5])
				if err != nil {
					t.Fatalf("%s: sort order %q is not a number", name, match[5])
				}
				code := store.ExerciseCode{
					Kind: match[1], Code: match[2], NameRu: match[3], NameEn: match[4], SortOrder: order,
				}
				seeded[store.CodeKey{Kind: code.Kind, Code: code.Code}] = code
			}
		}
	}

	if len(seeded) == 0 {
		t.Fatal("no vocabulary was found in the migrations at all")
	}

	inGo := map[store.CodeKey]store.ExerciseCode{}
	for _, code := range store.ProductVocabulary {
		key := store.CodeKey{Kind: code.Kind, Code: code.Code}
		if _, duplicate := inGo[key]; duplicate {
			t.Errorf("ProductVocabulary lists %s/%s twice", code.Kind, code.Code)
		}
		inGo[key] = code
	}

	for key, want := range seeded {
		got, present := inGo[key]
		if !present {
			t.Errorf("migrations seed %s/%s but ProductVocabulary does not", key.Kind, key.Code)
			continue
		}
		if got != want {
			t.Errorf("%s/%s differs: migrations %+v, Go %+v", key.Kind, key.Code, want, got)
		}
	}
	for key := range inGo {
		if _, present := seeded[key]; !present {
			t.Errorf("ProductVocabulary lists %s/%s but no migration seeds it", key.Kind, key.Code)
		}
	}
}
