import { DEPTH_GLSL, LAYER_FX, THREE, type SharedUniforms } from '../../common';
import { DOOR_Z, FLOOR, GROUND, HALL, HALL_GLSL } from './layout';

const NOISE = /* glsl */ `
float h13(vec3 p) { return fract(sin(dot(p, vec3(17.1, 31.7, 11.3))) * 43758.5453); }
float n3(vec3 p) {
  vec3 i = floor(p); vec3 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h13(i), h13(i + vec3(1,0,0)), f.x), mix(h13(i + vec3(0,1,0)), h13(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h13(i + vec3(0,0,1)), h13(i + vec3(1,0,1)), f.x), mix(h13(i + vec3(0,1,1)), h13(i + vec3(1,1,1)), f.x), f.y), f.z);
}
`;

/**
 * Where the sun's ray from p crossed the east wall's windows, the grime on the panes (whitewash splashes, streaks
 * run down by the rain, a few wiped clear) mottles the light: the shafts in the air and the patches on the floor
 * both go through this, so they agree. 1 where the light came another way (the door, the roof, outside the hall).
 */
const GOBO_GLSL = /* glsl */ `
float sunGobo(vec3 p, vec3 sd) {
  if (hallInside(p) < 0.5) return 1.0;
  float s = (${HALL.x1.toFixed(3)} - p.x) / max(sd.x, 0.05);
  if (s < 0.0) return 1.0;
  vec3 q = p + sd * s;
  if (q.y > 5.52 || q.y < 2.05) return 1.0;
  if (q.z > ${DOOR_Z.zb.toFixed(3)} && q.z < ${DOOR_Z.zf.toFixed(3)} && q.y < 3.95) return 1.0;
  float a = n3(vec3(q.y * 2.3, q.z * 2.3, 3.7));
  float b = n3(vec3(q.y * 1.3, q.z * 15.0, 8.1));
  float c = n3(vec3(q.y * 7.0, q.z * 7.0, 1.3));
  float g = clamp(a * 0.6 + b * 0.45 + c * 0.25 - 0.3, 0.0, 1.0);
  return 0.32 + 0.9 * smoothstep(0.12, 0.75, g);
}
`;

/**
 * The sky's light reaches the inside of the hall only through its open front and its glass, so indirect light is
 * cut down there (and more so toward the back). The environment map knows nothing of the roof, so every lit
 * material in the scene goes through this: a world-position test against the hall's volume. Translucency (petals,
 * whitewashed glass), grime at the foot of walls and the window glass's shadow pattern are folded in here too,
 * since a material has one onBeforeCompile.
 */
