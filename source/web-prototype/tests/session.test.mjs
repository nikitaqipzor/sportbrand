import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as S from '../app/fitness/session.js';

const restore = s => JSON.parse(JSON.stringify(s));

test('reload, pause, repeated resume and fractional rest seconds', () => {
  const session = S.start([19,15], 0);
  S.logSet(session,{weight:'32,5',reps:'10'},60,1000);
  S.pause(session,20500);
  S.pause(session,25000);
  assert.equal(S.elapsed(session,90000),20);
  assert.equal(S.restLeft(session,90000),41);
  assert.throws(()=>S.logSet(session,{weight:30,reps:2},0,91000));
  let restored=restore(session);
  S.resume(restored,120500);
  S.resume(restored,121500);
  assert.equal(S.elapsed(restored,122000),22);
  assert.equal(S.restLeft(restored,122000),39);
  assert.equal(S.restLeft(restored,165000),0);
  assert.equal(S.finish(restored,167000).duration,67);
  S.pause(restored,180000);
  assert.equal(S.finish(restored,240000).duration,80);
});

test('validate units and reject incomplete changes atomically', () => {
  assert.throws(()=>S.start([]));
  assert.throws(()=>S.start([null]));
  const s = S.start([15],0);
  S.logSet(s,{weight:'0',reps:9},20,20);
  const before=restore(s);
  for(const bad of [{},{weight:12},{weight:'',reps:3},{weight:'  ',reps:1},
    {weight:-1,reps:12},{reps:1.5},{reps:0},{meters:'-55'}, {meters:0,seconds:5},
    {meters:NaN}, {seconds:Infinity}, {reps:false},{reps:1,meters:10}]) {
    assert.throws(()=>S.logSet(s,bad));
  }
  assert.throws(()=>S.logSet(s,{reps:4},-1));
  assert.throws(()=>S.editSet(s,0,{seconds:2}));
  assert.throws(()=>S.removeSet(s,-1));
  assert.throws(()=>S.editSet(s,1,{reps:1}));
  assert.throws(()=>S.replaceExercise(s,15));
  assert.deepEqual(s,before);
  S.editSet(s,0,{weight:'12,5',reps:4});
  assert.deepEqual(s.items[0].sets,[{weight:12.5,reps:4}]);
  S.removeSet(s,0);
  assert.equal(S.restLeft(s,50),0);
  assert.equal(s.items[0].sets.length,0);
});

test('replacement keeps previous sets, undo survives JSON, history has no duplicates', () => {
  const template=[19,15,35];
  let s=S.start(template,10);
  S.logSet(s,{weight:40,reps:10},30,1200);
  S.replaceExercise(s,402);
  assert.equal(S.restLeft(s,1300),0);
  assert.deepEqual(s.items[0],{id:402,sets:[],done:false});
  s=restore(s);
  assert.equal(S.undoReplace(s),true);
  assert.equal(s.items[0].sets[0].weight,40);
  assert.deepEqual(s.archive,[]);
  assert.equal(S.undoReplace(s),false);
  S.replaceExercise(s,402);
  S.logSet(s,{weight:17.5,reps:11},0,3100);
  assert.equal(S.undoReplace(s),false);
  S.replaceExercise(s,107);
  s=restore(s);
  S.logSet(s,{reps:12},0,4000);
  assert.equal(S.advance(s),false);
  assert.equal(s.index,1);
  assert.equal(S.advance(s),false);
  assert.equal(s.items[1].skipped,true);
  S.logSet(s,{weight:10,reps:12},10,5000);
  assert.equal(S.advance(s),true);
  assert.equal(S.advance(s),true);
  assert.throws(()=>S.logSet(s,{weight:32,reps:1}));
  const record=S.finish(s,6000);
  assert.deepEqual(template,[19,15,35]);
  assert.deepEqual(record.items.map(x=>x.id),[19,402,107,15,35]);
  assert.deepEqual(record.items.flatMap(x=>x.sets.map(t=>t.reps)),[10,11,12,12]);
  assert.equal(record.id,S.finish(s,7000).id);
  s.items[0].sets[0].reps=999;
  assert.equal(record.items[2].sets[0].reps,12);
});

test('all catalogue entries have a supported logging format', () => {
  const rows=JSON.parse(readFileSync(new URL('../app/fitness/db.json',import.meta.url)));
  const modes={strength:{weight:20,reps:12},reps:{reps:12},seconds:{seconds:60},meters:{meters:50},ride:{meters:1000,seconds:120}};
  const byId={};
  for(const [id,sec,name,,eq,,,vol] of rows){
    const mode=S.units({name,sec,eq,vol});
    byId[id]=mode;
    const session=S.start([id]);
    S.logSet(session,modes[mode]);
    assert.deepEqual(session.items[0].sets[0],modes[mode]);
  }
  assert.equal(Object.keys(byId).length,918);
  for(const [id,expected] of Object.entries({
    19:'strength',107:'reps',198:'seconds',249:'seconds',298:'seconds',402:'strength',
    465:'reps',474:'seconds',479:'reps',495:'seconds',628:'meters',710:'meters',
    784:'seconds',819:'reps',890:'ride'
  }))assert.equal(byId[id],expected,'catalogue id '+id);
});

