import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import test, { after } from "node:test";
import { fileURLToPath } from "node:url";

import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";
import { motionAssets } from "../scripts/motion-assets.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const vite = await createServer({
  appType: "custom",
  configFile: false,
  plugins: [await motionAssets()],
  root,
  resolve: { alias: { "@": root } },
  // These one-shot SSR tests load the current sources once. Watching build
  // assets and browser traces on disk made parallel QA invalidate the graph.
  server: { middlewareMode: true, watch: null, hmr: false },
});

after(async () => {
  await vite.close();
});

async function readCssTree(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const contents = await Promise.all(
    entries.map(async (entry) => {
      const entryPath = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        return readCssTree(entryPath);
      }
      return entry.name.endsWith(".css") ? readFile(entryPath, "utf8") : "";
    }),
  );
  return contents.join("\n");
}

test("emits the catalog's animation and scrolling utilities", async () => {
  const css = await readCssTree(path.join(root, "dist"));

  assert.match(css, /--tw-enter-opacity/);
  assert.match(css, /scrollbar-width:\s*thin/);
  assert.match(css, /scrollbar-width:\s*none/);
  assert.match(css, /scrollbar-gutter:\s*stable/);
  assert.match(css, /scroll-fade-reveal-b/);
  assert.match(css, /mask-image:/);
  assert.match(css, /tw-shimmer/);
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
});

test("forwards progress semantics to the primitive", async () => {
  const { Progress } = await vite.ssrLoadModule("/components/ui/progress.tsx");
  const html = renderToStaticMarkup(React.createElement(Progress, { value: 37 }));

  assert.match(html, /aria-valuenow="37"/);
  assert.match(html, /aria-valuetext="37%"/);
  assert.match(html, /data-state="loading"/);
});

test("emits chart themes for the starter's media dark mode", async () => {
  const { ChartStyle } = await vite.ssrLoadModule("/components/ui/chart.tsx");
  const html = renderToStaticMarkup(
    React.createElement(ChartStyle, {
      id: "contract",
      config: {
        latency: { theme: { light: "#ffffff", dark: "#000000" } },
      },
    }),
  );

  assert.match(html, /\[data-chart=contract\]/);
  assert.match(html, /@media \(prefers-color-scheme: dark\)/);
  assert.doesNotMatch(html, /\.dark/);
});

test("renders sidebar skeletons deterministically", async () => {
  const { SidebarMenuSkeleton } = await vite.ssrLoadModule(
    "/components/ui/sidebar.tsx",
  );
  const first = renderToStaticMarkup(React.createElement(SidebarMenuSkeleton));
  const second = renderToStaticMarkup(React.createElement(SidebarMenuSkeleton));

  assert.equal(first, second);
  assert.match(first, /--skeleton-width:70%/);
});

