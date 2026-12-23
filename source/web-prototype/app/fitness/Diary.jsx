import {useState} from 'react';
import {foodText,fmt} from './journal';
import {Check, ChevronRight, ChevronLeft, Clock3, Plus, HeartPulse, Sparkles, Salad, Bookmark, CalendarPlus, GripVertical, MoreHorizontal, Repeat2, X, Minus, CircleCheck, ChevronDown, ChevronUp, Copy, BookOpen, CalendarDays, Moon, Leaf, ListChecks, TimerReset} from 'lucide-react';
import {Hero,Item,Week,SetSummary,SportIcon} from './Elements';
import {sportNames,weekDays,get,format,presets,shift,stamp,numSets,minutes,plural} from './model';

export function Today({state,today,go,open,pickDay,begin,pain,shorten,startSwap}){
 const {plans,prefs,active,history}=state,plan=plans[today]||presets[6];
 const ids=active?active.items.map(x=>x.id):plan.ids, date=active?.date||today;
 const info=prefs.checkins[today],meals=prefs.food[today]||[];
 const workouts=history.filter(x=>x.date===today),days=weekDays(today),thisWeek=history.filter(x=>days.includes(x.date));
 const [all,setAll]=useState(false);
 const summary=(Icon,label,body,target)=><button className="home-overview" onClick={()=>go(target)}><span className="badgebox"><Icon/></span><span className="copy"><strong>{label}</strong><small>{body}</small></span><ChevronRight size={18}/></button>
 return <div className="today-layout"><div className="stack home-primary">
 {ids.length?<Hero {...{plan,active,pain,finished:workouts.length>0}} onLaunch={begin} onPlan={()=>pickDay(date)} onShorten={shorten}/>:<div className="surface stack rest-day"><Leaf size={38}/><h2>День отдыха</h2><p>Сегодня нет запланированных упражнений.</p><button className="btn" onClick={()=>pickDay(today)}>Составить тренировку</button></div>}
 {active?.date&&active.date!==today&&<div className="notebox">Открыто занятие от {format(active.date)}. Завершите его, чтобы начать новое.</div>}
 {workouts.length>0&&<button className="notebox row" onClick={()=>go('progress')}><CircleCheck/>Сегодня завершено занятий: {workouts.length} · К итогам</button>}
 {ids.length>0&&<section className="surface"><div className="split"><h2 className="section-title">{active?'Ход тренировки':'Упражнения'} <span className="counter">{ids.length}</span></h2><button className="textlink" onClick={()=>pickDay(date)}>Весь план</button></div>
 {ids.slice(0,all?ids.length:3).map((id,i)=><Item key={id+'-'+i} id={id} onOpen={open} sub={active?.items[i].done?active.items[i].skipped?'Пропущено':'Выполнено':get(id).vol+' · '+get(id).eq}>{!active||i===active.index&&!active.pausedAt?<button className="iconbtn" title="Заменить" aria-label={'Заменить: '+get(id).display} onClick={()=>startSwap(id,date)}><Repeat2/></button>:<button className="iconbtn" aria-label={'Техника: '+get(id).display} onClick={()=>open(id)}><BookOpen/></button>}</Item>)}
 {ids.length>3&&<button className="btn ghost wide" onClick={()=>setAll(!all)}>{all?'Свернуть':'Ещё '+plural(ids.length-3)}{all?<ChevronUp/>:<ChevronDown/>}</button>}</section>}
 </div>
 <div className="stack home-side"><section className="surface stack"><div className="split"><h2 className="section-title">Моя неделя</h2><button className="iconbtn" aria-label="Открыть календарь" onClick={()=>pickDay(today)}><CalendarDays size={19}/></button></div>
 <Week day={today} {...{today,plans,history}} select={pickDay}/>
 <div className="week-total"><div><strong>{thisWeek.length}</strong><small>Тренировок</small></div><div><strong>{thisWeek.length?minutes(thisWeek.reduce((n,x)=>n+x.duration,0)):0}</strong><small>Минут</small></div><div><strong>{thisWeek.reduce((n,x)=>n+numSets(x),0)}</strong><small>Подходов</small></div></div></section>
 <section className="surface"><h2 className="section-title">Дневник</h2>{summary(HeartPulse,'Восстановление',info?'Энергия '+info.energy+'/5 · сон '+fmt(info.sleep)+' ч':'Как вы себя чувствуете?', 'wellness')}{summary(Salad,'Питание',meals.length?foodText(meals).replaceAll('*',' (частично)'):'Добавить приём пищи','nutrition')}</section>
 <button className="coach-prompt" onClick={()=>go('coach')}><span className="row"><Sparkles size={21}/>Тренер<ChevronRight size={17}/></span><p>{active?'Посмотреть ход занятия и сводку дня':info?'Посмотреть план и сводку дневника':'Какие упражнения запланированы сегодня?'}</p></button>
 </div></div>
}
export function Plan({state,today,date,pickDay,setPlan,onBrowse,open,begin,startSwap,saveTemplate,undo,showUndo}){
 const [editor,setEditor]=useState(false),[confirm,setConfirm]=useState(null),[rename,setRename]=useState(false);
 const {plans,history,active,templates}=state,locked=active?.date===date,plan=plans[date]||presets[6],ids=locked?active.items.map(x=>x.id):plan.ids;
 const change=patch=>setPlan(date,{...plan,...patch});
 const move=(i,d)=>{let next=ids.slice();[next[i],next[i+d]]=[next[i+d],next[i]];change({ids:next})};
 const past=date<today,prior=history.filter(x=>x.date===date);
 return <div className="twin plan-twin"><div className="stack">
 <section className="surface stack">
 <div className="split"><button aria-label="Прошлая неделя" className="iconbtn" onClick={()=>pickDay(shift(date,-7))}><ChevronLeft/></button><button className="textlink" onClick={()=>pickDay(today)}>Сегодня · {format(today)}</button><button className="iconbtn" aria-label="Следующая неделя" onClick={()=>pickDay(shift(date,7))}><ChevronRight/></button></div>
 <Week {...{plans,history,today}} day={date} select={pickDay}/>
 <h2 className="section-title">{format(date,{weekday:'long',day:'numeric',month:'long',year:'numeric'})}</h2>
 {locked?<button className="btn" onClick={begin}>Вернуться к тренировке</button>:!past&&<button className="btn soft" onClick={()=>setEditor(!editor)}>{editor?'Скрыть шаблоны':'Выбрать шаблон'}</button>}
 {editor&&!locked&&!past&&<div>{[...templates,...presets].map((p,n)=><button key={n} className="template" onClick={()=>setConfirm(p)}><SportIcon sport={p.sport}/><span className="copy"><strong>{p.title}</strong><small>{p.minutes} мин · {plural(p.ids.length)}</small></span><Copy size={18}/></button>)}</div>}
 {confirm&&<div className="notebox stack">Заменить план на «{confirm.title}»?<div className="wrap"><button className="btn" onClick={()=>{setPlan(date,confirm);setConfirm(null);setEditor(false)}}>Применить</button><button className="btn ghost" onClick={()=>setConfirm(null)}>Отмена</button></div></div>}
 </section>
 {prior.map(w=><SetSummary key={w.id} entry={w}/>)}
 </div>
 <section className="surface stack">
 <div className="split"><div><h2 className="section-title">{locked?active.title:plan.title}</h2><p className="muted">{locked?active.minutes:plan.minutes} мин · {plural(ids.length)}</p></div>
 {!locked&&!past&&ids.length>0&&<button className="textlink" onClick={()=>setRename(!rename)}>{rename?'Готово':'Изменить'}</button>}</div>
 {rename&&!locked&&<form className="stack" onSubmit={e=>{e.preventDefault();const fd=new FormData(e.currentTarget);let title=fd.get('title').trim();if(title){change({title,minutes:+fd.get('duration')});setRename(false)}}}><label className="option">Название<input className="field" name="title" defaultValue={plan.title} maxLength={60} required/></label><label className="option">Минуты<input className="field" type="number" name="duration" min="1" max="720" defaultValue={plan.minutes} required/></label><button className="btn">Сохранить</button></form>}
 {showUndo&&<div className="notebox split">План изменён<button className="textlink" onClick={undo}>Отменить</button></div>}
 <div>{ids.map((id,i)=><Item id={id} key={i+'-'+id} sub={get(id).vol} onOpen={open}>{!locked&&!past?<div className="plan-action">{rename?<><button className="iconbtn" aria-label="Поднять" disabled={i===0} onClick={()=>move(i,-1)}><ChevronUp/></button><button className="iconbtn" aria-label="Опустить" disabled={i===ids.length-1} onClick={()=>move(i,1)}><ChevronDown/></button><button className="iconbtn danger" aria-label="Удалить из плана" onClick={()=>change(ids.length===1?presets[6]:{ids:ids.filter((_,j)=>j!==i)})}><X/></button></>:<button className="iconbtn" aria-label={'Заменить: '+get(id).display} onClick={()=>startSwap(id,date)}><Repeat2/></button>}</div>:null}</Item>)}</div>
 {!past&&!locked&&<><button className="btn soft" onClick={onBrowse}><Plus/>Добавить упражнение</button>{ids.length>0&&<button className="btn ghost" onClick={()=>saveTemplate(plan)}><Bookmark/>Сохранить как шаблон</button>}</>}
 {!locked&&date===today&&ids.length>0&&!active&&<button className="btn" onClick={begin}>Начать тренировку</button>}
 {locked&&<p className="muted">Заменить текущее упражнение можно во время тренировки.</p>}
 </section></div>
}
export function Progress({entries,select}){
 const [sport,setSport]=useState(''),[period,setPeriod]=useState('all');
 const shown=entries.filter(w=>(!sport||w.sport===sport)&&(period==='all'||w.date>=shift(stamp(),1-Number(period))));
 const sets=shown.reduce((n,w)=>n+numSets(w),0);
 return <div className="stack"><div className="wrap">{[['','Все виды'],...Object.entries(sportNames)].map(([k,v])=><button key={k} onClick={()=>setSport(k)} className={'pill '+(sport===k?'on':'')}>{v}</button>)}</div>
 <section className="surface stack"><div className="split wrapline"><h2 className="section-title">Сводка</h2><div className="switch">{[['7','7 дней'],['30','30 дней'],['all','Всё время']].map(([k,t])=><button key={k} onClick={()=>setPeriod(k)} aria-pressed={period===k}>{t}</button>)}</div></div>
 <div className="numbers"><div><b>{shown.length}</b><small>Тренировок</small></div><div><b>{shown.length?minutes(shown.reduce((n,w)=>n+w.duration,0)):0}</b><small>Минут</small></div><div><b>{sets}</b><small>Подходов</small></div></div></section>
 <section className="surface stack"><h2 className="section-title">История занятий</h2>{shown.length?shown.map(w=><button key={w.id} className="template" onClick={()=>select(w.id)}><SportIcon sport={w.sport}/><span className="copy"><strong>{w.title}</strong><small>{format(w.date,{day:'numeric',month:'long',year:'numeric'})} · {minutes(w.duration)} мин · {numSets(w)} подх.</small></span><ChevronRight/></button>):<p className="muted">{entries.length?'В выбранном периоде нет таких тренировок.':'Завершите занятие хотя бы с одним подходом, чтобы здесь появились ваши результаты.'}</p>}</section></div>
}
