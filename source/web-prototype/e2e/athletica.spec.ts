import {test,expect,type Page} from '@playwright/test';
import {readFile} from 'node:fs/promises';

const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true});
const nav=(page:Page,name:string)=>page.getByRole('navigation').getByRole('button',{name,exact:true}).click();
const heading=(page:Page,name:string)=>page.getByRole('heading',{name,exact:true});
const click=(page:Page,name:string)=>button(page,name).click();
async function demo(page:Page) {
  await page.goto('/');
  await click(page,'Пропустить настройку');
  await expect(heading(page,'Сегодня')).toBeVisible();
}

const failures=new WeakMap<Page,string[]>();
test.beforeEach(async({page})=>{
  const errors:string[]=[];
  failures.set(page,errors);
  page.on('pageerror',e=>errors.push(e.message));
});
test.afterEach(async({page})=>{
  expect(failures.get(page),'Uncaught browser exceptions').toEqual([]);
});

test('personal programme, draft persistence and calendar',async({page})=>{
  await page.goto('/');
  await page.getByLabel('Имя',{exact:true}).fill('Анна');
  await click(page,'Далее');
  await page.getByRole('group',{name:'Основная цель'}).getByText('Улучшить выносливость',{exact:true}).click();
  await click(page,'Далее');
  await expect(heading(page,'Ваш ритм недели')).toBeVisible();
  await page.reload();
  await expect(heading(page,'Ваш ритм недели')).toBeVisible();
  await click(page,'8 недель');
  await click(page,'Далее');
  await click(page,'Дома');
  await click(page,'Далее');
  await click(page,'Собрать программу');
  await expect(page.locator('details.pg-week')).toHaveCount(8);
  await expect(page.locator('.pg-banner')).toContainText('Улучшить выносливость');
  await click(page,'Применить программу');
  await expect(heading(page,'Мой план')).toBeVisible();
  await click(page,'Месяц');
  await click(page,'Следующий месяц');
  await click(page,'Прошлый месяц');
  await click(page,'Неделя');
  await page.reload();
  await expect(heading(page,'Привет, Анна!')).toBeVisible();
  await nav(page,'Профиль');
  await click(page,'Настроить программу');
  await expect(button(page,'Изменить программу')).toBeVisible();
});

test('pain pauses automated planning',async({page})=>{
  await page.goto('/');
  for(let i=0;i<4;i++)await click(page,'Далее');
  await page.getByLabel('Сейчас есть боль при движении').check();
  await click(page,'Собрать программу');
  await expect(page.getByRole('alert')).toContainText('автоподбор приостановлен');
  await expect(button(page,'Применить программу')).toHaveCount(0);
});

test('fractional weight, edit, rest, pause, reload, summary and progress',async({page})=>{
  await demo(page);
  await click(page,'Начать тренировку');
  await page.locator('input[name=weight]').fill('32,5');
  await page.locator('input[name=reps]').fill('10');
  await click(page,'Записать подход');
  await click(page,'Исправить запись 1');
  await page.locator('input[name=reps]').fill('8');
  await click(page,'Сохранить изменения');
  await click(page,'Пауза');
  await expect(button(page,'Продолжить')).toBeVisible();
  await page.reload();
  await expect(button(page,'Продолжить')).toBeVisible();
  await expect(page.locator('main')).toContainText('32,5');
  await click(page,'Продолжить');
  await click(page,'Завершить');
  await click(page,'Сохранить и завершить');
  await expect(heading(page,'Итоги занятия')).toBeVisible();
  await expect(page.locator('main')).toContainText('260');
  await nav(page,'Прогресс');
  await expect(heading(page,'История занятий')).toBeVisible();
  await expect(page.locator('main')).toContainText('Верх тела');
  await page.reload();
  await expect(page.locator('main')).toContainText('Сегодня завершено занятий');
});

test('catalogue search, card and favourites',async({page})=>{
  await demo(page);
  await nav(page,'Библиотека');
  await page.getByLabel('Поиск по всей библиотеке').fill('19');
  await click(page,'Найти');
  await expect(page.getByRole('status')).toContainText('Найдено: 1');
  await page.locator('.exercise-open').click();
  await click(page,'Сохранить в избранное');
  await nav(page,'Библиотека');
  await click(page,'Избранное · 1');
  await expect(page.locator('.exercise-open')).toHaveCount(1);
});

