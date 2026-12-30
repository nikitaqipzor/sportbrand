'use client';
import React, {useState,useRef} from 'react';
import {ArrowLeft,ArrowRight,Check,CalendarDays,ChevronDown,RotateCcw,Search,X} from 'lucide-react';
import {all,get,search,sportNames,gearNames,zoneNames,format,plural,exampleWeek} from './model';
import {sessions} from './diaryData';
import {defaults,levels,goals,splits,generate,applyProgram,missedDay,reschedule,plus} from './program.js';
import './program.css';

const steps=['Знакомство','Цели','Расписание','Инвентарь','Предпочтения','Программа'];
const weekdays=['Пн','Вт','Ср','Чт','Пт','Сб','Вс'];
const limits=['Плечи','Запястья','Спина','Тазобедренные суставы','Колени','Голеностоп'];
const labels=values=>Object.fromEntries(values.map(x=>[x,x]));
const toggle=(list,id)=>list.includes(id)?list.filter(x=>x!==id):[...list,id];
const dayText=d=>format(d,{weekday:'short',day:'numeric',month:'short'});
const numberInputs=[
  ['age','Возраст, лет',1,120],['height','Рост, см',40,260],
  ['weight','Вес, кг',1,600],['experience','Стаж, лет',0,100]
];

function Choices({label,items,value,onChange,multi=false,numbers=false}) {
  return <fieldset className="pg-group"><legend>{label}</legend>
    <div className="wrap">{Object.entries(items).map(([key,text])=>{
      const id=numbers?Number(key):key;
      const active=multi?value.includes(id):value===id;
      return <button key={key} className={'pill'+(active?' on':'')} aria-pressed={active}
        onClick={()=>onChange(multi?toggle(value,id):id)}>{active&&multi&&<Check size={14}/>}{text}</button>;
    })}</div>
  </fieldset>;
}

function ExerciseChoices({form,patch}){
  const [q,query]=useState('');
  function pick(id,key){
    const other=key==='preferred'?'excluded':'preferred';
    patch({[key]:toggle(form[key],id),[other]:form[other].filter(x=>x!==id)});
  }
  const results=q.trim()?search({q}).slice(0,6):[];
  return <div className="stack">
    <label className="pg-search"><Search size={18}/><input className="field" type="search" value={q} placeholder="Название или номер упражнения" aria-label="Найти упражнение" onChange={e=>query(e.target.value)}/></label>
    {q.trim()&&!results.length&&<p className="meta">Совпадений нет. Попробуйте другое название.</p>}
    {results.map(id=><div key={id} className="pg-item">
      <strong>{get(id).display}</strong>
      <div className="wrap">{['preferred','excluded'].map((key,i)=><button key={key}
        className={'pill'+(form[key].includes(id)?' on':'')} aria-pressed={form[key].includes(id)} onClick={()=>pick(id,key)}>{i?'Исключить':'В приоритет'}</button>)}</div>
    </div>)}
    {['preferred','excluded'].map((key,i)=>form[key].length>0&&<div key={key}>
      <h3>{i?'Исключено':'В приоритете'}</h3>
      <div className="wrap">{form[key].map(id=><button key={id} className="pill" onClick={()=>pick(id,key)}>{get(id)?.display||id}<X size={14}/></button>)}</div>
    </div>)}
  </div>;
}

function Overview({state,today,update,edit,go}) {
  const {start,end,weeks,autoExtend}=state.program;
  const [to,move]=useState(today);
  const missed=missedDay(state,today);
  const patch=missed&&reschedule(state,missed,to,today);
  return <section className="surface stack pg">
    <div className="pg-banner"><CalendarDays/><div><h2 className="section-title">{state.prefs.goal}</h2>
      <p>{format(start)} — {format(end)} · {weeks} нед.</p></div></div>
    <p>{state.prefs.days.map(x=>weekdays[x]).join(' · ')} · до {state.prefs.minutes} мин</p>
    <p className="muted">{autoExtend?'После окончания программа продолжится с учётом дневника.':'Автопродление выключено.'}</p>
    {missed&&<div className="pg-panel stack"><h3>Пропуск · {dayText(missed)}</h3>
      <p>{state.plans[missed].title}</p>
      <label>Свободная дата<input className="field" type="date" min={today} value={to} onChange={e=>move(e.target.value)}/></label>
      {!patch&&<p className="meta">Выберите свободный день начиная с сегодняшнего.</p>}
      <button className="btn soft" disabled={!patch} onClick={()=>{update(patch);go('plan')}}>Перенести занятие</button>
    </div>}
    <button className="btn" onClick={edit}>Изменить программу <ArrowRight/></button>
    <button className="btn soft" onClick={()=>go('plan')}>К календарю</button>
  </section>;
}

