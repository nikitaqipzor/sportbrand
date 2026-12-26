import * as T from "three";

// Follow the camera in azimuth only. Top and side views retain a consistent
// floor normal and key direction, even with the subject lying on a bench.
export function studioLights(scene, renderer, shadows) {
  scene.background = new T.Color(0x080a0e);
  const rig = new T.Group();
  scene.add(rig, new T.HemisphereLight(0xe5edf9, 0x777684, 0.48));
  function softbox(x, y, z, color, strength) {
    const light = new T.DirectionalLight(color, strength);
    light.position.set(x, y, z);
    rig.add(light);
    return light;
  }
  const key = softbox(-2.7, 5.8, 2.7, 0xfff9f4, 3.15);
  softbox(2.4, 2.2, -3.6, 0xd6e5ff, 4.25);
  softbox(-2, 1.3, -3.4, 0xffebda, 1.96);
  softbox(3.1, 0.6, 1.8, 0xc7d7eb, 0.65);
  if (shadows) {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFShadowMap;
    key.castShadow = true;
    const size = 768;
    key.shadow.mapSize.set(size, size);
    Object.assign(key.shadow.camera, {
      left: -2.6,
      right: 2.6,
      top: 2.8,
      bottom: -2.4,
      near: 2,
      far: 13,
    });
    key.shadow.camera.updateProjectionMatrix();
    key.shadow.normalBias = 0.021;
    key.shadow.bias = -0.00072;
    key.shadow.radius = 3.6;
    key.shadow.intensity = 0.72;
  }

  // A fading pool of light keeps the horizon invisible, including from above.
  const mat = new T.MeshBasicMaterial({ color: 0x080a0e });
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader =
      "varying vec2 floorXZ;\n" +
      shader.fragmentShader.replace(
        "#include <color_fragment>",
        `float d = dot(floorXZ, floorXZ);
       diffuseColor.rgb += vec3(.027,.029,.034) * exp(-0.65*d);`,
      );
    shader.vertexShader =
      "varying vec2 floorXZ;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\n floorXZ = position.xy;",
      );
  };
  const floor = new T.Mesh(new T.PlaneGeometry(14, 14), mat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.007;
  scene.add(floor);
  const surface = new T.ShadowMaterial({
    opacity: 0.62,
    transparent: true,
    depthWrite: false,
  });
  const shade = new T.Mesh(floor.geometry, surface);
  shade.rotation.x = -Math.PI / 2;
  shade.position.y = -0.004;
  shade.receiveShadow = true;
  if (shadows) scene.add(shade);
  return {
    rotate(az) {
      rig.rotation.y = az;
    },
    dispose() {
      key.shadow.dispose();
      mat.dispose();
      surface.dispose();
    },
  };
}
