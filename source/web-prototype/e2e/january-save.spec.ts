import { test, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";

const btn = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const nav = (page: Page, name: string) =>
  page
    .getByRole("navigation")
    .getByRole("button", { name, exact: true })
    .click();

async function demo(page: Page) {
  await page.goto("/");
  await btn(page, "Пропустить настройку").click();
  await expect(btn(page, "Начать тренировку")).toBeVisible();
}

async function recorded(page: Page, reps: string) {
  await page.locator("input[name=weight]").fill("32,5");
  await page.locator("input[name=reps]").fill(reps);
  await btn(page, "Записать подход").click();
}

async function flushed(page: Page) {
  await page.waitForFunction(
    () => sessionStorage.getItem("athletica:pending:v4") === null,
  );
}

async function downloadDraft(page: Page) {
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: /^Скачать черновик/ }).click();
  const file = await download;
  const json = JSON.parse(await readFile(await file.path(), "utf8"));
  expect(json.version).toBe(4);
  expect(json.data.active.items[0].sets).toMatchObject([
    { weight: 32.5, reps: 8 },
  ]);
}

test("a stale tab keeps its last set without overwriting the other workout", async ({
  page,
  context,
}) => {
  await demo(page);
  await btn(page, "Начать тренировку").click();
  await expect(btn(page, "Записать подход")).toBeVisible();
  // Every input is persisted, so prepare this set before the two tabs diverge.
  await page.locator("input[name=weight]").fill("32,5");
  await page.locator("input[name=reps]").fill("8");
  await flushed(page);
  const stale = await context.newPage();
  await stale.goto("/");
  await expect(btn(stale, "Записать подход")).toBeVisible();

  await recorded(page, "10");
  await expect(btn(page, "Исправить запись 1")).toBeVisible();
  await flushed(page);
  await expect(stale.locator("input[name=reps]")).toHaveValue("8");
  await btn(stale, "Записать подход").click();
  const interrupted = stale.getByRole("heading", {
    name: "Сохранение приостановлено",
  });
  await expect(interrupted).toBeVisible();
  await expect(btn(stale, "Записать подход")).toHaveCount(0);
  await stale.reload();
  await expect(interrupted).toBeVisible();
  await expect(stale.getByRole("status")).toContainText("Черновик сохранён");
  await downloadDraft(stale);
  await stale.close();

  await page.reload();
  await expect(btn(page, "Исправить запись 1")).toBeVisible();
  await btn(page, "Исправить запись 1").click();
  await expect(page.locator("input[name=reps]")).toHaveValue("10");
  await btn(page, "Сегодня").first().click();
  await nav(page, "Профиль");
  await btn(page, "Настройки и данные").click();
  await expect(
    page.getByRole("heading", { name: "Отдельные черновики" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /^Скачать черновик/ }),
  ).toHaveCount(1);
  await downloadDraft(page);
});

async function readExport(page: Page, name: string) {
  const download = page.waitForEvent("download");
  await btn(page, name).click();
  return JSON.parse(await readFile(await (await download).path(), "utf8"));
}

test("an unavailable database blocks edits and exposes divergent legacy data after recovery", async ({
  page,
}) => {
  await demo(page);
  await flushed(page);
  await nav(page, "Профиль");
  await btn(page, "Настройки и данные").click();
  const original = await readExport(page, "Скачать дневник · JSON");
  await page.evaluate((data) => {
    data.prefs.name = "Отдельная версия";
    localStorage.setItem(
      "athletica:backup:v4current",
      JSON.stringify({ rev: 999, data }),
    );
    sessionStorage.setItem("test:offline-db", "1");
  }, original.data);
  await page.addInitScript(() => {
    if (sessionStorage.getItem("test:offline-db"))
      Object.defineProperty(window, "indexedDB", {
        value: {
          open() {
            throw new DOMException("storage disabled", "SecurityError");
          },
        },
      });
  });
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Дневник временно недоступен" }),
  ).toBeVisible();
  await expect(btn(page, "Начать тренировку")).toHaveCount(0);
  const name = "Скачать отдельную копию";
  expect((await readExport(page, name)).data.prefs.name).toBe(
    "Отдельная версия",
  );
  await page.evaluate(() => sessionStorage.removeItem("test:offline-db"));
  await btn(page, "Повторить открытие").click();
  await expect(btn(page, "Начать тренировку")).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Найдена отдельная копия дневника" }),
  ).toBeVisible();
  await btn(page, "Скрыть до перезагрузки").click();
  await nav(page, "Профиль");
  await btn(page, "Настройки и данные").click();
  expect((await readExport(page, name)).data.prefs.name).toBe(
    "Отдельная версия",
  );
  expect((await readExport(page, "Скачать дневник · JSON")).data).toEqual(
    original.data,
  );
});

test("a failed draft save requires separate confirmation after download", async ({
  page,
}) => {
  await demo(page);
  await flushed(page);
  await page.evaluate(() => {
    IDBDatabase.prototype.transaction = new Proxy(
      IDBDatabase.prototype.transaction,
      {
        apply(target, self, args) {
          if (args[1] === "readwrite")
            throw new DOMException("write blocked", "QuotaExceededError");
          return Reflect.apply(target, self, args);
        },
      },
    );
    Storage.prototype.setItem = new Proxy(Storage.prototype.setItem, {
      apply(target, self, args) {
        if (self === localStorage)
          throw new DOMException("write blocked", "QuotaExceededError");
        return Reflect.apply(target, self, args);
      },
    });
  });
  await btn(page, "Начать тренировку").click();
  await expect(page.getByRole("status")).toContainText("Хранилище недоступно");
  const reopen = btn(page, "Открыть основной дневник");
  await expect(reopen).toBeDisabled();
  const download = page.waitForEvent("download");
  await btn(page, "Скачать черновик · JSON").click();
  await (await download).cancel();
  await expect(reopen).toBeDisabled();
  expect(
    await page.evaluate(() => sessionStorage.getItem("athletica:pending:v4")),
  ).toBeTruthy();
  const copy = await readExport(page, "Скачать черновик · JSON");
  expect(copy.data.active).toBeTruthy();
  await expect(reopen).toBeDisabled();
  await page.getByRole("checkbox", { name: /Я проверил/ }).check();
  await reopen.click();
  await expect(btn(page, "Начать тренировку")).toBeVisible();
  await flushed(page);
});

