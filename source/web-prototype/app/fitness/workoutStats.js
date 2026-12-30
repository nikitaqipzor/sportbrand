const pound = 0.45359237;
const ru = new Intl.NumberFormat('ru-RU', {maximumFractionDigits: 3, useGrouping:false});
export const kg = (number,unit) => unit==='lb' ? +(number*pound).toFixed(6) : number;
export const weightLabel = unit => unit==='lb' ? 'фунт.' : 'кг';
export const weightNumber = (number,unit) => ru.format(unit==='lb' ? number/pound : number);
export const weightText = (number,unit) => weightNumber(number,unit)+' '+weightLabel(unit);

export const clock = time => {
  const h = Math.floor(time / 3600);
  const parts = [Math.floor(time / 60) % 60, time % 60];
  if (h) parts.unshift(h);
  return parts.map(n => String(n).padStart(2, '0')).join(':');
};

export function result(set, unit) {
  const values = [
    set.weight != null && weightText(set.weight,unit),
    set.reps != null && set.reps + ' повт.',
    set.meters != null && ru.format(set.meters) + ' м',
    set.seconds != null && clock(set.seconds)
  ].filter(Boolean).join(set.weight == null ? ' · ' : ' × ');
  const details = [
    set.kind==='warmup' && 'разминка',
    set.kind==='drop' && 'дроп-сет',
    set.rpe && 'RPE '+set.rpe,
    set.rir!=null && 'RIR '+set.rir,
    set.laps && 'круги '+set.laps
  ].filter(Boolean);
  return [values,...details].join(' · ');
}

export function pace(set, sport) {
  if (!set.meters || !set.seconds) return '';
  return sport === 'bike' ? ru.format(+(set.meters*3.6/set.seconds).toFixed(1))+' км/ч'
    : clock(Math.round(set.seconds*100/set.meters))+' / 100 м';
}

export function priorSets(history,id) {
  return history.flatMap(entry=>entry.items.filter(item=>item.id===id).flatMap(i=>i.sets));
}

// Never award a record for a first observation or a warm-up.
export function recordText(sets,previous,unit) {
  const work = x => x.kind!=='warmup';
  const current = sets.filter(work);
  const past = previous.filter(work);
  for (const [key,label] of [['weight','вес'],['meters','дистанция'],['reps','повторения']]) {
    const best = rows => rows.reduce((n,x)=>Math.max(n,x[key]||0),0);
    const now = best(current);
    const old = best(past);
    if (!old || now<=old) continue;
    if (key==='reps' && current.some(x=>x.weight!=null)) continue;
    return 'Личный рекорд · '+label+' '+(key==='weight' ? weightText(now,unit) : ru.format(now)+(key==='meters'?' м':''));
  }
  return '';
}

export function totals(entry) {
  const sets = entry.items.flatMap(i=>i.sets);
  return {
    reps:sets.reduce((n,x)=>n+(x.reps||0),0),
    meters:sets.reduce((n,x)=>n+(x.meters||0),0),
    volume:sets.reduce((n,x)=>n+(x.weight||0)*(x.reps||0),0),
    count:sets.length
  };
}

// Use the targets saved with the session. A later calendar edit cannot change
// this result. Omit unprescribed replacements and any targets left behind
// when a session was shortened. Extra sets don't fill another exercise's gap.
export function mainSets(entries) {
  let recorded = 0, planned = 0;
  for (const entry of entries) {
    const rows = new Map();
    for (const item of entry.items) {
      const target = entry.targets?.[item.id];
      if (item.replaced || target?.phase !== 'main' ||
          !Number.isSafeInteger(target.sets) || target.sets < 1) continue;
      const done = item.sets.filter(s => s.kind !== 'warmup').length;
      rows.set(item.id, (rows.get(item.id) || 0) + done);
    }
    for (const [id, done] of rows) {
      const count = entry.targets[id].sets;
      planned += count;
      recorded += Math.min(done, count);
    }
  }
  return {recorded, planned};
}
