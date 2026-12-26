import { Vector3, Quaternion } from "three";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";

const root = fileURLToPath(new URL(".", import.meta.url));
const revision = "a8bc2d54ff0ac92e78ff71431b1023eda42bf482";
const baseURL =
  "https://raw.githubusercontent.com/makehumancommunity/makehuman/" +
  revision +
  "/makehuman/data/";
const sources = {
  "base.obj": [
    "3dobjs/base.obj",
    "8E761E6624B8F54536409135D1636DA63B32486A90D4897F84E121D144F6FB4C",
  ],
  "rig.json": [
    "rigs/default.mhskel",
    "99F179BCE0AA850B45D4191A1D0D234C5851F881C057439470DED3BDDF729A24",
  ],
  "weights.json": [
    "rigs/default_weights.mhw",
    "0F3641D651AE3D00AD6B4CCEE43142EDB109D3BD909D27D9E4139EF1BEED8625",
  ],
  "male.target": [
    "targets/macrodetails/caucasian-male-young.target",
    "70E228BA7164737DAE664454394536FC5935FA48D333C1A97D77E2DC6EACC5F5",
  ],
  "muscle.target": [
    "targets/macrodetails/universal-male-young-maxmuscle-averageweight.target",
    "C171FF9CC95E96273BEB3E3B1969A01988C2D4982EBC6FE04BF81CF72EE3B295",
  ],
};
function read(file) {
  const [url, checksum] = sources[file];
  const filename = root + file;
  if (!fs.existsSync(filename)) {
    const asset = execFileSync(
      "curl",
      ["-fsSL", "--max-time", "120", baseURL + url],
      { maxBuffer: 8 * 1024 * 1024 },
    );
    assert.equal(
      createHash("sha256").update(asset).digest("hex").toUpperCase(),
      checksum,
      url,
    );
    fs.writeFileSync(filename, asset);
  }
  const data = fs.readFileSync(filename);
  assert.equal(
    createHash("sha256").update(data).digest("hex").toUpperCase(),
    checksum,
    file,
  );
  return data.toString("utf8");
}
const rig = JSON.parse(read("rig.json"));
const weights = JSON.parse(read("weights.json")).weights;
const obj = read("base.obj").split(/\r?\n/);
const xyz = obj
  .filter((l) => l.startsWith("v "))
  .map((l) => l.trim().split(/\s+/).slice(1).map(Number));
for (const target of ["male.target", "muscle.target"]) {
  for (const line of read(target).split(/\r?\n/)) {
    if (!/^\d/.test(line)) continue;
    const [i, ...delta] = line.trim().split(/\s+/).map(Number);
    xyz[i] = xyz[i].map((v, k) => v + delta[k]);
  }
}
const mean = (vs) =>
  [0, 1, 2].map((i) => vs.reduce((s, v) => s + v[i], 0) / vs.length);
const joint = (name, end = "head") =>
  mean(rig.joints[rig.bones[name][end]].map((i) => xyz[i]));
const origin = mean([joint("upperleg01.L"), joint("upperleg01.R")]);
const local = (a) => a.map((x, i) => +((x - origin[i]) / 10).toFixed(5));
const v = xyz.map(local);
const jointAt = (name, end) => local(joint(name, end));
const lhead = (stem) => jointAt(stem + ".L");
const add = (a, b) => a.map((x, i) => x + b[i]);
const sub = (a, b) => a.map((x, i) => x - b[i]);
const mul = (a, k) => a.map((x) => x * k);
const unit = (a) => mul(a, 1 / Math.hypot(...a));
const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
const round = (x) => +x.toFixed(5);
const mirror = ([x, y, z]) => [-x, y, z];
const origin0 = [0, 0, 0];
const bones = [];
const bonesAt = [];
function bone(name, a, b, c, d, side = "") {
  const map = side === "R" ? mirror : (x) => x;
  bones.push({
    name: name + side,
    head: map(c).map(round),
    tail: map(d).map(round),
  });
  bonesAt.push([map(a), map(b)]);
}
const neck = jointAt("neck01"),
  skull = jointAt("head"),
  skullTip = jointAt("head", "tail");
const head0 = [0, 0.665, 0.013],
  head1 = [0, 0.819, 0.013];
bone("pelvis", origin0, [0, 0.1, 0], origin0, [0, 0.109, 0]);
bone("spine", [0, 0.1, 0], [0, 0.3, 0], [0, 0.109, 0], [0, 0.335, 0]);
bone("torso", [0, 0.3, 0], neck, [0, 0.335, 0], [0, 0.596, 0]);
bone("neck", neck, skull, [0, 0.596, 0], head0);
bone("head", skull, skullTip, head0, head1);
const sh = lhead("upperarm01"),
  el = lhead("lowerarm01"),
  wr = lhead("wrist"),
  gr = add(wr, mul(sub(lhead("finger3-1"), wr), 0.602));
const hip = lhead("upperleg01"),
  kn = lhead("lowerleg01"),
  ank = lhead("foot");