test('set metadata, type changes, warmups, RIR zero and undo after a reload',()=>{
  const s=S.start([19,15],0);
  s.items[0].form={draft:{weight:'32,5',reps:'8'}};
  S.recordAction(s,x=>S.logSet(x,{weight:'32,5',reps:8,kind:'warmup',rir:'0',rpe:'8'},60,1000));
  assert.equal(s.items[0].form,undefined);
  assert.deepEqual(s.items[0].sets[0],{weight:32.5,reps:8,kind:'warmup',rir:0,rpe:8});
  const reloaded=restore(s);
  S.recordAction(reloaded,x=>S.editSet(x,0,{weight:30,reps:8,kind:'drop'}));
  assert.equal(reloaded.items[0].sets[0].kind,'drop');
  S.recordAction(reloaded,x=>S.removeSet(x,0));
  assert.equal(S.undoAction(reloaded),true);
  assert.equal(reloaded.items[0].sets[0].kind,'drop');
  assert.equal(S.undoAction(reloaded),false);
  assert.equal(S.undoAction(s),true);
  assert.equal(s.items[0].form.draft.weight,'32,5');
  for(const bad of [{rpe:11},{rir:-1},{kind:'unknown'},{laps:0}]){
    assert.throws(()=>S.logSet(s,{reps:1,...bad}));
  }
  assert.equal(s.items[0].sets.length,0);
});

test('reordering remaps slots for previous sets, superset pair and undo',()=>{
  const s=S.start([19,15,35],0);
  S.logSet(s,{weight:17.5,reps:12},60,1000);
  S.replaceExercise(s,402);
  s.pair=[0,2];
  S.moveExercise(s,0,2);
  assert.equal(s.index,2);
  assert.deepEqual(s.pair,[2,1]);
  assert.deepEqual(S.finish(s).items.map(i=>i.id),[15,35,19,402]);
  assert.ok(S.undoReplace(s));
  assert.equal(s.items[2].sets.length,1);
  S.selectExercise(s,0);
  assert.equal(s.index,0);
  assert.equal(s.pair,null);
  S.advance(s);
  assert.ok(s.items[0].skipped);
  S.selectExercise(s,0);
  assert.equal(s.items[0].skipped,undefined);
  S.logSet(s,{reps:5});
  assert.equal(S.finish(s).items[0].sets[0].reps,5);
});

test('rest changes keep fractional seconds and respect pause',()=>{
  const s=S.start([19],0);
  S.logSet(s,{reps:8},60,0);
  S.changeRest(s,15,1550);
  assert.equal(s.restUntil,75000);
  S.pause(s,2000);
  assert.throws(()=>S.changeRest(s,-15,3000));
  S.resume(s,3000);
  S.changeRest(s,-15,3000);
  assert.equal(s.restUntil,61000);
  S.changeRest(s,-15,59000);
  assert.equal(s.restUntil,0);
});

test('summary retains notes, sports, timed laps and targets, omitting unfinished input',async()=>{
  const {pace,totals,result,recordText,weightText,kg}=await import('../app/fitness/workoutStats.js');
  const s=S.start([710,19],0);
  Object.assign(s,{note:'Вечер',effort:7,targets:{710:{sets:1}}});
  Object.assign(s.items[0],{sport:'swim',note:'Бассейн',form:{draft:{meters:10}}});
  S.logSet(s,{meters:200,seconds:180,laps:4},0,50);
  S.advance(s);
  S.logSet(s,{weight:32.5,reps:10},0,200000);
  const entry=S.finish(restore(s),230000);
  const first=entry.items[0];
  assert.equal(entry.effort,7);
  assert.equal(entry.note,'Вечер');
  assert.equal(entry.targets[710].sets,1);
  assert.equal(first.note,'Бассейн');
  assert.equal(first.form,undefined);
  assert.equal(first.sport,'swim');
  assert.equal(pace(first.sets[0],'swim'),'01:30 / 100 м');
  assert.equal(pace({meters:1000,seconds:120},'bike'),'30 км/ч');
  assert.deepEqual(totals(entry),{count:2,reps:10,meters:200,volume:325});
  assert.equal(result(entry.items[1].sets[0]),'32,5 кг × 10 повт.');
  assert.equal(recordText([{weight:32.5}],[]),'');
  assert.equal(recordText([{weight:32.5,kind:'warmup'}],[{weight:30}]),'');
  assert.match(recordText([{weight:32.5}],[{weight:30}]),/32,5 кг/);
  assert.equal(weightText(kg(50,'lb'),'lb'),'50 фунт.');
});

test('supersets alternate with rest only at round end and timed swim edits keep distance',()=>{
  const s=S.start([19,15]);
  assert.throws(()=>S.pairExercises(s,0));
  S.pairExercises(s,1);
  S.logInterval(s,{weight:30,reps:8},60,100);
  assert.equal(s.index,1);
  assert.equal(s.restUntil,0);
  S.logInterval(s,{weight:20,reps:8},60,5000);
  assert.equal(s.index,0);
  assert.equal(s.restUntil,65000);
  const swim=S.start([710]);
  S.logSet(swim,{meters:50});
  S.editSet(swim,0,{meters:50,seconds:60});
  assert.equal(swim.items[0].sets[0].seconds,60);
});
