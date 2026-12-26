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
function surface(data, focus, closed, id) {
  const {
    positions,
    indices,
    skinIndices,
    skinWeights,
    bones,
    shorts,
    gripDelta,
  } = data;
  const vertices = Float32Array.from(positions);
  const colors = new Float32Array(vertices.length);
  const silver = new T.Color(0xd1d8e1),
    fabric = new T.Color(0x1c273a),
    hot = new T.Color(0xff5224);
  const rgb = new T.Color();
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
    const cloth = shorts?.[i] ?? (y < 0.12 && y > -0.14 && x < 0.255 ? 1 : 0);
    rgb
      .copy(silver)
      .lerp(fabric, cloth)
      .lerp(hot, smooth(w, 0.09, 0.8))
      .toArray(colors, j);
    if (gripDelta && closed && (id !== 349 || vertices[j] > 0))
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
      const planted = !p.bar && !p.db && elbow.y > hand.y + 0.1;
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
      const held = closed && (id !== 349 || s === 1);
      if (held) {
        // Match the knuckle axis to the handle, independently of elbow flexion.
        segment(
          "hand" + suffix,
          wrist,
          hand,
          vec(s, 0, 0).applyQuaternion(handRot),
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
          support > 0.5 ? vec(-s * 0.86, -0.48, -0.13) : palm,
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
