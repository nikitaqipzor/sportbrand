import { useState } from "react";
export default function Sync({ state, inspect }) {
  const [user, login] = useState(""),
    [message, say] = useState(""),
    [version, revision] = useState(null),
    [busy, wait] = useState(false);
  async function api(path, body) {
    const res = await fetch("/api/beta/" + path, {
      method: body ? "POST" : "GET",
      headers: { "Content-Type": "application/json" },
      body: body && JSON.stringify(body),
      cache: "no-store",
    });
    if (!res.headers.get("content-type")?.includes("application/json"))
      throw Error(
        "Запустите сервер автономной сборки. Локальный дневник доступен.",
      );
    const data = await res.json();
    if (!res.ok) throw Error(data.error || "Ошибка соединения");
    return data;
  }
  async function run(fn) {
    wait(true);
    say("");
    try {
      await fn();
    } catch (e) {
      say(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <section className="surface stack">
      <h3>Серверная копия</h3>
      <small>
        Ручная синхронизация на вашем сервере. Вход не заменяет дневник
        браузера. Передача данных происходит только при выборе действия.
      </small>
      {!user ? (
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const data = Object.fromEntries(new FormData(form));
            const path = e.nativeEvent.submitter?.value || "login";
            run(async () => {
              const r = await api(path, data);
              login(r.email);
              revision(r.rev === 0 ? 0 : null);
              say(
                r.rev
                  ? "Сначала проверьте серверную копию."
                  : "Серверная копия ещё не создана.",
              );
            });
          }}
        >
          <input
            required
            className="field"
            name="email"
            type="email"
            placeholder="Электронная почта"
            aria-label="Электронная почта"
            autoComplete="username"
          />
          <input
            required
            className="field"
            type="password"
            name="password"
            minLength={12}
            maxLength={128}
            placeholder="Пароль от 12 символов"
            aria-label="Пароль"
            autoComplete="current-password"
          />
          <div className="wrap">
            <button className="btn soft" disabled={busy} value="login">
              Войти
            </button>
            <button disabled={busy} value="register" className="textlink">
              Создать аккаунт
            </button>
          </div>
        </form>
      ) : (
        <>
          <b>{user}</b>
          <button
            className="btn soft"
            disabled={busy}
            onClick={() =>
              run(async () => {
                const r = await api("snapshot");
                if (r.email !== user) throw Error("Войдите заново");
                revision(r.rev);
                if (r.rev) {
                  inspect(r.data);
                  say("Версия " + r.rev + ". Проверьте копию в разделе выше.");
                } else say("На сервере нет записей");
              })
            }
          >
            Сверить копию
          </button>
          <button
            className="btn"
            disabled={busy || version === null}
            onClick={() => {
              if (
                confirm(
                  "Отправить весь дневник, включая заметки и чат, и заменить копию аккаунта " +
                    user +
                    "?",
                )
              )
                run(async () => {
                  const r = await api("snapshot", {
                    email: user,
                    rev: version,
                    data: state,
                  });
                  revision(r.rev);
                  say("Сохранено на сервере · версия " + r.rev);
                });
            }}
          >
            Отправить дневник
          </button>
          <button
            disabled={busy}
            className="textlink"
            onClick={() =>
              run(async () => {
                await api("logout", {});
                login("");
                revision(null);
              })
            }
          >
            Выйти
          </button>
        </>
      )}
      <p role="status">{message}</p>
    </section>
  );
}
