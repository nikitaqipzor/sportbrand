"use client";

import { useState, useRef } from "react";
import {
  Activity, Bike, Bookmark, Check, ChevronRight, CircleUserRound,
  Dumbbell, HeartPulse, ListChecks, Pencil, Plus, Settings2, Sparkles,
  Timer, Trash2, Utensils, WalletCards, Watch, Waves, X,
} from "lucide-react";
import "./support.css";
import {nutrients, dailyGoals, checkin, emptyMeal, parseNutrients, putMeal, fmt, totals, foodText, brief, weekCheckins, without, blankDay} from './journal';

const sports = { gym: 'Зал', swim: 'Плавание', bike: 'Велоспорт', ball: 'Баскетбол' };
const sportIcons = { gym: Dumbbell, swim: Waves, bike: Bike, ball: Activity };
const inventory = {
  machine: 'Тренажёры', dumbbell: 'Гантели', barbell: 'Штанга', body: 'Свой вес',
  band: 'Резинки', kettlebell: 'Гири', trx: 'Петли TRX', other: 'Другой инвентарь',
};
const goals = ['Стать сильнее', 'Улучшить выносливость', 'Набрать мышечную массу', 'Тренироваться регулярно', 'Освоить технику'];
const limits = ['Плечи', 'Запястья', 'Спина', 'Тазобедренные суставы', 'Колени', 'Голеностоп'];
const display=fmt;
const dateLabel = d => new Date(d+'T12:00:00').toLocaleDateString('ru-RU',{day:'numeric',month:'short'});
const toggle = (list,item) => list.includes(item) ? list.filter(x => x !== item) : [...list,item];
const choices = list => [...new Set(list)];
const recent = (entries, date) => Object.keys(entries).filter(d=>d<date).sort().reverse().slice(0,6);
const sectionTitle = title => <h2 className="section-title">{title}</h2>;

function LinkRow({icon: Icon, label, hint, action}) {
  return <button type="button" className="sp-link" onClick={action}>
    <Icon aria-hidden="true" size={20} />
    <span>{label}{hint && <small className="meta">{hint}</small>}</span>
    <ChevronRight aria-hidden="true" size={18}/>
  </button>;
}

function Chips({options, value, onChange, icons={}}) {
  return <div className="wrap">{Object.entries(options).map(([id,label])=>{
    const active=value.includes(id), Icon=icons[id];
    return <button key={id} type="button" className={'pill'+(active?' on':'')} aria-pressed={active}
      onClick={()=>onChange(toggle(value,id))}>
      {Icon && <Icon size={16} aria-hidden="true"/>}{!Icon && active && <Check size={15} aria-hidden="true"/>}{label}
    </button>
  })}</div>
}

function Setup({prefs,update,back}) {
  const [stage,setStage] = useState(0);
  const [form,setForm] = useState({goal:prefs.goal||goals[0],sports:prefs.sports||[],limits:prefs.limits||[]});
  const screens = ['Какая цель для вас главная?', 'Какие занятия вам интересны?', 'Что учесть в тренировках?'];
  return <section className="surface stack">
    <div className="split"><span className="label">Настройка профиля</span><span className="meta">{stage+1} из 3</span></div>
    <progress className="sp-meter" max="3" value={stage+1} aria-label="Шаг настройки"/>
    {sectionTitle(screens[stage])}
    {stage===0 && <div className="sp-links">{choices([form.goal,...goals]).map(goal=>
      <button key={goal} type="button" className="sp-goal" aria-pressed={form.goal===goal} onClick={()=>setForm({...form,goal})}>
        {goal}{goal===form.goal?<Check size={19} aria-hidden="true"/>:null}
      </button>)}</div>}
    {stage===1 && <>
      <Chips options={sports} icons={sportIcons} value={form.sports} onChange={v=>setForm({...form,sports:v})}/>
      <p className="meta">Выберите хотя бы один вид спорта. Остальные останутся в библиотеке.</p>
    </>}
    {stage===2 && <>
      <p className="muted">Отметьте зоны, к которым нужно быть внимательнее. Если ограничений нет, оставьте выбор пустым.</p>
      <Chips options={Object.fromEntries(choices([...limits,...form.limits]).map(x=>[x,x]))} value={form.limits} onChange={v=>setForm({...form,limits:v})}/>
      <p className="meta">Это ваши заметки. Приложение не оценивает противопоказания и не меняет план автоматически.</p>
    </>}
    <div className="sp-actions">
      <button className="btn soft" type="button" onClick={()=>stage?setStage(stage-1):back()}>{stage?'Назад':'Отмена'}</button>
      <button className="btn" type="button" disabled={stage===1&&!form.sports.length} onClick={()=>{
        if(stage<2)setStage(stage+1); else {update(form);back()}
      }}>{stage===2?'Сохранить':'Далее'}</button>
    </div>
  </section>;
}

