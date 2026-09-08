/**
 * Экран 25 прототипа: «Устройства».
 *
 * Ни одного датчика приложение сейчас не читает: интеграция с Health Connect
 * запланирована на Фазу 5, разрешений приложение не запрашивает. Поэтому
 * экран не изображает подключённые часы и не рисует пульс — он честно
 * называет, чего приложение не измеряет, и ведёт туда, где то же число можно
 * ввести руками.
 *
 * Единственное настоящее знание экрана о телефоне — его система: доступен ли
 * на нём Health Connect в принципе. Это проверяемый факт, а не догадка.
 */

export type AvailabilityState = "built-in" | "installable" | "old-android" | "not-android";

export type Availability = { state: AvailabilityState; title: string; detail: string };

/** Health Connect встроен в систему начиная с Android 14. */
export const HEALTH_CONNECT_BUILT_IN_API = 34;
/** Ниже Android 9 его нет вовсе — даже приложением из Google Play. */
export const HEALTH_CONNECT_MIN_API = 28;

/**
 * Что известно про Health Connect на этом телефоне.
 *
 * Ответ не означает, что приложение к нему подключено: подключения нет ни в
 * одном из четырёх случаев. Он означает лишь, будет ли к чему подключаться,
 * когда интеграцию сделают.
 */
export function healthConnectAvailability(os: string, apiLevel: number | null): Availability {
  if (os !== "android") {
    return {
      state: "not-android",
      title: "Не Android",
      detail: "Health Connect есть только на Android. На этой системе приложение источников данных не читает."
    };
  }
  if (apiLevel === null) {
    return {
      state: "installable",
      title: "Версия системы неизвестна",
      detail: "Приложение не смогло прочитать версию Android, поэтому не берётся судить, есть ли на телефоне Health Connect."
    };
  }
  if (apiLevel >= HEALTH_CONNECT_BUILT_IN_API) {
    return {
      state: "built-in",
      title: "Health Connect встроен в систему",
      detail: `Android с API ${apiLevel}: отдельное приложение ставить не нужно. Подключения всё равно нет — интеграцию мы ещё не сделали.`
    };
  }
  if (apiLevel >= HEALTH_CONNECT_MIN_API) {
    return {
      state: "installable",
      title: "Health Connect ставится отдельно",
      detail: `Android с API ${apiLevel}: Health Connect существует, но как приложение из Google Play.`
    };
  }
  return {
    state: "old-android",
    title: "Система слишком старая",
    detail: `Android с API ${apiLevel}: Health Connect на нём не работает, нужен как минимум API ${HEALTH_CONNECT_MIN_API}.`
  };
}

export type Measurement = {
  key: string;
  /** Что это за число. */
  name: string;
  /** Где в приложении его не хватает. */
  usedOn: string;
  /** Куда идти, чтобы ввести его руками, — или null, если ввода нет. */
  manual: { label: string; href: string } | null;
};

/**
 * Числа, которых у приложения нет, и почему.
 *
 * Этот список — единственное место, где всё отсутствующее собрано вместе. Он
 * должен совпадать с тем, что говорят сами экраны: если где-то появится пульс,
 * строка отсюда обязана уйти.
 */
export const NOT_MEASURED: Measurement[] = [
  {
    key: "heart-rate",
    name: "Пульс",
    usedOn: "Готовность, зал, плавание, велосипед",
    manual: null
  },
  {
    key: "sleep",
    name: "Сон",
    usedOn: "Готовность",
    manual: { label: "Ввести часы сна", href: "/recovery" }
  },
  {
    key: "steps",
    name: "Шаги и активность за день",
    usedOn: "Нигде: приложение шагов не показывает вовсе",
    manual: null
  },
  {
    key: "swim-pace",
    name: "Темп в бассейне",
    usedOn: "Плавание",
    manual: { label: "Записать заплыв", href: "/sport/swimming" }
  },
  {
    key: "power",
    name: "Мощность и каденс",
    usedOn: "Велосипед",
    manual: { label: "Записать поездку", href: "/sport/cycling" }
  },
  {
    key: "weight",
    name: "Вес",
    usedOn: "Профиль, расход в покое",
    manual: { label: "Указать вес", href: "/profile" }
  }
];

/** Сколько источников подключено. Ноль — и так будет написано словами. */
export const CONNECTED_SOURCES: string[] = [];
