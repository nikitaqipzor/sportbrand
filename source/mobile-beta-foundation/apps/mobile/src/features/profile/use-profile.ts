import type {
  ApiError,
  ExerciseCode,
  Goal,
  Onboarding,
  Profile,
  ProfilePatch,
  Restriction,
  RestrictionInput,
  UserSport
} from "@athletica/api-client";
import { useCallback, useEffect, useRef, useState } from "react";

import { useAuth } from "../auth/auth-context.tsx";
import { useExerciseDictionaries } from "../catalog/use-catalog.ts";

/**
 * Домен «Профиль и цели» на клиенте.
 *
 * Здесь нет ни одного значения по умолчанию, придуманного приложением: пустой
 * профиль показывается пустым. Правило проекта — экран никогда не показывает
 * выдуманное число — для профиля значит, что «рост не указан» рисуется
 * прочерком, а не средним ростом по популяции.
 *
 * Ничего из этого не кэшируется в SQLite: профиль читается по требованию и
 * только онлайн. Офлайн-очередь существует для подходов, которые человек
 * записывает в зале без связи; менять цель без связи — не тот сценарий, ради
 * которого стоит заводить второй источник истины.
 */

export type ProfileState = {
  profile: Profile | null;
  loading: boolean;
  error: ApiError | null;
  saving: boolean;
  /** Возвращает true, когда сервер принял изменение. */
  save: (patch: ProfilePatch) => Promise<boolean>;
  reload: () => Promise<void>;
};

