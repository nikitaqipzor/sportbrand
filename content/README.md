# Canonical exercise content

`content/` is the source of truth for the exercise reference book. The 918
cards in `exercises/` are authored content; `catalog.json` and `index.json`
describe the publication and stable identity contract.

Run the content checks from `source/mobile-beta-foundation`:

```bash
pnpm content:validate
pnpm content:test
pnpm content:generate -- --generated-at 2026-09-08T00:00:00Z
```

The generator maps the authored cards to the API seed contract and writes
`source/mobile-beta-foundation/services/api/seed/exercises.generated.json`.
The generated file is committed because the Go binary embeds it; changing
content therefore requires regenerating the artifact and reviewing its diff.

The adapter deliberately preserves canonical `exercise_####` identifiers.
Media with source status `missing` is represented as API status `draft` until
an asset is available. No card is silently dropped: validation and the Go
import-contract test must continue to report all 918 records.
