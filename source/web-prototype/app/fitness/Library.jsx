import {videoIDs,recordedIDs} from "./recordings.mjs";
import {hasScene} from "./poses.mjs";
import {CustomExercises,Trend} from './CustomExercises';
import {useState,useMemo} from 'react';
import {Search, X, SlidersHorizontal, Bookmark, Clock3, LibraryBig, Check, ChevronRight, Repeat2, HeartPulse, Clock4, Layers, Frown, CircleMinus, Flame, Play} from 'lucide-react';
import {Motion,Instructions,guided,guidedIDs,detailed} from './Motion';
import {Anatomy,Art,Item,SportIcon,Book} from './Elements';
import {get, search, sections, alternatives, sportNames, gearNames, zoneNames, plural, freshFilters, setText, format} from './model';

const groups=Object.entries(zoneNames);
const gyms=['machine','dumbbell','band','body'];
const sports=Object.entries(sportNames).filter(([k])=>k!=='mixed');
export function Library({state,update,browse,side,setSide,zone,setZone,favorites,recents,onOpen}){
 function pick(k){setZone(k);if(k==='back'||k==='glutes')setSide('back');if(k==='chest'||k==='abs')setSide('front')}
 const count=search({zone,sport:'gym'}).length;
 const [query,setQuery]=useState('');
 return <div className="stack">
 <div className="library-top"><form className="searchbox" onSubmit={e=>{e.preventDefault();browse({q:query})}}><Search/><input aria-label="Поиск по всей библиотеке" placeholder="Спина, гантели или кроль" value={query} onChange={e=>setQuery(e.target.value)}/><button className="btn" type="submit">Найти</button></form><button className="btn soft" onClick={()=>browse({})}><LibraryBig/>Весь каталог · {search().length}</button></div>
 <div className="twin library-twin">
 <section className="surface anatomy stack">
 <div className="split"><h2 className="section-title">Карта мышц</h2><div className="switch">{[['front','Спереди'],['back','Сзади']].map(([s,t])=><button key={s} aria-pressed={s===side} onClick={()=>{setSide(s);if((s==='front'&&['back','glutes'].includes(zone))||(s==='back'&&['chest','abs'].includes(zone)))setZone(s==='back'?'back':'chest')}}>{t}</button>)}</div></div>
 <div className="atlas"><Anatomy side={side} selected={zone} onPick={pick}/><div className="zones">{groups.map(([k,v])=><button key={k} aria-pressed={zone===k} onClick={()=>pick(k)}>{v}{k===zone&&<Check size={16}/>}</button>)}</div></div>
 <button className="btn wide" onClick={()=>browse({zone,sport:'gym'})}>{zoneNames[zone]} · {plural(count)}</button></section>
 <div className="stack"><section className="surface stack"><h2 className="section-title">Моя библиотека</h2>{state&&<CustomExercises {...{state,update,onOpen}}/>}<button className="film-banner" onClick={()=>browse({video:true})}><span><Play size={20} fill="currentColor"/></span><span><b>С видео · {guidedIDs.length}</b><small>Короткие схемы и разборы</small></span><ChevronRight size={18}/></button><div className="wrap"><button className="pill" onClick={()=>browse({mode:'fav'})}><Bookmark size={17}/> Избранное · {favorites.length}</button><button className="pill" onClick={()=>browse({mode:'recent'})}><Clock3 size={17}/>Недавние · {recents.length}</button></div>{recents.length>0&&<Item id={recents[0]} sub="Последний просмотр" onOpen={onOpen}/>}</section>
 <section className="surface stack"><h2 className="section-title">Вид спорта</h2><div className="sportgrid">{sports.map(([key,name])=><button key={key} onClick={()=>browse({sport:key})}><SportIcon sport={key} size={23}/><b>{name}</b><small>{search({sport:key}).length}</small></button>)}</div></section>
 <section className="surface stack"><h2 className="section-title">Инвентарь</h2><div className="wrap">{gyms.map(k=><button className="pill" key={k} onClick={()=>browse({gear:k,sport:'gym'})}>{gearNames[k]}</button>)}</div></section></div>
 </div></div>
}

