import { finishMaterial } from "./athleteMaterial.js";
import { paintMuscles } from "./musclePaint.js";
import { applyRelief } from "./relief.js";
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
      edge
        .set(
          position.getX(b) - position.getX(a),
          position.getY(b) - position.getY(a),
          position.getZ(b) - position.getZ(a),
        )
        .normalize();
      sum[a] +=
        normal.getX(a) * edge.x +
        normal.getY(a) * edge.y +
        normal.getZ(a) * edge.z;
      count[a]++;
    }
  }
  for (let i = 0; i < position.count; i++) {
    const cavity = Math.max(0, sum[i] / Math.max(count[i], 1));
    color.setZ(i, 1 - Math.min(0.49, 2.1 * cavity));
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
        const a = vec(...part.a),
          axis = vec(...part.b).sub(a);
        const length = axis.length();
        if (length < 0.09) return;
        axis.normalize();
        const along = hand.clone().sub(a).dot(axis);
        const gap = hand.distanceTo(
          a.addScaledVector(axis, T.MathUtils.clamp(along, 0, length)),
        );
        if (gap > 0.015) return;
        // Prefer a centred grip to a structural bar at the same intersection.
        score += gap + 0.01 * Math.abs(along / length - 0.5);
      }
      if (score < best) {
        best = score;
        const d = vec(...rod.b).sub(vec(...rod.a));
        const sign =
          Math.abs(d.x) >= Math.max(Math.abs(d.y), Math.abs(d.z))
            ? Math.sign(d.x) * s
            : Math.abs(d.y) > Math.abs(d.z)
              ? Math.sign(d.y)
              : Math.sign(d.z);
        grips[s] = { i, sign };
      }
    });
  }
  return grips;
}
const holding = (grips, s, id) =>
  grips === true ? id !== 349 || s > 0 : !!grips?.[s];
