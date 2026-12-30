import { test } from "node:test";
import assert from "node:assert/strict";
import { Group, MeshBasicMaterial, Vector3 } from "three";
import { studioGear } from "../app/fitness/studioGear.js";
import { detailView } from "../app/fitness/detailView.js";
import { probe } from "../scripts/anatomy/probe.mjs";

test("the default grip view contains the moving kettlebell mesh and maintains constant zoom through a repetition", () => {
  const material = new MeshBasicMaterial(),
    v = new Vector3();
  for (let id = 323; id <= 346; id++) {
    const rig = probe(id),
      scene = new Group();
    try {
      // 345 has no kettlebell grip view.
      if (id === 345) continue;
      const { props } = rig.sample(0);
      const gear = studioGear(
        scene,
        id,
        props,
        props.map(() => ({ visible: true })),
        { rubber: material, iron: material, accent: material },
      );
      assert.ok(
        gear?.bellCenters?.length && rig.gripSide,
        "Missing grip for " + id,
      );
      let width;
      for (let i = 0; i <= 40; i++) {
        const p = rig.sample(i / 40);
        gear.update(p.props, p);
        scene.updateMatrixWorld(true);
        const view = detailView(
          p,
          "forearm",
          "hand",
          rig.gripSide,
          id,
          gear.bellCenters,
        );
        width ??= view.width;
        assert.equal(view.width, width);
        // At default zoom the smaller half-span of the camera is at least
        // 0.44*width even in a landscape viewport. Check every triangle vertex.
        const bell =
          scene.children[rig.gripSide === -1 ? 1 : 0] || scene.children[0];
        let max = 0;
        for (const object of bell.children) {
          const points = object.geometry.getAttribute("position");
          for (let j = 0; j < points.count; j++) {
            v.fromBufferAttribute(points, j).applyMatrix4(object.matrixWorld);
            max = Math.max(max, v.distanceTo(view.center));
          }
        }
        assert.ok(
          max < width * 0.44,
          id + " at " + i + ": " + max + " vs " + width * 0.44,
        );
      }
    } finally {
      scene.traverse((o) => o.geometry?.dispose());
      rig.dispose();
    }
  }
  material.dispose();
});