function Preview({result,form,state,replace,setReplace,regen}){
  if(result.error)return <div className="pg-panel" role="alert">{result.error}</div>;
  const {program}=result;
  const effective=applyProgram(state,result,replace).plans;
  const clashes=Object.entries(state.plans).filter(([date,w])=>date>=program.start&&date<=program.end&&w.ids.length&&date!==state.active?.date&&!state.history.some(x=>x.date===date));
  const samples=Array.from({length:form.weeks},(_,index)=>Object.entries(effective)
    .filter(([date])=>date>=plus(program.start,index*7)&&date<plus(program.start,(index+1)*7))
    .sort(([a],[b])=>a.localeCompare(b))
    .flatMap(([date,w])=>sessions(w).map((plan,i)=>[date,plan,i])));
  const total=samples.reduce((n,week)=>n+week.length,0);
  return <>
    <div className="pg-banner"><CalendarDays/><div><h2 className="section-title">{form.goal}</h2>
      <p>{format(program.start)} — {format(program.end)} · {total} зан. в календаре</p></div></div>
    {clashes.length>0&&<div className="pg-panel stack">
      <label className="pg-check"><input type="checkbox" checked={replace} onChange={e=>setReplace(e.target.checked)}/>
        Заменить основные занятия в периоде программы ({clashes.length})</label>
      <p className="meta">{replace?'Новая программа заменит расписание, включая дни отдыха.':'Существующие занятия сохранятся. Новые добавятся в свободные дни.'} История, активная тренировка и дополнительные занятия сохранятся.</p>
    </div>}
    <p className="muted">Первые три недели постепенно растут целевые повторы или время. На каждой четвёртой неделе меньше подходов. Нагрузка ориентировочная, проверьте её перед началом.</p>
    {samples.map((entries,index)=><details className="pg-week" key={index} open={index===0}>
      <summary>Неделя {index+1} · {(index+1)%4?'Рабочая':'Облегчённая'}<ChevronDown size={18}/></summary>
      {entries.length===0&&<p className="meta">Нет запланированных занятий.</p>}
      {entries.map(([date,w,i])=><details className="pg-day" key={date+'-'+i}>
        <summary><span>{dayText(date)} · {w.title}{i>0?' · дополнительно':''}<small>{plural(w.ids.length)} · {w.minutes} мин</small></span><ChevronDown size={18}/></summary>
        {w.ids.map(id=>{
          const t=w.targets?.[id], exercise=get(id);
          return <div className="pg-detail" key={id}>{exercise?.display||id}
            {exercise?.eq&&<small className="pg-equipment">{exercise.eq}</small>}
            {t&&<small>{t.reason} · {t.sets} × {t.reps ? t.reps+' повт.' : [t.meters&&t.meters+' м',t.seconds&&t.seconds+' с'].filter(Boolean).join(' / ')}{t.weight?' · '+t.weight+' кг':''}{t.rest?' · отдых '+t.rest+' с':''}</small>}</div>;
        })}
        {[w.warmup,w.cooldown].filter(x=>x&&x!=='По плану').map(x=><small key={x}>{x}</small>)}
      </details>)}
    </details>)}
    <button className="btn soft" onClick={regen}><RotateCcw/>Изменить условия</button>
  </>;
}

