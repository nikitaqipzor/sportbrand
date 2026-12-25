import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildCatalog} from '../app/fitness/catalog.js';
import raw from '../app/fitness/db.json' with {type:'json'};
const db=buildCatalog(raw);
test('Single transposition fallback honours filters and exact result order',()=>{
 assert.deepEqual(db.search({q:'тяга верхнего блока'}),[15,16,17,18]);
 assert.ok(db.search({q:'тяга верхенго блока'}).includes(15));
 assert.deepEqual(db.search({q:'тяга верхенго блока',sport:'swim'}),[]);
});
test('Custom index survives reinstall and does not alter reference rows',()=>{
 const custom={...db.get(19),name:'Моя гребля',id:10001,family:10001,variants:[10001]};
 db.installCustom([custom]);db.installCustom([custom]);
 assert.equal(db.search().length,919);
 assert.equal(db.search({q:'моя гребля'})[0],10001);
 assert.equal(db.get(10001).name,custom.name);
 db.installCustom([]);
 assert.equal(db.search().length,918);
 assert.equal(db.get(10001),undefined);
});
