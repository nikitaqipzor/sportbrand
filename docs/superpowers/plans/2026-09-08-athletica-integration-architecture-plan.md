# Athletica Integration and Architecture Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Merge the Claude and exercise catalog branches, then establish clear ownership between content, API, domain, and clients without changing product behavior unnecessarily.

**Architecture:** First create a tested integration baseline containing both branch histories. Then make focused structural changes: cross-platform media names, canonical `content/` ownership, a deterministic content-to-API seed adapter, and documentation/CI alignment. The mobile fallback catalog remains a non-authoritative offline/bootstrap fallback.

**Tech Stack:** Git, Windows PowerShell, pnpm 10, TypeScript/Expo, Go, PostgreSQL migrations, OpenAPI, JSON catalog data, npm/Vite web prototype.

---

## Task 1: Prepare isolated integration workspace

**Files:**
- Create: `codex/integrate-claude-exercise-db` branch/worktree (no source files yet)

- [ ] **Step 1: Verify the starting repository state**

Run: `git status --short --branch`
Expected: clean `main`, with the architecture-spec commit present and no unresolved index entries.

- [ ] **Step 2: Create an isolated worktree**

Use the repository's ignored `.worktrees/` directory if available; otherwise use a dedicated global worktree directory. Because Windows cannot materialize the two `product-materials` paths containing `:`, create the worktree with checkout disabled or a sparse checkout that excludes those paths.

Run: `git worktree add --no-checkout <worktree-path> -b codex/integrate-claude-exercise-db main`

- [ ] **Step 3: Configure the worktree for cross-platform paths**

In the worktree, set `core.protectNTFS=false`, initialize sparse checkout, and materialize valid baseline paths before installing dependencies:

```powershell
git sparse-checkout init --no-cone
git sparse-checkout set --no-cone '/.github/' '/.gitignore' '/README.md' '/docs/' '/source/' '/content/'
git checkout main -- .github .gitignore README.md docs source content
```

Verify the worktree is attached to the intended branch. Install dependencies before any test with `pnpm install --frozen-lockfile` in `source/mobile-beta-foundation` and `npm ci` in `source/web-prototype`; rerun these after the merge if lockfiles changed.

Run: `git branch --show-current && git worktree list`

- [ ] **Step 4: Commit no source changes yet**

The first implementation commit must be the merge baseline, not setup noise.

## Task 2: Merge Claude branch and preserve its history

**Files:**
- Modify: merge result across `.github/`, `docs/`, and `source/`

- [ ] **Step 1: Merge the Claude branch without fast-forwarding**

Run: `git merge --no-ff --no-commit origin/claude/sportbrand-repo-setup-6pdyom`
Expected: conflicts, if any, are visible before the commit.

- [ ] **Step 2: Resolve conflicts by ownership**

Keep Claude's mobile/API implementation. Preserve `main`'s repository-level decisions where Claude only changed stale documentation. Do not resolve catalog conflicts by silently deleting data.

- [ ] **Step 3: Handle invalid product-material filenames**

Do not use ordinary Windows checkout for the invalid paths. Identify each path, file mode, and blob with `git ls-tree -r --format='%(objectmode) %(objectname) %(path)' <merge-head> -- product-materials`; read the blob with `git cat-file blob <blob-sha>`, write it to a safe filename, hash the safe file with `git hash-object -w`, add it with `git update-index --add --cacheinfo <mode>,<new-blob>,<safe-path>`, then remove only the invalid index entry with `git update-index --force-remove -- <invalid-path>`. Update references and document the two renames. Do not delete the original remote branches or force-update them.

- [ ] **Step 4: Verify the merge index**

Run: `git diff --name-only --diff-filter=U`
Expected: no output.

- [ ] **Step 5: Run focused baseline checks before committing**

Run from the merged worktree:

```powershell
cd source/mobile-beta-foundation
pnpm verify:foundation
if ($LASTEXITCODE -ne 0) { exit 1 }
pnpm typecheck
if ($LASTEXITCODE -ne 0) { exit 1 }
pnpm test
if ($LASTEXITCODE -ne 0) { exit 1 }
cd services/api
go test ./...
if ($LASTEXITCODE -ne 0) { exit 1 }
go vet ./...
if ($LASTEXITCODE -ne 0) { exit 1 }
go build ./...
if ($LASTEXITCODE -ne 0) { exit 1 }
```

Before each merge commit, run `git diff --cached --name-status` and `git diff --cached --diff-filter=D --name-status`; inspect and document every deletion. Only the two explicitly documented invalid-path removals may be accepted without a source-level replacement; any other deletion requires a conflict-resolution note before committing.

- [ ] **Step 6: Commit the Claude merge**

Run: `git add -A; git commit -m "merge: integrate Claude mobile and API work"`

## Task 3: Merge exercise catalog branch

**Files:**
- Create: `content/catalog.json`
- Create: `content/dictionaries/*.json`
- Create: `content/exercises/*.json`
- Modify: shared `README.md`, `docs/`, and any conflicting source files

