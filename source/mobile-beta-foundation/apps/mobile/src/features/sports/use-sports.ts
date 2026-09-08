import type { ApiError, SportSession, SportSessionInput, SportTotals } from "@athletica/api-client";
import { useCallback, useEffect, useState } from "react";

import { useAuth } from "../auth/auth-context.tsx";

/**
 * Тренировки вне зала на клиенте.
 *
 * Запись безопасна к повтору: идентификатор придумывает устройство, и обрыв
 * связи у бортика бассейна не теряет тренировку и не заводит вторую.
 */

export type SportLogState = {
  sessions: SportSession[];
  loading: boolean;
  saving: boolean;
  error: ApiError | null;
  log: (input: SportSessionInput) => Promise<boolean>;
  reload: () => Promise<void>;
};

export function useSportLog(sport?: string, limit = 20): SportLogState {
  const { client, session } = useAuth();
  const [sessions, setSessions] = useState<SportSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  const reload = useCallback(async (): Promise<void> => {
    if (!session) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const result = await client.sportSessions({ sport, limit });
    setLoading(false);
    if (result.ok) {
      setSessions(result.value);
      setError(null);
    } else {
      setError(result.error);
    }
  }, [client, limit, session, sport]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const log = useCallback(
    async (input: SportSessionInput): Promise<boolean> => {
      setSaving(true);
      const result = await client.logSportSession(input);
      setSaving(false);
      if (!result.ok) {
        setError(result.error);
        return false;
      }
      setSessions((prev) => {
        // Повтор возвращает уже записанное занятие: в ленте оно должно
        // остаться одним.
        const without = prev.filter((entry) => entry.id !== result.value.session.id);
        return [result.value.session, ...without];
      });
      setError(null);
      return true;
    },
    [client]
  );

  return { sessions, loading, saving, error, log, reload };
}

export type SportTotalsState = {
  totals: SportTotals | null;
  loading: boolean;
  error: ApiError | null;
  reload: () => Promise<void>;
};

export function useSportTotals(query: { from?: string; to?: string } = {}): SportTotalsState {
  const { client, session } = useAuth();
  const [totals, setTotals] = useState<SportTotals | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiError | null>(null);
  const { from, to } = query;

  const reload = useCallback(async (): Promise<void> => {
    if (!session) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const result = await client.sportTotals({ from, to });
    setLoading(false);
    if (result.ok) {
      setTotals(result.value);
      setError(null);
    } else {
      setError(result.error);
    }
  }, [client, from, session, to]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { totals, loading, error, reload };
}