test('theme, backup round trip and invalid JSON rejection',async({page})=>{
  await demo(page);
  await nav(page,'Профиль');
  await click(page,'Настройки и данные');
  await click(page,'Тёмная');
  await expect(button(page,'Тёмная')).toHaveAttribute('aria-pressed','true');
  const pending=page.waitForEvent('download');
  await click(page,'Скачать дневник · JSON');
  const file=await pending;
  expect(file.suggestedFilename()).toMatch(/\.json$/);
  const input=page.locator('input[type=file][accept=".json"]');
  await input.setInputFiles({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from('{}')});
  await expect(page.getByText('Заменить дневник?')).toHaveCount(0);
  const saved=JSON.parse(await readFile((await file.path())!, 'utf8'));
  for(const patch of [{excluded:'bad'},{days:'bad'},{pantry:[{id:'x',name:42}]},{favoriteFoods:{}},{focuses:{0:'legs'}},{food:{'2026-12-25':[{name:'Еда',protein:'bad'}]}}]) {
    const damaged=structuredClone(saved);
    Object.assign(damaged.data.prefs,patch);
    await input.setInputFiles({name:'damaged.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(damaged))});
    await expect(page.getByText('Файл дневника повреждён или несовместим',{exact:true})).toBeVisible();
    await expect(page.getByText('Заменить дневник?')).toHaveCount(0);
    await expect(button(page,'Тёмная')).toHaveAttribute('aria-pressed','true');
  }
  for(const patch of [{programDraft:{step:3,form:{days:'bad',sports:[]}}},{program:{start:'bad',end:'bad',weeks:4,autoExtend:true}}]) {
    const damaged={...saved,data:{...saved.data,...patch}};
    await input.setInputFiles({name:'damaged-cycle.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(damaged))});
    await expect(page.getByText('Файл дневника повреждён или несовместим',{exact:true})).toBeVisible();
    await expect(page.getByText('Заменить дневник?')).toHaveCount(0);
  }
  await input.setInputFiles(await file.path());
  await expect(page.getByText('Заменить дневник?')).toBeVisible();
  await click(page,'Светлая');
  await click(page,'Восстановить копию');
  await expect(heading(page,'Сегодня')).toBeVisible();
  await nav(page,'Профиль');
  await click(page,'Настройки и данные');
  await expect(button(page,'Тёмная')).toHaveAttribute('aria-pressed','true');
});

for(const [width,height] of [[320,568],[360,800],[390,844],[430,932],[768,1024],[1440,900]]) {
  test('responsive sections '+width+'x'+height,async({page},info)=>{
    await page.setViewportSize({width,height});
    const check=async(screen:string)=>{
      await page.screenshot({path:info.outputPath(screen+'.png'),animations:'disabled'});
      const overflow=await page.evaluate(()=>document.documentElement.scrollWidth - innerWidth);
      expect.soft(overflow,screen+' horizontal overflow').toBeLessThanOrEqual(1);
    };
    await page.goto('/');
    await expect(heading(page,'Расскажите о себе')).toBeVisible();
    await check('onboarding');
    await click(page,'Пропустить настройку');
    await check('today');
    await click(page,'Начать тренировку');
    await expect(page.locator('input[name=weight]')).toBeVisible();
    await check('workout');
    await click(page,'Завершить');
    await click(page,'Завершить без записи');
    for(const [id,name] of [['plan','План'],['library','Библиотека'],['progress','Прогресс'],['profile','Профиль']]) {
      await nav(page,name);
      await expect(heading(page,id==='plan'?'Мой план':name)).toBeVisible();
      await check(id);
    }
  });
}

test('mixed plan, user template, date change, undo and substitution',async({page})=>{
  await demo(page);
  await nav(page,'План');
  await click(page,'Добавить упражнение');
  await page.getByLabel('Поиск упражнений').fill('710');
  await page.locator('.exercise-open').click();
  await click(page,'Добавить на сегодня');
  await expect(page.locator('main')).toContainText('Смешанная');
  await click(page,'Сохранить как шаблон');
  await expect(page.getByText('Шаблон сохранён')).toBeVisible();
  await click(page,'Перенос и копирование');
  const date=page.locator('input[name=day]');
  const min=await date.getAttribute('min');
  const future=new Date(Date.parse(min!)+14*86400000).toISOString().slice(0,10);
  await date.fill(future);
  await click(page,'Применить расписание');
  await expect(page.locator('main')).toContainText('Смешанная');
  await click(page,'Отменить');
  await nav(page,'План');
  await click(page,'Заменить: Обратная бабочка');
  await button(page,'Выбрать').first().click();
  await expect(heading(page,'Мой план')).toBeVisible();
  await expect(button(page,'Заменить: Обратная бабочка')).toHaveCount(0);
});

test('manual food, edits, recovery and coach using local records',async({page})=>{
  await demo(page);
  await page.locator('.railmore').getByText('Питание',{exact:true}).click();
  await page.getByLabel('Блюдо или приём пищи').fill('Омлет');
  await page.locator('form').filter({has:page.getByLabel('Блюдо или приём пищи')}).getByLabel('Белки, г',{exact:true}).fill('18,5');
  await click(page,'Добавить');
  await click(page,'Изменить: Омлет');
  await page.locator('form').filter({has:page.getByLabel('Блюдо или приём пищи')}).getByLabel('Белки, г',{exact:true}).fill('24,5');
  await click(page,'Сохранить изменения');
  await expect(page.locator('main')).toContainText('24,5');
  await page.locator('.railmore').getByText('Восстановление',{exact:true}).click();
  await page.getByLabel('Сколько часов вы спали?').fill('7,5');
  for(const [name,n] of [['Энергия','4'],['Восстановление','3']]) {
    await page.getByRole('group',{name,exact:true}).getByText(n,{exact:true}).click();
  }
  await click(page,'Сохранить');
  await expect(page.locator('main')).toContainText('7,5');
  await page.locator('.railmore').getByText('Тренер',{exact:true}).click();
  await click(page,'Что с питанием?');
  await expect(page.locator('main')).toContainText('24,5');
  await page.getByLabel('Вопрос тренеру').fill('У меня 30 минут');
  await click(page,'Отправить');
  await click(page,'Применить к плану');
  await click(page,'Отменить изменение плана');
  await nav(page,'Сегодня');
  await expect(page.locator('main')).toContainText('65 мин');
});

test('new free session without changing the scheduled workout',async({page})=>{
  await demo(page);
  await click(page,'Свободная тренировка');
  await page.getByLabel('Поиск упражнений').fill('454');
  await page.locator('.exercise-open').click();
  await click(page,'Начать с этого упражнения');
  await page.locator('input[name=reps]').fill('12');
  await click(page,'Записать подход');
  await click(page,'Завершить тренировку');
  await click(page,'Сохранить и завершить');
  await expect(page.locator('main')).toContainText('Свободная тренировка');
  await nav(page,'План');
  await expect(page.locator('main')).toContainText('Верх тела');
});

test('v3 diary migration keeps preferences after a second launch',async({page})=>{
  // Create only an isolated fixture. No access to a pre-existing browser profile.
  await page.addInitScript(()=>{
    const key='athletica:athlete:v3';
    if(!localStorage.getItem(key)) localStorage.setItem(key,JSON.stringify({
      prefs:{name:'Тест',goal:'Стать сильнее',limits:[],sports:['gym'],gear:['body'],rest:45,food:{},checkins:{}},
      favorite:[454],recent:[],plans:{},history:[],active:null,templates:[]
    }));
  });
  await page.goto('/');
  await expect(heading(page,'Привет, Тест!')).toBeVisible();
  await nav(page,'Библиотека');
  await click(page,'Избранное · 1');
  await expect(page.locator('.exercise-open')).toHaveCount(1);
  await click(page,'Удалить из избранного');
  await expect(page.locator('.exercise-open')).toHaveCount(0);
  await page.reload();
  await nav(page,'Библиотека');
  await expect(button(page,'Избранное · 0')).toBeVisible();
});

test('daily session remains available without network after PWA install',async({page,context})=>{
  await demo(page);
  await page.waitForFunction(()=>!!navigator.serviceWorker?.controller,undefined,{timeout:12000});
  await context.setOffline(true);
  await page.reload();
  await expect(heading(page,'Сегодня')).toBeVisible();
  await click(page,'Начать тренировку');
  await expect(page.locator('input[name=weight]')).toBeVisible();
});


test('custom exercise survives a reload and can be added to plan',async({page})=>{
  await demo(page);
  await nav(page,'Библиотека');
  await page.getByText(/Свои упражнения · 0/).click();
  await page.locator('input[name=name]').fill('Тестовая тяга');
  await click(page,'Создать упражнение');
  await click(page,'Добавить на сегодня');
  await page.reload();
  await nav(page,'План');
  await expect(page.locator('main')).toContainText('Тестовая тяга');
});
test('coach preview stays local until confirmed, pain blocks changes',async({page})=>{
  await demo(page);
  await page.locator('.railmore').getByText('Тренер',{exact:true}).click();
  await click(page,'У меня 30 минут');
  await expect(button(page,'Применить к плану')).toBeVisible();
  await click(page,'Отмена');
  await page.getByLabel('Вопрос тренеру').fill('Болит плечо, хочу 20 минут');
  await click(page,'Отправить');
  await expect(page.locator('main')).toContainText('Прервите движение');
  await expect(button(page,'Применить к плану')).toHaveCount(0);
  await nav(page,'Сегодня');
  await expect(page.locator('main')).toContainText('65 мин');
});
test('technique videos across all sports: playback, slow mode and offline replay',async({page,context})=>{
  await demo(page)
  await page.evaluate(async()=>{await navigator.serviceWorker.ready})
  await page.reload()
  for (const id of [1,19,710,784,918,1]){
    await nav(page,'Библиотека')
    await page.getByLabel('Поиск по всей библиотеке').fill(String(id))
    await click(page,'Найти')
    await page.locator('.exercise-open').click()
    const model=page.locator('.model3d')
    if(await model.count()){
      await expect(model.getByText('Загрузка 3D…')).toHaveCount(0)
      if(await model.count())await page.getByText('Открыть видео со схемой').click()
    }
    const video=page.locator('video')
    await expect(video).toHaveAttribute('src','/technique/'+id+'.mp4')
    await click(page,'Смотреть')
    await expect.poll(()=>video.evaluate(v=>(v as HTMLVideoElement).currentTime)).toBeGreaterThan(.05)
    await click(page,'0,5×')
    await expect(video).toHaveJSProperty('playbackRate',.5)
    await click(page,'В начало')
    await expect(video).toHaveJSProperty('paused',true)
    if(id===918)await context.setOffline(true)
  }
  await context.setOffline(false)
})

test('3D exercise on mobile: controls, full viewport, catalog and offline',async({page,context})=>{
  await page.setViewportSize({width:390,height:844})
  await demo(page)
  await page.evaluate(async()=>{await navigator.serviceWorker.ready})
  await page.goto('/?demo=squat#3d-426')
  const stage=page.locator('.modelstage')
  await expect(stage).toBeVisible()
  await expect(stage.getByText('Загрузка 3D…')).toHaveCount(0)
  await click(page,'Пауза 3D')
  await click(page,'1×')
  await expect(button(page,'0.5×')).toBeVisible()
  await click(page,'Развернуть 3D')
  const panel=page.locator('.modelwide')
  await expect(panel).toBeVisible()
  await expect.poll(async()=>Math.round((await panel.boundingBox())?.height||0)).toBe(844)
  await click(page,'Сзади')
  await expect(button(page,'Углы суставов')).toHaveAttribute('aria-pressed','false')
  await click(page,'Углы суставов')
  await expect(button(page,'Углы суставов')).toHaveAttribute('aria-pressed','true')
  await click(page,'Углы суставов')
  await expect(button(page,'Углы суставов')).toHaveAttribute('aria-pressed','false')
  await page.keyboard.press('Escape')
  await expect(panel).toHaveCount(0)
  await click(page,'Запустить 3D')
  await page.goto('/?demo=library#3d')
  await expect(page.getByText('Найдено: 918')).toBeVisible()
  await context.setOffline(true)
  await page.goto('/#3d-859')
  await expect(stage).toBeVisible()
  await expect(stage.getByText('Загрузка 3D…')).toHaveCount(0)
  await expect(button(page,'Пауза 3D')).toBeVisible()
  await context.setOffline(false)
})

test('two fingers scale the paused frame without rotating it', async ({page, context}) => {
  await page.setViewportSize({width:390,height:844})
  await demo(page)
  await page.goto('/?demo=squat#3d-426')
  await click(page,'Пауза 3D')
  await click(page,'Развернуть 3D')
  const stage=page.locator('.modelwide .modelstage')
  const box=await stage.boundingBox()
  if (!box) throw Error("Missing studio")
  const phase=await page.getByLabel('Фаза движения').inputValue()
  const x=box.x+box.width/2, y=box.y+box.height/2
  const touchPoints=(a:number)=>[{x:x-a,y,id:1},{x:x+a,y,id:2}]
  const client=await context.newCDPSession(page)
  await client.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2})
  const original=await stage.screenshot()
  await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:touchPoints(50)})
  await client.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:touchPoints(60)})
  await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  await expect.poll(async()=> (await stage.screenshot()).equals(original)).toBe(false)
  await click(page,'Отдалить')
  await expect.poll(async()=> (await stage.screenshot()).equals(original)).toBe(true)
  await expect(page.getByLabel('Фаза движения')).toHaveValue(phase)
  await client.detach()
})

