import { test, expect, type Page } from "@playwright/test";
import { ZipWriter, Uint8ArrayWriter, TextReader } from "@zip.js/zip.js";
import { readFile } from "node:fs/promises";

test.use({
  timezoneId: "Europe/Moscow",
  viewport: { width: 320, height: 740 },
});
const button = (p: Page, name: string) =>
  p
    .getByRole("button", { name, exact: true })
    .filter({ visible: true })
    .first();
const profile = (p: Page) =>
  p.getByRole("navigation").getByRole("button", { name: "Профиль" }).click();
async function open(p: Page) {
  await p.clock.setFixedTime(new Date("2027-01-02T10:00:00+03:00"));
  await p.goto("/");
  await button(p, "Открыть пустой дневник").click();
  await profile(p);
  await button(p, "Устройства").click();
}
const input = (p: Page) => p.getByLabel("Выгрузка часов");
const selectCsv = (p: Page, s: string) =>
  input(p).setInputFiles({
    name: "wear.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(s),
  });
async function archive(page: Page, contents: Record<string, string>) {
  const zip = new ZipWriter(new Uint8ArrayWriter(), { useWebWorkers: false });
  for (const [path, text] of Object.entries(contents))
    await zip.add(path, new TextReader(text));
  await input(page).setInputFiles({
    name: "Fitness.zip",
    mimeType: "application/zip",
    buffer: Buffer.from(await zip.close()),
  });
}
const csv = (steps: number) => {
  const t = Date.parse("2026-12-31T21:10:00Z") / 1000;
  const entry = (key: string, v: object) =>
    [
      "PRIVATE_USER",
      "PRIVATE_WATCH",
      key,
      t,
      '"' + JSON.stringify({ timezone: 12, ...v }).replaceAll('"', '""') + '"',
      t + 60,
    ].join(",");
  return [
    "UID,SID,Key,Time,Value,UpdateTime",
    entry("steps", { steps }),
    entry("steps", { steps }),
    entry("watch_sleep_report", { night_duration: 455 }),
    entry("resting_heart_rate", { bpm: 58 }),
    entry("heart_rate", { bpm: 170 }),
  ].join("\r\n");
};
async function download(page: Page) {
  await profile(page);
  await button(page, "Настройки и данные").click();
  const event = page.waitForEvent("download");
  await button(page, "Скачать дневник · JSON").click();
  const file = await event;
  return JSON.parse(await readFile(await file.path(), "utf8"));
}

test("Mi Fitness archive stays local, respects the device day, separates sleep from self-report and exports no identifiers", async ({
  page,
}) => {
  const requests: string[] = [];
  page.on("request", (r) => {
    if (r.url().includes("/api/") || r.url().startsWith("https://"))
      requests.push(r.url());
  });
  await open(page);
  await archive(page, {
    "20270101_acc_MiFitness_hlth_center_fitness_data.csv": csv(7300),
    "account.txt": "PRIVATE_USER",
  });
  await expect(page.locator(".wr-preview")).toContainText("1 января 2027");
  await expect(page.locator(".wr-preview")).toContainText("7 ч 35 мин");
  await expect(page.locator(".wr-preview")).toContainText("58 уд/мин");
  await expect(page.locator(".wr-preview")).not.toContainText("170 уд/мин");
  await button(page, "Сохранить данные").click();
  await button(page, "Открыть восстановление").click();
  await expect(page.locator("input[type=date]")).toHaveValue("2027-01-01");
  const sleep = page.getByLabel("Сколько часов вы спали?");
  await expect(sleep).toHaveValue("");
  await button(page, "Взять сон с часов · 7 ч 35 мин").click();
  await expect(sleep).toHaveValue("7.58");
  await expect(page.getByLabel("Показатель динамики")).toHaveValue(
    "sleepMinutes",
  );
  await page.getByLabel("Показатель динамики").selectOption("steps");
  await expect(page.locator("main")).toContainText(/Среднее · 7\s300 шагов/);
  await expect(page.locator("main")).toContainText("Дней с данными 1 из 7");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy();
  await button(page, "Назад").click();
  await selectCsv(page, "date,steps\n2027-01-02,100");
  await expect(page.locator(".wr-preview")).toContainText("2 января 2027");
  await button(page, "Отмена").click();
  await page.reload();
  const backup = await download(page);
  const prefs = backup.data.prefs;
  expect(prefs.watchDays["2027-01-01"]).toEqual({
    sleepMinutes: { source: "mi", value: 455 },
    steps: { source: "mi", value: 7300 },
    restingHR: { source: "mi", value: 58 },
  });
  expect(prefs.checkins).toEqual({});
  expect(JSON.stringify(backup)).not.toMatch(/PRIVATE_USER|PRIVATE_WATCH/);
  expect(requests).toEqual([]);
});
test("recovery keeps the chosen date on return from devices and finds the latest metric this week", async ({
  page,
}) => {
  await open(page);
  await selectCsv(page, "date,steps\n2026-12-31,7000\n2027-01-01,8200");
  await button(page, "Сохранить данные").click();
  await profile(page);
  await button(page, "Восстановление").click();
  await expect(page.getByLabel("Показатель динамики")).toHaveValue("steps");
  await expect(page.locator("main")).toContainText(/Среднее · 7\s600 шагов/);
  const date = page.locator("input[type=date]");
  await date.fill("2026-12-31");
  await button(page, "Открыть устройства").click();
  await button(page, "Назад").click();
  await expect(date).toHaveValue("2026-12-31");
  await expect(page.locator(".wr-grid")).toContainText(/7\s000/);
});

