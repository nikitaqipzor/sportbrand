import {useState} from 'react';
import {Bookmark} from 'lucide-react';
import foods from './foods.json';
import {shift,format} from './model';
import {fmt,foodText,nutrients,totals,parseNutrients} from './journal';
import {portion,recipe,readiness,ratings} from './journalTools';

export function FoodPicker({prefs,update,select,fields:Fields}){
 const [query,search]=useState(''),[selected,choose]=useState(foods[0].id),[grams,weigh]=useState('100');
 const [draft,edit]=useState({}),[rows,change]=useState([]),[name,title]=useState(''),[yieldGrams,output]=useState('');
 const [only,filter]=useState(false),[error,fail]=useState(''),[notice,notify]=useState('');
 const pantry=prefs.pantry||[],favs=prefs.favoriteFoods||[];
 const matches=[...pantry,...foods].filter(f=>(!only||favs.includes(f.id))&&f.name.toLowerCase().includes(query.trim().toLowerCase()));
 const current=matches.find(f=>f.id===selected)||matches[0];
 const fav=current&&favs.includes(current.id);
 function act(fn){
   fail('');notify('');
   try{fn()}catch(e){fail(e.message)}
 }
 function store(food){
   const id=crypto.randomUUID();
   update({pantry:[{...food,id},...pantry]});
   choose(id);weigh(String(food.grams||100));search('');filter(false);notify('Сохранено в списке продуктов');
 }
 let amount;
 if(current){
  try{amount=portion(current,grams)}catch{amount=null}
 }
 return <details>
   <summary>Продукты и рецепты</summary>
   <div className="stack">
     <div className="sp-actions">
       <input type="search" className="field" aria-label="Поиск продуктов" placeholder="Найти продукт или рецепт" value={query} onChange={e=>search(e.target.value)}/>
       <button className={'pill'+(only?' on':'')} aria-pressed={only} onClick={()=>filter(!only)}>Избранное · {favs.length}</button>
     </div>
     {current?<><div className="sp-actions">
       <select className="field" aria-label="Продукт" value={current.id} onChange={e=>{choose(e.target.value);weigh('100');notify('')}}>
         {matches.map(f=><option key={f.id} value={f.id}>{f.name}</option>)}
       </select>
       <button className="iconbtn" aria-label={fav?'Убрать продукт из избранного':'В избранные продукты'} aria-pressed={fav} onClick={()=>update({favoriteFoods:fav?favs.filter(id=>id!==current.id):[...favs,current.id]})}><Bookmark fill={fav?'currentColor':'none'}/></button>
     </div>
     {current.ingredients&&<p className="meta">{current.ingredients.map(x=>x.name+' '+fmt(x.grams)+' г').join(', ')} · Выход {fmt(current.grams)} г</p>}
     <label className="sp-item">Масса порции, г<input className="field" inputMode="decimal" value={grams} onChange={e=>weigh(e.target.value)}/></label>
     <p className="meta">{amount?foodText([amount]):'Укажите массу порции'}</p>
     <div className="sp-actions">
       <button className="btn soft" disabled={!amount} onClick={()=>select(amount)}>Внести в форму</button>
       <button className="btn ghost" disabled={!amount} onClick={()=>act(()=>change([...rows,amount]))}>В рецепт</button>
     </div>
     </>:<p className="meta">Совпадений нет. Снимите фильтр или добавьте свой продукт.</p>}
     <p className="meta">Значения примерные. В основе каталога 20 продуктов из справочника aisportchat (миграция 000009). Сверяйте данные с упаковкой.</p>
     {rows.length>0&&<div className="stack notebox">
       <b>Состав рецепта</b>
       {rows.map((row,i)=><div className="split" key={i}>{row.name} · {fmt(row.grams)} г
         <button className="textlink" onClick={()=>change(rows.filter((_,n)=>n!==i))}>Убрать</button></div>)}
       <label className="sp-item">Название рецепта<input className="field" value={name} maxLength={60} onChange={e=>title(e.target.value)}/></label>
       <label className="sp-item">Выход готового блюда, г<input className="field" inputMode="decimal" value={yieldGrams} placeholder={String(rows.reduce((n,r)=>n+r.grams,0))} onChange={e=>output(e.target.value)}/></label>
       <p className="meta">Если не указан выход, берём массу ингредиентов. Учитываем только показатели, известные для всех ингредиентов.</p>
       <button className="btn" onClick={()=>act(()=>{store(recipe(name,rows,yieldGrams));change([]);title('');output('')})}>Сохранить рецепт</button>
     </div>}
     <details><summary>Свой продукт</summary><div className="stack">
       <label className="sp-item">Название продукта<input className="field" maxLength={60} value={draft.name||''} onChange={e=>edit({...draft,name:e.target.value})}/></label>
       <p className="meta">Пищевая ценность на 100 г</p>
       <Fields prefix="На 100 г · " draft={draft} update={edit}/>
       <button className="btn soft" onClick={()=>act(()=>{
         if(!draft.name?.trim())throw Error('Укажите название продукта.');
         store({...parseNutrients(draft),name:draft.name.trim()});edit({});
       })}>Сохранить продукт</button>
     </div></details>
     {error&&<p className="sp-error" role="alert">{error}</p>}
     {notice&&<p className="meta" role="status">{notice}</p>}
   </div>
 </details>;
}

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
 const metrics=wellness?[['score','Самооценка','из 100'],['sleep','Сон','ч'],['energy','Энергия','из 5'],['recovery','Восстановление','из 5'],...Object.entries(ratings).map(([k,label])=>[k,label,'из 5'])]:[...nutrients,['water','Вода','мл']];
 const [key,choose]=useState(wellness?'score':'kcal');
 const [,label,unit]=metrics.find(([k])=>k===key);
 const data=Array.from({length},(_,i)=>{
   const date=shift(today,i-length+1),day=prefs.checkins?.[date];
   const total=totals(prefs.food?.[date]||[])[key];
   const value=wellness?(key==='score'?readiness(day)?.score:day?.[key]):key==='water'?prefs.water?.[date]:total?.value;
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
