import {useState} from 'react';
import {ChevronRight, ChevronLeft, Pencil, Ruler, Trophy, Dumbbell, ChartNoAxesCombined} from 'lucide-react';
import {get,stamp,shift,format,sportNames,workoutLabel,zoneNames,numSets,minutes,plural} from './model';
import {adherence,stats,distance,editHistoryEntry,validateMeasurement} from './diaryData';
import {SportIcon} from './Elements';
import {workoutSports} from './metrics';
import {weightText,recordText,pace,clock,mainSets} from './workoutStats';

const periods=[['7','7 дней'],['30','30 дней'],['90','3 месяца'],['365','Год'],['all','Всё время'],['custom','Период']];
const number = n=>n.toLocaleString('ru-RU',{maximumFractionDigits:2});
const brief = date=>format(date,{day:'numeric',month:'short'});
const full = date=>format(date,{day:'numeric',month:'long',year:'numeric'});
const metrics={sets:'Подходы',volume:'Объём',reps:'Повторы',duration:'Время',meters:'Дистанция',maxWeight:'Рабочий вес',count:'Тренировки'};
const measures={weight:'Вес',waist:'Талия',chest:'Грудь',hips:'Бёдра',arm:'Плечо',thigh:'Бедро'};
const fields={reps:'Повторы',weight:'Вес, кг',seconds:'Время, с',meters:'Путь, м'};

function Plot({points,label,render}) {
 const [chosen,setChosen]=useState(null);
 const [end,setEnd]=useState(null);
 if(!points.length) return <p className="muted">Для графика пока нет записей.</p>;
 const limit=Math.min(end||points.length,points.length);
 const visible=points.slice(Math.max(0,limit-14),limit);
 const current=visible.find(x=>x.date===chosen)||visible.at(-1);
 const max=Math.max(...visible.map(x=>x.value),1);
 return <div className="diary-chart">
   <div className="split"><span className="copy" aria-live="polite"><small>{label} · {full(current.date)}</small><strong>{render(current.value)}</strong></span>
   {points.length>14&&<div className="row">
   <button className="iconbtn" aria-label="Предыдущие точки" disabled={limit<=14} onClick={()=>setEnd(Math.max(14,limit-14))}><ChevronLeft/></button>
   <button className="iconbtn" aria-label="Следующие точки" disabled={limit===points.length} onClick={()=>setEnd(Math.min(points.length,limit+14))}><ChevronRight/></button></div>}</div>
   <div className="diary-plot" role="group" aria-label={label}>{visible.map(p=><button key={p.date} title={full(p.date)+' · '+render(p.value)} aria-label={full(p.date)+' · '+render(p.value)} aria-pressed={p===current} onClick={()=>setChosen(p.date)}><i style={{height:Math.max(2,100*p.value/max)+'%'}}/></button>)}</div>
   <div className="split"><small>{brief(visible[0].date)}</small>{visible.length>1&&<small>{brief(visible.at(-1).date)}</small>}</div>
 </div>;
}

function Measurements({state,update,today,start,end,toast}) {
 const records=state.measurements||{};
 // Follow midnight until the user picks a date or starts filling out a row.
 const [selected,setDate]=useState(null),[field,setField]=useState('weight'),[error,setError]=useState('');
 const date=selected??today;
 const dates=Object.keys(records).sort().filter(d=>d>=start&&d<=end);
 const points=dates.filter(d=>records[d][field]!=null).map(d=>({date:d,value:records[d][field]}));
 const unit=field==='weight'?'кг':'см';
 function save(e){
   e.preventDefault();
   try {
     const row=validateMeasurement(Object.fromEntries(new FormData(e.currentTarget)));
     update({measurements:{...records,[date]:row}});
     setField(Object.keys(row)[0]);setError('');if(date===today)setDate(null);
     toast?.('Замеры сохранены');
   } catch(err){setError(err.message)}
 }
 return <div className="twin">
   <section className="surface stack"><h2 className="section-title">Динамика замеров</h2>
     <div className="wrap">{Object.entries(measures).map(([k,v])=><button className={'pill '+(field===k?'on':'')} key={k} onClick={()=>setField(k)}>{v}</button>)}</div>
     <Plot key={field+start+end} points={points} label={measures[field]} render={v=>number(v)+' '+unit}/>
     {points.length>1&&<p className="meta">Изменение за период · {number(points.at(-1).value-points[0].value)} {unit}</p>}
     {dates.slice().reverse().map(d=><button className="template" key={d} onClick={()=>{setError('');setDate(d)}}><span className="copy"><strong>{full(d)}</strong><small>{Object.entries(records[d]).map(([k,v])=>measures[k]+' '+number(v)+(k==='weight'?' кг':' см')).join(' · ')}</small></span><Pencil size={18}/></button>)}
   </section>
   <section className="surface stack"><h2 className="section-title">{records[date]?'Изменить замеры':'Новые замеры'}</h2>
    <label className="option">Дата замера<input className="field" type="date" value={date} max={today} min="1900-01-01" onChange={e=>{setDate(e.target.value);setError('')}}/></label>
    {date!==today&&<button className="textlink" type="button" onClick={()=>{setDate(null);setError('')}}>К сегодняшней дате</button>}
    <form className="stack" key={date} onInput={()=>setDate(date)} onSubmit={save}>
      <div className="diary-fields">{Object.entries(measures).map(([k,label])=><label key={k} className="option">{label}, {k==='weight'?'кг':'см'}<input className="field" name={k} inputMode="decimal" defaultValue={records[date]?.[k]??''}/></label>)}</div>
      {error&&<p role="alert" className="danger">{error}</p>}
      <button className="btn" disabled={!date||date>today||date<'1900-01-01'}>Сохранить замеры</button>
    </form>
   </section>
 </div>;
}

