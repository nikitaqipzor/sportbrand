import {useState,Fragment} from 'react';
import {foodText,fmt} from './journal';
import {ChevronRight, ChevronLeft, Plus, HeartPulse, Sparkles, Salad, Bookmark, Repeat2, X, CircleCheck, ChevronDown, ChevronUp, Copy, BookOpen, CalendarDays, Leaf, CalendarClock} from 'lucide-react';
import {Hero,Item,Week,SetSummary,SportIcon} from './Elements';
import {workoutLabel,weekDays,get,format,presets,shift,stamp,dateOf,zoneNames,numSets,minutes,plural} from './model';

import {singlePlan,sessions,activate,appendSession,monthCells,schedule,adherence} from './diaryData';
import {estimateMinutes} from './metrics';
import {units} from './session';
import './diary.css';
export {Progress} from './DiaryProgress';

function prescription(id,targets) {
 const t=targets?.[id];
 if(!t) return get(id).vol;
 const value=t.reps?t.reps+' повт.':t.meters?t.meters+' м':t.seconds?t.seconds+' с':'';
 return [(t.sets||1)+(value?' × '+value:' подх.'),t.weight?fmt(t.weight)+' кг':'',t.rest!=null?'отдых '+t.rest+' с':''].filter(Boolean).join(' · ');
}
export function Today({state,today,go,open,pickDay,begin,pain,shorten,startSwap,addFree,commitPlans,toast}){
 const {plans,prefs,active,history}=state,plan=plans[today]||presets[6];
 const ids=active?active.items.map(x=>x.id):plan.ids, date=active?.date||today;
 const info=prefs.checkins[today],meals=prefs.food[today]||[];
 const workouts=history.filter(x=>x.date===today),days=weekDays(today),thisWeek=history.filter(x=>days.includes(x.date));
 const scheduleDays=Object.keys(plans).sort().filter(d=>sessions(plans[d]).length);
 const upcoming=scheduleDays.find(d=>d>today);
 const missed=scheduleDays.filter(d=>d<today&&d>=shift(today,-7)&&d!==active?.date&&!history.some(w=>w.date===d)).at(-1);
 const {planned,completed}=adherence(plans,thisWeek,days);
 const muscles=[...new Set(ids.flatMap(id=>get(id).zones))].map(k=>zoneNames[k]).filter(Boolean);
 const [all,setAll]=useState(false);
 const summary=(Icon,label,body,target)=><button className="home-overview" onClick={()=>go(target)}><span className="badgebox"><Icon/></span><span className="copy"><strong>{label}</strong><small>{body}</small></span><ChevronRight size={18}/></button>
 return <div className="today-layout"><div className="stack home-primary">
 {ids.length?<Hero {...{plan,active,pain,finished:workouts.some(w=>w.title===plan.title)}} onLaunch={begin} onPlan={()=>pickDay(date)} onShorten={shorten}/>:<div className="surface stack rest-day"><Leaf size={38}/><h2>День отдыха</h2><p>Сегодня нет запланированных упражнений.</p><button className="btn" onClick={()=>pickDay(today)}>Составить тренировку</button></div>}
 {muscles.length>0&&<p className="meta diary-muscles">{muscles.join(' · ')}</p>}
 {!active&&<div className="wrap">
 {addFree&&<button className="pill" onClick={addFree}><Plus/>Свободная тренировка</button>}
 {ids.length>0&&<Transfer {...{plans,today,commitPlans,pickDay,toast}} date={today} compact/>}
 </div>}
 {active?.date&&active.date!==today&&<div className="notebox">Открыто занятие от {format(active.date)}. Завершите его, чтобы начать новое.</div>}
 {workouts.length>0&&<button className="notebox row" onClick={()=>go('progress')}><CircleCheck/>Сегодня завершено занятий: {workouts.length} · К итогам</button>}
 {ids.length>0&&<section className="surface"><div className="split"><h2 className="section-title">{active?'Ход тренировки':'Упражнения'} <span className="counter">{ids.length}</span></h2><button className="textlink" onClick={()=>pickDay(date)}>Весь план</button></div>
 {ids.slice(0,all?ids.length:3).map((id,i)=><Item key={id+'-'+i} id={id} onOpen={open} sub={active?.items[i].done?active.items[i].skipped?'Пропущено':'Выполнено':prescription(id,plan.targets)+' · '+get(id).eq}>{!active||i===active.index&&!active.pausedAt?<button className="iconbtn" title="Заменить" aria-label={'Заменить: '+get(id).display} onClick={()=>startSwap(id,date)}><Repeat2/></button>:<button className="iconbtn" aria-label={'Техника: '+get(id).display} onClick={()=>open(id)}><BookOpen/></button>}</Item>)}
 {ids.length>3&&<button className="btn ghost wide" onClick={()=>setAll(!all)}>{all?'Свернуть':'Ещё '+plural(ids.length-3)}{all?<ChevronUp/>:<ChevronDown/>}</button>}</section>}
 </div>
 <div className="stack home-side"><section className="surface stack"><div className="split"><h2 className="section-title">Моя неделя</h2><button className="iconbtn" aria-label="Открыть календарь" onClick={()=>pickDay(today)}><CalendarDays size={19}/></button></div>
 <Week day={today} {...{today,plans,history}} select={pickDay}/>
 {planned>0&&<div><div className="split"><small>Занятий в дни плана</small><b>{completed} из {planned}</b></div><progress className="diary-bar" max={planned} value={completed}/></div>}
 <div className="week-total"><div><strong>{thisWeek.length}</strong><small>Тренировок</small></div><div><strong>{thisWeek.length?minutes(thisWeek.reduce((n,x)=>n+x.duration,0)):0}</strong><small>Минут</small></div><div><strong>{thisWeek.reduce((n,x)=>n+numSets(x),0)}</strong><small>Подходов</small></div></div>
 {upcoming&&<button className="split diary-next" onClick={()=>pickDay(upcoming)}><span className="copy"><small>Далее · {format(upcoming)}</small><strong>{sessions(plans[upcoming])[0].title}</strong></span><ChevronRight size={18}/></button>}
 {missed&&<button className="textlink" onClick={()=>pickDay(missed)}>Пропуск {format(missed)} · Перенести</button>}
 </section>
 <section className="surface"><h2 className="section-title">Дневник</h2>{summary(HeartPulse,'Восстановление',info?'Энергия '+info.energy+'/5 · сон '+fmt(info.sleep)+' ч':'Как вы себя чувствуете?', 'wellness')}{summary(Salad,'Питание',meals.length?foodText(meals).replaceAll('*',' (частично)'):'Добавить приём пищи','nutrition')}</section>
 <button className="coach-prompt" onClick={()=>go('coach')}><span className="row"><Sparkles size={21}/>Тренер<ChevronRight size={17}/></span><p>{active?'Посмотреть ход занятия и сводку дня':info&&(info.energy<3||info.recovery<3)?'Сегодня мало сил? Обсудить нагрузку':info?'Посмотреть план и сводку дневника':'Какие упражнения запланированы сегодня?'}</p></button>
 </div></div>
}