- [ ] **Step 1: Merge the content branch without fast-forwarding**

Run: `git merge --no-ff --no-commit origin/content/exercise-db`

- [ ] **Step 2: Resolve shared-file conflicts deliberately**

Keep the catalog files and dictionary data from `content/exercise-db`. Compose README and docs so they describe the merged mobile/API state. Keep Claude's runtime behavior until the adapter is proven.

- [ ] **Step 3: Check for unresolved paths and duplicate content locations**

Run each command separately and stop on non-zero:

```powershell
git diff --name-only --diff-filter=U
if ($LASTEXITCODE -ne 0) { exit 1 }
git ls-files | Select-String 'exercise.*(json|ts)'
```
Expected: no unmerged paths; duplicate locations are recorded for Task 5 rather than deleted prematurely.

If the content merge reintroduces invalid PNG paths, repeat the index-safe rename procedure from Task 2 and verify with `git ls-tree -r --name-only HEAD product-materials | Select-String ':'` that the resulting tree contains no colon paths.

- [ ] **Step 4: Commit the catalog merge**

Run: `git add -A; git commit -m "merge: integrate exercise catalog"`

## Task 4: Establish Gate A integration baseline

**Files:**
- Modify: `.github/workflows/ci.yml` only to include `codex/**` in the existing baseline branch trigger; content checks are added only in Task 5
- Create: `docs/superpowers/integration-baseline.md`

- [ ] **Step 1: Prove both branch tips are ancestors**

Run:

```powershell
git merge-base --is-ancestor origin/claude/sportbrand-repo-setup-6pdyom HEAD
git merge-base --is-ancestor origin/content/exercise-db HEAD
```

Expected: both commands exit 0.

Use explicit PowerShell fail-fast blocks for each command; a non-zero `$LASTEXITCODE` stops the gate.

- [ ] **Step 2: Run all existing checks**

Run:

```powershell
cd source/mobile-beta-foundation
pnpm verify:foundation
if ($LASTEXITCODE -ne 0) { exit 1 }
pnpm typecheck
if ($LASTEXITCODE -ne 0) { exit 1 }
pnpm test
if ($LASTEXITCODE -ne 0) { exit 1 }
cd services/api
go test ./...
if ($LASTEXITCODE -ne 0) { exit 1 }
go vet ./...
if ($LASTEXITCODE -ne 0) { exit 1 }
go build ./...
if ($LASTEXITCODE -ne 0) { exit 1 }
cd ..\..\..\web-prototype
npm ci
if ($LASTEXITCODE -ne 0) { exit 1 }
npx tsc --noEmit
if ($LASTEXITCODE -ne 0) { exit 1 }
npm run lint
if ($LASTEXITCODE -ne 0) { exit 1 }
npm run test
if ($LASTEXITCODE -ne 0) { exit 1 }
```

Record exact failures and stop if any are not fixed; do not label failures environmental without evidence.

- [ ] **Step 3: Record the baseline**

Document merge commits, command output summaries, known failures, and the Windows filename normalization in `docs/superpowers/integration-baseline.md`.

- [ ] **Step 4: Commit the Gate A baseline**

Run: `git add .github/workflows/ci.yml docs/superpowers/integration-baseline.md; git commit -m "chore: establish integration baseline"`. Record this commit SHA as the immutable Gate A boundary.

- [ ] **Step 5: Verify clean state**

Run each command as a fail-fast PowerShell block:

```powershell
git diff --check
if ($LASTEXITCODE -ne 0) { exit 1 }
git diff --name-only --diff-filter=U
if ($LASTEXITCODE -ne 0) { exit 1 }
git status --short --branch
```

Expected: no whitespace errors, no conflicts, and a clean integration branch.

No content adapter, seed replacement, fallback rewrite, or architectural move may be committed before the Gate A baseline commit.

## Task 5: Add canonical content adapter and validation

**Files:**
- Create: `source/mobile-beta-foundation/scripts/generate-exercise-seed.mjs`
- Create: `source/mobile-beta-foundation/scripts/fixtures/exercise-seed.golden.json`
- Modify: `content/validate.mjs` only if the existing validator needs a small reusable CLI/API seam
- Modify: `source/mobile-beta-foundation/package.json`
- Modify: `source/mobile-beta-foundation/services/api/seed/exercises.starter.json` only after equivalence is proven
- Test: `source/mobile-beta-foundation/services/api/internal/exercises/seed_test.go`

- [ ] **Step 1: Write failing validation fixtures**

Refactor `content/validate.mjs` into an importable validation function plus CLI and keep `content/schema/exercise.schema.json` as the raw-content schema. Treat `content/scripts/build_exercise_catalog.py` as a source/build tool, not as a validator. Add only one adapter entry point in the mobile workspace; do not create a second independent raw-content validator. Cover duplicate exercise IDs, invalid dictionary codes, missing required identity/classification fields, invalid publication/review/media statuses, and deterministic ordering.

- [ ] **Step 2: Implement catalog discovery and normalization**

