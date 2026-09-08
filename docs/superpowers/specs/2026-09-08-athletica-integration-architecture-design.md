# Athletica Repository Integration and Architecture Design

## Goal

Safely объединить работу Claude и ветку `content/exercise-db` с `main`, затем привести репозиторий к понятной монорепозиторной архитектуре без потери истории и продуктовой логики.

## Current context

- `main` содержит базовый каркас веб-прототипа, мобильного монорепозитория, Go API и CI.
- `origin/claude/sportbrand-repo-setup-6pdyom` содержит 51 коммит поверх `main` и большую часть мобильного/API-среза.
- `origin/content/exercise-db` содержит каталог упражнений и словари, а также 2 собственных коммита; ветка расходится с `main`.
- На Windows два PNG в `product-materials` имеют двоеточие в имени. Они остаются в Git-истории, но не могут быть физически развернуты в текущую рабочую копию.

## Target architecture

```text
docs/                         product decisions, roadmap, ADRs
content/                      versioned exercise catalog and dictionaries
source/
  mobile-beta-foundation/
    apps/mobile/              Expo mobile client and route composition
    packages/domain/          shared domain types and pure rules
    packages/api-client/      typed HTTP client generated/aligned with OpenAPI
    services/api/             Go HTTP API, application services, stores
  web-prototype/              independent visual/product prototype
product-materials/            design briefs, audits, and visual references
```

### Boundaries

1. `content/` is the source of truth for exercise catalog data. The current branch format is a directory of exercise JSON blocks plus `catalog.json` and dictionaries; it is not assumed to already match the API seed wire format. Runtime API seed artifacts must be generated or validated from it, not maintained as unrelated copies.
2. `services/api/api/openapi.yaml` is the source of truth for the client/server boundary. Contract changes precede implementation changes.
3. `packages/domain/` contains shared types and deterministic rules that do not depend on Expo, HTTP, SQL, or UI.
4. Mobile features own user-facing orchestration and presentation. Routes remain thin; feature modules own state, wording, and use cases.
5. The Go API is organized by domain capability (`auth`, `profile`, `exercises`, `workouts`, `plans`, `readiness`, `nutrition`, `sports`) with transport, application, and persistence responsibilities kept separate where the existing code already supports the split.
6. `web-prototype` remains a reference surface and is not coupled to the mobile runtime until an explicit product task requires that.

## Integration strategy

The work is split into two gates so a large refactor cannot hide a broken merge.

### Gate A — integration baseline

1. Create an isolated worktree and branch `codex/integrate-claude-exercise-db` from current `main`.
2. Merge `origin/claude/sportbrand-repo-setup-6pdyom` with a merge commit, preserving its history.
3. Merge `origin/content/exercise-db` with a second merge commit.
4. Resolve conflicts by preserving working Claude application/API behavior, preserving the exercise catalog as canonical content, and manually composing shared documentation/configuration.
5. Prove ancestry with `git merge-base --is-ancestor` for both branch tips and record the merge commits.
6. Run existing checks without changing behavior. The baseline must either pass or stop; a failing check may only be accepted when an issue is recorded with the exact command, full error, cause, and owner.

### Gate B — architecture cleanup

Only after Gate A is green, make focused structural commits for content ownership, seed generation/validation, workspace documentation, and CI checks. Do not mix unrelated product behavior changes into these commits.

Keep all remote branches intact. Do not force-push or delete branches.

## Refactoring scope

The first refactor is structural and low-risk:

