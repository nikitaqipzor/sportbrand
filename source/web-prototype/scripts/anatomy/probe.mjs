import { Object3D, Vector3, Euler, Quaternion } from "three";
import { orientSide, studioRig } from "../../app/fitness/renderScene.js";
import { pose } from "../../app/fitness/poses.mjs";
import { recorded, recordedDuration } from "../../app/fitness/recordings.mjs";
import { cycleDuration } from "../../app/fitness/sceneIndex.mjs";
import data from "../../public/anatomy/athlete.json" with { type: "json" };

// The probe mirrors the studio's default source, articulation and real-time
// cadence. The skinned surface is measured before fitting optional footwear.
export function probe(id) {
  const sample = (t) => recorded(id, t, pose(id, t));
  const start = sample(0);
  const rig = studioRig(data, id, start, sample);
  const sides = [1, -1].map((s) => ({
    s,
    upper: new Object3D(),
    fore: new Object3D(),
    thigh: new Object3D(),
    shin: new Object3D(),
    foot: new Object3D(),
    grip: new Object3D(),
  }));
  const rotation = new Quaternion(),
    euler = new Euler();
  const { skinIndex } = rig.mesh.geometry.attributes;
  const names = Array.from(
    { length: skinIndex.count },
    (_, i) => data.bones[skinIndex.getX(i)].name,
  );
  return {
    ...rig,
    sides,
    names,
    sample,
    duration: (recordedDuration(id) || cycleDuration(id)) / 1000,
    frame(t, dt = 0.2) {
      const p = sample(t);
      rotation.setFromEuler(euler.set(p.pitch, p.yaw || 0, p.roll || 0));
      for (const side of sides) orientSide(side, p, rotation, dt);
      rig.animate(p, sides, dt);
      return p;
    },
    vertices(pattern, stride = 1) {
      const out = [];
      for (const [i, name] of names.entries()) {
        if (i % stride === 0 && pattern.test(name))
          out.push({ i, name, point: new Vector3() });
      }
      return out;
    },
  };
}
