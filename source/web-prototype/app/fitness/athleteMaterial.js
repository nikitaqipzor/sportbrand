// Anatomy and stitching live in bind space. They must stay attached to the
// skin when a limb twists, even at the seam of a looping capture.
export function finishMaterial(shader, intensity) {
  shader.uniforms.muscleMode = intensity;
  const varyings = "varying float region; varying vec3 rest;\n";
  shader.vertexShader =
    "attribute float paint; " +
    varyings +
    shader.vertexShader.replace(
      "#include <begin_vertex>",
      "#include <begin_vertex>\n region = paint; rest = position;",
    );
  shader.fragmentShader =
    "uniform float muscleMode; " +
    varyings +
    anatomy +
    shader.fragmentShader
      .replace("#include <color_fragment>", body)
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
        totalEmissiveRadiance += 0.092 * warm * highlight * vColor.b;
        totalEmissiveRadiance += 0.21 * fabric * cloth * (1.0-highlight);`,
      )
      .replace(
        "#include <roughnessmap_fragment>",
        `#include <roughnessmap_fragment>
        roughnessFactor += 0.26 * cloth * (1.0-highlight) - 0.07 * highlight;`,
      );
}
const anatomy = `
float fold(float d, float span){
  return 1.0 - smoothstep(0., span, abs(d));
}
float edgeLine(float d, float width, float aa){
  return 1. - smoothstep(width - aa, width + aa, abs(d));
}
// x is the distance to the sagittal plane. The first channel follows
// fascicles, the second shades the main divisions without a second mesh.
vec2 fibres(float x, float y, float z){
  float arc, seam = 0.;
  // The deltoid fibres run down from the shoulder cap into their insertion.
  if (y < 0.093) {
    float l = x - 0.104 + 0.098 * y;
    if (y < -0.44) {
      arc = l + 0.35 * (y + 0.58) * (y + 0.58) * sign(l);
      seam = fold(l + 0.006,0.009);
    } else if (z < -0.026 && y > -0.111) {
      arc = y - 0.47*x + 1.87*(x-0.13)*(x-0.13);
    } else {
      // Rectus femoris, vasti and the two hamstring bellies.
      float dist = y + 0.23;
      float m = l + 0.01 * smoothstep(0.21,0.36,-y);
      arc = (m + 0.008) * (1. + 8. * dist * dist) + 0.066*dist + 0.18*z;
      float inner = m + 0.027 + 0.14*dist;
      float outer = m - 0.039 - 0.06*dist;
      seam = z > 0.005 ?
        (fold(outer,0.012) + fold(inner,0.011)) * fold(dist,0.236) :
        fold(l - 0.008,0.01) * fold(dist,0.23);
    }
  } else if (x > 0.165 && y > 0.13) {
    float u = (x - 0.203)*0.657 - (y - 0.526)*0.754;
    float l = (x - 0.203)*0.754 + (y - 0.526)*0.657;
    if(u < 0.128) {
      arc = .037 * atan(z, l+.015) * (1.0 + 2.2*u);
      seam = fold(l-0.046+0.18*u,0.01) * fold(u-0.031,0.09);
    } else {
      arc = l + 0.31*z + 0.39*(u-0.206)*(u-0.206);
      seam = fold(l - 0.035,0.009)*fold(u-0.2,0.1);
    }
  } else if (z < 0.) {
    float ridge = y - 0.34 - 0.51*x;
    float scapula = y - 0.453 + 0.29*x;
    arc = mix(y - x*(1.01 + y) + 0.69*x*x, y + 0.48*x, smoothstep(-0.012,0.012,ridge));
    seam = max(fold(ridge,0.014),fold(scapula,0.009)*smoothstep(0.052,0.101,x));
  } else if (y > 0.354) {
    // Pectoral fibres fan out from the anterior axillary fold.
    float fan = (y - 0.455)/(0.246 - min(x,0.18));
    arc = 0.16 * fan + 0.08*x;
    seam = fold(y - (0.501 - 0.255*x),0.009);
  } else {
    float h = y - 0.065*x;
    arc = x < 0.084 ? x - 0.055*y : y - 0.66*x;
    seam = max(fold(h-0.291,0.009),max(fold(h-0.241,0.009),fold(h-0.187,0.009)))
      * (1.-smoothstep(0.062,0.083,x));
  }
  return vec2(arc,seam);
}
`;

const body = `
  float x = abs(rest.x), y = rest.y, z = rest.z;
  float height = vColor.r - 1.0;
  float aa = max(0.0007, fwidth(height) * 0.64);
  float cuff = height + 0.213 - 0.022*smoothstep(0.15,0.204,x);
  float waist = height - 0.105 + 0.012*smoothstep(0.08,0.15,z);
  float cloth = smoothstep(-aa,aa,cuff) * (1.0-smoothstep(-aa,aa,waist));
  float piping = max(smoothstep(-0.034-aa,-0.034+aa,waist),1.-smoothstep(0.021-aa,0.021+aa,cuff));
  float panel = z - 0.046 - 0.47*height;
  float side = smoothstep(0.143,0.179,x);
  float stitch = side * edgeLine(panel,0.0025,max(fwidth(panel),0.001));
  vec3 fabric = mix(vec3(0.013,0.019,0.032), vec3(0.033,0.046,0.071), piping);
  fabric += side * fold(panel + 0.037,0.04) * vec3(0.025,0.037,0.047);
  fabric += 0.195*vec3(0.61,0.8,0.99)*(stitch + 0.49*edgeLine(waist + 0.032,0.0018,aa));
  vec3 surface = mix(vec3(0.323,0.341,0.365), fabric, cloth);
  // A neutral graphite study. Use the actual eye shells for the iris,
  // keeping the lids and skin separate, even when viewed from the side.
  float eye = step(1.2,height);
  vec2 gaze = vec2(x - 0.0295, y - 0.7046);
  float rad = length(gaze);
  float blur = max(0.0004,0.55*fwidth(rad));
  float pupil = 1.-smoothstep(0.0027-blur,0.0027+blur,rad);
  float iris = 1.-smoothstep(0.0062-blur,0.0062+blur,rad);
  float line = fold(rad-0.0056, 0.001);
  vec3 graphite = mix(vec3(0.345,0.361,0.376),vec3(.051,.069,.088)*(1.-.65*line),iris);
  graphite = mix(graphite,vec3(.007,.009,.013),pupil);
  graphite *= 1.0 - 0.56*smoothstep(-.001,.006,gaze.y);
  float reflection = length(gaze-vec2(sign(rest.x)*.0016,.0016));
  graphite += .31*(1.-smoothstep(.0005,.0015+blur,reflection))*(1.-smoothstep(.001,.004,blur));
  float ridge = y-.719 + 7.*(x-.035)*(x-.035) + .045*(x-.035);
  float brow = fold(ridge,.0052)*smoothstep(.008,.018,x)*(1.-smoothstep(.04,.056,x));
  float lips = fold(y-.642 + .14*x,.009)*(1.-smoothstep(.014,.029,x));
  surface *= 1. - (.58*brow+.17*lips)*smoothstep(.073,.1,z);
  surface = mix(surface, graphite, eye);
  float edge = clamp(0.78 * fwidth(vColor.g),0.18,0.46);
  float mainZone = step(0.5,muscleMode) * smoothstep(0.5-edge, 0.5+edge, vColor.g);
  float softEdge = clamp(0.78 * fwidth(region),0.18,0.46);
  float supportZone = step(1.5,muscleMode) * smoothstep(0.5-softEdge,0.5+softEdge,region);
  float highlight = max(mainZone, supportZone);
  vec2 fibre = fibres(x,y,z);
  // Filter out subpixel stripes when the studio is small.
  float w = fwidth(fibre.x);
  float strands = 0.044 * cos(790.*fibre.x+1.4*sin(195.*fibre.x)) * (1.-smoothstep(0.002,0.008,w))
    + 0.032 * sin(1521.*fibre.x+sin(250.*fibre.x)) * (1.-smoothstep(0.001,0.004,w));
  float fascia = clamp(fibre.y,0.,1.);
  float core = mix(region, vColor.g,mainZone);
  float depth = (0.52 + 0.48*smoothstep(0.45,1.,core)) * (1. + strands - 0.29*fascia);
  vec3 warm = mix(vec3(1.0,0.429,0.018), vec3(0.97,0.025,0.016), mainZone) * depth;
  diffuseColor.rgb *= mix(surface, warm, highlight) * vColor.b;
`;
