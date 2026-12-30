import { useEffect, useRef, useState } from "react";
import { brief } from "./journal";
import { localReply } from "./localCoach";
export { localReply };

const usd = (nanoUSD) =>
  new Intl.NumberFormat("ru-RU", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 6,
  }).format(nanoUSD / 1e9);

function CoachBudget({ info, online, enable, busy, refresh }) {
  if (!info) return <small role="status">Проверяем настройки сервера…</small>;
  const retry = (
    <button
      type="button"
      disabled={busy}
      className="textlink"
      onClick={refresh}
    >
      Проверить снова
    </button>
  );
  if (info.unavailable || !info.enabled)
    return (
      <div className="coach-usage">
        <b>Ответы на устройстве</b>
        <p className="meta">
          {info.unavailable
            ? "Нет связи с сервером."
            : "Онлайн-тренер на сервере отключён."}{" "}
          Вопросы остаются в дневнике. Запросов к OpenAI нет.
        </p>
        {retry}
      </div>
    );
  const capped = info.calls >= info.limit;
  return (
    <div className="coach-usage">
      <div className="split">
        <b>Запросы за сегодня</b>
        <strong>
          {info.calls} из {info.limit}
        </strong>
      </div>
      <progress
        aria-label="Использовано запросов"
        value={Math.min(info.calls, info.limit)}
        max={info.limit || 1}
      />
      <p className="meta">
        Общий лимит сервера. Включает попытки без ответа. Обнуляется в полночь
        по времени сервера.
      </p>
      {info.calls > 0 && (
        <p className="meta">
          Оценка по {info.priced} из {info.calls} запросов
          {info.priced ? " · " + usd(info.nanoUSD) : " пока недоступна"}
          {info.priced < info.calls ? ". По остальным расход неизвестен." : ""}
        </p>
      )}
      <p className="meta">
        {info.model} · до {info.maxOutput} токенов на ответ.
        {info.rates &&
          " При 1 000 входных и 250 выходных токенах без кэша один вопрос стоит около " +
            usd(1000 * (1000 * info.rates.input + 250 * info.rates.output)) +
            "."}
      </p>
      {capped ? (
        <>
          <b>Дневной лимит исчерпан. Отвечаю на устройстве.</b>
          {retry}
        </>
      ) : (
        <label className="row">
          <input
            type="checkbox"
            checked={online}
            disabled={busy}
            onChange={(e) => enable(e.target.checked)}
          />
          <span>Использовать онлайн-тренера до выхода из раздела</span>
        </label>
      )}
      <p className="meta">
        После включения вопрос, цель, локальный ответ и сводки по занятиям, сну,
        самочувствию и питанию передаются через сервер в OpenAI. Команды
        изменения плана выполняются на устройстве. Стоимость зависит от числа
        токенов. Фактические списания видны в счёте API.
      </p>
    </div>
  );
}

export default function Trainer({ state, update, today, go }) {
  const [input, type] = useState(""),
    [pending, offer] = useState(null),
    [online, enable] = useState(false),
    [busy, wait] = useState(false),
    [info, setInfo] = useState(null),
    [undo, remember] = useState(null);
  const request = useRef(null);
  const check = useRef(null);
  useEffect(
    () => () => {
      request.current?.abort();
      check.current?.abort();
    },
    [],
  );
  const chat = state.chat || [],
    answers = brief({ ...state, today });
  async function refresh() {
    check.current?.abort();
    const controller = new AbortController();
    check.current = controller;
    if (!info?.enabled) setInfo(null);
    try {
      const res = await fetch("/api/beta/coach/status", {
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(5000)]),
      });
      if (!res.ok) throw Error();
      const next = await res.json();
      if (controller.signal.aborted) return;
      if (!next.enabled || next.calls >= next.limit) enable(false);
      setInfo(next);
    } catch {
      if (controller.signal.aborted) return;
      enable(false);
      setInfo({ unavailable: true });
    }
  }
  async function send(q) {
    if (!q.trim() || busy || request.current) return;
    q = q.trim();
    type("");
    offer(null);
    wait(true);
    let reply = localReply(q, state, today);
    let usage;
    if (
      online &&
      info?.enabled &&
      info.calls < info.limit &&
      !reply.localOnly &&
      !reply.changes &&
      !/бол|травм/i.test(q)
    ) {
      const controller = new AbortController();
      check.current?.abort();
      request.current = controller;
      let reason = "Онлайн-ответ не получен.";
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
          signal: AbortSignal.any([
            controller.signal,
            AbortSignal.timeout(25000),
          ]),
        });
        const result = await res.json();
        if (controller.signal.aborted) return;
        if (result.budget) {
          setInfo(result.budget);
          if (result.budget.calls >= result.budget.limit) enable(false);
        }
        usage = result.usage;
        if (res.status === 429)
          reason = result.budget
            ? "Дневной лимит исчерпан."
            : "Слишком много запросов за минуту.";
        if (!res.ok || !result.text) throw Error();
        reply = {
          text: result.text,
          online: true,
          go: result.section || undefined,
          label: "Перейти",
        };
      } catch {
        if (controller.signal.aborted) return;
        enable(false);
        void refresh();
        reply.text = reason + " Отвечаю на устройстве. " + reply.text;
      } finally {
        request.current = null;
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
          ...(usage ? { usage } : {}),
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
        <details
          className="disclose"
          onToggle={(event) => {
            if (event.currentTarget.open && !busy) void refresh();
          }}
        >
          <summary>Онлайн-режим и данные</summary>
          <CoachBudget {...{ info, online, enable, busy, refresh }} />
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
          {m.usage && (
            <small>
              API · вход {m.usage.input} · выход {m.usage.output} токенов
              {m.usage.nanoUSD != null
                ? " · ≈ " + usd(m.usage.nanoUSD)
                : " · стоимость неизвестна"}
            </small>
          )}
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
