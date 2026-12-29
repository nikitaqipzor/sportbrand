import * as T from "three";

// The motion solver provides 18 connected chords per rope. Sweep a single
// tube through their endpoints instead of drawing 18 intersecting cylinders.
export function waveRopes(scene) {
  const rings = 72,
    sides = 12;
  const rubber = new T.Color(0x292e37),
    trim = new T.Color(0xc67536);
  const material = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.71,
  });
  const p = new T.Vector3(),
    tangent = p.clone(),
    across = p.clone(),
    up = p.clone();
  const a = p.clone(),
    b = p.clone();
  const nodes = Array.from({ length: 19 }, () => new T.Vector3());
  const path = new T.CatmullRomCurve3(nodes, false, "catmullrom", 0.46);
  const meshes = [0, 1].map(() => {
    const geo = new T.BufferGeometry(),
      indices = [],
      colors = [];
    for (let i = 0; i <= rings; i++) {
      const tint = i < 4 || i === rings ? rubber : trim;
      for (let j = 0; j < sides; j++) {
        const k = i * sides + j,
          next = i * sides + ((j + 1) % sides);
        colors.push(tint.r, tint.g, tint.b);
        if (i < rings)
          indices.push(k, next, k + sides, next, next + sides, k + sides);
      }
    }
    for (let j = 1; j < sides - 1; j++) {
      const last = rings * sides;
      indices.push(0, j + 1, j, last, last + j, last + j + 1);
    }
    geo.setIndex(indices);
    geo.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
    for (const attr of ["position", "normal"])
      geo.setAttribute(
        attr,
        new T.BufferAttribute(new Float32Array(colors.length), 3).setUsage(
          T.DynamicDrawUsage,
        ),
      );
    const mesh = new T.Mesh(geo, material);
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    scene.add(mesh);
    return mesh;
  });
  return {
    update(props) {
      for (const [side, mesh] of meshes.entries()) {
        const start = side * 18,
          { position, normal } = mesh.geometry.attributes;
        nodes[0].fromArray(props[start].a);
        for (let j = 0; j < 18; j++) nodes[j + 1].fromArray(props[start + j].b);
        for (let i = 0; i <= rings; i++) {
          const t = i / rings;
          path.getPoint(t, p);
          path.getPoint(Math.max(0, t - 0.002), a);
          path.getPoint(Math.min(1, t + 0.002), b);
          if (i < 4) {
            p.lerpVectors(nodes[0], nodes[1], i / 4);
            tangent.subVectors(nodes[1], nodes[0]).normalize();
          } else tangent.subVectors(b, a).normalize();
          // Keep each rubber grip straight through the closed hand.
          up.set(0, tangent.z, -tangent.y).normalize();
          across.crossVectors(up, tangent);
          if (!i) p.addScaledVector(tangent, -0.056);
          const radius = props[start + (i < 4 ? 0 : 1)].r;
          p.y = Math.max(radius, p.y);
          for (let j = 0; j < sides; j++) {
            const idx = i * sides + j,
              angle = (2 * Math.PI * j) / sides;
            a.copy(across)
              .multiplyScalar(Math.cos(angle))
              .addScaledVector(up, Math.sin(angle));
            normal.setXYZ(idx, a.x, a.y, a.z);
            position.setXYZ(
              idx,
              p.x + a.x * radius,
              p.y + a.y * radius,
              p.z + a.z * radius,
            );
          }
        }
        position.needsUpdate = normal.needsUpdate = true;
      }
    },
    dispose() {
      material.dispose();
    },
  };
}
