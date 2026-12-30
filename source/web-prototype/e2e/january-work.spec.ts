import { expect, test } from "@playwright/test";

test("a logged warm-up is an attended session with no main sets, even after reload", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.clock.setFixedTime(new Date("2027-01-01T11:00:00+03:00"));
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await page.goto("/");
  for (let i = 0; i < 3; i++) await button("Далее").click();
  await button("Дома").click();
  await button("Далее").click();
  await button("Собрать программу").click();
  await button("Применить программу").click();
  await page.reload();
  await expect(page.locator(".hero .tag")).toContainText("Дома");
  await button("Начать тренировку").click();
  for (const [name, value] of Object.entries({
    seconds: "30",
    reps: "6",
    weight: "5",
    meters: "25",
  })) {
    const field = page.locator('input[name="' + name + '"]');
    if (await field.count()) await field.fill(value);
  }
  await button("Записать подход").click();
  await button("Завершить").click();
  await button("Сохранить и завершить").click();
  await expect(page.locator(".aw-summary")).toContainText("Дома");
  const work = page.getByRole("progressbar", {
    name: "Подходы основной части",
  });
  await expect(work).toHaveAttribute("value", "0");
  const target = await work.getAttribute("max");
  expect(Number(target)).toBeGreaterThan(0);
  await expect(page.getByText("Разминка", { exact: true })).toBeVisible();
  await page.reload();
  await page
    .getByRole("navigation")
    .getByRole("button", { name: "Прогресс" })
    .click();
  await expect(work).toHaveAttribute("value", "0");
  await expect(work).toHaveAttribute("max", target!);
  await expect(
    page.getByText("Занятий в дни плана").locator(".."),
  ).toContainText("1 из 1");
  await expect(page.locator("main")).toContainText("Дома");
  await page
    .getByRole("navigation")
    .getByRole("button", { name: "Сегодня" })
    .click();
  await page
    .locator("main")
    .getByRole("button", { name: "Тренер", exact: true })
    .first()
    .click();
  await button("У меня 30 минут").click();
  await expect(
    page.getByText(/Сегодня уже есть завершённая тренировка/),
  ).toBeVisible();
  await expect(button("Применить к плану")).toHaveCount(0);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy();
});

test("home command keeps a suitable workout and updates the venue only after confirmation", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2027-01-01T11:00:00+03:00"));
  await page.setViewportSize({ width: 390, height: 844 });
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await page.goto("/");
  for (let i = 0; i < 3; i++) await button("Далее").click();
  await button("Тренажёры").click();
  await button("Гантели").click();
  await button("Далее").click();
  await button("Собрать программу").click();
  await button("Применить программу").click();
  await page.reload();
  const hero = page.locator(".hero .tag");
  await expect(hero).toContainText("Зал");
  const before = await page.locator(".hero-data").innerText();
  const adapt = async () => {
    await page
      .locator("main")
      .getByRole("button", { name: "Тренер", exact: true })
      .first()
      .click();
    await page
      .getByLabel("Вопрос тренеру")
      .fill("Адаптируй тренировку для дома");
    await button("Отправить").click();
  };
  await adapt();
  await expect(page.getByText(/Изменить только место/)).toBeVisible();
  await button("Отмена").click();
  await page.reload();
  await expect(hero).toContainText("Зал");
  await adapt();
  await button("Применить к плану").click();
  await page.reload();
  await expect(hero).toContainText("Дома");
  expect(await page.locator(".hero-data").innerText()).toBe(before);
  await adapt();
  await expect(page.getByText(/уже запланирована дома/)).toBeVisible();
  await expect(button("Применить к плану")).toHaveCount(0);
});