Read `content/catalog.json`, `content/index.json`, `content/dictionaries/*.json`, `content/schema/exercise.schema.json`, and `content/exercises/*.json`. Define and test this mapping table: identity (`EXERCISE_ID → exerciseId`, `SLUG → slug`, names/aliases/legacy number); classification (`SPORT`, `SECTION`, category, movement pattern, goals, equipment, difficulty, muscles, joints, laterality); technique (setup, start position, steps, cues, breathing, tempo, range, finish); programming (volume, sets/reps/time/distance/cycles, rest, intensity, stop condition); safety (errors, stop signs, contraindications, regressions, progressions, injury notes); media (asset IDs, video, camera, crop, alt text, rights, technique/media status); QA/review (`sources`, reviewers, author/editor, reviewedAt, notes, rejection reason, review status) plus publication status. Preserve a stable `exerciseId`; derive or preserve `slug` according to a documented rule; retain legacy numeric IDs when present; and fail on missing required data instead of silently dropping it. Produce the exact importer wire shape: `schemaVersion`, `contentVersion`, `contentLocale`, `generatedAt`, `dictionaries`, and `exercises`.

- [ ] **Step 3: Add golden round-trip validation**

Generate stable JSON with `generatedAt` supplied by a required explicit `--generated-at` CLI option in both tests and release generation; never read the runtime clock inside the generator. Compare it with the golden fixture and pass the bytes through Go `ParseSeed`. Fail on schema drift, nondeterministic output, dropped nested fields, or importer rejection.

- [ ] **Step 4: Add workspace scripts**

Add `pnpm content:validate` and `pnpm content:test`. Keep them independent from network and database services.

- [ ] **Step 5: Replace embedded starter data only after equivalence**

Update the API seed/embed path only when the adapter output passes the existing Go importer tests and preserves stable exercise IDs used by recorded workout sets.

- [ ] **Step 6: Commit the content pipeline**

Run: `git add content source/mobile-beta-foundation; git commit -m "feat: make exercise content pipeline canonical"`

## Task 6: Clarify client/API architecture

**Files:**
- Modify: `source/mobile-beta-foundation/apps/mobile/src/features/workout/exercise-catalog.ts`
- Modify: `source/mobile-beta-foundation/apps/mobile/src/features/catalog/*`
- Modify: `source/mobile-beta-foundation/packages/domain/*` only where shared rules are missing
- Modify: `source/mobile-beta-foundation/services/api/api/openapi.yaml` only for verified contract gaps
- Modify: package READMEs and root `README.md`

- [ ] **Step 1: Mark the fallback catalog as non-authoritative**

Keep the small list for offline/bootstrap use, validate overlapping IDs against `content/`, and make unknown IDs display safely without inventing catalog data.

- [ ] **Step 2: Keep routes thin**

Move only clearly misplaced business rules from route files into existing feature modules; do not rewrite screens as part of this pass.

- [ ] **Step 3: Align API-client and OpenAPI boundaries**

Document the contract-first workflow and add tests for any changed endpoint/type. Avoid hand-editing generated-looking types unless the repository has no generator yet; if generation is introduced, record its command and source.

- [ ] **Step 4: Update architecture documentation**

Document ownership of `content`, `packages/domain`, `packages/api-client`, `services/api`, and `web-prototype`, plus local commands and fallback behavior.

- [ ] **Step 5: Commit focused architecture changes**

Run: `git add -A; git commit -m "refactor: clarify repository architecture"`

## Task 7: Final verification and handoff

**Files:**
- Modify: `.github/workflows/ci.yml` so the integration branch and pull request run the same verification matrix
- Modify: docs only for final command corrections

- [ ] **Step 1: Run the complete verification matrix**

Run `pnpm verify:foundation`, `pnpm typecheck`, `pnpm test`, `go test ./...`, `go vet ./...`, `npm run test`, `pnpm content:validate`, and `pnpm content:test` from a clean checkout. Put each command on its own line followed by `if ($LASTEXITCODE -ne 0) { exit 1 }`; do not use `;` to chain commands whose result controls the next step.

- [ ] **Step 2: Inspect Git history and ancestry**

Run: `git log --graph --oneline --decorate --all -20` and both `git merge-base --is-ancestor` checks.

- [ ] **Step 3: Verify no accidental deletions**

Run: `git diff origin/main...HEAD --name-status`; inspect every deletion and the two normalized media renames.

- [ ] **Step 4: Run CI on the integration branch**

Push only the integration branch: `git push -u origin codex/integrate-claude-exercise-db`. Verify the resulting GitHub Actions run is green, including the content checks added in Task 5. Do not push `main` or force-update any remote branch.

- [ ] **Step 5: Verify final clean state**

Run: `git status --short --branch`
Expected: clean integration branch.

- [ ] **Step 6: Prepare merge handoff**

Report the integration branch, commits, verification results, known limitations, and the fact that remote Claude/content branches were preserved. Do not merge into or push `main` without a separate explicit handoff decision.
