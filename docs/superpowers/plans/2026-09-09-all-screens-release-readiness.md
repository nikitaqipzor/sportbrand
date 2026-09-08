# All Screens Release Readiness Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task.

**Goal:** довести каждый web и mobile экран до состояния, в котором он имеет рабочий основной сценарий, навигацию, состояния загрузки/ошибки/пустого результата, сохранение данных и проверенный UX-контракт до начала Android smoke.

**Architecture:** web остаётся отдельным прототипом, но production runtime и навигация должны быть работоспособными; mobile сохраняет Expo Router, API-client и SQLite offline слой. Работы разделяются по непересекающимся зонам: web runtime/navigation, mobile screen states/integration, затем общая UX/accessibility матрица.

**Tech Stack:** React/Vinext, TypeScript, Expo Router/React Native, SQLite, Go API, Node test runner, GitHub Actions.

---

## Критерий 100%

Экран считается готовым только если:

1. открывается из предусмотренного пути и возвращается назад;
2. главный CTA меняет состояние или выполняет навигацию;
3. есть loading, empty и error/retry состояния там, где есть данные;
4. данные не теряются после повторного открытия/перезапуска;
5. есть доступные подписи, touch target не менее 44pt и нет критичного clipping;
6. есть автоматический тест поведения и пройден визуальный smoke.

## Task 1: Web production runtime и маршрутизация

**Files:** `source/web-prototype/vite.config.ts`, `source/web-prototype/app/page.tsx`, `source/web-prototype/tests/`

- [ ] Добавить failing test на загрузку всех client JS/CSS assets через production server.
- [ ] Исправить конфигурацию vinext/Vite так, чтобы `npm run start` отдавал assets с HTTP 200.
- [ ] Добавить URL state/deep-link mapping для 26 экранов и browser back/forward.
- [ ] Добавить smoke-тест перехода по всем экранам и прямого открытия маршрута.
- [ ] Проверить `npm run build`, `npm run test`, `npm run start` и визуальный цикл экранов.

## Task 2: Web screen completion

**Files:** `source/web-prototype/app/page.tsx`, `source/web-prototype/app/globals.css`, `source/web-prototype/tests/`

- [ ] Для каждого из 26 экранов добавить недостающие loading/error/empty состояния.
- [ ] Удалить оставшиеся no-op действия или явно сделать их disabled с объяснением.
- [ ] Проверить keyboard focus, aria-label, contrast, 44px targets, responsive 375/768/1280.
- [ ] Устранить clipping, broken asset и lint warnings, не меняя согласованный визуальный стиль.
- [ ] Зафиксировать результат в screen matrix.

## Task 3: Mobile screen completion

**Files:** `source/mobile-beta-foundation/apps/mobile/app/`, `source/mobile-beta-foundation/apps/mobile/src/`, `source/mobile-beta-foundation/apps/mobile/tests/`

- [ ] Для auth/onboarding экранов проверить переходы, сохранение форм, ошибки и повторную отправку.
- [ ] Для Today/plan/workout/summary/history проверить реальный runtime data flow через client и SQLite.
- [ ] Для catalog/readiness/nutrition/profile/devices проверить loading/error/empty/retry и logout isolation.
- [ ] Для sport-specific экранов проверить основной CTA, pause/resume/finish и восстановление после перезапуска.
- [ ] Добавить missing accessibility labels, safe-area padding и disabled/loading semantics.
- [ ] Прогнать typecheck и полный mobile test suite после каждой группы.

## Task 4: Release readiness gate до Android smoke

**Files:** `.github/workflows/ci.yml`, `source/mobile-beta-foundation/docs/test-plan.md`, `docs/superpowers/screen-audit/`

- [ ] Добавить единый screen readiness report с процентом по каждому экрану.
- [ ] Запретить переход к Android smoke, пока web production assets, screen smoke и mobile route checks не зелёные.
- [ ] Подтвердить `pnpm verify:foundation`, `pnpm typecheck`, `pnpm test`, API build/vet/tests и web build/test.
- [ ] Только после этого запускать Android SDK/Gradle/Maestro smoke.

## Verification commands

- `source/web-prototype`: `npm run build`, `npm run lint`, `npm run test`.
- `source/mobile-beta-foundation`: `pnpm verify:foundation`, `pnpm typecheck`, `pnpm test`, `pnpm content:validate`, `pnpm content:test`.
- `source/mobile-beta-foundation/services/api`: `go build ./...`, `go vet ./...`, `go test ./...`.
- Root: `node source/mobile-beta-foundation/scripts/verify-contract.mjs`, `git diff --check`.
