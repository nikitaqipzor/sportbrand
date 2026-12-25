import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {grams,portion,recipe,readiness,repeatDay} from '../app/fitness/journalTools.js'

test('food catalogue has stable IDs and portion size accepts comma decimal',()=>{
 const foods=JSON.parse(readFileSync(new URL('../app/fitness/foods.json',import.meta.url)))
 assert.equal(foods.length,20)
 assert.equal(new Set(foods.map(f=>f.id)).size,20)
 for(const food of foods){
   const serving=portion(food,100)
   for(const k of ['kcal','protein','fat','carbs']){
     assert.ok(Number.isFinite(food[k])&&food[k]>=0)
     assert.equal(serving[k],Math.round(food[k]*10)/10)
   }
 }
 assert.equal(grams('42,5'),42.5)
 for(const raw of ['','1e2','-5','0',0.01,100001,NaN])assert.throws(()=>grams(raw))
})

test('recipe adjusts for cooked weight without inventing missing nutrients',()=>{
 const rows=[portion({name:'A',kcal:100,protein:16},150),portion({name:'B',kcal:80,fat:2},50)]
 const food=recipe('Суп',rows,'250')
 assert.equal(food.kcal,76)
 assert.equal(food.protein,null)
 assert.equal(food.fat,null)
 assert.equal(portion(food,125).kcal,95)
 assert.equal(recipe('Суп',rows,'').grams,200)
 assert.throws(()=>recipe('Суп',[],''))
 assert.throws(()=>recipe('Суп',[portion({fat:4},100),portion({kcal:80},50)],''))
})

test('copying day keeps previous entries untouched and creates independent IDs',()=>{
 const old=[{name:'A',id:'old1'},{name:'B',id:'old2'}]
 const copy=repeatDay([{id:'current'}],old,'new')
 assert.deepEqual(copy.map(x=>x.id),['current','new-0','new-1'])
 copy[1].name='Changed'
 assert.equal(old[0].name,'A')
})

test('readiness uses only available self-ratings and reverses stress and soreness',()=>{
 assert.equal(readiness({sleep:8}),null)
 assert.deepEqual(readiness({energy:3,recovery:4}),{score:70,count:2})
 assert.deepEqual(readiness({energy:3,recovery:4,quality:5,stress:5,soreness:1}),{score:72,count:5})
})
