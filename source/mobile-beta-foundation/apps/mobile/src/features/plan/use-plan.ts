import type { ApiError, Plan, PlanDay, PlanDayInput, PlanTemplate, Week } from "@athletica/api-client";
import { useCallback, useEffect, useState } from "react";

import { useAuth } from "../auth/auth-context.tsx";
import { localDay } from "../readiness/local-day.ts";

/**
 * Программа тренировок на клиенте.
 *
 * Отсутствие программы — это состояние, а не ошибка: экран предлагает её
 * собрать. Пустая программа и отсутствующая различаются: у первой есть
 * идентификатор и дни, вторая — null.
 */

export type PlanState = {
  plan: Plan | null;
  loading: boolean;
  saving: boolean;
  error: ApiError | null;
  reload: () => Promise<void>;
  create: (name: string, days: PlanDayInput[]) => Promise<boolean>;
  createFromTemplate: (template: string, exercises: string[]) => Promise<boolean>;
  replaceDay: (weekday: number, day: PlanDayInput) => Promise<PlanDay | null>;
  archive: () => Promise<boolean>;
};

export function usePlan(): PlanState {
  const { client, session } = useAuth();
  const [plan, setPlan] = useState<Plan | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  const reload = useCallback(async (): Promise<void> => {
    if (!session) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const result = await client.plan();
    setLoading(false);
    if (result.ok) {
      setPlan(result.value);
      setError(null);
    } else {
      setError(result.error);
    }
  }, [client, session]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const create = useCallback(
    async (name: string, days: PlanDayInput[]): Promise<boolean> => {
      setSaving(true);
      const result = await client.createPlan(name, days);
      setSaving(false);
      if (!result.ok) {
        setError(result.error);
        return false;
      }
      setPlan(result.value);
      setError(null);
      return true;
    },
    [client]
  );

  const createFromTemplate = useCallback(
    async (template: string, exercises: string[]): Promise<boolean> => {
      setSaving(true);
      const result = await client.createPlanFromTemplate(template, exercises);
      setSaving(false);
      if (!result.ok) {
        setError(result.error);
        return false;
      }
      setPlan(result.value);
      setError(null);
      return true;
    },
    [client]
  );

  const replaceDay = useCallback(
    async (weekday: number, day: PlanDayInput): Promise<PlanDay | null> => {
      setSaving(true);
      const result = await client.replacePlanDay(weekday, day);
      setSaving(false);
      if (!result.ok) {
        setError(result.error);
        return null;
      }
      // Программу перечитываем целиком: день изменился, а неделя показывает
      // его вместе с остальными, и склеивать её из кусочков на клиенте значит
      // завести второй источник истины.
      await reload();
      return result.value;
    },
    [client, reload]
  );

  const archive = useCallback(async (): Promise<boolean> => {
    setSaving(true);
    const result = await client.archivePlan();
    setSaving(false);
    if (!result.ok) {
      setError(result.error);
      return false;
    }
    setPlan(null);
    setError(null);
    return true;
  }, [client]);

  return { plan, loading, saving, error, reload, create, createFromTemplate, replaceDay, archive };
}

export type WeekState = {
  week: Week | null;
  loading: boolean;
  error: ApiError | null;
  reload: () => Promise<void>;
};

export function useWeek(date: string = localDay()): WeekState {
  const { client, session } = useAuth();
  const [week, setWeek] = useState<Week | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiError | null>(null);

  const reload = useCallback(async (): Promise<void> => {
    if (!session) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const result = await client.week(date);
    setLoading(false);
    if (result.ok) {
      setWeek(result.value);
      setError(null);
    } else {
      setError(result.error);
    }
  }, [client, date, session]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { week, loading, error, reload };
}

export type TemplatesState = {
  items: PlanTemplate[];
  /** Цель, по которой отсортированы шаблоны; пусто — цель не выбрана. */
  goal: string;
  loading: boolean;
  error: ApiError | null;
};

export function usePlanTemplates(): TemplatesState {
  const { client, session } = useAuth();
  const [items, setItems] = useState<PlanTemplate[]>([]);
  const [goal, setGoal] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiError | null>(null);

  useEffect(() => {
    let alive = true;
    if (!session) {
      setLoading(false);
      return;
    }
    void client.planTemplates().then((result) => {
      if (!alive) return;
      setLoading(false);
      if (result.ok) {
        setItems(result.value.items);
        setGoal(result.value.goal);
      } else {
        setError(result.error);
      }
    });
    return () => {
      alive = false;
    };
  }, [client, session]);

  return { items, goal, loading, error };
}
