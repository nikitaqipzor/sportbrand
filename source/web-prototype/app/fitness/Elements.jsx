import {clock, mainSets, pace, priorSets, result, recordText, totals, weightLabel, weightNumber, weightText} from './workoutStats.js';
import {useMemo} from 'react';
import {Activity, Bike, Bookmark, CalendarDays, Check, ChevronRight, CircleUserRound, Dumbbell, HeartPulse, House, LibraryBig, ChartNoAxesColumn, Waves, Sparkles, Salad, SlidersHorizontal, Play, Clock3} from 'lucide-react';
import {bodyMap} from './body';
import {get, workoutLabel, sportNames, gearNames,format,weekDays,dateOf,plural} from './model';

const photos={15:[4,241,130,198],16:[4,465,130,197],17:[4,686,130,200],19:[4,911,130,196],21:[4,18,792,198],28:[4,464,792,196],29:[4,240,792,198],32:[4,688,792,197],35:[4,909,792,197],20:[2,10,109,235,185],22:[2,532,106,240,187],23:[2,793,105,240,190],24:[2,1056,105,237,189],25:[2,11,668,239,189],26:[2,276,667,240,191],27:[2,537,668,240,190]};
function Basketball({size}){
 return <svg width={size} height={size} className="lucide" viewBox="0 0 24 24" stroke="currentColor" fill="none" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M5 5l14 14M5 19 19 5M2.2 12.7a9.3 9.3 0 0 1 9.1 9.1M12.7 2.2a9.3 9.3 0 0 0 9.1 9.1"/></svg>
}
export function SportIcon({sport,size=21}){const Icon={gym:Dumbbell,swim:Waves,bike:Bike,ball:Basketball}[sport]||Activity;return <Icon size={size} aria-hidden/>}
export function Art({id}){
 if(id===19)return <span className="row-photo" role="img" aria-label={get(id).display}/>;
 const pos=photos[id],ex=get(id);
 if(!pos)return <span className={'symbolic '+ex.sport}><SportIcon sport={ex.sport} size={30}/></span>;
 const [p,x,y,w,h=w]=pos,W=p===4?1122:1312,H=p===4?1402:1199;
 return <span className="frame-fit" style={{aspectRatio:w+'/'+h}}><span role="img" aria-label={ex.display} className="move-image" style={{backgroundImage:'url(/moves-'+p+'.webp)',backgroundSize:(W/w*100)+'% '+(H/h*100)+'%',backgroundPosition:(100*x/(W-w))+'% '+(100*y/(H-h))+'%'}}/></span>
}
export const media=id=><Art id={id}/>;
export function Anatomy({side,selected,onPick}){
 const interactive=Boolean(onPick);
 const html=useMemo(()=>{let s=bodyMap(side,selected);if(!interactive)s=s.replaceAll('tabindex="0"','tabindex="-1"').replaceAll('role="button"','role="presentation"');return s},[side,selected,interactive]);
 function pick(e){const z=e.target.closest('[data-zone]')?.dataset.zone;if(z&&onPick){e.preventDefault();onPick(z)}}
 return <div aria-hidden={!onPick} className={'figure'+(onPick?' interactive':'')} onClick={pick} onKeyDown={e=>{if(['Enter',' '].includes(e.key))pick(e)}} dangerouslySetInnerHTML={{__html:html}}/>
}
export function Brand(){return <span className="brand"><svg viewBox="0 0 40 34" aria-hidden><path d="M0 31 16 3h8L8 31zm13 0 13-23 4 7-9 16zm12 0 7-12 7 12z" fill="currentColor"/></svg><b>Athletica <em>AI</em></b></span>}
export const tabs=[['today','Сегодня',House],['plan','План',CalendarDays],['library','Библиотека',LibraryBig],['progress','Прогресс',ChartNoAxesColumn],['profile','Профиль',CircleUserRound]];
export function Nav({page,go,prefs,active}){
 const tab=({catalog:'library',exercise:'library',favorites:'library',setup:'profile',devices:'profile',subscription:'profile',summary:'progress',workout:'today',swap:'today'})[page]||page;
 return <aside className="rail"><button className="desk-brand" onClick={()=>go('today')}><Brand/></button><nav aria-label="Основные разделы">{tabs.map(([key,title,Icon])=><button key={key} onClick={()=>go(key)} aria-current={tab===key?'page':undefined}><Icon/><span>{title}</span>{key==='today'&&active&&<i/>}</button>)}</nav>
 <div className="railmore"><button className={page==='nutrition'?'on':''} onClick={()=>go('nutrition')}><Salad/>Питание</button><button className={page==='wellness'?'on':''} onClick={()=>go('wellness')}><HeartPulse/>Восстановление</button><button className={page==='coach'?'on':''} onClick={()=>go('coach')}><Sparkles/>Тренер</button></div>
 <button className="user-chip" onClick={()=>go('profile')}><span className="avatar">{(prefs.name||'А').slice(0,1).toUpperCase()}</span><span><b>{prefs.name||'Мой профиль'}</b><small>{prefs.goal}</small></span></button></aside>
}
export function Item({id,onOpen,sub,heading,children}){
 const x=get(id);
 return <div className="exercise-row"><button className="exercise-open" onClick={()=>onOpen(id)}><span className="square"><Art id={id}/></span><span className="copy"><strong>{heading||x.display}</strong><small>{sub||((x.sport==='gym'?gearNames[x.gear]:sportNames[x.sport])+' · '+x.level)}</small></span></button>{children||<button className="iconbtn" aria-label={'Открыть: '+x.display} onClick={()=>onOpen(id)}><ChevronRight/></button>}</div>
}
export function Book({id,favorites,toggle}){const on=favorites.includes(id);return <button type="button" aria-pressed={on} className={'iconbtn book '+(on?'saved':'')} aria-label={on?'Удалить из избранного':'Сохранить в избранное'} onClick={()=>toggle(id)}><Bookmark size={20} fill={on?'currentColor':'none'}/></button>}
export function Week({today,day,plans,history,select}){
 return <div className="week">{weekDays(day).map(d=>{
 let done=history.some(h=>h.date===d),scheduled=plans[d]?.ids.length;
 return <button key={d} aria-pressed={d===day} aria-label={format(d)+(d===today?', сегодня':'')+(done?', выполнено':scheduled?', '+plans[d].title:'')} className={(d===day?'picked ':'')+(d===today?'current':'')} onClick={()=>select(d)}><small>{format(d,{weekday:'short'})}</small><strong>{dateOf(d).getDate()}</strong>{done?<Check size={14}/>:<i className={scheduled?'has':''}/>}</button>
 })}</div>
}
export function Hero({plan,active,onLaunch,onPlan,onShorten,pain,finished}){
 const current=active||plan;
 return <div className={'hero hero-'+current.sport}>
 <div className="hero-content"><div className="tag"><SportIcon sport={current.sport} size={17}/>{workoutLabel(current.sport,current.place)}<span/> {active?(active.pausedAt?'На паузе':'Идёт занятие'):finished?'Повтор занятия':'Сегодня'}</div>
 <h2>{current.title}</h2><div className="hero-data"><Clock3 size={17}/>{current.minutes} мин <i/>{plural(active?active.items.length:current.ids.length)}</div>
 <button className="btn lime" onClick={onLaunch}><Play size={17} fill="currentColor"/>{active?'Продолжить':finished?'Повторить тренировку':'Начать тренировку'}</button></div>
 <div className="hero-foot">{!active&&current.ids.length>1&&<button onClick={onShorten}><SlidersHorizontal/>Укоротить</button>}<button onClick={onPlan}><CalendarDays/>План</button><button onClick={pain}><HeartPulse/>Есть боль</button></div></div>
}
export function SetSummary({entry,history=[],prefs={}}){
 const rows=entry.items.filter(i=>i.sets.length);
 const {volume,meters,count,reps}=totals(entry);
 const past=history.filter(w=>w.id!==entry.id && w.finishedAt<entry.finishedAt);
 const previous=past.filter(w=>w.sport===entry.sport && w.title===entry.title).sort((a,b)=>b.finishedAt-a.finishedAt)[0];
 const delta=previous?volume-totals(previous).volume:0;
 const scheduled=entry.items.filter(i=>!i.replaced);
 const work=mainSets([entry]);
 const achieved=scheduled.filter(x=>x.sets.length).length;
 const records=rows.map(i=>recordText(i.sets,priorSets(past,i.id),prefs.units));
 const unit=prefs.units;
 const suggested=entry.effort>=9?'Перед следующим занятием отметьте самочувствие и проверьте план.':
   achieved<scheduled.length?'Проверьте, какие упражнения из плана остались без записей.':
   'На следующей тренировке сравните подходы с сегодняшними записями.';
 return <div className="surface stack aw-summary">
   <div><h2 className="section-title">{entry.title}</h2><span className="muted">{format(entry.date,{day:'numeric',month:'long',year:'numeric'})} · {workoutLabel(entry.sport,entry.place)||'Смешанная'}</span></div>
   <div className="numbers">
     <div><b>{clock(entry.duration)}</b><small>время</small></div>
     <div><b>{count}</b><small>всего записей</small></div>
     {reps>0&&<div><b>{reps}</b><small>повторения</small></div>}
     {volume>0&&<div><b>{weightNumber(volume,unit)}</b><small>объём, {weightLabel(unit)}</small></div>}
     {meters>0&&<div><b>{meters.toLocaleString('ru-RU')}</b><small>дистанция, м</small></div>}
   </div>
   <div>
     <p>Упражнений с записями {achieved} из {scheduled.length}{entry.effort?' · Сложность '+entry.effort+'/10':''}</p>
     {work.planned>0&&<div className="stack" style={{gap:4,marginTop:12}}>
       <div className="split"><small>Подходы основной части</small><b>{work.recorded} из {work.planned}</b></div>
       <progress className="diary-bar" aria-label="Подходы основной части" value={work.recorded} max={work.planned}/>
       <small>Учитываем заданные подходы упражнений с пометкой «Основная часть». Разминка и заминка сюда не входят.</small>
     </div>}
     {previous&&<p className="muted">В прошлый раз · {format(previous.date)} · {clock(previous.duration)} · записей {totals(previous).count}
       {!!volume&&!!totals(previous).volume&&<span> · {delta===0?'тот же объём':(delta>0?'+':'−')+weightText(Math.abs(delta),unit)+' по объёму'}</span>}
     </p>}
     {entry.note&&<p className="aw-note">{entry.note}</p>}
   </div>
   {rows.map((x,i)=><div key={i} className="aw-line">
     <b>{get(x.id).display}</b>{x.replaced&&<span className="meta"> · до замены</span>}
     {x.superset&&<p className="meta">Суперсет с упражнением «{get(x.superset)?.display}»</p>}
     {records[i]&&<p className="aw-record">{records[i]}</p>}
     {['warmup','cooldown'].includes(entry.targets?.[x.id]?.phase)?<p className="meta">{entry.targets[x.id].phase==='warmup'?'Разминка':'Заминка'}</p>:entry.targets?.[x.id]?.sets&&<p className="meta">Рабочие записи {x.sets.filter(v=>v.kind!=='warmup').length} из {entry.targets[x.id].sets}</p>}
     {x.sets.map((set,j)=><p key={j} className="muted">{j+1}. {result(set,unit)} {pace(set,get(x.id).sport)}</p>)}
     {x.note&&<p className="aw-note">{x.note}</p>}
   </div>)}
   <p className="aw-line muted">{suggested}</p>
 </div>;
}
