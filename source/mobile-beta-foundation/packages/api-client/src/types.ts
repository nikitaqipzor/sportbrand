/**
 * Типы границы, зеркалящие services/api/api/openapi.yaml (версия 0.2.0).
 * Контракт — источник истины; менять эти типы можно только вслед за ним.
 */

export type HealthStatus = "ok" | "degraded";
export type DatabaseStatus = "up" | "down";

export type Health = {
  status: HealthStatus;
  database: DatabaseStatus;
  version?: string;
  time: string;
};

export type Credentials = {
  email: string;
  password: string;
};

export type User = {
  id: string;
  email: string;
  createdAt: string;
};

/** Ответ /auth/login, /auth/register и /auth/refresh. */
export type Session = {
  user: User;
  accessToken: string;
  tokenType: "Bearer";
  /** Время жизни access-токена в секундах (по умолчанию сервера — 900). */
  expiresIn: number;
  refreshToken: string;
  refreshExpiresIn: number;
};

export type WorkoutStatus = "active" | "paused" | "cancelled" | "completed";

export type Workout = {
  id: string;
  title: string;
  status: WorkoutStatus;
  createdAt: string;
  /** Добавлены в контракте 0.3.0 — аддитивно, старые ответы их не несли. */
  updatedAt?: string;
  /** Момент завершения; есть ровно у терминальных статусов. */
  endedAt?: string | null;
};

/**
 * Тело POST /workouts/{workoutId}/sets. Границы совпадают с validateSet()
 * из packages/domain; workoutId живёт в пути, а не в теле.
 */
export type WorkoutSetInput = {
  exerciseId: string;
  setNumber: number;
  weightKg: number;
  repetitions: number;
  rir: number;
  clientMutationId: string;
};

export type WorkoutSet = {
  id: string;
  workoutId: string;
  exerciseId: string;
  setNumber: number;
  weightKg: number;
  repetitions: number;
  rir: number;
  clientMutationId: string;
  createdAt: string;
  /** Момент последней правки; равен createdAt у подхода, который не правили. Контракт 0.5.0. */
  updatedAt?: string;
  /**
   * Момент мягкого удаления. null у каждого подхода, который клиент ещё
   * видит; непустой — только в ответе на удаление и в 409 на повтор СОЗДАНИЯ
   * удалённого подхода. Контракт 0.5.0.
   */
  deletedAt?: string | null;
};

/**
 * Тело PATCH /workouts/{workoutId}/sets/{setId}. Три числа, которые человек
 * ошибочно набирает, и ничего больше: exerciseId и setNumber не правятся —
 * они и есть идентичность записи в очереди (контракт 0.5.0).
 */
export type WorkoutSetPatch = {
  weightKg: number;
  repetitions: number;
  rir: number;
  /** НОВЫЙ id мутации, отличный от того, что создал подход. */
  clientMutationId: string;
};

/** Коды ошибок из контракта. Неизвестный код не ломает клиент. */
export type KnownErrorCode =
  | "invalid_request"
  | "validation_failed"
  | "unauthorized"
  | "invalid_credentials"
  | "email_taken"
  | "not_found"
  | "duplicate_client_mutation"
  | "set_deleted"
  | "workout_not_editable"
  | "invalid_transition"
  | "invalid_cursor"
  | "rate_limited"
  | "internal_error";

export type ErrorCode = KnownErrorCode | (string & {});

export type ErrorDetail = { field: string; message: string };

export type ErrorPayload = {
  code: ErrorCode;
  message: string;
  details?: ErrorDetail[];
};

export type ErrorEnvelope = { error: ErrorPayload };

/**
 * Исход идемпотентной записи подхода. 409 — не ошибка: сервер уже принял эту
 * мутацию и возвращает ранее сохранённый подход, поэтому офлайн-очередь
 * обязана считать такой ответ успешным и снять элемент с отправки.
 */
export type LogSetOutcome =
  | { outcome: "created"; set: WorkoutSet }
  | { outcome: "duplicate"; set: WorkoutSet };

/**
 * Исход правки подхода. Как и у записи, 409 duplicate_client_mutation — не
 * ошибка: сервер уже применил эту правку и вернул сохранённый подход, поэтому
 * очередь обязана снять элемент, а не перепосылать применённую правку вечно.
 *
 * gone — 409 set_deleted: подход уже удалён, править нечего. Состояние
 * сошлось, элемент тоже снимается: перепосылать правку в удалённую строку
 * бессмысленно, а «мёртвой» её показывать нечестно — пользователь ничего не
 * сломал.
 */