function Profile({prefs,update,navigate}) {
  const [editing,setEditing]=useState(false);
  const [name,setName]=useState(prefs.name||'');
  return <>
    <section className="surface stack">
      <div className="split">
        <div className="row"><span className="sp-avatar">{(prefs.name||'А')[0].toUpperCase()}</span>
          <div>{sectionTitle(prefs.name||'Спортсмен')}<p className="muted">{prefs.goal}</p></div>
        </div>
        <button className="iconbtn" type="button" aria-label="Изменить имя" aria-expanded={editing}
          onClick={()=>{setName(prefs.name||'');setEditing(!editing)}}>{editing?<X/>:<Pencil size={18}/>}</button>
      </div>
      {editing && <form className="sp-actions" onSubmit={e=>{e.preventDefault();if(name.trim()){update({name:name.trim()});setEditing(false)}}}>
        <input className="field" maxLength={30} value={name} aria-label="Имя" onChange={e=>setName(e.target.value)}/>
        <button className="btn" disabled={!name.trim()}>Сохранить</button>
      </form>}
      <div className="wrap">{prefs.sports.map(x=><span className="sp-tag" key={x}>{sports[x]||x}</span>)}</div>
      {prefs.limits.length>0 && <p className="meta">Требуют внимания: {prefs.limits.join(', ')}</p>}
      <button className="btn soft wide" type="button" onClick={()=>navigate('setup')}><Settings2 size={18}/>Настроить профиль</button>
    </section>
    <section className="surface stack">
      {sectionTitle('Мой инвентарь')}
      <Chips options={inventory} value={prefs.gear} onChange={v=>v.length&&update({gear:v})}/>
      <p className="meta">Оставьте хотя бы один вариант для подбора замен.</p>
      <label className="sp-rest"><Timer size={19} aria-hidden="true"/>Отдых между подходами
        <select className="field" aria-label="Отдых между подходами" value={prefs.rest} onChange={e=>update({rest:Number(e.target.value)})}>
          {choices([0,30,45,60,90,120,150,180, prefs.rest]).sort((a,b)=>a-b).map(n=><option key={n} value={n}>{n?n+' с':'Без таймера'}</option>)}
        </select>
      </label>
    </section>
    <section className="surface sp-links">
      <LinkRow icon={Bookmark} label="Избранное" action={()=>navigate('favorites')}/>
      <LinkRow icon={HeartPulse} label="Восстановление" action={()=>navigate('wellness')}/>
      <LinkRow icon={Utensils} label="Питание" action={()=>navigate('nutrition')}/>
      <LinkRow icon={Sparkles} label="Тренер" action={()=>navigate('coach')}/>
      <LinkRow icon={Watch} label="Устройства" action={()=>navigate('devices')}/>
      <LinkRow icon={WalletCards} label="Подписка" action={()=>navigate('subscription')}/>
    </section>
    <p className="meta">Журнал и настройки хранятся в этом браузере на устройстве.</p>
  </>
}

