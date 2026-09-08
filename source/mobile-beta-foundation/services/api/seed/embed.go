// Package seed embeds the generated exercise catalogue and the legacy starter
// fixture used by focused API tests.
package seed

import _ "embed"

// CatalogExercises is the canonical generated import file for the reference
// catalogue in content/.
//
//go:embed exercises.generated.json
var CatalogExercises []byte

// CatalogSource names the canonical embedded catalogue in import records.
const CatalogSource = "embedded:seed/exercises.generated.json"

// StarterExercises is the legacy twenty-exercise fixture used by focused API
// tests. It remains a normal import file so the parser and store contract can
// be tested without loading the full catalogue.
//
//go:embed exercises.starter.json
var StarterExercises []byte

// StarterSource names the embedded file in import records and log lines.
const StarterSource = "embedded:seed/exercises.starter.json"
