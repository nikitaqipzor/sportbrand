import {useState} from 'react';
export {FoodPicker} from './foodPicker';
import {shift,format} from './model';
import {fmt,nutrients,totals} from './journal';
import {readiness,ratings} from './journalTools';

export function Water({prefs,update,today}){
 const water=prefs.water||{},value=water[today]||0;
 const [ml,change]=useState('250');
 const n=Number(ml);
 function add(delta){update({water:{...water,[today]:Math.max(0,value+delta)}})}
 return <section className="surface stack">
   <div className="split"><h2 className="section-title">Вода</h2><strong>{fmt(value)} мл</strong></div>
   <div className="sp-actions">
     <button className="btn soft" aria-label="Уменьшить количество воды" disabled={!value||!Number.isInteger(n)||n<1||n>9999} onClick={()=>add(-n)}>−</button>
     <input className="field" aria-label="Порция воды, мл" type="number" min="1" max="9999" value={ml} onChange={e=>change(e.target.value)}/>
     <button className="btn soft" disabled={!Number.isInteger(n)||n<1||n>9999} onClick={()=>add(n)}>+ мл</button>
   </div>
 </section>
}

export function Trends({prefs,today,history=[],wellness=false}){
 const [length,setLength]=useState(7);
 const metrics=wellness?[['score','Самооценка','из 100'],['sleep','Сон','ч'],['sleepMinutes','Сон с часов','мин'],['restingHR','Пульс покоя','уд/мин'],['steps','Шаги','шагов'],['hrv','ВСР · SDNN','мс'],['pulse','Замер пульса','уд/мин'],['energy','Энергия','из 5'],['recovery','Восстановление','из 5'],...Object.entries(ratings).map(([k,label])=>[k,label,'из 5'])]:[...nutrients,['water','Вода','мл']];
 const watchKeys=['sleepMinutes','steps','restingHR','hrv','pulse'];
 const [key,choose]=useState(()=>{
   if(!wellness)return 'kcal';
   const week=Array.from({length:7},(_,i)=>shift(today,-i));
   if(week.some(date=>readiness(prefs.checkins?.[date])))return 'score';
   for(const date of week){
     const metric=watchKeys.find(k=>prefs.watchDays?.[date]?.[k]);
     if(metric)return metric;
   }
   return 'score';
 });
 const [,label,unit]=metrics.find(([k])=>k===key);
 const data=Array.from({length},(_,i)=>{
   const date=shift(today,i-length+1),day=prefs.checkins?.[date];
   const total=totals(prefs.food?.[date]||[])[key];
   const value=wellness?(key==='score'?readiness(day)?.score:watchKeys.includes(key)?prefs.watchDays?.[date]?.[key]?.value:day?.[key]):key==='water'?prefs.water?.[date]:total?.value;
   const duration=history.filter(x=>x.date===date).reduce((n,x)=>n+x.duration,0);
   return {date,value,partial:total?.missing>0,minutes:Math.round(duration/60)};
 });
 const filled=data.filter(x=>x.value!=null);
 const peak=Math.max(1,...filled.map(x=>x.value)),load=Math.max(1,...data.map(x=>x.minutes));
 return <section className="surface stack">
   <div className="split wrapline">
    <h2 className="section-title">Динамика</h2>
    <div className="wrap">{[7,30].map(n=><button key={n} className={'pill'+(n===length?' on':'')} aria-pressed={n===length} onClick={()=>setLength(n)}>{n} дней</button>)}</div>
   </div>
   <select className="field" aria-label="Показатель динамики" value={key} onChange={e=>choose(e.target.value)}>
     {metrics.map(([k,name])=><option value={k} key={k}>{name}</option>)}
   </select>
   {filled.length?<><div className="split wrapline"><strong>Среднее · {fmt(filled.reduce((n,x)=>n+x.value,0)/filled.length)} {unit}</strong><span className="meta">Дней с данными {filled.length} из {length}</span></div>
   <div className="sp-chart" aria-hidden="true">
    {data.map(row=><div key={row.date} title={format(row.date)+' · '+(row.value==null?'—':fmt(row.value)+' '+unit)}>
      <i style={{height:row.value==null?'0':Math.max(2,row.value/peak*100)+'%'}}/>
      {wellness&&<i style={{height:row.minutes/load*100+'%'}}/>}
    </div>)}
   </div>
   <div className="split meta"><span>{format(data[0].date)}</span><span>{format(today)}</span></div>
   {wellness&&<p className="meta">Зелёный — {label.toLowerCase()}. Синий — минуты тренировок. Масштаб каждого ряда зависит от его максимума.</p>}
   {filled.some(f=>f.partial)&&<p className="meta">* В среднее включены неполные суммы.</p>}
   <details><summary>Данные по дням</summary>{data.map(row=><p className="meta" key={row.date}>{format(row.date)} · {row.value==null?'—':fmt(row.value)+' '+unit+(row.partial?'*':'')}{wellness?' · тренировки '+row.minutes+' мин':''}</p>)}</details>
   </>:<p className="meta">За выбранный период нет данных для этого показателя.</p>}
 </section>
}