export type EditSetOutcome =
  | { outcome: "updated"; set: WorkoutSet }
  | { outcome: "duplicate"; set: WorkoutSet }
  | { outcome: "gone" };

/**
 * Исход удаления. Повтор удаления отвечает 200, а не 409, — единственное
 * место контракта, где повтор не конфликт: запрошенное состояние уже
 * наступило. Клиенту незачем их различать, исход один.
 */
export type DeleteSetOutcome = { outcome: "deleted"; set: WorkoutSet };

/**
 * Страница истории тренировок. nextCursor непрозрачен: клиент обязан вернуть
 * его нетронутым и никогда не собирать свой — курсор лишь двигает позицию
 * внутри строк владельца.
 */
export type WorkoutPage = { items: Workout[]; nextCursor: string | null };

export type WorkoutListQuery = {
  status?: WorkoutStatus[];
  from?: string;
  to?: string;
  limit?: number;
  cursor?: string;
};

/** Σ вес×повторы по подходам тренировки. */
export type WorkoutTotals = { sets: number; repetitions: number; volumeKg: number };

/** Тренировка со своими подходами — данные экрана «Итоги». */
export type WorkoutDetail = Workout & { sets: WorkoutSet[]; totals: WorkoutTotals };

/** Разрешённое окно, выровненное по целым ISO-неделям; to — верхняя граница исключительно. */
export type ProgressWindow = { from: string; to: string };

export type BestWeight = { weightKg: number; repetitions: number; achievedAt: string };

/** Оценка Эпли: weightKg × (1 + repetitions / 30). */
export type BestEstimated1Rm = {
  estimated1RmKg: number;
  weightKg: number;
  repetitions: number;
  achievedAt: string;
};

export type ExerciseRecord = {
  exerciseId: string;
  sets: number;
  repetitions: number;
  volumeKg: number;
  bestWeight: BestWeight;
  bestEstimated1Rm: BestEstimated1Rm;
  lastPerformedAt: string;
};

export type WeeklyVolume = {
  /** Понедельник 00:00 UTC соответствующей ISO-недели. */
  weekStart: string;
  sets: number;
  repetitions: number;
  volumeKg: number;
  workouts: number;
};

/** Чем закончились тренировки, НАЧАТЫЕ в этой неделе. */
export type WeeklyAdherence = {
  weekStart: string;
  started: number;
  completed: number;
  cancelled: number;
  inProgress: number;
  completionRate: number;
};

export type AdherenceTotals = {
  started: number;
  completed: number;
  cancelled: number;
  inProgress: number;
  completionRate: number;
  weeksInWindow: number;
  weeksWithTraining: number;
};

/** Данные экрана «Прогресс» одним раунд-трипом. */
export type Progress = {
  window: ProgressWindow;
  strength: ExerciseRecord[];
  weeklyVolume: WeeklyVolume[];
  adherence: { weeks: WeeklyAdherence[]; totals: AdherenceTotals };
};

export type ProgressQuery = { from?: string; to?: string; exerciseLimit?: number };

/** Один код справочника: приложение фильтрует по code, человеку показывает nameRu. */
export type ExerciseCode = { code: string; nameRu: string; nameEn: string; sortOrder: number };

export type ExerciseDictionaryKind =
  | "sport"
  | "section"
  | "category"
  | "movement_pattern"
  | "equipment"
  | "muscle"
  | "joint"
  | "goal_tag"
  | "difficulty"
  | "laterality"
  // Словарь целей приходит тем же эндпоинтом: экран цели строит список из
  // серверного словаря, а не из зашитого перечня, который разъедется.
  | "training_goal";

export type ExerciseDictionary = { kind: ExerciseDictionaryKind; items: ExerciseCode[] };

/**
 * Строка каталога.
 *
 * `id` — тот же неизменяемый идентификатор, который клиент шлёт как
 * exerciseId и внутри clientMutationId. Никакой импорт не вправе его сдвинуть.
 */