function Select({label,options,onChange,value,all='Все'}){
 return <label className="option"><span>{label}</span><select className="field" value={value||''} onChange={e=>onChange(e.target.value)}><option value="">{all}</option>{Object.entries(options).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
}
export function Catalog({filters:f,setFilters,prefs,favorites,recents,toggle,onOpen,context}){
 const update=delta=>setFilters({...f,limit:24,...delta});
 const ids=useMemo(()=>search({...f,ids:f.mode==='fav'?favorites:f.mode==='recent'?recents:null}).filter(i=>!f.recorded||(f.recorded==="video"?videoIDs:recordedIDs).includes(i)).filter(i=>!f.model||hasScene(i)).filter(i=>!f.video||guided(i)).filter(i=>!f.own||get(i).sport!=='gym'||prefs.gear.includes(get(i).gear)),[f,prefs.gear,favorites,recents]);
 const rows=useMemo(()=>{const map=new Map();for(const id of ids){const key=f.mode==='all'&&!f.recorded&&!f.model&&!f.video?get(id).family:id;if(!map.has(key))map.set(key,[]);map.get(key).push(id)}return Array.from(map.values())},[ids,f.mode,f.video,f.model,f.recorded]);
 const selectSport=s=>update({sport:s,zone:'',gear:'',section:0,own:false});
 const chips={zone:zoneNames[f.zone],gear:gearNames[f.gear],level:f.level,section:sections[f.section],own:f.own?'Мой инвентарь':''};
 const active=Object.entries(chips).filter(([,v])=>v);
 const availableSections=Object.fromEntries(sections.map((name,i)=>[i,name]).filter(([k])=>k&&(!f.sport||(k<29?'gym':k<31?'swim':k<33?'ball':'bike')===f.sport)));
 return <div className="stack">
 {context&&<div className="notebox">{context}</div>}
 <div className="library-top"><label className="searchbox"><Search/><input type="text" value={f.q} onChange={e=>update({q:e.target.value})} placeholder="Название, мышца или инвентарь" aria-label="Поиск упражнений"/>{f.q&&<button className="iconbtn" aria-label="Очистить поиск" onClick={()=>update({q:''})}><X/></button>}</label>
 <button className={'btn '+(f.expanded?'':'soft')} aria-expanded={!!f.expanded} onClick={()=>update({expanded:!f.expanded})}><SlidersHorizontal size={18}/> Фильтры {active.length||''}</button></div>
 <div className="wrap"><button className={'pill '+(f.video?'on':'')} aria-pressed={!!f.video} onClick={()=>update({video:!f.video})}><Play size={15}/>С видео</button><button className={'pill '+(f.model?'on':'')} aria-pressed={!!f.model} onClick={()=>update({model:!f.model})}>3D</button><button className={'pill '+(f.recorded===true?'on':'')} aria-pressed={f.recorded===true} onClick={()=>update({recorded:f.recorded!==true})}>OptiTrack · {recordedIDs.length}</button><button className={"pill "+(f.recorded==="video"?"on":"")} aria-pressed={f.recorded==="video"} onClick={()=>update({recorded:f.recorded==="video"?false:"video"})}>Захват по видео · {videoIDs.length}</button>{[['','Все виды'],...sports].map(([k,v])=><button key={k} className={'pill '+(f.sport===k?'on':'')} onClick={()=>selectSport(k)}>{v}</button>)}</div>
 {f.expanded&&<section className="surface stack"><div className="formgrid">
 {(!f.sport||f.sport==='gym')&&<><Select label="Мышцы" value={f.zone} options={zoneNames} onChange={v=>update({zone:v})}/><Select label="Инвентарь" value={f.gear} options={gearNames} onChange={v=>update({gear:v})}/></>}
 <Select label="Уровень" value={f.level} options={{'Начальный':'Начальный','Средний':'Средний','Продвинутый':'Продвинутый'}} onChange={v=>update({level:v})}/>
 <Select label="Раздел" value={f.section} options={availableSections} onChange={v=>update({section:+v})}/></div>
 {(!f.sport||f.sport==='gym')&&<label className="row"><input type="checkbox" checked={f.own} onChange={e=>update({own:e.target.checked})}/> Только мой инвентарь</label>}
 <div className="split"><button className="btn ghost" onClick={()=>setFilters(freshFilters())}>Сбросить</button><button className="btn" onClick={()=>update({expanded:false})}>Показать · {ids.length}</button></div></section>}
 {active.length>0&&!f.expanded&&<div className="wrap">{active.map(([k,v])=><button key={k} className="pill tint" onClick={()=>update({[k]:freshFilters()[k]})}>{v}<X size={15}/></button>)}<button className="textlink" onClick={()=>setFilters(freshFilters())}>Сбросить</button></div>}
 <div className="split wrapline"><div className="switch">{[['all','Все'],['fav','Избранное'],['recent','Недавние']].map(([k,v])=><button key={k} aria-pressed={f.mode===k} onClick={()=>update({mode:k})}>{v}</button>)}</div><span className="meta" role="status">Найдено: {ids.length}</span></div>
 {rows.length?<div className="catalog-list">{rows.slice(0,f.limit).map(group=>{
 const id=group[0],ex=get(id),several=group.length>1;
 const sub=[videoIDs.includes(id)?'Захват по видео':recordedIDs.includes(id)?'OptiTrack':hasScene(id)?'3D':group.some(guided)?'Видео':null,several?plural(group.length,['вариант','варианта','вариантов']):ex.level,ex.sport==='gym'?gearNames[ex.gear]:sportNames[ex.sport]].filter(Boolean).join(' · ');
 return <Item key={id} id={id} heading={several?ex.title:ex.display} sub={sub} onOpen={onOpen}>{several?<button className="iconbtn" aria-label={'Выбрать вариант: '+ex.title} onClick={()=>onOpen(id)}><Layers size={20}/></button>:<Book id={id} favorites={favorites} toggle={toggle}/>}</Item>
 })}</div>:<div className="surface stack"><h2 className="section-title">{f.mode==='fav'&&!favorites.length?'Сохраните первое упражнение':f.mode==='recent'&&!recents.length?'Здесь появятся просмотренные упражнения':'Ничего не найдено'}</h2><p className="muted">{f.mode==='fav'?'В карточке нажмите значок закладки рядом с названием.':'Снимите фильтры или попробуйте поиск «тяга».'}</p><button className="btn soft" onClick={()=>setFilters(freshFilters())}>Весь каталог</button></div>}
 {rows.length>f.limit&&<button className="btn soft wide" onClick={()=>setFilters({...f,limit:f.limit+24})}>Показать ещё</button>}
 </div>
}

export function Exercise({id,prefs,update,choose,toggle,favorites,history,select,cta,swap}){
 const ex=get(id),side=ex.zones.some(z=>z==='back'||z==='glutes')?'back':'front';
 const attempts=history.flatMap(w=>w.items.filter(x=>x.id===id&&x.sets.length).map(x=>({date:w.date,sets:x.sets})));
 const best=Math.max(0,...attempts.flatMap(x=>x.sets.map(v=>v.weight||0)));
 const [panel,setPanel]=useState('tech');
 const excluded=prefs?.excluded||[],hidden=excluded.includes(id);
 const hasImage=[15,16,17,19,20,21,22,23,24,25,26,27,28,29,32,35].includes(id);
 return <div className="twin detail-grid"><div className="stack">
 <div className="surface stack"><div className="split"><span className="label">{sportNames[ex.sport]} · {ex.level}</span><Book {...{id,toggle,favorites}}/></div>
 <h2 className="detail-name">{ex.title}</h2>
 {guided(id)?<Motion key={id} id={id} name={ex.display}/>:hasImage?<div className="bigart">{id===16?<img src="/exercise-lat-pulldown.png" alt="Фазы тяги нейтральным хватом"/>:<Art id={id}/>}</div>:ex.zones.length?<div className="anatomy-sample"><Anatomy selected={ex.zones} side={side}/><div><span className="label">Зоны нагрузки</span><h3>{ex.zones.map(k=>zoneNames[k]).join(', ')}</h3></div></div>:<div className="subhero"><SportIcon sport={ex.sport} size={42}/><b>{ex.id>=10000?"Своё упражнение":sections[ex.sec]}</b></div>}
 {id!==19&&guided(id)&&hasImage&&<details className="disclose"><summary>Посмотреть иллюстрацию</summary>
 <div className="bigart">{id===16?<img src="/exercise-lat-pulldown.png" alt="Фазы тяги нейтральным хватом"/>:<Art id={id}/>}</div></details>}
 {guided(id)&&!detailed(id)&&ex.zones.length>0&&<details className="disclose"><summary>Зоны нагрузки</summary><div className="anatomy-sample"><Anatomy selected={ex.zones} side={side}/><span>{ex.zones.map(k=>zoneNames[k]).join(", ")}</span></div></details>}
 {ex.variants.length>1&&<div className="stack"><h3>Вариант выполнения</h3><div className="wrap">{ex.variants.map(v=><button key={v} className={'pill '+(v===id?'on':'')} aria-pressed={v===id} onClick={()=>choose(v)}>{get(v).variant}{guided(v)&&<Play size={14} aria-label="Есть видео"/>}</button>)}</div></div>}
 <div className="mini-data"><div><span className="label">Инвентарь</span><b>{ex.eq}</b></div><div><span className="label">Ориентир</span><b>{ex.vol}</b></div></div>
 </div></div>
 <div className="stack"><div className="surface stack">
 <div className="switch"><button aria-pressed={panel==='tech'} onClick={()=>setPanel('tech')}>Техника</button><button aria-pressed={panel==='history'} onClick={()=>setPanel('history')}>Мои результаты</button></div>
 {panel==='tech'?<>
 <div><span className="label">Основная нагрузка</span><p>{ex.target}</p></div>
 {detailed(id)?<Instructions id={id}/>:<div><h3>{ex.id>=10000?"Мои заметки":"Подсказка из справочника"}</h3><ol className="tips">{ex.tech.replace(/\.$/,'').split(/;\s*/).map((s,i)=><li key={i}>{s.charAt(0).toUpperCase()+s.slice(1)}.</li>)}</ol></div>}
 <details className="disclose"><summary>В справочнике</summary><b>{ex.name}</b>{detailed(id)&&<p>{ex.tech}</p>}<p className="muted">{ex.id>=10000?"Своё упражнение":sections[ex.sec]} · № {id}</p></details>
 </>:attempts.length?<><Trend attempts={attempts}/>{best>0&&<div className="notebox">Лучший вес · {best} кг</div>}{attempts.map((a,i)=><div className="stack" key={i}><b>{format(a.date,{day:'numeric',month:'long',year:'numeric'})}</b><p>{a.sets.map(setText).join(' / ')}</p></div>)}</>:<div className="notebox">Запишите подход и завершите тренировку. Здесь появятся результаты именно этого варианта.</div>}
 <button className="btn wide" onClick={()=>select(id)}>{cta}</button>
 {prefs&&update&&<button className="textlink" aria-pressed={hidden} onClick={()=>update({prefs:{...prefs,excluded:hidden?excluded.filter(x=>x!==id):[...excluded,id]}})}>{hidden?"Вернуть в подбор программы":"Исключить из будущих программ"}</button>}
 {swap&&<button className="btn soft wide" onClick={swap}><Repeat2 size={19}/>Заменить упражнение</button>}</div></div></div>
}

const causes={busy:['Тренажёр занят',Clock4],equipment:['Нет инвентаря',CircleMinus],hard:['Слишком сложно',Flame],dislike:['Не нравится',Frown]};
export function Swap({id,reason,setReason,excluded,prefs,inspect,pick,manual,pain}){
 const x=get(id),ids=prefs.painNow||prefs.limits?.length?[]:alternatives(id,reason,[...excluded,...(prefs.excluded||[])]).filter(k=>get(k).sport!=='gym'||prefs.gear.includes(get(k).gear)).slice(0,4);
 return <div className="twin"><section className="surface stack"><span className="label">Сейчас в плане</span><div className="row"><div className="square"><Art id={id}/></div><h3>{x.display}</h3></div>
 <h2 className="section-title">Почему меняем?</h2><div className="causes">{Object.entries(causes).map(([k,[t,I]])=><button className={reason===k?'chosen':''} aria-pressed={reason===k} key={k} onClick={()=>setReason(k)}><I size={20}/>{t}{reason===k&&<Check size={18}/>}</button>)}</div>
 <button className="btn ghost danger" onClick={pain}><HeartPulse/>Есть боль</button></section>
 <section className="surface stack"><h2 className="section-title">Варианты на замену</h2><p className="muted">{ids.length?reason==='hard'?'Тот же тип движения, уровень не выше текущего.':'Похожее движение с учётом инвентаря из профиля.':prefs.painNow||prefs.limits?.length?'При отмеченных ограничениях автоматический подбор отключён.':'Подходящих пар с выбранным инвентарём нет. Можно выбрать упражнение самостоятельно.'}</p>
 <div>{ids.map(k=><Item key={k} id={k} onOpen={inspect} sub={get(k).eq+' · '+get(k).level}><button className="pill tint" onClick={()=>pick(k)}>Выбрать</button></Item>)}</div>
 <button className="btn soft" onClick={manual}><Search size={19}/>Выбрать вручную</button>
 <div className="notebox">Только для этого занятия. Записанные подходы сохранятся, вес нужно будет указать заново.</div>
 </section></div>
}

