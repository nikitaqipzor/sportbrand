import { useEffect, useRef, useState } from "react";
import { compileClip, localRecording, readLandmarks } from "./captureLocal.mjs";

const videoError =
  "Не удалось прочесть видео. Попробуйте MP4 (H.264) или WebM.";
function mediaEvent(video, type, signal) {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const timeout = setTimeout(fail, 12000);
    function clear() {
      clearTimeout(timeout);
      video.removeEventListener(type, ok);
      video.removeEventListener("error", fail);
      signal.removeEventListener("abort", stop);
    }
    function ok() {
      clear();
      resolve();
    }
    function fail() {
      clear();
      reject(Error(videoError));
    }
    function stop() {
      clear();
      reject(signal.reason);
    }
    video.addEventListener(type, ok);
    video.addEventListener("error", fail);
    signal.addEventListener("abort", stop);
  });
}
async function extract(file, signal, update) {
  const video = document.createElement("video");
  const url = URL.createObjectURL(file);
  let model;
  try {
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    const ready = mediaEvent(video, "loadeddata", signal);
    video.src = url;
    await ready;
    if (!Number.isFinite(video.duration) || video.duration < 0.5)
      throw Error(videoError);
    if (video.duration > 15)
      throw Error(
        "Выберите короткую запись одного повтора длительностью до 15 секунд.",
      );
    update("Загрузка модели распознавания…");
    try {
      const { PoseLandmarker, FilesetResolver } =
        await import("@mediapipe/tasks-vision");
      const files = await FilesetResolver.forVisionTasks("/capture");
      signal.throwIfAborted();
      model = await PoseLandmarker.createFromOptions(files, {
        baseOptions: {
          modelAssetPath: "/capture/pose_landmarker_lite.task",
          delegate: "CPU",
        },
        runningMode: "VIDEO",
        numPoses: 1,
        minPoseDetectionConfidence: 0.5,
        minPosePresenceConfidence: 0.5,
        minTrackingConfidence: 0.5,
      });
    } catch {
      throw Error(
        "Не удалось запустить распознавание. Проверьте поддержку WebAssembly и доступность файлов модели.",
      );
    }
    const frames = [],
      count = Math.ceil(video.duration * 15);
    for (let i = 0; i < count; i++) {
      signal.throwIfAborted();
      const time = (i * video.duration) / count;
      if (i) {
        const seek = mediaEvent(video, "seeked", signal);
        video.currentTime = time;
        await seek;
      }
      signal.throwIfAborted();
      let result;
      try {
        result = model.detectForVideo(video, Math.round(time * 1000));
      } catch {
        throw Error("Не удалось обработать кадр. Попробуйте другое видео.");
      }
      frames.push(readLandmarks(result));
      update("Распознавание · " + Math.round(((i + 1) * 100) / count) + "%");
    }
    return compileClip(frames, Math.round(video.duration * 1000));
  } finally {
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(url);
    model?.close();
  }
}

export default function Capture({ id, onChange }) {
  const notify = useRef(onChange);
  const task = useRef(null);
  const [clip, setClip] = useState(null),
    [active, setActive] = useState(false);
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  useEffect(() => {
    notify.current = onChange;
  }, [onChange]);
  useEffect(() => {
    let live = true;
    setClip(null);
    setActive(false);
    setBusy(false);
    setMessage("");
    notify.current(null);
    localRecording(id)
      .then((saved) => {
        if (!live || !saved || saved.version !== 1 || !saved.frames?.length)
          return;
        setClip(saved);
        setActive(true);
        notify.current(saved);
      })
      .catch(() => {
        if (live)
          setMessage(
            "Локальное хранилище недоступно. Можно посмотреть запись без сохранения.",
          );
      });
    return () => {
      live = false;
      task.current?.abort();
      task.current = null;
    };
  }, [id]);
  function select(value) {
    setActive(!!value);
    notify.current(value);
  }
  async function load(file) {
    if (!file || task.current) return;
    const job = new AbortController();
    task.current = job;
    setBusy(true);
    setMessage("Чтение записи…");
    try {
      const data = await extract(file, job.signal, setMessage);
      job.signal.throwIfAborted();
      setClip(data);
      select(data);
      try {
        await localRecording(id, data);
        if (!job.signal.aborted)
          setMessage("Движение сохранено в этом браузере.");
      } catch {
        if (!job.signal.aborted)
          setMessage(
            "Не удалось сохранить движение. Оно доступно до закрытия карточки.",
          );
      }
    } catch (err) {
      if (task.current === job)
        setMessage(job.signal.aborted ? "Обработка отменена." : err.message);
    } finally {
      if (task.current === job) {
        setBusy(false);
        task.current = null;
      }
    }
  }
  async function remove() {
    try {
      await localRecording(id, null);
    } catch {
      setMessage("Не удалось удалить данные из браузера.");
      return;
    }
    setClip(null);
    select(null);
    setMessage("Локальная запись удалена.");
  }
  return (
    <details className="disclose">
      <summary>
        {clip && active ? "Мой захват движения" : "Захват движения из видео"}
      </summary>
      <div className="stack">
        <p className="muted">
          Один повтор до 15 секунд. Снимайте одного человека в полный рост
          неподвижной камерой. Руки и стопы должны быть в кадре.
        </p>
        <small>
          Видео обрабатывается на устройстве и не отправляется на сервер. В этом
          браузере останутся координаты тела для этой карточки. Новая успешная
          запись заменит предыдущую.
        </small>
        <label className="stack">
          Выбрать видео
          <input
            type="file"
            accept="video/*"
            disabled={busy}
            style={{ maxWidth: "100%", minWidth: 0, width: "100%" }}
            onChange={(e) => {
              const file = e.currentTarget.files?.[0];
              e.currentTarget.value = "";
              load(file);
            }}
          />
        </label>
        {busy && (
          <button
            className="btn ghost"
            type="button"
            onClick={() => task.current?.abort()}
          >
            Отменить обработку
          </button>
        )}
        <small role="status">{message}</small>
        {clip && (
          <>
            <small>
              Распознано {clip.coverage}% кадров ·{" "}
              {(clip.duration / 1000).toFixed(1)} с. Поза восстановлена
              приблизительно. Инвентарь и перемещение по площадке не
              отслеживаются.
            </small>
            <div className="wrap">
              <button
                className="btn soft"
                type="button"
                disabled={busy}
                onClick={() => select(active ? null : clip)}
              >
                {active ? "Вернуть пример" : "Показать мою запись"}
              </button>
              <button
                className="btn ghost"
                type="button"
                disabled={busy}
                onClick={remove}
              >
                Удалить мою запись
              </button>
            </div>
          </>
        )}
      </div>
    </details>
  );
}