export type ExerciseSummary = {
  id: string;
  slug: string;
  legacyNumber: number | null;
  nameRu: string;
  nameEn: string;
  aliases: string[];
  variantOf?: string | null;
  sport: string;
  section: string;
  category?: string | null;
  movementPattern?: string | null;
  /** null означает «уровень не заявлен». Это НЕ «beginner» и так рисовать нельзя. */
  difficulty?: string | null;
  laterality?: string | null;
  equipment: string[];
  primaryMuscles: string[];
  secondaryMuscles: string[];
  joints: string[];
  goalTags: string[];
  contentVersion: number;
  revision: number;
  updatedAt: string;
  /** Есть ли что показать в блоке техники. Пока false у всех записей. */
  hasTechnique: boolean;
  /** То же про ошибки, стоп-сигналы и противопоказания. */
  hasSafety: boolean;
};

export type ExercisePage = { items: ExerciseSummary[]; nextCursor: string | null };

export type ExerciseTechnique = {
  setup: string;
  startPosition: string;
  executionSteps: string[];
  keyCues: string[];
  breathing: string;
  tempo: string;
  rangeOfMotion: string;
  finishReturn: string;
};

export type ExerciseSafety = {
  commonErrors: string[];
  stopSigns: string[];
  contraindications: string[];
  regressions: string[];
  progressions: string[];
  injuryNotes: string;
};

/**
 * Блок D мастер-шаблона: сколько упражнения назначать.
 *
 * Каждое число необязательно, и отсутствующее означает «в источнике не
 * указано». Подставлять вместо него типичное значение нельзя: по такому
 * диапазону человек берёт вес и считает подходы.
 */
export type ExerciseProgramming = {
  volumeType: string;
  setsMin: number | null;
  setsMax: number | null;
  repsMin: number | null;
  repsMax: number | null;
  durationMinSeconds: number | null;
  durationMaxSeconds: number | null;
  distanceMinMeters: number | null;
  distanceMaxMeters: number | null;
  cyclesMin: number | null;
  cyclesMax: number | null;
  restSeconds: number | null;
  intensityType: string;
  intensityMin: number | null;
  intensityMax: number | null;
  stopCondition: string;
};

/** Блок F: медиа. Пусто у всех записей — своих съёмок у продукта пока нет. */
export type ExerciseMedia = {
  mainAssetId: string;
  phaseAssetIds: string[];
  muscleLayerAssetId: string;
  animationAssetId: string;
  videoUrl: string;
  cameraView: string;
  altText: string;
  mediaRights: string;
  techniqueVersion: string;
};

export type ExerciseCard = ExerciseSummary & {
  technique: ExerciseTechnique;
  programming: ExerciseProgramming;
  safety: ExerciseSafety;
  media: ExerciseMedia;
  publicationStatus: string;
  reviewStatus: string;
  mediaStatus: string;
  contentLocale: string;
  schemaVersion: number;
};

export type ExerciseQuery = {
  sport?: string;
  section?: string;
  equipment?: string;
  muscle?: string;
  difficulty?: string;
  q?: string;
  limit?: number;
  cursor?: string;
};

/**
 * Домен «Профиль и цели».
 *
 * Каждое поле профиля необязательно по отдельности: онбординг можно пройти
 * наполовину, а вес указать через месяц. Поэтому `null` здесь означает «не
 * указано» и рисуется прочерком, а не нулём и не выдуманным значением.
 */
export type Profile = {
  displayName: string;
  /** YYYY-MM-DD. */
  birthDate: string | null;
  birthYear: number | null;
  /** Возраст считает сервер: клиент не знает его часового пояса. */
  age: number | null;
  sex: string | null;
  heightCm: number | null;
  weightKg: number | null;
  timezone: string;
  units: string;
  updatedAt: string;
};

/**
 * Частичное обновление профиля.
 *
 * Три состояния поля различаются намеренно: отсутствующий ключ не трогает
 * значение, `null` его очищает, значение — ставит. Без этого «убрать вес» было
 * бы неотличимо от «не упоминать вес».
 */
export type ProfilePatch = {
  displayName?: string | null;
  birthDate?: string | null;
  birthYear?: number | null;
  sex?: string | null;
  heightCm?: number | null;
  weightKg?: number | null;
  timezone?: string | null;
  units?: string | null;
};

export type Goal = { code: string; startedAt: string; endedAt: string | null };

/** Действующая цель и вся история: смена цели — событие, а не перезапись. */
export type GoalState = { current: Goal | null; history: Goal[] };

export type UserSport = { code: string; priority: number };

/**
 * Ограничение — травма или проблемная зона словами самого человека.
 * `severity` он подвинул на шкале 1–5 сам, `note` — его собственный текст.
 * Это не диагноз, и приложение не вправе его так называть.
 */
