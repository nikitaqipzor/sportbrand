import {useEffect, useRef, useState} from 'react';
import {ArrowDown, ArrowUp, Check, CircleAlert, Flag, History, ListChecks, Pause, Pencil, Play, Plus, Repeat2, RotateCcw, Timer, Trash2, Undo2} from 'lucide-react';
import {advance, changeRest, editSet, elapsed, logInterval, moveExercise, pairExercises, pause, recordAction, removeSet, restLeft, resume, selectExercise, skipRest, undoAction, undoReplace, units} from './session.js';
import {clock, kg, pace, priorSets, recordText, result, weightLabel, weightNumber} from './workoutStats.js';
import './workout.css';

const inputs = {strength:['weight','reps'], reps:['reps'], seconds:['seconds'], meters:['meters'], ride:['meters','seconds']};
const dateLabel = new Intl.DateTimeFormat('ru-RU', {day:'numeric', month:'short'});
const localized = n => String(n).replace('.', ',');
const parsed = value => /^\d+(?:[,.]\d+)?$/.test(String(value).trim()) ? Number(String(value).trim().replace(',','.')) : NaN;

function previousWorkout(history, id) {
  let previous = null;
  for (const entry of history) {
    if (previous && entry.finishedAt <= previous.finishedAt) continue;
    const sets = entry.items.filter(item => item.id === id).flatMap(item => item.sets);
    if (sets.length) previous = {finishedAt: entry.finishedAt, sets};
  }
  return previous;
}

function useRestSignal(s,rest,sound,vibration) {
  const audio = useRef(null);
  const armed = useRef(false);
  useEffect(()=>()=>{audio.current?.close().catch(()=>{}); audio.current=null;},[]);
  useEffect(()=>{
    if (s.pausedAt!=null) return;
    if (rest>0) {armed.current=true; return;}
    if (!armed.current) return;
    armed.current=false;
    if (!s.restUntil) return;
    if (vibration) navigator.vibrate?.([120,75,120]);
    const ctx=audio.current;
    if (!sound || ctx?.state!=='running') return;
    const bell=ctx.createOscillator(), gain=ctx.createGain(), t=ctx.currentTime;
    bell.frequency.value=720;
    gain.gain.setValueAtTime(0.001,t);
    gain.gain.exponentialRampToValueAtTime(0.12,t+0.02);
    gain.gain.exponentialRampToValueAtTime(0.001,t+0.38);
    bell.connect(gain).connect(ctx.destination);
    bell.start(t);
    bell.stop(t+0.4);
  },[rest,s.pausedAt,s.restUntil,sound,vibration]);
  return () => {
    if (!window.AudioContext) return;
    try {
      audio.current ??= new AudioContext();
      void audio.current.resume().catch(()=>{});
    } catch { /* System audio can be unavailable on mobile. */ }
  };
}

export default function Workout(props) {
  const {session:s,prefs} = props;
  const [now,setNow] = useState(Date.now);
  const sound=s.sound ?? prefs?.sound ?? false;
  const vibration=s.vibration ?? prefs?.vibration ?? false;
  const rest=restLeft(s,now);
  const enableAudio=useRestSignal(s,rest,sound,vibration);
  useEffect(()=>{
    if(s.pausedAt!=null) return;
    const tick=()=>setNow(Date.now());
    const timer=setInterval(tick,500);
    document.addEventListener('visibilitychange',tick);
    return ()=>{clearInterval(timer);document.removeEventListener('visibilitychange',tick);};
  },[s.pausedAt]);
  return <ActiveExercise key={[s.id,s.index,s.items[s.index].id].join(':')} {...props}
    now={now} setNow={setNow} sound={sound} vibration={vibration} rest={rest} enableAudio={enableAudio}/>;
}