function Transfer({plans,date,today,activeDate,compact,commitPlans,pickDay,toast}) {
 const [open,setOpen]=useState(false);
 const [mode,setMode]=useState('move');
 const [error,setError]=useState('');
 const week=mode==='week';
 const start=week?weekDays(date)[0]:date;
 const first=shift(start,mode==='move'?1:7);
 const min=week?weekDays(today)[0]<today?shift(weekDays(today)[0],7):today:today;
 function save(e) {
   e.preventDefault();
   const data=Object.fromEntries(new FormData(e.currentTarget));
   try {
     const destination=week?weekDays(data.day)[0]:data.day;
     const result=schedule({plans,date:start,today,activeDate,mode,destination,count:Number(data.count||1),merge:Boolean(data.merge)});
     commitPlans(result.plans,result.changes[0]);
     pickDay(result.changes[0]);
     setOpen(false);
     toast?.('План обновлён · '+format(result.changes[0]));
   } catch(err) {setError(err.message)}
 }
 if(!open) return <button className={compact?'pill':'btn ghost'} onClick={()=>setOpen(true)}><CalendarClock/>{compact?'Перенести':'Перенос и копирование'}</button>;
 return <form className="surface wide stack" onSubmit={save}>
   <div className="split"><b>Расписание</b><button type="button" className="iconbtn" aria-label="Закрыть расписание" onClick={()=>setOpen(false)}><X/></button></div>
   <select aria-label="Действие" className="field" value={mode} onChange={e=>{setError('');setMode(e.target.value)}}>
    <option value="move">Перенести занятие</option><option value="copy">Копировать занятие</option><option value="repeat">Повторять каждую неделю</option><option value="week">Копировать неделю</option>
   </select>
   <label className="option">{week?'Любой день новой недели':mode==='repeat'?'Дата первого повтора':'Новая дата'}<input key={mode} className="field" name="day" type="date" min={min} max="2099-12-31" defaultValue={first<min?min:first} required/></label>
   {week&&<small>Перенесём копии занятий с понедельника по воскресенье. Дни отдыха не меняют существующие планы.</small>}
   {mode==='repeat'&&<label className="option">Количество повторов<input name="count" className="field" type="number" min="1" max="52" defaultValue="3" required/></label>}
   <label className="row"><input name="merge" type="checkbox"/>Добавлять к существующим занятиям</label>
   {error&&<p role="alert" className="danger">{error}</p>}
   <button className="btn">Применить расписание</button>
 </form>
}

