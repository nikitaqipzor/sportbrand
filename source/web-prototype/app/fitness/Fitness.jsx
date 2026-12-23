'use client';
import {useEffect,useRef,useState} from 'react';
import {ArrowLeft, CheckCircle2, ChevronLeft, HeartPulse, CircleCheck, Plus, Play, Sparkles, TriangleAlert, X, Menu, Undo2} from 'lucide-react';
import {start,replaceExercise,pause,resume,finish} from './session';
import {get, format, stamp,initial,readState,storageKey,complete,freshFilters,presets,plural,numSets,minutes,sportNames} from './model';
import {Brand,Nav,media,SetSummary} from './Elements';
import {Library,Catalog,Exercise,Swap} from './Library';
import {Today,Plan,Progress} from './Diary';
import Support from './Support';
import Workout from './Workout';

const pageLabels={today:'Сегодня',plan:'Мой план',library:'Библиотека',catalog:'Каталог упражнений',exercise:'Упражнение',swap:'Замена упражнения',progress:'Прогресс',summary:'Итоги занятия',wellness:'Восстановление',nutrition:'Питание',profile:'Профиль',coach:'Тренер',setup:'Мои настройки',devices:'Устройства',subscription:'Подписка'};
function Popup({title,close,children}){
 const dialog=useRef(null);
 useEffect(()=>{const d=dialog.current;d.showModal();return ()=>d.close()},[]);
 return <dialog className="modal" onCancel={e=>{e.preventDefault();close()}} ref={dialog} aria-label={title}><div className="split"><h2 className="section-title">{title}</h2><button onClick={close} aria-label="Закрыть" className="iconbtn"><X/></button></div>{children}</dialog>
}
export default function Fitness(){
 const [state,set]=useState(null),[today,setToday]=useState(''),[page,setPage]=useState('today'),[date,setDate]=useState(''),[loadError,fail]=useState(false);
 const [item,setItem]=useState(19),[filters,setFilters]=useState(freshFilters),[side,setSide]=useState('back'),[zone,setZone]=useState('back');
 const [purpose,setPurpose]=useState(null),[reason,setReason]=useState('busy'),[popup,setPopup]=useState(''),[undo,setUndo]=useState(null),[notice,noticeSet]=useState(''),[summary,setSummary]=useState(null),[pickCount,countSet]=useState(3);
 const route=useRef([]),pos=useRef(0),toastTimer=useRef(),stored=useRef(null),unreadable=useRef(false);
 useEffect(()=>{
  const init=setTimeout(()=>{
  const d=stamp();setToday(d);setDate(d);
  try{const s=readState(d);set(s);
   if(window.location.hash==='#row'){
     setItem(19);setPage('exercise');route.current=[{page:'library',scroll:0}];
     window.history.replaceState(window.history.state,'',window.location.pathname+window.location.search);
   }else if(window.location.hash==='#videos'){
     setFilters({...freshFilters(),video:true});setPage('catalog');
     route.current=[{page:'library',scroll:0}];
     window.history.replaceState(window.history.state,'',window.location.pathname+window.location.search);
   }else if(s.active)setPage('workout')
  }catch{fail(true);unreadable.current=true;set(initial(d))}
  },0);
  const t=setInterval(()=>setToday(stamp()),30000);
  return ()=>{clearTimeout(init);clearInterval(t);clearTimeout(toastTimer.current)}
 },[]);
 useEffect(()=>{if(!state||state===stored.current||unreadable.current)return;
 const save=()=>{try{localStorage.setItem(storageKey,JSON.stringify(state));stored.current=state;fail(false)}catch{fail(true)}};
 queueMicrotask(save);
 },[state]);
 useEffect(()=>{window.scrollTo({top:pos.current,behavior:'instant'});pos.current=0},[page]);
 if(!state)return <main className="loading"><Brand/><span role="status">Открываем дневник…</span></main>
 const {prefs,plans,history,active,favorite,recent}=state, plan=plans[today]||presets[6];
 const current=active?.items[active.index],ex=get(item);
 const update=patch=>set(s=>({...s,...patch}));
 function toast(msg){clearTimeout(toastTimer.current);noticeSet(msg);toastTimer.current=setTimeout(()=>noticeSet(''),3600)}
 function visit(k){if(k!==page){route.current.push({page,scroll:window.scrollY,purpose});setPage(k)}setPopup('')}
 function reset(k){route.current=[];setPurpose(null);setPopup('');setPage(k);pos.current=0;window.scrollTo(0,0)}
 function go(k){
  if(k==='resume'&&active){begin();return}
  if(k==='plan')setDate(today);
  if(k==='library'){setFilters(freshFilters());setPurpose(null)}
  if(k==='favorites'){setPurpose(null);browse({mode:'fav'});return}
  if(['today','plan','library','progress','profile'].includes(k))reset(k);
  else visit(k);
 }
 function back(){
  setPopup('');const old=route.current.pop()||{page:'today',scroll:0};
  if(old.page==='plan'||page==='swap')setPurpose(null);
  if(page==='swap'&&old.page==='exercise'){
   if(purpose?.from)choose(purpose.from);
   setPurpose(old.purpose||null)
  }
  pos.current=old.scroll;setPage(old.page);
 }
 function pickDay(d){setDate(d);if(page!=='plan')visit('plan')}
 function browse(patch={}){setFilters({...freshFilters(),...patch});visit('catalog')}
 function choose(id){setItem(id);update({recent:[id,...recent.filter(v=>v!==id)].slice(0,40)})}
 function open(id){choose(id);visit('exercise')}
 function openInPlan(id){
  if(date>=today || date===active?.date)setPurpose({type:'add',date});
  open(id)
 }
 function toggle(id){update({favorite:favorite.includes(id)?favorite.filter(v=>v!==id):[id,...favorite]});toast(favorite.includes(id)?'Удалено из избранного':'Добавлено в избранное')}
 function mutate(fn){const draft=structuredClone(active);fn(draft);update({active:draft})}
 function begin(){
  if(!active&&plan.ids.length){setUndo(null);update({active:{...start(plan.ids),date:today,title:plan.title,sport:plan.sport,minutes:plan.minutes}})}
  if(active||plan.ids.length)reset('workout');else pickDay(today)
 }
 function setPlan(d,next){setUndo({d,old:plans[d]||presets[6]});update({plans:{...plans,[d]:next}})}
 function undoPlan(){if(!undo)return;update({plans:{...plans,[undo.d]:undo.old}});setUndo(null);toast('Изменение отменено')}
 function startSwap(id,d=today){
  const ongoing=active?.date===d;
  if(ongoing&&(active.pausedAt!=null||current.id!==id)){reset('workout');return}
  setPurpose({type:'swap',date:d,from:id,live:ongoing});setReason('busy');visit('swap')
 }
 function pain(){if(active)mutate(x=>pause(x));setPopup('pain')}
 function end(){
  const entry=finish(active);set(complete(state));setSummary(entry.id);
  if(numSets(entry))reset('summary');else{reset('today');toast('Занятие без записей закрыто')}
 }
 const destination=purpose?.date||active?.date||today,live=!!active&&active.date===destination;
 const destPlan=plans[destination]||presets[6],list=live?active.items.map(a=>a.id):destPlan.ids;
 const swapping=purpose?.type==='swap';
 const existing=list.includes(item),sibling=list.find(v=>get(v).family===ex.family);
 const canSwap=existing&&(!live||current.id===item&&active.pausedAt==null);
 const canChange=sibling&&!existing&&(!live||current.id===sibling&&active.pausedAt==null);
 const cta=swapping?existing?'Уже в занятии · Назад':'Заменить в этом занятии':existing?live?'К текущей тренировке':'Открыть в плане':canChange?'Изменить вариант в занятии':live?'Добавить в тренировку':destination===today?'Добавить на сегодня':'Добавить на '+format(destination);
 function apply(id){
  if(list.includes(id)){
   if(swapping){back();return}
   if(live)reset('workout');else{setDate(destination);reset('plan')}return
  }
  const from=swapping?purpose.from:canChange?sibling:0;
  if(live){
   if(from){if(active.pausedAt!=null||current.id!==from){reset('workout');return}mutate(s=>replaceExercise(s,id))}
   else mutate(s=>{s.items.push({id,sets:[],done:false})});
   reset('workout');toast(from?'Упражнение заменено':'Добавлено в тренировку');return
  }
  const ids=from?list.map(i=>i===from?id:i):[...list,id];
  const x=get(id);
  const next=!list.length?{title:'Моя тренировка',sport:x.sport,ids,minutes:10}:{...destPlan,ids,minutes:destPlan.minutes+(from?0:8)};
  setPlan(destination,next);setDate(destination);reset('plan');toast(from?'Изменено только это занятие':'Упражнение добавлено')
 }
 const saved=history.find(w=>w.id===summary);
 const showBack=!['today','library','progress','profile'].includes(page)&&(page!=='plan'||route.current.length);
 const liveSets=active?numSets(finish(active)):0;
 const homeProps={state,today,go,open,pickDay,begin,pain,startSwap};
 return <div className="fit">
 <Nav page={page} go={go} prefs={prefs} active={active}/>
 <main className="desk"><div className="inner">
 <div className="mobile-head"><button onClick={()=>go('today')}><Brand/></button><button className="avatar" onClick={()=>go('profile')} aria-label="Открыть профиль">{(prefs.name||'А').slice(0,1).toUpperCase()}</button></div>
 <div className="page-top">{showBack?<button className="return" onClick={page==='workout'?()=>reset('today'):back}><ChevronLeft size={18}/>{page==='workout'?'Сегодня':'Назад'}</button>:<span className="dateline">{format(today,{weekday:'long',day:'numeric',month:'long'})}</span>}
 {!['workout','coach'].includes(page)&&<button className="btn soft coach-link" onClick={()=>go('coach')}><Sparkles size={17}/>Тренер</button>}</div>
 {page!=='workout'&&<h1 className="page-title">{page==='today'&&prefs.name?'Привет, '+prefs.name+'!':pageLabels[page]}</h1>}
 {loadError&&<div className="notebox alert" role="alert">Хранилище браузера недоступно. Изменения останутся только до перезагрузки.</div>}
 {active&&!['workout','today','swap','exercise'].includes(page)&&<button className="live-link" onClick={begin}><Play size={16}/>{active.pausedAt?'На паузе':'В процессе'} · {active.title} · Вернуться</button>}
 {page==='today'&&<><Today {...homeProps} shorten={()=>{countSet(Math.ceil(plan.ids.length/2));setPopup('short')}}/>{undo?.d===today&&!active&&<div className="notebox split undo-home">План изменён <button className="textlink" onClick={undoPlan}>Отменить</button></div>}</>}
 {page==='plan'&&<Plan key={date} {...homeProps} open={openInPlan} date={date} setPlan={setPlan} onBrowse={()=>{setPurpose({type:'add',date});browse({})}} saveTemplate={p=>{update({templates:[p,...state.templates.filter(t=>t.title!==p.title)]});toast('Шаблон сохранён')}} undo={undoPlan} showUndo={undo?.d===date&&active?.date!==date}/>}
 {page==='library'&&<Library {...{browse,filters,side,setSide,zone,setZone,favorites:favorite,recents:recent,onOpen:open}}/>}
 {page==='catalog'&&<Catalog {...{filters,setFilters,prefs,favorites:favorite,recents:recent,toggle,onOpen:open,context:swapping?'Вручную вместо: '+get(purpose.from).display:purpose?'План на '+format(destination):''}}/>}
 {page==='exercise'&&<Exercise {...{id:item,choose,toggle,favorites:favorite,history,select:apply,cta,swap:!swapping&&canSwap?()=>startSwap(item,destination):null}}/>}
 {page==='swap'&&purpose&&<Swap {...{id:purpose.from,reason,setReason,excluded:list,prefs,inspect:open,pick:apply,manual:()=>browse({sport:get(purpose.from).sport}),pain}}/>}
 {page==='workout'&&active&&<Workout {...{session:active,mutate,get,prefs,viewExercise:open,swap:()=>startSwap(current.id,active.date),pain,onFinish:()=>setPopup('end'),history,media}}/>}
 {page==='progress'&&<Progress entries={history} select={id=>{setSummary(id);visit('summary')}}/>}
 {page==='summary'&&saved&&<div className="stack"><SetSummary entry={saved}/><button className="btn" onClick={()=>go('progress')}>Весь прогресс</button></div>}
 {['profile','wellness','coach','nutrition','setup','devices','subscription'].includes(page)&&<><Support {...{page,prefs,update:patch=>update({prefs:{...prefs,...patch}}),navigate:go,back,plans,today,history,active}}/>{page==='profile'&&<p className="meta archive">Athletica · Тестовая версия</p>}</>}
 </div></main>
 {popup==='short'&&<Popup title="Укоротить занятие" close={()=>setPopup('')}><div className="stack"><p>Оставить первые {plural(pickCount)} из {plan.ids.length}. Изменится только сегодняшний план.</p><input type="range" aria-label="Число упражнений" min="1" max={plan.ids.length-1} value={pickCount} onChange={e=>countSet(+e.target.value)}/><div>{plan.ids.slice(0,pickCount).map(id=><p key={id} className="compact-line">{get(id).display}</p>)}</div><button className="btn" onClick={()=>{setPlan(today,{...plan,ids:plan.ids.slice(0,pickCount),minutes:Math.round(plan.minutes*pickCount/plan.ids.length)});setPopup('');toast('План сокращён')}}>Оставить около {Math.round(plan.minutes*pickCount/plan.ids.length)} мин</button></div></Popup>}
 {popup==='pain'&&<Popup title={active?'Тренировка на паузе':'Отметить самочувствие'} close={()=>{if(active)reset('workout');else setPopup('')}}><div className="stack"><p>Остановитесь, если движение вызывает боль. Автоматическая замена отключена. {active?'Записанные подходы сохранены.':''}</p><button className="btn" onClick={()=>{setPurpose(null);reset('wellness')}}>Открыть дневник самочувствия</button>{active&&<button className="btn soft" onClick={()=>setPopup('end')}>Завершить занятие</button>}</div></Popup>}
 {popup==='end'&&active&&<Popup title="Завершить занятие?" close={()=>{reset('workout')}}><div className="stack"><p>{liveSets?'В историю попадут только записи, которые вы сохранили. Подходов: '+liveSets+'.':'Нет сохранённых подходов. Это занятие не появится в истории.'}</p><button className="btn" onClick={end}>{liveSets?'Сохранить и завершить':'Завершить без записи'}</button><button className="btn soft" onClick={()=>reset('workout')}>Вернуться к занятию</button></div></Popup>}
 {notice&&<div role="status" className="toast"><CheckCircle2 size={18}/>{notice}<button aria-label="Закрыть" onClick={()=>noticeSet('')}><X size={17}/></button></div>}
 </div>
}
