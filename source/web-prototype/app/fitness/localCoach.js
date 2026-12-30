import { brief } from "./journal";
import { get, shift, search, alternatives, plural } from "./model";
import { estimateMinutes, compact } from "./metrics";

// Only explicit commands can produce an editable proposal. In particular,
// a mention of tomorrow or the letters "мин" inside "разминка" is a query.
function planCommand(q) {
  const command = q.replace(/[.!]+$/, "").replace(/^пожалуйста,? /, "");
  if (
    /^(?:перенеси(?:те)?|перенести)(?: тренировку| занятие| план)? на завтра$/.test(
      command,
    )
  )
    return { kind: "move" };
  if (
    /^(?:замени(?:те)?|заменить) штангу (?:на гантели|гантелями)$/.test(command)
  )
    return { kind: "dumbbell" };
  if (
    /^(?:хочу тренироваться дома|(?:адаптируй|переделай|измени) (?:план|тренировку) для дома|замени упражнения на домашние)$/.test(
      command,
    )
  )
    return { kind: "home" };
  const duration = command.match(
    /^(?:(?:у меня(?: есть)?|есть|осталось|хочу|могу тренироваться|(?:сократи|укороти)(?: тренировку| занятие| план)? до) )?(?:только )?(\d{1,3})\s*(?:мин|минут[ауы]?)(?: на тренировку)?$/,
  );
  return duration ? { kind: "time", limit: Number(duration[1]) } : null;
}

function tomorrowSummary(plan) {
  const entries = [plan, ...(plan?.extra || [])].filter((p) => p?.ids?.length);
  const text = entries.length
    ? "Завтра в плане\n" +
      entries
        .map(
          (p) =>
            p.title + " · " + plural(p.ids.length) + " · " + p.minutes + " мин",
        )
        .join("\n")
    : plan
      ? "Завтра день отдыха."
      : "На завтра ещё нет плана.";
  return { text, go: "plan", label: "Открыть план" };
}

export function localReply(text, state, today) {
  const q = text.trim().toLowerCase().replace(/ё/g, "е").replace(/\s+/g, " ");
  const command = planCommand(q);
  const reply = respond(q, state, today, command);
  // A declined or unnecessary edit is also a complete local response.
  return command ? { ...reply, localOnly: true } : reply;
}

