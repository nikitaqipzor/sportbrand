import { expect, test } from "@playwright/test";

test("local coach keeps questions about warm-up, today and tomorrow read-only", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await page.goto("/");
  await button("Пропустить настройку").click();
  await page
    .locator("main")
    .getByRole("button", { name: "Тренер", exact: true })
    .click();
  const input = page.getByLabel("Вопрос тренеру");
  const send = async (text: string) => {
    await input.fill(text);
    await button("Отправить").click();
  };
  const apply = button("Применить к плану");
  await send("У меня 30 минут");
  await expect(apply).toBeVisible();
  for (const [q, answer] of [
    ["Нужна ли разминка?", /для разминки/],
    ["Какая тренировка завтра?", /Техника кроля/],
    ["Какая нагрузка на сегодня?", /Верх тела.*65 мин/],
  ] as const) {
    await send(q);
    await expect(page.locator("main")).toContainText(answer);
    await expect(apply).toHaveCount(0);
  }
  await page
    .getByRole("navigation")
    .getByRole("button", { name: "Сегодня", exact: true })
    .click();
  await expect(page.locator("main")).toContainText("65 мин");
});