function Calendar({date,pickDay,today,state:{plans,history,active},month,setMonth}) {
 const done=new Set(history.map(w=>w.date));
 const step=n=>{
   const d=dateOf(date);
   if(month){d.setDate(1);d.setMonth(d.getMonth()+n);pickDay(stamp(d))}
   else pickDay(shift(date,7*n));
 };
 return <>
   <div className="split wrapline"><div className="switch">
    <button onClick={()=>setMonth(false)} aria-pressed={!month}>Неделя</button>
    <button onClick={()=>setMonth(true)} aria-pressed={month}>Месяц</button>
   </div><button className="textlink" onClick={()=>pickDay(today)}>Сегодня</button></div>
   <div className="split"><button className="iconbtn" aria-label={month?'Прошлый месяц':'Прошлая неделя'} onClick={()=>step(-1)}><ChevronLeft/></button><strong className="diary-period">{format(date,{month:'long',year:'numeric'})}</strong><button className="iconbtn" aria-label={month?'Следующий месяц':'Следующая неделя'} onClick={()=>step(1)}><ChevronRight/></button></div>
   {!month?<Week {...{plans,history,today}} day={date} select={pickDay}/>:<div className="diary-month">
    {weekDays(date).map(d=><small key={d}>{format(d,{weekday:'short'})}</small>)}
    {monthCells(date).map(d=>{
      const n=sessions(plans[d]).length;
      const status=active?.date===d?'Идёт':done.has(d)?'Завершено':n?d<today?'Пропуск':'В плане':'';
      return <button className={d.slice(0,7)!==date.slice(0,7)?'adjacent':''} key={d} data-status={status} aria-current={d===today?'date':undefined} aria-pressed={date===d} aria-label={[format(d),status,n?n+' зан.':''].filter(Boolean).join(', ')} onClick={()=>pickDay(d)}>{dateOf(d).getDate()}<i/></button>
    })}
   </div>}
   <p className="meta">{active?.date===date?'Занятие в процессе':done.has(date)?'Есть завершённые занятия':sessions(plans[date]).length?date<today?'Пропущено · можно перенести':'Запланировано':'Нет занятий'} · {format(date,{weekday:'short',day:'numeric',month:'long'})}</p>
 </>
}

const unitFields={strength:['weight','reps'],seconds:['seconds'],meters:['meters'],ride:['meters','seconds'],reps:['reps']};
const labels={sets:'Подходы',weight:'Вес, кг',reps:'Повторы',rest:'Отдых, с',meters:'Метры',seconds:'Секунды'};

