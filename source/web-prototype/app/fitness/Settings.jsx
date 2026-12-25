import { useState, useEffect } from "react";
import { download, readVault } from "./vault";
import { validate, pack, csv } from "./backup";
import { get } from "./model";
import Sync from "./Sync";
let promptEvent;
if (typeof window !== "undefined")
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    promptEvent = e;
  });
export default function Settings({ state, update, today, restore }) {
  const { prefs, history } = state,
    [error, msg] = useState(""),
    [candidate, preview] = useState(null),
    [ready, setReady] = useState(false);
  useEffect(() => {
    navigator.serviceWorker
      ?.getRegistration()
      .then((r) => setReady(!!r?.active));
  }, []);
  const change = (patch) => update({ prefs: { ...prefs, ...patch } });
  function inspect(data) {
    try {
      if (!data) throw Error("Копий пока нет");
      preview(validate(data));
      msg("");
    } catch (e) {
      preview(null);
      msg(e.message);
    }
  }
  return (
    <div className="twin">
      <div className="stack">
        <section className="surface stack">
          <h2 className="section-title">Экран и тренировка</h2>
          <div className="wrap">
            {[
              ["light", "Светлая"],
              ["dark", "Тёмная"],
            ].map(([value, label]) => (
              <button
                key={value}
                aria-pressed={(prefs.theme || "light") === value}
                className={
                  "pill " + ((prefs.theme || "light") === value ? "on" : "")
                }
                onClick={() => change({ theme: value })}
              >
                {label}
              </button>
            ))}
          </div>
          <label className="split">
            Вес
            <select
              className="field"
              value={prefs.units || "kg"}
              onChange={(e) => change({ units: e.target.value })}
            >
              <option value="kg">Килограммы</option>
              <option value="lb">Фунты</option>
            </select>
          </label>
          {[
            ["sound", "Сигнал конца отдыха", true],
            ["vibration", "Вибрация", !!navigator.vibrate],
            ["wake", "Не гасить экран во время занятия", !!navigator.wakeLock],
          ].map(([k, title, enabled]) => (
            <label key={k} className="split">
              {title}
              {!enabled && " · не поддерживается"}
              <input
                type="checkbox"
                checked={!!prefs[k]}
                disabled={!enabled}
                onChange={(e) => change({ [k]: e.target.checked })}
              />
            </label>
          ))}
          <h3>Исключения из программы</h3>
          {prefs.excluded?.length ? (
            prefs.excluded.map((id) => (
              <button
                className="textlink"
                key={id}
                onClick={() =>
                  change({ excluded: prefs.excluded.filter((i) => i !== id) })
                }
              >
                {get(id)?.display} · Вернуть
              </button>
            ))
          ) : (
            <small>Исключить движение можно в его карточке.</small>
          )}
        </section>
        <section className="surface stack">
          <h3>Приложение на устройстве</h3>
          <p>
            {ready
              ? "Установлен офлайн-кэш."
              : "Для установки откройте автономную сборку по HTTPS или с локального сервера."}
          </p>
          <button
            className="btn soft"
            onClick={async () => {
              if (promptEvent) {
                await promptEvent.prompt();
                promptEvent = null;
              } else
                msg(
                  "Откройте меню браузера и выберите «Установить приложение» или «На экран Домой», если пункт доступен.",
                );
            }}
          >
            Как установить
          </button>
          <small>Athletica AI · 0.2 · бета</small>
        </section>
      </div>
      <div className="stack">
        <section className="surface stack">
          <h2 className="section-title">Ваши данные</h2>
          <p className="meta">
            Дневник хранится в этом браузере. В файле резервной копии есть
            личные данные, включая заметки и историю чата. Храните его в
            защищённом месте.
          </p>
          <button
            className="btn"
            onClick={() =>
              download("athletica-" + today + ".json", pack(state))
            }
          >
            Скачать дневник · JSON
          </button>
          <button
            className="btn soft"
            onClick={() =>
              download(
                "training-" + today + ".csv",
                csv(history),
                "text/csv;charset=utf-8",
              )
            }
          >
            Выгрузить подходы · CSV
          </button>
          <label>
            Импорт дневника
            <input
              type="file"
              className="field"
              accept=".json"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                preview(null);
                try {
                  if (file.size > 16000000) throw Error();
                  inspect(JSON.parse(await file.text()));
                } catch {
                  msg("Не удалось прочесть JSON до 16 МБ.");
                }
              }}
            />
          </label>
          {["previous", "restore"].map((key) => (
            <button
              key={key}
              className="textlink"
              onClick={async () => {
                try {
                  inspect((await readVault(key))?.data);
                } catch {
                  msg("Хранилище недоступно");
                }
              }}
            >
              {key === "previous"
                ? "Посмотреть предыдущее сохранение"
                : "Копия до импорта"}
            </button>
          ))}
          {candidate && (
            <div className="notebox stack">
              <b>Заменить дневник?</b>
              <p>
                {candidate.prefs.name || "Профиль"} · занятий{" "}
                {candidate.history.length} · дней в плане{" "}
                {Object.keys(candidate.plans).length}. Текущую версию сохраним
                отдельно.
              </p>
              <button
                className="btn"
                onClick={() => restore(candidate).catch((e) => msg(e.message))}
              >
                Восстановить копию
              </button>
              <button onClick={() => preview(null)}>Отмена</button>
            </div>
          )}
          {error && <p role="status">{error}</p>}
        </section>
        <Sync state={state} inspect={inspect} />
      </div>
    </div>
  );
}