function Rating({title,first,last,value,onChange}){
  return <fieldset className="sp-rating">
    <legend>{title}</legend>
    <div>{[1,2,3,4,5].map(n=><button className={'pill'+(value===n?' on':'')} type="button" key={n} aria-pressed={value===n} onClick={()=>onChange(n)}>{n}</button>)}</div>
    <div className="split meta"><span>{first}</span><span>{last}</span></div>
  </fieldset>
}

function Wellness({prefs,today,update}){
  const records=prefs.checkins||{}, saved=records[today];
  const [form,setForm]=useState(saved||blankDay);
  const [editing,setEditing]=useState(!saved);
  const [error,setError]=useState('');
  const prev=recent(records,today);
  const week=weekCheckins(records,today);
  const [confirm,ask]=useState(false);
  function save(e){
    e.preventDefault();
    try{
     update({checkins:{...records,[today]:checkin(form)}});
     setError('');ask(false);setEditing(false);
    }catch(e){setError(e.message)}
  }
  const summary = entry => <div className="stack">
    <div className="sp-numbers">
      <div><span className="meta">Сон</span><b>{display(entry.sleep)} ч</b></div>
      <div><span className="meta">Энергия</span><b>{entry.energy}/5</b></div>
      <div><span className="meta">Восстановление</span><b>{entry.recovery}/5</b></div>
    </div>
    {entry.note && <p className="muted">{entry.note}</p>}
  </div>;
  return <>
    <section className="surface stack">
      <div className="split">{sectionTitle('Сегодня')}<span className="meta">{dateLabel(today)}</span></div>
      {!editing && saved ? <>
        {summary(saved)}
        {confirm?<div className="notebox stack">Удалить сегодняшнюю запись?
         <div className="wrap"><button className="btn soft" onClick={()=>ask(false)}>Оставить</button>
          <button className="btn ghost danger" onClick={()=>{update({checkins:without(records,today)});setForm(blankDay);ask(false);setEditing(true)}}>Удалить</button>
         </div></div>:<button className="textlink danger" onClick={()=>ask(true)}>Удалить запись</button>}
        <button className="btn soft" onClick={()=>{ask(false);setForm(saved);setEditing(true)}}>Изменить запись</button>
      </> : <form className="stack" onSubmit={save}>
        <label className="sp-item">Сколько часов вы спали?
          <input className="field" inputMode="decimal" placeholder="Например, 7,5" value={form.sleep} onChange={e=>setForm({...form,sleep:e.target.value})}/>
        </label>
        <Rating title="Энергия" first="Мало сил" last="Много сил" value={form.energy} onChange={energy=>setForm({...form,energy})}/>
        <Rating title="Восстановление" first="Есть усталость" last="Полное" value={form.recovery} onChange={recovery=>setForm({...form,recovery})}/>
        <label className="sp-item">Заметка
          <textarea className="field" rows={2} maxLength={320} placeholder="Необязательно" value={form.note} onChange={e=>setForm({...form,note:e.target.value})}/>
        </label>
        {error && <p className="sp-error" role="alert">{error}</p>}
        <div className="sp-actions">{saved && <button type="button" className="btn soft" onClick={()=>{setEditing(false);setError('')}}>Отмена</button>}
          <button className="btn" type="submit">Сохранить</button>
        </div>
      </form>}
    </section>
    {week&&<section className="surface stack">{sectionTitle('Среднее за 7 дней')}
     <p className="meta">Заполнено дней: {week.count} из 7. Пропуски не учитываются.</p>{summary(week)}</section>}
    {prev.length>0 && <section className="surface stack">{sectionTitle('Последние записи')}
      {prev.map(date=><details key={date}><summary>{dateLabel(date)} · сон {display(records[date].sleep)} ч</summary>{summary(records[date])}</details>)}
    </section>}
  </>
}