test('3D movement gallery covers each sport and close-up articulation',async({page},info)=>{
  await demo(page)
  for (const id of [426,439,210,682,744,812,859,498,217,349]){
    await page.goto('/?check='+id+'#3d-'+id)
    const stage=page.locator('.modelstage')
    await expect(stage).toBeVisible()
    await expect(stage.getByText('Загрузка 3D…')).toHaveCount(0)
    await click(page,'Пауза 3D')
    const timeline=page.getByRole('slider',{name:'Фаза движения'})
    await timeline.click({position:{x:Math.round((await timeline.boundingBox())!.width*.47),y:5}})
    await expect(button(page,'Запустить 3D')).toBeVisible()
    await stage.screenshot({path:info.outputPath('pose-'+id+'.png')})
  }
})

test('get-up support phases',async({page},info)=>{
  await demo(page)
  await page.goto('/?review=getup#3d-349')
  const stage=page.locator('.modelstage')
  await expect(stage).toBeVisible()
  await expect(stage.getByText('Загрузка 3D…')).toHaveCount(0)
  await click(page,'Пауза 3D')
  await click(page,'Углы суставов')
  const timeline=page.getByRole('slider',{name:'Фаза движения'})
  for(const percent of [1,16,25,33,42,50]){
    await timeline.click({position:{x:Math.round((await timeline.boundingBox())!.width*percent/100),y:5}})
    await stage.screenshot({path:info.outputPath('support-'+percent+'.png')})
  }
})