test("repeat imports preserve old readings and require fresh consent for overwrites", async ({
  page,
}) => {
  await open(page);
  await selectCsv(page, csv(6800));
  await button(page, "Сохранить данные").click();
  await page.reload();
  await profile(page);
  await button(page, "Устройства").click();
  await selectCsv(page, csv(6800));
  await expect(button(page, "Сохранить данные")).toBeDisabled();
  await expect(
    page.getByText("Все эти данные уже есть в дневнике."),
  ).toBeVisible();
  await button(page, "Отмена").click();
  await selectCsv(page, csv(7200));
  const check = page.getByLabel(/Заменить отличающиеся/);
  await expect(check).not.toBeChecked();
  await expect(button(page, "Сохранить данные")).toBeDisabled();
  await check.check();
  await button(page, "Отмена").click();
  await selectCsv(page, csv(7200));
  await expect(check).not.toBeChecked();
  await check.check();
  await button(page, "Сохранить данные").click();
  const backup = await download(page);
  expect(backup.data.prefs.watchDays["2027-01-01"].steps.value).toBe(7200);
});
test("bad dates do not change the diary and the Zepp Life preview filters by wake date while offline", async ({
  page,
  context,
}) => {
  await open(page);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await context.setOffline(true);
  await page.reload();
  await profile(page);
  await button(page, "Устройства").click();
  await selectCsv(page, "date,steps\n2027-02-31,900");
  await expect(page.getByRole("alert")).toContainText("дата");
  await expect(button(page, "Сохранить данные")).toHaveCount(0);
  await archive(page, {
    "SLEEP/SLEEP_2027.csv":
      "date,deepSleepTime,shallowSleepTime,REMTime,wakeTime\n2027-01-01,90,300,60,22\n2027-01-02,75,300,,45",
    "ACTIVITY/ACTIVITY_2027.csv": "date,steps\n2027-01-02,8700",
  });
  await page.getByLabel("Начало периода").fill("2027-01-02");
  await expect(page.locator(".wr-preview")).toContainText("6 ч 15 мин");
  await expect(page.locator(".wr-preview")).not.toContainText("7 ч 30 мин");
  await button(page, "Сохранить данные").click();
  await page.reload();
  await profile(page);
  await button(page, "Восстановление").click();
  await expect(page.locator(".wr-grid")).toContainText("6 ч 15 мин");
  await page.locator("input[type=date]").fill("2027-01-01");
  await expect(page.locator(".wr-grid")).toHaveCount(0);
});
test("simulated Bluetooth service accepts a live sample only after consent and releases on exit", async ({
  page,
}) => {
  await page.addInitScript(() => {
    let active = false;
    const characteristic = Object.assign(new EventTarget(), {
      value: new DataView(Uint8Array.from([6, 79]).buffer),
      async startNotifications(this: EventTarget) {
        this.dispatchEvent(new Event("characteristicvaluechanged"));
      },
    });
    const device = Object.assign(new EventTarget(), {
      gatt: {
        get connected() {
          return active;
        },
        disconnect() {
          active = false;
        },
        async connect() {
          active = true;
          return this;
        },
        async getPrimaryService(name: string) {
          if (name !== "heart_rate") throw Error();
          return {
            async getCharacteristic(id: string) {
              if (id !== "heart_rate_measurement") throw Error();
              return characteristic;
            },
          };
        },
      },
    });
    Object.defineProperty(navigator, "bluetooth", {
      value: { requestDevice: async () => device },
      configurable: true,
    });
    Object.assign(window, {
      isPaired: () => active,
      disconnectBand: () =>
        device.dispatchEvent(new Event("gattserverdisconnected")),
    });
  });
  await open(page);
  const isPaired = () =>
    page.evaluate(() =>
      (window as unknown as { isPaired: () => boolean }).isPaired(),
    );
  expect(await isPaired()).toBe(false);
  await button(page, "Подключить датчик").click();
  await expect(page.locator(".wr-current")).toContainText("79 уд/мин");
  await button(page, "Сохранить замер").click();
  await expect(page.locator(".wr-grid")).toContainText("Замер пульса");
  await expect(page.locator(".wr-grid")).not.toContainText("Пульс покоя");
  await page.evaluate(() =>
    (window as unknown as { disconnectBand: () => void }).disconnectBand(),
  );
  await expect(page.getByRole("alert")).toContainText("прервана");
  await expect(page.locator(".wr-current")).toHaveCount(0);
  await button(page, "Подключить датчик").click();
  await expect.poll(isPaired).toBe(true);
  await button(page, "Открыть восстановление").click();
  await expect.poll(isPaired).toBe(false);
  await expect(page.locator(".wr-grid")).toContainText("79 уд/мин");
});
