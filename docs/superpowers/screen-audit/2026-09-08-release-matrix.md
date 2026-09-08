# Screen readiness release matrix

Audited on 2026-09-08 in the integration worktree. This matrix contains only
reproducible findings from the mobile/static audit and the 26-screen web
prototype audit. Environment-only limitations are listed separately.

| ID | Area | Reproduction | Expected | Current result | Owner | Status |
| --- | --- | --- | --- | --- | --- | --- |
| P0-WEB-START | Web | Run `npm run dev` in `source/web-prototype` on Windows | Dev server starts and serves `/` | POSIX env assignment is rejected by `cmd.exe` | web | fixed |
| P1-ONBOARDING-USER | Mobile auth | User A with incomplete onboarding → logout → user B with incomplete onboarding | User B reaches `/welcome` | one-shot route ref prevents the second redirect | mobile path | fixed |
| P1-OFFLINE-SUMMARY | Mobile workout | Record set → disable network → finish workout | Summary shows local sets/totals | summary reads server only after local snapshot cleanup | mobile path | fixed |
| P0-CATALOG-PUBLISH | API/catalog | Import generated seed → query published library/detail | `exercise_0001` is returned | all generated cards are `draft` publication status | catalog/API | fixed |
| P1-WEB-FILTER | Web catalog | Search impossible text or select `Плавание` | Cards reflect active query/filter | gym card remains visible | web | fixed |
| P1-WEB-ASSET | Web catalog/workout | Open screens using `/exercise-lat-pulldown.png` | Image decodes | asset has no valid PNG signature | web | fixed |
| P1-WEB-OVERFLOW | Web long screens | Open catalog/readiness/progress/profile/subscription at 1280×720 | Primary content/actions reachable by phone scroll | content exceeds clipped phone viewport | web | fixed |
| P2-NOOP-CONTROLS | Web secondary actions | Click body map, meal, profile/device controls | state or navigation changes, or control is explicitly disabled | several controls have no action | supporting/web | fixed |

## Passing gates

- Mobile: `pnpm verify:foundation`, `pnpm typecheck`, focused tests, full
  `pnpm test`, Android export/build, and Maestro smoke where tooling is present.
- API: `go build ./...`, `go vet ./...`, `go test ./...` from
  `source/mobile-beta-foundation/services/api`.
- Web: `npx tsc --noEmit`, `npm run lint`, `npm run test`, browser interaction
  checks, and Windows startup HTTP 200.

## Environment-only limitations

- An Expo web preview cannot be started until the optional
  `react-native-web` dependency is installed; Android export and route bundle
  checks remain the relevant mobile validation on this branch.
- Expo prebuild succeeds from an ASCII Windows worktree, but the original
  Cyrillic worktree path triggers an Expo SDK 54 config-plugin glob failure.
- Gradle APK assembly is blocked on this host because the Android SDK is not
  installed/configured (`ANDROID_HOME`/`local.properties` is missing).
