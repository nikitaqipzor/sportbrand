import { cycleDuration } from "./sceneIndex.mjs";
import Capture from "./Capture.jsx";
import { applyCapture } from "./captureLocal.mjs";
import {
  loadRecording,
  recordedIDs,
  recordedDuration,
  videoSource,
} from "./recordingsBrowser.mjs";
import { patterns } from "../../scripts/technique/patterns.mjs";
import { useRef, useState, useEffect } from "react";
import {
  Scan,
  Hand,
  Maximize,
  Minimize,
  Pause,
  Play,
  RotateCcw,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { pose } from "./poses.mjs";
import { muscleMap, muscleNames as names } from "./muscleMap.mjs";
// Aim across the handle, keeping the near plate away from the fingers.
// The three turning dumbbell lifts use a higher view of the entire arc.
function gripAngle(id, pattern, benchPress) {
  if (
    [
      398, 400, 403, 404, 407, 409, 410, 412, 416, 417, 420, 421, 422, 423, 424,
    ].includes(id)
  )
    return [Math.PI / 2, 0.24];
  if ([393, 394, 396, 397, 399, 405, 408].includes(id)) return [0.25, 0.24];
  if (id === 655) return [2.05, 0.25];
  if (id === 419) return [1.88, 0.24];
  if (id === 411) return [1.99, 1.1];
  if (id === 406) return [0.03, 1.4];
  if (id === 413) return [2.42, 0.48];
  if (pattern === "pullup") return [2.91, 0.24];
  if (pattern === "bike") return [1.16, 0.24];
  if ([19, 327, 330, 331, 332, 333].includes(id)) return [0.29, 0.24];
  return [0.68, benchPress ? 0.81 : 0.24];
}
const sourceVariants = {
  254: "Показаны круги большой амплитуды.",
  497: "В исходном видео опора на предплечья.",
  584: "В исходном видео прыжки через низкий барьер.",
  585: "В исходном видео прыжки через низкий барьер.",
  595: "В исходном видео прыжки через низкие барьеры.",
  596: "В исходном видео прыжки через низкие барьеры.",
  690: "В исходном видео вариант с подъёмом одной ноги.",
};
export default function Studio({ id, name, children }) {
  const { bench, focus, pitch, roll } = pose(id, 0);
  const { primary, secondary } = muscleMap(id, focus);
  const [mode, setMode] = useState(2);
  const pattern = patterns[id];
  const horizontal = Math.abs(pitch) > 1.1 || Math.abs(roll) > 0.8;
  const [clip, setClip] = useState(null),
    [raw, setRaw] = useState(false),
    [useRecording, setUseRecording] = useState(true),
    [rig, setRig] = useState(false);
  const source = videoSource(id);
  const available = !!source || recordedIDs.includes(id),
    real = available && useRecording && !clip;
  const cycle =
    clip?.duration || (real ? recordedDuration(id) : 0) || cycleDuration(id);
  const note = ["course", "pool", "route"].includes(pattern)
    ? "Показан фрагмент задания. Полная схема ниже."
    : id === 349
      ? "Подъём и возврат показаны по фазам."
      : "Базовое движение. Детали варианта — в описании.";

  const footDetail = [681, 682, 683].includes(id);
  const benchPress = [396, 398, 439, 441, 442].includes(id);
  const defaults = {
    az:
      id <= 7 || id === 788
        ? 0.18
        : id >= 323 && id <= 325
          ? 1.38
          : pattern === "bike" || pattern === "route"
            ? -1.32
            : [711, 742].includes(id)
              ? -1.16
              : pattern === "pullup"
                ? Math.PI - 0.16
                : footDetail
                  ? 0.51
                  : pattern === "sideplank"
                    ? 0.32
                    : id === 349
                      ? -0.64
                      : bench
                        ? benchPress
                          ? 0.38
                          : 0.88
                        : horizontal
                          ? 1.24
                          : ["back", "glute", "hamstring", "calf"].includes(
                                primary,
                              )
                            ? 2.34
                            : 0.68,
    el:
      id <= 7
        ? 0.29
        : footDetail
          ? 0.48
          : benchPress
            ? 0.8
            : bench
              ? 0.51
              : horizontal
                ? 0.34
                : 0.14,
    zoom: 1,
    detail: footDetail,
  };
  const [play, toggle] = useState(
    () =>
      typeof window === "undefined" ||
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const cfg = useRef({
    ...defaults,
    t: 0,
    run: play,
    speed: 1,
    show: false,
    mode: 2,
  });
  const savedView = useRef(null);
  const [framing, setFraming] = useState(null);
  const [gripSide, setGripSide] = useState(0);
  const panel = useRef(),
    main = useRef(),
    overlay = useRef(),
    slider = useRef(),
    drag = useRef({ points: new Map() });
  const [attempt, retry] = useState(0);
  const [filmOpen, openFilm] = useState(false);
  const [status, set] = useState("loading"),
    [wide, setWide] = useState(false),
    [show, angles] = useState(false),
    [speed, rate] = useState(1);
  function run(v) {
    const c = cfg.current;
    c.run = v;
    c.wake?.();
    toggle(v);
  }
  useEffect(() => {
    if (!wide) return;
    const el = panel.current;
    const trigger = el.querySelector('[aria-label="Свернуть 3D"]');
    trigger?.focus({ preventScroll: true });
    const close = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setWide(false);
      } else if (e.key === "Tab") {
        const nodes = [
          ...el.querySelectorAll("button:not(:disabled),input"),
        ].filter((x) => x.getClientRects().length);
        const i = nodes.indexOf(document.activeElement);
        if (i === -1 || (e.shiftKey ? i === 0 : i === nodes.length - 1)) {
          e.preventDefault();
          nodes[e.shiftKey ? nodes.length - 1 : 0]?.focus();
        }
      }
    };
    window.addEventListener("keydown", close, true);
    return () => {
      window.removeEventListener("keydown", close, true);
      if (trigger?.isConnected) trigger.focus({ preventScroll: true });
    };
  }, [wide]);
  useEffect(() => {
    if (!main.current) return;
    const c = cfg.current;
    let stopped = false,
      scene,
      raf,
      last = 0,
      visible = true,
      dirty = true;
    const canvas = main.current;
    c.changed = true;
    function wake() {
      if (!stopped && visible && scene && raf == null)
        raf = requestAnimationFrame(loop);
    }
    c.wake = wake;
    const observer = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      last = 0;
      dirty = true;
      wake();
    });
    observer.observe(canvas);
    const lost = () => {
      if (!stopped) {
        stopped = true;
        setWide(false);
        setRig(false);
        set("error");
        cancelAnimationFrame(raf);
        observer.disconnect();
        resize.disconnect();
        scene?.dispose();
        scene = null;
      }
    };
    canvas.addEventListener("webglcontextlost", lost);
    function loop(now) {
      raf = null;
      if (stopped) return;
      if (visible && (dirty || c.run || c.changed)) {
        if (c.run && last)
          c.t =
            (c.t + (Math.max(0, Math.min(now - last, 90)) * c.speed) / cycle) %
            1;
        slider.current.value = Math.round(c.t * 1000);
        try {
          scene.draw(c.t, c.az, c.el, c.zoom, c.show, c.detail, cycle, c.mode);
        } catch {
          lost();
          return;
        }
        last = now;
        dirty = false;
        c.changed = false;
      }
      if (!c.run) last = 0;
      if (c.run) wake();
    }
    const resize = new ResizeObserver(() => {
      dirty = true;
      wake();
    });
    resize.observe(canvas);
    import("./renderScene.js")
      .then(async (mod) => {
        if (stopped) return;
        set("loading");
        const [data, recording] = await Promise.all([
          mod.loadAthlete().catch(() => null),
          real ? loadRecording(id) : Promise.resolve(null),
        ]);
        if (stopped) return;
        setRig(!!data);
        scene = mod.mount(canvas, overlay.current, id, data, (t) => {
          const base = pose(id, t);
          return clip
            ? applyCapture(clip, t, base)
            : real
              ? source && !source.upperOnly && raw
                ? applyCapture(recording.clip, t, base)
                : recording.sample(t, base)
              : base;
        });
        setGripSide(scene.gripSide);
        if (c.detail === "hand" && !scene.gripSide) {
          Object.assign(c, savedView.current, { detail: false });
          savedView.current = null;
          setFraming(null);
        }
        loop(0);
        if (!stopped) set("ok");
      })
      .catch(lost);
    return () => {
      stopped = true;
      delete c.wake;
      observer.disconnect();
      resize.disconnect();
      canvas.removeEventListener("webglcontextlost", lost);
      cancelAnimationFrame(raf);
      scene?.dispose();
    };
  }, [id, clip, real, raw, source, attempt, cycle]);
  function change(v) {
    const c = cfg.current;
    Object.assign(c, v, { changed: true });
    c.wake?.();
  }
  function frameView(next) {
    const c = cfg.current;
    if (!next || next === framing) {
      change({ ...savedView.current, detail: false });
      savedView.current = null;
      setFraming(null);
      return;
    }
    if (!framing) savedView.current = { az: c.az, el: c.el, zoom: c.zoom };
    const saved = savedView.current;
    const closeHand = next === "hand";
    const side = gripSide || 1;
    const [turn, tilt] = gripAngle(id, pattern, benchPress);
    let az = saved.az;
    if (closeHand) az = side * turn;
    else if (["biceps", "triceps", "forearm"].includes(primary))
      az = side * (primary === "triceps" ? 1.98 : 0.96);
    setFraming(next);
    angles(false);
    change({
      detail: next,
      az,
      el: closeHand ? tilt : saved.el,
      zoom: 1,
      show: false,
    });
  }
  // Re-anchor whenever a finger joins or leaves so a pinch cannot
  // rotate the camera or make the next one-finger drag jump.
  function anchorGesture() {
    const c = cfg.current;
    const g = drag.current;
    const [a, b] = g.points.values();
    if (!a) return;
    g.origin = a;
    g.az = c.az;
    g.el = c.el;
    g.zoom = c.zoom;
    g.distance = b ? Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) : 0;
  }
  function releasePointer(e) {
    if (drag.current.points.delete(e.pointerId)) anchorGesture();
  }
  if (status === "error")
    return (
      <>
        <p role="status">Не удалось отобразить 3D. Доступна видеосхема.</p>
        <button
          className="pill"
          onClick={() => {
            set("loading");
            retry((n) => n + 1);
          }}
        >
          Повторить загрузку 3D
        </button>
        {children}
      </>
    );
  return (
    <>
      <section
        role={wide ? "dialog" : undefined}
        aria-modal={wide || undefined}
        aria-label={wide ? "3D · " + name : undefined}
        ref={panel}
        className={"model3d" + (wide ? " modelwide" : "")}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "12px 14px 0",
          }}
        >
          {rig ? (
            <button
              className="zoneKey"
              title="Нажмите, чтобы сменить режим подсветки"
              aria-label={
                "Подсветка мышц · " +
                (mode === 0
                  ? "выключена"
                  : "основная группа — " +
                    names[primary] +
                    (mode === 2 && secondary.length
                      ? ", дополнительно — " +
                        secondary.map((key) => names[key]).join(", ")
                      : ""))
              }
              onClick={() => {
                const next =
                  mode === 0 ? 2 : mode === 2 && secondary.length ? 1 : 0;
                setMode(next);
                change({ mode: next });
              }}
            >
              {mode === 0 ? (
                "Показать мышцы"
              ) : (
                <>
                  <span>{names[primary]}</span>
                  {mode === 2 && secondary.length > 0 && (
                    <span>
                      {secondary.map((key) => names[key]).join(" · ")}
                    </span>
                  )}
                </>
              )}
            </button>
          ) : (
            <strong style={{ fontSize: 12 }}>{names[focus]}</strong>
          )}
          <button
            aria-pressed={show}
            onClick={() => {
              if (framing) frameView(null);
              else if (footDetail) change({ detail: false });
              angles(!show);
              change({ show: !show });
            }}
          >
            Углы суставов
          </button>
          <button
            aria-label={wide ? "Свернуть 3D" : "Развернуть 3D"}
            onClick={() => setWide(!wide)}
          >
            {wide ? <Minimize size={16} /> : <Maximize size={16} />}
          </button>
        </div>
        <div
          className="modelstage"
          onPointerDown={(e) => {
            const g = drag.current;
            if (e.button !== 0 || g.points.size >= 2) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            g.points.set(e.pointerId, { x: e.clientX, y: e.clientY });
            anchorGesture();
          }}
          onPointerUp={releasePointer}
          onPointerCancel={releasePointer}
          onLostPointerCapture={releasePointer}
          onPointerMove={(e) => {
            const g = drag.current;
            if (
              !g.points.has(e.pointerId) ||
              !e.currentTarget.hasPointerCapture(e.pointerId)
            )
              return;
            g.points.set(e.pointerId, { x: e.clientX, y: e.clientY });
            if (g.points.size === 2) {
              const [a, b] = g.points.values();
              const ratio = Math.hypot(a.x - b.x, a.y - b.y) / g.distance;
              change({ zoom: Math.max(0.65, Math.min(2.2, g.zoom * ratio)) });
            } else {
              change({
                az: g.az - (e.clientX - g.origin.x) * 0.012,
                el: Math.max(
                  0.01,
                  Math.min(1.52, g.el + (e.clientY - g.origin.y) * 0.009),
                ),
              });
            }
          }}
        >
          <canvas
            key={
              clip?.uid ||
              (clip
                ? "video"
                : real
                  ? raw && source
                    ? "raw"
                    : "mocap"
                  : "demo")
            }
            ref={main}
            role="img"
            aria-label={"3D · " + name}
          />
          <canvas ref={overlay} aria-hidden="true" />
          {status === "loading" && <span>Загрузка 3D…</span>}
          {status === "ok" && rig && !footDetail && (
            <div
              className="studioFocus"
              onPointerDown={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                aria-pressed={framing === "muscle"}
                title={
                  framing === "muscle"
                    ? "Общий план"
                    : "Крупный план · " + names[primary]
                }
                onClick={() => frameView("muscle")}
              >
                <Scan size={16} />{" "}
                {framing === "muscle" ? "Общий план" : "Крупный план"}
              </button>
              {!!gripSide && (
                <button
                  type="button"
                  title={framing === "hand" ? "Общий план" : "Рассмотреть хват"}
                  aria-pressed={framing === "hand"}
                  onClick={() => frameView("hand")}
                >
                  <Hand size={16} />{" "}
                  {framing === "hand" ? "Общий план" : "Хват"}
                </button>
              )}
            </div>
          )}
        </div>
        <div className="modelbar">
          <button
            aria-label={play ? "Пауза 3D" : "Запустить 3D"}
            onClick={() => run(!play)}
          >
            {play ? <Pause size={18} /> : <Play size={18} />}
          </button>
          <input
            aria-label="Фаза движения"
            ref={slider}
            type="range"
            min="0"
            max="1000"
            defaultValue={0}
            onInput={(e) => {
              run(false);
              change({ t: +e.target.value / 1000 });
            }}
          />
          <button
            onClick={() => {
              const v = speed === 1 ? 0.5 : 1;
              rate(v);
              change({ speed: v });
            }}
          >
            {speed}×
          </button>
        </div>
        <div
          className={"modelbar modelviews" + (footDetail ? " footviews" : "")}
          style={{ flexWrap: "wrap", justifyContent: "center" }}
        >
          {footDetail && (
            <button
              onClick={() => {
                angles(false);
                change({ detail: !cfg.current.detail, zoom: 1, show: false });
              }}
            >
              Стопы / Рост
            </button>
          )}
          <button onClick={() => change({ az: 0, el: 0.09 })}>Спереди</button>
          <button onClick={() => change({ az: Math.PI / 2, el: 0.08 })}>
            Сбоку
          </button>
          <button onClick={() => change({ az: Math.PI, el: 0.14 })}>
            Сзади
          </button>
          <button onClick={() => change({ az: 0.01, el: 1.48 })}>Сверху</button>
          <button
            aria-label="Приблизить"
            onClick={() =>
              change({ zoom: Math.min(2.2, cfg.current.zoom + 0.2) })
            }
          >
            <ZoomIn size={16} />
          </button>
          <button
            aria-label="Отдалить"
            onClick={() =>
              change({ zoom: Math.max(0.65, cfg.current.zoom - 0.2) })
            }
          >
            <ZoomOut size={16} />
          </button>
          <button
            aria-label="Исходный ракурс"
            onClick={() => {
              savedView.current = null;
              setFraming(null);
              if (footDetail) angles(false);
              change(footDetail ? { ...defaults, show: false } : defaults);
            }}
          >
            <RotateCcw size={16} />
          </button>
        </div>
        <div
          className="modelinfo"
          style={{
            textAlign: "center",
            fontSize: 12,
            color: "#c2cbd8",
            padding: "6px 8px 14px",
          }}
        >
          <strong style={{ color: "#ffb28b" }}>
            {clip
              ? "Моё видео · оценка позы"
              : real
                ? source
                  ? "Захват по видео · MediaPipe"
                  : "Захват движения · OptiTrack"
                : "Расчётная анимация"}
          </strong>{" "}
          {rig ? "· Анатомическая модель" : ""}
          <div className="modelcompare">
            {source && !source.upperOnly && real && (
              <button
                style={{ margin: "6px auto" }}
                aria-pressed={raw}
                onClick={() => setRaw(!raw)}
              >
                {raw ? "Вернуть коррекцию" : "Без коррекции"}
              </button>
            )}
            {available && !clip && (
              <button
                style={{ margin: "6px auto" }}
                onClick={() => setUseRecording(!useRecording)}
              >
                {real ? "Сравнить со схемой" : "Показать захват движения"}
              </button>
            )}
          </div>
          <div className={"modelhint" + (raw || clip ? " modelwarning" : "")}>
            {clip
              ? "Поза восстановлена по видео без инвентаря."
              : real
                ? source
                  ? raw
                    ? "Поза с одной камеры. Возможны ошибки глубины и опоры. Инвентарь скрыт."
                    : source.upperOnly
                      ? "По видео восстановлены движения рук. Положение ног и опора рассчитаны моделью."
                      : "Темп и движение суставов взяты из видео. Опора, хват и траектория скорректированы расчётной моделью."
                  : "Движение человека перенесено на пропорции модели."
                : note}
            <br />
            {rig && (
              <span className="zoneHint">
                {mode === 0
                  ? "Подсветка отключена."
                  : "Красный — основная группа."}
                {mode === 2 &&
                  secondary.length > 0 &&
                  " Жёлтый — вспомогательные."}
                {" Нажмите на легенду для смены режима."}
              </span>
            )}
            <span className="rotateHint">
              Проведите по модели для поворота
              {show && (
                <>
                  <br />
                  Углы модели приблизительны
                </>
              )}
            </span>
          </div>
        </div>
      </section>
      {real && source && (
        <small className="muted">
          {sourceVariants[id] && (
            <>
              {sourceVariants[id]}
              <br />
            </>
          )}
          <a href={source.url} target="_blank" rel="noreferrer">
            Исходное видео
          </a>{" "}
          · {source.startMs / 1000}–{(source.startMs + source.duration) / 1000}{" "}
          с ·{" "}
          {source.author === "Your Move" ? (
            <a href="https://ymove.app" target="_blank" rel="noreferrer">
              Exercise video by Your Move
            </a>
          ) : (
            <>
              {source.author} ·{" "}
              {source.license.startsWith("CC BY") ? (
                <a
                  href={
                    source.license.includes("SA")
                      ? "https://creativecommons.org/licenses/by-sa/4.0/"
                      : "https://creativecommons.org/licenses/by/4.0/"
                  }
                  target="_blank"
                  rel="noreferrer"
                >
                  {source.license.split(",")[0]}
                </a>
              ) : (
                source.license
              )}
            </>
          )}
        </small>
      )}
      {real && !source && (
        <small className="muted">
          Движение адаптировано по{" "}
          <a
            href="https://doi.org/10.5281/zenodo.18399031"
            target="_blank"
            rel="noreferrer"
          >
            данным Capital University of Physical Education and Sports
          </a>{" "}
          ·{" "}
          <a
            href="https://creativecommons.org/licenses/by/4.0/"
            target="_blank"
            rel="noreferrer"
          >
            CC BY 4.0
          </a>
        </small>
      )}
      <Capture key={id} id={id} onChange={setClip} />
      <details
        className="disclose"
        onToggle={(e) => {
          if (e.currentTarget.open) {
            openFilm(true);
            run(false);
          } else e.currentTarget.querySelector("video")?.pause();
        }}
      >
        <summary>Открыть видео со схемой</summary>
        {filmOpen && children}
      </details>
    </>
  );
}
