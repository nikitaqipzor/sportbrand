import { expect, test, type Page } from "@playwright/test";

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const nav = (page: Page, name: string) =>
  page
    .getByRole("navigation")
    .getByRole("button", { name, exact: true })
    .click();

test.use({
  viewport: { width: 320, height: 640 },
  timezoneId: "Europe/Moscow",
});
test.beforeEach(async ({ page }) => {
  // The first week begins on Friday, followed by a rest day.
  await page.clock.setFixedTime(new Date("2027-01-01T10:00:00+03:00"));
});

test("a first home programme owns the first week and honours rest days", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByLabel("Имя", { exact: true }).fill("Январь");
  await button(page, "Далее").click();
  await button(page, "Далее").click();
  await button(page, "30 мин").click();
  await button(page, "Далее").click();
  await button(page, "Дома").click();
  await expect(button(page, "Свой вес")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(button(page, "Гантели")).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  await button(page, "Далее").click();
  await page.reload();
  await button(page, "Собрать программу").click();
  await expect(page.getByLabel(/Заменить основные занятия/)).toHaveCount(0);
  await expect(page.locator(".pg-day")).toHaveCount(12);
  await expect(page.locator(".pg-week").first().locator(".pg-day")).toHaveCount(
    3,
  );
  await expect(page.locator(".pg-week").first()).not.toContainText(
    "Техника кроля",
  );
  const exercises = page.locator(".pg-detail");
  const firstDayCount = await page
    .locator(".pg-day")
    .first()
    .locator(".pg-detail")
    .count();
  const gear = await exercises.locator(".pg-equipment").allTextContents();
  expect(gear.length).toBeGreaterThan(0);
  expect(gear).toHaveLength(await exercises.count());
  for (const label of gear) {
    expect(label).toMatch(
      /^(Без оборудования|Вес тела \/ опора|Собственный вес( · коврик по желанию)?)$/,
    );
  }
  await button(page, "Применить программу").click();
  await expect(page.getByRole("heading", { name: "Мой план" })).toBeVisible();
  await page.reload();
  await expect(button(page, "Начать тренировку")).toBeVisible();
  await expect(page.locator("main")).toContainText("Всё тело");
  await page.getByRole("button", { name: /^Ещё \d+ упражн/ }).click();
  await expect(page.locator(".exercise-row")).toHaveCount(firstDayCount);
  await expect(page.locator("main")).not.toContainText(
    /гантел|тренаж[её]р|штанг/i,
  );
  await page.clock.setFixedTime(new Date("2027-01-02T10:00:00+03:00"));
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "День отдыха" }),
  ).toBeVisible();
  await expect(button(page, "Начать тренировку")).toHaveCount(0);
});

test("an explicit equipment choice survives reloading the first wizard and switching home", async ({
  page,
}) => {
  await page.goto("/");
  for (let i = 0; i < 3; i++) await button(page, "Далее").click();
  const weights = button(page, "Гантели");
  await weights.click();
  await weights.click();
  await expect(weights).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await button(page, "Дома").click();
  await expect(weights).toHaveAttribute("aria-pressed", "true");
  await expect(button(page, "Тренажёры")).toHaveCount(0);
  await button(page, "Далее").click();
  await button(page, "Собрать программу").click();
  await expect(page.locator(".pg-week").first()).toContainText(/гантел/i);
});

test("saving only the profile after a pain warning creates no workouts", async ({
  page,
}) => {
  await page.goto("/");
  for (let i = 0; i < 4; i++) await button(page, "Далее").click();
  await page.getByLabel("Сейчас есть боль при движении").check();
  await button(page, "Собрать программу").click();
  await expect(page.getByRole("alert")).toContainText(
    "автоподбор приостановлен",
  );
  await button(page, "Сохранить только профиль").click();
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "День отдыха" }),
  ).toBeVisible();
  await expect(button(page, "Начать тренировку")).toHaveCount(0);
});

