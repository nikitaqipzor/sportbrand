import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import ff from "@ffmpeg-installer/ffmpeg";
import sharp from "sharp";
import db from "../../app/fitness/db.json" with { type: "json" };
import guides from "./guides.json" with { type: "json" };
const folder = "public/technique";
const files = new Set();
let bytes = 0;
for (const [id] of db) {
  const base = folder + "/" + id;
  const data = fs.readFileSync(base + ".mp4");
  if (
    data.length < 1000 ||
    data.toString("ascii", 4, 8) !== "ftyp" ||
    !data.includes(Buffer.from("moov"))
  )
    throw Error("Bad video " + id);
  files.add(data.toString("base64"));
  bytes += data.length;
  await sharp(base + ".webp")
    .resize(128)
    .raw()
    .toBuffer();
}
if (files.size !== db.length) throw Error("Duplicate video");
for (const original of [true, false]) {
  const items = db.filter(([id]) => !!guides[id] === original);
  for (let j = 0; j < items.length; j += 50) {
    const batch = items.slice(j, j + 50);
    const list = batch.map(([id]) => "file " + id + ".mp4").join("\n");
    const file = path.resolve(folder, "verify-" + process.pid + ".txt");
    try {
      fs.writeFileSync(file, list + "\n");
      execFileSync(ff.path, [
        "-nostdin",
        "-loglevel",
        "error",
        "-xerror",
        "-f",
        "concat",
        "-safe",
        "0",
        "-i",
        path.basename(file),
        "-an",
        "-vsync",
        "0",
        "-f",
        "null",
        "-",
      ],{cwd:folder,windowsHide:true});
    } finally {
      fs.unlinkSync(file);
    }
  }
}
console.log(
  files.size +
    " unique videos decoded, posters read. " +
    bytes +
    " video bytes.",
);

