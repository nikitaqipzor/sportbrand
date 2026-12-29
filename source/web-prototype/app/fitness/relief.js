// Shape the shared bind mesh once. All dimensions in the contour functions
// are millimetres in the neutral A-pose, before any exercise is sampled.
import { fitPalms } from "./grasp.js";
import { BufferAttribute, MathUtils } from "three";
const smooth = MathUtils.smoothstep;

// A single midpoint per shared edge keeps the skin watertight. Only refine
// the coarse regions, the silhouette of the head and the active grips.
function refine(geometry, grips, face) {
  const attrs = geometry.attributes;
  const { position: pos, skinIndex, skinWeight } = attrs;
  const edges = new Map(),
    pairs = [],
    triangles = [];
  function midpoint(i, j) {
    const key = Math.min(i, j) * pos.count + Math.max(i, j);
    const found = edges.get(key);
    if (found !== undefined) return found;
    const x = Math.abs(pos.getX(i) + pos.getX(j)) * 0.5;
    const y = (pos.getY(i) + pos.getY(j)) * 0.5;
    const hand = x > 0.47 && grips[Math.sign(pos.getX(i))];
    const skull = face && y > 0.613 && x < 0.119;
    if ((x > 0.47 && !hand) || (y > 0.56 && !skull) || y < -0.75) return -1;
    const dx = pos.getX(i) - pos.getX(j),
      dy = pos.getY(i) - pos.getY(j);
    const dz = pos.getZ(i) - pos.getZ(j);
    const spacing = skull
      ? 0.008
      : hand
        ? 0.006
        : x < 0.19 && y > 0.1
          ? 0.011
          : 0.018;
    if (dx * dx + dy * dy + dz * dz < spacing * spacing) return -1;
    const idx = pos.count + pairs.length / 2;
    pairs.push(i, j);
    edges.set(key, idx);
    return idx;
  }
  const a = geometry.index.array;
  for (let k = 0; k < a.length; k += 3) {
    const i = a[k],
      j = a[k + 1],
      l = a[k + 2];
    const u = midpoint(i, j),
      v = midpoint(j, l),
      w = midpoint(l, i);
    if (u >= 0 && v >= 0 && w >= 0)
      triangles.push(i, u, w, u, j, v, w, v, l, u, v, w);
    else if (u >= 0 && v >= 0) triangles.push(u, j, v, i, u, l, u, v, l);
    else if (v >= 0 && w >= 0) triangles.push(v, l, w, j, v, i, v, w, i);
    else if (w >= 0 && u >= 0) triangles.push(w, i, u, l, w, j, w, u, j);
    else if (u >= 0) triangles.push(i, u, l, u, j, l);
    else if (v >= 0) triangles.push(j, v, i, v, l, i);
    else if (w >= 0) triangles.push(l, w, j, w, i, j);
    else triangles.push(i, j, l);
  }

  for (const [key, attr] of Object.entries(attrs)) {
    const size = attr.itemSize;
    const out = new attr.array.constructor(
      (pos.count + pairs.length / 2) * size,
    );
    out.set(attr.array);
    if (attr !== skinIndex && attr !== skinWeight) {
      let k = attr.array.length;
      for (let j = 0; j < pairs.length; j += 2) {
        const i0 = pairs[j] * size,
          i1 = pairs[j + 1] * size;
        for (let c = 0; c < size; c++)
          out[k++] = (attr.array[i0 + c] + attr.array[i1 + c]) * 0.5;
      }
    }
    geometry.setAttribute(key, new BufferAttribute(out, size, attr.normalized));
  }

  // A midpoint blends influences of up to eight bones. Keep the strongest
  // four by joint ID, never interpolate the integer IDs themselves.
  const ids = new Uint16Array(8),
    mass = new Float32Array(8);
  for (let j = 0; j < pairs.length; j += 2) {
    let count = 0;
    for (let c = 0; c < 8; c++) {
      const k = pairs[j + (c >> 2)] * 4 + (c % 4);
      const w = skinWeight.array[k];
      if (!w) continue;
      const id = skinIndex.array[k];
      let t = 0;
      while (t < count && ids[t] !== id) t++;
      if (t === count) {
        ids[t] = id;
        mass[t] = 0;
        count++;
      }
      mass[t] += w;
    }
    const start = (pos.count + j / 2) * 4;
    let total = 0;
    for (let c = 0; c < Math.min(4, count); c++) {
      let top = 0;
      for (let t = 1; t < count; t++) if (mass[t] > mass[top]) top = t;
      attrs.skinIndex.array[start + c] = ids[top];
      attrs.skinWeight.array[start + c] = mass[top];
      total += mass[top];
      mass[top] = 0;
    }
    for (let c = 0; c < 4; c++) attrs.skinWeight.array[start + c] /= total;
  }
  // Project the new cranial midpoints onto the interpolated tangent planes.
  // Preserve original landmarks, eye rims, and the occipital contact patch.
  if (face) {
    const n = attrs.normal;
    for (let k = 0; k < pairs.length; k += 2) {
      const i = pairs[k],
        j = pairs[k + 1],
        m = pos.count + k / 2;
      if (attrs.position.getY(m) < 0.613 || attrs.position.getZ(m) < -0.057)
        continue;
      const h =
        ((pos.getX(j) - pos.getX(i)) * (n.getX(j) - n.getX(i)) +
          (pos.getY(j) - pos.getY(i)) * (n.getY(j) - n.getY(i)) +
          (pos.getZ(j) - pos.getZ(i)) * (n.getZ(j) - n.getZ(i))) *
        0.125;
      for (let c = 0; c < 3; c++)
        attrs.position.array[m * 3 + c] +=
          n.array[m * 3 + c] * MathUtils.clamp(h, -0.0006, 0.0013);
    }
  }
  geometry.setIndex(triangles);
}

