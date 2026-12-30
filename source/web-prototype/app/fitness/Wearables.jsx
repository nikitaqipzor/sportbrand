import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Bluetooth,
  BluetoothConnected,
  Check,
  ChevronDown,
  FileDown,
  Footprints,
  HeartPulse,
  Moon,
  Plus,
  Upload,
  Watch,
  Activity,
} from "lucide-react";
import {
  decodePulse,
  watchMetrics,
  displayWatch,
  sourceLabels,
  proposeWatch,
} from "./wearableData.js";
import { stamp } from "./model";
import "./wearables.css";

const icons = {
  sleepMinutes: Moon,
  restingHR: HeartPulse,
  hrv: Activity,
  steps: Footprints,
  pulse: HeartPulse,
};
const dateTitle = (d) =>
  new Date(d + "T12:00:00").toLocaleDateString("ru-RU", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
function listSources(day) {
  return [
    ...new Set(Object.values(day || {}).map((p) => sourceLabels[p.source])),
  ].join(" · ");
}

function Metrics({ day }) {
  return (
    <div className="wr-grid">
      {Object.entries(watchMetrics).map(([key, m]) => {
        const point = day[key],
          Icon = icons[key];
        if (!point) return null;
        return (
          <div className="wr-cell" key={key}>
            <span>
              <Icon size={16} />
              {m.label}
            </span>
            <b>{displayWatch(key, point.value)}</b>
            {point.time && <small>{point.time}</small>}
          </div>
        );
      })}
    </div>
  );
}

export function WatchDay({ prefs, today, navigate }) {
  const day = prefs.watchDays?.[today];
  if (!day)
    return (
      <button
        type="button"
        className="wr-link"
        onClick={() => navigate("devices")}
      >
        <Watch size={21} />
        <span>
          <b>Данные с часов</b>
          <small>Загрузить из Mi Fitness или Zepp Life</small>
        </span>
        <ArrowRight size={18} />
      </button>
    );
  return (
    <section className="surface stack wr-source">
      <div className="split">
        <div>
          <h2 className="section-title">Данные с часов</h2>
          <small>{listSources(day)}</small>
        </div>
        <button
          aria-label="Открыть устройства"
          type="button"
          className="iconbtn"
          onClick={() => navigate("devices")}
        >
          <Watch size={20} />
        </button>
      </div>
      <Metrics day={day} />
      <p className="meta">
        Показатели с устройства хранятся отдельно от вашей самооценки.
      </p>
    </section>
  );
}

function Preview({ data, days, apply, cancel }) {
  const [selected, select] = useState(0),
    [replace, overwrite] = useState(false);
  const [limit, setLimit] = useState(5);
  const group = data.sources[selected],
    dates = Object.keys(group.records).sort();
  const [range, setRange] = useState(null);
  const from = range?.from || dates[0],
    to = range?.to || dates.at(-1);
  const records = Object.fromEntries(
    dates.filter((d) => d >= from && d <= to).map((d) => [d, group.records[d]]),
  );
  const plan = proposeWatch(days, records, replace);
  const hasChanges = !!plan.changed;
  return (
    <div className="stack wr-preview">
      <div className="wr-eyebrow">Перед сохранением</div>
      {data.sources.length > 1 ? (
        <label className="sp-item">
          Источник данных
          <select
            className="field"
            value={selected}
            onChange={(e) => {
              select(Number(e.target.value));
              overwrite(false);
              setRange(null);
              setLimit(5);
            }}
          >
            {data.sources.map((s, i) => (
              <option key={i} value={i}>
                {s.label} · {Object.keys(s.records).length} дн.
              </option>
            ))}
          </select>
          <small>
            Выберите один источник, чтобы избежать двойного учёта шагов.
          </small>
        </label>
      ) : (
        <h3>{group.label}</h3>
      )}
      {dates.length > 1 && (
        <div className="wr-dates">
          {[
            ["from", "Начало периода", from],
            ["to", "Конец периода", to],
          ].map(([key, label, value]) => (
            <label className="sp-item" key={key}>
              {label}
              <input
                className="field"
                type="date"
                value={value}
                min={dates[0]}
                max={dates.at(-1)}
                onChange={(e) => {
                  setRange({ from, to, [key]: e.target.value });
                  setLimit(5);
                  overwrite(false);
                }}
              />
            </label>
          ))}
        </div>
      )}
      <p className="meta">
        Дней с данными — {plan.days.length}. Новых показателей — {plan.added}.
        Совпадений — {plan.same}.
      </p>
      {plan.days.length === 0 && (
        <p role="alert">Нет данных за этот период. Проверьте даты.</p>
      )}
      {plan.days.slice(0, limit).map(({ date, preview }) => (
        <div className="wr-preview-row" key={date}>
          <b>{dateTitle(date)}</b>
          {preview.map((p) => (
            <div key={p.key}>
              <span>{watchMetrics[p.key].label}</span>
              <strong>
                {p.before != null && !p.identical && (
                  <small>{displayWatch(p.key, p.before)} → </small>
                )}
                {displayWatch(p.key, p.after)}
                {p.identical
                  ? " · уже есть"
                  : p.before != null && !p.apply
                    ? " · пропуск"
                    : ""}
              </strong>
            </div>
          ))}
        </div>
      ))}
      {plan.days.length > limit && (
        <button
          className="textlink"
          type="button"
          onClick={() => setLimit(plan.days.length)}
        >
          Показать ещё {plan.days.length - limit} дн.
        </button>
      )}
      {plan.conflicts > 0 && (
        <div className="notebox stack">
          <label className="row">
            <input
              type="checkbox"
              checked={replace}
              onChange={(e) => overwrite(e.target.checked)}
            />
            <span>
              Заменить отличающиеся показатели с часов за этот период (
              {plan.conflicts})
            </span>
          </label>
          <p className="meta">
            По умолчанию сохранённые значения остаются прежними. Ручные записи
            не изменятся.
          </p>
        </div>
      )}
      {data.browserZone && (
        <p className="meta">
          Для части данных без часового пояса использовано время этого
          устройства.
        </p>
      )}
      {!!(data.skipped || data.excluded || data.duplicates) && (
        <p className="meta">
          Пропущено записей с ошибками или пересечениями — {data.skipped}. Вне
          периода — {data.excluded}. Повторов — {data.duplicates}.
        </p>
      )}
      {plan.same > 0 && !plan.conflicts && !hasChanges && (
        <p role="status">Все эти данные уже есть в дневнике.</p>
      )}
      <div className="wr-buttons">
        <button
          type="button"
          className="btn"
          disabled={!hasChanges}
          onClick={() => apply(plan)}
        >
          Сохранить данные
        </button>
        <button type="button" className="btn soft" onClick={cancel}>
          Отмена
        </button>
      </div>
    </div>
  );
}

function Pulse({ days, save }) {
  const [mode, setMode] = useState("idle"),
    [error, setError] = useState(""),
    [reading, show] = useState(null);
  const [confirmed, ask] = useState(false);
  const live = useRef(null);
  const supported =
    typeof navigator !== "undefined" && !!navigator.bluetooth?.requestDevice;
  function disconnect(silent = false) {
    const current = live.current;
    live.current = null;
    clearTimeout(current?.expiry);
    current?.characteristic?.removeEventListener(
      "characteristicvaluechanged",
      current.read,
    );
    current?.device?.removeEventListener(
      "gattserverdisconnected",
      current.ended,
    );
    if (current?.device?.gatt?.connected) current.device.gatt.disconnect();
    if (!silent) {
      setMode("idle");
      show(null);
      ask(false);
    }
  }
  useEffect(() => () => disconnect(true), []);
  async function connect() {
    disconnect();
    setError("");
    setMode("pending");
    const ticket = {};
    live.current = ticket;
    ticket.ended = () => {
      if (live.current === ticket) {
        disconnect();
        setError("Связь с датчиком прервана. Подключите его снова.");
      }
    };
    ticket.read = (event) => {
      if (live.current !== ticket) return;
      const bpm = decodePulse(event.target.value);
      clearTimeout(ticket.expiry);
      show(bpm ? { bpm, at: Date.now() } : null);
      ticket.expiry = setTimeout(() => {
        if (live.current === ticket) show(null);
      }, 15000);
    };
    try {
      const device = await navigator.bluetooth.requestDevice({
        filters: [{ services: ["heart_rate"] }],
      });
      if (live.current !== ticket) return;
      ticket.device = device;
      device.addEventListener("gattserverdisconnected", ticket.ended);
      const gatt = await device.gatt.connect();
      if (live.current !== ticket) {
        if (live.current?.device !== device) gatt.disconnect();
        return;
      }
      const service = await gatt.getPrimaryService("heart_rate");
      if (live.current !== ticket) return;
      ticket.characteristic = await service.getCharacteristic(
        "heart_rate_measurement",
      );
      if (live.current !== ticket) return;
      ticket.characteristic.addEventListener(
        "characteristicvaluechanged",
        ticket.read,
      );
      await ticket.characteristic.startNotifications();
      if (live.current === ticket) setMode("live");
    } catch (e) {
      if (live.current !== ticket) return;
      disconnect();
      setError(
        e.name === "NotFoundError"
          ? "Датчик не выбран или не передаёт пульс."
          : "Не удалось подключиться. Проверьте Bluetooth и разрешения браузера.",
      );
    }
  }
  const date = stamp();
  function record() {
    if (!reading || Date.now() - reading.at > 15000 || mode !== "live") return;
    const time = new Date(reading.at);
    const d = stamp(time);
    if (d !== date) return;
    if (days[d]?.pulse && !confirmed) {
      ask(true);
      return;
    }
    save(d, {
      value: reading.bpm,
      time: time.toTimeString().slice(0, 5),
      source: "bluetooth",
    });
    ask(false);
  }
  return (
    <section className="surface stack wr-live">
      <div className="row">
        <span className="wr-icon">
          {mode === "live" ? <BluetoothConnected /> : <Bluetooth />}
        </span>
        <div>
          <h2 className="section-title">Пульс по Bluetooth</h2>
          <small>
            {mode === "live" ? "Датчик подключён" : "Датчик с передачей пульса"}
          </small>
        </div>
      </div>
      <p className="meta">
        Работает с устройствами, которые передают пульс через Bluetooth Heart
        Rate. Поддержка зависит от модели. Связь активна, пока открыт этот
        экран.
      </p>
      {mode === "live" && (
        <div className="wr-current">
          <HeartPulse size={24} />
          {reading ? (
            <b>{reading.bpm} уд/мин</b>
          ) : (
            <span>Ожидаю сигнал датчика…</span>
          )}
        </div>
      )}
      {mode === "live" && (
        <>
          <p className="meta">
            Сохранится последний замер за сегодня. Он учитывается отдельно от
            пульса покоя.
          </p>
          <button className="btn" disabled={!reading} onClick={record}>
            {confirmed ? "Заменить сегодняшний замер" : "Сохранить замер"}
          </button>
          {confirmed && (
            <button className="textlink" onClick={() => ask(false)}>
              Оставить прежний замер
            </button>
          )}
        </>
      )}
      {!supported ? (
        <p className="notebox">
          В этом браузере Bluetooth недоступен. Данные с часов можно загрузить
          из файла.
        </p>
      ) : mode === "idle" ? (
        <button className="btn soft" onClick={connect}>
          Подключить датчик
        </button>
      ) : (
        <button className="btn soft" onClick={() => disconnect()}>
          {mode === "pending" ? "Отменить подключение" : "Отключить датчик"}
        </button>
      )}
      {error && (
        <p className="sp-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}

export default function Devices({ prefs, update, today, showDay }) {
  const [preview, setPreview] = useState(null),
    [percent, setPercent] = useState(null),
    [error, setError] = useState(""),
    [note, setNote] = useState("");
  const worker = useRef(null),
    input = useRef(null);
  const days = prefs.watchDays || {},
    dates = Object.keys(days).sort().reverse(),
    last = dates[0];
  useEffect(
    () => () => {
      worker.current?.terminate();
      worker.current = null;
    },
    [],
  );
  function cancel() {
    worker.current?.terminate();
    worker.current = null;
    setPercent(null);
    setPreview(null);
    setError("");
  }
  function open(file) {
    if (!file) return;
    cancel();
    setNote("");
    setPercent(0);
    function failed() {
      cancel();
      setError(
        "Не удалось открыть файл. Перезагрузите страницу и повторите импорт.",
      );
    }
    try {
      const job = new Worker(new URL("./wearableWorker.js", import.meta.url), {
        type: "module",
      });
      worker.current = job;
      job.onmessage = (e) => {
        if (worker.current !== job) return;
        const result = e.data;
        if (result.percent != null) {
          setPercent(result.percent);
          return;
        }
        cancel();
        if (result.error) setError(result.error);
        else setPreview(result.data);
      };
      job.onerror = () => {
        if (worker.current === job) failed();
      };
      job.postMessage({ file, today });
    } catch {
      failed();
    }
  }
  function apply(plan) {
    update({ watchDays: plan.next });
    setNote(
      "Данные добавлены в «Восстановление». Показателей — " +
        plan.changed +
        ".",
    );
    cancel();
  }
  return (
    <>
      <section className="surface stack wr-source">
        <div className="row">
          <span className="wr-icon">
            <Watch />
          </span>
          <div>
            <h2 className="section-title">Часы Xiaomi</h2>
            <small>Mi Fitness · Zepp Life</small>
          </div>
        </div>
        {!preview && percent == null && (
          <>
            <p className="muted">
              Загрузите сон, шаги и пульс покоя из файла. Сначала покажем данные
              по дням.
            </p>
            <button
              type="button"
              className="btn"
              onClick={() => input.current?.click()}
            >
              <Upload size={17} />
              Выбрать выгрузку
            </button>
            <input
              hidden
              type="file"
              ref={input}
              aria-label="Выгрузка часов"
              accept=".csv,.zip,.xml"
              onChange={(e) => {
                open(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            <small>
              CSV или ZIP · последние 366 дней. Файл обрабатывается на
              устройстве. Для обновления нужен новый файл.
            </small>
            <details className="wr-help">
              <summary>
                Как получить данные Xiaomi
                <ChevronDown size={16} />
              </summary>
              <ol>
                <li>Синхронизируйте часы с Mi Fitness на телефоне.</li>
                <li>
                  В{" "}
                  <a
                    href="https://account.xiaomi.com/"
                    target="_blank"
                    rel="noreferrer"
                  >
                    аккаунте Xiaomi
                  </a>{" "}
                  откройте «Конфиденциальность → Управление данными → Mi
                  Fitness» и запросите копию.
                </li>
                <li>
                  Загрузите архив или CSV с данными о здоровье. Архив с паролем
                  сначала распакуйте самостоятельно. В имени таблицы ищите{" "}
                  <b>fitness_data</b> или <b>fitness_data_records</b>.
                </li>
              </ol>
              <p className="meta">
                Для Zepp Life подойдут дневные таблицы ACTIVITY и SLEEP.{" "}
                <a
                  href="https://www.mi.com/ru/support/article/KA-09810/"
                  target="_blank"
                  rel="noreferrer"
                >
                  Инструкция Xiaomi
                </a>
              </p>
            </details>
          </>
        )}
        {percent != null && (
          <>
            <p role="status">Читаю файл на устройстве · {percent}%</p>
            <progress className="diary-bar" max={100} value={percent} />
            <button className="textlink" onClick={cancel}>
              Отменить загрузку
            </button>
          </>
        )}
        {error && (
          <p className="sp-error" role="alert">
            {error}
          </p>
        )}
        {preview && (
          <Preview data={preview} days={days} apply={apply} cancel={cancel} />
        )}
        {note && (
          <p role="status" className="notebox">
            {note}
          </p>
        )}
      </section>
      {last && !preview && (
        <section className="surface stack">
          <div className="split">
            <div>
              <h2 className="section-title">{dateTitle(last)}</h2>
              <small>{listSources(days[last])}</small>
            </div>
            <Check size={19} />
          </div>
          <Metrics day={days[last]} />
          <button
            type="button"
            className="btn soft"
            onClick={() => showDay(last)}
          >
            Открыть восстановление
            <ArrowRight size={16} />
          </button>
          {dates.length > 1 && (
            <details className="wr-help">
              <summary>
                Все дни · {dates.length}
                <ChevronDown size={16} />
              </summary>
              {dates.map((d) => (
                <button
                  key={d}
                  type="button"
                  className="wr-link"
                  onClick={() => showDay(d)}
                >
                  <span>
                    {dateTitle(d)}
                    <small>{listSources(days[d])}</small>
                  </span>
                  <ArrowRight size={16} />
                </button>
              ))}
            </details>
          )}
        </section>
      )}
      {!preview && percent == null && (
        <>
          <Pulse
            days={days}
            save={(d, pulse) => {
              update({ watchDays: { ...days, [d]: { ...days[d], pulse } } });
              setNote("Замер пульса записан за сегодня.");
            }}
          />
          <section className="surface stack">
            <details className="wr-help">
              <summary>
                Другие форматы
                <Plus size={17} />
              </summary>
              <p className="meta">
                Можно загрузить XML или ZIP из Apple «Здоровье» и дневные итоги
                в CSV. В CSV укажите дату и нужные показатели. Дроби вводите
                через точку, неизвестные поля оставляйте пустыми. ВСР указывайте
                только в формате SDNN.
              </p>
              <a
                download="athletica-days.csv"
                href={
                  "data:text/csv;charset=utf-8," +
                  encodeURIComponent(
                    "date,sleep_hours,resting_hr,hrv_ms,steps\r\n",
                  )
                }
                className="textlink"
              >
                <FileDown size={16} />
                Скачать шаблон CSV
              </a>
            </details>
            <p className="meta">
              Выбранные показатели попадут в дневник и его резервные копии.
              Исходные файлы, данные аккаунта и идентификаторы устройств не
              сохраняются.
            </p>
          </section>
        </>
      )}
    </>
  );
}