function surface(data, focus, closed, id) {
  const { positions, indices, skinIndices, skinWeights, bones, gripDelta } =
    data;
  const vertices = Float32Array.from(positions);
  const colors = new Float32Array(vertices.length);
  for (let j = 0; j < vertices.length; j += 3) {
    colors[j] = Math.abs(vertices[j]) > 0.3 ? 1.5 : 1 + vertices[j + 1];
    if (gripDelta && id !== 106 && holding(closed, Math.sign(vertices[j]), id))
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
  applyRelief(geometry);
  // The scapulae press into the pad. Attenuate only the posterior
  // surface within its width, leaving the anterior bar contact unchanged.
  const flat = [12, 396, 398, 400, 401, 416, 439, 441, 448].includes(id);
  if (flat || [13, 397, 440].includes(id)) {
    const pos = geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const h = pos.getY(i),
        x = Math.abs(pos.getX(i));
      if (h < 0.13 || h > 0.58 || x > 0.155) continue;
      const pad = flat ? 0.0875 + 0.042 * h : 0.105;
      const depth = Math.max(0, -pos.getZ(i) - pad);
      const contact = 1 - T.MathUtils.smoothstep(x, 0.133, 0.155);
      pos.setZ(i, pos.getZ(i) + depth * 0.76 * contact);
    }
  }
  finishNormals(geometry);
  paintMuscles(geometry, bones, id, focus);
  return geometry;
}
// One continuous surface, driven by the same joint targets as the angle overlay.
export function createAthlete(data, focus, closed = false, id) {
  const mesh = new T.SkinnedMesh(
    surface(data, focus, closed, id),
    new T.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.606,
      metalness: 0.042,
      side: T.DoubleSide,
    }),
  );
  mesh.frustumCulled = false;
  const intensity = { value: 2 };
  mesh.material.shadowSide = T.BackSide;
  mesh.material.onBeforeCompile = (shader) => finishMaterial(shader, intensity);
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
  // A handle parallel to the forearm has no well-defined projected axis.
  // Transport the previous normal across that singularity and limit axial
  // speed without moving the palm off its target. Scrubbing starts a new frame.
  function handFrame(name, wrist, end, ref, restRef, dt, held) {
    const j = joints[name],
      axis = end.clone().sub(wrist).normalize();
    const normal = ref.clone().addScaledVector(axis, -axis.dot(ref));
    const strength = normal.length();
    if (j.axis && dt <= 0.12) {
      const carried = j.normal.applyQuaternion(
        new T.Quaternion().setFromUnitVectors(j.axis, axis),
      );
      const angle = Math.atan2(
        axis.dot(vec().crossVectors(carried, normal)),
        carried.dot(normal),
      );
      const limit = dt * 9.5 * T.MathUtils.smoothstep(strength, 0.025, 0.35);
      normal
        .copy(carried)
        .applyAxisAngle(axis, T.MathUtils.clamp(angle, -limit, limit));
    } else if (strength < 0.001) {
      normal
        .copy(Math.abs(axis.y) > 0.95 ? front : vertical)
        .projectOnPlane(axis);
    }
    j.normal = normal.normalize();
    j.axis = axis;
    const rot = basis(axis, normal).multiply(basis(j.dir, restRef).invert());
    // Opening the hand onto a mat also changes its rest frame. Avoid a
    // half-turn in a single sample while the weight transfers to the palm.
    if (!held && j.rotation && dt <= 0.12)
      rot.copy(j.rotation.rotateTowards(rot, dt * 7.55));
    j.rotation = rot;
    rigid(name, wrist, rot);
    return normal;
  }
  function animate(p, sides, dt = Infinity) {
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
    if (p.headRest || p.bench) {
      const at = p.bench ? vec(0, 0.52, -0.657) : vec(...p.headRest);
      segment("neck", local(joints.neck.origin), at, vertical);
      rigid(
        "head",
        at,
        new T.Quaternion().setFromAxisAngle(vec(1, 0, 0), -Math.PI / 2),
      );
    } else if (p.incline) {
      const at = local(joints.head.origin.clone().add(vec(0, -0.001, -0.025)));
      segment("neck", local(joints.neck.origin), at, f);
      rigid("head", at, headRotation);
    } else rigid("head", local(joints.head.origin), headRotation);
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
      const held = id !== 106 && holding(closed, s, id);
      const onForearm =
        (p.headRest ||
          (id >= 213 && id <= 218) ||
          [198, 203, 204, 474, 495, 496, 497].includes(id)) &&
        hand.y < 0.11 &&
        elbow.y < 0.12;
      // The palm stays facing the mat as the arm reaches forward. For
      // a get-up, prepare the wrist before weight returns to that hand.
      const support =
        held || p.bar || p.db || p.water
          ? 0
          : onForearm || id === 202 || id === 472
            ? 1
            : id === 349
              ? 1 - T.MathUtils.smoothstep(hand.y, 0.322, 0.646)
              : (1 - T.MathUtils.smoothstep(hand.y, 0.089, 0.218)) *
                T.MathUtils.smoothstep(elbow.y - hand.y, 0.018, 0.12);
      if (onForearm && support) wrist.y = 0.0449;
      else if (support) {
        const lift = Math.max(0, hand.y - 0.052);
        wrist.lerp(vec(hand.x, 0.0449 + lift, hand.z - 0.039), support);
      }
      // The medicine ball is cupped with opposing open palms. Keep
      // the knuckles outside the sphere while the elbows follow the rebound.
      if (id === 357) wrist.copy(hand).sub(vec(0, 0.042, 0.05));
      segment("upper" + suffix, shoulder, elbow, normal("upper"), bicep);
      segment("fore" + suffix, elbow, wrist, normal("fore"), palm);
      const handRot = new T.Quaternion().setFromEuler(
        new T.Euler(q.wrist || 0, s * (q.turn || 0), 0),
      );
      const handGuide = normal("fore").applyQuaternion(handRot);
      if (held) {
        // Match the knuckle axis to the handle, independently of elbow flexion.
        const grip = closed[s],
          rod = grip && p.props?.[grip.i];
        const along =
          rod?.type === "rod"
            ? vec(...rod.b)
                .sub(vec(...rod.a))
                .multiplyScalar(grip.sign)
                .normalize()
            : vec(s, 0, 0).applyQuaternion(handRot);
        const handle = handFrame(
          "hand" + suffix,
          wrist,
          hand,
          along,
          vec(0.38 * s, -0.45, -0.81),
          dt,
          true,
        );
        if (p.db && side.grip) {
          // Free weights follow the hand; their axis cannot pass down the wrist.
          side.grip.quaternion.setFromUnitVectors(
            vec(1, 0, 0),
            vec(handle.x * s, handle.y, handle.z),
          );
        }
      } else if (id === 357) {
        handFrame(
          "hand" + suffix,
          wrist,
          hand,
          vec(-s, 0, 0),
          vec(-s * 0.605, -0.785, -0.135),
          dt,
          false,
        );
      } else {
        const end = hand
          .clone()
          .lerp(wrist.clone().add(vec(0, 0.0043, 0.071)), support);
        if (q.wrist && support < 1)
          end
            .sub(wrist)
            .applyAxisAngle(vec(1, 0, 0), q.wrist * (1 - support))
            .add(wrist);
        handFrame(
          "hand" + suffix,
          wrist,
          end,
          handGuide.lerp(vec(0, -1, 0), support),
          palm.normalize().lerp(vec(-s * 0.605, -0.785, -0.135), support),
          dt,
          false,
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
        const flex = (z - 0.135) * weight;
        let level = y + arch - flex * Math.sin(a);
        let depth = z + flex * (Math.cos(a) - 1);
        if (id === 683) {
          // The toe pads draw the towel in. Stop at its upper face and
          // lift the proximal phalanges instead of curling into the floor.
          const edge = T.MathUtils.smoothstep(z, 0.079, 0.153);
          const surface =
            joints[x > 0 ? "footL" : "footR"].origin.y -
            q.ankle[1] +
            0.013 +
            0.0065 * ((q.toe || 0) / 0.51);
          const shift = Math.max(0, surface - level) * edge;
          level += shift;
          depth -= shift * 0.42;
        }
        pos.setXYZ(i, x, level, depth);
      }
      pos.needsUpdate = true;
    }
    update();
    skeleton.update();
  }
  return {
    mesh,
    animate,
    intensity,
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
