import Capture from "./Capture.jsx";
import { applyCapture } from "./captureLocal.mjs";
import {
  recorded,
  recordedIDs,
  recordedDuration,
  videoSource,
} from "./recordings.mjs";
import { patterns } from "../../scripts/technique/patterns.mjs";
import { useRef, useState, useEffect } from "react";
import {
  Maximize,
  Minimize,
  Pause,
  Play,
  RotateCcw,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { pose } from "./poses.mjs";
const names = {
  core: "Корпус",
  back: "Спина",
  hamstring: "Задняя часть бедра",
  triceps: "Трицепсы",
  forearm: "Предплечья",
  chest: "Грудные",
  quad: "Квадрицепсы",
  glute: "Ягодичные",
  biceps: "Бицепсы",
  trap: "Трапеции",
  calf: "Икроножные",
  shoulder: "Дельты",
};
export default function Studio({ id, name, children }) {
  const { bench, focus, pitch, roll } = pose(id, 0);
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
    clip?.duration ||
    (real ? recordedDuration(id) : 0) ||
    (id === 349
      ? 14500
      : id === 744
        ? 13000
        : id === 703
          ? 16000
          : id === 704
            ? 10000
            : id === 231
              ? 2550
              : id === 230
                ? 5100
                : [
                      "bike",
                      "route",
                      "rope",
                      "dribble",
                      "walk",
                      "waves",
                    ].includes(pattern)
                  ? 2100
                  : pattern === "breath"
                    ? 7500
                    : 4200);
  const note = ["course", "pool", "route"].includes(pattern)
    ? "Показан фрагмент задания. Полная схема ниже."
    : id === 349
      ? "Подъём и возврат показаны по фазам."
      : "Базовое движение. Детали варианта — в описании.";

  const footDetail = [681, 682, 683].includes(id);
  const defaults = {
    az: footDetail
      ? 0.51
      : pattern === "sideplank"
        ? 0.32
        : id === 349
          ? -0.64
          : bench
            ? 0.88
            : horizontal
              ? 1.24
              : ["back", "glute", "hamstring", "calf"].includes(focus)
                ? 2.34
                : 0.68,
    el: footDetail ? 0.48 : bench ? 0.51 : horizontal ? 0.34 : 0.14,
    zoom: 1,
    detail: footDetail,
  };
  const cfg = useRef({ ...defaults, t: 0, run: true, speed: 1, show: true });
  const panel = useRef(),
    main = useRef(),
    overlay = useRef(),
    slider = useRef(),
    drag = useRef();
  const [status, set] = useState("loading"),
    [wide, setWide] = useState(false),
    [play, toggle] = useState(true),
    [show, angles] = useState(true),
    [speed, rate] = useState(1);
  const c = cfg.current;
  function run(v) {
    c.run = v;
    toggle(v);
  }
  useEffect(() => {
    const close = (e) => {
      if (e.key === "Escape" && wide) {
        e.preventDefault();
        e.stopPropagation();
        setWide(false);
      }
    };
    if (wide) window.addEventListener("keydown", close, true);
    return () => window.removeEventListener("keydown", close, true);
  }, [wide]);
  useEffect(() => {
    let stopped = false,
      scene,
      raf,
      last = 0,
      visible = true,
      dirty = true;
    const canvas = main.current;
    c.t = 0;
    c.changed = true;
    set("loading");
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches)
      run(false);
    const observer = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      last = 0;
      dirty = true;
    });
    observer.observe(canvas);
    const lost = () => {
      if (!stopped) {
        set("error");
        cancelAnimationFrame(raf);
        observer.disconnect();
      }
    };
    canvas.addEventListener("webglcontextlost", lost);
    function loop(now) {
      if (stopped) return;
      if (visible && (dirty || c.run || c.changed)) {
        if (c.run && last)
          c.t =
            (c.t + (Math.max(0, Math.min(now - last, 90)) * c.speed) / cycle) %
            1;
        slider.current.value = Math.round(c.t * 1000);
        scene.draw(c.t, c.az, c.el, c.zoom, c.show, c.detail, cycle);
        last = now;
        dirty = false;
        c.changed = false;
      }
      if (!c.run) last = 0;
      raf = requestAnimationFrame(loop);
    }
    const resize = new ResizeObserver(() => (dirty = true));
    resize.observe(canvas);
    import("./renderScene.js")
      .then(async (mod) => {
        const data = await mod.loadAthlete().catch(() => null);
        if (stopped) return;
        setRig(!!data);
        scene = mod.mount(canvas, overlay.current, id, data, (t) => {
          const base = pose(id, t);
          return clip
            ? applyCapture(clip, t, base)
            : real
              ? source && !source.upperOnly && raw
                ? applyCapture(source, t, base)
                : recorded(id, t, base)
              : base;
        });
        loop(0);
        set("ok");
      })
      .catch(lost);
    return () => {
      stopped = true;
      observer.disconnect();
      resize.disconnect();
      canvas.removeEventListener("webglcontextlost", lost);
      cancelAnimationFrame(raf);
      scene?.dispose();
    };
  }, [id, clip, real, raw, source]);
  function change(v) {
    Object.assign(c, v, { changed: true });
  }
  if (status === "error")
    return (
      <>
        <small>3D недоступно в этом браузере. Показываем видео.</small>
        {children}
      </>
    );
  return (
    <>
      <section ref={panel} className={"model3d" + (wide ? " modelwide" : "")}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "12px 14px 0",
          }}
        >
          <strong style={{ fontSize: 13 }}>
            <span style={{ color: "#ff7744" }}>●</span> {names[focus]}
          </strong>
          <button
            aria-pressed={show}
            onClick={() => {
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
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current = [e.clientX, e.clientY, c.az, c.el];
          }}
          onLostPointerCapture={() => (drag.current = null)}
          onPointerMove={(e) => {
            if (!drag.current) return;
            const [x, y, a, b] = drag.current;
            change({
              az: a - (e.clientX - x) * 0.012,
              el: Math.max(0.01, Math.min(1.52, b + (e.clientY - y) * 0.009)),
            });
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
          className="modelbar"
          style={{ flexWrap: "wrap", justifyContent: "center" }}
        >
          {footDetail && (
            <button onClick={() => change({ detail: !c.detail, zoom: 1 })}>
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
            onClick={() => change({ zoom: Math.min(2.2, c.zoom + 0.2) })}
          >
            <ZoomIn size={16} />
          </button>
          <button
            aria-label="Отдалить"
            onClick={() => change({ zoom: Math.max(0.65, c.zoom - 0.2) })}
          >
            <ZoomOut size={16} />
          </button>
          <button aria-label="Исходный ракурс" onClick={() => change(defaults)}>
            <RotateCcw size={16} />
          </button>
        </div>
        <div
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
          <br />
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
          Проведите по модели для поворота
          {show && (
            <>
              <br />
              Углы модели приблизительны
            </>
          )}
        </div>
      </section>
      {real && source && (
        <small className="muted">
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
      <Capture id={id} onChange={setClip} />
      <details
        className="disclose"
        onToggle={(e) => {
          if (e.currentTarget.open) run(false);
          else e.currentTarget.querySelector("video")?.pause();
        }}
      >
        <summary>Открыть видео со схемой</summary>
        {children}
      </details>
    </>
  );
}