export type Restriction = {
  id: string;
  bodyKind: string;
  bodyCode: string;
  side: string;
  severity: number;
  note: string;
  active: boolean;
  createdAt: string;
  resolvedAt: string | null;
};

export type RestrictionInput = {
  bodyKind: string;
  bodyCode: string;
  side?: string;
  severity?: number;
  note?: string;
};

export type RestrictionPatch = {
  side?: string;
  severity?: number;
  note?: string;
  /** false закрывает ограничение. Удаления нет: история травм — это история. */
  active?: boolean;
};

/**
 * Состояние онбординга считает сервер: «пройден» складывается из трёх сущностей,
 * и повторять это правило на клиенте значит завести второй источник истины.
 */
export type Onboarding = {
  goalSet: boolean;
  sportsChosen: boolean;
  restrictionsSeen: boolean;
  profileStarted: boolean;
  complete: boolean;
};

/**
 * Домен «Готовность и восстановление».
 *
 * Балл приходит только вместе со слагаемыми: без них его нечем проверить, а
 * непроверяемое число — это то, по чему человек планирует нагрузку. Экран
 * обязан уметь показать, из чего собрана готовность, и что именно она изменила.
 */
export type CheckIn = {
  /** Локальный день человека, YYYY-MM-DD. */
  date: string;
  sleepHours: number;
  sleepQuality: number;
  energy: number;
  /** Выше — хуже. Инверсию делает сервер, один раз. */
  stress: number;
  /** Выше — хуже. */
  soreness: number;
  note: string;
  updatedAt: string;
};

export type CheckInInput = {
  date?: string;
  sleepHours: number;
  sleepQuality: number;
  energy: number;
  stress: number;
  soreness: number;
  note?: string;
};

export type ReadinessComponentKey = "sleepDuration" | "sleepQuality" | "energy" | "stress" | "soreness";

/** Вклад одного ответа в балл, в единицах самого балла. */
export type ReadinessComponent = {
  key: ReadinessComponentKey;
  answer: number;
  points: number;
  maxPoints: number;
};

export type ReadinessBand = "full" | "steady" | "easier" | "light" | "rest";

export type ReadinessDecision = {
  band: ReadinessBand;
  /** Множитель рабочего веса. Ноль в день отдыха: отдых — это отсутствие нагрузки. */
  intensityFactor: number;
  setFactor: number;
  /**
   * Ответ, который сам по себе ограничил день. Пусто, когда полоса пришла из
   * балла. Если ограничение сработало, экран обязан назвать причину.
   */
  cap?: string;
};

export type Readiness = {
  score: number;
  components: ReadinessComponent[];
  decision: ReadinessDecision;
};

/** Упражнение из прошлой тренировки с применённой правкой. */
export type Suggestion = {
  exerciseId: string;
  /** Что было на самом деле в прошлый раз. Факт из журнала, не оценка. */
  previousWeightKg: number;
  previousSets: number;
  suggestedWeightKg: number;
  suggestedSets: number;
  changed: boolean;
};

export type Today = {
  date: string;
  /** null — утро не заполнено. Это состояние, а не ошибка. */
  checkIn: CheckIn | null;
  /** null — готовность не считалась. Экран показывает это словами, а не числом. */
  readiness: Readiness | null;
  session: { workoutId: string; completedAt: string } | null;
  /** Изменила ли готовность сегодняшнюю работу на самом деле. */
  adjusted: boolean;
  suggestions: Suggestion[];
};

export type CheckInHistoryEntry = { checkIn: CheckIn; score: number; band: ReadinessBand };

/**
 * Домен «План».
 *
 * План — это шаблон, а не запись. Что человек собирался сделать, и что он
 * сделал, приходят раздельно и на экране тоже показываются раздельно: иначе
 * пропущенный день выглядел бы как незапланированный.
 */
export type PlanExercise = {
  exerciseId: string;
  position: number;
  targetSets: number;
  /** Диапазон повторений двумя числами: строку «8–10» не с чем сравнить. */
  repMin: number;
  repMax: number;
  note: string;
};

export type PlanDay = {
  /** ISO: понедельник 1, воскресенье 7. */
  weekday: number;
  /** Код вида спорта или "rest". */
  kind: string;
  title: string;
  /** Отдельным полем: экран рисует день отдыха иначе и не обязан знать строку. */
  rest: boolean;
  exercises: PlanExercise[];
};

