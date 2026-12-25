// Keep unknown quantities absent. A subtotal with missing ingredients must never
// become a per-100 g label for a saved recipe.
export const mealKinds=['Завтрак','Обед','Ужин','Перекус'];
export const ratings={quality:'Качество сна',stress:'Стресс',soreness:'Мышечная усталость'};
const keys=['kcal','protein','fat','carbs'];
export function grams(raw){
 const value=String(raw??'').trim().replace(',','.');
 const n=Number(value);
 if(!/^\d+(\.\d+)?$/.test(value)||n<=0||n>100000)throw Error('Введите массу в граммах от 0,1 до 100 000.');
 if(n<0.1)throw Error('Минимальная масса 0,1 г.');
 return n;
}
export function portion(food,weight){
 const g=grams(weight);
 const row={name:food.name,grams:g};
 for(const k of keys)row[k]=food[k]==null?null:Math.round(food[k]*g/10)/10;
 return row;
}
export function recipe(name,rows,cookedWeight){
 if(!name.trim())throw Error('Введите название рецепта.');
 if(!rows.length)throw Error('Выберите хотя бы один ингредиент.');
 const mass=grams(cookedWeight||rows.reduce((n,row)=>n+grams(row.grams),0));
 const food={name:name.trim(),grams:mass,ingredients:rows};
 for(const k of keys)food[k]=rows.some(r=>r[k]==null)?null:rows.reduce((s,row)=>s+row[k],0)*100/mass;
 if(!keys.some(k=>food[k]!=null))throw Error('Нет общего заполненного показателя для всех продуктов.');
 return food;
}
export function readiness(day){
 if(!day?.energy||!day.recovery)return null;
 const factors=[day.energy,day.recovery,day.quality,day.stress?6-day.stress:null,day.soreness?6-day.soreness:null].filter(Boolean);
 return {score:Math.round(100*factors.reduce((s,v)=>s+v,0)/(5*factors.length)),count:factors.length};
}
export function repeatDay(list,old,uid){
 return [...list,...old.map((meal,i)=>({...meal,id:uid+'-'+i}))];
}