export function shade<T extends THREE.MeshStandardMaterial>(m: T, o: { translucent?: number; key?: string; grime?: number } = {}): T {
  const tr = o.translucent ?? 0;
  const grime = o.grime ?? 0;
  m.onBeforeCompile = (s) => {
    s.uniforms.uTranslucency = { value: tr };
    s.uniforms.uGrime = { value: grime };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOccW;').replace(
      '#include <project_vertex>',
      `#include <project_vertex>
{
  vec4 ow = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
  ow = instanceMatrix * ow;
  #endif
  vOccW = (modelMatrix * ow).xyz;
}`,
    );
    const lightsBegin = THREE.ShaderChunk.lights_fragment_begin.replace(
      'getDirectionalLightInfo( directionalLight, directLight );',
      'getDirectionalLightInfo( directionalLight, directLight );\n\t\tdirectLight.color *= sunGobo(vOccW, directionalLight.direction * mat3(viewMatrix));',
    );
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vOccW;\nuniform float uTranslucency;\nuniform float uGrime;\n${HALL_GLSL}\n${NOISE}\n${GOBO_GLSL}`)
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
if (uGrime > 0.0) {
  // Grime: splashed up the foot of every wall and post (the floor's level is a step higher in the hall), and
  // stains run down from ledges.
  vec3 wN = (vec4(normal, 0.0) * viewMatrix).xyz;
  float vert = 1.0 - smoothstep(0.45, 0.8, abs(wN.y));
  float floorY = mix(${GROUND.toFixed(3)}, ${FLOOR.toFixed(3)}, step(0.5, hallInside(vec3(vOccW.x, ${FLOOR.toFixed(3)} + 0.5, vOccW.z))));
  float gy = max(vOccW.y - floorY, 0.0);
  float low = 1.0 - smoothstep(0.0, 0.3 + 0.35 * n3(vOccW * 2.7), gy);
  float splash = 0.55 + 0.45 * n3(vOccW * vec3(11.0, 3.0, 11.0));
  float runs = smoothstep(0.62, 0.9, n3(vOccW * vec3(5.0, 0.35, 5.0))) * vert;
  float blot = smoothstep(0.58, 0.86, n3(vOccW * 0.9 + 4.0));
  float g = uGrime * clamp(vert * low * splash + runs * 0.45 + blot * 0.3, 0.0, 1.0);
  diffuseColor.rgb *= mix(vec3(1.0), vec3(0.58, 0.53, 0.46), g);
}
totalEmissiveRadiance += diffuseColor.rgb * uTranslucency;`,
      )
      .replace('#include <lights_fragment_begin>', lightsBegin)
      .replace(
        '#include <lights_fragment_end>',
        `{
  float inside = hallInside(vOccW);
  float deep = smoothstep(-1.0, -6.5, vOccW.z);
  float high = smoothstep(4.5, 8.5, vOccW.y);
  float occ = 1.0 - inside * (0.62 + 0.22 * deep) * (1.0 - 0.45 * high);
  #if defined( RE_IndirectDiffuse )
  irradiance *= occ;
  iblIrradiance *= occ;
  #endif
  #if defined( RE_IndirectSpecular )
  radiance *= occ;
  clearcoatRadiance *= occ;
  #endif
}
#include <lights_fragment_end>`,
      );
  };
  m.customProgramCacheKey = () => `mercado-occ2-${tr}-${grime}-${o.key ?? ''}`;
  return m;
}

/** A private copy of a (cached, shared) material, patched for the hall. */
export function own<T extends THREE.MeshStandardMaterial>(m: T, o: { translucent?: number; grime?: number; key?: string } = {}): T {
  return shade(m.clone() as T, o);
}


const SUN_SHADOW = /* glsl */ `
uniform sampler2DShadow uShadow;
uniform mat4 uShadowMatrix;
float sunLit(vec3 p) {
  vec4 sc = uShadowMatrix * vec4(p, 1.0);
  sc.xyz /= sc.w;
  if (sc.x < 0.0 || sc.x > 1.0 || sc.y < 0.0 || sc.y > 1.0 || sc.z > 1.0) return 1.0;
  return texture(uShadow, vec3(sc.xy, sc.z - 0.0012));
}
`;

export interface VolumeOpts {
  min: THREE.Vector3;
  max: THREE.Vector3;
  /** Soft margins at the box's low and high faces (0 for a hard face, as where it meets a wall). */
  softLo: THREE.Vector3;
  softHi: THREE.Vector3;
  /** March steps and how much the air scatters. */
  steps: number;
  density: number;
  color: THREE.Color;
  /** Leave out this box (the hall, for the air outside it). */
  exclude?: { min: THREE.Vector3; max: THREE.Vector3 };
  /** Clip to under the hall's roof. */
  hall?: boolean;
  /** Thicker toward the ground: density × (1 + k) at the floor, fading to × 1 by this height. */
  lowY?: number;
  lowK?: number;
  /** Mottle the light that came in through the east windows' dirty glass. */
  gobo?: boolean;
}

/**
 * Sunlit air: a box of dust and haze, ray-marched against the sun's shadow map, so the light shows only where the
 * sun actually reaches: shafts between the columns and through the missing panes, the long shadows of things
 * drawn in the morning haze. Additive, in the effects layer, clipped against the scene's depth.
 */