function ActiveExercise({session:s, mutate, get, prefs, viewExercise, swap, pain, onFinish, history=[], media, addExercise, now, setNow, sound, vibration, rest, enableAudio}) {
  const [confirm,setConfirm]=useState(null);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const first=useRef(null);
  const paused=s.pausedAt!=null;
  const item=s.items[s.index];
  const exercise=get(item.id);
  const mode=units(exercise);
  const distance=mode==='meters'||mode==='ride';
  const label=distance?'Отрезок':'Подход';
  const {draft={},editing=null,unit=prefs?.units} = item.form||{};
  const labels={weight:'Вес, '+weightLabel(unit),reps:'Повторы',meters:'Дистанция, м',seconds:'Время, с'};
  const keys=mode==='meters' ? inputs.ride : inputs[mode];
  const target=s.targets?.[item.id];
  const restSec=s.restSec ?? target?.rest ?? prefs?.rest ?? 60;
  const previous=previousWorkout(history,item.id);
  const lastSet=item.sets.at(-1);
  const workSets=item.sets.filter(x=>x.kind!=='warmup');
  const lastWork=previous?.sets.filter(x=>x.kind!=='warmup').at(-1);
  const prior=priorSets(history,item.id);
  const record=recordText(item.sets,prior,unit);
  const nextIndex=s.items.findIndex((v,i)=>i>s.index&&!v.done);
  const next=s.items[nextIndex]||s.items.find((v,i)=>i<s.index&&!v.done);
  const paired=s.pair?.includes(s.index);
  const partner=paired ? s.pair.find(i=>i!==s.index) : null;
  const completed=s.items.filter(x=>x.done&&!x.skipped).length;
  const skipped=s.items.filter(x=>x.skipped).length;
  const dirty=Object.values(draft).some(v=>v!=='')||editing!==null;
  const proposal=Object.fromEntries(keys.map(key=>[key,target?.[key]??lastWork?.[key]]).filter(([,value])=>Number.isFinite(value)));
  const effectiveSound=()=>{if(sound)enableAudio();};

  function setForm(data,index=editing){
    mutate(x=>{x.items[x.index].form={draft:data,editing:index,unit};});
    setConfirm(null);setError('');setNotice('');
  }
  function patch(fields) {setForm({...draft,...fields});}
  function loadSet(set,index){
    const data={};
    for(const key of [...keys,'kind','rpe','rir','laps']) {
      if (set[key]==null) continue;
      data[key]=key==='weight'?weightNumber(set.weight,unit):localized(set[key]);
    }
    setForm(data,index);
    first.current?.focus();first.current?.select();
  }
  function changeWeight(delta){
    const current=parsed(draft.weight);
    const fallback=Number(weightNumber(lastSet?.weight??proposal.weight??0,unit).replace(',','.'));
    patch({weight:localized(+Math.max(0,(Number.isFinite(current)?current:fallback)+delta).toFixed(3))});
  }
  function submit(event) {
    event.preventDefault();
    if(paused||item.done) return;
    const fields={};
    for(const key of keys) {
      if(key==='seconds' && mode==='meters' && !draft.seconds) continue;
      const value=draft[key]??'';
      if(key==='weight'){
        const original=editing===null?null:item.sets[editing].weight;
        fields.weight=original!=null && weightNumber(original,unit)===value ? original : kg(parsed(value),unit);
      }else fields[key]=value;
    }
    for(const key of ['kind','rpe','rir','laps']) if(draft[key]!=null&&draft[key]!=='') fields[key]=draft[key];
    const timestamp=Date.now();
    const save=x=>{
      const current=x.items[x.index];
      current.sport=exercise.sport;
      if(editing!==null) {editSet(x,editing,fields);return;}
      logInterval(x,fields,restSec,timestamp);
    };
    try {
      const copy=structuredClone(s);
      recordAction(copy,save);
      effectiveSound();
      mutate(x=>Object.assign(x,copy));
      setNow(timestamp);setError('');setConfirm(null);
      setNotice(label+' '+(editing===null?item.sets.length+1:editing+1)+(editing===null?' записан':' исправлен'));
    } catch (e) {setError(e.message);}
  }
  function goNext(){
    if(!next){onFinish();return;}
    if((!item.sets.length||dirty)&&confirm!=='skip'){setConfirm('skip');return;}
    mutate(x=>{delete x.items[x.index].form;advance(x);});
  }
  function togglePause(){
    const timestamp=Date.now();
    effectiveSound();
    mutate(x=>{if(paused)resume(x,timestamp);else pause(x,timestamp);});
    setNow(timestamp);setConfirm(null);
  }
  return <section className="at-work" aria-label="Активное занятие">
    <div className="aw-head">
      <h1>Тренировка</h1>
      <span className="aw-clock" role="timer" aria-label="Время тренировки"><Timer size={19}/>{clock(elapsed(s,now))}</span>
      <button type="button" className={'aw-control'+(paused?' aw-go':'')} onClick={togglePause}>
        {paused?<Play size={17}/>:<Pause size={17}/>} {paused?'Продолжить':'Пауза'}
      </button>
    </div>
    <div className="aw-progress">
      <div className="aw-row"><span>Упражнение {s.index+1} из {s.items.length}</span><span>Готово: {completed}{skipped>0&&' · Пропущено: '+skipped}</span></div>
      <div className="aw-track" aria-hidden="true">{s.items.map((v,i)=><span key={i} className={v.skipped?'skipped':v.done?'done':i===s.index?'active':''}/>)}</div>
    </div>
    {paused&&<div className="aw-pause" role="status"><Pause size={20}/>Время и отдых остановлены. Продолжите, чтобы записать подход.</div>}
    {s.undo&&!paused&&<div className="aw-undo"><span>Замена на сегодня{ s.undo.previous.sets.length ? '. Подходы сохранены.' : ''}</span>
      <button type="button" className="aw-control" onClick={()=>mutate(x=>{undoReplace(x);})}><Undo2 size={16}/>Отменить</button>
    </div>}
    {paired&&<div className="aw-undo"><span>Суперсет с упражнением «{get(s.items[partner].id).display}». Переход после каждого рабочего подхода.</span>
      <button className="aw-control" disabled={paused} onClick={()=>mutate(x=>{x.pair=null;})}>Разделить</button></div>}
    <div className="aw-layout">
      <div className="aw-column">
        <div className="aw-exercise">
          <div className="aw-picture" aria-hidden="true">{media(item.id)}</div>
          <div><h2>{exercise.display||exercise.name}</h2><p>{exercise.eq}</p></div>
        </div>
        <div className="aw-actions">
          <button type="button" className="aw-control" onClick={()=>viewExercise(item.id)}><ListChecks size={18}/>Техника</button>
          <button type="button" className="aw-control aw-swap" onClick={()=>swap()} disabled={paused||item.done}><Repeat2 size={18}/>Заменить</button>
        </div>
        {previous&&<details className="aw-history">
          <summary><History size={16}/>Последний результат · {dateLabel.format(new Date(previous.finishedAt))} · <strong>{result(previous.sets.at(-1),unit)}</strong></summary>
          {previous.sets.map((set,i)=><button className="aw-link" key={i} disabled={paused} onClick={()=>loadSet(set,null)}>{i+1}. {result(set,unit)} <RotateCcw size={14}/></button>)}
        </details>}
        {rest>0&&<div className="aw-rest">
          <span>Отдых <strong role="timer">{clock(rest)}</strong></span>
          <div className="aw-row">
            {[-15,15].map(d=><button key={d} className="aw-control" disabled={paused} onClick={()=>{effectiveSound();mutate(x=>changeRest(x,d));}}>{d<0?'−15':'+15'} с</button>)}
            <button className="aw-control" disabled={paused} onClick={()=>mutate(skipRest)}>Пропустить</button>
          </div>
        </div>}
        {!item.done&&<form className="aw-log" onSubmit={submit} noValidate>
          <div className="aw-row">
            <h3>{label} {editing===null?item.sets.length+1:editing+1}</h3>
            {editing!==null?<button type="button" className="aw-link" onClick={()=>setForm({},null)}>Отмена</button>
              :lastSet&&<button type="button" className="aw-link" disabled={paused} onClick={()=>loadSet(lastSet,null)}><RotateCcw size={15}/>Повторить</button>}
          </div>
          {editing===null && (target||lastWork) && <div className="aw-target">
            {target&&<span>По плану выполнено {workSets.length} из {target.sets}</span>}
            {!!Object.keys(proposal).length&&<button type="button" disabled={paused} onClick={()=>loadSet(proposal,null)}>
              {target?'План':'Прошлый подход'} · {result(proposal,unit)} <RotateCcw size={15}/></button>}
          </div>}
          <div className="aw-inputs">
            {keys.map((key,i)=><label key={key}>
              {labels[key]}{key==='seconds'&&mode==='meters'?' (необяз.)':''}
              <input ref={i===0?first:null} name={key} value={draft[key]??''} type="text"
                inputMode={key==='weight'||key==='meters'?'decimal':'numeric'} autoComplete="off" placeholder="—"
                disabled={paused} required={!(key==='seconds'&&mode==='meters')} aria-invalid={error?true:undefined}
                onChange={e=>patch({[key]:e.target.value})}/>
            </label>)}
          </div>
          {mode==='strength'&&<div className="aw-steps">
            {(unit==='lb'?[-5,-2.5,2.5,5]:[-2.5,-1,1,2.5]).map(n=><button key={n} disabled={paused} type="button" onClick={()=>changeWeight(n)}>{n>0?'+':''}{localized(n)}</button>)}
          </div>}
          <details className="aw-more">
            <summary>{draft.kind==='warmup'?'Разминка':draft.kind==='drop'?'Дроп-сет':distance?'Интервал и круги':'Рабочий подход'} · RPE / RIR</summary>
            <div className="aw-options">
              <label>Тип<select disabled={paused} value={draft.kind||'work'} onChange={e=>patch({kind:e.target.value})}>
                <option value="work">Рабочий</option><option value="warmup">Разминка</option>{!distance&&<option value="drop">Дроп-сет</option>}
              </select></label>
              {distance&&<label>Круги<input disabled={paused} inputMode="numeric" value={draft.laps||''} placeholder="—" onChange={e=>patch({laps:e.target.value})}/></label>}
              {['rpe','rir'].map(k=><label key={k}>{k==='rpe'?'Усилие RPE':'В запасе RIR'}
                <select value={draft[k]??''} disabled={paused} onChange={e=>patch({[k]:e.target.value})}>
                  <option value="">—</option>{Array.from({length:11},(_,i)=>i).slice(k==='rpe'?1:0).map(n=><option key={n} value={n}>{n}</option>)}
                </select></label>)}
            </div>
            <p>RPE — от 1 до 10 по ощущению усилия. RIR — сколько повторений оставалось в запасе.</p>
          </details>
          {error&&<span className="aw-error" role="alert">{error}</span>}
          <button type="submit" disabled={paused} className="aw-control aw-go"><Check size={20}/>{editing===null?'Записать '+label.toLowerCase():'Сохранить изменения'}</button>
        </form>}
      </div>
      <div className="aw-column">
        <div className="aw-book">
          <div className="aw-row"><h3>Записи · {item.sets.length}</h3><span className="aw-status" role="status">{notice}</span></div>
          {!item.sets.length&&<p className="aw-empty">Ориентир: {exercise.vol}</p>}
          {record&&<div className="aw-status">{record}</div>}
          {item.sets.map((set,i)=><div key={i} className={'aw-result'+(i===editing?' selected':'')}>
            <span className="aw-index">{i+1}</span><strong>{result(set,unit)}{pace(set,exercise.sport)&&<span className="aw-rate">{pace(set,exercise.sport)}</span>}</strong>
            <button className="aw-icon" type="button" disabled={paused||item.done} aria-label={'Исправить запись '+(i+1)} onClick={()=>loadSet(set,i)}><Pencil size={17}/></button>
            <button className="aw-icon" type="button" disabled={paused||item.done} aria-label={'Удалить запись '+(i+1)} onClick={()=>setConfirm(i)}><Trash2 size={17}/></button>
            {confirm===i&&<div className="aw-confirm">
              <span>Удалить запись {i+1}?</span>
              <button type="button" className="aw-link" onClick={()=>setConfirm(null)}>Оставить</button>
              <button type="button" className="aw-link aw-caution" onClick={()=>{
                mutate(x=>recordAction(x,z=>removeSet(z,i)));setConfirm(null);setError('');setNotice('Запись удалена');
              }}>Удалить</button>
            </div>}
          </div>)}
          {s.lastAction&&!paused&&<button className="aw-link" onClick={()=>{mutate(x=>undoAction(x));setError('');setNotice('Действие отменено');setConfirm(null);}}>
            <Undo2 size={16}/>Отменить последнее действие</button>}
        </div>
        {next&&<p className="aw-next">Далее: <strong>{get(next.id).display}</strong></p>}
        {confirm==='skip'&&<div className="aw-confirm">
          <span>{dirty?'Перейти дальше без сохранения ввода?':'Пропустить упражнение без записи?'}</span>
          <button type="button" className="aw-link" onClick={()=>setConfirm(null)}>Остаться</button>
          <button type="button" className="aw-link aw-caution" onClick={goNext}>{dirty?'Перейти':'Пропустить'}</button>
        </div>}
        {confirm!=='skip'&&next&&<button type="button" className="aw-control aw-full" onClick={goNext} disabled={paused}>
          {item.sets.length?'Следующее упражнение':'Пропустить упражнение'}
        </button>}
        {!next&&<button type="button" className="aw-control aw-full" onClick={()=>onFinish()}><Flag size={17}/>Завершить тренировку</button>}
        <details className="aw-more">
          <summary>Порядок и суперсеты · {s.items.length}</summary>
          <div className="aw-list">
            {s.items.map((v,i)=><div key={i}>
              <button className="aw-open" disabled={paused||i===s.index} onClick={()=>mutate(x=>selectExercise(x,i))}>
                {i+1}. {get(v.id).display}{v.done&&(v.skipped?' · пропущено':' ✓')}
              </button>
              {[-1,1].map(delta=><button key={delta} className="aw-icon" disabled={paused||!s.items[i+delta]}
                aria-label={(delta===1?'Опустить ':'Поднять ')+get(v.id).display} onClick={()=>mutate(x=>moveExercise(x,i,i+delta))}>
                {delta===1?<ArrowDown size={17}/>:<ArrowUp size={17}/>}</button>)}
            </div>)}
          </div>
          {next&&!paired&&<button className="aw-control aw-full" disabled={paused} onClick={()=>mutate(x=>pairExercises(x,s.items.indexOf(next)))}>
            Суперсет с «{get(next.id).display}»</button>}
          {addExercise&&<button className="aw-link" disabled={paused} onClick={addExercise}><Plus size={16}/>Добавить упражнение</button>}
        </details>
        <details className="aw-more">
          <summary>Отдых · {restSec?clock(restSec):'без таймера'}</summary>
          <div className="aw-options">
            <label>После подхода<select value={restSec} onChange={e=>mutate(x=>{x.restSec=Number(e.target.value);})}>
              {Array.from(new Set([0,15,30,45,60,75,90,120,150,180,240,300,restSec])).sort((a,b)=>a-b).map(n=><option key={n} value={n}>{n?clock(n):'Без таймера'}</option>)}
            </select></label>
            <label><input type="checkbox" checked={sound} onChange={e=>{if(e.target.checked)enableAudio();mutate(x=>{x.sound=e.target.checked;});}}/> Звук</label>
            <label><input type="checkbox" checked={vibration} onChange={e=>mutate(x=>{x.vibration=e.target.checked;})}/> Вибрация</label>
          </div>
          <p>Сигнал работает на открытом экране занятия, если устройство его поддерживает.</p>
        </details>
        <details className="aw-more">
          <summary>Заметки и оценка нагрузки</summary>
          <div className="aw-options">
            <label>К упражнению<textarea value={item.note||''} maxLength={500} onChange={e=>mutate(x=>{x.items[x.index].note=e.target.value;x.lastAction=null;})}/></label>
            <label>К тренировке<textarea value={s.note||''} maxLength={800} onChange={e=>mutate(x=>{x.note=e.target.value;})}/></label>
            <label>Сложность занятия<select value={s.effort||''} onChange={e=>mutate(x=>{x.effort=Number(e.target.value);})}>
              <option value="">Без оценки</option>{Array.from({length:10},(_,i)=><option key={i} value={i+1}>{i+1} / 10</option>)}
            </select></label>
          </div>
        </details>
        <div className="aw-row">
          <button className="aw-link aw-caution" type="button" onClick={pain}><CircleAlert size={17}/>Есть боль</button>
          {next&&<button className="aw-link" type="button" onClick={()=>onFinish()}><Flag size={16}/>Завершить</button>}
        </div>
      </div>
    </div>
  </section>;
}