test('OptiTrack library and anatomical skin work with both sources',async({page},info)=>{
  await demo(page)
  await page.goto('/?measured=1#mocap')
  await expect(page.getByText('Найдено: 5',{exact:true})).toBeVisible()
  for (const id of [454,249,283,274,539]){
    await page.goto('/?measured='+id+'#3d-'+id)
    await expect(page.getByText(/Анатомическая модель/).first()).toBeVisible()
    await click(page,'Пауза 3D')
    await page.getByRole('slider',{name:'Фаза движения'}).press('End')
    const timeline=page.getByRole('slider',{name:'Фаза движения'})
    await timeline.click({position:{x:Math.round((await timeline.boundingBox())!.width*.47),y:5}})
    await page.locator('.modelstage').screenshot({path:info.outputPath('actual-'+id+'.png')})
    await click(page,'Сравнить со схемой')
    await expect(page.getByText('Расчётная анимация')).toBeVisible()
    await click(page,'Показать захват движения')
    await expect(page.getByText('Захват движения · OptiTrack')).toBeVisible()
  }
})

test('Video motion library shows sources, playback and comparison', async ({page},info)=>{
  await demo(page)
  await page.goto('/?library=video#videopose')
  const filter=page.getByRole('button',{name:/Захват по видео · [0-9]+/})
  await expect(filter).toHaveAttribute('aria-pressed','true')
  const count=Number((await filter.innerText()).split('·').pop())
  expect(count).toBeGreaterThan(0)
  await expect(page.getByText('Найдено: '+count,{exact:true})).toBeVisible()
  for(const id of [327,412,467,428,193,439,8,334]){
    await page.goto('/?capture='+id+'#3d-'+id)
    await expect(page.getByText(/Захват по видео · MediaPipe/)).toBeVisible()
    await expect(page.getByRole('link',{name:'Исходное видео'})).toHaveAttribute('href',/^https:/)
    await expect(page.getByText(/Анатомическая модель/).first()).toBeVisible()
    await click(page,'Пауза 3D')
    const timeline=page.getByRole('slider',{name:'Фаза движения'})
    await timeline.click({position:{x:Math.round((await timeline.boundingBox())!.width*.47),y:5}})
    await page.locator('.modelstage').screenshot({path:info.outputPath('motion-'+id+'.png')})
    await click(page,'Без коррекции')
    await expect(page.getByText(/Поза с одной камеры/)).toBeVisible()
    await click(page,'Вернуть коррекцию')
    await click(page,'Сравнить со схемой')
    await expect(page.getByText('Расчётная анимация')).toBeVisible()
    await click(page,'Показать захват движения')
    await expect(page.getByText(/Захват по видео · MediaPipe/)).toBeVisible()
  }
})

