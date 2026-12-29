import { test, expect } from "@playwright/test";

test("close-up, grip, camera reset and source changes keep the paused phase", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/#3d-503");
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  const stage = page.locator(".modelstage");
  const ready = page.getByRole("button", { name: "Крупный план", exact: true });
  const grip = page.getByRole("button", { name: "Хват", exact: true });
  const slider = page.getByRole("slider", { name: "Фаза движения" });
  await expect(ready).toBeVisible();
  await click("Развернуть 3D");
  await slider.press("Home");
  await slider.press("PageUp");
  const phase = await slider.inputValue();
  const image = async () => {
    await page.mouse.move(0, 0);
    await page.waitForTimeout(100);
    const bounds = await stage.boundingBox();
    if (!bounds) throw new Error("3D viewport unavailable");
    return page.screenshot({ clip: { ...bounds, height: bounds.height - 56 } });
  };
  const wide = await image();
  await click("Крупный план");
  expect((await image()).equals(wide)).toBeFalsy();
  await click("Хват");
  await expect(
    page.getByRole("button", { name: "Общий план" }),
  ).toHaveAttribute("aria-pressed", "true");
  await click("Общий план");
  expect((await image()).equals(wide)).toBeTruthy();
  await click("Хват");
  await click("Без коррекции");
  await expect(ready).toBeVisible();
  await expect(grip).toHaveCount(0);
  await expect(stage.getByText("Общий план")).toHaveCount(0);
  await click("Вернуть коррекцию");
  await expect(grip).toBeVisible();
  await click("Хват");
  await page.setViewportSize({ width: 844, height: 390 });
  await click("Углы суставов");
  await expect(grip).toHaveAttribute("aria-pressed", "false");
  await click("Крупный план");
  await expect(
    page.getByRole("button", { name: "Углы суставов" }),
  ).toHaveAttribute("aria-pressed", "false");
  await click("Исходный ракурс");
  await expect(ready).toHaveAttribute("aria-pressed", "false");
  await expect(slider).toHaveValue(phase);
  await expect(
    page.getByRole("button", { name: "Запустить 3D" }),
  ).toBeVisible();
});

test("foot view never leaves invisible angle guides selected", async ({
  page,
}) => {
  await page.goto("/#3d-681");
  const angles = page.getByRole("button", { name: "Углы суставов" });
  for (const name of ["Стопы / Рост", "Исходный ракурс"]) {
    await angles.click();
    await expect(angles).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name, exact: true }).click();
    await expect(angles).toHaveAttribute("aria-pressed", "false");
  }
});
