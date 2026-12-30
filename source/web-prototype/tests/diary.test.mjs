import assert from 'node:assert/strict';
import test from 'node:test';
import {monthCells,activate,appendSession,stats,schedule,editHistoryEntry,validateMeasurement,adherence} from '../app/fitness/diaryData.js';

import {mainSets} from '../app/fitness/workoutStats.js';

const gym={title:'Зал',ids:[1],targets:{1:{sets:3,weight:42.5}}},swim={title:'Вода',ids:[2]};
const today='2026-12-28',tomorrow='2026-12-29';
const lookup=id=>id===1?{sport:'gym',zones:['arms']}:{sport:'swim',zones:[]};
const entry={id:'a',title:'Микс',date:today,items:[{id:1,sets:[{weight:10,reps:4,rpe:6}]},{id:2,sets:[{meters:100,seconds:80}]}],duration:200};

test('Monday calendar crosses year and leap day',()=>{
 assert.ok(monthCells('2028-02-12').includes('2028-02-29'));
 assert.equal(monthCells('2027-01-05')[0],today);
});
test('copy, select, move and repeat sessions across year without losing siblings',()=>{
 const day=appendSession(gym,swim);
 assert.deepEqual(activate(day,1),{...gym,extra:[swim]});
 const opts={plans:{[today]:day,[tomorrow]:gym},today,date:today,destination:tomorrow};
 assert.throws(()=>schedule({...opts,mode:'move'}));
 assert.throws(()=>schedule({...opts,mode:'move',merge:true,activeDate:tomorrow}));
 const moved=schedule({...opts,mode:'move',merge:true});
 assert.deepEqual(moved.plans[today],{...gym,extra:[]});
 assert.deepEqual(moved.plans[tomorrow],day);
 const week=schedule({...opts,mode:'week',destination:'2027-01-04'});
 assert.deepEqual(week.plans['2027-01-04'],day);
 const repeat=schedule({...opts,mode:'repeat',destination:'2027-01-04',count:3});
 assert.equal(repeat.changes.at(-1),'2027-01-18');
 assert.deepEqual(adherence(opts.plans,[entry],[today,tomorrow]),{planned:3,completed:1});
});
test('mixed sport statistics never double count duration, weights or distance',()=>{
 const all=stats([entry],lookup),pool=stats([entry],lookup,'swim'),lift=stats([entry],lookup,'gym');
 assert.equal(all.duration,200);assert.equal(all.sets,2);assert.equal(all.volume,40);
 assert.equal(pool.duration,80);assert.equal(pool.volume,0);assert.equal(pool.meters,100);
 assert.equal(lift.meters,0);assert.equal(lift.zones.arms,1);assert.equal(lift.reps,4);
});
test('history corrections retain metadata and reject incomplete sets',()=>{
 const data={title:'Исправлено',duration:201,'0-0-reps':'6','0-0-weight':'32,5','1-0-seconds':70,'1-0-meters':100};
 const edited=editHistoryEntry(entry,data);
 assert.equal(edited.items[0].sets[0].weight,32.5);
 assert.equal(edited.items[0].sets[0].rpe,6);
 assert.throws(()=>editHistoryEntry(entry,{...data,'1-0-seconds':-1}));
 assert.equal(entry.items[0].sets[0].weight,10);
 assert.deepEqual(validateMeasurement({arm:'30,4',weight:'82'}),{arm:30.4,weight:82});
 assert.throws(()=>validateMeasurement({arm:'0'}));
});

test('attendance and planned working sets differ after a warm-up, extra sets or a replacement', () => {
  const targets = {
    1:{phase:'warmup',sets:1},2:{phase:'main',sets:2},3:{phase:'main',sets:3},
    4:{phase:'cooldown',sets:1},5:{phase:'main',sets:5},
    6:{phase:'main',sets:2},7:{phase:'main',sets:-1}
  };
  const items = [{id:1,sets:[{seconds:30}]},{id:2,sets:[{kind:'warmup'}]},
    {id:3,sets:[],skipped:true},{id:4,sets:[{seconds:10}]},
    {id:6,replaced:true,sets:[{}]},{id:7,sets:[{}]},{id:8,sets:[{}]}];
  const work={targets,items};
  assert.deepEqual(mainSets([work]),{recorded:0,planned:5});
  items.push({id:2,sets:[{},{},{}]});
  assert.deepEqual(mainSets([work]),{recorded:2,planned:5});
  assert.deepEqual(mainSets([entry,work,work]),{recorded:4,planned:10});
  assert.deepEqual(mainSets([entry]),{recorded:0,planned:0});
});