test('New camera views and partial recordings identify their source', async ({page})=>{
  await demo(page)
  for(const id of [1,3,32,348,357,480,637,465]){
    await page.goto('/?expanded='+id+'#3d-'+id)
    await expect(page.getByText(/Анатомическая модель/).first()).toBeVisible()
    await expect(page.getByText(/Захват по видео · MediaPipe/)).toBeVisible()
    if([1,3,32].includes(id)){
      await expect(page.getByText(/По видео восстановлены движения рук/)).toBeVisible()
      await expect(button(page,'Без коррекции')).toHaveCount(0)
    }else{
      await expect(button(page,'Без коррекции')).toBeVisible()
    }
    await click(page,'Сравнить со схемой')
    await expect(page.getByText('Расчётная анимация')).toBeVisible()
    await click(page,'Показать захват движения')
    await expect(page.getByRole('link',{name:'Исходное видео'})).toBeVisible()
  }
})

test('paused comparison, landscape focus, and recovery preserve the selected frame',async({page})=>{
  await page.setViewportSize({width:390,height:844})
  await demo(page)
  await page.goto('/?qa=landscape#3d-327')
  await expect(page.getByText(/Анатомическая модель/).first()).toBeVisible()
  await click(page,'Пауза 3D')
  const slider=page.getByRole('slider',{name:'Фаза движения'})
  await slider.press('Home')
  await slider.press('PageUp')
  const value=await slider.inputValue()
  expect(Number(value)).toBeGreaterThan(0)
  for(const name of ['Без коррекции','Вернуть коррекцию','Сравнить со схемой','Показать захват движения']){
    await click(page,name)
    await expect(page.getByText('Загрузка 3D…')).toHaveCount(0)
    await expect(slider).toHaveValue(value)
  }
  await click(page,'Развернуть 3D')
  const panel=page.getByRole('dialog',{name:/3D/})
  for(const [width,height] of [[568,320],[844,390],[390,844]]){
    await page.setViewportSize({width,height})
    await expect.poll(()=>panel.evaluate(e=>e.scrollHeight-e.clientHeight)).toBeLessThanOrEqual(1)
  }
  for(let i=0;i<20;i++){
    await page.keyboard.press('Tab')
    expect(await panel.evaluate(e=>e.contains(document.activeElement))).toBeTruthy()
  }
  await page.locator('.modelstage canvas').first().evaluate(e=>e.dispatchEvent(new Event('webglcontextlost',{cancelable:true})))
  await expect(panel).toHaveCount(0)
  await click(page,'Повторить загрузку 3D')
  await expect(page.getByText(/Анатомическая модель/).first()).toBeVisible()
  await expect(slider).toHaveValue(value)
})