export function sunVolume(shared: SharedUniforms, sun: THREE.DirectionalLight, o: VolumeOpts): { mesh: THREE.Mesh; update(): void } {
  const size = o.max.clone().sub(o.min);
  const mid = o.max.clone().add(o.min).multiplyScalar(0.5);
  const uniforms = {
    ...shared,
    uShadow: { value: null as THREE.Texture | null },
    uShadowMatrix: { value: sun.shadow.matrix },
    uSunDir: { value: new THREE.Vector3() },
    uColor: { value: o.color.clone() },
    uMin: { value: o.min.clone() },
    uMax: { value: o.max.clone() },
    uSoftLo: { value: o.softLo.clone() },
    uSoftHi: { value: o.softHi.clone() },
    uExMin: { value: o.exclude ? o.exclude.min.clone() : new THREE.Vector3(1e4, 1e4, 1e4) },
    uExMax: { value: o.exclude ? o.exclude.max.clone() : new THREE.Vector3(1e4, 1e4, 1e4) },
    uDensity: { value: o.density },
    uSteps: { value: o.steps },
    uHall: { value: o.hall ? 1 : 0 },
    uLowY: { value: o.lowY ?? 1 },
    uLowK: { value: o.lowK ?? 0 },
    uGobo: { value: o.gobo ? 1 : 0 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.AdditiveBlending,
    side: THREE.BackSide,
    vertexShader: /* glsl */ `
varying vec3 vWorld;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`,
    fragmentShader: /* glsl */ `
uniform sampler2D tDepth;
uniform vec2 uResolution, uNearFar;
uniform float uTime, uInReflection, uDensity, uSteps, uHall, uLowY, uLowK, uGobo;
uniform vec3 uColor, uMin, uMax, uSoftLo, uSoftHi, uExMin, uExMax, uSunDir;
varying vec3 vWorld;
${DEPTH_GLSL}
${NOISE}
${SUN_SHADOW}
${HALL_GLSL}
${GOBO_GLSL}
float dens(vec3 p) {
  vec3 a = smoothstep(uMin - 0.001, uMin + uSoftLo, p);
  vec3 b = 1.0 - smoothstep(uMax - uSoftHi, uMax + 0.001, p);
  float d = a.x * a.y * a.z * b.x * b.y * b.z;
  vec3 e = step(uExMin, p) * step(p, uExMax);
  d *= 1.0 - e.x * e.y * e.z;
  if (uHall > 0.5) d *= 1.0 - smoothstep(hallRoof(p.x) - 0.35, hallRoof(p.x), p.y);
  d *= 1.0 + uLowK * (1.0 - smoothstep(uMin.y, uLowY, p.y));
  vec3 q = p * 0.6 + vec3(uTime * 0.045, -uTime * 0.012, uTime * 0.03);
  float n = n3(q) * 0.62 + n3(q * 2.9 + 7.3) * 0.38;
  return d * (0.3 + 1.25 * n * n);
}
void main() {
  vec3 ro = cameraPosition;
  vec3 rd = normalize(vWorld - ro);
  vec3 sd = sign(rd) * max(abs(rd), vec3(1e-5));
  vec3 t0 = (uMin - ro) / sd;
  vec3 t1 = (uMax - ro) / sd;
  vec3 tmn = min(t0, t1);
  vec3 tmx = max(t0, t1);
  float tN = max(max(tmn.x, tmn.y), max(tmn.z, 0.0));
  float tF = min(min(tmx.x, tmx.y), tmx.z);
  if (uInReflection < 0.5) {
    vec2 suv = gl_FragCoord.xy / uResolution;
    float vd = viewDist(texture2D(tDepth, suv).r, uNearFar.x, uNearFar.y);
    vec3 fwd = -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
    tF = min(tF, vd / max(dot(rd, fwd), 1e-4));
  }
  if (tF <= tN) discard;
  float dt = (tF - tN) / uSteps;
  float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  float acc = 0.0;
  for (int i = 0; i < 64; i++) {
    if (float(i) >= uSteps) break;
    vec3 p = ro + rd * (tN + (float(i) + j) * dt);
    float d = dens(p);
    if (d > 0.002) {
      float l = sunLit(p);
      if (uGobo > 0.5 && l > 0.001) l *= sunGobo(p, uSunDir);
      acc += d * l;
    }
  }
  acc *= dt * uDensity;
  // Forward scattering: the haze is brightest looking toward the sun.
  float c = dot(rd, uSunDir);
  float g = 0.6;
  float hg = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * c, 1.5);
  float phase = 0.45 + 0.55 * hg * 0.4;
  gl_FragColor = vec4(uColor * acc * phase, 1.0);
}`,
  });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(size.x, size.y, size.z), mat);
  mesh.position.copy(mid);
  mesh.layers.set(LAYER_FX);
  mesh.renderOrder = 2;
  mesh.frustumCulled = false;
  return {
    mesh,
    update() {
      uniforms.uShadow.value = sun.shadow.map ? sun.shadow.map.depthTexture : null;
      uniforms.uSunDir.value.copy(sun.position).sub(sun.target.position).normalize();
    },
  };
}

