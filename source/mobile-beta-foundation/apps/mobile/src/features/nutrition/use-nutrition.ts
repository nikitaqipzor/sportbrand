import type { ApiError, MealInput, NutritionDay } from "@athletica/api-client";
import { useCallback, useEffect, useState } from "react";

import { useAuth } from "../auth/auth-context.tsx";
import { localDay } from "../readiness/local-day.ts";

/** День питания на клиенте. */
export type NutritionState = {
  day: NutritionDay | null;
  loading: boolean;
  saving: boolean;
  error: ApiError | null;
  addMeal: (input: MealInput) => Promise<boolean>;
  removeMeal: (entryId: string) => Promise<boolean>;
  setWater: (waterMl: number) => Promise<boolean>;
  reload: () => Promise<void>;
};

export function useNutrition(date: string = localDay()): NutritionState {
  const { client, session } = useAuth();
  const [day, setDay] = useState<NutritionDay | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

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
    async (input: MealInput): Promise<boolean> => {
      setSaving(true);
      const result = await client.addMeal({ ...input, date });
      setSaving(false);
      if (!result.ok) {
        setError(result.error);
        return false;
      }
      // День перечитывается целиком: итог и подпись под ним считает сервер, и
      // складывать их на клиенте значило бы завести второй источник истины.
      await reload();
      return true;
    },
    [client, date, reload]
  );

  const removeMeal = useCallback(
    async (entryId: string): Promise<boolean> => {
      setSaving(true);
      const result = await client.deleteMeal(entryId);
      setSaving(false);
      if (!result.ok) {
        setError(result.error);
        return false;
      }
      await reload();
      return true;
    },
    [client, reload]
  );

  const setWater = useCallback(
    async (waterMl: number): Promise<boolean> => {
      setSaving(true);
      const result = await client.setWater(waterMl, date);
      setSaving(false);
      if (!result.ok) {
        setError(result.error);
        return false;
      }
      setDay(result.value);
      setError(null);
      return true;
    },
    [client, date]
  );

  return { day, loading, saving, error, addMeal, removeMeal, setWater, reload };
}