// Elliptical bulge or groove. dx,dy follow the fibre direction of a muscle.
function oval(dx, dy, rx, ry) {
  const r = (dx / rx) ** 2 + (dy / ry) ** 2;
  return r > 10 ? 0 : Math.exp(-r);
}

function torso(x, y, z) {
  if (y < 85 || y > 575 || x > 212) return 0;
  let d;
  if (z > 0) {
    // Pectoral fan, lower pectoral fold and sternum.
    const sweep = y - 425 - 0.16 * (x - 85);
    d =
      12 * oval(x - 84, sweep, 88, 54) +
      5 * oval(x - 81, sweep - 43, 87, 28) -
      4 * oval(x - 78, sweep + 58, 68, 15) -
      6 * oval(x, y - 424, 12, 73);
    // Rectus bellies taper towards the pelvis. Keep the tendinous
    // intersections inclined rather than making a rectangular grid.
    const h = y - x * 0.06;
    d +=
      8 * oval(x - 37, h - 317, 35, 22) +
      9 * oval(x - 37, h - 267, 35, 24) +
      8 * oval(x - 35, h - 215, 34, 25) +
      6 * oval(x - 31, h - 154, 29, 38) -
      3 * oval(x, y - 245, 10, 98) -
      2.5 * oval(x - 74, y - 250, 13, 90);
    const flank = x - 108 - 0.24 * (y - 245);
    d +=
      8 * oval(flank, y - 227, 27, 68) +
      5 * oval(x - 119, y - 172 - 0.58 * (x - 119), 38, 18);
    for (const rib of [291, 317, 343])
      d += 6 * oval(x - 123, y - rib - 0.55 * (x - 123), 28, 12);
    d *= smooth(z, 12, 90);
  } else {
    // Trapezius, infraspinatus and lats framing the spinal groove.
    d =
      10 * oval(x - 52, y - 513 + 0.32 * (x - 52), 92, 36) +
      9 * oval(x - 44, y - 434 - 0.85 * (x - 44), 44, 63) +
      8 * oval(x - 122, y - 459 - 0.28 * (x - 122), 46, 31) -
      3 * oval(x - 112, y - 418 - 0.34 * (x - 112), 45, 15) +
      13 * oval(x - 123 - 0.34 * (y - 346), y - 346, 49, 74) +
      5 * oval(x - 98 - 0.35 * (y - 288), y - 288, 30, 76) +
      6 * oval(x - 34, y - 278, 25, 98) -
      4 * oval(x, y - 395, 12, 122);
    d *= smooth(-z, 4, 54);
  }
  return (
    d *
    smooth(y, 85, 140) *
    (1 - smooth(y, 535, 575)) *
    (1 - smooth(x, 160, 212))
  );
}

