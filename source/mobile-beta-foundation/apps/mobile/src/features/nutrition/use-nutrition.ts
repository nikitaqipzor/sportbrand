import type { ApiError, MealInput, NutritionDay } from "@athletica/api-client";
import { useCallback, useEffect, useRef, useState } from "react";

import { useAuth } from "../auth/auth-context.tsx";
import { localDay } from "../readiness/local-day.ts";
import { MAX_WATER_ML } from "./wording.ts";

export function createMutationQueue() {
  let tail = Promise.resolve();
  return function queue<T>(operation: () => Promise<T>): Promise<T> {
    const next = tail.then(operation, operation);
    tail = next.then(
      () => undefined,
      () => undefined
    );
    return next;
  };
}

export function nextWaterAmount(current: number, delta: number): number {
  return Math.min(Math.max(current + delta, 0), MAX_WATER_ML);
}

/** День питания на клиенте. */
export type NutritionState = {
  day: NutritionDay | null;
  loading: boolean;
  saving: boolean;
  error: ApiError | null;
  addMeal: (input: MealInput) => Promise<boolean>;
  removeMeal: (entryId: string) => Promise<boolean>;
  setWater: (waterMl: number) => Promise<boolean>;
  adjustWater: (delta: number) => Promise<boolean>;
  reload: () => Promise<void>;
};

export function useNutrition(date: string = localDay()): NutritionState {
  const { client, session } = useAuth();
  const [day, setDay] = useState<NutritionDay | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const queue = useRef(createMutationQueue()).current;
  const dayRef = useRef<NutritionDay | null>(null);

  useEffect(() => {
    dayRef.current = day;
  }, [day]);

  const reload = useCallback(async (): Promise<void> => {
    if (!session) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const result = await client.nutrition(date);
    setLoading(false);
    if (result.ok) {
      setDay(result.value);
      setError(null);
    } else {
      setError(result.error);
    }
  }, [client, date, session]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const addMeal = useCallback(
    (input: MealInput): Promise<boolean> =>
      queue(async () => {
        setSaving(true);
        try {
          const result = await client.addMeal({ ...input, date });
          if (!result.ok) {
            setError(result.error);
            return false;
          }
          await reload();
          return true;
        } finally {
          setSaving(false);
        }
      }),
    [client, date, reload]
  );

  const removeMeal = useCallback(
    (entryId: string): Promise<boolean> =>
      queue(async () => {
        setSaving(true);
        try {
          const result = await client.deleteMeal(entryId);
          if (!result.ok) {
            setError(result.error);
            return false;
          }
          await reload();
          return true;
        } finally {
          setSaving(false);
        }
      }),
    [client, reload]
  );

  const setWater = useCallback(
    (waterMl: number): Promise<boolean> =>
      queue(async () => {
        setSaving(true);
        try {
          const result = await client.setWater(waterMl, date);
          if (!result.ok) {
            setError(result.error);
            return false;
          }
          dayRef.current = result.value;
          setDay(result.value);
          setError(null);
          return true;
        } finally {
          setSaving(false);
        }
      }),
    [client, date]
  );

  const adjustWater = useCallback(
    (delta: number): Promise<boolean> =>
      queue(async () => {
        const current = dayRef.current?.waterMl ?? 0;
        setSaving(true);
        try {
          const result = await client.setWater(nextWaterAmount(current, delta), date);
          if (!result.ok) {
            setError(result.error);
            return false;
          }
          dayRef.current = result.value;
          setDay(result.value);
          setError(null);
          return true;
        } finally {
          setSaving(false);
        }
      }),
    [client, date]
  );

  return { day, loading, saving, error, addMeal, removeMeal, setWater, adjustWater, reload };
}
