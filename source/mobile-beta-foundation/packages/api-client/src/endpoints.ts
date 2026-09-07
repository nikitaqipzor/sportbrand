import { createHttpClient, type HttpClient, type HttpClientOptions, type HttpSuccess } from "./http.ts";
import { fail, ok, type ApiResult } from "./errors.ts";
import type {
  Credentials,
  DeleteSetOutcome,
  EditSetOutcome,
  ExerciseCard,
  ExerciseDictionary,
  ExercisePage,
  ExerciseQuery,
  CheckIn,
  CheckInHistoryEntry,
  CheckInInput,
  Goal,
  GoalState,
  Meal,
  MealInput,
  NutritionDay,
  Health,
  LogSetOutcome,
  Onboarding,
  Plan,
  PlanDay,
  PlanDayInput,
  PlanTemplate,
  Profile,
  ProfilePatch,
  Progress,
  ProgressQuery,
  Restriction,
  RestrictionInput,
  RestrictionPatch,
  Session,
  SportSession,
  SportSessionInput,
  SportSessionQuery,
  SportTotals,
  Today,
  Week,
  User,
  UserSport,
  Workout,
  WorkoutDetail,
  WorkoutListQuery,
  WorkoutPage,
  WorkoutSet,
  WorkoutSetInput,
  WorkoutSetPatch,
  WorkoutStatus
} from "./types.ts";

export type ApiClientOptions = HttpClientOptions;

/**
 * Слово, которым подтверждается удаление аккаунта.
 *
 * Оно часть контракта, а не текст кнопки: если приложение и сервер начнут
 * ждать разные слова, удаление молча перестанет работать. Экран показывает
 * именно эту строку.
 */
export const DELETE_ACCOUNT_CONFIRMATION = "УДАЛИТЬ";

const bearer = (accessToken: string): Record<string, string> => ({ authorization: `Bearer ${accessToken}` });

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Ответ разобран как объект — иначе это сломанный сервер, а не наши данные. */
function asObject<T>(result: ApiResult<HttpSuccess>): ApiResult<{ status: number; body: T }> {
  if (!result.ok) return fail(result.error);
  if (!isObject(result.value.body)) {
    return fail({
      kind: "server",
      status: result.value.status,
      code: "internal_error",
      message: "response body is not a JSON object",
      attempts: 1
    });
  }
  return ok({ status: result.value.status, body: result.value.body as T });
}

