# Integration Baseline

## Merge commits

- Claude branch: `1c27cee` — `merge: integrate Claude mobile and API work`
- Exercise catalog branch: `143e25c` — `merge: integrate exercise catalog`
- Integration branch: `codex/integrate-claude-exercise-db`

Both requested branch tips are ancestors of the integration HEAD:

```text
git merge-base --is-ancestor origin/claude/sportbrand-repo-setup-6pdyom HEAD -> 0
git merge-base --is-ancestor origin/content/exercise-db HEAD -> 0
```

## Verification results

Passed:

- `pnpm verify:foundation`
- `pnpm typecheck`
- `pnpm test` — domain 8/8, API client 94/94, mobile 188/188
- `go vet ./...`
- `go build ./...`
- web `npx tsc --noEmit`
- web `npm run lint` — 0 errors, 3 existing `@next/next/no-img-element` warnings
- web `npm run test` — build passed, 5/5 tests passed

Blocked by host policy:

- `go test ./...` — all packages completed except `internal/config`; Windows Application Control blocked execution of the temporary `config.test.exe` with `An Application Control policy has blocked this file.` This is an environment execution restriction, not a Go assertion failure. Re-run on a host that permits Go test binaries before merging this integration branch to `main`.

## Cross-platform media names

The two `product-materials` PNG paths containing `:` were represented in the integration tree by safe filenames:

- `dinamicheskaya-razminka-8-uprazhneniy-dlya-trenirovki.png`
- `zamena-uprazhneniy-bezopasnyy-full-body.png`

The remote Claude and content branches were not rewritten. The remaining files and blobs were preserved.

## Gate A boundary

This document and the CI trigger update are committed as the Gate A baseline. No content adapter, seed replacement, fallback rewrite, or architectural move belongs before this baseline commit.
