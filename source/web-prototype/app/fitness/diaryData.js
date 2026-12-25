// Keep the selected plan at the top level for compatibility with the workout player.
export function singlePlan(plan) {
  const copy = {...plan};
  delete copy.extra;
  return copy;
}

export function sessions(plan) {
  return plan ? [singlePlan(plan), ...(plan.extra || [])].filter(p => p.ids.length) : [];
}

export function activate(plan, index) {
  const all = sessions(plan);
  if (!all[index]) return plan;
  const [selected] = all.splice(index, 1);
  return {...selected, extra:all};
}

export function appendSession(day, added) {
  return {...singlePlan(added), extra:sessions(day)};
}

// Dates in this module are local YYYY-MM-DD strings. Use UTC only for arithmetic
// on calendar dates so a DST transition never changes the number of days.
export const moveDate = (day, count) =>
  new Date(Date.parse(day+'T00:00:00Z') + count * 86400000).toISOString().slice(0, 10);
export const distance = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);

export function monthCells(date) {
  const first = date.slice(0, 7) + '-01';
  const offset = (new Date(first).getUTCDay() + 6) % 7;
  const end = new Date(first);
  end.setUTCMonth(end.getUTCMonth()+1);
  const days = distance(first,end.toISOString().slice(0,10));
  return Array.from({length:Math.ceil((offset+days)/7)*7},(_,i)=>moveDate(first,i-offset));
}

// No writes on conflict. Caller previews changes and can explicitly merge occupied days.
export function schedule({plans, date, destination, today, activeDate, mode, count=1, merge=false}) {
  const source = plans[date];
  const next = {...plans};
  if (!destination || !Number.isFinite(Date.parse(destination)) || destination<today) throw Error('Выберите сегодняшнюю или будущую дату.');
  if (mode==='move' && date===activeDate) throw Error('Сначала завершите активную тренировку.');
  if (date===destination) throw Error('Выберите другую дату.');
  if (mode==='week' && Math.abs(distance(date,destination))<7) throw Error('Выберите непересекающиеся недели.');
  if (!Number.isInteger(count) || count<1 || count>52) throw Error('Выберите от 1 до 52 повторов.');
  const changes=[];
  for (let i=0; i<(mode==='week'?7:mode==='repeat'?count:1);i++) {
    const origin = mode==='week'?moveDate(date,i):date;
    const d = moveDate(destination,mode==='repeat'?i*7:i);
    const list = mode==='week'?sessions(plans[origin]):(source?.ids.length?[singlePlan(source)]:[]);
    if (!list.length) continue;
    if (d===activeDate) throw Error('На эту дату уже открыта тренировка.');
    const other = sessions(plans[d]);
    if (other.length && !merge) throw Error('На выбранные даты уже есть план. Разрешите добавить занятия к существующим.');
    // Keep selected day first if multiple workouts were copied together.
    next[d]={...list[0],extra:[...list.slice(1),...other]};
    changes.push(d);
  }
  if (!changes.length) throw Error('Нет тренировок для копирования.');
  if (mode==='move') {
    const siblings=source.extra||[];
    if (siblings.length) next[date]={...siblings[0],extra:siblings.slice(1)};
    else delete next[date];
  }
  return {plans:next,changes};
}

export function adherence(plans,entries,dates,sportOf=()=>true) {
  let planned=0, completed=0;
  const activity=new Map();
  for (const w of entries) activity.set(w.date,(activity.get(w.date)||0)+1);
  for(const d of dates) {
    const n=sessions(plans[d]).filter(sportOf).length;
    planned+=n;
    completed+=Math.min(activity.get(d)||0,n);
  }
  return {planned,completed};
}

export function stats(entries,lookup,sport='',exercise=0) {
  const result={count:0,sets:0,reps:0,meters:0,volume:0,duration:0,maxWeight:0,best:0,seconds:0,timedMeters:0,timedSeconds:0};
  const zones={},daily={},shown=[],exercises=new Set();
  for (const w of entries) {
    const rows=w.items.filter(item=>item.sets.length);
    const relevant=rows.filter(item=>(!sport || lookup(item.id).sport===sport) && (!exercise || item.id===exercise));
    if (!relevant.length) continue;
    shown.push(w);
    const one={count:1,sets:0,reps:0,meters:0,volume:0,duration:0,maxWeight:0,best:0,seconds:0,timedMeters:0,timedSeconds:0};
    for(const item of relevant) {
      exercises.add(item.id);
      for(const zone of lookup(item.id).zones || []) zones[zone]=(zones[zone]||0)+item.sets.length;
      for(const set of item.sets) {
        const {reps=0,weight=0,meters=0,seconds=0}=set;
        one.sets++; one.reps+=reps; one.meters+=meters; one.volume+=weight*reps;
        one.seconds+=seconds;
        if (meters && seconds) {one.timedMeters+=meters; one.timedSeconds+=seconds;}
        one.maxWeight=Math.max(one.maxWeight,weight);
        if (weight>0 && reps>=1 && reps<=10) one.best=Math.max(one.best,reps===1?weight:weight*(1+reps/30));
      }
    }
    // Do not attribute the entire workout duration to one discipline of a mixed session.
    one.duration=relevant.length===rows.length?w.duration:one.seconds;
    const day=daily[w.date]??={};
    for (const k of Object.keys(one)) {
      for (const dest of [result,day]) {
        dest[k]=(k==='maxWeight'||k==='best')?Math.max(dest[k]||0,one[k]):(dest[k]||0)+one[k];
      }
    }
  }
  return {...result,shown,daily,exercises:[...exercises],zones};
}

export function validateMeasurement(data) {
  const row={};
  for(const k of ['weight','waist','chest','hips','arm','thigh']) {
    const raw=String(data[k]??'').trim().replace(',','.');
    if (!raw) continue;
    if (!/^\d+(?:\.\d{1,2})?$/.test(raw) || +raw<=0 || +raw>1000) throw Error('Проверьте замеры. Введите значения больше нуля с точностью до сотых.');
    row[k]=+raw;
  }
  if (!Object.keys(row).length) throw Error('Заполните хотя бы один замер.');
  return row;
}

export function editHistoryEntry(w, data) {
  const title=data.title.trim(), duration=Number(data.duration);
  if (!title || !Number.isSafeInteger(duration) || duration<0) throw Error('Проверьте название и длительность.');
  const items=w.items.map((item,i)=>({...item,sets:item.sets.map((s,j)=>{
    const changed={...s};
    for (const k of ['reps','weight','meters','seconds']) {
      if (s[k]==null) continue;
      const raw=String(data[i+'-'+j+'-'+k]??'').trim().replace(',','.');
      if (!/^\d+(?:\.\d+)?$/.test(raw)||+raw>Number.MAX_SAFE_INTEGER||
          (+raw===0&&k!=='weight')||(['reps','seconds'].includes(k)&&!Number.isInteger(+raw)))
        throw Error('Проверьте подход '+(j+1)+'. Повторения и секунды должны быть целыми, ноль допустим только для веса.');
      changed[k]=+raw;
    }
    return changed;
  })}));
  return {...w,title,duration,items};
}