const sh0 = [0.203, 0.526, 0],
  el0 = add(sh0, mul(unit(sub(el, sh)), 0.315)),
  gr0 = add(el0, mul(unit(sub(gr, el)), 0.35));
const wr0 = add(el0, mul(sub(wr, el), 0.35 / Math.hypot(...sub(gr, el))));
const hip0 = [0.102, 0, 0],
  kn0 = add(hip0, mul(unit(sub(kn, hip)), 0.44)),
  ank0 = add(kn0, mul(unit(sub(ank, kn)), 0.435));
for (const side of ["L", "R"]) {
  bone("collar", lhead("clavicle"), sh, [0.022, 0.524, 0.006], sh0, side);
  bone("upper", sh, el, sh0, el0, side);
  bone("fore", el, wr, el0, wr0, side);
  bone("hand", wr, gr, wr0, gr0, side);
  bone("thigh", hip, kn, hip0, kn0, side);
  bone("shin", kn, ank, kn0, ank0, side);
  bone(
    "foot",
    ank,
    add(ank, [0, 0, 0.179]),
    ank0,
    add(ank0, [0, 0, 0.179]),
    side,
  );
}
const findBone = (name) => {
  const root = name.split(".")[0],
    side = name.split(".")[1] || "";
  for (const [re, target] of [
    [/^clavicle|^shoulder/, "collar"],
    [/^upperarm/, "upper"],
    [/^lowerarm/, "fore"],
    [/^wrist|^finger|^metacarpal/, "hand"],
    [/^upperleg/, "thigh"],
    [/^lowerleg/, "shin"],
    [/^foot|^toe/, "foot"],
  ]) {
    if (re.test(root)) return target + side;
  }
  if (/^(root|pelvis|spine05)/.test(root)) return "pelvis";
  if (/^spine0[34]/.test(root)) return "spine";
  if (/^(spine|breast)/.test(root)) return "torso";
  if (/^neck/.test(root)) return "neck";
  return "head";
};
const links = v.map(() => ({}));
for (const [key, list] of Object.entries(weights)) {
  const i = bones.findIndex((b) => b.name === findBone(key));
  for (const [j, w] of list) links[j][i] = (links[j][i] || 0) + w;
}
const model = {
  bones,
  positions: [],
  indices: [],
  skinIndices: [],
  skinWeights: [],
  shorts: [],
};
const remap = new Map();
// Model muscle groups in rest space, crossfading regional displacement
// with authored skin weights so there is no hard boundary at the joints.
const gaussian = (d, r) => Math.exp(-((d / r) ** 2));
const clamp = (x) => Math.min(1, Math.max(0, x));
function athleticForm(point, influences, sum) {
  const [x, y, z] = point;
  const u = Math.abs(x),
    sign = x < 0 ? -1 : 1;
  let result = point;
  for (const [idx, w] of influences) {
    const { head, tail, name } = bones[idx];
    const dir = sub(tail, head);
    const rel = sub(point, head);
    const t = dot(rel, dir) / dot(dir, dir);
    const radius = sub(rel, mul(dir, t));
    let offset = origin0;
    if (name.startsWith("upper")) {
      const deltoid = gaussian(t - 0.057, 0.24);
      const biceps = gaussian(t - 0.52, 0.24);
      const triceps = gaussian(t - 0.44, 0.31);
      offset = mul(
        radius,
        0.085 +
          0.19 * deltoid +
          (radius[2] > 0 ? 0.26 * biceps : 0.215 * triceps),
      );
    }
    if (name.startsWith("fore")) {
      offset = mul(radius, 0.055 + 0.16 * gaussian(t - 0.32, 0.31));
    }
    if (name.startsWith("thigh")) {
      const quad = gaussian(t - 0.46, 0.36);
      offset = mul(radius, 0.043 + 0.1 * quad);
      offset[2] += 0.007 * quad * clamp(radius[2] * 15);
    }
    if (name.startsWith("shin")) {
      offset = mul(radius, 0.038 + 0.081 * gaussian(t - 0.32, 0.25));
    }
    if (name === "spine" || name === "torso" || name.startsWith("collar")) {
      const high = gaussian(y - 0.414, 0.151),
        side = gaussian(u - 0.16, 0.069);
      const pec =
        gaussian(u - 0.079, 0.074) *
        gaussian(y - 0.426 - 0.16 * (u - 0.08), 0.076);
      const midline = gaussian(u, 0.013) * gaussian(y - 0.36, 0.145);
      let relief = 0.027 * pec - 0.005 * midline;
      for (const h of [0.165, 0.225, 0.279, 0.323]) {
        relief += 0.009 * gaussian(u - 0.039, 0.034) * gaussian(y - h, 0.024);
      }
      const lat = gaussian(y - 0.376, 0.127) * gaussian(u - 0.107, 0.09);
      const trap = gaussian(y - 0.492, 0.115) * gaussian(u - 0.055, 0.07);
      const posterior = 0.011 * lat + 0.013 * trap;
      offset = [
        sign * 0.019 * side * high,
        0,
        0.06 * high * z +
          clamp((z - 0.02) / 0.074) * relief -
          clamp((0.03 - z) / 0.07) * posterior,
      ];
    }
    result = add(result, mul(offset, w / sum));
  }
  return result;
}

