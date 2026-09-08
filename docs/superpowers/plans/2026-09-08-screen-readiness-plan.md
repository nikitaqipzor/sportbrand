# Athletica screen readiness Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the minimum Android release path reliable first, then bring every mobile and web-prototype screen to a test-release quality bar.

**Architecture:** Keep Expo Router files thin and move behavior into existing feature modules. Treat the mobile app as the release target; use the web prototype as a visual/reference surface and make its local development commands cross-platform. Fix each defect at its owning boundary, preserving the existing API/domain contracts and adding regression tests before production edits.

**Tech Stack:** Expo Router, React Native, TypeScript, Node test runner, pnpm workspace, Go API, Vite/Vinext web prototype, Maestro/Android smoke flow.

**Ownership rule:** only one agent may edit a file in a batch. The minimum-path owner exclusively owns `_layout.tsx`, workout/summary files, and matching tests. The supporting-screens owner exclusively owns `history.tsx` and its feature/tests. The catalog owner exclusively owns catalog files plus seed publication mapping. The web owner exclusively owns `source/web-prototype/**`. Shared files are integrated sequentially by the main agent.

---

### Task 1: Capture audit findings and establish the release matrix

**Files:**
- Create: `docs/superpowers/screen-audit/2026-09-08-release-matrix.md`
- Test: existing mobile and web test suites

- [ ] Collect the three parallel audit reports and deduplicate issues by route, user action, and owning file.
- [ ] Classify every issue as P0 (minimal path blocked), P1 (screen action broken or misleading), or P2 (polish/accessibility/layout).
- [ ] Record the exact reproduction step, expected result, observed result, and verification command for each issue.
- [ ] Keep only confirmed issues in the matrix; record environment-only findings separately.

Confirmed input findings for this plan:

| ID | Defect | Owner | Release criterion |
| --- | --- | --- | --- |
| P0-WEB-START | Windows `npm run dev` fails on `WRANGLER_LOG_PATH=...` | web `package.json`/launcher | `npm run dev` serves HTTP 200 on Windows |
| P1-ONBOARDING-USER | `routed.current` is not reset between users | mobile `app/_layout.tsx` | user A logout → user B with incomplete onboarding reaches `/welcome` |
| P1-OFFLINE-SUMMARY | offline completion clears local snapshot before summary reads it | workout/history/summary | offline completion renders local sets and totals |
| P0-CATALOG-PUBLISH | generated cards are draft and excluded by published API queries | seed generator/API publication mapping | seeded catalog returns `exercise_0001` from published library/detail query |
| P1-WEB-FILTER | web search and sport tabs change state but not displayed cards | web `app/page.tsx` | impossible search yields empty state; swimming excludes gym card |
| P1-WEB-ASSET | `public/exercise-lat-pulldown.png` is undecodable | web public asset | image decodes with non-zero dimensions in browser |
| P1-WEB-OVERFLOW | long screens are clipped by phone container | web `globals.css`/page layout | catalog/readiness/progress/profile/subscription are scrollable without hidden primary actions |

### Task 2: Make local web development cross-platform

**Files:**
- Modify: `source/web-prototype/package.json`
- Create or modify: `source/web-prototype/scripts/dev.mjs`
- Test: `source/web-prototype/tests/dev-command.test.mjs`

- [ ] Write a failing test for the Windows-safe dev command contract.
- [ ] Run the focused test and confirm it fails for the current inline `WRANGLER_LOG_PATH=...` command.
- [ ] Implement a Node-based launcher or equivalent cross-platform command without changing the visual prototype behavior.
- [ ] Run the focused test, `npm run lint`, `npm run test`, and `npm run dev` from PowerShell; verify `Invoke-WebRequest http://127.0.0.1:5173/` returns 200, then stop the bounded dev process.

Commands from `source/web-prototype`:

```powershell
npm test                         # PASS: build + 5 existing tests
npx tsc --noEmit                 # PASS
npm run lint                     # 0 errors; existing img warnings may remain
npm run dev                      # stays alive
Invoke-WebRequest http://127.0.0.1:5173/ -UseBasicParsing # HTTP 200
```

### Task 3: Repair the minimum mobile release path

**Files:**
- Modify only the route/feature files named by the audit matrix under `source/mobile-beta-foundation/apps/mobile/app/` and `source/mobile-beta-foundation/apps/mobile/src/features/`.
- Test: add focused tests under `source/mobile-beta-foundation/apps/mobile/tests/` for every confirmed P0/P1 defect.

- [ ] Add one failing regression test per confirmed defect in auth, onboarding, home, plan, workout, or summary.
- [ ] Run the focused tests and verify each fails for the intended reason.
- [ ] Implement the smallest fix at the owning feature boundary; do not duplicate business rules in route files.
- [ ] Verify the minimal path with `pnpm typecheck`, focused tests, the full mobile test suite, and the existing Maestro smoke flow where the environment supports it.

Required regression tests:

- `OnboardingGate` user-switch test in `apps/mobile/tests/auth.test.mjs` or the owning auth test file: it must fail before the reset and pass after it.
- offline summary test in `apps/mobile/tests/offline-sync.test.mjs` or the owning workout test file: it must prove local totals render after server access is unavailable.

The mobile path owner may modify only `_layout.tsx`, workout/summary/history files, and their matching feature modules/tests. Do not edit catalog, web, or shared API contracts in this task.

### Task 4: Repair shared navigation and resilience states

**Files:**
- Modify: `source/mobile-beta-foundation/apps/mobile/app/_layout.tsx`
- Modify: relevant route files and `source/mobile-beta-foundation/apps/mobile/src/platform/`
- Test: `source/mobile-beta-foundation/apps/mobile/tests/`

