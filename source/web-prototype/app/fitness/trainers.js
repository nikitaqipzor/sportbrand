import * as T from "three";

// Cross sections in millimetres, in the ankle's bind frame. Columns give
// heel-to-toe distance, lateral shift, half width, tread, welt and upper.
const last = [
  [-66, 0, 0, -74, -57, -18],
  [-64, 0, 13, -75, -57, -8],
  [-60, 0, 24, -77, -58, 4],
  [-54, 0, 32, -81, -60, 20],
  [-45, 1, 39, -86, -61, 27],
  [-33, 2, 43, -88.5, -62, 27],
  [-17, 2, 45, -88.5, -63, 23],
  [0, 2, 45, -88.5, -63, 21],
  [18, 2, 45, -87, -64, 22],
  [38, 3, 45, -85, -65, 31],
  [54, 4, 46, -85, -66, 32],
  [70, 5, 49, -86, -66, 23],
  [87, 6, 53, -88, -67, 10],
  [107, 6, 57, -88.5, -68, -3],
  [125, 5, 58, -88.5, -69, -13],
  [140, 4, 57, -88.5, -69, -20],
  [155, 2, 55, -88, -68, -23],
  [168, 0, 51, -86, -66, -25],
  [181, -3, 43, -83, -62, -28],
  [191, -7, 33, -78, -59, -33],
  [197, -10, 22, -73, -57, -39],
  [201, -12, 11, -70, -56, -44],
  [202, -13, 0, -69, -56, -46],
];
const smooth = T.MathUtils.smoothstep;
const V = (...a) => new T.Vector3(...a);

