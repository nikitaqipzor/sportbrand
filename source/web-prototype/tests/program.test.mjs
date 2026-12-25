import {test} from 'node:test';
import assert from 'node:assert/strict';
import data from '../app/fitness/db.json' with {type:'json'};
import {buildCatalog} from '../app/fitness/catalog.js';
import {goals,defaults,generate,applyProgram,extendProgram,missedDay,reschedule,plus} from '../app/fitness/program.js';
import {units} from '../app/fitness/session.js';

const {all,get}=buildCatalog(data);
const prefs={...defaults({onboarded:false}),onboarded:true};
const start='2026-12-25';
const build=(p={},history=[])=>generate({...prefs,...p},start,all,history);

test('programme calendar across a year boundary, leap day, schedules and four sports',()=>{
  assert.equal(plus('2028-02-28',1),'2028-02-29');
  const sports=['gym','bike','swim','ball'];
  for(const weeks of [4,8,12]) {
    const p=build({sports,weeks,days:[0,1,5],minutes:30});
    assert.equal(p.program.end,plus(start,7*weeks-1));
    assert.equal(Object.keys(p.plans).length,weeks*3);
    Object.entries(p.plans).forEach(([day,w],index)=>{
      assert.ok([1,2,6].includes(new Date(day).getUTCDay()));
      assert.equal(w.sport,sports[index%4]);
      assert.ok(w.minutes<=30);
      assert.ok(w.ids.length>0);
      assert.equal(new Set(w.ids.map(id=>get(id).family)).size,w.ids.length);
      for(const id of w.ids){
        const ex=get(id);
        assert.equal(ex.sport,w.sport);
        assert.equal(ex.level,prefs.level);
        const target=w.targets[id];
        assert.ok(target.sets>0);
        assert.ok(target[({strength:'reps',reps:'reps',seconds:'seconds',meters:'meters',ride:'meters'})[units(ex)]]>0);
      }
    });
  }
});

test('home training, split, goals, exclusions and pain restrictions',()=>{
  const request={place:'home',gear:['body','machine'],preferred:[454,465],excluded:[454]};
  const a=build(request);
  assert.deepEqual(build(request),a);
  for(const plan of Object.values(a.plans)) {
    assert.ok(plan.ids.includes(465));
    for(const id of plan.ids) {
      assert.equal(get(id).gear,'body');
      assert.notEqual(get(id).family,get(454).family);
    }
  }
  for(const goal of goals) for(const split of ['upper','full','push','custom']) {
    const p=build({goal,split,minutes:15,level:'Средний'});
    assert.ok(!p.error,p.error);
    for(const w of Object.values(p.plans))assert.ok(w.minutes<=15);
  }
  assert.ok(build({limits:['Колени']}).error);
  assert.ok(build({painNow:true}).error);
  assert.ok(build({excluded:all.map(x=>x.id)}).error);
  assert.ok(build({days:[]}).error);
  assert.ok(build({sports:['mixed']}).error);
});

test('prescription reflects real logged sets, progression and a deload',()=>{
  const p=build({preferred:[1]},[{date:'2026-12-20',items:[{id:1,sets:[{reps:6,weight:15},{reps:6,weight:15},{reps:6,weight:15},{reps:10,weight:5,kind:'warmup'}]}]}]);
  const first=p.plans[start].targets[1];
  assert.equal(first.weight,15);
  assert.equal(p.plans[plus(start,7)].targets[1].reps,7);
  assert.ok(p.plans[plus(start,21)].targets[1].sets<first.sets);
  assert.ok(p.plans[plus(start,21)].light);
});

test('generation preserves active, completed, additional and manually planned sessions',()=>{
  const a=build();
  const dates=Object.keys(a.plans);
  const manual={ids:[1],sport:'gym',title:'Своя',minutes:15};
  const state={prefs,plans:Object.fromEntries(dates.map(d=>[d,{...manual,extra:[manual]}])),history:[{date:dates[1],items:[]}],active:{date:start}};
  assert.deepEqual(applyProgram(state,a).plans,state.plans);
  const updated=applyProgram(state,a,true);
  assert.deepEqual(updated.plans[start],state.plans[start]);
  assert.deepEqual(updated.plans[dates[1]],state.plans[dates[1]]);
  assert.deepEqual(updated.plans[dates[2]].extra,[manual]);
  assert.notEqual(updated.plans[dates[2]].title,manual.title);
  const next=plus(a.program.end,1);
  assert.equal(extendProgram({...state,...updated},next,all),null);
  const extended=extendProgram({...state,...updated,active:null},next,all);
  assert.equal(extended.program.start,next);
  assert.deepEqual(extended.plans[start],state.plans[start]);
});

test('moving a missed workout is non-destructive on a conflict',()=>{
  const state={prefs,...build(),history:[],active:null};
  const today=plus(start,1);
  assert.equal(missedDay(state,today),start);
  assert.equal(reschedule(state,start,plus(start,3),today),null);
  const moved=reschedule(state,start,today,today);
  assert.equal(moved.plans[start],undefined);
  assert.deepEqual(moved.plans[today].ids,state.plans[start].ids);
});