test('same-document 3D links switch exercises without a reload',async({page})=>{
  await demo(page)
  await nav(page,'План')
  await click(page,'Заменить: Обратная бабочка')
  await page.evaluate(()=>{location.hash='3d-19'})
  const row=page.getByRole('img',{name:/3D · Тяга горизонтального блока узким хватом/})
  await expect(row).toBeVisible()
  await page.evaluate(()=>{location.hash='3d-682'})
  await expect(page.getByRole('img',{name:/3D · Toe yoga/})).toBeVisible()
  await expect(button(page,'Добавить на сегодня')).toBeVisible()
  await page.evaluate(()=>{location.hash='row'})
  await expect(row).toBeVisible()
})

test('muscle layers isolate the main region without resetting the selected frame',async({page})=>{
  await page.setViewportSize({width:320,height:568})
  await page.emulateMedia({reducedMotion:'reduce'})
  await demo(page)
  await page.goto('/?layers=1#3d-439')
  const legend=page.getByRole('button',{name:/Подсветка мышц/})
  await expect(legend).toContainText('Трицепсы')
  const slider=page.getByRole('slider',{name:'Фаза движения'})
  await slider.press('Home')
  await slider.press('PageUp')
  const value=await slider.inputValue()
  await click(page,'Развернуть 3D')
  await expect.poll(()=>page.locator('.modelstage').evaluate(s=>s.clientHeight)).toBeGreaterThan(260)
  await legend.click()
  await expect(legend).toHaveText('Грудные')
  await legend.click()
  await expect(legend).toHaveText('Показать мышцы')
  await legend.click()
  await expect(legend).toContainText('Трицепсы')
  await expect(slider).toHaveValue(value)
  await page.keyboard.press('Escape')
  await page.evaluate(()=>{location.hash='3d-497'})
  await expect(page.getByText(/В исходном видео опора на предплечья/)).toBeVisible()
})
