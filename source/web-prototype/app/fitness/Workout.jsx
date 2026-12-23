import React, { useEffect, useRef, useState } from 'react';
import {
  Check, CircleAlert, Flag, History, ListChecks, Pause, Pencil, Play,
  Repeat2, RotateCcw, Timer, Trash2, Undo2
} from 'lucide-react';
import {
  advance, editSet, elapsed, logSet, pause, removeSet, restLeft, resume,
  skipRest, undoReplace, units
} from './session.js';
import './workout.css';

const inputs = {
  strength: ['weight', 'reps'], reps: ['reps'], seconds: ['seconds'],
  meters: ['meters'], ride: ['meters', 'seconds']
};
const labels = {weight: 'Вес, кг', reps: 'Повторы', meters: 'Дистанция, м', seconds: 'Время, с'};
const clock = time => {
  const h = Math.floor(time / 3600);
  const parts = [Math.floor(time / 60) % 60, time % 60];
  if (h) parts.unshift(h);
  return parts.map(n => String(n).padStart(2, '0')).join(':');
};
const localized = n => String(n).replace('.', ',');
const result = set => [
  set.weight != null && localized(set.weight) + ' кг',
  set.reps != null && set.reps + ' повт.',
  set.meters != null && localized(set.meters) + ' м',
  set.seconds != null && clock(set.seconds)
].filter(Boolean).join(set.weight == null ? ' · ' : ' × ');
const dateLabel = new Intl.DateTimeFormat('ru-RU', {day:'numeric', month:'short'});

function previousWorkout(history, id) {
  let previous = null;
  for (const entry of history) {
    if (previous && entry.finishedAt <= previous.finishedAt) continue;
    const sets = entry.items.filter(item => item.id === id).flatMap(item => item.sets);
    if (sets.length) previous = {finishedAt: entry.finishedAt, sets};
  }
  return previous;
}

export default function Workout(props) {
  const {session: s} = props;
  // A new form for every exercise, even two consecutive entries with the same id.
  return <ActiveExercise key={[s.id, s.index, s.items[s.index].id].join(':')} {...props} />;
}