- [ ] Add failing tests for confirmed back-navigation, auth-redirect, loading, offline, empty, and error-state defects.
- [ ] Implement shared behavior once in the layout/platform layer; keep screen-specific copy and actions in feature modules.
- [ ] Verify cold start, signed-out start, signed-in start, offline queue visibility, and recovery from a failed request.

This task starts only after Task 3 is integrated. It owns `_layout.tsx` shared redirect behavior and platform-level state presentation; it must not change the catalog or web prototype.

### Task 5: Repair sports and catalog screens in parallel slices

**Files:**
- Catalog slice: `source/mobile-beta-foundation/apps/mobile/app/(app)/library.tsx`, `exercise/[exerciseId].tsx`, `technique/[exerciseId].tsx`, `src/features/catalog/`
- Sports slice: `source/mobile-beta-foundation/apps/mobile/app/(app)/sport/`, `src/features/sports/`
- Supporting slice: `source/mobile-beta-foundation/apps/mobile/app/(app)/recovery.tsx`, `readiness.tsx`, `nutrition.tsx`, `history.tsx`, `progress.tsx`, `devices.tsx`, `profile.tsx`, `subscription.tsx`
- Test: matching files under `source/mobile-beta-foundation/apps/mobile/tests/`

- [ ] For each slice, write failing tests only for confirmed defects from the release matrix.
- [ ] Run each focused test set red, implement the minimal fix, then run it green.
- [ ] Verify route parameters, empty/error states, primary actions, and accessibility labels.
- [ ] Review all three slices together for conflicting navigation or shared state changes.

Parallel ownership is strict:

- Catalog agent owns only `app/(app)/library.tsx`, `exercise/[exerciseId].tsx`, `technique/[exerciseId].tsx`, `src/features/catalog/`, and catalog tests. It also owns the API publication mapping needed for P0-CATALOG-PUBLISH and its Go/content tests; that API change must be a separate commit before mobile UI work.
- Sports agent owns only `app/(app)/sport/**`, `src/features/sports/`, and matching tests.
- Supporting screens agent owns only recovery/readiness/nutrition/history/progress/devices/profile/subscription routes and matching feature/tests, excluding the files owned by the minimal-path task.

Required catalog checks:

- Add a failing test proving a generated catalog exercise is returned by the published query after seed import.
- Preserve `draft` review/media status while setting publication status to the explicit release value; do not make all authored cards implicitly published without a test and documented decision.

### Task 6: Bring the web prototype to visual smoke quality

**Files:**
- Modify: `source/web-prototype/app/page.tsx`, `source/web-prototype/app/globals.css`, and only the components/assets named by the web audit.
- Test: `source/web-prototype/tests/`

- [ ] Add regression checks for broken click targets, search/filter behavior, and viewport clipping confirmed by the audit.
- [ ] Implement focused fixes without turning the prototype into a second production client.
- [ ] Visually smoke-test all 26 screens at the default viewport and the narrow mobile viewport.

Required web checks:

- Browser interaction test: search for an impossible term and assert no exercise card remains.
- Browser interaction test: select `Плавание` and assert the gym exercise is absent.
- Asset check: decode `public/exercise-lat-pulldown.png` or replace it with a valid asset and assert non-zero dimensions.
- Visual check: long screens keep their primary actions reachable by internal scrolling; no-op controls are either wired to a visible state change or rendered disabled with an explanatory label.

No-op acceptance: each retained control must either change screen/state and have a browser assertion, or render disabled semantics (`aria-disabled="true"`/disabled styling) with a visible explanation. A clickable control with no state change is not accepted.

Required focused web tests: `library-interactions.test.mjs` (impossible search empties results and `Плавание` removes the gym card), `asset-integrity.test.mjs` (valid PNG signature and non-zero dimensions), `no-op-controls.test.mjs` (action or explicit disabled state), and `overflow-layout.test.mjs` (primary action reachable by internal scrolling). Each must fail against the current behavior before its fix.

### Task 7: Test-release verification and handoff

**Files:**
- Modify: `docs/superpowers/screen-audit/2026-09-08-release-matrix.md`
- Modify: `docs/ROADMAP.md` only if release status changed

- [ ] Run `pnpm verify:foundation`, `pnpm typecheck`, `pnpm test`, `pnpm content:validate`, and `pnpm content:test`.
- [ ] From `source/mobile-beta-foundation/services/api`, run `go build ./...`, `go vet ./...`, and `go test ./...`.
- [ ] From `source/web-prototype`, run `npx tsc --noEmit`, `npm run lint`, and `npm run test`.
- [ ] Generate and inspect the Android debug APK when Android tooling is available: from `source/mobile-beta-foundation`, run `pnpm install --frozen-lockfile`, `pnpm --filter @athletica/mobile exec expo prebuild --platform android --no-install`, then from `apps/mobile/android` run `./gradlew assembleDebug --no-daemon` (or `gradlew.bat assembleDebug --no-daemon` on Windows).
- [ ] Run the Maestro smoke flow and record any environment-only blocker explicitly.
- [ ] Run `git diff --check`, inspect changed files, and record any environment-only blocker in the release matrix. Do not claim a release gate is green without its command output.

Mobile commands run from `source/mobile-beta-foundation`:

```powershell
pnpm verify:foundation
pnpm typecheck
pnpm content:validate
pnpm content:test
pnpm test
pnpm --filter @athletica/mobile exec expo export --platform android
```

API commands run from `source/mobile-beta-foundation/services/api`:

```powershell
go build ./...
go vet ./...
go test ./...
```