function trainerGeometry() {
  const positions = [],
    colors = [],
    indices = [];
  const knit = 0x3d4654,
    trim = 0x202730,
    tread = 0x252932,
    edge = 0x86929f;
  const color = new T.Color();
  function vertex(point, tint) {
    positions.push(...point);
    colors.push(...color.setHex(tint).toArray());
  }
  // Run each continuous panel as one grid. Split only at hard seams.
  function panel(rows, columns, point, flip = false) {
    const start = positions.length / 3;
    rows.forEach((row, i) =>
      columns.forEach((t, j) => {
        const [p, c] = point(row, t);
        vertex(p, c);
        if (i && j) {
          const d = start + i * columns.length + j,
            a = d - columns.length - 1,
            b = d - 1,
            next = a + 1;
          if (flip) indices.push(a, next, b, b, next, d);
          else indices.push(a, b, next, b, d, next);
        }
      }),
    );
  }
  function cord(points, r, c, closed = false) {
    const tube = new T.TubeGeometry(
      new T.CatmullRomCurve3(points, closed),
      closed ? points.length * 2 : points.length + 2,
      r,
      closed ? 7 : 5,
      closed,
    );
    const first = positions.length / 3;
    const coords = tube.attributes.position;
    for (let i = 0; i < coords.count; i++)
      vertex([coords.getX(i), coords.getY(i), coords.getZ(i)], c);
    for (const i of tube.index.array) indices.push(first + i);
  }
  const rows = last.map((r) => r[0]);
  function section(z) {
    const i = rows.findIndex((t) => t >= z);
    if (i <= 0 || rows[i] === z) return last[Math.max(i, 0)];
    const f = (z - rows[i - 1]) / (rows[i] - rows[i - 1]);
    return last[i - 1].map((v, k) => T.MathUtils.lerp(v, last[i][k], f));
  }
  function upper(z, t, offset = 0) {
    const [, x, w, , welt, top] = section(z);
    const u = (t * Math.PI) / 2,
      h = Math.cos(u) ** 0.83;
    const opening = 22 * smooth(z, -52, -20) * (1 - smooth(z, 13, 43)) * h ** 4;
    return V(
      x + (0.951 * w + offset) * Math.sin(u),
      welt + (top - welt + offset) * h - opening,
      z,
    );
  }
  panel(rows, [1, 0.93, 0.79, 0, -0.79, -0.93, -1], (z, t) => {
    const [, x, w, ground] = section(z);
    return [[x + t * w * 0.98, ground + (Math.abs(t) === 1 ? 5 : 0), z], tread];
  });
  for (const s of [-1, 1]) {
    panel(
      rows,
      [0, 1, 2, 3, 4],
      (z, i) => {
        const [, x, w, g, welt] = section(z);
        const y = [g + 5, g + 7, welt - 3, welt - 1, welt][i];
        const sw = [0.98, 1, 1.01, 1, 0.951][i];
        return [
          [x + s * w * sw, y, z],
          [edge, 0xc3cbd1, 0xe0e5ea, 0xe9eef1, 0xa4abb8][i],
        ];
      },
      s > 0,
    );
  }
  const cross = Array.from({ length: 21 }, (_, i) => (i - 10) / 10);
  panel(rows, cross, (z, t) => {
    const inset = Math.abs(t) < 0.42 && z >= -33 && z <= 18;
    const dark = z <= -45 || z >= 181 || Math.abs(t) > 0.88;
    return [upper(z, t), inset ? 0x111721 : dark ? trim : knit];
  });
  // Heel stabiliser, lateral overlay, reinforced eye stay, toe bumper.
  for (const s of [-1, 1]) {
    function insert(outline, c, offset = 1.1) {
      const knots = [outline[0]];
      for (let i = 1; i < outline.length; i++) {
        const [z, l, h] = outline[i],
          [prev, a, b] = outline[i - 1];
        for (const v of rows) {
          if (v <= prev || v >= z) continue;
          const f = (v - prev) / (z - prev);
          knots.push([v, T.MathUtils.lerp(a, l, f), T.MathUtils.lerp(b, h, f)]);
        }
        knots.push(outline[i]);
      }
      panel(
        knots,
        Array.from({ length: 7 }, (_, i) => i / 6),
        ([z, l, h], f) => [upper(z, s * T.MathUtils.lerp(l, h, f), offset), c],
        s < 0,
      );
    }
    insert(
      [
        [-60, 0.44, 0.95],
        [-45, 0.48, 0.99],
        [-17, 0.61, 0.99],
        [18, 0.78, 0.98],
        [52, 0.95, 0.97],
      ],
      trim,
    );
    insert(
      [
        [-45, 0.56, 0.58],
        [-17, 0.65, 0.72],
        [0, 0.71, 0.78],
        [22, 0.81, 0.83],
      ],
      0x709aa5,
      2.1,
    );
    insert(
      [
        [38, 0.3, 0.41],
        [54, 0.28, 0.61],
        [70, 0.27, 0.52],
        [87, 0.25, 0.46],
        [107, 0.23, 0.4],
        [125, 0.2, 0.37],
        [137, 0.25, 0.32],
      ],
      trim,
    );
    insert(
      [
        [107, 0.98, 0.99],
        [140, 0.86, 0.99],
        [168, 0.71, 0.99],
        [181, 0.44, 0.99],
        [191, 0.02, 0.99],
        [197, 0.01, 0.99],
      ],
      0x2a313c,
    );
  }
  for (let i = 0; i < 5; i++) {
    const z = 51 + 14 * i;
    for (const s of [-1, 1]) {
      const points = Array.from({ length: 7 }, (_, j) =>
        upper(
          z + (14 * j) / 6,
          s * (0.35 - 0.018 * i) * (1 - j / 3),
          j === 0 || j === 6 ? -0.2 : s > 0 ? 4.1 : 2.3,
        ),
      );
      cord(points, 1.55, 0x9ba8b4);
    }
  }
  cord(
    Array.from({ length: 16 }, (_, i) => {
      const a = (i * Math.PI) / 8;
      return upper(-6 + 45 * Math.cos(a), 0.54 * Math.sin(a), 1);
    }),
    3.7,
    trim,
    true,
  );
  cord(
    [
      V(-7, 18, -54),
      V(-7, 32, -58),
      V(0, 34, -58),
      V(7, 32, -58),
      V(7, 18, -54),
    ],
    2.6,
    0x526677,
  );
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  g.setIndex(indices);
  // Keep the toe rocker inside the original contact arc on a rear lunge.
  g.scale(0.001, 0.001, 0.00097);
  g.computeVertexNormals();
  return g;
}

