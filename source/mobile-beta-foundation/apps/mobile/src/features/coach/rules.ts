import type { Profile, Progress, Today, Week } from "@athletica/api-client";

import { BAND_EXPLANATIONS, BAND_TITLES, CAP_EXPLANATIONS } from "../readiness/wording.ts";

/**
 * Экран 23 прототипа: «AI-коуч».
 *
 * Прототип показывал переписку с тренером, который «заметил», что у человека
 * падает объём, и «советовал» снизить веса. Никакого ИИ у продукта нет: ни
 * модели, ни серверного слоя, ни данных, на которых её можно было бы обучить.
 * Изобразить разговор с тренером — значит выдать сгенерированный текст за
 * мнение специалиста, а по такому мнению человек тренируется.
 *
 * Поэтому здесь не коуч, а разбор: пятнадцать строк максимум, каждая — одно
 * названное правило над данными, которые человек уже видел на других экранах.
 * У каждой строки написано, из чего она следует, чтобы её можно было
 * проверить, а не поверить ей.
 */

export type Note = {
  id: string;
  title: string;
  text: string;
  /** Из чего это следует. Строка обязательна: без неё правило неотличимо от мнения. */
  basis: string;
  action: { label: string; href: string } | null;
  /** attention — то, что стоит сделать сегодня; neutral — просто факт. */
  tone: "neutral" | "attention";
};

export type CoachInput = {
  today: Today | null;
  week: Week | null;
  profile: Profile | null;
  progress: Progress | null;
};

/** Названия полей профиля, без которых расход в покое не считается. */
const REQUIRED_PROFILE_FIELDS: [keyof Profile, string][] = [
  ["heightCm", "рост"],
  ["weightKg", "вес"],
  ["birthYear", "год рождения"],
  ["sex", "пол"]
];

const weekdayOf = (date: string): number => {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  return day === 0 ? 7 : day;
};

/**
 * Разбор дня и недели.
 *
 * Функция чистая: те же данные — те же строки, в том же порядке. Это и
 * отличает разбор от коуча — его ответ можно перепроверить.
 */
export function notesFor(input: CoachInput): Note[] {
  const notes: Note[] = [];
  const { today, week, profile, progress } = input;

  if (today && today.checkIn === null) {
    notes.push({
      id: "check-in-missing",
      title: "Утро не заполнено",
      text: "Пока вы не ответили про сон, силы, стресс и болезненность, готовности нет — и правки нагрузки тоже.",
      basis: `Чек-ина за ${today.date} в журнале нет`,
      action: { label: "Ответить", href: "/recovery" },
      tone: "attention"
    });
  }

  if (today?.readiness) {
    const { score, decision } = today.readiness;
    notes.push({
      id: "readiness",
      title: BAND_TITLES[decision.band],
      text: BAND_EXPLANATIONS[decision.band],
      // Балл называется вместе с тем, откуда он взялся: это пересказ ответов
      // человека, а не измерение его организма.
      basis: `Готовность ${score} из 100 сложена из ваших ответов за ${today.date}`,
      action: { label: "Как это посчитано", href: "/readiness" },
      tone: decision.band === "full" || decision.band === "steady" ? "neutral" : "attention"
    });
    if (decision.cap) {
      notes.push({
        id: "readiness-cap",
        title: "Полосу опустил один ответ",
        text: CAP_EXPLANATIONS[decision.cap] ?? "Один из ответов ограничил день сам по себе.",
        basis: `Ограничение по ответу «${decision.cap}»`,
        action: null,
        tone: "attention"
      });
    }
  }

  if (today && today.suggestions.length > 0) {
    const changed = today.suggestions.filter((suggestion) => suggestion.changed).length;
    notes.push({
      id: "suggestions",
      title: changed === 0 ? "Правок к весам нет" : `Правок к весам: ${changed}`,
      text:
        changed === 0
          ? "Веса взяты из прошлой тренировки как есть."
          : "Веса и подходы пересчитаны от прошлой тренировки с поправкой на готовность.",
      basis: `${today.suggestions.length} упражнений из журнала прошлой тренировки`,
      action: { label: "Посмотреть", href: "/" },
      tone: "neutral"
    });
  }

  if (week && week.plan === null) {
    notes.push({
      id: "plan-missing",
      title: "Плана нет",
      text: "Без плана неделя — это список того, что случилось, а не того, что вы собирались сделать.",
      basis: `Активного плана на неделю ${week.from}—${week.to} нет`,
      action: { label: "Выбрать схему", href: "/plan/first" },
      tone: "attention"
    });
  }

  if (today && week?.plan) {
    const weekday = weekdayOf(today.date);
    const day = week.days.find((item) => item.weekday === weekday);
    const planned = day?.planned ?? null;
    if (planned && !planned.rest && (day?.workouts.length ?? 0) === 0) {
      notes.push({
        id: "today-planned",
        title: `Сегодня по плану: ${planned.title}`,
        text: "Тренировка ещё не начата.",
        basis: `День ${weekday} плана «${week.plan.name}», записей за ${today.date} нет`,
        action: { label: "Открыть день", href: `/plan/day/${weekday}` },
        tone: "attention"
      });
    }
    if (planned?.rest) {
      notes.push({
        id: "today-rest",
        title: "Сегодня день отдыха",
        text: "Отдых — это отсутствие нагрузки, а не лёгкая тренировка.",
        basis: `День ${weekday} плана «${week.plan.name}» помечен как отдых`,
        action: null,
        tone: "neutral"
      });
    }
  }

  if (week) {
    notes.push({
      id: "week-count",
      title: `Неделя: ${week.completedSessions} из ${week.plannedSessions}`,
      text: "Это счёт строк, а не оценка нагрузки: сделанные тренировки против запланированных дней.",
      basis: `Неделя ${week.from}—${week.to}`,
      action: { label: "Неделя", href: "/plan" },
      tone: "neutral"
    });
  }

  if (progress && progress.adherence.totals.started > 0) {
    const totals = progress.adherence.totals;
    notes.push({
      id: "adherence",
      title: `Доведено до конца: ${totals.completed} из ${totals.started}`,
      text: "Брошенная тренировка — тоже запись, и она здесь учтена.",
      basis: `Окно ${progress.window.from}—${progress.window.to}`,
      action: { label: "Прогресс", href: "/progress" },
      tone: "neutral"
    });
  }

  if (profile) {
    const missing = REQUIRED_PROFILE_FIELDS.filter(([field]) => profile[field] === null).map(([, name]) => name);
    if (missing.length > 0) {
      notes.push({
        id: "profile-incomplete",
        title: "Профиль заполнен не до конца",
        // Здесь важно назвать цену пропуска, а не просто попросить заполнить.
        text: `Без этого не считается расход в покое: ${missing.join(", ")}.`,
        basis: `Пустых полей в профиле: ${missing.length}`,
        action: { label: "Заполнить", href: "/basics" },
        tone: "attention"
      });
    }
  }

  return notes;
}

/**
 * Что показать, когда правил не сработало ни одного.
 *
 * Пустой разбор — нормальное состояние, и врать ради заполненного экрана
 * нельзя.
 */
export const EMPTY_TEXT =
  "Сказать пока нечего: данных, из которых можно было бы что-то вывести, ещё нет. " +
  "Заполните утро и начните тренировку — разбор появится сам.";

/** Строка о природе экрана. Она обязана быть на экране всегда. */
export const DISCLAIMER =
  "Это не ИИ и не тренер. Это набор правил над вашими же записями: у каждой строки написано, из чего она следует.";
