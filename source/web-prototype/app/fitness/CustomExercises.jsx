import {useState} from 'react';
import {catalog,gearNames,sportNames,zoneNames,get} from './model';

export function CustomExercises({state,update,onOpen}){
 const [sport,setSport]=useState('gym'),[error,notify]=useState('');
 const rows=state.custom||[];
 function create(event){
  event.preventDefault();
  const form=new FormData(event.currentTarget);
  const name=form.get('name').trim();
  if(!name)return notify('Укажите название.');
  if(rows.some(x=>x.name.toLowerCase()===name.toLowerCase()&&x.sport===sport))return notify('Такое упражнение уже есть в вашем списке.');
  const id=Date.now();
  if(get(id))return notify('Попробуйте ещё раз.');
  const zone=form.get('zone'),gear=form.get('gear')||'other';
  const sec={swim:29,ball:31,bike:33}[sport]||({machine:1,dumbbell:10,barbell:11,body:12,band:2,kettlebell:7,trx:13}[gear]||0);
  const row={id,sec,name,title:name,display:name,level:'Своё упражнение',family:id,variants:[id],variant:'',zones:zone?[zone]:[],gear,sport,
   target:zoneNames[zone]||sportNames[sport],eq:sport==='gym'?gearNames[gear]:sportNames[sport],
   vol:form.get('vol').trim()||'По своему плану',tech:form.get('tech').trim()||'Своих заметок пока нет'};
  const custom=[...rows,row];
  catalog.installCustom(custom);
  update({custom});onOpen(id);
 }
 return <details className="disclose"><summary>Свои упражнения · {rows.length}</summary>
 <div className="stack">
 {rows.map(row=><button className="textlink" key={row.id} onClick={()=>onOpen(row.id)}>{row.display}</button>)}
 <form className="stack" onSubmit={create}>
 <label>Название<input className="field" required name="name" maxLength={80}/></label>
 <label>Вид спорта<select className="field" value={sport} onChange={e=>setSport(e.target.value)}>{Object.entries(sportNames).filter(([k])=>k!=='mixed').map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
 {sport==='gym'&&<>
 <label>Нагрузка<select className="field" name="zone">{Object.entries(zoneNames).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
 <label>Инвентарь<select className="field" name="gear">{Object.entries(gearNames).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label></>}
 <label>Ориентир<input className="field" name="vol" placeholder="Например, 3 × 10" maxLength={50}/></label>
 <label>Мои заметки<textarea name="tech" className="field" rows={3} placeholder="Опишите движение" maxLength={720}/></label>
 {error&&<small role="alert">{error}</small>}
 <button className="btn soft" type="submit">Создать упражнение</button>
 </form></div></details>
}

export function Trend({attempts}){
 if(attempts.length<2)return null;
 const recent=attempts.slice(0,10).reverse();
 const [field,label]=[['weight','Вес, кг'],['meters','Дистанция, м'],['reps','Повторы'],['seconds','Время, с']].find(([k])=>recent.some(a=>a.sets.some(s=>s[k]>0)))||[];
 if(!field)return null;
 const points=recent.map(a=>({date:a.date,value:Math.max(...a.sets.map(s=>s[field]||0))})).filter(p=>p.value>0);
 if(points.length<2)return null;
 const peak=Math.max(...points.map(p=>p.value));
 return <div className="stack"><h3>{label} · максимум за занятие</h3>
 {points.map(({date,value},i)=><div className="row" key={i}><small>{date.slice(8)}.{date.slice(5,7)}</small><progress aria-label={date} value={value} max={peak} style={{flex:1,width:'100%',accentColor:'var(--green)'}}/><strong>{value.toLocaleString('ru-RU')}</strong></div>)}</div>
}
