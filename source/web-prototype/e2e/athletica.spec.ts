import {test,expect,type Page} from '@playwright/test';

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
