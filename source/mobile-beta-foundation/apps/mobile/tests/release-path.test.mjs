import test from "node:test";
import assert from "node:assert/strict";

import { shouldRouteToOnboarding } from "../src/features/auth/onboarding-gate.ts";
import {
  buildLocalWorkoutDetail,
  rememberLocalWorkoutSummary,
  getLocalWorkoutSummary
} from "../src/features/history/local-summary.ts";
import { startActiveWorkout, withRecordedSet } from "../src/features/workout/active-workout.ts";

const ALICE = "user-alice";
const BOB = "user-bob";
const NOW = new Date("2026-09-08T10:00:00.000Z");

test("смена пользователя снова отправляет незавершённый аккаунт в onboarding", () => {
  assert.equal(
    shouldRouteToOnboarding({ status: "signed-in", userId: ALICE, complete: false, inOnboarding: false, routedUserId: null }),
    true
  );
  assert.equal(
    shouldRouteToOnboarding({ status: "signed-in", userId: ALICE, complete: false, inOnboarding: false, routedUserId: ALICE }),
    false,
    "один и тот же аккаунт не должен зациклиться на welcome"
  );
  assert.equal(
    shouldRouteToOnboarding({ status: "signed-out", userId: null, complete: false, inOnboarding: false, routedUserId: ALICE }),
    false
  );
  assert.equal(
    shouldRouteToOnboarding({ status: "signed-in", userId: BOB, complete: false, inOnboarding: false, routedUserId: ALICE }),
    true,
    "новый аккаунт должен получить собственное решение о прохождении onboarding"
  );
});

test("локальный итог сохраняется до очистки snapshot и доступен без сети", () => {
  let workout = startActiveWorkout(
    { workoutId: "w-offline", title: "Силовая тренировка", exerciseId: "lat-pulldown" },
    NOW
  );
  workout = withRecordedSet(
    workout,
    {
      workoutId: workout.workoutId,
      exerciseId: "lat-pulldown",
      setNumber: 1,
      weightKg: 62.5,
      repetitions: 10,
      rir: 2,
      clientMutationId: "w-offline:lat-pulldown:1"
    },
    NOW
  );
  const records = [
    {
      id: "w-offline:lat-pulldown:1",
      userId: ALICE,
      createdAt: NOW.toISOString(),
      payload: {
        kind: "log-set",
        workoutId: "w-offline",
        input: {
          workoutId: "w-offline",
          exerciseId: "lat-pulldown",
          setNumber: 1,
          weightKg: 62.5,
          repetitions: 10,
          rir: 2,
          clientMutationId: "w-offline:lat-pulldown:1"
        }
      },
      seq: 1,
      state: "pending",
      attempts: 0,
      nextAttemptAt: NOW.toISOString(),
      failure: null
    }
  ];

  const detail = buildLocalWorkoutDetail(workout, records, new Date("2026-09-08T10:30:00.000Z"));
  assert.equal(detail.status, "completed");
  assert.equal(detail.totals.sets, 1);
  assert.equal(detail.totals.repetitions, 10);
  assert.equal(detail.totals.volumeKg, 625);

  rememberLocalWorkoutSummary(detail);
  assert.deepEqual(getLocalWorkoutSummary("w-offline"), detail);
});