test("a damaged legacy file can be downloaded and a valid backup imported into an empty vault", async ({
  page,
}) => {
  const damaged = '{"rev":3,"data":';
  await page.addInitScript(
    (raw) => localStorage.setItem("athletica:backup:v4current", raw),
    damaged,
  );
  await page.goto("/");
  await expect(page.getByText(/Копию не удалось прочитать/)).toBeVisible();
  const download = page.waitForEvent("download");
  await btn(page, "Скачать отдельную копию").click();
  expect(await readFile(await (await download).path(), "utf8")).toBe(damaged);

  const candidate = await readExport(page, "Скачать дневник · JSON");
  candidate.data.prefs.name = "Тест восстановления";
  candidate.data.prefs.onboarded = true;
  await page.getByLabel("Импорт дневника").setInputFiles({
    name: "backup.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(candidate)),
  });
  await btn(page, "Восстановить копию").click();
  await expect(page.getByText(/Данные не загружены/)).toHaveCount(0);
  await nav(page, "Профиль");
  await btn(page, "Настройки и данные").click();
  expect(
    (await readExport(page, "Скачать дневник · JSON")).data.prefs.name,
  ).toBe("Тест восстановления");
  expect(
    await page.evaluate(() =>
      localStorage.getItem("athletica:backup:v4current"),
    ),
  ).toBe(damaged);
});

test("local draft downloads survive an IndexedDB listing failure", async ({
  page,
}) => {
  await demo(page);
  await flushed(page);
  await nav(page, "Профиль");
  await btn(page, "Настройки и данные").click();
  const copy = await readExport(page, "Скачать дневник · JSON");
  copy.data.prefs.name = "Изолированный черновик";
  await page.evaluate(
    (data) =>
      localStorage.setItem(
        "athletica:backup:v4conflict:1798761600000:test",
        JSON.stringify({ rev: 1, data }),
      ),
    copy.data,
  );
  await page.addInitScript(() => {
    IDBObjectStore.prototype.getAllKeys = () => {
      throw new DOMException("listing blocked", "SecurityError");
    };
  });
  await page.reload();
  await nav(page, "Профиль");
  await btn(page, "Настройки и данные").click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: /^Скачать черновик/ }).click();
  const exported = JSON.parse(
    await readFile(await (await download).path(), "utf8"),
  );
  expect(exported.data.prefs.name).toBe(copy.data.prefs.name);
});

test.describe("local midnight at the year boundary", () => {
  test.use({
    timezoneId: "Europe/Moscow",
    viewport: { width: 390, height: 844 },
  });

  test("measurement date follows midnight, but a draft retains its day", async ({
    page,
  }) => {
    await page.clock.install({ time: new Date("2026-12-31T23:59:00+03:00") });
    await demo(page);
    await nav(page, "Прогресс");
    await btn(page, "Замеры").click();
    const date = page.getByLabel("Дата замера");
    await expect(date).toHaveValue("2026-12-31");
    await page.clock.fastForward(90000);
    await expect(date).toHaveValue("2027-01-01");
    const weight = page.locator("input[name=weight]");
    await weight.fill("87,4");
    await page.clock.fastForward(86400000);
    await expect(date).toHaveValue("2027-01-01");
    await expect(weight).toHaveValue("87,4");
    await btn(page, "Сохранить замеры").click();
    await expect(
      page.locator(".template").filter({ hasText: "1 января 2027" }),
    ).toContainText("87,4");
    await btn(page, "К сегодняшней дате").click();
    await expect(date).toHaveValue("2027-01-02");
    await expect(weight).toHaveValue("");
    await date.fill("2026-12-30");
    await page.clock.fastForward(86400000);
    await expect(date).toHaveValue("2026-12-30");
  });

  test("a paused session survives offline New Year and keeps the start date", async ({
    page,
    context,
  }) => {
    await page.clock.install({ time: new Date("2026-12-31T23:59:00+03:00") });
    await demo(page);
    await page.waitForFunction(
      () => !!navigator.serviceWorker?.controller,
      undefined,
      { timeout: 16000 },
    );
    await nav(page, "План");
    await btn(page, "Месяц").click();
    await btn(page, "Следующий месяц").click();
    await expect(page.locator(".diary-period")).toContainText(/январь 2027/i);
    await nav(page, "Сегодня");
    await btn(page, "Начать тренировку").click();
    await recorded(page, "10");
    await btn(page, "Пауза").click();
    await flushed(page);
    await context.setOffline(true);
    await page.clock.fastForward(90000);
    await page.reload();
    await btn(page, "Продолжить").click();
    await btn(page, "Завершить").click();
    await btn(page, "Сохранить и завершить").click();
    await expect(page.locator("main")).toContainText("31 декабря 2026");
    await expect(page.locator("main")).toContainText("325");
    await nav(page, "Сегодня");
    await expect(page.locator("main")).toContainText("1 января");
    await expect(page.locator("main")).toContainText("Техника кроля");
  });
});