function PlanEditor({plan,change,close,rest}) {
 const [error,setError]=useState('');
 function save(e) {
   e.preventDefault();
   const fd=new FormData(e.currentTarget);
   const title=fd.get('title').trim();
   if(!title) return setError('Введите название.');
   const targets={};
   for(const id of plan.ids) {
     const t={...plan.targets?.[id]};
     for(const k of ['sets',...(unitFields[units(get(id))]||[]),'rest']) {
       const raw=fd.get(id+'-'+k)?.trim();
       if (!raw) {delete t[k];continue}
       const num=Number(raw.replace(',','.'));
       if (!/^\d+(?:[.,]\d+)?$/.test(raw) || num>(k==='sets'?100:k==='rest'?3600:1000000) || (num===0&&!['rest','weight'].includes(k)) || (!['weight','meters'].includes(k)&&!Number.isInteger(num)))
         return setError(get(id).display+' · проверьте поле «'+labels[k]+'».');
       t[k]=num;
     }
     if(Object.keys(t).length) targets[id]=t;
   }
   change({title,targets,minutes:Number(fd.get('duration'))||estimateMinutes(plan.ids,targets,rest)});
   close();
 }
 return <form className="stack" onSubmit={save}>
    <label className="option">Название<input className="field" name="title" defaultValue={plan.title} maxLength="60" required/></label>
    <label className="option">Минуты · оставьте пустым для расчёта<input className="field" type="number" name="duration" min="1" max="720" placeholder={'Сейчас '+plan.minutes}/></label>
    {plan.ids.map(id=><details key={id} className="diary-details"><summary>{get(id).display}<small>{prescription(id,plan.targets)}</small></summary>
      <div className="diary-fields">
       {['sets',...(unitFields[units(get(id))]||[]),'rest'].map(k=><label className="option" key={k}>{labels[k]}<input name={id+'-'+k} className="field" inputMode={k==='weight'||k==='meters'?'decimal':'numeric'} defaultValue={plan.targets?.[id]?.[k]??(k==='rest'?rest:'')}/></label>)}
      </div>
    </details>)}
    {error&&<p role="alert" className="danger">{error}</p>}
    <button className="btn">Сохранить параметры</button>
 </form>
}

export function Plan(props) {
 const [month,setMonth]=useState(false);
 return <PlanDetails key={props.date} {...props} month={month} setMonth={setMonth}/>;
}