/** Dust motes: drifting specks that glint only where the sun's shafts catch them (the shadow map decides). */
export function sunMotes(shared: SharedUniforms, sun: THREE.DirectionalLight, o: { count: number; min: THREE.Vector3; max: THREE.Vector3; size: number; color: THREE.Color; seed?: number }): { mesh: THREE.Mesh; update(): void } {
  const g = new THREE.InstancedBufferGeometry();
  const quad = new THREE.PlaneGeometry(1, 1);
  g.index = quad.index;
  g.setAttribute('position', quad.attributes.position);
  g.setAttribute('uv', quad.attributes.uv);
  const seeds = new Float32Array(o.count * 4);
  let s = (o.seed ?? 7) * 9301 + 49297;
  const rnd = () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
  for (let i = 0; i < o.count * 4; i++) seeds[i] = rnd();
  g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
  g.instanceCount = o.count;
  const uniforms = {
    ...shared,
    uShadow: { value: null as THREE.Texture | null },
    uShadowMatrix: { value: sun.shadow.matrix },
    uSunDir: { value: new THREE.Vector3() },
    uColor: { value: o.color.clone() },
    uMin: { value: o.min.clone() },
    uMax: { value: o.max.clone() },
    uSize: { value: o.size },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
attribute vec4 aSeed;
uniform vec3 uMin, uMax;
uniform float uTime, uSize;
varying vec2 vUv;
varying vec3 vCentre;
varying float vTw;
void main() {
  vec3 span = uMax - uMin;
  float ph = aSeed.w * 6.2832;
  vec3 drift = vec3(sin(uTime * 0.09 + ph) * 0.5 + uTime * 0.035, sin(uTime * 0.05 + ph * 1.7) * 0.4 + uTime * (0.004 + 0.012 * aSeed.x), cos(uTime * 0.07 + ph * 0.6) * 0.45 - uTime * 0.012);
  vec3 p = uMin + mod(aSeed.xyz * span + drift, span);
  vCentre = p;
  vTw = 0.25 + 0.75 * pow(0.5 + 0.5 * sin(uTime * (1.3 + aSeed.w * 3.1) + aSeed.y * 40.0), 3.0);
  vec4 mv = viewMatrix * vec4(p, 1.0);
  mv.xy += position.xy * uSize * (0.55 + aSeed.y * 0.9);
  vUv = uv - 0.5;
  gl_Position = projectionMatrix * mv;
}`,
    fragmentShader: /* glsl */ `
uniform sampler2D tDepth;
uniform vec2 uResolution, uNearFar;
uniform vec3 uColor, uSunDir;
varying vec2 vUv;
varying vec3 vCentre;
varying float vTw;
${DEPTH_GLSL}
${SUN_SHADOW}
void main() {
  float r = length(vUv) * 2.0;
  float a = exp(-r * r * 6.0);
  if (a < 0.01) discard;
  vec2 suv = gl_FragCoord.xy / uResolution;
  float scene = viewDist(texture2D(tDepth, suv).r, uNearFar.x, uNearFar.y);
  float me = viewDist(gl_FragCoord.z, uNearFar.x, uNearFar.y);
  if (me > scene) discard;
  float lit = sunLit(vCentre);
  vec3 rd = normalize(vCentre - cameraPosition);
  float fwd = 0.5 + 1.5 * pow(max(0.0, dot(rd, uSunDir)), 3.0);
  gl_FragColor = vec4(uColor * a * lit * vTw * fwd, 1.0);
}`,
  });
  const mesh = new THREE.Mesh(g, mat);
  mesh.layers.set(LAYER_FX);
  mesh.frustumCulled = false;
  mesh.renderOrder = 6;
  return {
    mesh,
    update() {
      uniforms.uShadow.value = sun.shadow.map ? sun.shadow.map.depthTexture : null;
      uniforms.uSunDir.value.copy(sun.position).sub(sun.target.position).normalize();
    },
  };
}

/** Falling water: a sheet of streaks sliding down, catching the sky and the low sun. Additive, effects layer. */
export function waterfallMaterial(shared: SharedUniforms, sunDir: THREE.Vector3, sunCol: THREE.Color, sky: THREE.Color, speed = 2.6): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...shared, uSun: { value: sunDir.clone() }, uSunCol: { value: sunCol.clone() }, uSky: { value: sky.clone() }, uSpeed: { value: speed } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
varying vec2 vUv;
varying vec3 vW;
varying vec3 vN;
void main() {
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vW = wp.xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`,
    fragmentShader: /* glsl */ `
uniform sampler2D tDepth;
uniform vec2 uResolution, uNearFar;
uniform float uTime, uInReflection, uSpeed;
uniform vec3 uSun, uSunCol, uSky;
varying vec2 vUv;
varying vec3 vW;
varying vec3 vN;
${DEPTH_GLSL}
${NOISE}
void main() {
  vec3 q = vec3(vUv.x * 70.0, vUv.y * 4.0 + uTime * uSpeed, 0.0);
  float s = n3(q) * 0.65 + n3(q * vec3(2.3, 2.1, 1.0) + 3.1) * 0.35;
  float streak = smoothstep(0.38, 0.85, s);
  vec3 V = normalize(cameraPosition - vW);
  vec3 N = normalize(vN);
  float fres = pow(1.0 - abs(dot(N, V)), 2.0);
  float sunF = max(0.0, dot(N, uSun)) * 0.6 + pow(max(0.0, dot(-V, uSun)), 6.0) * 1.5;
  vec3 c = uSky * (0.25 + 0.9 * fres) + uSunCol * sunF;
  float edge = smoothstep(0.0, 0.08, vUv.y) * smoothstep(1.0, 0.85, vUv.y);
  c *= (0.25 + streak) * edge;
  if (uInReflection < 0.5) {
    vec2 suv = gl_FragCoord.xy / uResolution;
    float scene = viewDist(texture2D(tDepth, suv).r, uNearFar.x, uNearFar.y);
    float me = viewDist(gl_FragCoord.z, uNearFar.x, uNearFar.y);
    c *= clamp((scene - me) / 0.05, 0.0, 1.0);
  }
  gl_FragColor = vec4(c, 1.0);
}`,
  });
}

