import test from "node:test";
import assert from "node:assert/strict";
import {
  BufferGeometry,
  Float32BufferAttribute,
  Uint16BufferAttribute,
  Vector3,
} from "three";
import data from "../public/anatomy/athlete.json" with { type: "json" };
import { applyRelief } from "../app/fitness/relief.js";

function bindGeometry() {
  const g = new BufferGeometry();
  g.setIndex(data.indices);
  g.setAttribute("position", new Float32BufferAttribute(data.positions, 3));
  g.setAttribute("skinIndex", new Uint16BufferAttribute(data.skinIndices, 4));
  g.setAttribute("skinWeight", new Float32BufferAttribute(data.skinWeights, 4));
  // Simultaneously exercise vec3 and vec4 shader attribute interpolation.
  const paint = [];
  for (let j = 0; j < data.positions.length; j += 3)
    paint.push(1, ...data.positions.slice(j, j + 3));
  g.setAttribute("color", new Float32BufferAttribute(data.positions, 3));
  g.setAttribute("paint", new Float32BufferAttribute(paint, 4));
  g.computeVertexNormals();
  return g;
}

test("anatomical contours preserve the rig, contacts and packed shader channels", () => {
  const g = bindGeometry(),
    count = g.attributes.position.count;
  applyRelief(g);
  const { position, normal, skinIndex, skinWeight, color, paint } =
    g.attributes;
  assert.ok(position.count > count && position.count < 2 * count);
  for (const attr of Object.values(g.attributes))
    assert.equal(attr.count, position.count);
  const v = new Vector3(),
    p = new Vector3(),
    n = new Vector3();
  let shaped = 0;
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i);
    v.fromBufferAttribute(color, i);
    n.fromBufferAttribute(normal, i);
    const offset = v.distanceTo(p);
    if (offset > 0.003) shaped++;
    assert.ok(offset < 0.02 && Math.abs(n.length() - 1) < 0.0001);
    if (Math.abs(v.x) > 0.5 || v.y < -0.8 || v.y > 0.59)
      assert.equal(offset, 0, "hold contact points and face fixed");
    assert.equal(paint.getX(i), 1);
    assert.equal(paint.getY(i), v.x);
    assert.equal(paint.getZ(i), v.y);
    assert.equal(paint.getW(i), v.z);
    let total = 0;
    for (let j = 0; j < 4; j++) {
      const b = skinIndex.array[4 * i + j],
        w = skinWeight.array[4 * i + j];
      assert.ok(Number.isInteger(b) && data.bones[b] && w >= 0);
      total += w;
    }
    assert.ok(Math.abs(total - 1) < 0.00002);
  }
  assert.ok(shaped > 1000, "substantial detail across the body");
  g.dispose();
});

test("the refined skin has no holes, flipped faces or collapsed triangles", () => {
  const g = bindGeometry();
  applyRelief(g);
  const tri = g.index.array,
    count = g.attributes.position.count;
  const edges = new Map();
  const p = new Vector3(),
    d = new Vector3(),
    base = new Vector3(),
    next = new Vector3();
  function cross(out, attr, i) {
    p.fromBufferAttribute(attr, tri[i]);
    return out
      .fromBufferAttribute(attr, tri[i + 1])
      .sub(p)
      .cross(d.fromBufferAttribute(attr, tri[i + 2]).sub(p));
  }
  for (let i = 0; i < tri.length; i += 3) {
    for (let j = 0; j < 3; j++) {
      const a = tri[i + j],
        b = tri[i + ((j + 1) % 3)];
      assert.ok(a < count && b < count && a !== b);
      const key = Math.min(a, b) * count + Math.max(a, b);
      edges.set(key, (edges.get(key) || 0) + (a < b ? 1 : -1));
    }
    cross(base, g.attributes.color, i);
    cross(next, g.attributes.position, i);
    assert.ok(next.dot(base) > 0.8 * next.length() * base.length());
    const ratio = next.length() / base.length();
    assert.ok(ratio > 0.45 && ratio < 2.4);
  }
  assert.equal(edges.size, tri.length / 2);
  for (const value of edges.values()) assert.equal(value, 0);
  g.dispose();
});