test("exercise library, plan, saved result and replacement share one variant ID", async () => {
  const m = await vite.ssrLoadModule("/app/fitness/model.js");
  const flow = await vite.ssrLoadModule("/app/fitness/session.js");
  const { Today, Plan, Progress } = await vite.ssrLoadModule("/app/fitness/Diary.jsx");
  const { Library, Catalog, Exercise, Swap } = await vite.ssrLoadModule("/app/fitness/Library.jsx");
  const { default: Workout } = await vite.ssrLoadModule("/app/fitness/Workout.jsx");
  const render = (component, props) => renderToStaticMarkup(React.createElement(component, props));
  const today = "2026-12-12", state = m.initial(today);
  const { prefs, history } = state;
  const plan = state.plans[today];
  const day = render(Today, {state, today});
  assert.match(day, /Начать тренировку/);
  assert.match(day, /Верх тела/);
  const lib = render(Library, {zone:"back", side:"back", favorites:[], recents:[]});
  assert.match(lib, /data-zone="back"/);
  const filters = {...m.freshFilters(), zone:"back", q:"верхнего блока"};
  const listing = render(Catalog, {filters, prefs, favorites:[], recents:[]});
  assert.match(listing, /4 варианта/);
  const detail = render(Exercise, {id:16, history, favorites:[16]});
  assert.match(detail, /Удалить из избранного/);
  assert.match(detail, /Нейтральный хват/);
  assert.match(detail, /рукоять к верхней части груди/i);
  const original = [...plan.ids];
  const session = {...flow.start(original), date:today, title:plan.title, sport:plan.sport};
  flow.logSet(session,{weight:"42,5",reps:"8"});
  const swap = render(Swap,{id:19, reason:"busy", prefs, excluded:original});
  assert.match(swap, /Тяга гантели одной рукой/);
  flow.replaceExercise(session,402);
  const restored = JSON.parse(JSON.stringify(session));
  const workout = render(Workout,{session:restored, get:m.get, prefs, history, media:()=>null});
  assert.match(workout, /Отменить/);
  assert.match(workout, /Тяга гантели одной рукой/);
  assert.doesNotMatch(workout, /value="42[,.]5"/);
  assert.equal(flow.undoReplace(restored),true);
  flow.advance(restored);
  flow.replaceExercise(restored,16);
  flow.logSet(restored,{weight:25,reps:10});
  const done = m.complete({...state,active:restored});
  assert.deepEqual(done.plans[today].ids,original);
  assert.deepEqual(done.history[0].items.filter(x=>x.sets.length).map(x=>x.id),[19,16]);
  assert.equal(m.numSets(done.history[0]),2);
  assert.match(render(Plan,{state:done,date:today,today}), /25 кг/);
  assert.match(render(Progress,{entries:done.history}), /Верх тела/);
});

test("every exercise has a reachable card, its own search hits and a supported activity",async()=>{
 const m=await vite.ssrLoadModule("/app/fitness/model.js");
 const {Exercise,Catalog}=await vite.ssrLoadModule("/app/fitness/Library.jsx");
 const {guidedIDs}=await vite.ssrLoadModule("/app/fitness/Motion.jsx");
 const first=m.initial("2026-12-12");
 const render=(c,p)=>renderToStaticMarkup(React.createElement(c,p));
 const ids=m.search(), families=new Set(ids.map(i=>m.get(i).family));
 assert.equal(ids.length,918);
 assert.equal(families.size,823);
 const reached=new Set([...families].flatMap(i=>m.get(i).variants));
 assert.deepEqual(reached,new Set(ids));
 assert.equal(m.get(m.search({q:'на спине'})[0]).sport,'swim');
 assert.equal(m.get(m.search({q:'тренировка на спину'})[0]).sport,'gym');
 for(const id of ids){
   const ex=m.get(id);
   for(const q of [ex.name,ex.display])assert.ok(m.search({q}).includes(id),q);
   assert.deepEqual(m.search({q:String(id)}),[id]);
   const html=render(Exercise,{id,history:[],favorites:[],cta:'Добавить в план'});
   assert.ok(html.includes('Добавить в план')&&html.includes('№ '+id+'<'),String(id));
   assert.equal(html.includes('<video'),guidedIDs.includes(id));
   assert.equal(html.includes('row-pair.webp'),id===19);
   if(id===19)assert.match(html,/Сравнить/);
   if(guidedIDs.includes(id)){
    for(const ext of ['mp4','webp']){
     const url='/technique/'+id+'.'+ext;
     assert.ok(html.includes(url));
     assert.ok((await readFile(path.join(root,'dist/client',url))).length>1000);
    }
   }
 }
 assert.equal(guidedIDs.length,918);
 assert.ok(first.plans['2026-12-12'].ids.every(i=>guidedIDs.includes(i)));
 const shown=render(Catalog,{filters:{...m.freshFilters(),video:true},prefs:first.prefs,favorites:[],recents:[]});
 assert.equal((shown.match(/class="exercise-row"/g)||[]).length,24);
});