function arm(x, y, z) {
  if (x < 145 || y < 158 || y > 586) return 0;
  // Follow the humerus from the shoulder to the elbow.
  const t = (x - 203) * 0.657 - (y - 526) * 0.754;
  const r = (x - 203) * 0.754 + (y - 526) * 0.657;
  const front = smooth(z, -25, 32);
  let d =
    8 * oval(t - 44, r - 50, 71, 51) +
    4 * oval(t - 43, z, 64, 74) -
    3 * oval(t - 114 + Math.abs(z) * 0.36, r - 37, 16, 45);
  d +=
    front *
      (12 * oval(t - 174, r + 3, 68, 46) - 3 * oval(t - 187, r - 40, 65, 14)) +
    (1 - front) *
      (10 * oval(t - 164, r + 24, 77, 32) + 7 * oval(t - 174, r - 25, 58, 32));
  // Proximal forearm flexors, clear of the wrist and grip.
  const u = (x - 410) * 0.506 - (y - 289) * 0.481 + (z + 3) * 0.713;
  d += 6 * oval(u - 86, r - 44, 66, 32) * smooth(t, 260, 330);
  return (
    d *
    smooth(x, 145, 207) *
    (1 - smooth(x, 464, 495)) *
    smooth(y, 158, 210) *
    (1 - smooth(y, 545, 586))
  );
}

function leg(x, y, z) {
  if (y > -78 || y < -768 || x < 10) return 0;
  const h = -y;
  let d;
  if (h < 440) {
    const dx = x - 105 - 0.093 * h;
    const front = smooth(z, 26, 94);
    // Central rectus, outer sweep and distal teardrop of the vastus medialis.
    const quad =
      13 * oval(dx - 6, h - 246, 28, 119) +
      11 * oval(dx - 57, h - 236, 25, 95) +
      11 * oval(dx + 32 + 0.13 * (h - 342), h - 342, 25, 55) -
      4 * oval(dx - 31, h - 263, 14, 73) -
      4 * oval(dx + 16, h - 293, 14, 77);
    const ham =
      8 * oval(dx - 33, h - 246, 34, 89) +
      6 * oval(dx + 35, h - 259, 35, 105) -
      2 * oval(dx, h - 304, 15, 97);
    d =
      (front * quad + (1 - front) * ham) *
      smooth(h, 78, 170) *
      (1 - smooth(h, 362, 437));
  } else {
    const dx = x - 145 - (h - 436) * 0.1;
    const calf =
      10 * oval(dx + 23, h - 560, 27, 77) +
      8 * oval(dx - 24, h - 548, 27, 59) -
      2 * oval(dx, h - 535, 12, 48);
    d =
      (calf * (1 - smooth(z, -25, 36)) +
        4 * oval(dx - 21, h - 615, 19, 85) * smooth(z, 18, 57)) *
      smooth(h, 450, 500) *
      (1 - smooth(h, 680, 768));
  }
  return d * smooth(x, 10, 68);
}

export function applyRelief(geometry, grips = {}, face = false) {
  refine(geometry, grips, face);
  if (grips[1] || grips[-1]) fitPalms(geometry, grips);
  const { position, normal } = geometry.attributes;
  // Planar midpoint subdivision alone changes area-weighted vertex normals.
  // Carry over only the change caused by the actual muscle displacement.
  const basis = normal.array.slice();
  geometry.computeVertexNormals();
  const planar = normal.array.slice();
  for (let i = 0; i < position.count; i++) {
    const x = 1000 * Math.abs(position.getX(i));
    const y = 1000 * position.getY(i),
      z = 1000 * position.getZ(i);
    const h = (torso(x, y, z) + arm(x, y, z) + leg(x, y, z)) * 0.001;
    if (!h) continue;
    const k = i * 3;
    for (let c = 0; c < 3; c++) position.array[k + c] += h * basis[k + c];
  }
  geometry.computeVertexNormals();
  for (let i = 0; i < normal.array.length; i++) {
    normal.array[i] = basis[i] + 1.24 * (normal.array[i] - planar[i]);
  }
  geometry.normalizeNormals();
}
