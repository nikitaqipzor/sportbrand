import { get, shift, minutes, numSets, plural } from './model';
import {mealKinds, ratings} from './journalTools';
export const fmt = n => Number(n).toLocaleString('ru-RU',{maximumFractionDigits:1});
export const nutrients = [
 ['protein','Белки','г'], ['fat','Жиры','г'], ['carbs','Углеводы','г'], ['kcal','Калории','ккал']
];
export const emptyMeal={name:'',protein:'',fat:'',carbs:'',kcal:''};
export const blankDay = {sleep:'',energy:0,recovery:0,note:''};
export const without=(obj,date)=>Object.fromEntries(Object.entries(obj).filter(([d])=>d!==date));
const round = n=>Math.round(n*10)/10;
function readNumber(raw,max,label){
 if(raw==null||String(raw).trim()==='')return null;
 const str=String(raw).trim().replace(',','.');
 if(!/^(?:\d+|\d*\.\d+)$/.test(str)||Number(str)>max)throw Error(label+': укажите число от 0 до '+fmt(max)+'.');
 return round(Number(str))
}
export function dailyGoals(prefs){
 return {...prefs.nutrientGoals,protein:prefs.proteinGoal??prefs.nutrientGoals?.protein??null};
}
export function parseNutrients(data,goals=false){
 const entry={};
 for(const [k,label] of nutrients){
  entry[k]=readNumber(data[k],k==='kcal'?99999:9999,label);
  if(goals&&entry[k]===0)throw Error(label+': цель должна быть больше нуля. Чтобы её убрать, оставьте поле пустым.');
 }
 if(!goals&&Object.values(entry).every(n=>n===null))throw Error('Укажите хотя бы один показатель: белки, жиры, углеводы или калории.');
 return entry;
}
export function putMeal(list,draft,id){
 const name=draft.name?.trim();
 if(!name)throw Error('Введите название блюда или приёма пищи.');
 const row={id:draft.id||id,name,...parseNutrients(draft)};
 row.meal=mealKinds.includes(draft.meal)?draft.meal:mealKinds[0];
 if(draft.grams>0)row.grams=Number(draft.grams);
 if(draft.id){
  if(!list.some(m=>m.id===draft.id))throw Error('Этой записи уже нет в дневнике.');
  return list.map(m=>m.id===draft.id?row:m)
 }
 return [...list,row]
}
export function totals(list){
 return Object.fromEntries(nutrients.map(([k])=>{
   const given=list.filter(m=>m[k]!=null && m[k]!=='' && Number.isFinite(+m[k]));
   return [k,{value:given.length?round(given.reduce((s,m)=>s+Number(m[k]),0)):null,missing:list.length-given.length}]
 }))
}
export function foodText(list){
 const s=totals(list);
 return nutrients.filter(([k])=>s[k].value!=null).map(([k,label,unit])=>label+' '+fmt(s[k].value)+' '+unit+(s[k].missing?'*':'')).join(' · ')
}
export function checkin(data){
 const sleep=readNumber(data.sleep,24,'Сон, ч');
 if(sleep===null)throw Error('Укажите часы сна, например 7,5.');
 if(![data.energy,data.recovery].every(n=>Number.isInteger(n)&&n>=1&&n<=5))throw Error('Оцените энергию и восстановление по шкале от 1 до 5.');
 const extra={};
 for(const k of Object.keys(ratings))if(data[k]!=null){
   if(!Number.isInteger(data[k])||data[k]<1||data[k]>5)throw Error('Выберите оценку от 1 до 5.');
   extra[k]=data[k];
 }
 if(Array.isArray(data.discomfort))extra.discomfort=data.discomfort.filter(s=>typeof s==='string');
 return {...extra,energy:data.energy,recovery:data.recovery,sleep,note:String(data.note||'').trim().slice(0,320)}
}
export function weekCheckins(log,today){
 const days=Array.from({length:7},(_,i)=>log[shift(today,i-6)]).filter(Boolean);
 if(!days.length)return null;
 const avg=key=>round(days.reduce((a,x)=>a+Number(x[key]),0)/days.length);
 return {count:days.length,sleep:avg('sleep'),energy:avg('energy'),recovery:avg('recovery')}
}
export function brief({prefs,plans,today,history,active}){
 const sessions=history.filter(w=>w.date>=shift(today,-6)&&w.date<=today);
 const sets=sessions.reduce((n,w)=>n+numSets(w),0);
 const c=prefs.checkins[today],plan=plans[today],meals=prefs.food[today]||[],goal=dailyGoals(prefs),s=totals(meals);
 const first=active?.items?.[active.index]?.id;
 const completed=history.filter(h=>h.date===today);
 const day=first?
   (active.pausedAt!=null?'На паузе: ':'Сейчас: ')+active.title+'. Упражнение '+(active.index+1)+' из '+active.items.length+': '+get(first).display+'. Записей: '+(numSets(active)+numSets({items:active.archive||[]}))+'.':
   completed.length?'За сегодня завершено занятий: '+completed.length+'. Последнее: '+completed[0].title+'. Записей: '+numSets(completed[0])+'.':
   plan?.ids?.length?plan.title+' · '+plural(plan.ids.length)+' · '+plan.minutes+' мин. Первое упражнение: '+get(plan.ids[0]).display+'.':'Сегодня нет упражнений. В плане можно выбрать шаблон или оставить день свободным.';
 const food=meals.length?foodText(meals)+'.'+(s.protein.value!=null&&goal.protein&&!s.protein.missing?
    (s.protein.value>=goal.protein?' Цель по белку достигнута.':' До вашей цели по белку: '+fmt(goal.protein-s.protein.value)+' г.'):'')+
    (Object.values(s).some(x=>x.missing>0&&x.value!=null)?' * Сумма только по заполненным полям.':''):'Сегодня нет записей о питании.';
 const recovery=c?'Сон: '+fmt(c.sleep)+' ч. Энергия: '+c.energy+'/5, восстановление: '+c.recovery+'/5.':'Оцените сон, энергию и восстановление, чтобы увидеть сводку.';
 const watch=c&&(c.energy<=2||c.recovery<=2);
 return [
  [first?'Что сейчас?':'Что на сегодня?',day,first?'Вернуться к занятию':completed.length?'Открыть историю':'Открыть план',first?'resume':completed.length?'progress':'plan'],
  ['Как прошла неделя?',sessions.length?'За последние 7 дней: '+sessions.length+' трен. · '+minutes(sessions.reduce((n,w)=>n+w.duration,0))+' мин. Подходов и отрезков: '+sets+'.':'За последние 7 дней нет завершённых тренировок.','Мой прогресс','progress'],
  ['Восстановление',recovery+(watch?' Вы отметили низкую оценку. При желании пересмотрите план.':''),watch&&!first?'Посмотреть план':c?'Изменить запись':'Оценить самочувствие',watch&&!first?'plan':'wellness'],
  ['Что с питанием?',food,'Открыть питание','nutrition']
 ]
}
