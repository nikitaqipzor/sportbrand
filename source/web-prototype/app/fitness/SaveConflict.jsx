import { useEffect, useState } from "react";
import { download, draftKeys, readVault, saveDraft } from "./vault";
import { pack } from "./backup";

function exportDraft(key, data) {
  download("athletica-draft-" + key.split(":")[1] + ".json", pack(data));
}

export function SaveConflict({ draft, reopen }) {
  const [status, setStatus] = useState("saving");
  const [exported, setExported] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  useEffect(() => {
    // This is deliberately a different key from current, previous and restore.
    saveDraft(draft.draftKey, draft.data)
      .then(() => setStatus("saved"))
      .catch(() => setStatus("failed"));
  }, [draft]);
  return (
    <div className="fit" data-theme={draft.data.prefs?.theme || "light"}>
      <main className="desk">
        <div className="inner">
          <section className="surface stack" aria-labelledby="draft-heading">
            <h1 id="draft-heading" className="section-title">
              Сохранение приостановлено
            </h1>
            <p role="alert">{draft.message}</p>
            <p>
              Эти изменения не попали в основной дневник. Черновик содержит весь
              дневник этой вкладки, включая личные данные.
            </p>
            <p role="status">
              {status === "saving" && "Сохраняем черновик отдельно…"}
              {status === "saved" &&
                "Черновик сохранён в этом браузере. Он доступен в разделе «Профиль → Настройки и данные»."}
              {status === "failed" &&
                "Хранилище недоступно. Скачайте черновик и проверьте файл перед выходом из вкладки."}
            </p>
            <button
              className="btn"
              onClick={() => {
                setConfirmed(false);
                exportDraft(draft.draftKey, draft.data);
                setExported(true);
              }}
            >
              Скачать черновик · JSON
            </button>
            {status === "failed" && exported && (
              <label className="row">
                <input
                  type="checkbox"
                  checked={confirmed}
                  onChange={(event) => setConfirmed(event.target.checked)}
                />
                Я проверил, что файл черновика сохранён на устройстве
              </label>
            )}
            <button
              className="btn soft"
              onClick={reopen}
              disabled={
                status === "saving" || (status === "failed" && !confirmed)
              }
            >
              Открыть основной дневник
            </button>
          </section>
        </div>
      </main>
    </div>
  );
}

export function AlternateDiary({ raw, dismiss }) {
  if (!raw) return null;
  let value = raw,
    readable = false;
  try {
    const data = JSON.parse(raw)?.data;
    if (data) {
      value = pack(data);
      readable = true;
    }
  } catch {
    // Do not discard a damaged copy.
  }
  return (
    <section className="surface stack">
      <h2 className="section-title">Найдена отдельная копия дневника</h2>
      <p>
        {readable
          ? "В ней могут быть другие записи. Скачайте файл и сравните его с основным дневником через «Импорт дневника». Подтверждение импорта заменит весь дневник."
          : "Копию не удалось прочитать. Скачайте исходный файл для восстановления."}{" "}
        Файл содержит личные данные.
      </p>
      <button
        className="btn soft"
        onClick={() => download("athletica-alternate.json", value)}
      >
        Скачать отдельную копию
      </button>
      {dismiss && (
        <button className="btn soft" onClick={dismiss}>
          Скрыть до перезагрузки
        </button>
      )}
    </section>
  );
}

export function VaultUnavailable({ pending, alternate }) {
  return (
    <div className="fit" data-theme="light">
      <main className="desk">
        <div className="inner">
          <section className="surface stack">
            <h1 className="section-title">Дневник временно недоступен</h1>
            <p role="alert">
              Браузер не открыл основное хранилище. Запись приостановлена.
              Закройте другие вкладки дневника, проверьте доступ к данным сайта
              и повторите попытку. Не очищайте данные сайта.
            </p>
            {pending && (
              <>
                <p>
                  В этой вкладке есть несохранённые изменения. Скачайте файл с
                  личными данными перед выходом.
                </p>
                <button
                  className="btn soft"
                  onClick={() =>
                    download("athletica-pending.json", pack(pending))
                  }
                >
                  Скачать несохранённые изменения
                </button>
              </>
            )}
            <button className="btn" onClick={() => window.location.reload()}>
              Повторить открытие
            </button>
          </section>
          <AlternateDiary raw={alternate} />
          <DraftCopies />
        </div>
      </main>
    </div>
  );
}

export function DraftCopies() {
  const [keys, setKeys] = useState([]);
  const [error, setError] = useState("");
  useEffect(() => {
    draftKeys()
      .then(setKeys)
      .catch(() => setError("Не удалось загрузить список черновиков."));
  }, []);
  async function save(key) {
    try {
      const copy = await readVault(key);
      if (!copy) throw Error();
      exportDraft(key, copy.data);
      setError("");
    } catch {
      setError("Не удалось открыть черновик.");
    }
  }
  if (!keys.length && !error) return null;
  return (
    <section className="surface stack">
      <h2 className="section-title">Отдельные черновики</h2>
      <p>
        Скачайте нужный файл и проверьте его через «Импорт дневника». При
        подтверждении импорта черновик заменит весь дневник. Записи не
        объединяются.
      </p>
      {keys.map((key) => (
        <button className="btn soft" key={key} onClick={() => save(key)}>
          Скачать черновик ·{" "}
          {new Date(Number(key.split(":")[1])).toLocaleString("ru-RU")}
        </button>
      ))}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
