import { units } from './session.js';

export const levels = ['Начальный','Средний','Продвинутый'];
export const goals = ['Стать сильнее','Улучшить выносливость','Набрать мышечную массу','Тренироваться регулярно','Освоить технику','Общая физическая подготовка'];
export const splits = {full:'Всё тело',upper:'Верх / низ',push:'Жим / тяга / ноги',custom:'Свой сплит'};
const sports = {gym:'Зал',swim:'Плавание',ball:'Баскетбол',bike:'Велоспорт'};
const days = date => Date.parse(date + 'T00:00:00Z');
export const plus = (date,n) => new Date(days(date)+n*86400000).toISOString().slice(0,10);
const weekday = date => (new Date(days(date)).getUTCDay()+6)%7;

export function defaults(prefs) {
  const newUser = prefs.onboarded === false;
  return {
    name:prefs.name || '', age:prefs.age ?? '', height:prefs.height ?? '', weight:prefs.weight ?? '',
    units:prefs.units || 'kg', sex:prefs.sex || '', experience:prefs.experience ?? '',
    level:prefs.level || levels[0], goal:prefs.goal || goals[0], secondary:prefs.secondary || [],
    sports:newUser ? ['gym'] : prefs.sports || ['gym'], days:prefs.days || [0,2,4],
    minutes:prefs.minutes || 45, weeks:prefs.weeks || 4, place:prefs.place || 'gym',
    gear:newUser ? ['body','machine','dumbbell'] : prefs.gear || ['body'],
    limits:prefs.limits || [], painNow:Boolean(prefs.painNow), priorities:prefs.priorities || [],
    preferred:prefs.preferred || [], excluded:prefs.excluded || [], split:prefs.split || 'full',
    focuses:prefs.focuses || {}, autoExtend:prefs.autoExtend ?? true
  };
}

// Keep drills in one environment and avoid accessories not selected in the profile.
const basic = {
  swim:[708,711,713,714,722,723,724,726,727,734],
  ball:[784,786,795,824,827,828,829,830,819,825],
  bike:[859,862,863,864,860,889,891,895],
};
const foundational = new Set([1,15,19,56,68,80,88,103,107,113,118,195,198,323,327,344,346,396,399,402,405,411,418,426,438,439,445,454,461,465,466,471,473,479,483,489]);
const allowedSections = new Set([1,2,4,7,10,11,12,13]);
const homeFree = new Set([399,404,405,407,408,409,410,411,412,415,417,418,419,420,423,438,442,445,447,449,451,452,453]);
function available(all, profile) {
  const excluded = new Set(profile.excluded);
  const blocked = new Set(all.filter(x=>excluded.has(x.id)).map(x=>x.family));
  return all.filter(x=>{
    if (blocked.has(x.family) || !profile.sports.includes(x.sport) ||
        levels.indexOf(x.level)>levels.indexOf(profile.level)) return false;
    if (x.sport!=='gym') return basic[x.sport]?.includes(x.id);
    if (!profile.gear.includes(x.gear) || x.gear==='other' || x.eq==='Фитбол') return false;
    if (profile.place==='home' && (x.gear==='machine'||([10,11].includes(x.sec)&&!homeFree.has(x.id)))) return false;
    return allowedSections.has(x.sec) || [249,250,258,274,292,294,539,540,544,548].includes(x.id);
  });
}

function focus(profile, index, day) {
  const full = ['legs','back','chest','glutes','shoulders','abs','arms'];
  if(profile.split==='upper') return index%2===0 ?
    ['Верх тела',['chest','back','shoulders','arms']] : ['Низ тела',['legs','glutes','abs']];
  if(profile.split==='push') return [
    ['Жим',['chest','shoulders','arms']],['Тяга',['back','arms']],['Ноги',['legs','glutes','abs']]
  ][index%3];
  if(profile.split==='custom' && profile.focuses[day]?.length)
    return ['Свой сплит',profile.focuses[day]];
  return [splits.full,full];
}

