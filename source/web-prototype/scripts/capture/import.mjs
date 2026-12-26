import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

// Local ZIP entries in the CC BY 4.0 Zenodo v2 marker archive (byte offsets inclusive).
const trials = [
  [
    "Squat",
    12531062,
    18478374,
    [
      [274, 84, 398],
      [454, 481, 798],
    ],
  ],
  ["HighKnees", 104, 3095639, [[283, 87, 168]]],
  ["Walk_2km", 28010429, 34394229, [[539, 128, 294]]],
  ["Walk_5km", 73350779, 79757292, [[249, 120, 247]]],
];
const archive =
  "https://zenodo.org/records/18399031/files/02_marker_based_data.zip";
const sub = (a, b) => a.map((x, i) => x - b[i]);
const mean = (...a) =>
  a[0].map((_, j) => a.reduce((v, r) => v + r[j], 0) / a.length);
const unit = (a) => a.map((x) => x / Math.hypot(...a));
const dot = (a, b) => a.reduce((x, v, i) => x + v * b[i], 0);
const tracks = {};
for (const [name, start, end, clips] of trials) {
  let buf;
  if (process.argv[2]) {
    const [file, offset] =
      start < 18000000
        ? ["markers.zip", start]
        : [start === 28010429 ? "slow.zip" : "fast.zip", 0];
    buf = fs
      .readFileSync(path.join(process.argv[2], file))
      .subarray(offset, offset + end - start + 1);
  } else {
    const res = await fetch(archive, {
      headers: { Range: "bytes=" + start + "-" + end },
    });
    if (res.status !== 206) throw Error("Expected partial download");
    buf = Buffer.from(await res.arrayBuffer());
  }
  const at = 30 + buf.readUInt16LE(26) + buf.readUInt16LE(28);
  if (!buf.toString("utf8", 30, at).includes(name + ".trc")) throw Error(name);
  const trc = zlib.inflateRawSync(buf.subarray(at));
  if (zlib.crc32(trc) !== buf.readUInt32LE(14)) throw Error("TRC CRC mismatch");
  const rows = trc.toString().split(/\r?\n/),
    keys = rows[3].split("\t");
  const samples = rows
    .slice(5)
    .filter((l) => /^\d/.test(l))
    .slice(0, 810)
    .map((line) => {
      const arr = line.split("\t"),
        r = {};
      for (let j = 2; j < keys.length; j += 3)
        r[keys[j]] = arr.slice(j, j + 3).map((x) => (x ? Number(x) : NaN));
      return r;
    });
  for (const [id, begin, finish] of clips) {
    const frames = samples.slice(begin, finish + 1);
    const across = unit(
      mean(...frames.map((r) => sub(r.LSHO, r.RSHO))).map((x, i) =>
        i === 1 ? 0 : x,
      ),
    );
    const front = [-across[2], 0, across[0]];
    const axis = (a, b, s = 1) => {
      const d = sub(a, b);
      return [s * dot(d, across), d[1], dot(d, front)];
    };
    const data = frames.map((r) => {
      const hips = mean(r.LASI, r.RASI, r.LPSI, r.RPSI);
      const torso = axis(mean(r.LSHO, r.RSHO), hips);
      const both = ["L", "R"].flatMap((side, i) => {
        const m = (k) => r[side + k],
          s = i ? -1 : 1;
        const foot = axis(m("TOE"), m("HEE"), s);
        const thigh = axis(m("KNE"), hips, s);
        // Hip joint centre displaced from pelvis centre. Lateral markers sit outside the joint.
        thigh[0] -= 0.138;
        thigh[1] += 0.04;
        const upper = axis(m("ELB"), m("SHO"), s);
        const lower = axis(m("FIN"), m("ELB"), s);
        return [
          ...unit(thigh),
          ...unit(axis(m("ANK"), m("KNE"), s)),
          ...unit(upper),
          ...unit(lower),
          Math.atan2(-foot[1], Math.hypot(foot[0], foot[2])) - 0.11,
          Math.atan2(foot[0], foot[2]),
        ];
      });
      return [
        Math.atan2(torso[2], torso[1]),
        Math.min(r.LANK[1], r.RANK[1]),
        ...both,
      ];
    });
    const floor = Math.min(...data.map((r) => r[1]));
    for (const row of data)
      row[1] = id === 283 ? Math.max(0, row[1] - floor - 0.012) : 0;
    if (!data.flat().every(Number.isFinite))
      throw Error("Missing markers in " + id);
    // Downsample to 60 Hz, remove high-frequency noise and close the seam.
    const last = data.length - 1;
    const filtered = data.map((row, j) =>
      row.map((v, k) => {
        let acc = 0;
        for (let x = -3; x <= 3; x++)
          acc +=
            (4 - Math.abs(x)) * data[Math.max(0, Math.min(last, j + x))][k];
        return acc / 16;
      }),
    );
    const out = filtered
      .filter((_, i) => i % 2 === 0)
      .map((row, i) =>
        row.map((v, k) => {
          const delta = filtered[last][k] - filtered[0][k];
          return Math.round(
            10000 *
              (v +
                delta *
                  0.5 *
                  (Math.max(0, 1 - (2 * i) / 12) ** 2 -
                    Math.max(0, 1 - (last - 2 * i) / 12) ** 2)),
          );
        }),
      );
    if (last % 2 === 0) out.pop();
    tracks[id] = { ms: Math.round((last / 120) * 1000), rows: out };
  }
}
fs.writeFileSync(
  fileURLToPath(
    new URL("../../app/fitness/capture/optitrack.json", import.meta.url),
  ),
  JSON.stringify(tracks) + "\n",
);

fs.writeFileSync(new URL("../../app/fitness/capture/opticalIds.json",import.meta.url), JSON.stringify(Object.keys(tracks).map(Number))+"\n");