function NutrientFields({draft,update}){
 return <div className="sp-pair">{nutrients.map(([k,label,unit])=><label key={k} className="sp-item">{label}, {unit}
   <input className="field" inputMode="decimal" value={draft[k]??''} placeholder="—" onChange={e=>update({...draft,[k]:e.target.value})}/>
 </label>)}</div>
}
function Nutrition({prefs,today,update}){
 const log=prefs.food||{},list=log[today]||[],goals=dailyGoals(prefs),values=totals(list);
 const prev=recent(Object.fromEntries(Object.entries(log).filter(([,a])=>a.length)),today);
 const [draft,edit]=useState(emptyMeal),[pending,ask]=useState(null),[goalDraft,setGoals]=useState(null);
 const [err,problem]=useState(''),[errGoal,problemGoal]=useState(''),[notice,say]=useState('');
 const form=useRef(null);
 function save(meals,message){
  update({food:meals.length?{...log,[today]:meals}:without(log,today)});
  edit(emptyMeal);ask(null);problem('');say(message);
 }
 function commit(e){
  e.preventDefault();
  try{save(putMeal(list,draft,Date.now().toString(36)),draft.id?'Изменения сохранены':'Приём пищи добавлен')}
  catch(e){problem(e.message);say('')}
 }
 function saveGoals(e){
  e.preventDefault();
  try{
   const goals=parseNutrients(goalDraft,true);
   update({nutrientGoals:goals,proteinGoal:goals.protein});
   setGoals(null);problemGoal('');say('Цели сохранены')
  }catch(e){problemGoal(e.message)}
 }
 const someGoal=Object.values(goals).some(n=>n!=null);
 return <>
  <section className="surface stack">
   <div className="split wrapline">{sectionTitle('Сегодня · '+dateLabel(today))}<button className="textlink" onClick={()=>{setGoals(goalDraft?null:goals);problemGoal('');say('')}}>{goalDraft?'Закрыть':someGoal?'Изменить цели':'Задать цели'}</button></div>
   {goalDraft?<form className="stack" onSubmit={saveGoals}>
    <p className="meta">Ваши цели на день. Оставьте поле пустым, чтобы убрать цель.</p>
    <NutrientFields draft={goalDraft} update={setGoals}/>
    {errGoal&&<p className="sp-error" role="alert">{errGoal}</p>}
    <div className="sp-actions"><button type="button" className="btn soft" onClick={()=>setGoals(null)}>Отмена</button><button className="btn">Сохранить цели</button></div>
   </form>:<>
    <div className="sp-macros">{nutrients.map(([k,label,unit])=>{
     const {value,missing}=values[k],goal=goals[k];
     return <div className={'sp-macro sp-'+k} key={k}>
      <span>{label}</span><strong>{value===null?'—':fmt(value)+' '+unit+(missing?'*':'')}</strong>
      {goal!=null&&<><small>из {fmt(goal)} {unit}</small>{value!==null&&<progress className="sp-meter" aria-label={label} max={goal} value={Math.min(goal,value)}/>}</>}
     </div>
    })}</div>
    {Object.values(values).some(v=>v.value!==null&&v.missing>0)&&<p className="meta">* Сумма по заполненным полям. В части блюд значение отсутствует.</p>}
    {!list.length&&<p className="meta">Запишите блюдо ниже. Прочерк означает, что данных пока нет.</p>}
   </>}
   {notice&&<p className="notebox" role="status">{notice}</p>}
  </section>
  <section className="surface stack">
   <form ref={form} className="stack" onSubmit={commit}>
    {sectionTitle(draft.id?'Изменить запись':'Добавить приём пищи')}
    <label className="sp-item">Блюдо или приём пищи
     <input className="field" maxLength={60} placeholder="Например, омлет с сыром" value={draft.name} onChange={e=>edit({...draft,name:e.target.value})}/>
    </label>
    <NutrientFields draft={draft} update={edit}/>
    <p className="meta">Укажите значения за всю порцию. Достаточно одного показателя.</p>
    {err&&<p className="sp-error" role="alert">{err}</p>}
    <div className="sp-actions">{draft.id&&<button className="btn soft" type="button" onClick={()=>{edit(emptyMeal);problem('')}}>Отмена</button>}
     <button className="btn">{draft.id?'Сохранить изменения':<><Plus size={18}/>Добавить</>}</button></div>
   </form>
   {list.length>0&&<div className="sp-links">{list.map(m=><div className="sp-meal" key={m.id}>
    <div><b>{m.name}</b><p className="meta">{foodText([m])}</p></div>
    {pending===m.id?<><button className="btn soft" onClick={()=>save(list.filter(x=>x.id!==m.id),'Запись удалена')}>Удалить</button>
      <button className="iconbtn" aria-label="Отмена удаления" onClick={()=>ask(null)}><X size={18}/></button></>:
    <><button className="iconbtn" aria-label={'Изменить: '+m.name} onClick={()=>{ask(null);problem('');say('');edit({...m});form.current?.scrollIntoView({block:'center'})}}><Pencil size={17}/></button>
      <button className="iconbtn" aria-label={'Удалить: '+m.name} onClick={()=>ask(m.id)}><Trash2 size={18}/></button></>}
   </div>)}</div>}
  </section>
  {prev.length>0&&<section className="surface stack">{sectionTitle('Последние дни')}
   {prev.map(date=><details key={date}><summary>{dateLabel(date)} · {foodText(log[date])}</summary>
    {log[date].map(m=><p className="muted" key={m.id}>{m.name} · {foodText([m])}</p>)}
   </details>)}<p className="meta">* Учтены только заполненные поля.</p>
  </section>}
 </>
}