function respond(q, state, today, command) {
  const { plans, prefs, active, history } = state,
    plan = plans[today],
    tomorrow = shift(today, 1);
  const answers = brief({ ...state, today });
  const summary = (i) => ({
    text: answers[i][1],
    go: answers[i][3],
    label: answers[i][2],
  });
  if (/болит|боль|травм|больно/.test(q))
    return {
      text: "Прервите движение, вызывающее боль. Автоматически менять нагрузку не буду.",
      go: "wellness",
      label: "Отметить самочувствие",
    };
  if (/питан|калор|белок|белка|(?:^| )ед[ауые](?:$|[^а-я])/.test(q))
    return summary(3);
  if (/восстан|(?:^| )сон(?:$|[^а-я])|спал|энерги/.test(q)) return summary(2);
  if (!command && /(?:^| )завтра(?![а-я])/.test(q))
    return tomorrowSummary(plans[tomorrow]);
  if (!command && /сегодня|сейчас/.test(q) && !/недел|прогресс|динамик/.test(q))
    return summary(0);
  if (/мышц|нагрузк/.test(q)) {
    const titles = new Set(
      history
        .filter((w) => w.date >= shift(today, -6) && w.date <= today)
        .flatMap((w) =>
          w.items.filter((i) => i.sets.length).map((i) => get(i.id).target),
        ),
    );
    return {
      text: titles.size
        ? "За 7 дней в журнале встречаются следующие группы и навыки. " +
          [...titles].join(" · ")
        : "За 7 дней нет записей.",
      go: "progress",
      label: "Прогресс",
    };
  }
  if (/прогресс|динамик/.test(q)) {
    const term = q
      .split(/по |для /)
      .pop()
      .replace(/жиму/, "жим")
      .replace(/[?!]/g, "");
    const ids = new Set(search({ q: term })),
      out = history.flatMap((w) =>
        w.items
          .filter((i) => ids.has(i.id) && i.sets.length)
          .map(
            (i) =>
              w.date +
              " · " +
              get(i.id).display +
              " · " +
              i.sets.length +
              " подх. " +
              (i.sets.some((v) => v.weight)
                ? "до " + Math.max(...i.sets.map((v) => v.weight || 0)) + " кг"
                : ""),
          ),
      );
    return {
      text:
        out.slice(0, 6).join("\n") ||
        "Не нашёл записей по этому названию. Проверьте журнал.",
      go: "progress",
      label: "Аналитика",
    };
  }
  if (/программ|совмест|состав|плавание и/.test(q))
    return {
      text: "В конструкторе выберите виды спорта, свободные дни и длительность цикла. Перед сохранением проверьте чередование тренировок и дни отдыха.",
      go: "program",
      label: "Настроить программу",
    };
  if (/недел|отч[её]т/.test(q)) return summary(1);
  if (command) {
    if (active)
      return {
        text: "Занятие уже началось. Измените упражнения на экране тренировки.",
        go: "resume",
        label: "Продолжить",
      };
    if (history.some((w) => w.date === today))
      return {
        text: "Сегодня уже есть завершённая тренировка. Чтобы сохранить расписание этого дня, выберите другое занятие в плане.",
        go: "plan",
        label: "Открыть план",
      };
    if (!plan?.ids.length)
      return {
        text: "Сегодня нет упражнений в плане.",
        go: "plan",
        label: "Расписание",
      };
    if (command.kind === "move")
      return plans[tomorrow]?.ids.length ||
        plan.extra?.length ||
        plans[tomorrow]?.extra?.length ||
        history.some((w) => w.date === tomorrow)
        ? {
            text: "Есть другие занятия. Выберите дату вручную, чтобы сохранить их.",
            go: "plan",
            label: "Календарь",
          }
        : {
            text:
              "Перенести «" +
              plan.title +
              "» на завтра? Сегодня останется день отдыха.",
            changes: {
              [today]: {
                title: "День отдыха",
                sport: "gym",
                ids: [],
                minutes: 0,
              },
              [tomorrow]: plan,
            },
          };
    if (
      prefs.limits.length ||
      prefs.painNow ||
      prefs.checkins?.[today]?.discomfort?.length
    )
      return {
        text: "При отмеченных ограничениях автоматическая перестройка отключена.",
        go: "plan",
        label: "Открыть план",
      };
    const { limit } = command;
    let ids = [...plan.ids],
      targets = { ...plan.targets };
    if (command.kind !== "time") {
      const home = command.kind === "home";
      if (home && ids.every((id) => get(id).gear === "body")) {
        if (plan.place === "home")
          return {
            text: "Тренировка уже запланирована дома. Все упражнения выполняются с собственным весом.",
            go: "plan",
            label: "Открыть план",
          };
        return {
          text: "Все упражнения уже с собственным весом. Изменить только место тренировки на «Дома»?",
          changes: { [today]: { ...plan, place: "home" } },
        };
      }
      for (const [i, id] of ids.entries()) {
        if (home ? get(id).gear === "body" : get(id).gear !== "barbell")
          continue;
        const candidate = alternatives(id, "equipment", [
          ...ids,
          ...(prefs.excluded || []),
        ]).find(
          (x) =>
            get(x).gear === (home ? "body" : "dumbbell") &&
            prefs.gear.includes(get(x).gear),
        );
        if (candidate) {
          ids[i] = candidate;
          delete targets[id];
        }
      }
      if (
        ids.join() === plan.ids.join() ||
        (home && ids.some((i) => get(i).gear !== "body"))
      )
        return {
          text: "Подходящих замен с вашим инвентарём недостаточно. Выберите варианты вручную.",
          go: "library",
          label: "Библиотека",
        };
    } else {
      // Bound the loop by the original count. Imported plans may contain
      // the same id twice and compact() preserves both occurrences.
      for (
        let count = ids.length - 1;
        count >= 0 && estimateMinutes(ids, targets, prefs.rest) > limit;
        count--
      )
        ids = compact(plan, count);
      if (ids.length === plan.ids.length)
        return {
          text:
            "Сокращать план не нужно. Расчётное время занятия с отдыхом — " +
            estimateMinutes(ids, targets, prefs.rest) +
            " мин.",
          go: "plan",
          label: "Открыть план",
        };
      if (!ids.length)
        return { text: "На полное упражнение с отдыхом времени недостаточно." };
    }
    const minutes = estimateMinutes(ids, targets, prefs.rest);
    const next = { ...plan, targets, ids, minutes };
    if (command.kind === "home") next.place = "home";
    return {
      text:
        (command.kind === "home" ? "Дома · " : "") +
        minutes +
        " мин · " +
        plural(ids.length) +
        "\n" +
        ids.map((id) => get(id).display).join("\n"),
      changes: { [today]: next },
    };
  }
  if (/разминк|заминк/.test(q))
    return {
      text: "В библиотеке можно выбрать упражнения для разминки или заминки.",
      go: "library",
      label: "Библиотека",
    };
  if (/дома|замен|перен/.test(q))
    return {
      text: "Чтобы увидеть вариант плана, напишите «Адаптируй тренировку для дома», «Замени штангу на гантели» или «Перенести на завтра».",
      go: "plan",
      label: "Открыть план",
    };
  return {
    text: "Могу показать недельный отчёт, питание, восстановление или изменить план. Например, напишите «У меня 30 минут».",
  };
}
