import { hasScene } from "./sceneIndex.mjs";
import {
  useState,
  useRef,
  useEffect,
  lazy,
  Suspense,
  useSyncExternalStore,
} from "react";
import { Play, Pause, RotateCcw, ExternalLink } from "lucide-react";
import guides from "../../scripts/technique/guides.json";

import { get, all } from "./model";
import { patterns } from "../../scripts/technique/patterns.mjs";
// Keep the diary usable even if the optional player chunk cannot load.
const Studio = lazy(() =>
  import("./Studio").catch(() => ({
    default: function OfflinePlayer({ children }) {
      return (
        <>
          <small>
            Не удалось загрузить 3D. Откройте схему или обновите страницу.
          </small>
          {children}
        </>
      );
    },
  })),
);
export const guidedIDs = all.map((x) => x.id);
export const detailed = (id) => Object.hasOwn(guides, id);
export const guided = (id) => detailed(id) || Object.hasOwn(patterns, id);
function clipLabels(id) {
  const ex = get(id);
  if (!ex) return [];
  const tactical = ["pool", "route", "course"].includes(patterns[id]);
  const focus = [
    "massage",
    "ankle",
    "wrist",
    "neck",
    "mobility",
    "breath",
  ].includes(patterns[id]);
  const description = tactical
    ? "Условная схема задания. Маршрут показан для примера."
    : focus
      ? "Схема зоны внимания. Это не демонстрация полной техники."
      : "Схема базового движения. Хват, инвентарь и положение тела могут отличаться от варианта в карточке.";
  return [ex.display, ex.eq, description, ex.tech, ex.vol];
}
const phases = ["Старт", "Движение", "Возврат"];

