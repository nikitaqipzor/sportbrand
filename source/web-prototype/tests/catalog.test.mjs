import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildCatalog} from '../app/fitness/catalog.js';

const raw=JSON.parse(readFileSync(new URL('../app/fitness/db.json',import.meta.url)));
const {all,get,search,alternatives}=buildCatalog([...raw].reverse());
assert.equal(all.length,918);
assert.equal(new Set(all.map(x=>x.display)).size,918,'Ambiguous titles');
assert.equal(search().length,918);
for (const [sport,n] of Object.entries({gym:707,swim:76,bike:60,ball:75})) {
  assert.equal(search({sport}).length,n);
}
for(let sec=1;sec<=34;sec++){
 const actual=search({section:sec});
 assert.ok(actual.length && actual.every(id=>get(id).sec===sec));
}
assert.deepEqual(search({q:'тяга верхнего блока'}),[15,16,17,18]);
assert.deepEqual(search({q:'тяга верхнего блока нейтральным хватом'}),[16]);
assert.deepEqual(search({ids:[16,15]}),[16,15]);
assert.deepEqual(search({ids:[]}),[]);
assert.ok(search({q:'спина'}).every(i=>get(i).sport==='gym'));
assert.ok(search({q:'плавание на спине'}).every(i=>get(i).sport==='swim'));
for(const [q,id] of [['кроль',710],['гантели на спину',402],['ноги без оборудования',454],['фейс пул',29],['жим лежа',439],['жим лёжа',439],['накачать спину',15]]) {
  assert.equal(search({q})[0],id,q);
}
const found=search({zone:'back',gear:'dumbbell',level:'Начальный'});
assert.ok(found.includes(402) && found.every(i=>get(i).zones.includes('back')&&get(i).gear==='dumbbell'));
for(const i of [19,15,28,29,32,35]) {
 const first=alternatives(i,'busy')[0];
 assert.ok(first && get(first).gear!=='machine');
 assert.ok(!alternatives(i,'busy',[first]).includes(first));
}
for(const x of all) {
 assert.ok(x.variants.includes(x.id));
 assert.ok(x.variants.every(i=>get(i).family===x.family));
 assert.deepEqual(alternatives(x.id,'pain'),[]);
 for(const reason of ['busy','equipment','hard','dislike']) {
   const result=alternatives(x.id,reason);
   assert.equal(new Set(result.map(i=>get(i).family)).size,result.length);
   assert.ok(result.every(i=>get(i).sport===x.sport&&get(i).family!==x.family));
 }
}
console.log('PASS · 918 records, 34 sections, 4 sports, 4 replacement reasons, search, aliases, exclusions, pain');
