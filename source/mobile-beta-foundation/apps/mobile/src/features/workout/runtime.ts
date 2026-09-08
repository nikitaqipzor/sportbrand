import type { WorkoutMutation } from "../../platform/offline/mutations.ts";

import type { OutboxStore } from "../../platform/offline/outbox-store.ts";
import type { SnapshotStore } from "../../platform/offline/snapshot-store.ts";
import {
  createSqliteOutboxStore,
  createSqliteSnapshotStore,
  createSqliteWorkoutSummaryStore,
  createSqliteWorkoutRegistry,
  openLocalDatabase
} from "../../platform/offline/sqlite.ts";
import type { WorkoutRegistry } from "../../platform/offline/workout-registry.ts";
import { createOutboxSync } from "../../platform/offline/sync.ts";
import { getAuthClient } from "../auth/auth-client.ts";
import type { ActiveWorkout } from "./active-workout.ts";
import { createWorkoutOffline, type WorkoutOffline } from "./workout-offline.ts";

/**
 * Проводка приложения: SQLite на устройстве + AuthClient как отправитель.
 * База открывается лениво при первом обращении, поэтому импорт этого модуля
 * ничего не делает и не мешает старту.
 */
function lazyOutboxStore<T>(): OutboxStore<T> {
  const store = async (): Promise<OutboxStore<T>> => createSqliteOutboxStore<T>(await openLocalDatabase());
  return {
    listForUser: async (userId) => (await store()).listForUser(userId),
    append: async (item) => (await store()).append(item),
    update: async (record) => (await store()).update(record),
    remove: async (userId, id) => (await store()).remove(userId, id),
    purgeUser: async (userId) => (await store()).purgeUser(userId)
  };
}

function lazySnapshotStore<T>(): SnapshotStore<T> {
  const store = async (): Promise<SnapshotStore<T>> => createSqliteSnapshotStore<T>(await openLocalDatabase());
  return {
    load: async (userId) => (await store()).load(userId),
    save: async (userId, value) => (await store()).save(userId, value),
    clear: async (userId) => (await store()).clear(userId)
  };
}

function lazyWorkoutRegistry(): WorkoutRegistry {
  const store = async (): Promise<WorkoutRegistry> => createSqliteWorkoutRegistry(await openLocalDatabase());
  return {
    remember: async (userId, workoutId, title) => (await store()).remember(userId, workoutId, title),
    get: async (userId, workoutId) => (await store()).get(userId, workoutId),
    markCreated: async (userId, workoutId) => (await store()).markCreated(userId, workoutId),
    forget: async (userId, workoutId) => (await store()).forget(userId, workoutId),
    purgeUser: async (userId) => (await store()).purgeUser(userId)
  };
}

function lazyWorkoutSummaryStore() {
  const store = async () => createSqliteWorkoutSummaryStore(await openLocalDatabase());
  return {
    load: async (userId: string, workoutId: string) => (await store()).load(userId, workoutId),
    save: async (userId: string, detail: import("@athletica/api-client").WorkoutDetail) => (await store()).save(userId, detail),
    clear: async (userId: string, workoutId: string) => (await store()).clear(userId, workoutId),
    purgeUser: async (userId: string) => (await store()).purgeUser(userId)
  };
}

let instance: WorkoutOffline | null = null;

/** Единственный экземпляр на приложение: очередь обязана быть одна. */
export function getWorkoutOffline(): WorkoutOffline {
  if (instance) return instance;
  const auth = getAuthClient();
  const registry = lazyWorkoutRegistry();
  const summaries = lazyWorkoutSummaryStore();
  const offline = createWorkoutOffline({
    sync: createOutboxSync({
      store: lazyOutboxStore<WorkoutMutation>(),
      send: (workoutId, input) => auth.logSet(workoutId, input),
      editSet: (workoutId, setId, patch, clientMutationId) =>
        auth.editSet(workoutId, setId, { ...patch, clientMutationId }),
      deleteSet: (workoutId, setId, clientMutationId) => auth.deleteSet(workoutId, setId, clientMutationId),
      // Тренировка создаётся на сервере перед своими подходами; создание
      // идемпотентно по клиентскому id, поэтому повтор безопасен.
      createWorkout: (id, title) => auth.createWorkout({ id, title: title || undefined }),
      // Конец тренировки: без этого сервер считает её идущей вечно.
      setStatus: (workoutId, status) => auth.setWorkoutStatus(workoutId, status),
      registry
    }),
    snapshots: lazySnapshotStore<ActiveWorkout>(),
    registry,
    summaries
  });
  // Выход из аккаунта стирает очередь и снимок ушедшего пользователя (H1).
  offline.attach();
  instance = offline;
  return offline;
}