// Static markup and the first hydration pass include the usable film.
const subscribe = () => () => {};
const browser = () => true;
const server = () => false;
export function Motion({ id, name }) {
  const interactive = useSyncExternalStore(subscribe, browser, server);
  const film = <Film id={id} name={name} />;
  return (
    <>
      {interactive && hasScene(id) ? (
        <Suspense
          fallback={
            <div className="model3d loading" role="status">
              Загрузка 3D…
            </div>
          }
        >
          <Studio key={id} id={id} name={name}>
            {film}
          </Studio>
        </Suspense>
      ) : (
        film
      )}
      {id === 19 && (
        <details className="disclose">
          <summary>Сравнить положения на фото</summary>
          <RowStudy id={id} />
        </details>
      )}
    </>
  );
}
function RowStudy({ id }) {
  const [frame, setFrame] = useState(1);
  const [playing, setPlaying] = useState(
    () =>
      typeof window === "undefined" ||
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const [inView, setInView] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const photo = useRef(null),
    study = useRef(null);
  useEffect(() => {
    if (photo.current?.naturalWidth) setLoaded(true);
    let visible = true;
    const sync = () => setInView(visible && !document.hidden);
    const observer =
      typeof IntersectionObserver === "undefined"
        ? null
        : new IntersectionObserver(([entry]) => {
            visible = entry.isIntersecting;
            sync();
          });
    observer?.observe(study.current);
    document.addEventListener("visibilitychange", sync);
    sync();
    return () => {
      observer?.disconnect();
      document.removeEventListener("visibilitychange", sync);
    };
  }, []);
  useEffect(() => {
    if (!playing || !inView || !loaded) return;
    const timer = setInterval(() => setFrame((f) => (f === 1 ? 2 : 1)), 2200);
    return () => clearInterval(timer);
  }, [playing, inView, loaded]);
  function pick(i) {
    setPlaying(false);
    setFrame(i);
  }
  return (
    <div className="stack">
      <figure ref={study} className="row-study">
        <div
          className={"row-view frame-" + frame}
          role="img"
          aria-label={
            [
              "Сравнение двух фаз тяги",
              "Исходное положение с вытянутыми руками",
              "Рукоять у живота, локти вдоль корпуса",
            ][frame]
          }
        >
          <img
            ref={photo}
            onLoad={() => setLoaded(true)}
            src="/technique/row-pair.webp"
            alt=""
          />
          {frame !== 0 && (
            <img className="pull-layer" src="/technique/row-pair.webp" alt="" />
          )}
        </div>
        <div className="switch">
          {["Сравнить", "Старт", "Тяга"].map((label, i) => (
            <button
              key={label}
              aria-pressed={frame === i}
              onClick={() => pick(i)}
            >
              {label}
            </button>
          ))}
        </div>
        <button
          className="btn wide"
          onClick={() => {
            if (!frame) setFrame(1);
            setPlaying(!playing);
          }}
        >
          {playing ? (
            <>
              <Pause size={18} />
              Пауза
            </>
          ) : (
            <>
              <Play size={18} />
              Автопоказ
            </>
          )}
        </button>
        <figcaption aria-live={playing ? "off" : "polite"}>
          {frame
            ? guides[id][frame + 1]
            : "Сравните положение локтей. Корпус остаётся неподвижным."}
        </figcaption>
      </figure>
    </div>
  );
}
function Film({ id, name }) {
  const ref = useRef(null);
  const [playing, play] = useState(false),
    [slow, slowSet] = useState(false),
    [phase, phaseSet] = useState(0),
    [error, fail] = useState(false);
  const guide = guides[id] || clipLabels(id);
  const labels = detailed(id) ? phases : ["Обзор", "Движение", "Объём"];
  function jump(i) {
    const v = ref.current;
    if (v && !error) {
      v.pause();
      v.currentTime = [0, 3, 5.8][i];
    }
    phaseSet(i);
  }
  function toggle() {
    const v = ref.current;
    if (!v.paused) {
      v.pause();
      return;
    }
    if (v.currentTime > 5.8) v.currentTime = 0;
    v.playbackRate = slow ? 0.5 : 1;
    v.play().catch((e) => {
      if (e.name !== "AbortError") fail(true);
    });
  }
  return (
    <div className="film">
      {!error ? (
        <>
          <video
            ref={ref}
            src={"/technique/" + id + ".mp4"}
            poster={"/technique/" + id + ".webp"}
            preload="metadata"
            muted
            playsInline
            loop
            aria-label={"Схема движения: " + name}
            aria-describedby={detailed(id) ? "phases-script" : undefined}
            onTimeUpdate={(e) => {
              const s = e.currentTarget.currentTime;
              phaseSet(s < 1.04 ? 0 : s < 3.44 ? 1 : 2);
            }}
            onPlay={() => play(true)}
            onPause={() => play(false)}
            onError={() => fail(true)}
          />
          <div className="film-actions">
            <button className="btn lime" onClick={toggle}>
              {playing ? <Pause size={18} /> : <Play size={18} />}
              {playing ? "Пауза" : "Смотреть"}
            </button>
            <button
              className="iconbtn"
              aria-label="В начало"
              onClick={() => jump(0)}
            >
              <RotateCcw />
            </button>
            <button
              className="pace"
              aria-pressed={slow}
              onClick={() => {
                ref.current.playbackRate = slow ? 1 : 0.5;
                slowSet(!slow);
              }}
            >
              0,5×
            </button>
          </div>
        </>
      ) : (
        <p role="status">
          Видео недоступно. Подключитесь к сети или откройте описание ниже.
        </p>
      )}
      <div className="stages">
        {labels.map((s, i) => (
          <button key={i} aria-pressed={phase === i} onClick={() => jump(i)}>
            {s}
          </button>
        ))}
      </div>
      <p>{guide[phase + 2]}</p>
    </div>
  );
}

export function Instructions({ id }) {
  const guide = guides[id];
  return (
    <div id="phases-script" className="stack">
      <div>
        <h3>Как выполнять</h3>
        <ol className="tips">
          {guide.slice(2, 5).map((s, i) => (
            <li key={i}>{s}</li>
          ))}
        </ol>
      </div>
      <div className="motion-hint">
        <b>Обратите внимание</b>
        <p>{guide[5]}</p>
      </div>
      <a
        className="source-link"
        target="_blank"
        rel="noopener noreferrer"
        href={guide[6]}
      >
        Описание техники · {new URL(guide[6]).hostname.replace("www.", "")}
        <ExternalLink size={15} />
      </a>
    </div>
  );
}
