import type { ApiError, CheckInHistoryEntry, CheckInInput, Today } from "@athletica/api-client";
import { useCallback, useEffect, useState } from "react";

import { useAuth } from "../auth/auth-context.tsx";
import { localDay } from "./local-day.ts";

/**
 * Готовность и восстановление на клиенте.
 *
 * Ни одного значения по умолчанию: пока сервер не вернул готовность, её нет, и
 * экран говорит это словами. Балл ноль и отсутствие балла — разные вещи, и
 * состояние здесь их не смешивает.
 */

export type TodayState = {
  today: Today | null;
  loading: boolean;
  error: ApiError | null;
  reload: () => Promise<void>;
};

export function useToday(date: string = localDay()): TodayState {
  const { client, session } = useAuth();
  const [today, setToday] = useState<Today | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiError | null>(null);

  const reload = useCallback(async (): Promise<void> => {
    if (!session) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const result = await client.today(date);
    setLoading(false);
    if (result.ok) {
      setToday(result.value);
      setError(null);
    } else {
      // Сбой чтения не превращается в «готовность отсутствует»: это разные
      // сообщения, и человек имеет право знать, что именно случилось.
      setError(result.error);
    }
  }, [client, date, session]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { today, loading, error, reload };
}

export type CheckInState = {
  today: Today | null;
  loading: boolean;
  saving: boolean;
  error: ApiError | null;
  /** true, когда сервер принял ответы. */
  save: (input: CheckInInput) => Promise<boolean>;
  reload: () => Promise<void>;
};

export function useCheckIn(date: string = localDay()): CheckInState {
  const { client, session } = useAuth();
  const [today, setToday] = useState<Today | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  const reload = useCallback(async (): Promise<void> => {
    if (!session) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const result = await client.checkIn(date);
    setLoading(false);
    if (result.ok) {
      setToday(result.value);
      setError(null);
    } else {
      setError(result.error);
    }
  }, [client, date, session]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const save = useCallback(
    async (input: CheckInInput): Promise<boolean> => {
      setSaving(true);
      const result = await client.saveCheckIn({ ...input, date });
      setSaving(false);
      if (!result.ok) {
        setError(result.error);
        return false;
      }
      setToday(result.value.today);
      setError(null);
      return true;
    },
    [client, date]
  );

  return { today, loading, saving, error, save, reload };
}

export type CheckInHistoryState = {
  items: CheckInHistoryEntry[];
  loading: boolean;
  error: ApiError | null;
  reload: () => Promise<void>;
};

export function useCheckInHistory(limit = 14): CheckInHistoryState {
  const { client, session } = useAuth();
  const [items, setItems] = useState<CheckInHistoryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiError | null>(null);

  const reload = useCallback(async (): Promise<void> => {
    if (!session) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const result = await client.checkInHistory(limit);
    setLoading(false);
    if (result.ok) {
      setItems(result.value);
      setError(null);
    } else {
      setError(result.error);
    }
  }, [client, limit, session]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { items, loading, error, reload };
}