function prescription(ex,p,week,last,phase) {
  const easy = week%4===3;
  const experienced = p.level!==levels[0];
  const base = p.goal===goals[0] ? 6 : p.goal===goals[1] ? 12 : 8;
  const work = phase==='main';
  const steps = work&&!easy ? week%4 : 0;
  const sets = work ? Math.max(1,(experienced && p.minutes>=60 ? 4 : experienced || p.minutes>=45 ? 3 : 2) - Number(easy)) : 1;
  const target = {phase,sets,rest:work ? p.rest??60 : 0,
    reason:work ? easy ? 'Облегчённая неделя' : p.preferred.includes(ex.id) ? 'Ваш выбор'
    : p.priorities.some(z=>ex.zones.includes(z)) ? 'Приоритетная группа' : p.goal : phase==='warmup'?'Разминка':'Заминка'};
  switch (units(ex)) {
    case 'seconds': target.seconds=work?20+steps*5:30; break;
    case 'meters': target.meters=ex.sport==='swim' ? 25:10;break;
    case 'ride': target.seconds=120+steps*15;target.meters=200;break;
    default: {
      target.reps=work?base+steps:6;
      if(work && last?.length) {
        const usable=last.filter(s=>s.reps>0 && s.kind!=='warmup');
        if(usable.length) {
          const prior=usable.at(-1);
          target.reps=Math.min(target.reps,prior.reps+Number(!easy && usable.length>=sets));
          if(prior.weight>0 && units(ex)==='strength') target.weight=prior.weight;
          target.reason+=' · с учётом последнего занятия';
        }
      }
    }
  }
  return target;
}

function workout(profile,pool,sport,index,day,week,previous) {
  const [name,zones]=focus(profile,index,day);
  const gym=sport==='gym';
  const selected=pool.filter(x=>x.sport===sport);
  const work=selected.filter(x=>!gym||allowedSections.has(x.sec));
  const warm=selected.find(x=>x.sec===5), cool=selected.find(x=>x.sec===16);
  const ids=[],targets={},families=new Set();
  let seconds=180;
  function add(x,phase) {
    if (!x || families.has(x.family)) return false;
    const t=prescription(x,profile,week,previous.get(x.id),phase);
    const effort=t.seconds ?? (t.meters ? t.meters*1.6 : sport==='ball'?100:t.reps*4);
    const cost=45 + t.sets*effort + (t.sets-1)*t.rest;
    if(seconds+cost>profile.minutes*60) return false;
    seconds+=cost;
    targets[x.id]=t;
    families.add(x.family);
    ids.push(x.id);
    return true;
  }
  add(warm,'warmup');
  const cap=profile.level===levels[0]?6:8;
  const order=[...new Set([...profile.priorities.filter(z=>zones.includes(z)),...zones])];
  const rank=x=>Number(profile.preferred.includes(x.id))*100 + Number(foundational.has(x.id))*10
    + Number(profile.secondary.includes(goals[4]) && x.level===levels[0])*3;
  // Keep the same set of main movements from week to week for comparable records.
  const offset=index%Math.max(1,profile.days.length);
  const sorted=work.sort((a,b)=>rank(b)-rank(a) || (a.id+offset*131)%919-(b.id+offset*131)%919);
  let count=0;
  const primary=x=>x.zones[0];
  const permitted=x=>{
    if(!gym) return true;
    if(!zones.includes(primary(x))) return false;
    if(profile.split!=='push' || primary(x)!=='arms') return true;
    return index%3===0 ? /разгибани|трицепс/i.test(x.name) : /сгибани|бицепс/i.test(x.name);
  };
  const candidates=sorted.filter(permitted);
  const picks=[...candidates.filter(x=>profile.preferred.includes(x.id)),
    ...order.map(z=>{
      const match=candidates.filter(x=>primary(x)===z);
      if(match.length===0) return null;
      return match[offset%Math.min(3,match.length)];
    }),...candidates];
  for(const item of picks) {
    if(count>=cap) break;
    if(add(item,'main')) count++;
  }
  if(!count) return null;
  add(cool,'cooldown');
  return {title:gym ? name : sports[sport],sport,...(gym?{place:profile.place}:{}),ids,targets,minutes:Math.ceil(seconds/60),
    week:week+1,light:week%4===3,
    warmup:warm?'По плану':'Выделите время на разминку до начала.',
    cooldown:ids.includes(cool?.id)?'По плану':'Завершите в спокойном темпе.'};
}

