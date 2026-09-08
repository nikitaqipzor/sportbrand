import type { WorkoutDetail, WorkoutSet } from "@athletica/api-client";

import type { WorkoutMutation } from "../../platform/offline/mutations.ts";
import type { OutboxRecord } from "../../platform/offline/outbox.ts";
import type { ActiveWorkout } from "../workout/active-workout.ts";

const localWorkoutSummaries = new Map<string, WorkoutDetail>();

/** Строит итог из очереди, пока завершённая тренировка ещё не дошла до API. */
export function buildLocalWorkoutDetail(
  workout: ActiveWorkout,
  records: ReadonlyArray<OutboxRecord<WorkoutMutation>>,
  endedAt: Date = new Date()
): WorkoutDetail {
  const sets: WorkoutSet[] = records
    .filter((record) => record.payload.kind === "log-set" && record.payload.workoutId === workout.workoutId)
    .sort((left, right) => left.seq - right.seq)
    .map((record) => {
      if (record.payload.kind !== "log-set") throw new Error("unreachable");
      const input = record.payload.input;
      return {
        id: input.clientMutationId,
        workoutId: workout.workoutId,
        exerciseId: input.exerciseId,
        setNumber: input.setNumber,
        weightKg: input.weightKg,
        repetitions: input.repetitions,
        rir: input.rir,
        clientMutationId: input.clientMutationId,
        createdAt: record.createdAt,
        updatedAt: record.createdAt,
        deletedAt: null
      };
    });
  return {
    id: workout.workoutId,
    title: workout.title,
    status: "completed",
    createdAt: workout.startedAt,
    endedAt: endedAt.toISOString(),
    sets,
    totals: {
      sets: sets.length,
      repetitions: sets.reduce((sum, set) => sum + set.repetitions, 0),
      volumeKg: sets.reduce((sum, set) => sum + set.weightKg * set.repetitions, 0)
    }
  };
}

export function rememberLocalWorkoutSummary(detail: WorkoutDetail): void {
  localWorkoutSummaries.set(detail.id, detail);
}

export function getLocalWorkoutSummary(workoutId: string | undefined): WorkoutDetail | null {
  return workoutId ? localWorkoutSummaries.get(workoutId) ?? null : null;
}
