import { chromium } from "playwright";
import ffmpeg from "@ffmpeg-installer/ffmpeg";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { createHash } from "node:crypto";
const root = ".motion-work";
fs.mkdirSync(root, { recursive: true });
const views = {
  top: "crop=iw/2:ih/2:iw/4:0,",
  bottom: "crop=iw/2:ih/2:iw/4:ih/2,",
  left: "crop=iw/2:ih:0:0,",
  right: "crop=iw/2:ih:iw/2:0,",
  center: "crop=iw*0.65:ih*0.85:(iw-ow)/2:(ih-oh)/2,",
};
const browser = await chromium.launch({
  channel: process.platform === "win32" ? "msedge" : undefined,
});
const queue = [];
for (const source of process.argv.slice(2)) {
  if (!fs.existsSync(source)) continue;
  for (const item of JSON.parse(
    fs.readFileSync(source, "utf8").replace(/^\uFEFF/, ""),
  )) {
    const start =
      item.start ??
      (item.url.includes("huggingface")
        ? 6
        : item.url.includes("dvids")
          ? 12
          : 0);
    item.start = start;
    if (item.view && !Object.hasOwn(views, item.view))
      throw Error("Unknown camera view");
    const out =
      root +
      "/" +
      (start === 12 ? "late-" : start && start !== 6 ? start + "sec-" : "") +
      (item.view ? item.view + "-" : "") +
      (item.upperOnly ? "upper-" : "") +
      item.id +
      "-" +
      createHash("sha256").update(item.url).digest("hex").slice(0, 10) +
      ".track";
    if (!fs.existsSync(out)) queue.push({ item, out });
  }
}
async function worker() {
  const page = await browser.newPage();
  await page.route("http://localhost/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/")
      return route.fulfill({
        contentType: "text/html",
        body: "<!doctype html>",
      });
    return route.fulfill({
      path:
        path === "/lib.mjs"
          ? "node_modules/@mediapipe/tasks-vision/vision_bundle.mjs"
          : path === "/read.mjs"
            ? "app/fitness/captureLocal.mjs"
            : "public" + path,
    });
  });
  await page.goto("http://localhost/");
  await page.evaluate(async () => {
    const { PoseLandmarker, FilesetResolver } = await import("/lib.mjs");
    window.read = (await import("/read.mjs")).readLandmarks;
    const files = await FilesetResolver.forVisionTasks("/capture");
    window.make = () =>
      PoseLandmarker.createFromOptions(files, {
        baseOptions: { modelAssetPath: "/capture/pose_landmarker_lite.task" },
        runningMode: "VIDEO",
      });
  });
  while (queue.length) {
    const { item, out } = queue.shift();
    try {
      const frames = execFileSync(
        ffmpeg.path,
        [
          "-v",
          "error",
          "-threads",
          "2",
          "-ss",
          String(item.start),
          "-i",
          item.file,
          "-t",
          "10",
          "-an",
          "-vf",
          (views[item.view] || "") +
            "fps=10,scale=384:384:force_original_aspect_ratio=decrease,pad=384:384:(ow-iw)/2:(oh-ih)/2",
          "-threads",
          "1",
          "-c:v",
          "mjpeg",
          "-f",
          "image2pipe",
          "-",
        ],
        { maxBuffer: 30000000, timeout: 30000 },
      );
      const jpg = [];
      for (let offset = 0; offset < frames.length;) {
        const end = frames.indexOf(Buffer.from([255, 217]), offset);
        if (end < 0) break;
        jpg.push(frames.subarray(offset, end + 2).toString("base64"));
        offset = end + 2;
      }
      const points = await page.evaluate(
        async ({ images, upperOnly }) => {
          const model = await window.make(),
            res = [],
            canvas = document.createElement("canvas");
          canvas.width = canvas.height = 384;
          const ctx = canvas.getContext("2d");
          for (const src of images) {
            const im = new Image();
            im.src = "data:image/jpeg;base64," + src;
            await im.decode();
            ctx.drawImage(im, 0, 0);
            res.push(
              window.read(
                model.detectForVideo(canvas, 100 * res.length),
                upperOnly,
              ),
            );
          }
          model.close();
          return res;
        },
        { images: jpg, upperOnly: !!item.upperOnly },
      );
      const { file, ...meta } = item;
      fs.writeFileSync(out, JSON.stringify({ meta, points }));
      console.log(item.id, points.filter(Boolean).length, points.length);
    } catch (e) {
      console.log(item.id, e.message.slice(0, 160));
    }
  }
}
try {
  await Promise.all(Array.from({ length: 2 }, worker));
} finally {
  await browser.close();
}