export type ApiClient = {
  http: HttpClient;
  health: () => Promise<ApiResult<Health>>;
  register: (credentials: Credentials) => Promise<ApiResult<Session>>;
  login: (credentials: Credentials) => Promise<ApiResult<Session>>;
  refresh: (refreshToken: string) => Promise<ApiResult<Session>>;
  me: (accessToken: string) => Promise<ApiResult<User>>;
  /**
   * Создание идемпотентно, когда клиент сам называет тренировку: повтор с тем
   * же id возвращает сохранённую (200), а не заводит вторую сессию. Без этого
   * тренировку нельзя начать без связи.
   */
  createWorkout: (accessToken: string, input?: { id?: string; title?: string }) => Promise<ApiResult<Workout>>;
  logSet: (accessToken: string, workoutId: string, input: WorkoutSetInput) => Promise<ApiResult<LogSetOutcome>>;
  listSets: (accessToken: string, workoutId: string) => Promise<ApiResult<WorkoutSet[]>>;
  logout: (refreshToken: string, allSessions?: boolean) => Promise<ApiResult<void>>;
  /**
   * Удалить аккаунт и всё, что в нём. Пароль обязателен: токена доступа для
   * уничтожения мало.
   */
  deleteAccount: (accessToken: string, password: string) => Promise<ApiResult<void>>;
  logoutAll: (accessToken: string) => Promise<ApiResult<void>>;
  listWorkouts: (accessToken: string, query?: WorkoutListQuery) => Promise<ApiResult<WorkoutPage>>;
  getWorkout: (accessToken: string, workoutId: string) => Promise<ApiResult<WorkoutDetail>>;
  setWorkoutStatus: (accessToken: string, workoutId: string, status: WorkoutStatus) => Promise<ApiResult<Workout>>;
  progress: (accessToken: string, query?: ProgressQuery) => Promise<ApiResult<Progress>>;
  editSet: (accessToken: string, workoutId: string, setId: string, patch: WorkoutSetPatch) => Promise<ApiResult<EditSetOutcome>>;
  deleteSet: (accessToken: string, workoutId: string, setId: string, clientMutationId: string) => Promise<ApiResult<DeleteSetOutcome>>;
  listExercises: (accessToken: string, query?: ExerciseQuery) => Promise<ApiResult<ExercisePage>>;
  getExercise: (accessToken: string, exerciseId: string) => Promise<ApiResult<ExerciseCard>>;
  exerciseDictionaries: (accessToken: string) => Promise<ApiResult<ExerciseDictionary[]>>;
  profile: (accessToken: string) => Promise<ApiResult<Profile>>;
  updateProfile: (accessToken: string, patch: ProfilePatch) => Promise<ApiResult<Profile>>;
  goal: (accessToken: string) => Promise<ApiResult<GoalState>>;
  /**
   * Повтор уже действующей цели возвращает changed: false. Экран обязан
   * различать это от смены: история не должна показывать событие, которого
   * не было.
   */
  setGoal: (accessToken: string, code: string) => Promise<ApiResult<{ goal: Goal; changed: boolean }>>;
  sports: (accessToken: string) => Promise<ApiResult<UserSport[]>>;
  replaceSports: (accessToken: string, items: UserSport[]) => Promise<ApiResult<UserSport[]>>;
  restrictions: (accessToken: string) => Promise<ApiResult<Restriction[]>>;
  addRestriction: (accessToken: string, input: RestrictionInput) => Promise<ApiResult<Restriction>>;
  updateRestriction: (accessToken: string, restrictionId: string, patch: RestrictionPatch) => Promise<ApiResult<Restriction>>;
  onboarding: (accessToken: string) => Promise<ApiResult<Onboarding>>;
  /** Утро одного дня. Незаполненное отвечает 200 с checkIn: null. */
  checkIn: (accessToken: string, date?: string) => Promise<ApiResult<Today>>;
  /**
   * Записать или исправить утро. changed различает «день появился в истории»
   * (201) и «день изменился» (200) — по коду ответа это единственный признак.
   */
  saveCheckIn: (accessToken: string, input: CheckInInput) => Promise<ApiResult<{ today: Today; created: boolean }>>;
  checkInHistory: (accessToken: string, limit?: number) => Promise<ApiResult<CheckInHistoryEntry[]>>;
  /** Готовность и тренировка, которую она изменила, одним ответом. */
  today: (accessToken: string, date?: string) => Promise<ApiResult<Today>>;
  /** Действующая программа; null — её ещё не собрали. */
  plan: (accessToken: string) => Promise<ApiResult<Plan | null>>;
  createPlan: (accessToken: string, name: string, days: PlanDayInput[]) => Promise<ApiResult<Plan>>;
  planTemplates: (accessToken: string) => Promise<ApiResult<{ goal: string; items: PlanTemplate[] }>>;
  createPlanFromTemplate: (accessToken: string, template: string, exercises: string[]) => Promise<ApiResult<Plan>>;
  replacePlanDay: (accessToken: string, weekday: number, day: PlanDayInput) => Promise<ApiResult<PlanDay>>;
  archivePlan: (accessToken: string) => Promise<ApiResult<void>>;
  /** Неделя: план и журнал раздельно. */
  week: (accessToken: string, date?: string) => Promise<ApiResult<Week>>;
  /** День питания: что записано и сколько выпито. */
  nutrition: (accessToken: string, date?: string) => Promise<ApiResult<NutritionDay>>;
  addMeal: (accessToken: string, input: MealInput) => Promise<ApiResult<{ meal: Meal; created: boolean }>>;
  deleteMeal: (accessToken: string, entryId: string) => Promise<ApiResult<void>>;
  setWater: (accessToken: string, waterMl: number, date?: string) => Promise<ApiResult<NutritionDay>>;
  /**
   * Записать занятие вне зала. created различает «занятие появилось» (201) и
   * «это был повтор» (200) — у бортика бассейна связи обычно нет.
   */
  logSportSession: (
    accessToken: string,
    input: SportSessionInput
  ) => Promise<ApiResult<{ session: SportSession; created: boolean }>>;
  sportSessions: (accessToken: string, query?: SportSessionQuery) => Promise<ApiResult<SportSession[]>>;
  sportTotals: (accessToken: string, query?: { from?: string; to?: string }) => Promise<ApiResult<SportTotals>>;
};