function vertex(j) {
  if (remap.has(j)) return remap.get(j);
  const idx = remap.size;
  remap.set(j, idx);
  const influences = Object.entries(links[j])
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4);
  const sum = influences.reduce((s, [, w]) => s + w, 0);
  if (sum <= 0) throw Error("Unweighted vertex " + j);
  let pos = origin0;
  const source = v[j];
  const shorts =
    source[1] > 0.111 || source[1] < -0.18 || Math.abs(source[0]) > 0.26
      ? 0
      : 1;
  for (let k = 0; k < 4; k++) {
    const [key, w] = influences[k] || [0, 0],
      i = +key,
      b = bones[i];
    const [a, z] = bonesAt[i],
      delta = sub(z, a);
    const f = dot(sub(source, a), delta) / dot(delta, delta);
    let p = add(
      add(b.head, mul(sub(b.tail, b.head), f)),
      sub(sub(source, a), mul(delta, f)),
    );
    if (b.name.startsWith("foot")) p[1] = b.head[1] + (source[1] - a[1]) * 1.2;
    if (b.name === "torso") p[0] *= 1.06;
    if (shorts) {
      p[0] *= 1.027;
      p[2] *= 1.055;
    }
    pos = add(pos, mul(p, w / sum));
    model.skinIndices.push(i);
    model.skinWeights.push(round(w / sum));
  }
  model.shorts.push(shorts);
  model.positions.push(...athleticForm(pos, influences, sum).map(round));
  return idx;
}
let group;
for (const line of obj) {
  if (line.startsWith("g ")) group = line.slice(2).trim();
  if (
    line.startsWith("f ") &&
    ["body", "helper-l-eye", "helper-r-eye"].includes(group)
  ) {
    const vs = line
      .trim()
      .split(/\s+/)
      .slice(1)
      .map((x) => vertex(+x.split("/")[0] - 1));
    for (let i = 1; i < vs.length - 1; i++)
      model.indices.push(vs[0], vs[i], vs[i + 1]);
  }
}

const vec = (a) => new Vector3(...a);
// Build a second rest shape for a cylindrical power grip using HM08's
// phalange axes and weights; its offsets are applied before skinning.
const bendAxis = vec(sub(lhead("finger5-1"), lhead("finger2-1"))).normalize();
const curled = v.map(() => [0, 0, 0]);
for (const side of ["L", "R"]) {
  const flip = side === "R" ? mirror : (x) => x;
  for (let finger = 1; finger <= 5; finger++) {
    let orient = new Quaternion(),
      newJoint;
    for (let k = 1; k <= 3; k++) {
      const name = "finger" + finger + "-" + k + "." + side;
      const base = vec(flip(jointAt(name))),
        tip = vec(flip(jointAt(name, "tail")));
      if (k === 1) newJoint = base.clone();
      const delta = tip.clone().sub(base);
      if (finger === 1) {
        const direction = [
          [-0.56, -0.76, 0.32],
          [0.04, -0.98, -0.13],
          [0.67, -0.68, -0.34],
        ][k - 1];
        orient.setFromUnitVectors(
          delta.clone().normalize(),
          vec(direction).normalize(),
        );
      } else {
        orient.premultiply(
          new Quaternion().setFromAxisAngle(
            bendAxis,
            [0.887, 1.067, 0.678][k - 1],
          ),
        );
      }
      for (const [j, w] of weights[name]) {
        const src = vec(flip(v[j]));
        const dst = src.clone().sub(base).applyQuaternion(orient).add(newJoint);
        curled[j] = add(curled[j], mul(flip(dst.sub(src).toArray()), w));
      }
      newJoint.add(delta.applyQuaternion(orient));
    }
  }
}
model.gripDelta = [];
for (const [i] of remap) model.gripDelta.push(...curled[i].map(round));

console.log(remap.size, "vertices,", model.indices.length / 3, "triangles");
assert.equal(model.indices.length % 3, 0);
assert.equal(model.positions.length, model.gripDelta.length);
assert.equal(model.positions.length, remap.size * 3);
assert.equal(model.skinIndices.length, remap.size * 4);
assert.equal(model.skinWeights.length, remap.size * 4);
assert.equal(model.shorts.length, remap.size);
assert(
  model.indices.every((i) => Number.isInteger(i) && i >= 0 && i < remap.size),
);
assert(
  model.skinIndices.every(
    (i) => Number.isInteger(i) && i >= 0 && i < bones.length,
  ),
);
assert(model.positions.every(Number.isFinite));
assert(model.gripDelta.every(Number.isFinite));
for (let i = 0; i < model.skinWeights.length; i += 4) {
  const total = model.skinWeights.slice(i, i + 4).reduce((a, b) => a + b, 0);
  assert(Math.abs(total - 1) < 0.00003);
}
const output = new URL("../../public/anatomy/", import.meta.url);
fs.mkdirSync(output, { recursive: true });
fs.writeFileSync(new URL("athlete.json", output), JSON.stringify(model));