function EditEntry({entry,save,cancel}) {
 const [error,setError]=useState('');
 function submit(e) {
   e.preventDefault();
   try { save(editHistoryEntry(entry,Object.fromEntries(new FormData(e.currentTarget)))) }
   catch(err){setError(err.message)}
 }
 return <form onSubmit={submit} className="stack diary-editor">
  <label className="option">Название занятия<input className="field" name="title" defaultValue={entry.title} maxLength="90" required/></label>
  <label className="option">Длительность, с<input className="field" type="number" min="0" name="duration" defaultValue={entry.duration} required/></label>
  {entry.items.map((item,i)=>item.sets.length>0&&<fieldset className="stack" key={i}><legend>{get(item.id).display}</legend>
    {item.sets.map((s,j)=><div key={j}><small>Подход {j+1}</small><div className="diary-fields">{Object.entries(fields).map(([k,name])=>s[k]!=null&&<label key={k} className="option">{name}<input name={i+'-'+j+'-'+k} className="field" inputMode={k==='meters'||k==='weight'?'decimal':'numeric'} defaultValue={s[k]} required/></label>)}</div></div>)}
  </fieldset>)}
  {error&&<p role="alert" className="danger">{error}</p>}
  <button className="btn">Сохранить исправления</button><button type="button" className="btn ghost" onClick={cancel}>Отмена</button>
 </form>;
}

function History({shown,entries,select,update,toast}) {
 const [edit,setEdit]=useState(null),[limit,setLimit]=useState(12);
 function save(w) {
   update({history:entries.map(x=>x.id===w.id?w:x)});
   setEdit(null);
   toast?.('Запись обновлена');
 }
 return <section className="surface stack"><h2 className="section-title">История занятий</h2>
   {shown.slice(0,limit).map(w=><div key={w.id} className="diary-entry">
     <div className="row"><button className="template" onClick={()=>select(w.id)}><SportIcon sport={w.sport}/><span className="copy"><strong>{w.title}</strong><small>{full(w.date)} · {minutes(w.duration)} мин · {numSets(w)} подх.</small><small>{workoutSports(w).map(k=>workoutLabel(k,w.place)).join(' + ')}</small></span><ChevronRight/></button>
     {update&&<button className="iconbtn" aria-label={'Исправить занятие '+w.title+' '+full(w.date)} onClick={()=>setEdit(edit===w.id?null:w.id)}><Pencil/></button>}</div>
     {edit===w.id&&<EditEntry entry={w} save={save} cancel={()=>setEdit(null)}/>}
   </div>)}
   {shown.length>limit&&<button className="btn soft" onClick={()=>setLimit(limit+12)}>Показать ещё</button>}
 </section>;
}