export function useProfile(): ProfileState {
  const { client, session } = useAuth();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const reload = useCallback(async (): Promise<void> => {
    if (!session) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const result = await client.profile();
    if (!alive.current) return;
    setLoading(false);
    if (result.ok) {
      setProfile(result.value);
      setError(null);
    } else {
      setError(result.error);
    }
  }, [client, session]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const save = useCallback(
    async (patch: ProfilePatch): Promise<boolean> => {
      setSaving(true);
      const result = await client.updateProfile(patch);
      if (!alive.current) return result.ok;
      setSaving(false);
      if (!result.ok) {
        // Отказ не стирает то, что человек уже видел на экране: он вернётся
        // к своим данным, а не к пустой форме.
        setError(result.error);
        return false;
      }
      setProfile(result.value);
      setError(null);
      return true;
    },
    [client]
  );

  return { profile, loading, error, saving, save, reload };
}

export type GoalStateHook = {
  current: Goal | null;
  history: Goal[];
  loading: boolean;
  saving: boolean;
  error: ApiError | null;
  /** true — цель действительно сменилась; false — выбрана та же самая. */
  choose: (code: string) => Promise<boolean>;
  reload: () => Promise<void>;
};

export function useGoal(): GoalStateHook {
  const { client, session } = useAuth();
  const [current, setCurrent] = useState<Goal | null>(null);
  const [history, setHistory] = useState<Goal[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  const reload = useCallback(async (): Promise<void> => {
    if (!session) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const result = await client.goal();
    setLoading(false);
    if (result.ok) {
      setCurrent(result.value.current);
      setHistory(result.value.history);
      setError(null);
    } else {
      setError(result.error);
    }
  }, [client, session]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const choose = useCallback(
    async (code: string): Promise<boolean> => {
      setSaving(true);
      const result = await client.setGoal(code);
      setSaving(false);
      if (!result.ok) {
        setError(result.error);
        return false;
      }
      setCurrent(result.value.goal);
      setError(null);
      // Историю перечитываем только когда цель сменилась: повтор той же цели
      // события не создал, и показывать в истории нечего.
      if (result.value.changed) await reload();
      return true;
    },
    [client, reload]
  );

  return { current, history, loading, saving, error, choose, reload };
}

export type SportsState = {
  items: UserSport[];
  loading: boolean;
  saving: boolean;
  error: ApiError | null;
  /** Порядок кодов и есть приоритет: первый в списке — основной вид спорта. */
  replace: (codes: string[]) => Promise<boolean>;
  reload: () => Promise<void>;
};

export function useSports(): SportsState {
  const { client, session } = useAuth();
  const [items, setItems] = useState<UserSport[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  const reload = useCallback(async (): Promise<void> => {
    if (!session) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const result = await client.sports();
    setLoading(false);
    if (result.ok) {
      setItems(result.value);
      setError(null);
    } else {
      setError(result.error);
    }
  }, [client, session]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const replace = useCallback(
    async (codes: string[]): Promise<boolean> => {
      setSaving(true);
      const result = await client.replaceSports(codes.map((code, index) => ({ code, priority: index + 1 })));
      setSaving(false);
      if (!result.ok) {
        setError(result.error);
        return false;
      }
      setItems(result.value);
      setError(null);
      return true;
    },
    [client]
  );

  return { items, loading, saving, error, replace, reload };
}

export type RestrictionsState = {
  items: Restriction[];
  active: Restriction[];
  loading: boolean;
  saving: boolean;
  error: ApiError | null;
  add: (input: RestrictionInput) => Promise<boolean>;
  /** Ограничение закрывается, а не удаляется: план строился с его учётом. */
  close: (restrictionId: string) => Promise<boolean>;
  reload: () => Promise<void>;
};

export function useRestrictions(): RestrictionsState {
  const { client, session } = useAuth();
  const [items, setItems] = useState<Restriction[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  const reload = useCallback(async (): Promise<void> => {
    if (!session) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const result = await client.restrictions();
    setLoading(false);
    if (result.ok) {
      setItems(result.value);
      setError(null);
    } else {
      setError(result.error);
    }
  }, [client, session]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const add = useCallback(
    async (input: RestrictionInput): Promise<boolean> => {
      setSaving(true);
      const result = await client.addRestriction(input);
      setSaving(false);
      if (!result.ok) {
        setError(result.error);
        return false;
      }
      setItems((prev) => [...prev, result.value]);
      setError(null);
      return true;
    },
    [client]
  );

  const close = useCallback(
    async (restrictionId: string): Promise<boolean> => {
      setSaving(true);
      const result = await client.updateRestriction(restrictionId, { active: false });
      setSaving(false);
      if (!result.ok) {
        setError(result.error);
        return false;
      }
      const closed = result.value;
      setItems((prev) => prev.map((item) => (item.id === closed.id ? closed : item)));
      setError(null);
      return true;
    },
    [client]
  );

  return { items, active: items.filter((item) => item.active), loading, saving, error, add, close, reload };
}

export type OnboardingState = {
  state: Onboarding | null;
  loading: boolean;
  error: ApiError | null;
  reload: () => Promise<void>;
};

/**
 * Состояние онбординга приходит с сервера целиком. Клиент не складывает
 * «пройден» из своих кусочков: правило одно и живёт в одном месте.
 */
export function useOnboarding(): OnboardingState {
  const { client, session } = useAuth();
  const [state, setState] = useState<Onboarding | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiError | null>(null);

  const reload = useCallback(async (): Promise<void> => {
    if (!session) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const result = await client.onboarding();
    setLoading(false);
    if (result.ok) {
      setState(result.value);
      setError(null);
    } else {
      // Сбой чтения не запирает человека в онбординге и не выкидывает из
      // него: экран решает сам, а состояние остаётся неизвестным.
      setError(result.error);
    }
  }, [client, session]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { state, loading, error, reload };
}

export type CodeList = { items: ExerciseCode[]; loading: boolean };

/**
 * Список кодов одного словаря с сервера. Экраны цели, видов спорта и
 * ограничений строятся отсюда, а не из зашитого перечня: словарь меняется
 * миграцией, и зашитая копия разъедется молча.
 */
export function useCodes(kind: string): CodeList {
  const { dictionaries, loading } = useExerciseDictionaries();
  const found = dictionaries.find((dictionary) => dictionary.kind === kind);
  return { items: found?.items ?? [], loading };
}