function PlanDetails(props) {
 const {state,today,date,pickDay,setPlan,onBrowse,open,begin,startSwap,saveTemplate,undo,showUndo,update,go,toast,commitPlans}=props;
 const [editor,setEditor]=useState(false),[confirm,setConfirm]=useState(null),[rename,setRename]=useState(false);
 const {plans,history,active,templates,prefs}=state,locked=active?.date===date,plan=plans[date]||presets[6],ids=locked?active.items.map(x=>x.id):plan.ids;
 const change=patch=>setPlan(date,{...plan,...patch});
 const move=(i,d)=>{let next=ids.slice();[next[i],next[i+d]]=[next[i+d],next[i]];change({ids:next})};
 const past=date<today,prior=history.filter(x=>x.date===date);
 const list=sessions(plan);
 function remove(i) {
   const remaining=ids.filter((_,j)=>j!==i);
   if(!remaining.length){setPlan(date,plan.extra?.length?{...plan.extra[0],extra:plan.extra.slice(1)}:presets[6]);setRename(false);return}
   const targets={...plan.targets};delete targets[ids[i]];
   const sports=new Set(remaining.map(id=>get(id).sport));
   change({ids:remaining,targets,sport:sports.size>1?'mixed':get(remaining[0]).sport,minutes:estimateMinutes(remaining,targets,prefs.rest)});
 }
 function apply(append) {
   if(append) setPlan(date,appendSession(plan,confirm));
   else if(!confirm.ids.length) setPlan(date,presets[6]);
   else setPlan(date,{...singlePlan(confirm),extra:plan.extra||[]});
   setConfirm(null);setEditor(false);setRename(false);
 }
 return <div className="twin plan-twin"><div className="stack">
 <section className="surface stack">
 <Calendar {...props}/>
 {locked?<button className="btn" onClick={begin}>Вернуться к тренировке</button>:!past&&<button className="btn soft" onClick={()=>{setEditor(!editor);setConfirm(null)}}>{editor?'Скрыть шаблоны':'Выбрать шаблон'}</button>}
 {editor&&!locked&&!past&&(!confirm?<div>{[...templates,...presets].map((p,n)=><button key={n} className="template" onClick={()=>setConfirm(p)}><SportIcon sport={p.sport}/><span className="copy"><strong>{p.title}</strong><small>{p.minutes} мин · {plural(p.ids.length)}</small></span><Copy size={18}/></button>)}</div>:
 <div className="notebox stack">{confirm.ids.length?'Выбрано «'+confirm.title+'»':'Убрать все занятия из плана на этот день?'}
 {confirm.ids.length>0&&ids.length>0&&<button className="btn" onClick={()=>apply(true)}>Добавить ещё одно занятие</button>}
 <button className="btn" onClick={()=>apply(false)}>{confirm.ids.length&&ids.length?'Заменить выбранное занятие':'Применить'}</button>
 {templates.includes(confirm)&&<button className="textlink danger" onClick={()=>{update({templates:templates.filter(p=>p!==confirm)});setConfirm(null);toast?.('Шаблон удалён')}}>Удалить этот шаблон</button>}
 <button className="btn ghost" onClick={()=>setConfirm(null)}>Отмена</button></div>)}
 {!locked&&ids.length>0&&<Transfer {...{date,plans,today,commitPlans,pickDay,toast}} activeDate={active?.date}/>}
 {!locked&&go&&<button className="textlink" onClick={()=>go('program')}>{state.program?'Настроить программу':'Создать программу'}</button>}
 </section>
 {prior.map(w=><SetSummary key={w.id} entry={w} prefs={prefs} history={history}/>)}
 </div>
 <section className="surface stack">
 {list.length>1&&!locked&&<div className="wrap">{list.map((w,i)=><button key={i} className={'pill '+(!i?'on':'')} disabled={!i} onClick={()=>{setPlan(date,activate(plan,i));setRename(false)}}>{w.title}</button>)}</div>}
 <div className="split"><div><h2 className="section-title">{locked?active.title:plan.title}</h2><p className="muted">{ids.length>0?workoutLabel(locked?active.sport:plan.sport,locked?active.place:plan.place)+' · ':''}{locked?active.minutes:plan.minutes} мин · {plural(ids.length)}</p></div>
 {!locked&&!past&&ids.length>0&&<button className="textlink" onClick={()=>setRename(!rename)}>{rename?'Закрыть':'Изменить'}</button>}</div>
 {rename&&!locked&&!past&&<PlanEditor {...{plan,change}} rest={prefs.rest} close={()=>setRename(false)}/>}
 {showUndo&&<div className="notebox split">План изменён<button className="textlink" onClick={undo}>Отменить</button></div>}
 <div>{ids.map((id,i)=><Fragment key={id+'-'+i}><Item id={id} sub={prescription(id,locked?active.targets:plan.targets)} onOpen={open}>{!locked&&!past?<div className="plan-action">{rename?<><button className="iconbtn" aria-label="Поднять" disabled={i===0} onClick={()=>move(i,-1)}><ChevronUp/></button><button className="iconbtn" aria-label="Опустить" disabled={i===ids.length-1} onClick={()=>move(i,1)}><ChevronDown/></button><button className="iconbtn danger" aria-label="Удалить из плана" onClick={()=>remove(i)}><X/></button></>:<button className="iconbtn" aria-label={'Заменить: '+get(id).display} onClick={()=>startSwap(id,date)}><Repeat2/></button>}</div>:null}</Item>
 {plan.targets?.[id]?.reason&&!locked&&<p className="meta">{plan.targets[id].reason}</p>}</Fragment>)}</div>
 {!past&&!locked&&<><button className="btn soft" onClick={onBrowse}><Plus/>Добавить упражнение</button>{ids.length>0&&<button className="btn ghost" onClick={()=>saveTemplate(singlePlan(plan))}><Bookmark/>Сохранить как шаблон</button>}</>}
 {!locked&&date===today&&ids.length>0&&!active&&<button className="btn" onClick={begin}>Начать тренировку</button>}
 {locked&&<p className="muted">Заменить текущее упражнение можно во время тренировки.</p>}
 </section></div>
}