function DailyStats({data,unit,previous,period,sport,exercise}) {
 const [metric,setMetric]=useState('sets');
 const keys=Object.keys(metrics).filter(k=>data[k]>0);
 const key=keys.includes(metric)?metric:'sets';
 const render=(k,v)=>k==='duration'?clock(v):k==='volume'||k==='maxWeight'?weightText(v,unit):k==='meters'?number(v)+' м':number(v);
 const points=Object.keys(data.daily).sort().map(d=>({date:d,value:data.daily[d][key]}));
 const change=data[key]-previous[key];
 const timed={meters:data.timedMeters,seconds:data.timedSeconds};
 return <section className="surface stack">
   <h2 className="section-title">{exercise?get(exercise).display:'Сводка'}</h2>
   <div className="diary-kpi">{keys.map(k=><button key={k} aria-pressed={k===key} onClick={()=>setMetric(k)}><small>{metrics[k]}</small><strong>{render(k,data[k])}</strong></button>)}</div>
   <Plot key={key+points.length} points={points} label={metrics[key]} render={v=>render(key,v)}/>
   {period!=='all'&&<p className="meta">{previous.count?'К предыдущему периоду той же длины · '+(change>0?'+':change<0?'−':'')+render(key,Math.abs(change)):'За предыдущий период нет записей для сравнения.'}</p>}
   {(sport||exercise>0)&&<small>Для части занятия время учитывается только по записанным секундам. История показывает занятия целиком.</small>}
   {sport==='bike'&&timed.seconds>0&&<p>Средняя скорость · {pace(timed,'bike')}</p>}
   {sport==='swim'&&timed.seconds>0&&<p>Темп по отрезкам с таймером · {pace(timed,'swim')}</p>}
   {exercise>0&&data.best>0&&<p className="notebox">Расчётный максимум на одно повторение ≈ {weightText(+data.best.toFixed(1),unit)}. Приблизительная оценка по формуле Эпли для подходов до 10 повторений.</p>}
 </section>
}

function Activity({data,start,end,state,sport,exercise}) {
 const work=!sport&&!exercise&&mainSets(data.shown);
 const nDays=distance(start,end)+1;
 const dateKeys=Object.keys(state.plans||{}).filter(d=>d>=start&&d<=end);
 const {planned,completed}=adherence(state.plans||{},data.shown,dateKeys,p=>!sport||p.ids.some(id=>get(id).sport===sport));
 const [offset,setOffset]=useState(0);
 const last=shift(end,-offset);
 const dates=Array.from({length:Math.min(nDays-offset,84)},(_,i)=>shift(last,-i)).reverse();
 const zones=Object.entries(data.zones).sort((a,b)=>b[1]-a[1]);
 return <section className="surface stack">
  <div className="split"><h2 className="section-title">Регулярность</h2><span className="meta">{plural(Object.keys(data.daily).length,['день','дня','дней'])} с занятиями</span></div>
  {work.planned>0&&<div>
   <div className="split"><small>Подходы основной части</small><b>{work.recorded} из {work.planned}</b></div>
   <progress className="diary-bar" aria-label="Подходы основной части" value={work.recorded} max={work.planned}/>
   <p className="meta">Только заданные подходы основной части сохранённых занятий. Разминка и заминка сюда не входят.</p>
  </div>}
  {planned>0&&<div><div className="split"><small>Занятий в дни плана</small><b>{completed} из {planned}</b></div><progress className="diary-bar" value={completed} max={planned}/></div>}
  <div className="diary-heat" aria-label="Активность по дням">{dates.map(d=>{
    const count=data.daily[d]?.sets||0;
    return <span role="img" key={d} title={full(d)+' · '+count+' подх.'} aria-label={full(d)+' · '+count+' подх.'} data-level={count===0?0:count<5?1:count<12?2:3}/>
  })}</div>
  <div className="split">
   {nDays>84&&<button className="iconbtn" disabled={offset+84>=nDays} aria-label="Ранее" onClick={()=>setOffset(offset+84)}><ChevronLeft/></button>}
   <small>{brief(dates[0])} — {brief(last)} · темнее при большем числе подходов</small>
   {nDays>84&&<button className="iconbtn" disabled={!offset} aria-label="Позже" onClick={()=>setOffset(offset-84)}><ChevronRight/></button>}
  </div>
  {zones.length>0&&<><h3>Нагрузка по группам мышц</h3><div className="stack">
   {zones.map(([z,n])=><div key={z}><div className="split"><span>{zoneNames[z]||z}</span><small>{n} подх.</small></div><progress className="diary-bar" value={n} max={data.sets}/></div>)}
  </div><small>Один подход может задействовать несколько групп.</small></>}
 </section>
}