test("opening the empty diary or following a direct link does not opt into the demo", async ({
  page,
}) => {
  await page.goto("/#3d-1");
  await expect(
    page.getByRole("heading", { name: "Упражнение", exact: true }),
  ).toBeVisible();
  await nav(page, "Сегодня");
  await expect(
    page.getByRole("heading", { name: "День отдыха" }),
  ).toBeVisible();
  await page.reload();
  await button(page, "Открыть пустой дневник").click();
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "День отдыха" }),
  ).toBeVisible();
});

test("a deferred first programme starts with the gym defaults and offers bodyweight at home", async ({
  page,
}) => {
  await page.goto("/");
  await button(page, "Открыть пустой дневник").click();
  await page.reload();
  await nav(page, "Профиль");
  await button(page, "Настроить программу").click();
  await button(page, "Далее").click();
  const sports = page.getByRole("group", { name: "Виды спорта" });
  await expect(sports.getByRole("button", { pressed: true })).toHaveText([
    "Зал",
  ]);
  await button(page, "Далее").click();
  await button(page, "Далее").click();
  const gear = page.getByRole("group", { name: "Что есть под рукой?" });
  const selected = gear.getByRole("button", { pressed: true });
  await expect(selected).toHaveText(["Тренажёры", "Гантели", "Свой вес"]);
  await page.reload();
  await nav(page, "Профиль");
  await button(page, "Настроить программу").click();
  await expect(selected).toHaveText(["Тренажёры", "Гантели", "Свой вес"]);
  await button(page, "Дома").click();
  await expect(selected).toHaveText(["Свой вес"]);
  await button(page, "Далее").click();
  await button(page, "Собрать программу").click();
  await expect(page.locator(".pg-day")).toHaveCount(12);
  for (const day of await page.locator(".pg-day > summary").allTextContents()) {
    expect(day).toContain("Всё тело");
  }
});

test("an existing calendar requires explicit replacement and preview counts actual sessions", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    button(page, "Пропустить настройку"),
  ).toHaveAccessibleDescription(/демонстрационная неделя/);
  await button(page, "Пропустить настройку").click();
  await nav(page, "План");
  await button(page, "Создать программу").click();
  for (let i = 0; i < 4; i++) await button(page, "Далее").click();
  await button(page, "Собрать программу").click();
  const choice = page.getByLabel(/Заменить основные занятия/);
  await expect(choice).not.toBeChecked();
  await expect(page.locator(".pg-week").first()).toContainText("Верх тела");
  const count = await page.locator(".pg-day").count();
  await expect(page.locator(".pg-banner")).toContainText(
    count + " зан. в календаре",
  );
  await button(page, "Применить программу").click();
  await page.reload();
  await expect(page.locator("main")).toContainText("Верх тела");
});

test("approval to replace four weeks never carries over to a twelve-week preview", async ({
  page,
}) => {
  await page.goto("/");
  await button(page, "Пропустить настройку").click();
  await nav(page, "План");
  await button(page, "Создать программу").click();
  for (let i = 0; i < 4; i++) await button(page, "Далее").click();
  await button(page, "Собрать программу").click();
  await expect(page.locator(".pg-week")).toHaveCount(4);
  const choice = page.getByLabel(/Заменить основные занятия/);
  await choice.check();
  await expect(page.locator(".pg-week").first()).not.toContainText("Верх тела");
  await button(page, "Изменить условия").click();
  await button(page, "Далее").click();
  await button(page, "12 недель").click();
  await button(page, "Далее").click();
  await button(page, "Далее").click();
  await button(page, "Собрать программу").click();
  await expect(page.locator(".pg-week")).toHaveCount(12);
  await expect(choice).not.toBeChecked();
  await expect(page.locator(".pg-week").first()).toContainText("Верх тела");
  await button(page, "Применить программу").click();
  await page.reload();
  await expect(page.locator("main")).toContainText("Верх тела");
});
