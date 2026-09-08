import type { WorkoutStatus } from "@athletica/api-client";
import type { WorkoutSetInput } from "@athletica/domain";

/**
 * Виды мутаций тренировки, которые едут в очереди.
 *
 * Очередь несёт не «подходы», а изменения: запись, правку, удаление и конец
 * тренировки. Порядок сохраняется по seq, поэтому правка физически не может
 * уехать раньше своей записи — она поставлена в очередь позже. По той же
 * причине завершение не обгоняет свои подходы.
 */
export type WorkoutMutation =
  | { kind: "log-set"; workoutId: string; input: WorkoutSetInput }
  | {
      kind: "edit-set";
      workoutId: string;
      /** Идентификатор подхода НА СЕРВЕРЕ. Известен только после подтверждения. */
      setId: string;
      patch: { weightKg: number; repetitions: number; rir: number };
    }
  | { kind: "delete-set"; workoutId: string; setId: string }
  /**
   * Конец тренировки: completed или cancelled.
   *
   * Без неё сервер не узнаёт, что тренировка кончилась, и она навсегда
   * остаётся активной. Цена молчания не косметическая: «Сегодня» берёт
   * последнюю ЗАВЕРШЁННУЮ тренировку, поэтому без этой мутации подсказок
   * «было → станет» не появляется никогда, прогресс считает ноль доведённых
   * до конца, а в истории каждая тренировка вечно идёт.
   */
  | { kind: "set-status"; workoutId: string; status: WorkoutStatus };

export const workoutIdOf = (mutation: WorkoutMutation): string => mutation.workoutId;

/**
 * Тренировку нужно создать на сервере только перед записью подхода. Правка и
 * удаление ссылаются на подход, который там уже есть, — а значит и тренировка
 * тоже.
 */
export const needsWorkout = (mutation: WorkoutMutation): boolean => mutation.kind === "log-set";

/**
 * Правка подхода, который ещё не уехал на сервер, — это не мутация, а
 * исправление того, что лежит в очереди. Слать серверу правку записи, которой
 * он не видел, невозможно: идентификатора подхода ещё не существует.
 */
export function patchPendingSet(
  mutation: WorkoutMutation,
  patch: { weightKg: number; repetitions: number; rir: number }
): WorkoutMutation {
  if (mutation.kind !== "log-set") return mutation;
  return { ...mutation, input: { ...mutation.input, ...patch } };
}

/** Детерминированный идентификатор правки: тот же после перезапуска. */
export const editMutationId = (setId: string, revision: number): string => `edit:${setId}:${revision}`;

/** Удаление одного подхода — одно и то же намерение, сколько бы раз ни повторили. */
export const deleteMutationId = (setId: string): string => `delete:${setId}`;

/**
 * Конец тренировки — тоже одно намерение.
 *
 * Идентификатор детерминированный: приложение, закрытое сразу после «Завершить»,
 * при следующем запуске не поставит в очередь второе завершение той же
 * тренировки.
 */
export const statusMutationId = (workoutId: string, status: WorkoutStatus): string =>
  `status:${workoutId}:${status}`;
