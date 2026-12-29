import * as T from "three";

// Follow the camera in azimuth only. Top and side views retain a consistent
// floor normal and key direction, even with the subject lying on a bench.
export function studioLights(scene, renderer, shadows, water = false) {
  scene.background = new T.Color(0x080a0e);
  const rig = new T.Group();
  scene.add(rig, new T.HemisphereLight(0xe5edff, 0x837d86, 0.5));
  function softbox(x, y, z, color, strength) {
    const light = new T.DirectionalLight(color, strength);
    light.position.set(x, y, z);
    rig.add(light);
    return light;
  }
  const key = softbox(-3.65, 5.6, 2.95, 0xfff7f0, 3.31);
  softbox(2.42, 2.2, -3.56, 0xb6dcff, 3.83);
  softbox(-2, 1.3, -3.4, 0xffeadf, 1.6);
  softbox(3.1, 0.44, 1.7, 0xc7d7eb, 0.53);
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
  floor.position.y = water ? -0.48 : -0.007;
  scene.add(floor);
  const surface = new T.ShadowMaterial({
    opacity: 0.62,
    transparent: true,
    depthWrite: false,
  });
  const shade = new T.Mesh(floor.geometry, surface);
  shade.rotation.x = -Math.PI / 2;
  shade.position.y = floor.position.y + 0.003;
  shade.receiveShadow = true;
  if (shadows) scene.add(shade);
  // The waterline follows the lane dividers. Let submerged limbs remain
  // visible, with no opaque ground in the path of a stroke or flip.
  let pool;
  if (water) {
    pool = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      vertexShader: `
        varying vec2 uvWater;
        void main() {
          uvWater = position.xy;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
        }
      `,
      fragmentShader: `
        varying vec2 uvWater;
        void main(){
          vec2 p = uvWater;
          float d = dot(p * vec2(0.94,0.61),p * vec2(0.94,0.61));
          float band = 1.0-smoothstep(0.015,0.07,abs(p.x));
          float glint = sin(14.*p.x + sin(6.*p.y)) * cos(17.*p.y + 7.*p.x);
          float caustic = 1.0-smoothstep(0.,0.28,abs(glint+0.27*cos(23.*p.x - p.y)));
          vec3 tint = mix(vec3(0.009,0.151,0.26),vec3(0.013,0.063,0.142),0.8*band);
          tint += 0.036 * vec3(0.25,0.94,1.0)*caustic;
          gl_FragColor = vec4(tint,0.505*exp(-0.47*d));
          #include <colorspace_fragment>
        }
      `,
    });
    const surface = new T.Mesh(floor.geometry, pool);
    surface.rotation.x = -Math.PI / 2;
    surface.position.y = 0.57;
    scene.add(surface);
  }
  return {
    rotate(az) {
      rig.rotation.y = az;
    },
    dispose() {
      pool?.dispose();
      key.shadow.dispose();
      mat.dispose();
      surface.dispose();
    },
  };
}
