import { useState } from "react";
import { brief } from "./journal";
import { get, shift, search, alternatives, plural } from "./model";
import { estimateMinutes, compact } from "./metrics";
export function localReply(text, state, today) {
  const q = text.toLowerCase(),
    { plans, prefs, active, history } = state,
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
  if (/питан|калор|белок|белка|еда/.test(q)) return summary(3);
  if (/восстан|сон|спал|энерги/.test(q)) return summary(2);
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
  if (/мин|перен|завтра|замен|дома/.test(q)) {
    if (active)
      return {
        text: "Занятие уже началось. Измените упражнения на экране тренировки.",
        go: "resume",
        label: "Продолжить",
      };
    if (!plan?.ids.length)
      return {
        text: "Сегодня нет упражнений в плане.",
        go: "plan",
        label: "Расписание",
      };
    if (/перен|завтра/.test(q))
      return plans[tomorrow]?.ids.length ||
        plan.extra?.length ||
        plans[tomorrow]?.extra?.length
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
    const limit = Number(q.match(/(\d+)\s*мин/)?.[1] || 30);
    let ids = [...plan.ids],
      targets = { ...plan.targets };
    if (/замен|дома/.test(q)) {
      for (const [i, id] of ids.entries()) {
        if (
          /дома/.test(q) ? get(id).gear === "body" : get(id).gear !== "barbell"
        )
          continue;
        const candidate = alternatives(id, "equipment", [
          ...ids,
          ...(prefs.excluded || []),
        ]).find(
          (x) =>
            get(x).gear === (q.includes("дома") ? "body" : "dumbbell") &&
            prefs.gear.includes(get(x).gear),
        );
        if (candidate) {
          ids[i] = candidate;
          delete targets[id];
        }
      }
      if (
        ids.join() === plan.ids.join() ||
        (q.includes("дома") && ids.some((i) => get(i).gear !== "body"))
      )
        return {
          text: "Подходящих замен с вашим инвентарём недостаточно. Выберите варианты вручную.",
          go: "library",
          label: "Библиотека",
        };
    } else {
      while (ids.length && estimateMinutes(ids, targets, prefs.rest) > limit)
        ids = compact(plan, ids.length - 1);
      if (!ids.length)
        return { text: "На полное упражнение с отдыхом времени недостаточно." };
    }
    const minutes = estimateMinutes(ids, targets, prefs.rest);
    return {
      text:
        minutes +
        " мин · " +
        plural(ids.length) +
        "\n" +
        ids.map((id) => get(id).display).join("\n"),
      changes: { [today]: { ...plan, targets, ids, minutes } },
    };
  }
  if (/сегодня|сейчас/.test(q)) return summary(0);
  return {
    text: "Могу показать недельный отчёт, питание, восстановление или изменить план. Например, напишите «У меня 30 минут».",
  };
}
export default function Trainer({ state, update, today, go }) {
  const [input, type] = useState(""),
    [pending, offer] = useState(null),
    [online, enable] = useState(false),
    [busy, wait] = useState(false),
    [undo, remember] = useState(null);
  const chat = state.chat || [],
    answers = brief({ ...state, today });
  async function send(q) {
    if (!q.trim() || busy) return;
    type("");
    offer(null);
    wait(true);
    let reply = localReply(q, state, today);
    if (online && !reply.changes && !/бол|травм/i.test(q)) {
      try {
        const res = await fetch("/api/beta/coach", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            question: q,
            context: {
              goal: state.prefs.goal,
              summary: answers.map((a) => a[1]),
              local: reply.text,
            },
          }),
          signal: AbortSignal.timeout(25000),
        });
        if (!res.ok) throw Error();
        const result = await res.json();
        if (!result.text) throw Error();
        reply = {
          text: result.text,
          online: true,
          go: result.section || undefined,
          label: "Перейти",
        };
      } catch {
        reply.text = "Онлайн-режим недоступен. " + reply.text;
      }
    }
    if (reply.changes) offer(reply.changes);
    update({
      chat: [
        ...chat,
        {
          q,
          answer: reply.text,
          online: !!reply.online,
          go: reply.go,
          label: reply.label,
        },
      ].slice(-60),
    });
    wait(false);
  }
  return (
    <div className="stack">
      <section className="surface stack">
        <div className="split">
          <h2 className="section-title">
            Тренер · {online ? "онлайн" : "на устройстве"}
          </h2>
        </div>
        <p className="meta">
          Локальный режим использует команды и записи дневника. Изменения плана
          требуют подтверждения.
        </p>
        <div className="wrap">
          {[
            ...answers.map((a) => a[0]),
            "У меня 30 минут",
            "Какие мышцы за неделю?",
            "Перенести на завтра",
          ].map((q) => (
            <button
              disabled={busy}
              key={q}
              className="pill"
              onClick={() => send(q)}
            >
              {q}
            </button>
          ))}
        </div>
        <form
          className="row"
          onSubmit={(e) => {
            e.preventDefault();
            send(input);
          }}
        >
          <input
            className="field"
            aria-label="Вопрос тренеру"
            placeholder="Спросите о тренировках"
            maxLength={600}
            value={input}
            onChange={(e) => type(e.target.value)}
          />
          <button className="btn" disabled={!input.trim() || busy}>
            Отправить
          </button>
        </form>
        <details>
          <summary>Онлайн-режим и данные</summary>
          <label className="row">
            <input
              type="checkbox"
              checked={online}
              onChange={(e) => enable(e.target.checked)}
            />
            Отправлять вопрос, цель и сводки дневника в OpenAI через настроенный
            сервер до выхода с экрана. Возможна тарификация API.
          </label>
        </details>
      </section>
      {busy && <p role="status">Получаю ответ…</p>}
      {undo && (
        <button
          className="btn soft"
          onClick={() => {
            update({ plans: undo });
            remember(null);
            offer(null);
          }}
        >
          Отменить изменение плана
        </button>
      )}
      {[...chat].reverse().map((m, i) => (
        <section className="surface stack" key={chat.length - i}>
          <small>
            {m.online ? "Онлайн" : "На устройстве"} · {m.q}
          </small>
          <p style={{ whiteSpace: "pre-line" }}>{m.answer}</p>
          {i === 0 && pending && (
            <div className="wrap">
              <button
                className="btn"
                onClick={() => {
                  remember(state.plans);
                  update({ plans: { ...state.plans, ...pending } });
                  offer(null);
                }}
              >
                Применить к плану
              </button>
              <button className="btn soft" onClick={() => offer(null)}>
                Отмена
              </button>
            </div>
          )}
          {m.go && (
            <button className="textlink" onClick={() => go(m.go)}>
              {m.label}
            </button>
          )}
        </section>
      ))}
    </div>
  );
}
