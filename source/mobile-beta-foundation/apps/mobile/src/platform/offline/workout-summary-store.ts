import type { WorkoutDetail } from "@athletica/api-client";

export type WorkoutSummaryStore = {
  load: (userId: string, workoutId: string) => Promise<WorkoutDetail | null>;
  save: (userId: string, detail: WorkoutDetail) => Promise<void>;
  clear: (userId: string, workoutId: string) => Promise<void>;
  purgeUser: (userId: string) => Promise<void>;
};

export type WorkoutSummaryMemoryDb = { values: Record<string, string> };

export const createWorkoutSummaryMemoryDb = (): WorkoutSummaryMemoryDb => ({ values: {} });

export function createMemoryWorkoutSummaryStore(
  db: WorkoutSummaryMemoryDb = createWorkoutSummaryMemoryDb()
): WorkoutSummaryStore {
  const key = (userId: string, workoutId: string): string => `${userId}:${workoutId}`;
  return {
    load: async (userId, workoutId) => {
      const raw = db.values[key(userId, workoutId)];
      return raw === undefined ? null : (JSON.parse(raw) as WorkoutDetail);
    },
    save: async (userId, detail) => {
      db.values[key(userId, detail.id)] = JSON.stringify(detail);
    },
    clear: async (userId, workoutId) => {
      delete db.values[key(userId, workoutId)];
    },
    purgeUser: async (userId) => {
      const prefix = `${userId}:`;
      for (const storedKey of Object.keys(db.values)) {
        if (storedKey.startsWith(prefix)) delete db.values[storedKey];
      }
    }
  };
}