/**
 * Строка запроса из необязательных параметров. Курсор проходит насквозь,
 * закодированный, — клиент его не разбирает и не собирает.
 */
function queryString(params: Record<string, string | number | string[] | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined) continue;
    if (Array.isArray(value)) {
      for (const entry of value) search.append(key, entry);
      continue;
    }
    search.append(key, String(value));
  }
  const rendered = search.toString();
  return rendered ? `?${rendered}` : "";
}


/**
 * Приводит ответ /today к форме, в которой отсутствие данных выражено явно.
 *
 * Ключевое здесь — readiness: undefined и null обязаны стать null, а не
 * «нулевой готовностью». Балл ноль означает «человек ответил и ему очень
 * плохо»; отсутствие балла означает «он не отвечал». Спутать эти два состояния
 * — ровно та ошибка, из-за которой из прототипа вырезали «ГОТОВНОСТЬ 78».
 */
function normalizeToday(body: Today): Today {
  return {
    date: typeof body.date === "string" ? body.date : "",
    checkIn: body.checkIn ?? null,
    readiness: body.readiness ?? null,
    session: body.session ?? null,
    adjusted: body.adjusted === true,
    suggestions: Array.isArray(body.suggestions) ? body.suggestions : []
  };
}


/**
 * Приводит день питания к форме, где отсутствие данных выражено явно.
 *
 * restingEnergy обязан остаться null, а не превратиться в ноль: ноль калорий
 * в покое — невозможное число, и показывать его вместо «посчитать нечем»
 * значило бы соврать.
 */
function normalizeNutrition(body: NutritionDay): NutritionDay {
  const totals = body.totals ?? {
    kcal: 0,
    proteinG: 0,
    fatG: 0,
    carbsG: 0,
    entries: 0,
    entriesWithNumbers: 0
  };
  return {
    date: typeof body.date === "string" ? body.date : "",
    meals: Array.isArray(body.meals) ? body.meals : [],
    waterMl: typeof body.waterMl === "number" ? body.waterMl : 0,
    totals,
    restingEnergy: body.restingEnergy ?? null
  };
}

/**
 * Методы контракта поверх HTTP-клиента. Токен передаётся явным аргументом:
 * хранением и обновлением сессии занимается createAuthClient.
 */