function ActiveExercise({session:s, mutate, get, prefs, viewExercise, swap, pain, onFinish, history=[], media}) {
  const [now, setNow] = useState(Date.now);
  const [draft, setDraft] = useState({});
  const [editing, setEditing] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const first = useRef(null);
  const paused = s.pausedAt != null;
  const item = s.items[s.index];
  const exercise = get(item.id);
  const mode = units(exercise);
  const keys = inputs[mode];
  const rest = restLeft(s, now);
  const restSec = prefs?.rest ?? 60;
  const previous = previousWorkout(history, item.id);
  const lastSet = item.sets.at(-1);
  const next = s.items.find((v,i) => i > s.index && !v.done)
    || s.items.find((v,i) => i < s.index && !v.done);
  const completed = s.items.filter(x => x.done).length;
  const skipped = s.items.filter(x => x.skipped).length;
  const label = exercise.sport === 'swim' || exercise.sport === 'bike' ? 'Отрезок' : 'Подход';
  const dirty = Object.values(draft).some(v => v !== '') || editing !== null;

  useEffect(() => {
    if (paused) return;
    const tick = () => setNow(Date.now());
    tick();
    const timer = setInterval(tick, 500);
    return () => clearInterval(timer);
  }, [paused, s.restUntil]);

  function clearInput() {
    setEditing(null); setDraft({}); setError(''); setConfirm(null);
  }
  function loadSet(set, index) {
    setDraft(Object.fromEntries(keys.map(key => [key, localized(set[key] ?? '')])));
    setEditing(index); setError(''); setNotice(''); setConfirm(null);
    first.current?.focus();
    first.current?.select();
  }
  function submit(event) {
    event.preventDefault();
    if (paused || item.done) return;
    const fields = Object.fromEntries(keys.map(key => [key, draft[key] ?? '']));
    const timestamp = Date.now();
    const save = editing === null
      ? x => { logSet(x, fields, restSec, timestamp); }
      : x => { editSet(x, editing, fields); };
    try {
      // Validate synchronously, before an asynchronous React state updater runs.
      save({...s, index:0, items:[{...item, sets:[...item.sets]}]});
      mutate(save);
      setNow(timestamp);
      setNotice(label + ' ' + (editing === null ? item.sets.length + 1 : editing + 1) +
        (editing === null ? ' записан' : ' исправлен'));
      clearInput();
    } catch (e) { setError(e.message); }
  }
  function goNext() {
    // Finishing is committed by the parent only after the confirmation.
    if (!next) { onFinish(); return; }
    if ((!item.sets.length || dirty) && confirm !== 'skip') {
      setConfirm('skip'); return;
    }
    mutate(x => { advance(x); });
  }
  function togglePause() {
    const timestamp = Date.now();
    mutate(x => { if (paused) resume(x,timestamp); else pause(x,timestamp); });
    setNow(timestamp); setConfirm(null);
  }

  return <section className="at-work" aria-label="Активное занятие">
    <div className="aw-head">
      <h1>Тренировка</h1>
      <span className="aw-clock" role="timer" aria-label="Время тренировки">
        <Timer size={19} />{clock(elapsed(s,now))}
      </span>
      <button type="button" className={'aw-control' + (paused ? ' aw-go' : '')} onClick={togglePause}>
        {paused ? <Play size={17}/> : <Pause size={17}/>} {paused ? 'Продолжить' : 'Пауза'}
      </button>
    </div>
    <div className="aw-progress">
      <div className="aw-row">
        <span>Упражнение {s.index+1} из {s.items.length}</span>
        <span>Готово: {completed-skipped}{skipped > 0 && ' · Пропущено: '+ skipped}</span>
      </div>
      <div className="aw-track" aria-hidden="true">
        {s.items.map((v,i) => <span key={i} className={v.skipped ? 'skipped' : v.done ? 'done' : i === s.index ? 'active' : ''}/>)}
      </div>
    </div>
    {paused && <div className="aw-pause" role="status">
      <Pause size={20}/><span>Тренировка на паузе. Время и отдых остановлены.</span>
    </div>}
    {!!s.undo && !paused && <div className="aw-undo">
      <span>Замена на сегодня{ s.undo.previous.sets.length ? '. Подходы сохранены.' : ''}</span>
      <button type="button" className="aw-control" onClick={()=>mutate(x=>{undoReplace(x);})}>
        <Undo2 size={16}/>Отменить
      </button>
    </div>}
    <div className="aw-layout">
      <div className="aw-column">
        <div className="aw-exercise">
          <div className="aw-picture" aria-hidden="true">{media(item.id)}</div>
          <div>
            <h2>{exercise.display || exercise.name}</h2>
            <p>{exercise.eq}</p>
          </div>
        </div>
        <div className="aw-actions">
          <button type="button" className="aw-control" onClick={()=>viewExercise(item.id)}>
            <ListChecks size={18}/>Техника
          </button>
          <button type="button" className="aw-control aw-swap" onClick={()=>swap()} disabled={paused || item.done}>
            <Repeat2 size={18}/>Заменить
          </button>
        </div>
        {previous && <div className="aw-prior">
          <History size={17}/><span>Последний результат · {dateLabel.format(new Date(previous.finishedAt))}: <strong>{result(previous.sets.at(-1))}</strong></span>
        </div>}
        {rest > 0 && <div className="aw-rest">
          <span>Отдых <strong role="timer">{clock(rest)}</strong></span>
          <button className="aw-control" type="button" disabled={paused} onClick={()=>mutate(skipRest)}>Пропустить</button>
        </div>}
        {!item.done && <form className="aw-log" onSubmit={submit} noValidate>
          <div className="aw-row">
            <h3>{label} {editing === null ? item.sets.length+1 : editing+1}</h3>
            {editing !== null
              ? <button type="button" className="aw-link" onClick={clearInput}>Отмена</button>
              : lastSet && <button type="button" className="aw-link" disabled={paused} onClick={()=>loadSet(lastSet,null)}>
                <RotateCcw size={15}/>Повторить
              </button>}
          </div>
          <div className="aw-inputs">
            {keys.map((key,i)=><label key={key}>
              {labels[key]}
              <input ref={i === 0 ? first : null} name={key} value={draft[key] ?? ''}
                type="text" inputMode={key==='weight' || key==='meters' ? 'decimal' : 'numeric'}
                autoComplete="off" placeholder="—" disabled={paused} required
                aria-invalid={error ? true : undefined}
                onChange={e=>{setDraft({...draft,[key]:e.target.value});setError('');setNotice('');setConfirm(null);}}/>
            </label>)}
          </div>
          {error && <span className="aw-error" role="alert">{error}</span>}
          <button type="submit" disabled={paused} className="aw-control aw-go">
            <Check size={20}/>{editing === null ? 'Записать '+label.toLowerCase() : 'Сохранить изменения'}
          </button>
        </form>}
      </div>
      <div className="aw-column">
        <div className="aw-book">
          <div className="aw-row">
            <h3>Записи · {item.sets.length}</h3>
            <span className="aw-status" role="status">{notice}</span>
          </div>
          {item.sets.length === 0 && <p className="aw-empty">Ориентир: {exercise.vol}</p>}
          {item.sets.map((set,i)=><div key={i} className={'aw-result' + (i===editing ? ' selected' : '')}>
            <span className="aw-index">{i+1}</span><strong>{result(set)}</strong>
            <button className="aw-icon" type="button" disabled={paused || item.done} aria-label={'Исправить запись '+(i+1)} onClick={()=>loadSet(set,i)}>
              <Pencil size={17}/>
            </button>
            <button className="aw-icon" type="button" disabled={paused || item.done} aria-label={'Удалить запись '+(i+1)} onClick={()=>setConfirm(i)}>
              <Trash2 size={17}/>
            </button>
            {confirm === i && <div className="aw-confirm">
              <span>Удалить запись {i+1}?</span>
              <button type="button" className="aw-link" onClick={()=>setConfirm(null)}>Оставить</button>
              <button type="button" className="aw-link aw-caution" onClick={()=>{
                mutate(x=>{removeSet(x,i);});clearInput();setNotice('Запись удалена');
              }}>Удалить</button>
            </div>}
          </div>)}
        </div>
        {next && <p className="aw-next">Далее: <strong>{get(next.id).display}</strong></p>}
        {confirm === 'skip' && <div className="aw-confirm">
          <span>{dirty ? 'Перейти дальше без сохранения ввода?' : 'Пропустить упражнение без записи?'}</span>
          <button type="button" className="aw-link" onClick={()=>setConfirm(null)}>Остаться</button>
          <button type="button" className="aw-link aw-caution" onClick={goNext}>{dirty?'Перейти':'Пропустить'}</button>
        </div>}
        {confirm !== 'skip' && next && <button type="button" className="aw-control aw-full" onClick={goNext} disabled={paused}>
          {item.sets.length ? 'Следующее упражнение' : 'Пропустить упражнение'}
        </button>}
        {!next && <button type="button" className="aw-control aw-full" onClick={()=>onFinish()}>
          <Flag size={17}/>Завершить тренировку
        </button>}
        <div className="aw-row">
          <button className="aw-link aw-caution" type="button" onClick={()=>pain()}><CircleAlert size={17}/>Есть боль</button>
          {next && <button className="aw-link" type="button" onClick={()=>onFinish()}><Flag size={16}/>Завершить</button>}
        </div>
      </div>
    </div>
  </section>;
}
