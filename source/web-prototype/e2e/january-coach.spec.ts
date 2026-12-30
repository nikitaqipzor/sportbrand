import { test, expect, type Page } from "@playwright/test";

async function open(page: Page) {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Пропустить настройку", exact: true })
    .click();
  await page.locator(".railmore").getByText("Тренер", { exact: true }).click();
  await expect(page.getByText("Тренер · на устройстве")).toBeVisible();
}
const details = "Онлайн-режим и данные";
const budget = {
  enabled: true,
  model: "gpt-6.3-astra",
  calls: 0,
  limit: 2,
  priced: 0,
  nanoUSD: 0,
  maxOutput: 650,
  rates: { input: 8, output: 40 },
};
test("offline coach only checks the local server when the disclosure opens", async ({
  page,
}) => {
  const paths: string[] = [];
  page.on("request", (r) => {
    if (r.url().includes("/api/")) paths.push(new URL(r.url()).pathname);
  });
  await page.route("**/api/beta/coach/status", (r) =>
    r.fulfill({ json: { ...budget, enabled: false } }),
  );
  await open(page);
  await page.getByRole("button", { name: "Как прошла неделя?" }).click();
  await expect(page.getByText(/За последние 7 дней нет/)).toBeVisible();
  expect(paths).toEqual([]);
  await page.getByText(details, { exact: true }).click();
  await expect(
    page.getByText(/Онлайн-тренер на сервере отключён/),
  ).toBeVisible();
  await expect(page.getByLabel(/Использовать онлайн-тренера/)).toHaveCount(0);
  expect(paths).toEqual(["/api/beta/coach/status"]);
});
test("online coach requires consent and exposes cost, incomplete usage and shared cap", async ({
  page,
}) => {
  const requests: unknown[] = [];
  let calls = 0;
  await page.route("**/api/beta/coach/status", (route) =>
    route.fulfill({
      json: { ...budget, calls, priced: calls, nanoUSD: calls * 18000000 },
    }),
  );
  await page.route("**/api/beta/coach", (route) => {
    calls++;
    requests.push(route.request().postDataJSON());
    return route.fulfill({
      status: calls === 1 ? 200 : 502,
      json: {
        text: "Ответ из тестовой модели",
        section: "plan",
        budget: { ...budget, calls, priced: calls, nanoUSD: calls * 18000000 },
        usage: { input: 1000, output: 250, nanoUSD: 18000000 },
      },
    });
  });
  await open(page);
  await page.setViewportSize({ width: 320, height: 700 });
  await page.getByText(details, { exact: true }).click();
  const check = page.getByLabel(/Использовать онлайн-тренера/);
  await expect(check).not.toBeChecked();
  await check.check();
  await page.getByRole("button", { name: "У меня 30 минут" }).click();
  await expect(
    page.getByRole("button", { name: "Применить к плану" }),
  ).toBeVisible();
  expect(calls).toBe(0);
  await page.getByRole("button", { name: "Перенести на завтра" }).click();
  await expect(page.getByText(/Есть другие занятия/)).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Применить к плану" }),
  ).toHaveCount(0);
  expect(calls).toBe(0);
  const ask = page.getByRole("button", { name: "Как прошла неделя?" });
  await ask.click();
  await expect(page.getByText("Ответ из тестовой модели")).toBeVisible();
  await expect(
    page.getByText(/API · вход 1000 · выход 250 токенов.*0,018/),
  ).toBeVisible();
  expect(requests).toEqual([
    {
      question: "Как прошла неделя?",
      context: {
        goal: expect.any(String),
        local: expect.any(String),
        summary: expect.any(Array),
      },
    },
  ]);
  await ask.click();
  await expect(page.getByText(/Дневной лимит исчерпан/)).toBeVisible();
  await expect(page.getByText(/Оценка по 2 из 2.*0,036/)).toBeVisible();
  await expect(page.getByText(/Онлайн-ответ не получен/)).toBeVisible();
  await ask.click();
  expect(calls).toBe(2);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy();
  await page.reload();
  await page
    .getByRole("button", { name: "Тренер", exact: true })
    .filter({ visible: true })
    .first()
    .click();
  await expect(page.getByText("Тренер · на устройстве")).toBeVisible();
  await expect(page.getByText(/API · вход 1000/)).toHaveCount(2);
});
