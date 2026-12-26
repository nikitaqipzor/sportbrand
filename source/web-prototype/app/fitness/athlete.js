import * as T from "three";
const vec = (...args) => new T.Vector3(...args);
const front = vec(0, 0, 1),
  vertical = vec(0, 1, 0);
const world = (a, s) => vec(s * a[0], a[1], a[2]);
const parents = {
  spine: "pelvis",
  torso: "spine",
  neck: "torso",
  head: "neck",
};
for (const side of ["L", "R"]) {
  const name = (k) => k + side;
  for (const [child, parent] of [
    ["upper", "collar"],
    ["fore", "upper"],
    ["hand", "fore"],
    ["shin", "thigh"],
    ["foot", "shin"],
  ])
    parents[name(child)] = name(parent);
  parents[name("collar")] = "torso";
  parents[name("thigh")] = "pelvis";
}
function basis(direction, normal) {
  const y = direction.clone().normalize();
  const x = vec().crossVectors(y, normal);
  if (x.lengthSq() < 1e-7)
    x.crossVectors(y, Math.abs(y.y) > 0.95 ? front : vertical);
  x.normalize();
  return new T.Quaternion().setFromRotationMatrix(
    new T.Matrix4().makeBasis(x, y, vec().crossVectors(x, y)),
  );
}
// Rest-space coordinates are interpolated before the material boundaries are
// drawn. A binary per-vertex shorts mask turns into large teeth at the waist.
function finishMaterial(shader) {
  shader.fragmentShader = shader.fragmentShader.replace(
    "#include <color_fragment>",
    `
    float height = vColor.r - 1.0;
    float feather = max(0.001, fwidth(height) * 0.65);
    float hem = smoothstep(-0.178 - feather, -0.178 + feather, height);
    float belt = smoothstep(0.103 - feather, 0.103 + feather, height);
    float cloth = hem * (1.0 - belt);
    float piping = smoothstep(0.077 - feather, 0.077 + feather, height)
      + 0.6 * (1.0 - smoothstep(-0.165 - feather, -0.165 + feather, height));
    vec3 fabric = mix(vec3(0.012,0.022,0.046), vec3(0.041,0.062,0.106), piping);
    vec3 surface = mix(vec3(0.638,0.696,0.768), fabric, cloth);
    float muscle = smoothstep(0.14, 0.72, vColor.g);
    diffuseColor.rgb *= mix(surface, vec3(1.0,0.084,0.017), muscle) * vColor.b;
    `,
  );
}
// Enhance the relief of the bind surface without shifting any landmarks.
// Only the normal component of the neighbour average measures local cavities.
function finishNormals(geometry) {
  const { position, normal, color } = geometry.attributes;
  const index = geometry.index.array;
  const sum = new Float32Array(position.count);
  const count = new Uint16Array(position.count);
  const edge = vec();
  for (let i = 0; i < index.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      const a = index[i + k],
        b = index[i + ((k + 1) % 3)];
      edge.set(
        position.getX(b) - position.getX(a),
        position.getY(b) - position.getY(a),
        position.getZ(b) - position.getZ(a),
      ).normalize();
      sum[a] += normal.getX(a) * edge.x + normal.getY(a) * edge.y + normal.getZ(a) * edge.z;
      count[a]++;
    }
  }
  const n = vec();
  for (let i = 0; i < position.count; i++) {
    const cavity = Math.max(0, sum[i] / Math.max(count[i], 1));
    color.setZ(i, 1 - Math.min(0.42, 1.65 * cavity));
    const x = position.getX(i),
      y = position.getY(i),
      z = position.getZ(i);
    if (Math.abs(x) > 0.18 || y < 0.1 || y > 0.56 || z < 0.045) continue;
    n.fromBufferAttribute(normal, i);
    const strength = T.MathUtils.smoothstep(n.z, 0.25, 0.85);
    function ridge(cx, cy, width, height, depth) {
      const dx = (Math.abs(x) - cx) / width, dy = (y - cy) / height;
      const slope = 2 * depth * strength * Math.exp(-dx * dx - dy * dy);
      n.x += Math.sign(x) * slope * dx / width;
      n.y += slope * dy / height;
    }
    ridge(0.082, 0.428, 0.076, 0.056, 0.014);
    ridge(0.077, 0.365, 0.07, 0.021, -0.003);
    for (const h of [0.165, 0.225, 0.279, 0.323])
      ridge(0.039, h, 0.033, 0.024, 0.006);
    n.normalize().toArray(normal.array, i * 3);
  }
}
// Each hand is independent. A rod must stay at the palm during the cycle,
// not merely intersect it once as a cable or rail could.
export function handleGrips(frames) {
  const grips = {};
  for (const s of [1, -1]) {
    let best = Infinity;
    frames[0].props?.forEach((rod, i) => {
      if (rod.type !== "rod" || rod.r < 0.012 || rod.r > 0.032) return;
      let score = 0;
      for (const frame of frames) {
        const part = frame.props?.[i];
        if (part?.type !== "rod") return;
        const q = s < 0 && frame.other ? frame.other : frame;
        const hand = world(q.hand, s);
        const a = vec(...part.a), axis = vec(...part.b).sub(a);
        const length = axis.length();
        if (length < 0.09) return;
        axis.normalize();
        const along = hand.clone().sub(a).dot(axis);
        const gap = hand.distanceTo(a.addScaledVector(axis, T.MathUtils.clamp(along, 0, length)));
        if (gap > 0.015) return;
        // Prefer a centred grip to a structural bar at the same intersection.
        score += gap + 0.01 * Math.abs(along / length - 0.5);
      }
      if (score < best) {
        best = score;
        const d = vec(...rod.b).sub(vec(...rod.a));
        const sign = Math.abs(d.x) >= Math.max(Math.abs(d.y), Math.abs(d.z))
          ? Math.sign(d.x) * s
          : Math.abs(d.y) > Math.abs(d.z) ? Math.sign(d.y) : Math.sign(d.z);
        grips[s] = { i, sign };
      }
    });
  }
  return grips;
}
const holding = (grips, s, id) => grips === true ? (id !== 349 || s > 0) : !!grips?.[s];
function surface(data, focus, closed, id) {
  const {
    positions,
    indices,
    skinIndices,
    skinWeights,
    bones,
    gripDelta,
  } = data;
  const vertices = Float32Array.from(positions);
  const colors = new Float32Array(vertices.length);
  const smooth = T.MathUtils.smoothstep;
  for (let i = 0; i < vertices.length / 3; i++) {
    const j = i * 3,
      x = Math.abs(vertices[j]),
      y = vertices[j + 1],
      z = vertices[j + 2];
    let w = 0;
    for (let k = 0; k < 4; k++) {
      const idx = 4 * i + k,
        name = bones[skinIndices[idx]].name.replace(/[LR]$/, "");
      const mass = skinWeights[idx];
      const anterior = smooth(z, -0.03, 0.055);
      if (name === "torso" || name === "spine" || name === "collar") {
        if (focus === "chest")
          w +=
            mass *
            anterior *
            smooth(y, 0.34, 0.4) *
            (1 - smooth(y, 0.502, 0.561)) *
            smooth(x, 0.001, 0.025);
        if (focus === "back")
          w +=
            mass *
            (1 - anterior) *
            smooth(y, 0.135, 0.285) *
            (1 - smooth(y, 0.47, 0.57));
        if (focus === "core")
          w +=
            mass *
            anterior *
            (1 - smooth(y, 0.325, 0.405)) *
            smooth(y, 0.07, 0.16);
        if (focus === "trap")
          w += mass * (1 - anterior) * smooth(y, 0.363, 0.515);
      }
      const h = bones[skinIndices[idx]].head,
        t = bones[skinIndices[idx]].tail;
      const a = vec(...h),
        d = vec(...t).sub(a);
      const v = vec(vertices[j], y, z).sub(a),
        u = v.dot(d) / d.lengthSq();
      const relative = v.z - u * d.z;
      if (name === "upper") {
        if (focus === "shoulder") w += mass * (1 - smooth(u, 0.19, 0.48));
        if (focus === "biceps" || focus === "triceps")
          w +=
            mass *
            smooth(u, 0.13, 0.35) *
            (1 - smooth(u, 0.72, 0.94)) *
            smooth(relative * (focus === "biceps" ? 1 : -1), -0.024, 0.031);
      }
      if (name === "fore" && focus === "forearm") w += mass;
      if (name === "thigh" && (focus === "quad" || focus === "hamstring"))
        w +=
          mass *
          (1 - smooth(u, 0.72, 0.954)) *
          smooth(relative * (focus === "quad" ? 1 : -1), -0.02, 0.049);
      if (name === "shin" && focus === "calf")
        w += mass * (1 - smooth(u, 0.49, 0.81)) * smooth(-relative, 0, 0.048);
      if ((name === "pelvis" || name === "thigh") && focus === "glute")
        w += mass * (1 - anterior) * smooth(y, -0.2, -0.053);
    }
    // Pack garment height, muscle involvement and cavity shading in vColor.
    colors[j] = x > 0.3 ? 1.5 : 1 + y;
    colors[j + 1] = w;
    if (gripDelta && holding(closed, Math.sign(vertices[j]), id))
      for (let c = 0; c < 3; c++) vertices[j + c] += gripDelta[j + c];
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.BufferAttribute(vertices, 3));
  geometry.setAttribute("color", new T.BufferAttribute(colors, 3));
  geometry.setAttribute(
    "skinIndex",
    new T.Uint16BufferAttribute(skinIndices, 4),
  );
  geometry.setAttribute(
    "skinWeight",
    new T.Float32BufferAttribute(skinWeights, 4),
  );
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  finishNormals(geometry);
  return geometry;
}
// One continuous surface, driven by the same joint targets as the angle overlay.
export function createAthlete(data, focus, closed = false, id) {
  const mesh = new T.SkinnedMesh(
    surface(data, focus, closed, id),
    new T.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.68,
      metalness: 0.045,
      side: T.DoubleSide,
    }),
  );
  mesh.frustumCulled = false;
  mesh.material.onBeforeCompile = finishMaterial;
  // The toes also have independent deformation channels for foot drills.
  const footDrill = [681, 682, 683].includes(id);
  const pos = mesh.geometry.attributes.position;
  const toes = [];
  if (footDrill) {
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i),
        y = pos.getY(i),
        z = pos.getZ(i);
      if (y < -0.88 && z > 0.044)
        toes.push({
          i,
          x,
          y,
          z,
          big: Math.abs(x) < 0.172,
          weight: T.MathUtils.smoothstep(z, 0.135, 0.182),
        });
    }
  }
  const joints = {},
    bones = data.bones.map((def) => {
      const bone = new T.Bone();
      bone.name = def.name;
      bone.matrixAutoUpdate = false;
      const origin = vec(...def.head),
        dir = vec(...def.tail).sub(origin);
      joints[bone.name] = {
        bone,
        origin,
        dir,
        length: dir.length(),
        world: new T.Matrix4().makeTranslation(origin.x, origin.y, origin.z),
      };
      return bone;
    });
  const order = [];
  function attach(name) {
    const joint = joints[name];
    if (joint.bone.parent) return;
    const parent = parents[name];
    if (parent) attach(parent);
    (parent ? joints[parent].bone : mesh).add(joint.bone);
    order.push(name);
  }
  for (const bone of bones) attach(bone.name);
  function update() {
    for (const name of order) {
      const j = joints[name],
        parent = parents[name];
      if (parent)
        j.bone.matrix.copy(joints[parent].world).invert().multiply(j.world);
      else j.bone.matrix.copy(j.world);
      j.bone.matrixWorldNeedsUpdate = true;
    }
    mesh.updateMatrixWorld(true);
  }
  update();
  const skeleton = new T.Skeleton(bones);
  mesh.bind(skeleton);
  mesh.normalizeSkinWeights();
  function rigid(name, at, rot) {
    joints[name].world.compose(at, rot, vec(1, 1, 1));
  }
  function segment(name, a, b, ref, restRef = front) {
    const j = joints[name],
      d = b.clone().sub(a);
    const base = basis(j.dir, restRef);
    const target = basis(d, ref);
    j.world
      .compose(a, target, vec(1, d.length() / j.length, 1))
      .multiply(new T.Matrix4().makeRotationFromQuaternion(base.invert()));
  }
  function animate(p, sides) {
    const root = vec(...p.root),
      rotation = new T.Quaternion().setFromEuler(
        new T.Euler(p.pitch, p.yaw || 0, p.roll || 0),
      );
    const local = (v) => v.clone().applyQuaternion(rotation).add(root);
    const f = front.clone().applyQuaternion(rotation);
    for (const name of ["pelvis", "spine", "torso", "neck"]) {
      const j = joints[name];
      rigid(name, local(j.origin), rotation);
      if (name === "torso") j.world.scale(vec(1, 1, 1 + (p.breath || 0)));
    }
    const headRotation = rotation
      .clone()
      .multiply(
        new T.Quaternion().setFromEuler(
          new T.Euler(p.neck || 0, p.headTurn || 0, p.headTilt || 0),
        ),
      );
    rigid("head", local(joints.head.origin), headRotation);
    for (const side of sides) {
      const s = side.s,
        suffix = s > 0 ? "L" : "R";
      const q = s < 0 && p.other ? p.other : p;
      const point = (k) => world(q[k], s);
      const shoulder = point("shoulder"),
        elbow = point("elbow"),
        hand = point("hand"),
        hip = point("hip"),
        knee = point("knee"),
        ankle = point("ankle");
      const normal = (key) => {
        const n = front.clone().applyQuaternion(side[key].quaternion);
        n.x *= s;
        return n;
      };
      const collar = "collar" + suffix;
      segment(collar, local(joints[collar].origin), shoulder, f);
      const upper = joints["upper" + suffix],
        fore = joints["fore" + suffix];
      const bend = vec().crossVectors(upper.dir, fore.dir);
      const bicep = vec().crossVectors(bend, upper.dir),
        palm = vec().crossVectors(bend, fore.dir);
      const wrist = hand.clone().lerp(elbow, 0.215);
      const held = holding(closed, s, id);
      const planted = !held && !p.bar && !p.db && elbow.y > hand.y + 0.1;
      const support = planted
        ? 1 - T.MathUtils.smoothstep(hand.y, 0.054, 0.165)
        : 0;
      if (support) wrist.lerp(hand.clone().add(vec(0, 0.025, -0.039)), support);
      segment("upper" + suffix, shoulder, elbow, normal("upper"), bicep);
      segment("fore" + suffix, elbow, wrist, normal("fore"), palm);
      const handRot = new T.Quaternion().setFromEuler(
        new T.Euler(q.wrist || 0, s * (q.turn || 0), 0),
      );
      const handGuide = normal("fore").applyQuaternion(handRot);
      if (held) {
        // Match the knuckle axis to the handle, independently of elbow flexion.
        const grip = closed[s], rod = grip && p.props?.[grip.i];
        const along = rod?.type === "rod"
          ? vec(...rod.b).sub(vec(...rod.a)).multiplyScalar(grip.sign).normalize()
          : vec(s, 0, 0).applyQuaternion(handRot);
        segment(
          "hand" + suffix,
          wrist,
          hand,
          along,
          vec(0.38 * s, -0.45, -0.81),
        );
      } else {
        const end = hand
          .clone()
          .lerp(wrist.clone().add(vec(0, -0.011, 0.069)), support);
        if (q.wrist && !support)
          end
            .sub(wrist)
            .applyAxisAngle(vec(1, 0, 0), q.wrist)
            .add(wrist);
        segment(
          "hand" + suffix,
          wrist,
          end,
          handGuide.lerp(vec(0, -1, 0), support),
          palm.normalize().lerp(vec(-s * 0.86, -0.48, -0.13), support),
        );
      }
      segment("thigh" + suffix, hip, knee, normal("thigh"));
      segment("shin" + suffix, knee, ankle, normal("shin"));
      const foot = side.foot.rotation;
      rigid(
        "foot" + suffix,
        ankle,
        new T.Quaternion().setFromEuler(
          new T.Euler(foot.x, s * foot.y, s * foot.z),
        ),
      );
    }
    if (footDrill) {
      for (const toe of toes) {
        const { i, x, y, z, weight, big } = toe,
          q = x > 0 ? p : p.other || p;
        const a = (big ? q.bigToe : q.toe) || 0;
        const arch =
          (q.arch || 0) *
          0.012 *
          Math.sin(Math.PI * T.MathUtils.clamp((z - 0.044) / 0.11, 0, 1));
        pos.setXYZ(
          i,
          x,
          y + arch - (z - 0.135) * Math.sin(a) * weight,
          z + (z - 0.135) * (Math.cos(a) - 1) * weight,
        );
      }
      pos.needsUpdate = true;
    }
    update();
    skeleton.update();
  }
  return {
    mesh,
    animate,
    dispose() {
      skeleton.dispose();
      mesh.geometry.dispose();
      mesh.material.dispose();
    },
  };
}
let pending;
export function loadAthlete() {
  if (!pending)
    pending = fetch("/anatomy/athlete.json")
      .then((r) => {
        if (!r.ok) throw Error("Athlete asset unavailable");
        return r.json();
      })
      .catch((e) => {
        pending = null;
        throw e;
      });
  return pending;
}
