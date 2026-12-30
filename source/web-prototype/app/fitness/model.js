import { buildCatalog } from './catalog';
import source from './db.json';
import * as S from './session';

// These two floor cooldowns inherited the cardio equipment label for the
// entire section. Neither requires a cardio machine.
export const catalog = buildCatalog(source.map(row => {
  if (![544,548].includes(row[0]) || row[4]!=='Кардио-тренажёр / коврик') return row;
  const floor = [...row];
  floor[4] = 'Собственный вес · коврик по желанию';
  return floor;
}));
export const { all, get, search, alternatives } = catalog;
export const workoutLabel=(sport,place)=>sport==='gym'&&place==='home'?'Дома':sportNames[sport];
export const sportNames={gym:'Зал',swim:'Плавание',bike:'Велоспорт',ball:'Баскетбол',mixed:'Смешанная'};
export const gearNames={machine:'Тренажёры',dumbbell:'Гантели',barbell:'Штанга',body:'Свой вес',band:'Резинки',kettlebell:'Гири',trx:'Петли TRX',other:'Другой инвентарь'};
export const zoneNames={chest:'Грудь',back:'Спина',shoulders:'Плечи',arms:'Руки',abs:'Пресс и кор',glutes:'Ягодицы',legs:'Ноги'};
export const sections=['','Тренажёры и блоки','Резинки и эспандеры','Гимнастическая палка','Пресс и кор','Разминка','Скакалка','Гири','Медболы','Фитбол','Гантели','Штанга','Собственный вес','Петли TRX','Турник и брусья','Мобильность суставов','Заминка','Растяжка','Массаж и МФР','Прыжки','Баланс и BOSU','Тяжёлые канаты','Сани','Мешок с песком','Лэндмайн','Хват и переноски','Стопа и голеностоп','Лестница и конусы','Дыхание','Плавание: техника','Старты и повороты','Ведение и броски','Защита и подбор','Техника езды','Каденс и интервалы'];
export const presets=[
 {title:'Верх тела',sport:'gym',minutes:65,ids:[19,15,28,29,32,35]},
 {title:'Техника кроля',sport:'swim',minutes:35,ids:[710,713,722,724]},
 {title:'Сила ног',sport:'gym',minutes:45,ids:[56,66,68,83]},
 {title:'Ведение и броски',sport:'ball',minutes:40,ids:[784,785,819]},
 {title:'Темп и каденс',sport:'bike',minutes:50,ids:[889,890,891,917]},
 {title:'Без инвентаря',sport:'gym',minutes:25,ids:[454,456,461,198]},
 {title:'День отдыха',sport:'gym',minutes:0,ids:[]}
];
const pad=x=>String(x).padStart(2,'0');
export function stamp(d=new Date()){return [d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join('-')}
export const dateOf=s=>new Date(s+'T12:00:00');
export function shift(s,n){const d=dateOf(s);d.setDate(d.getDate()+n);return stamp(d)}
export const format=(s,opts={day:'numeric',month:'long'})=>dateOf(s).toLocaleDateString('ru-RU',opts);
export function weekDays(day){const first=shift(day,-((dateOf(day).getDay()+6)%7));return Array.from({length:7},(_,i)=>shift(first,i))}
export function plural(n,forms=['упражнение','упражнения','упражнений']){
 return n+' '+forms[(n%100>=11&&n%100<=14)?2:n%10===1?0:n%10>=2&&n%10<=4?1:2]
}
export const setText=v=>[['weight','кг'],['reps','повт.'],['meters','м'],['seconds','с']].filter(([k])=>v[k]!=null).map(([k,u])=>Number(v[k]).toLocaleString('ru-RU')+' '+u).join(' × ');
export const numSets=w=>w.items.reduce((n,m)=>n+m.sets.length,0);
export const minutes=seconds=>Math.max(1,Math.round(seconds/60));
export const freshFilters=()=>({q:'',zone:'',sport:'',gear:'',level:'',section:0,mode:'all',video:false,limit:24,own:false});
export const storageKey='athletica:athlete:v3';
export function exampleWeek(today){
 const plans={};
 [0,1,6,2,6,3,4].forEach((n,i)=>{plans[shift(today,i)]=presets[n]});
 return plans;
}
// A date opts into the demo week. A first visit, even by a direct link, starts empty.
export function initial(exampleStart){
 const plans=exampleStart ? exampleWeek(exampleStart) : {};
 return {prefs:{name:'',goal:'Стать сильнее',onboarded:false,sports:Object.keys(sportNames).filter(k=>k!=='mixed'),gear:Object.keys(gearNames),rest:60,limits:[],food:{},checkins:{}},favorite:[],recent:[],plans,templates:[],active:null,history:[]};
}
export function readState(){
 const raw=localStorage.getItem(storageKey);
 if(!raw)return initial();
 const v=JSON.parse(raw);
 if(!v?.plans||!v?.prefs||!Array.isArray(v?.history))throw new Error('Данные не загрузились');
 return v;
}
export function complete(state){
 const s=state.active;
 if(!s)return state;
 const result={...S.finish(s),date:s.date,title:s.title,sport:s.sport,...(s.place?{place:s.place}:{})};
 const sports=new Set(result.items.filter(i=>i.sets.length).map(i=>get(i.id).sport));result.sport=sports.size>1?'mixed':[...sports][0]||s.sport;
 if(!numSets(result))return {...state,active:null};
 return {...state,active:null,history:[result,...state.history.filter(x=>x.id!==result.id)]};
}