export function createApiClient(options: ApiClientOptions): ApiClient {
  const http = createHttpClient(options);

  const health = async (): Promise<ApiResult<Health>> => {
    // 503 — это заполненное тело Health со status: degraded, а не сбой связи,
    // поэтому ретраить его бессмысленно.
    const result = asObject<Health>(
      await http.request({ method: "GET", path: "/health", acceptStatuses: [503], retry: false })
    );
    return result.ok ? ok(result.value.body) : fail(result.error);
  };

  const session = async (path: string, body: unknown): Promise<ApiResult<Session>> => {
    // Запись без идемпотентности (регистрация, вход, ротация refresh) не
    // ретраится: повтор после обрыва может потратить токен или создать счёт.
    const result = asObject<Session>(await http.request({ method: "POST", path, body, retry: false }));
    return result.ok ? ok(result.value.body) : fail(result.error);
  };

  return {
    http,
    health,
    register: (credentials) => session("/auth/register", credentials),
    login: (credentials) => session("/auth/login", credentials),
    refresh: (refreshToken) => session("/auth/refresh", { refreshToken }),

    me: async (accessToken) => {
      const result = asObject<User>(
        await http.request({ method: "GET", path: "/auth/me", headers: bearer(accessToken) })
      );
      return result.ok ? ok(result.value.body) : fail(result.error);
    },

    createWorkout: async (accessToken, input = {}) => {
      const result = asObject<Workout>(
        await http.request({
          method: "POST",
          path: "/workouts",
          body: input,
          headers: bearer(accessToken),
          // Названная клиентом тренировка идемпотентна — повтор после обрыва
          // вернёт ту же сессию, поэтому ретрай безопасен. Безымянная завела бы
          // вторую тренировку, и ретраить её нельзя.
          retry: input.id !== undefined
        })
      );
      return result.ok ? ok(result.value.body) : fail(result.error);
    },

    logSet: async (accessToken, workoutId, input) => {
      // 409 duplicate_client_mutation — успешный исход: сервер уже принял эту
      // мутацию и вернул сохранённый подход. Ретраи здесь безопасны, потому
      // что идемпотентность гарантирует уникальный индекс в базе.
      const result = asObject<Record<string, unknown>>(
        await http.request({
          method: "POST",
          path: `/workouts/${encodeURIComponent(workoutId)}/sets`,
          body: input,
          headers: bearer(accessToken),
          acceptStatuses: [409]
        })
      );
      if (!result.ok) return fail(result.error);
      if (result.value.status === 409) {
        const stored = result.value.body["set"];
        if (!isObject(stored)) {
          return fail({
            kind: "server",
            status: 409,
            code: "duplicate_client_mutation",
            message: "409 without the stored set",
            attempts: 1
          });
        }
        return ok({ outcome: "duplicate", set: stored as unknown as WorkoutSet });
      }
      return ok({ outcome: "created", set: result.value.body as unknown as WorkoutSet });
    },

    listSets: async (accessToken, workoutId) => {
      const result = asObject<{ items?: WorkoutSet[] }>(
        await http.request({
          method: "GET",
          path: `/workouts/${encodeURIComponent(workoutId)}/sets`,
          headers: bearer(accessToken)
        })
      );
      if (!result.ok) return fail(result.error);
      return ok(Array.isArray(result.value.body.items) ? result.value.body.items : []);
    },

    // Выход намеренно не требует access-токена: выходящий клиент вполне может
    // держать протухший. Сервер отвечает 204 на любой вход, поэтому неизвестный
    // и живой токен неотличимы — эндпоинт не работает оракулом.
    // Не ретраится: повтор после обрыва пришёлся бы на уже несуществующий
    // аккаунт и вернул бы 401, который клиенту не о чем рассказывать.
    deleteAccount: async (accessToken, password) => {
      const result = await http.request({
        method: "DELETE",
        path: "/account",
        body: { password, confirm: DELETE_ACCOUNT_CONFIRMATION },
        headers: bearer(accessToken),
        retry: false
      });
      return result.ok ? ok(undefined) : fail(result.error);
    },

    logout: async (refreshToken, allSessions = false) => {
      const result = await http.request({
        method: "POST",
        path: "/auth/logout",
        body: { refreshToken, allSessions },
        retry: false
      });
      return result.ok ? ok(undefined) : fail(result.error);
    },

    logoutAll: async (accessToken) => {
      const result = await http.request({
        method: "POST",
        path: "/auth/logout-all",
        headers: bearer(accessToken),
        retry: false
      });
      return result.ok ? ok(undefined) : fail(result.error);
    },

    listWorkouts: async (accessToken, query = {}) => {
      const result = asObject<WorkoutPage>(
        await http.request({
          method: "GET",
          path: `/workouts${queryString({
            status: query.status,
            from: query.from,
            to: query.to,
            limit: query.limit,
            cursor: query.cursor
          })}`,
          headers: bearer(accessToken)
        })
      );
      if (!result.ok) return fail(result.error);
      const body = result.value.body;
      return ok({
        items: Array.isArray(body.items) ? body.items : [],
        nextCursor: typeof body.nextCursor === "string" ? body.nextCursor : null
      });
    },

    getWorkout: async (accessToken, workoutId) => {
      const result = asObject<WorkoutDetail>(
        await http.request({
          method: "GET",
          path: `/workouts/${encodeURIComponent(workoutId)}`,
          headers: bearer(accessToken)
        })
      );
      if (!result.ok) return fail(result.error);
      const body = result.value.body;
      return ok({
        ...body,
        sets: Array.isArray(body.sets) ? body.sets : [],
        totals: body.totals ?? { sets: 0, repetitions: 0, volumeKg: 0 }
      });
    },

    // Недопустимый переход — 409 invalid_transition, обычная клиентская
    // ошибка: экран показывает причину, а не считает это сбоем связи.
    setWorkoutStatus: async (accessToken, workoutId, status) => {
      const result = asObject<Workout>(
        await http.request({
          method: "POST",
          path: `/workouts/${encodeURIComponent(workoutId)}/status`,
          headers: bearer(accessToken),
          body: { status },
          retry: false
        })
      );
      return result.ok ? ok(result.value.body) : fail(result.error);
    },

    // Правка идемпотентна так же, как запись: сервер занимает clientMutationId
    // и применяет изменение в одной транзакции. Поэтому 409 здесь — не сбой, а
    // сообщение «уже применено», и очередь обязана снять элемент.
    editSet: async (accessToken, workoutId, setId, patch) => {
      const result = asObject<Record<string, unknown>>(
        await http.request({
          method: "PATCH",
          path: `/workouts/${encodeURIComponent(workoutId)}/sets/${encodeURIComponent(setId)}`,
          body: patch,
          headers: bearer(accessToken),
          acceptStatuses: [409],
          // Ретрай безопасен ровно потому, что мутация названа и идемпотентна.
          retry: true
        })
      );
      if (!result.ok) return fail(result.error);

      if (result.value.status === 409) {
        const body = result.value.body;
        const code = isObject(body["error"]) ? (body["error"] as Record<string, unknown>)["code"] : undefined;

        // Подход уже удалён: править нечего, состояние сошлось. Показывать это
        // пользователю как поломку нечестно — он ничего не сломал.
        if (code === "set_deleted") return ok({ outcome: "gone" });

        // Тренировка отменена — правка невозможна и никогда не станет
        // возможной. Это постоянная ошибка, её обязан увидеть вызывающий.
        if (code === "workout_not_editable") {
          return fail({
            kind: "client",
            status: 409,
            code: "workout_not_editable",
            message: "workout is not editable",
            details: []
          });
        }

        const stored = body["set"];
        if (!isObject(stored)) {
          return fail({
            kind: "server",
            status: 409,
            code: "duplicate_client_mutation",
            message: "409 without the stored set",
            attempts: 1
          });
        }
        return ok({ outcome: "duplicate", set: stored as unknown as WorkoutSet });
      }

      return ok({ outcome: "updated", set: result.value.body as unknown as WorkoutSet });
    },

    // Повтор удаления отвечает 200, а не 409: запрошенное состояние уже
    // наступило. Клиенту незачем различать первый раз и повтор — исход один.
    deleteSet: async (accessToken, workoutId, setId, clientMutationId) => {
      const result = asObject<WorkoutSet>(
        await http.request({
          method: "DELETE",
          path: `/workouts/${encodeURIComponent(workoutId)}/sets/${encodeURIComponent(setId)}`,
          body: { clientMutationId },
          headers: bearer(accessToken),
          retry: true
        })
      );
      return result.ok ? ok({ outcome: "deleted", set: result.value.body }) : fail(result.error);
    },

    listExercises: async (accessToken, query = {}) => {
      const result = asObject<ExercisePage>(
        await http.request({
          method: "GET",
          path: `/exercises${queryString({
            sport: query.sport,
            section: query.section,
            equipment: query.equipment,
            muscle: query.muscle,
            difficulty: query.difficulty,
            q: query.q,
            limit: query.limit,
            cursor: query.cursor
          })}`,
          headers: bearer(accessToken)
        })
      );
      if (!result.ok) return fail(result.error);
      const body = result.value.body;
      return ok({
        items: Array.isArray(body.items) ? body.items : [],
        nextCursor: typeof body.nextCursor === "string" ? body.nextCursor : null
      });
    },

    getExercise: async (accessToken, exerciseId) => {
      const result = asObject<ExerciseCard>(
        await http.request({
          method: "GET",
          path: `/exercises/${encodeURIComponent(exerciseId)}`,
          headers: bearer(accessToken)
        })
      );
      return result.ok ? ok(result.value.body) : fail(result.error);
    },

    // Справочники отдаются целиком, включая пустые: экран обязан отличать
    // «значений пока нет» от «такого фильтра не существует».
    exerciseDictionaries: async (accessToken) => {
      const result = asObject<{ dictionaries?: ExerciseDictionary[] }>(
        await http.request({ method: "GET", path: "/exercise-dictionaries", headers: bearer(accessToken) })
      );
      if (!result.ok) return fail(result.error);
      return ok(Array.isArray(result.value.body.dictionaries) ? result.value.body.dictionaries : []);
    },

    profile: async (accessToken) => {
      const result = asObject<Profile>(
        await http.request({ method: "GET", path: "/profile", headers: bearer(accessToken) })
      );
      return result.ok ? ok(result.value.body) : fail(result.error);
    },

    // PATCH передаётся ровно как собран: ключ, которого нет в объекте, до
    // сервера не доедет, а явный null доедет и очистит поле. Никакой нормализации.
    updateProfile: async (accessToken, patch) => {
      const result = asObject<Profile>(
        await http.request({ method: "PATCH", path: "/profile", body: patch, headers: bearer(accessToken), retry: false })
      );
      return result.ok ? ok(result.value.body) : fail(result.error);
    },

    goal: async (accessToken) => {
      const result = asObject<GoalState>(
        await http.request({ method: "GET", path: "/profile/goal", headers: bearer(accessToken) })
      );
      if (!result.ok) return fail(result.error);
      const body = result.value.body;
      return ok({ current: body.current ?? null, history: Array.isArray(body.history) ? body.history : [] });
    },

    // 201 — цель сменилась, 200 — это та же цель. Различие видно только по
    // коду ответа, поэтому 200 приходится принимать явно.
    setGoal: async (accessToken, code) => {
      const result = asObject<Goal>(
        await http.request({
          method: "PUT",
          path: "/profile/goal",
          body: { code },
          headers: bearer(accessToken),
          retry: false
        })
      );
      if (!result.ok) return fail(result.error);
      return ok({ goal: result.value.body, changed: result.value.status === 201 });
    },

    sports: async (accessToken) => {
      const result = asObject<{ items?: UserSport[] }>(
        await http.request({ method: "GET", path: "/profile/sports", headers: bearer(accessToken) })
      );
      if (!result.ok) return fail(result.error);
      return ok(Array.isArray(result.value.body.items) ? result.value.body.items : []);
    },

    replaceSports: async (accessToken, items) => {
      const result = asObject<{ items?: UserSport[] }>(
        await http.request({
          method: "PUT",
          path: "/profile/sports",
          body: { items },
          headers: bearer(accessToken),
          retry: false
        })
      );
      if (!result.ok) return fail(result.error);
      return ok(Array.isArray(result.value.body.items) ? result.value.body.items : []);
    },

    restrictions: async (accessToken) => {
      const result = asObject<{ items?: Restriction[] }>(
        await http.request({ method: "GET", path: "/profile/restrictions", headers: bearer(accessToken) })
      );
      if (!result.ok) return fail(result.error);
      return ok(Array.isArray(result.value.body.items) ? result.value.body.items : []);
    },

    // Добавление не ретраится: у него нет ключа идемпотентности, и повтор
    // после обрыва завёл бы вторую запись о той же травме.
    addRestriction: async (accessToken, input) => {
      const result = asObject<Restriction>(
        await http.request({
          method: "POST",
          path: "/profile/restrictions",
          body: input,
          headers: bearer(accessToken),
          retry: false
        })
      );
      return result.ok ? ok(result.value.body) : fail(result.error);
    },

    updateRestriction: async (accessToken, restrictionId, patch) => {
      const result = asObject<Restriction>(
        await http.request({
          method: "PATCH",
          path: `/profile/restrictions/${encodeURIComponent(restrictionId)}`,
          body: patch,
          headers: bearer(accessToken),
          retry: false
        })
      );
      return result.ok ? ok(result.value.body) : fail(result.error);
    },

    onboarding: async (accessToken) => {
      const result = asObject<Onboarding>(
        await http.request({ method: "GET", path: "/onboarding", headers: bearer(accessToken) })
      );
      return result.ok ? ok(result.value.body) : fail(result.error);
    },

    checkIn: async (accessToken, date) => {
      const result = asObject<Today>(
        await http.request({
          method: "GET",
          path: `/recovery/check-in${queryString({ date })}`,
          headers: bearer(accessToken)
        })
      );
      return result.ok ? ok(normalizeToday(result.value.body)) : fail(result.error);
    },

    // Не ретраится: повтор после обрыва перезаписал бы утро ответами, которые
    // человек, возможно, уже успел исправить с другого устройства.
    saveCheckIn: async (accessToken, input) => {
      const result = asObject<Today>(
        await http.request({
          method: "PUT",
          path: "/recovery/check-in",
          body: input,
          headers: bearer(accessToken),
          retry: false
        })
      );
      if (!result.ok) return fail(result.error);
      return ok({ today: normalizeToday(result.value.body), created: result.value.status === 201 });
    },

    checkInHistory: async (accessToken, limit) => {
      const result = asObject<{ items?: CheckInHistoryEntry[] }>(
        await http.request({
          method: "GET",
          path: `/recovery/history${queryString({ limit })}`,
          headers: bearer(accessToken)
        })
      );
      if (!result.ok) return fail(result.error);
      return ok(Array.isArray(result.value.body.items) ? result.value.body.items : []);
    },

    today: async (accessToken, date) => {
      const result = asObject<Today>(
        await http.request({ method: "GET", path: `/today${queryString({ date })}`, headers: bearer(accessToken) })
      );
      return result.ok ? ok(normalizeToday(result.value.body)) : fail(result.error);
    },

    plan: async (accessToken) => {
      const result = asObject<{ plan?: Plan | null }>(
        await http.request({ method: "GET", path: "/plan", headers: bearer(accessToken) })
      );
      // Отсутствие программы — это null, а не пустая программа: экран
      // предлагает её собрать, а не рисует неделю без единого дня.
      return result.ok ? ok(result.value.body.plan ?? null) : fail(result.error);
    },

    createPlan: async (accessToken, name, days) => {
      const result = asObject<{ plan?: Plan }>(
        await http.request({
          method: "POST",
          path: "/plan",
          body: { name, days },
          headers: bearer(accessToken),
          retry: false
        })
      );
      if (!result.ok) return fail(result.error);
      const plan = result.value.body.plan;
      if (!plan) {
        return fail({
          kind: "server",
          status: result.value.status,
          code: "internal_error",
          message: "план создан, но не вернулся в ответе",
          attempts: 1
        });
      }
      return ok(plan);
    },

    planTemplates: async (accessToken) => {
      const result = asObject<{ goal?: string; items?: PlanTemplate[] }>(
        await http.request({ method: "GET", path: "/plan/templates", headers: bearer(accessToken) })
      );
      if (!result.ok) return fail(result.error);
      return ok({
        goal: typeof result.value.body.goal === "string" ? result.value.body.goal : "",
        items: Array.isArray(result.value.body.items) ? result.value.body.items : []
      });
    },

    createPlanFromTemplate: async (accessToken, template, exercises) => {
      const result = asObject<{ plan?: Plan }>(
        await http.request({
          method: "POST",
          path: "/plan/from-template",
          body: { template, exercises },
          headers: bearer(accessToken),
          retry: false
        })
      );
      if (!result.ok) return fail(result.error);
      const plan = result.value.body.plan;
      if (!plan) {
        return fail({
          kind: "server",
          status: result.value.status,
          code: "internal_error",
          message: "программа создана, но не вернулась в ответе",
          attempts: 1
        });
      }
      return ok(plan);
    },

    replacePlanDay: async (accessToken, weekday, day) => {
      const result = asObject<PlanDay>(
        await http.request({
          method: "PUT",
          path: `/plan/days/${encodeURIComponent(String(weekday))}`,
          body: day,
          headers: bearer(accessToken),
          retry: false
        })
      );
      return result.ok ? ok(result.value.body) : fail(result.error);
    },

    archivePlan: async (accessToken) => {
      const result = await http.request({
        method: "DELETE",
        path: "/plan",
        headers: bearer(accessToken),
        retry: false
      });
      return result.ok ? ok(undefined) : fail(result.error);
    },

    week: async (accessToken, date) => {
      const result = asObject<Week>(
        await http.request({ method: "GET", path: `/week${queryString({ date })}`, headers: bearer(accessToken) })
      );
      if (!result.ok) return fail(result.error);
      const body = result.value.body;
      return ok({
        ...body,
        plan: body.plan ?? null,
        days: Array.isArray(body.days) ? body.days.map((day) => ({ ...day, planned: day.planned ?? null })) : [],
        plannedSessions: body.plannedSessions ?? 0,
        completedSessions: body.completedSessions ?? 0
      });
    },

    // Ретраи безопасны: идентификатор придумал клиент, и повтор возвращает
    // ту же запись. Именно поэтому здесь, в отличие от прочих записей, они
    // не отключены.
    logSportSession: async (accessToken, input) => {
      const result = asObject<SportSession>(
        await http.request({
          method: "POST",
          path: "/sport-sessions",
          body: input,
          headers: bearer(accessToken)
        })
      );
      if (!result.ok) return fail(result.error);
      return ok({ session: result.value.body, created: result.value.status === 201 });
    },

    sportSessions: async (accessToken, query = {}) => {
      const result = asObject<{ items?: SportSession[] }>(
        await http.request({
          method: "GET",
          path: `/sport-sessions${queryString({
            sport: query.sport,
            from: query.from,
            to: query.to,
            limit: query.limit
          })}`,
          headers: bearer(accessToken)
        })
      );
      if (!result.ok) return fail(result.error);
      return ok(Array.isArray(result.value.body.items) ? result.value.body.items : []);
    },

    sportTotals: async (accessToken, query = {}) => {
      const result = asObject<SportTotals>(
        await http.request({
          method: "GET",
          path: `/sport-totals${queryString({ from: query.from, to: query.to })}`,
          headers: bearer(accessToken)
        })
      );
      if (!result.ok) return fail(result.error);
      const body = result.value.body;
      return ok({
        from: body.from ?? "",
        to: body.to ?? "",
        items: Array.isArray(body.items) ? body.items : []
      });
    },

    nutrition: async (accessToken, date) => {
      const result = asObject<NutritionDay>(
        await http.request({
          method: "GET",
          path: `/nutrition${queryString({ date })}`,
          headers: bearer(accessToken)
        })
      );
      return result.ok ? ok(normalizeNutrition(result.value.body)) : fail(result.error);
    },

    // Ретраи безопасны: идентификатор придумал клиент, и повтор вернёт ту же
    // запись, а не вторую порцию.
    addMeal: async (accessToken, input) => {
      const result = asObject<Meal>(
        await http.request({
          method: "POST",
          path: "/nutrition/meals",
          body: input,
          headers: bearer(accessToken)
        })
      );
      if (!result.ok) return fail(result.error);
      return ok({ meal: result.value.body, created: result.value.status === 201 });
    },

    deleteMeal: async (accessToken, entryId) => {
      const result = await http.request({
        method: "DELETE",
        path: `/nutrition/meals/${encodeURIComponent(entryId)}`,
        headers: bearer(accessToken),
        retry: false
      });
      return result.ok ? ok(undefined) : fail(result.error);
    },

    // Вода заменяется целиком, поэтому повтор безопасен по построению.
    setWater: async (accessToken, waterMl, date) => {
      const result = asObject<NutritionDay>(
        await http.request({
          method: "PUT",
          path: "/nutrition/water",
          body: { waterMl, date },
          headers: bearer(accessToken)
        })
      );
      return result.ok ? ok(normalizeNutrition(result.value.body)) : fail(result.error);
    },

    progress: async (accessToken, query = {}) => {
      const result = asObject<Progress>(
        await http.request({
          method: "GET",
          path: `/progress${queryString({ from: query.from, to: query.to, exerciseLimit: query.exerciseLimit })}`,
          headers: bearer(accessToken)
        })
      );
      if (!result.ok) return fail(result.error);
      const body = result.value.body;
      return ok({
        ...body,
        strength: Array.isArray(body.strength) ? body.strength : [],
        weeklyVolume: Array.isArray(body.weeklyVolume) ? body.weeklyVolume : [],
        adherence: {
          weeks: Array.isArray(body.adherence?.weeks) ? body.adherence.weeks : [],
          totals: body.adherence?.totals ?? {
            started: 0,
            completed: 0,
            cancelled: 0,
            inProgress: 0,
            completionRate: 0,
            weeksInWindow: 0,
            weeksWithTraining: 0
          }
        }
      });
    }
  };
}