/** A tileable ripple normal map (sums of waves with whole wave numbers, so it wraps). */
export function rippleNormals(size = 256, seed = 3): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  const waves: [number, number, number, number][] = [];
  let s = seed * 7919 + 13;
  const rnd = () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  for (let i = 0; i < 14; i++) {
    const kx = Math.round((rnd() - 0.5) * 16);
    const ky = Math.round((rnd() - 0.5) * 16);
    waves.push([kx, ky, 0.4 + rnd() * 0.6, rnd() * 6.28]);
  }
  const hgt = (x: number, y: number) => {
    let h = 0;
    for (const [kx, ky, a, p] of waves) h += (a * Math.sin(((kx * x + ky * y) / size) * Math.PI * 2 + p)) / Math.max(1, Math.hypot(kx, ky));
    return h;
  };
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const dx = hgt(x + 1, y) - hgt(x - 1, y);
      const dy = hgt(x, y + 1) - hgt(x, y - 1);
      const n = new THREE.Vector3(-dx * 9, -dy * 9, 1).normalize();
      const i = (y * size + x) * 4;
      data[i] = (n.x * 0.5 + 0.5) * 255;
      data[i + 1] = (n.y * 0.5 + 0.5) * 255;
      data[i + 2] = (n.z * 0.5 + 0.5) * 255;
      data[i + 3] = 255;
    }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}