- add an explicit content adapter/generator that maps the versioned catalog blocks and dictionaries into the API import contract (`schemaVersion`, `contentVersion`, `dictionaries`, `exercises`);
- validate the adapter with fixture tests for required identifiers, dictionary codes, status fields, duplicates, deterministic output, and a golden file that round-trips through `ParseSeed`;
- emit the complete wire object expected by the importer: `schemaVersion: number`, `contentVersion: number`, `contentLocale: string`, `generatedAt: RFC3339 string`, `dictionaries: object<string, array<{code, nameRu, nameEn, sortOrder}>>`, and `exercises: array<object>`; each exercise object follows the seven-block `seedExercise` shape (`exerciseId`, identity, classification, technique, programming, safety, media, QA, and publication fields). Emit canonical JSON keys while retaining the importer's case/separator normalization for compatibility;
- keep the existing API importer as the validation boundary until the adapter produces the same contract; only then replace embedded starter data;
- keep the mobile `exercise-catalog.ts` list only as a small offline/bootstrap fallback. Its IDs must be validated against the canonical catalog when they overlap; it must never be presented as the authoritative catalog and must remain usable when the API is unavailable.
- remove duplicate data paths only when tests or generators prove equivalence;
- add/update repository and package READMEs explaining ownership and commands;
- align workspace scripts and CI entry points;
- add focused architecture/contract checks where an invariant is currently implicit.

It does not include a wholesale rewrite of screens, API semantics, database schema, or product behavior. Any behavior change discovered during conflict resolution is treated as a separate issue and documented.

## Data flow

```text
content/catalog + dictionaries
        │ validate/generate
        ▼
API seed/embed artifacts ──► Go API exercise service ──► OpenAPI HTTP boundary
                                                     │
                                                     ▼
                                         typed api-client ──► mobile feature modules
                                                                  │
                                                                  ▼
                                                  local/offline state and UI routes
```

The mobile client must not duplicate the canonical exercise dataset in route files. Offline behavior may cache server responses, but cache format and synchronization remain platform concerns.

## Verification strategy

Run checks in increasing scope:

1. Git status, merge-base, and conflict scan: `git diff --check`, `git diff --name-only --diff-filter=U` must be empty, and both `git merge-base --is-ancestor <tip> HEAD` commands must return exit code 0.
2. Content normalization/catalog validation and the adapter golden test: `cd source/mobile-beta-foundation && pnpm content:validate` and `pnpm content:test` (these scripts are added in Gate B and must fail on malformed IDs, duplicate IDs, invalid dictionary references, nondeterministic output, or `ParseSeed` rejection).
3. Mobile workspace: `cd source/mobile-beta-foundation && pnpm typecheck && pnpm test`.
4. Go API: `cd source/mobile-beta-foundation/services/api && go test ./... && go vet ./...`.
5. Web prototype: `cd source/web-prototype && npm run test`.
6. Repository foundation check: `cd source/mobile-beta-foundation && pnpm verify:foundation`.
7. CI configuration review: `.github/workflows/ci.yml` must invoke the same commands above; after the integration branch is pushed, its GitHub Actions run must be green before merging to `main`.

Required acceptance criteria:

- both requested branches are represented in the integration history;
- no unresolved conflicts remain;
- `content/` is present and documented as canonical;
- mobile, API, and web verification commands complete successfully; if a command fails, the work stops until the failure is fixed or an issue is explicitly created with the exact command, output, cause, and owner;
- `git merge-base --is-ancestor <claude-tip> HEAD` and `git merge-base --is-ancestor <content-tip> HEAD` both return success;
- `git status` is clean before handoff;
- no remote branch is deleted or force-updated.

## Risks and mitigations

- **Large merge surface:** merge in two explicit commits and inspect conflicts by domain.
- **Duplicate exercise data:** compare schemas and add validation before deleting copies.
- **Windows-invalid filenames:** rename the two PNGs containing `:` in the integration result to cross-platform-safe names while preserving their blobs and documenting the rename. The original remote branches remain untouched.
- **Toolchain drift:** use repository-pinned Node/pnpm versions and run Go checks from `services/api`.
- **Over-refactoring:** limit the first pass to boundaries, documentation, scripts, and proven duplication.

## Out of scope

- changing the GitHub default branch or branch protection;
- deleting Claude/content branches;
- rewriting commit history;
- implementing new product features unrelated to integration and architecture;
- production deployment or database migration execution.
