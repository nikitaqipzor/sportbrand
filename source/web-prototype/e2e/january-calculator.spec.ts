import { expect, test } from "@playwright/test";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

test("offline API calculator respects the shared cap and rounds half cents consistently", async ({
  page,
}) => {
  const network: string[] = [];
  page.on("request", (req) => {
    if (/^https?:/.test(req.url())) network.push(req.url());
  });
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto(
    pathToFileURL(resolve("../../docs/api-calculator.html")).href,
  );
  const total = page.locator("#total");
  await expect(total).toContainText("2,79");
  await page.locator("#people").fill("100");
  await expect(total).toContainText("5,58");
  await expect(page.locator("#full")).toContainText("279,00");
  await page.locator("#model").selectOption("gpt-6.2-sol");
  await page.locator("#people").fill("3");
  await page.locator("#output").fill("350");
  await expect(total).toContainText("1,71");
  await expect(page.locator(".model.active b")).toHaveText(
    await total.innerText(),
  );
  await page.locator("#cap").fill("0");
  await expect(total).toContainText("0,00");
  await page.locator("#output").fill("651");
  await expect(total).toHaveText("—");
  await page.getByRole("button", { name: "Сбросить" }).click();
  await expect(total).toContainText("2,79");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy();
  expect(network).toEqual([]);
});
