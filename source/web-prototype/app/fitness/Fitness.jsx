"use client";
import { useLayoutEffect, useEffect, useRef, useState } from "react";
import { CheckCircle2, ChevronLeft, Play, Sparkles, X } from "lucide-react";
import { start, replaceExercise, pause, finish } from "./session";
import {
  get,
  format,
  stamp,
  initial,
  readState,
  complete,
  freshFilters,
  presets,
  plural,
  numSets,
} from "./model";
import { Brand, Nav, media, SetSummary } from "./Elements";
import { Library, Catalog, Exercise, Swap } from "./Library";
import { Today, Plan, Progress } from "./Diary";
import Support from "./Support";
import { catalog, all } from "./model";
import { alternateDiary, draftKey, readVault, writeVault } from "./vault";
import { AlternateDiary, DraftCopies, SaveConflict, VaultUnavailable } from "./SaveConflict";
import { validate } from "./backup";
import { compact, estimateMinutes } from "./metrics";
import Program from "./Program.jsx";
import { extendProgram } from "./program.js";
import Settings from "./Settings";
import Trainer from "./Trainer";
import "./beta.css";
import Workout from "./Workout";

const pendingKey = "athletica:pending:v4";
function pendingSave(value) {
  try {
    if (value) sessionStorage.setItem(pendingKey, JSON.stringify(value));
    else sessionStorage.removeItem(pendingKey);
  } catch {
    /* IndexedDB remains the primary store. */
  }
}
function preserveDraft(data, writer, message, key = draftKey(writer)) {
  const draft = { data, writer, message, draftKey: key };
  // Persist the marker synchronously, before the separate durable write.
  // A reload must never promote a conflicted draft to the current diary.
  pendingSave(draft);
  return draft;
}
const pageLabels = {
  program: "Моя программа",
  settings: "Настройки и данные",
  today: "Сегодня",
  plan: "Мой план",
  library: "Библиотека",
  catalog: "Каталог упражнений",
  exercise: "Упражнение",
  swap: "Замена упражнения",
  progress: "Прогресс",
  summary: "Итоги занятия",
  wellness: "Восстановление",
  nutrition: "Питание",
  profile: "Профиль",
  coach: "Тренер",
  setup: "Мои настройки",
  devices: "Устройства",
  subscription: "Подписка",
};
function Popup({ title, close, children }) {
  const dialog = useRef(null);
  useEffect(() => {
    const d = dialog.current;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      className="modal"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      ref={dialog}
      aria-label={title}
    >
      <div className="split">
        <h2 className="section-title">{title}</h2>
        <button onClick={close} aria-label="Закрыть" className="iconbtn">
          <X />
        </button>
      </div>
      {children}
    </dialog>
  );
}
export default function Fitness() {
  const [state, set] = useState(null),
    [today, setToday] = useState(""),
    [page, setPage] = useState("today"),
    [date, setDate] = useState(""),
    [loadError, fail] = useState(false);
  const [item, setItem] = useState(19),
    [filters, setFilters] = useState(freshFilters),
    [side, setSide] = useState("back"),
    [zone, setZone] = useState("back");
  const [purpose, setPurpose] = useState(null),
    [reason, setReason] = useState("busy"),
    [popup, setPopup] = useState(""),
    [undo, setUndo] = useState(null),
    [notice, noticeSet] = useState(""),
    [summary, setSummary] = useState(null),
    [pickCount, countSet] = useState(3);
  const rev = useRef(0),
    queue = useRef(Promise.resolve()),
    [conflict, warn] = useState(null),
    [unavailable, block] = useState(null),
    [alternate, setAlternate] = useState(null),
    [hidden, hideAlternate] = useState(false),
    [journalDay, journalDate] = useState("");
  const route = useRef([]),
    pos = useRef(0),
    toastTimer = useRef(),
    stored = useRef(null),
    unreadable = useRef(false);
  useEffect(() => {
    let cancelled = false;
    function openHash() {
      const hash=window.location.hash;
      const demoId={"#row":19,"#bench":439,"#squat":426}[hash] || Number(/^#3d-(\d+)$/.exec(hash)?.[1]);
      if (demoId>=1&&demoId<=918) {
        setItem(demoId);
        reset("exercise");
      } else if (["#videos", "#3d", "#mocap", "#videopose"].includes(hash)) {
        setFilters({ ...freshFilters(), video: hash==="#videos", model: hash==="#3d", recorded: hash==="#videopose" ? "video" : hash==="#mocap" });
        reset("catalog");
      } else return false;
      journalDate("");
      route.current = [{ page: "library", scroll: 0 }];
      window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
      return true;
    }
    const init = setTimeout(async () => {
      const d = stamp();
      setToday(d);
      setDate(d);
      let pending, snapshot;
      try {
        pending = JSON.parse(sessionStorage.getItem(pendingKey));
      } catch {}
      try {
        snapshot = await readVault();
      } catch {
        if (!cancelled)
          block({ pending: pending?.data, alternate: alternateDiary() });
        return;
      }
      if (cancelled) return;
      const legacy = alternateDiary(snapshot?.data);
      setAlternate(legacy);
      try {
        rev.current = snapshot?.rev || 0;
        const recover =
          pending &&
          !pending.draftKey &&
          (pending.rev === rev.current ||
            (pending.writer && pending.writer === snapshot?.writer));
        if (pending?.data && !recover) {
          unreadable.current = true;
          warn(preserveDraft(
            pending.data,
            pending.writer || crypto.randomUUID(),
            pending.message || "После записи в другой вкладке остались несохранённые изменения.",
            pending.draftKey?.startsWith?.("conflict:") ? pending.draftKey : undefined,
          ));
          return;
        }
        const migrate = !snapshot && !recover && legacy;
        const s = validate(
          recover ? pending.data :
            snapshot ? snapshot.data :
              migrate ? JSON.parse(legacy)?.data : readState(),
        );
        catalog.installCustom(s.custom);
        // Only validated data can enter the normal revision-checked queue.
        if (migrate) setAlternate(null);
        if (snapshot && !recover) stored.current = s;
        set(s);
        window.addEventListener("hashchange", openHash);
        if (openHash()) return;
        if (s.active) setPage("workout");
        else if (s.prefs.onboarded === false) setPage("program");
      } catch {
        if (!cancelled) {
          fail(true);
          unreadable.current = true;
          set(initial());
          setPage("settings");
        }
      }
    }, 0);
    const t = setInterval(() => setToday(stamp()), 30000);
    return () => {
      cancelled = true;
      window.removeEventListener("hashchange", openHash);
      clearTimeout(init);
      clearInterval(t);
      clearTimeout(toastTimer.current);
    };
  }, []);
  const writer = useRef(null);
  useLayoutEffect(() => {
    if (!state || state === stored.current || unreadable.current) return;
    stored.current = state;
    writer.current ??= crypto.randomUUID();
    pendingSave({ data: state, writer: writer.current, rev: rev.current });
    queue.current = queue.current.then(async () => {
      if (unreadable.current) return;
      try {
        rev.current = await writeVault(
          state,
          rev.current,
          "current",
          writer.current,
        );
        if (stored.current === state) pendingSave(null);
        fail(false);
      } catch (e) {
        unreadable.current = true;
        // A newer state may already be queued while this transaction fails.
        const message = e instanceof DOMException
          ? "Не удалось записать изменения. Проверьте доступ к данным сайта и свободное место на устройстве."
          : e.message;
        warn(preserveDraft(stored.current, writer.current, message));
      }
    });
  }, [state]);
  useEffect(() => {
    window.scrollTo({ top: pos.current, behavior: "instant" });
    pos.current = 0;
  }, [page]);
  useEffect(() => {
    if (!today || !state?.program?.autoExtend || today <= state.program.end)
      return;
    const patch = extendProgram(state, today, all);
    if (patch)
      queueMicrotask(() => set((v) => (v === state ? { ...v, ...patch } : v)));
  }, [today, state]);
  const wake = !!(state?.active && state.prefs.wake && !state.active.pausedAt);
  useEffect(() => {
    if (!wake || !navigator.wakeLock) return;
    let lock,
      cancelled = false;
    async function keep() {
      if (document.hidden || (lock && !lock.released)) return;
      try {
        lock = await navigator.wakeLock.request("screen");
        if (cancelled) lock.release();
      } catch {}
    }
    keep();
    document.addEventListener("visibilitychange", keep);
    return () => {
      cancelled = true;
      lock?.release();
      document.removeEventListener("visibilitychange", keep);
    };
  }, [wake]);
  if (unavailable) return <VaultUnavailable {...unavailable} />;
  if (conflict)
    return (
      <SaveConflict
        draft={conflict}
        reopen={() => {
          pendingSave(null);
          window.location.reload();
        }}
      />
    );
  if (!state)
    return (
      <main className="loading">
        <Brand />
        <span role="status">Открываем дневник…</span>
      </main>
    );
  const { prefs, plans, history, active, favorite, recent } = state,
    plan = plans[today] || presets[6];
  const current = active?.items[active.index],
    ex = get(item);
  const update = (patch) => set((s) => ({ ...s, ...patch }));
  function toast(msg) {
    clearTimeout(toastTimer.current);
    noticeSet(msg);
    toastTimer.current = setTimeout(() => noticeSet(""), 3600);
  }
  function visit(k) {
    if (k !== page) {
      route.current.push({ page, scroll: window.scrollY, purpose, journalDay });
      setPage(k);
    }
    setPopup("");
  }
  function reset(k) {
    route.current = [];
    setPurpose(null);
    setPopup("");
    setPage(k);
    pos.current = 0;
    window.scrollTo(0, 0);
  }
  function go(k) {
    journalDate("");
    if (k === "resume" && active) {
      begin();
      return;
    }
    if (k === "plan") setDate(today);
    if (k === "library") {
      setFilters(freshFilters());
      setPurpose(null);
    }
    if (k === "favorites") {
      setPurpose(null);
      browse({ mode: "fav" });
      return;
    }
    if (["today", "plan", "library", "progress", "profile"].includes(k))
      reset(k);
    else visit(k);
  }
  function back() {
    setPopup("");
    const old = route.current.pop() || { page: "today", scroll: 0 };
    if (old.page === "plan" || page === "swap") setPurpose(null);
    if (page === "swap" && old.page === "exercise") {
      if (purpose?.from) choose(purpose.from);
      setPurpose(old.purpose || null);
    }
    journalDate(old.journalDay && old.journalDay <= today ? old.journalDay : "");
    pos.current = old.scroll;
    setPage(old.page);
  }
  function pickDay(d) {
    setDate(d);
    if (page !== "plan") visit("plan");
  }
  function browse(patch = {}) {
    setFilters({ ...freshFilters(), ...patch });
    visit("catalog");
  }
  function choose(id) {
    setItem(id);
    update({ recent: [id, ...recent.filter((v) => v !== id)].slice(0, 40) });
  }
  function open(id) {
    choose(id);
    visit("exercise");
  }
  function openInPlan(id) {
    if (date >= today || date === active?.date)
      setPurpose({ type: "add", date });
    open(id);
  }
  function toggle(id) {
    update({
      favorite: favorite.includes(id)
        ? favorite.filter((v) => v !== id)
        : [id, ...favorite],
    });
    toast(
      favorite.includes(id) ? "Удалено из избранного" : "Добавлено в избранное",
    );
  }
  function mutate(fn) {
    const draft = structuredClone(active);
    fn(draft);
    update({ active: draft });
  }
  function begin() {
    if (!active && plan.ids.length) {
      setUndo(null);
      update({
        active: {
          ...start(plan.ids),
          date: today,
          title: plan.title,
          targets: plan.targets,
          sport: plan.sport,
          place: plan.place,
          minutes: plan.minutes,
        },
      });
    }
    if (active || plan.ids.length) reset("workout");
    else pickDay(today);
  }
  function setPlan(d, next) {
    setUndo({ d, old: plans[d] || presets[6] });
    update({ plans: { ...plans, [d]: next } });
  }
  function undoPlan() {
    if (!undo) return;
    update({ plans: undo.snapshot || { ...plans, [undo.d]: undo.old } });
    setUndo(null);
    toast("Изменение отменено");
  }
  function startSwap(id, d = today) {
    if (prefs.painNow || prefs.checkins?.[today]?.discomfort?.length) {
      pain();
      return;
    }
    const ongoing = active?.date === d;
    if (ongoing && (active.pausedAt != null || current.id !== id)) {
      reset("workout");
      return;
    }
    setPurpose({ type: "swap", date: d, from: id, live: ongoing });
    setReason("busy");
    visit("swap");
  }
  function pain() {
    if (active) mutate((x) => pause(x));
    setPopup("pain");
  }
  function end() {
    const entry = finish(active);
    set(complete(state));
    setSummary(entry.id);
    if (numSets(entry)) reset("summary");
    else {
      reset("today");
      toast("Занятие без записей закрыто");
    }
  }
  const destination = purpose?.date || active?.date || today,
    live = !!active && active.date === destination;
  const destPlan = plans[destination] || presets[6],
    list = live ? active.items.map((a) => a.id) : destPlan.ids;
  const swapping = purpose?.type === "swap";
  const existing = purpose?.type !== "free" && list.includes(item),
    sibling = list.find((v) => get(v).family === ex.family);
  const canSwap =
    existing && (!live || (current.id === item && active.pausedAt == null));
  const canChange =
    purpose?.type !== "free" &&
    sibling &&
    !existing &&
    (!live || (current.id === sibling && active.pausedAt == null));
  const cta =
    purpose?.type === "free"
      ? "Начать с этого упражнения"
      : swapping
        ? existing
          ? "Уже в занятии · Назад"
          : "Заменить в этом занятии"
        : existing
          ? live
            ? "К текущей тренировке"
            : "Открыть в плане"
          : canChange
            ? "Изменить вариант в занятии"
            : live
              ? "Добавить в тренировку"
              : destination === today
                ? "Добавить на сегодня"
                : "Добавить на " + format(destination);
  function apply(id) {
    if (purpose?.type === "free" && !active) {
      update({
        active: {
          ...start([id]),
          date: today,
          title: "Свободная тренировка",
          sport: get(id).sport,
          minutes: 0,
        },
      });
      reset("workout");
      return;
    }
    if (list.includes(id)) {
      if (swapping) {
        back();
        return;
      }
      if (live) reset("workout");
      else {
        setDate(destination);
        reset("plan");
      }
      return;
    }
    const from = swapping ? purpose.from : canChange ? sibling : 0;
    if (live) {
      if (from) {
        if (active.pausedAt != null || current.id !== from) {
          reset("workout");
          return;
        }
        mutate((s) => replaceExercise(s, id));
      } else
        mutate((s) => {
          s.items.push({ id, sets: [], done: false });
        });
      reset("workout");
      toast(from ? "Упражнение заменено" : "Добавлено в тренировку");
      return;
    }
    const ids = from ? list.map((i) => (i === from ? id : i)) : [...list, id];
    const x = get(id);
    const targets = { ...destPlan.targets };
    if (from) delete targets[from];
    const next = {
      ...destPlan,
      title: list.length ? destPlan.title : "Моя тренировка",
      sport: ids.some((i) => get(i).sport !== x.sport) ? "mixed" : x.sport,
      ids,
      targets,
      minutes: estimateMinutes(ids, targets, prefs.rest),
    };
    setPlan(destination, next);
    setDate(destination);
    reset("plan");
    toast(from ? "Изменено только это занятие" : "Упражнение добавлено");
  }
  const saved = history.find((w) => w.id === summary);
  const showBack =
    !["today", "library", "progress", "profile"].includes(page) &&
    (page !== "plan" || route.current.length);
  const liveSets = active ? numSets(finish(active)) : 0;
  const shortIds = compact(plan, pickCount),
    shortMins = estimateMinutes(shortIds, plan.targets, prefs.rest);
  const addFree = () => {
    if (active) {
      begin();
      return;
    }
    setPurpose({ type: "free", date: today });
    browse({});
  };
  function commitPlans(nextPlans, focusDate = date) {
    setUndo({ d: focusDate, snapshot: plans });
    update({ plans: nextPlans });
    setDate(focusDate);
  }
  const homeProps = {
    addFree,
    commitPlans,
    toast,
    update,
    state,
    today,
    go,
    open,
    pickDay,
    begin,
    pain,
    startSwap,
  };
  return (
    <div className="fit" data-theme={prefs.theme || "light"}>
      <Nav page={page} go={go} prefs={prefs} active={active} />
      <main className="desk">
        <div className="inner">
          <div className="mobile-head">
            <button onClick={() => go("today")}>
              <Brand />
            </button>
            <button
              className="avatar"
              onClick={() => go("profile")}
              aria-label="Открыть профиль"
            >
              {(prefs.name || "А").slice(0, 1).toUpperCase()}
            </button>
          </div>
          <div className="page-top">
            {showBack ? (
              <button
                className="return"
                onClick={page === "workout" ? () => reset("today") : back}
              >
                <ChevronLeft size={18} />
                {page === "workout" ? "Сегодня" : "Назад"}
              </button>
            ) : (
              <span className="dateline">
                {format(today, {
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                })}
              </span>
            )}
            {!["workout", "coach"].includes(page) && (
              <button
                className="btn soft coach-link"
                onClick={() => go("coach")}
              >
                <Sparkles size={17} />
                Тренер
              </button>
            )}
          </div>
          {page !== "workout" && (
            <h1 className="page-title">
              {page === "today" && prefs.name
                ? "Привет, " + prefs.name + "!"
                : pageLabels[page]}
            </h1>
          )}
          {alternate && (!hidden || page === "settings") && (
            <AlternateDiary
              raw={alternate}
              dismiss={page === "settings" ? null : () => hideAlternate(true)}
            />
          )}
          {loadError && (
            <div className="notebox alert" role="alert">
              Данные не загружены. Запись приостановлена. Проверьте резервные копии.
            </div>
          )}
          {active &&
            !["workout", "today", "swap", "exercise"].includes(page) && (
              <button className="live-link" onClick={begin}>
                <Play size={16} />
                {active.pausedAt ? "На паузе" : "В процессе"} · {active.title} ·
                Вернуться
              </button>
            )}
          {page === "today" && (
            <>
              <Today
                {...homeProps}
                shorten={() => {
                  countSet(Math.ceil(plan.ids.length / 2));
                  setPopup("short");
                }}
              />
              {undo?.d === today && !active && (
                <div className="notebox split undo-home">
                  План изменён{" "}
                  <button className="textlink" onClick={undoPlan}>
                    Отменить
                  </button>
                </div>
              )}
            </>
          )}
          {page === "plan" && (
            <Plan
              {...homeProps}
              open={openInPlan}
              date={date}
              setPlan={setPlan}
              onBrowse={() => {
                setPurpose({ type: "add", date });
                browse({});
              }}
              saveTemplate={(p) => {
                update({
                  templates: [
                    p,
                    ...state.templates.filter((t) => t.title !== p.title),
                  ],
                });
                toast("Шаблон сохранён");
              }}
              undo={undoPlan}
              showUndo={undo?.d === date && active?.date !== date}
            />
          )}
          {page === "library" && (
            <Library
              {...{
                state,
                update,
                browse,
                filters,
                side,
                setSide,
                zone,
                setZone,
                favorites: favorite,
                recents: recent,
                onOpen: open,
              }}
            />
          )}
          {page === "catalog" && (
            <Catalog
              {...{
                filters,
                setFilters,
                prefs,
                favorites: favorite,
                recents: recent,
                toggle,
                onOpen: open,
                context: swapping
                  ? "Вручную вместо: " + get(purpose.from).display
                  : purpose
                    ? "План на " + format(destination)
                    : "",
              }}
            />
          )}
          {page === "exercise" && (
            <Exercise key={item}
              {...{
                id: item,
                prefs,
                update,
                choose,
                toggle,
                favorites: favorite,
                history,
                select: apply,
                cta,
                swap:
                  !swapping && canSwap
                    ? () => startSwap(item, destination)
                    : null,
              }}
            />
          )}
          {page === "swap" && purpose && (
            <Swap
              {...{
                id: purpose.from,
                reason,
                setReason,
                excluded: list,
                prefs,
                inspect: open,
                pick: apply,
                manual: () => browse({ sport: get(purpose.from).sport }),
                pain,
              }}
            />
          )}
          {page === "workout" && active && (
            <Workout
              {...{
                session: active,
                addExercise: () => {
                  setPurpose({ type: "add", date: active.date });
                  browse({});
                },
                mutate,
                get,
                prefs,
                viewExercise: open,
                swap: () => startSwap(current.id, active.date),
                pain,
                onFinish: () => setPopup("end"),
                history,
                media,
              }}
            />
          )}
          {page === "progress" && (
            <Progress
              {...homeProps}
              entries={history}
              select={(id) => {
                setSummary(id);
                visit("summary");
              }}
            />
          )}
          {page === "summary" && saved && (
            <div className="stack">
              <SetSummary history={history} prefs={prefs} entry={saved} />
              <button className="btn" onClick={() => go("progress")}>
                Весь прогресс
              </button>
            </div>
          )}
          {page === "program" && <Program {...homeProps} />}
          {page === "settings" && <DraftCopies />}
          {page === "settings" && (
            <Settings
              {...homeProps}
              restore={async (s) => {
                await queue.current;
                rev.current = await writeVault(s, rev.current, "current", "", true);
                pendingSave(null);
                window.location.reload();
              }}
            />
          )}
          {page === "coach" && <Trainer key={today} {...homeProps} />}
          {page === "profile" && (
            <div className="beta-actions">
              <button className="btn" onClick={() => go("program")}>
                Настроить программу
              </button>
              <button className="btn soft" onClick={() => go("settings")}>
                Настройки и данные
              </button>
            </div>
          )}
          {["wellness", "nutrition"].includes(page) && (
            <label className="row beta-date">
              Дата записи
              <input
                className="field"
                type="date"
                max={today}
                value={journalDay || today}
                onChange={(e) =>
                  journalDate(e.target.value <= today ? e.target.value : "")
                }
              />
            </label>
          )}
          {[
            "profile",
            "wellness",
            "nutrition",
            "setup",
            "devices",
            "subscription",
          ].includes(page) && (
            <>
              <Support
                key={page === "devices" ? today : journalDay || today}
                {...{
                  page,
                  prefs,
                  update: (patch) => update({ prefs: { ...prefs, ...patch } }),
                  navigate: go,
                  showDay: (d) => {
                    go("wellness");
                    journalDate(d === today ? "" : d);
                  },
                  back,
                  plans,
                  today: page === "devices" ? today : journalDay || today,
                  history,
                  active,
                }}
              />
              {page === "profile" && (
                <p className="meta archive">Athletica · Тестовая версия</p>
              )}
            </>
          )}
        </div>
      </main>
      {popup === "short" && (
        <Popup title="Укоротить занятие" close={() => setPopup("")}>
          <div className="stack">
            <p>
              Оставить {plural(pickCount)} из {plan.ids.length}. Изменится
              только сегодняшний план.
            </p>
            <input
              type="range"
              aria-label="Число упражнений"
              min="1"
              max={plan.ids.length - 1}
              value={pickCount}
              onChange={(e) => countSet(+e.target.value)}
            />
            <div>
              {shortIds.map((id) => (
                <p key={id} className="compact-line">
                  {get(id).display}
                </p>
              ))}
            </div>
            <button
              className="btn"
              onClick={() => {
                setPlan(today, { ...plan, ids: shortIds, minutes: shortMins });
                setPopup("");
                toast("План сокращён");
              }}
            >
              Оставить около {shortMins} мин
            </button>
          </div>
        </Popup>
      )}
      {popup === "pain" && (
        <Popup
          title={active ? "Тренировка на паузе" : "Отметить самочувствие"}
          close={() => {
            if (active) reset("workout");
            else setPopup("");
          }}
        >
          <div className="stack">
            <p>
              Остановитесь, если движение вызывает боль. Автоматическая замена
              отключена. {active ? "Записанные подходы сохранены." : ""}
            </p>
            <button
              className="btn"
              onClick={() => {
                setPurpose(null);
                reset("wellness");
              }}
            >
              Открыть дневник самочувствия
            </button>
            {active && (
              <button className="btn soft" onClick={() => setPopup("end")}>
                Завершить занятие
              </button>
            )}
          </div>
        </Popup>
      )}
      {popup === "end" && active && (
        <Popup
          title="Завершить занятие?"
          close={() => {
            reset("workout");
          }}
        >
          <div className="stack">
            <p>
              {liveSets
                ? "В историю попадут только записи, которые вы сохранили. Подходов: " +
                  liveSets +
                  "."
                : "Нет сохранённых подходов. Это занятие не появится в истории."}
            </p>
            <button className="btn" onClick={end}>
              {liveSets ? "Сохранить и завершить" : "Завершить без записи"}
            </button>
            <button className="btn soft" onClick={() => reset("workout")}>
              Вернуться к занятию
            </button>
          </div>
        </Popup>
      )}
      {notice && (
        <div role="status" className="toast">
          <CheckCircle2 size={18} />
          {notice}
          <button aria-label="Закрыть" onClick={() => noticeSet("")}>
            <X size={17} />
          </button>
        </div>
      )}
    </div>
  );
}