export function generate(prefs,start,all,history=[]) {
  const profile={...defaults(prefs),...prefs};
  const {days:scheduled,weeks,sports:chosen}=profile;
  if(profile.painNow || profile.limits.length) return {error:'При боли или отмеченных ограничениях автоподбор приостановлен. Сохраните профиль и согласуйте индивидуальный план со специалистом.'};
  if(![4,8,12].includes(weeks)|| !scheduled.length || !chosen.length || !Number.isFinite(days(start)) || chosen.some(s=>!Object.hasOwn(sports,s)) || scheduled.some(d=>!Number.isInteger(d)||d<0||d>6))
    return {error:'Выберите длительность программы, дни и виды спорта.'};
  const pool=available(all,profile);
  const previous=new Map();
  for(const w of [...history].sort((a,b)=>b.date.localeCompare(a.date))) {
    for(const item of w.items) if(item.sets.length&&!previous.has(item.id)) previous.set(item.id,item.sets);
  }
  const plans={};
  let slot=0,gymIndex=0;
  for(let i=0;i<weeks*7;i++) {
    const date=plus(start,i), day=weekday(date);
    if(!scheduled.includes(day))continue;
    const sport=chosen[slot%chosen.length];
    const plan=workout(profile,pool,sport,sport==='gym'?gymIndex++:slot,day,Math.floor(i/7),previous);
    if(!plan)return {error:'Не удалось собрать занятие «'+sports[sport]+'» на выбранных условиях. Проверьте время, сплит, инвентарь и исключения.'};
    plans[date]=plan;
    slot++;
  }
  return {plans,program:{start,end:plus(start,weeks*7-1),weeks,autoExtend:profile.autoExtend}};
}

// Regeneration never removes past sessions, extra sessions, or the current workout.
export function applyProgram(state,result,replace=false) {
  const {program}=result, plans={...state.plans};
  const protectedDates=new Set([state.active?.date,...state.history.map(w=>w.date)]);
  for(let d=program.start;d<=program.end;d=plus(d,1)) {
    if(protectedDates.has(d))continue;
    const old=plans[d];
    if(!replace && (old?.ids.length || old?.extra?.length))continue;
    if(result.plans[d]) {
      plans[d]={...result.plans[d],...(old?.extra?.length ? {extra:old.extra}: {})};
    } else if(replace && old?.ids.length) {
      if(old.extra?.length) plans[d]={...old.extra[0],extra:old.extra.slice(1)};
      else delete plans[d];
    }
  }
  return {plans,program};
}

export function extendProgram(state,today,all) {
  const {program,prefs,history}=state;
  if(!program?.autoExtend || program.end>=today || state.active || !prefs?.onboarded) return null;
  const result=generate(prefs,today,all,history);
  return result.error ? null : applyProgram(state,result);
}

export function missedDay(state,today) {
  if(!state.program)return null;
  const done=new Set([state.active?.date,...state.history.map(entry=>entry.date)]);
  return Object.keys(state.plans).sort().reverse().find(date=>date>=state.program.start&&date<today&&state.plans[date].ids.length&&!done.has(date));
}

export function reschedule(state,date,to,today) {
  if(!state.plans[date]?.ids.length || date>=today || !/^\d{4}-\d\d-\d\d$/.test(to) ||
    !Number.isFinite(days(to)) || plus(to,0)!==to || to<today || state.plans[to]?.ids.length ||
    state.plans[to]?.extra?.length || state.active?.date===to || state.active?.date===date ||
    state.history.some(w=>w.date===to||w.date===date))return null;
  const plans={...state.plans,[to]:{...state.plans[date],extra:[]}};
  const extra=plans[date].extra;
  if(extra?.length)plans[date]={...extra[0],extra:extra.slice(1)};
  else delete plans[date];
  return {plans};
}
