import { test, expect, type Page } from "@playwright/test";

const btn = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const query = (page: Page) => page.getByLabel("Поиск продуктов");
const amount = (page: Page) => page.getByLabel("Масса порции, г");
const picker = (page: Page) => page.locator(".food-picker");
const title = (page: Page) => picker(page).getByRole("heading", { level: 3 });
const view = (page: Page) => picker(page).locator(".food-values");

async function open(page: Page) {
  await page
    .getByText("Питание", { exact: true })
    .filter({ visible: true })
    .first()
    .click();
  await page.getByText("Продукты и рецепты", { exact: true }).click();
}

test.use({ viewport: { width: 320, height: 740 } });
test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await btn(page, "Пропустить настройку").click();
  await open(page);
});

test("finds USDA foods by aliases and saves a measured portion with its favourite after reload", async ({
  page,
}) => {
  await expect(btn(page, "Список · 441")).toBeVisible();
  await expect(title(page)).toHaveText("Куриная грудка");
  await amount(page).fill("150");
  await expect(view(page)).toContainText("247,5 ккал");
  await query(page).fill("ТомАТ");
  await expect(amount(page)).toHaveValue("100");
  await expect(title(page)).toHaveText("Помидор свежий");
  await expect(
    picker(page).getByRole("link", { name: "USDA №170457" }),
  ).toHaveAttribute("href", /170457\/nutrients$/);
  await picker(page)
    .getByRole("button", { name: /^Помидор свежий/ })
    .click();
  await btn(page, "1 шт. среднего размера · 123 г").click();
  await expect(view(page)).toContainText("22,1 ккал");
  await expect(view(page)).toContainText("4,8 г");
  await btn(page, "В избранные продукты").click();
  await btn(page, "Внести в форму").click();
  await btn(page, "Добавить").click();
  await expect(page.locator(".sp-meal").first()).toContainText("123 г");
  await page.reload();
  await open(page);
  await btn(page, "Избранное · 1").click();
  await expect(title(page)).toHaveText("Помидор свежий");
  await expect(page.locator(".sp-meal").first()).toContainText("22,1 ккал");
  await btn(page, "Убрать продукт из избранного").click();
  await expect(picker(page)).toContainText("Добавьте продукт в избранное");
  await expect(page.locator(".sp-meal").first()).toContainText(
    "Помидор свежий",
  );
});

test("group filtering, dry and cooked matches, decimal grams and validation work on narrow screens", async ({
  page,
}) => {
  await page.getByLabel("Группа продуктов").selectOption("legumes");
  await query(page).fill("нут");
  await picker(page)
    .getByRole("button", { name: /^Нут сухой/ })
    .click();
  await expect(view(page)).toContainText("378 ккал");
  await query(page).fill("вареный нут");
  await expect(view(page)).toContainText("164 ккал");
  await amount(page).fill("0");
  await expect(btn(page, "Внести в форму")).toBeDisabled();
  await expect(btn(page, "В рецепт")).toBeDisabled();
  await amount(page).fill("42,5");
  await expect(view(page)).toContainText("69,7 ккал");
  await query(page).fill("помидор");
  await expect(picker(page)).toContainText("Совпадений нет");
  await btn(page, "Сбросить фильтры").click();
  await query(page).fill("атлантический фермерский");
  await expect(title(page)).toContainText("Лосось атлантический");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

test("a custom product with one known nutrient and a recipe do not invent missing totals", async ({
  page,
}) => {
  await picker(page).getByText("Свой продукт", { exact: true }).click();
  await page.getByLabel("Название продукта").fill("Домашний сыр");
  await page.getByLabel("На 100 г · Белки, г").fill("20");
  await btn(page, "Сохранить продукт").click();
  await expect(title(page)).toHaveText("Домашний сыр");
  await expect(view(page)).toContainText("— ккал");
  await btn(page, "В рецепт").click();
  await btn(page, "Все").click();
  await query(page).fill("помидор свежий");
  await btn(page, "В рецепт").click();
  await page.getByLabel("Название рецепта").fill("Салат");
  await page.getByLabel("Выход готового блюда, г").fill("200");
  await btn(page, "Сохранить рецепт").click();
  await expect(title(page)).toHaveText("Салат");
  await expect(view(page)).toContainText("— ккал");
  await expect(view(page)).toContainText("20,9 г");
  await btn(page, "100 г").click();
  await expect(view(page)).toContainText("10,5 г");
  await btn(page, "Внести в форму").click();
  await btn(page, "Добавить").click();
  await expect(page.locator(".sp-meal").first()).toContainText("10,5 г");
  await page.reload();
  await open(page);
  await btn(page, "Мои · 2").click();
  await expect(title(page)).toHaveText("Салат");
  await expect(view(page)).toContainText("— ккал");
});

test("the catalogue and measured servings work offline after the app shell is cached", async ({
  page,
  context,
}) => {
  await page.waitForFunction(
    () => !!navigator.serviceWorker?.controller,
    undefined,
    { timeout: 16000 },
  );
  await context.setOffline(true);
  await page.reload();
  await open(page);
  await query(page).fill("яйца вареные");
  await btn(page, "1 крупное яйцо · 50 г").click();
  await expect(view(page)).toContainText("77,5 ккал");
  await btn(page, "Внести в форму").click();
  await btn(page, "Добавить").click();
  await expect(page.locator(".sp-meal").first()).toContainText("50 г");
  await page.reload();
  await open(page);
  await expect(page.locator(".sp-meal").first()).toContainText("77,5 ккал");
});