test("daily food entries: previous data, partial totals, edits, deletion, comma decimals and goals",async()=>{
 const j=await vite.ssrLoadModule('/app/fitness/journal.js');
 const m=await vite.ssrLoadModule('/app/fitness/model.js');
 const {default:Support}=await vite.ssrLoadModule('/app/fitness/Support.jsx');
 const today="2026-12-12",state=m.initial(today);
 const {prefs}=state;
 prefs.proteinGoal=120;
 assert.equal(j.dailyGoals(prefs).protein,120);
 const old=[{name:"Рис",protein:5,id:'old',kcal:170}];
 const list=j.putMeal(old,{name:'Каша',fat:'6,5',protein:'12,2',carbs:'32',kcal:''},'new');
 assert.deepEqual(j.totals(list),{protein:{value:17.2,missing:0},carbs:{value:32,missing:1},fat:{value:6.5,missing:1},kcal:{value:170,missing:1}});
 const changed=j.putMeal(list,{...list[1],fat:'0',protein:''});
 assert.equal(changed.length,2);
 assert.equal(j.totals(changed).fat.value,0);
 assert.deepEqual(j.totals(changed).protein,{value:5,missing:1});
 assert.deepEqual(j.totals(old).carbs,{value:null,missing:1});
 assert.throws(()=>j.putMeal(list,{name:'Тесто',fat:'-3'}));
 assert.throws(()=>j.putMeal(list,{name:'Каша'}));
 assert.throws(()=>j.parseNutrients({protein:'0'},true));
 assert.deepEqual(j.parseNutrients({carbs:'80',protein:''},true),{carbs:80,fat:null,protein:null,kcal:null});
 for(const meals of [[],list,changed]){
  prefs.food[today]=meals;
  const html=renderToStaticMarkup(React.createElement(Support,{...state,page:'nutrition',today}));
  assert.ok(html.includes('Углеводы')&&html.includes('Жиры'));
  assert.equal(html.includes('Каша'),!!meals.length);
  assert.equal(html.includes('Сумма по заполненным полям'),!!meals.length);
  const answer=j.brief({...state,today})[3][1];
  assert.equal(answer.includes('102,8 г'),meals===list);
  assert.equal(answer.includes('До вашей цели'),meals===list);
 }
 assert.deepEqual(j.without({[today]:list,old},today),{old});
});

test("recovery and coach use filled dates and actual sets, including paused replacements",async()=>{
 const j=await vite.ssrLoadModule('/app/fitness/journal.js');
 const m=await vite.ssrLoadModule('/app/fitness/model.js');
 const S=await vite.ssrLoadModule('/app/fitness/session.js');
 const {default:Support}=await vite.ssrLoadModule('/app/fitness/Support.jsx');
 const today='2026-12-12',state=m.initial(today);
 const prev={sleep:6,energy:3,recovery:2,note:''};
 assert.equal(j.weekCheckins({},today),null);
 for(const x of [{sleep:''},{sleep:25},{energy:0},{energy:6},{recovery:2.5}])assert.throws(()=>j.checkin({...prev,...x}));
 state.prefs.checkins={'2026-12-05':{...prev,sleep:2},'2026-12-06':prev,[today]:j.checkin({sleep:'7,5',energy:5,recovery:2,note:' Сегодня '})};
 assert.deepEqual(j.weekCheckins(state.prefs.checkins,today),{count:2,sleep:6.8,energy:4,recovery:2});
 const view=(state,page)=>renderToStaticMarkup(React.createElement(Support,{...state,today,page}));
 assert.match(view(state,'wellness'),/Заполнено дней: 2 из 7/);
 state.active={...S.start([19,15]),date:today,title:"Верх",sport:"gym"};
 S.logSet(state.active,{weight:40,reps:8});
 S.replaceExercise(state.active,402);
 S.pause(state.active);
 const live=view(state,'coach');
 assert.ok(live.includes('На паузе')&&live.includes('Тяга гантели одной рукой')&&live.includes('Записей: 1'));
 const done=m.complete(state);
 assert.match(view(done,'coach'),/завершено занятий: 1/);
 assert.match(j.brief({...done,today})[1][1],/отрезков: 1/);
 assert.match(j.brief({...done,today})[2][1],/7,5 ч/);
});
