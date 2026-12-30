import { test, expect } from "@playwright/test";
import { createCanvas, loadImage } from "@napi-rs/canvas";
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import ffmpeg from "@ffmpeg-installer/ffmpeg";

test("local video pose import, replay after navigation and deletion", async ({
  page,
}, info) => {
  // One still from the bundled exercise guide, repeated for video decoder and
  // pose detection coverage. This does not benchmark movement accuracy.
  const image = await loadImage("public/moves-2.webp");
  const canvas = createCanvas(360, 540);
  const px = (v: number) => Math.floor((v * image.width) / 420);
  canvas
    .getContext("2d")
    .drawImage(image, px(334), px(210), px(42), px(72), 0, 0, 360, 540);
  const still = info.outputPath("pose.png"),
    video = info.outputPath("pose.mp4");
  writeFileSync(still, canvas.toBuffer("image/png"));
  execFileSync(
    ffmpeg.path,
    [
      "-y",
      "-loop",
      "1",
      "-i",
      still,
      "-t",
      "1.25",
      "-r",
      "15",
      "-pix_fmt",
      "yuv420p",
      video,
    ],
    { stdio: "ignore" },
  );
  await page.goto("/");
  await page.getByRole("button", { name: "Пропустить настройку" }).click();
  await expect(
    page.getByRole("heading", { name: "Сегодня", exact: true }),
  ).toBeVisible();
  await page.goto("/?capture=new#3d-426");
  const captured = page.getByText("Моё видео · оценка позы", { exact: true });
  const requests: string[] = [];
  page.on("request", (req) => {
    if (req.method() !== "GET") requests.push(req.url());
  });
  await page.getByText("Захват движения из видео", { exact: true }).click();
  await page.getByLabel("Выбрать видео").setInputFiles(video);
  await expect(captured).toBeVisible({ timeout: 20000 });
  await expect(
    page.getByText("Движение сохранено в этом браузере."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Вернуть пример" }).click();
  await expect(captured).toHaveCount(0);
  await page.getByRole("button", { name: "Показать мою запись" }).click();
  await expect(captured).toBeVisible();
  // Navigating without a reload must never show a personal clip on another card.
  await page.evaluate(() => { location.hash = "3d-19"; });
  await expect(page.getByRole("img", { name: /3D · Тяга горизонтального блока узким хватом/ })).toBeVisible();
  await expect(captured).toHaveCount(0);
  await expect(page.getByText("Захват движения из видео", { exact: true })).toBeVisible();
  await page.evaluate(() => { location.hash = "3d-426"; });
  await expect(captured).toBeVisible();
  expect(requests).toEqual([]);
  await page.goto("/?capture=saved#3d-426");
  await expect(captured).toBeVisible();
  await page.getByText("Мой захват движения", { exact: true }).click();
  await page.getByRole("button", { name: "Удалить мою запись" }).click();
  await expect(page.getByText("Локальная запись удалена.")).toBeVisible();
  await expect(captured).toHaveCount(0);
});