export default function Program({state,update,today,go}) {
  const {prefs,programDraft}=state;
  const [editing,edit]=useState(!state.program||!!programDraft);
  // Approval belongs to this preview only. A new draft, calendar or day
  // changes which workouts would be replaced.
  const [approval,setApproval]=useState(null);
  const replace=approval?.state===state&&approval.today===today;
  const setReplace=allowed=>setApproval(allowed?{state,today}:null);
  const header=useRef(null);
  const step=programDraft?.step??0;
  const form=programDraft?.form??defaults(prefs);
  const first=prefs.onboarded===false;
  const emptyCalendar=first&&!state.program&&!state.active&&!state.history.length&&!Object.keys(state.plans).length;
  const offerDemo=emptyCalendar&&step===0&&!form.painNow&&!form.limits.length;
  const skip=(withExample=false)=>{
    // A blank diary defers the first programme. Do not carry the demo's
    // all-sports inventory into that later visit to the wizard.
    const deferred=emptyCalendar&&!withExample;
    update({
      ...(withExample&&offerDemo?{plans:exampleWeek(today)}:{}),
      prefs:{...prefs,...(deferred?{...defaults(prefs),programDeferred:true}:{}),onboarded:true},
      programDraft:null
    });
    go('today');
  };
  const patch=(delta,extra={})=>update({programDraft:{...programDraft,...extra,step,form:{...form,...delta}}});
  const changePlace=place=>{
    if(place===form.place)return;
    // Only the untouched gym starter kit is a suggestion. Keep choices made
    // in this draft, even after a reload, and respect existing profiles.
    const fresh=(emptyCalendar||prefs.programDeferred===true)&&!programDraft?.gearPicked;
    const starter=defaults({onboarded:false}).gear;
    const switchHome=fresh&&place==='home'&&form.gear.join()===starter.join();
    const switchBack=fresh&&place==='gym'&&programDraft?.usedHomeDefault;
    const gear=switchHome?['body']:switchBack?starter:
      place==='home'?form.gear.filter(x=>x!=='machine'):form.gear;
    patch({place,gear},{usedHomeDefault:switchHome});
  };
  const jump=n=>{
    update({programDraft:{...programDraft,step:n,form}});
    header.current?.focus();
    window.scrollTo({top:0,behavior:'instant'});
  };
  const end=step===steps.length-1;
  const profile={...prefs,...form,name:form.name.trim(),onboarded:true};
  delete profile.programDeferred;
  for(const [key] of numberInputs) profile[key]=form[key]===''?'':Number(String(form[key]).replace(',','.'));
  const result=end?generate(profile,today,all,state.history):null;
  const save=(includePlan)=>{
    const plans=includePlan?applyProgram(state,result,replace):state.program?{program:{...state.program,autoExtend:false}}:{};
    update({...plans,prefs:profile,programDraft:null});
    go(includePlan?'plan':'profile');
  };
  const field=(key,label,items,multi=false,numbers=false)=><Choices label={label} items={items} value={form[key]} onChange={v=>patch({[key]:v},key==='gear'?{gearPicked:true}:{})} multi={multi} numbers={numbers}/>;
  let error='';
  if(step===0){
    for (const [key,label,min,max] of numberInputs) {
      const v=profile[key];
      if(v!==''&&(!Number.isFinite(v)||v<min||v>max||(key==='age'&&!Number.isInteger(v))))error=label+' — укажите значение от '+min+' до '+max+'.';
    }
    if(profile.age&&profile.experience>profile.age)error='Стаж не может быть больше возраста.';
  }
  if(step===1&&!form.sports.length)error='Выберите хотя бы один вид спорта.';
  if(step===2&&!form.days.length)error='Выберите хотя бы один день.';
  if(step===3&&form.sports.includes('gym')&&!form.gear.length)error='Укажите доступный инвентарь.';
  if(!editing)return <Overview {...{state,today,update,go}} edit={()=>edit(true)}/>;
  return <section className="surface stack pg">
    <div className="split"><span className="label">{steps[step]}</span><span className="meta">{step+1} из {steps.length}</span></div>
    <progress className="pg-progress" max={steps.length} value={step+1} aria-label="Настройка программы"/>
    <h2 className="section-title" ref={header} tabIndex={-1}>{['Расскажите о себе','К чему стремитесь?','Ваш ритм недели','Где вы тренируетесь?','Что учесть при подборе?','Проверьте расписание'][step]}</h2>
    {step===0&&<>
      <p className="muted">Соберём программу под ваши цели, время и инвентарь. Все поля на этом шаге можно пропустить.</p>
      <label>Имя<input className="field" maxLength={48} autoComplete="given-name" placeholder="Как к вам обращаться?" value={form.name} onChange={e=>patch({name:e.target.value})}/></label>
      <div className="pg-inputs">{numberInputs.map(([key,label])=><label key={key}>{label}<input className="field" inputMode={key==='age'?'numeric':'decimal'} value={form[key]} maxLength={6} placeholder="—" onChange={e=>patch({[key]:e.target.value})}/></label>)}</div>
      {field('sex','Пол',{'':'Не указывать',female:'Женский',male:'Мужской'})}
      {field('units','Рабочий вес',{kg:'Килограммы',lb:'Фунты'})}
    </>}
    {step===1&&<>
      {field('level','Подготовка',labels(levels))}
      <Choices label="Основная цель" items={labels(goals)} value={form.goal} onChange={goal=>patch({goal,secondary:form.secondary.filter(x=>x!==goal)})}/>
      {field('secondary','Дополнительные цели',labels(goals.filter(x=>x!==form.goal)),true)}
      {field('sports','Виды спорта',Object.fromEntries(Object.entries(sportNames).filter(([k])=>k!=='mixed')),true)}
      <p className="meta">Виды спорта чередуются в порядке выбора. Для плавания нужен бассейн, для баскетбола — мяч и площадка, для велоспорта — велосипед и шлем.</p>
    </>}
    {step===2&&<>
      <Choices label={'Дни тренировок · '+form.days.length+' в неделю'} items={weekdays} value={form.days} onChange={days=>patch({days:days.sort((a,b)=>a-b)})} multi numbers/>
      {field('minutes','Время на занятие',Object.fromEntries([15,20,30,45,60,75,90].map(n=>[n,n+' мин'])),false,true)}
      {field('weeks','Длина программы',{4:'4 недели',8:'8 недель',12:'12 недель'},false,true)}
      {form.sports.includes('gym')&&field('split','Силовые занятия',splits)}
      {form.sports.includes('gym')&&form.split==='custom'&&form.days.map(d=><Choices key={d} label={weekdays[d]+' · без выбора — всё тело'} items={zoneNames} value={form.focuses[d]||[]} onChange={v=>patch({focuses:{...form.focuses,[d]:v}})} multi/>)}
      <label className="pg-check"><input type="checkbox" checked={form.autoExtend} onChange={e=>patch({autoExtend:e.target.checked})}/>Продолжать со следующего цикла автоматически</label>
    </>}
    {step===3&&<>
      {form.sports.includes('gym')?<><Choices label="Место силовых занятий" items={{gym:'В зале',home:'Дома'}} value={form.place} onChange={changePlace}/>
        {field('gear','Что есть под рукой?',Object.fromEntries(Object.entries(gearNames).filter(([k])=>k!=='other'&&(k!=='machine'||form.place!=='home'))),true)}
        {field('priorities','Приоритетные мышцы',zoneNames,true)}</>:<p>Для выбранных видов спорта подберём задания на технику без специального дополнительного инвентаря.</p>}
      <p className="meta">Проверьте доступность инвентаря и места занятия перед началом тренировки.</p>
    </>}
    {step===4&&<>
      <label className="pg-check"><input type="checkbox" checked={form.painNow} onChange={e=>patch({painNow:e.target.checked})}/>Сейчас есть боль при движении</label>
      {field('limits','Зоны с ограничениями',labels(limits),true)}
      <p className="meta">Если есть боль или ограничения, автоподбор приостановится. Существующий план не проверяется на противопоказания.</p>
      <h3>Выбор упражнений</h3>
      <p className="meta">Приоритет учитывается в рамках сплита и инвентаря. Исключение распространяется на все варианты упражнения.</p>
      <ExerciseChoices form={form} patch={patch}/>
    </>}
    {end&&<Preview {...{result,form,state,replace,setReplace}} regen={()=>jump(1)}/>}
    {error&&<p role="alert">{error}</p>}
    <div className="pg-actions">
      {step>0&&<button className="iconbtn" aria-label="Предыдущий шаг" onClick={()=>jump(step-1)}><ArrowLeft/></button>}
      {end?<button className="btn" onClick={()=>save(!result.error)}>{result.error?'Сохранить только профиль':'Применить программу'}<Check/></button>
       :<button className="btn" disabled={!!error} onClick={()=>jump(step+1)}>{step===4?'Собрать программу':'Далее'}<ArrowRight/></button>}
    </div>
    {offerDemo?<div className="stack">
      <button className="btn soft" onClick={()=>skip()}>Открыть пустой дневник</button>
      <div className="pg-panel">
        <p id="example-description" className="meta">Хотите посмотреть пример? Если пропустить настройку, в календаре появится демонстрационная неделя из пяти занятий.</p>
        <button className="textlink" aria-describedby="example-description" onClick={()=>skip(true)}>Пропустить настройку</button>
      </div>
    </div>:<button className="textlink" onClick={()=>skip()}>{first?'Отменить настройку':'Отменить изменения'}</button>}
  </section>;
}