export type PlanExerciseInput = {
  exerciseId: string;
  targetSets: number;
  repMin: number;
  repMax: number;
  note?: string;
};

export type PlanDayInput = {
  weekday?: number;
  kind: string;
  title?: string;
  exercises?: PlanExerciseInput[];
};

export type Plan = {
  id: string;
  name: string;
  /** Откуда взялась программа. Шаблон не авторитетнее собранной руками. */
  origin: "template" | "custom";
  createdAt: string;
  days: PlanDay[];
};

/** Шаблон первой недели. Данные, а не модель: объяснение обязательно. */
export type PlanTemplate = {
  key: string;
  name: string;
  goal: string;
  days: number;
  explanation: string;
};

export type WeekWorkout = { id: string; title: string; status: string };

export type WeekDay = {
  date: string;
  weekday: number;
  /** null — план ничего не говорит про этот день. Это не пропуск. */
  planned: PlanDay | null;
  /** Что произошло на самом деле. Отдельно от плана. */
  workouts: WeekWorkout[];
};

export type Week = {
  /** Понедельник и воскресенье. */
  from: string;
  to: string;
  plan: Plan | null;
  days: WeekDay[];
  /** Счёт строк, а не оценка нагрузки: пересчитывается глазами по этому же ответу. */
  plannedSessions: number;
  completedSessions: number;
};

/**
 * Домен «Другие виды спорта».
 *
 * Здесь нет ни пульса, ни мощности, ни каденса, ни зон: датчиков у продукта
 * нет, и любое такое число было бы выдумано. Только то, что человек ввёл сам.
 */
export type SportSession = {
  id: string;
  sport: string;
  /** Локальный день человека. */
  date: string;
  durationMin: number;
  /** Субъективная тяжесть 1–10. Не физиологический показатель. */
  effort: number | null;
  /** Метры: 650-метровый заплыв не должен превращаться в 0,65. */
  distanceM: number | null;
  poolLengthM: number | null;
  shotsMade: number | null;
  shotsAttempted: number | null;
  /**
   * Считается из двух чисел рядом, а не хранится. null — броски не считали;
   * ноль означал бы «ни разу не попал», и это другое утверждение.
   */
  accuracy: number | null;
  note: string;
  createdAt: string;
};

export type SportSessionInput = {
  id: string;
  sport: string;
  date?: string;
  durationMin: number;
  effort?: number;
  distanceM?: number;
  poolLengthM?: number;
  shotsMade?: number;
  shotsAttempted?: number;
  note?: string;
};

export type SportSessionQuery = { sport?: string; from?: string; to?: string; limit?: number };

export type SportTotal = {
  sport: string;
  sessions: number;
  minutes: number;
  distanceM: number;
  /** По скольким занятиям сложена дистанция: без этого средняя врала бы. */
  sessionsWithDistance: number;
  shotsMade: number;
  shotsAttempted: number;
  accuracy: number | null;
};

export type SportTotals = { from: string; to: string; items: SportTotal[] };

/**
 * Домен «Питание».
 *
 * Базы продуктов нет, и калорийность съеденного никто не придумывает. null в
 * числах значит «человек не знает» — это не ноль: ноль калорий утверждение, и
 * почти всегда ложное.
 */
export type MealSlot = "breakfast" | "lunch" | "dinner" | "snack";

export type Meal = {
  id: string;
  date: string;
  slot: MealSlot;
  title: string;
  kcal: number | null;
  proteinG: number | null;
  fatG: number | null;
  carbsG: number | null;
  note: string;
};

export type MealInput = {
  id: string;
  date?: string;
  slot: MealSlot;
  title: string;
  kcal?: number | null;
  proteinG?: number | null;
  fatG?: number | null;
  carbsG?: number | null;
  note?: string;
};

export type NutritionTotals = {
  kcal: number;
  proteinG: number;
  fatG: number;
  carbsG: number;
  entries: number;
  /** По скольким записям сложен итог: без этого он читался бы как весь день. */
  entriesWithNumbers: number;
};

/** Расход в покое — не цель. Формула названа, входы перечислены. */
export type RestingEnergy = {
  kcal: number;
  formula: string;
  inputs: Record<string, number>;
};

export type NutritionDay = {
  date: string;
  meals: Meal[];
  waterMl: number;
  totals: NutritionTotals;
  /** null, пока в профиле нет роста, веса, возраста и пола. */
  restingEnergy: RestingEnergy | null;
};