// Both feet share a single mirrored last. The foot drill morphs and the
// unshod model keep their original bind positions when the pair is absent.
export function fitTrainers(mesh, id) {
  const skeleton = mesh.skeleton;
  const feet = ["footL", "footR"].map((name) => skeleton.getBoneByName(name));
  if (feet.some((b) => !b)) return null;
  const geometry = trainerGeometry();
  const material = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.72,
    metalness: 0.055,
  });
  const positions = mesh.geometry.attributes.position;
  const rest = [];
  // Account for pedal thickness and the rower's angled foot support.
  const bike = [250, 540].includes(id) || (id >= 859 && id <= 918);
  const sole = bike
    ? 0.079
    : [19, 20, 21, 251, 542].includes(id)
      ? 0.0868
      : 0.0885;
  const shoes = feet.map((bone, k) => {
    const index = skeleton.bones.indexOf(bone);
    const ankle = V().setFromMatrixPosition(
      skeleton.boneInverses[index].clone().invert(),
    );
    for (let i = 0; i < positions.count; i++) {
      if (
        positions.getY(i) > ankle.y + 0.034 ||
        Math.abs(positions.getX(i) - ankle.x) > 0.09
      )
        continue;
      const p = V().fromBufferAttribute(positions, i);
      const y = p.y - ankle.y,
        z = p.z - ankle.z;
      const inside = Math.max(
        1 - smooth(y, -0.009, 0.034),
        smooth(z, 0.04, 0.084),
      );
      if (!inside) continue;
      rest.push([i, p.x, p.y, p.z]);
      p.sub(ankle);
      p.x *= 1 - 0.43 * inside;
      p.y = p.y * (1 - 0.45 * inside) - 0.012 * inside;
      p.z *= 1 - 0.55 * inside;
      p.add(ankle);
      positions.setXYZ(i, p.x, p.y, p.z);
    }
    const shoe = new T.Mesh(geometry, material);
    shoe.scale.set(k ? -1 : 1, sole / 0.0885, 1);
    shoe.castShadow = shoe.receiveShadow = true;
    bone.add(shoe);
    return shoe;
  });
  positions.needsUpdate = true;
  const floorHeight = [Infinity, Infinity],
    peak = [0, 0];
  return {
    // Fit the collar once using the camera's preflight samples. Both shoes
    // stay rigid. Reserve a millimetre for swing minima between samples.
    sample(p) {
      if (bike) return;
      for (let k = 0; k < 2; k++) {
        const q = k && p.other ? p.other : p;
        const y = q.ankle[1];
        peak[k] = Math.max(peak[k], y);
        if (
          y >= 0.081 &&
          y <= 0.095 &&
          Math.abs(q.foot ?? (p.heel || 0) * 5.66) <= 0.001 &&
          Math.abs(q.footRoll || 0) <= 0.001
        )
          floorHeight[k] = Math.min(y, floorHeight[k]);
      }
      // Alternate landings can fall between different sampled phases. Use
      // the lowest contact of the pair when both feet leave the ground.
      const swing = peak.map((h, k) => h - floorHeight[k] > 0.03);
      for (let k = 0; k < 2; k++) {
        const ground =
          swing[0] && swing[1] ? Math.min(...floorHeight) : floorHeight[k];
        if (!Number.isFinite(ground)) continue;
        shoes[k].position.y = sole - ground + (swing[k] ? 0.00135 : 0.00035);
      }
    },
    dispose() {
      for (const o of shoes) o.removeFromParent();
      for (const [i, x, y, z] of rest) positions.setXYZ(i, x, y, z);
      positions.needsUpdate = true;
      material.dispose();
      geometry.dispose();
    },
  };
}