function Records({entries,data,unit}) {
 const rows=[];
 const visible=new Set(data.shown.map(w=>w.id));
 const past=new Map();
 for(const w of [...entries].sort((a,b)=>a.startedAt-b.startedAt)) {
   for (const item of w.items) {
     if(!data.exercises.includes(item.id)||!item.sets.length) continue;
     const p=past.get(item.id)||{};
     const label=recordText(item.sets,[p],unit);
     if (visible.has(w.id)&&label) rows.push({date:w.date,label,id:item.id});
     for (const set of item.sets) if(set.kind!=='warmup') for(const k of ['weight','meters','reps'])p[k]=Math.max(p[k]||0,set[k]||0);
     past.set(item.id,p);
   }
 }
 return !rows.length?null:<section className="surface stack"><h2 className="section-title row"><Trophy size={21}/>Личные рекорды</h2>
  {rows.slice(-6).reverse().map((r,i)=><div className="copy" key={i}><strong>{get(r.id).display}</strong><small>{brief(r.date)} · {r.label}</small></div>)}
 </section>
}

export function Progress({state={},today=stamp(),entries,select,update,toast}) {
 const [sport,setSport]=useState(''),[period,setPeriod]=useState('all'),[exercise,setExercise]=useState(0),[body,setBody]=useState(false);
 const [from,setFrom]=useState(shift(today,-29)),[to,setTo]=useState(today);
 const first=[...entries.map(w=>w.date),...Object.keys(state.measurements||{}),...Object.keys(state.plans||{}),today].sort()[0];
 const start=period==='all'?first:period==='custom'?from:shift(today,1-Number(period));
 const end=period==='custom'?to:today;
 const okay=!!start&&!!end&&start>=('1900-01-01')&&start<=end&&end<=today;
 const days=okay?distance(start,end)+1:0;
 const range=okay?entries.filter(w=>w.date>=start&&w.date<=end):[];
 const selection=stats(range,get,sport);
 const id=selection.exercises.includes(exercise)?exercise:0;
 const data=id?stats(range,get,sport,id):selection;
 const previous=days&&period!=='all'?stats(entries.filter(w=>w.date>=shift(start,-days)&&w.date<start),get,sport,id):{};
 const unit=state.prefs?.units;
 const filter=[start,end,sport,id].join('-');
 return <div className="stack">
   <div className="split wrapline">
   <div className="switch"><button aria-pressed={!body} onClick={()=>setBody(false)}><Dumbbell size={16}/> Тренировки</button><button aria-pressed={body} onClick={()=>setBody(true)}><Ruler size={16}/> Замеры</button></div>
   <div className="wrap">{periods.map(([k,t])=><button className={'pill '+(period===k?'on':'')} key={k} onClick={()=>setPeriod(k)} aria-pressed={period===k}>{t}</button>)}</div>
   </div>
   {period==='custom'&&<div className="formgrid"><label className="option">С<input className="field" type="date" value={from} min="1900-01-01" max={today} onChange={e=>setFrom(e.target.value)}/></label><label className="option">По<input className="field" type="date" value={to} min={from} max={today} onChange={e=>setTo(e.target.value)}/></label></div>}
   {!okay?<p role="alert" className="notebox">Проверьте даты начала и окончания периода.</p>:body?<Measurements {...{state,update,today,start,end,toast}}/>:<>
   <div className="wrap">{[['','Все виды'],...Object.entries(sportNames).filter(([k])=>k!=='mixed')].map(([k,v])=><button key={k} aria-pressed={sport===k} onClick={()=>{setSport(k);setExercise(0)}} className={'pill '+(sport===k?'on':'')}>{v}</button>)}</div>
   {selection.exercises.length>0&&<select className="field" aria-label="Упражнение для анализа" value={id} onChange={e=>setExercise(Number(e.target.value))}><option value="0">Все упражнения</option>{selection.exercises.map(k=><option key={k} value={k}>{get(k).display}</option>)}</select>}
   {!data.count?<section className="surface stack"><ChartNoAxesCombined size={30}/><h2 className="section-title">История занятий</h2><p className="muted">{entries.length?'В выбранном периоде нет таких тренировок.':'Завершите занятие хотя бы с одним подходом, чтобы здесь появились ваши результаты.'}</p></section>:<div className="twin" key={filter}>
    <div className="stack"><DailyStats {...{data,unit,previous,period,sport}} exercise={id}/><Records {...{entries,data,unit}}/></div>
    <div className="stack"><Activity {...{data,start,end,state,sport}} exercise={id}/><History {...{entries,select,update,toast}} shown={data.shown}/></div>
   </div>}
   </>}
 </div>
}


