import { spawn } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs";
import ff from "@ffmpeg-installer/ffmpeg";
import { paint } from "./paint.mjs";
import guides from "./guides.json" with { type: "json" };
import rows from "../../app/fitness/db.json" with { type: "json" };
const dir = "public/technique";
const wanted = process.argv.slice(2).map(Number);
const list = rows.filter(
  ([id]) =>
    !guides[id] &&
    (wanted.length
      ? wanted.includes(id)
      : !fs.existsSync(dir + "/" + id + ".mp4") ||
        !fs.existsSync(dir + "/" + id + ".webp")),
);
let count = 0;
async function worker() {
  while (list.length) {
    const row = list.shift(),
      base = dir + "/" + row[0];
    const child = spawn(
      ff.path,
      [
        "-loglevel",
        "error",
        "-y",
        "-f",
        "rawvideo",
        "-pixel_format",
        "rgba",
        "-video_size",
        "512x352",
        "-framerate",
        "8",
        "-i",
        "pipe:0",
        "-an",
        "-pix_fmt",
        "yuv420p",
        "-c:v",
        "libx264",
        "-threads",
        "1",
        "-preset",
        "veryfast",
        "-crf",
        "20",
        "-movflags",
        "+faststart",
        base + ".part.mp4",
      ],
      { windowsHide: true, stdio: ["pipe", "ignore", "inherit"] },
    );
    const done = once(child, "close");
    for (let frame = 0; frame < 48; frame++) {
      const canvas = paint(row, frame);
      if (frame === 14)
        fs.writeFileSync(base + ".webp", canvas.toBuffer("image/webp", 86));
      if (!child.stdin.write(Buffer.from(canvas.data())))
        await once(child.stdin, "drain");
    }
    child.stdin.end();
    if ((await done)[0]) throw Error("Encoder failed " + base);
    fs.renameSync(base + ".part.mp4", base + ".mp4");
    if (++count % 25 === 0 || !list.length)
      console.log(count, row[0], new Date().toISOString());
  }
}
await Promise.all([worker(), worker(), worker()]);