function Coach({prefs,plans,today,history,navigate,active}){
  const [which,setWhich]=useState(0);
  const questions=brief({prefs,plans,today,history,active});
  const [,answer,label,to]=questions[which];
  return <>
    <section className="surface stack">
      <div className="row"><Sparkles size={20}/>{sectionTitle('Обзор дневника')}</div>
      <p className="muted">Цель: {prefs.goal.toLocaleLowerCase('ru-RU')}.</p>
      {prefs.limits?.length>0&&<p className="meta">Вы отметили: {prefs.limits.join(', ')}. Эти заметки не меняют план автоматически.</p>}
      <div className="wrap">{questions.map(([q],i)=><button key={q} className={'pill'+(which===i?' on':'')} aria-pressed={which===i} onClick={()=>setWhich(i)}>{q}</button>)}</div>
      <p className="notebox" aria-live="polite">{answer}</p>
      <button className="btn wide" onClick={()=>navigate(to)}>{label}</button>
      <p className="meta">Ответы составлены по записям на этом устройстве. Онлайн-чат с ИИ пока не подключён.</p>
    </section>
    <section className="surface sp-links">
      <LinkRow icon={ListChecks} label="Подобрать упражнение" action={()=>navigate('library')}/>
      <LinkRow icon={CircleUserRound} label="Мои цели и ограничения" action={()=>navigate('setup')}/>
    </section>
  </>
}

function Info({page,navigate}) {
  const devices=page==='devices', Icon=devices?Watch:WalletCards;
  return <section className="surface stack">
    <span className="sp-avatar"><Icon size={24}/></span>
    {sectionTitle(devices?'Нет подключённых устройств':'Свободный доступ')}
    <p className="muted">{devices?'Синхронизация с часами и датчиками пока недоступна. Сон, энергию и восстановление можно отмечать вручную.':'Все разделы этой версии доступны без оплаты. Подключение подписки и автоматические списания не предусмотрены.'}</p>
    <button className="btn soft" onClick={()=>navigate(devices?'wellness':'profile')}>{devices?'Отметить самочувствие':'К профилю'}</button>
  </section>
}

export default function Support({page,prefs,update,navigate,back,plans={},today,history=[],active}){
  const Screen=({profile:Profile,coach:Coach,wellness:Wellness,nutrition:Nutrition,setup:Setup,devices:Info,subscription:Info})[page];
  return <div className="support stack">{Screen && <Screen key={page+today} {...{page,prefs,update,navigate,back,plans,today,history,active}}/>}</div>
}
