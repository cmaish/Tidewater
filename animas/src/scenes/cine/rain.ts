import * as THREE from 'three';
import { FX_LIGHTS_GLSL, LAYER_FX, rng, type FxLights, type SharedUniforms } from '../../common';
import { AWNING, BACK_KERB, FACADE_Z, FRONT_KERB, HALF, MARQUEE, SIDE_KERB, STREET_Y, WALK_Y, CINE_X0, CINE_X1, CAFE_X0, CORNER_X } from './layout';

const f = (x: number) => x.toFixed(3);

/** The car's headlamps, as the rain and the air see them: two cones of light. */
export interface HeadLamps {
  uHeadPos: { value: THREE.Vector3[] };
  uHeadDir: { value: THREE.Vector3 };
  uHeadCol: { value: THREE.Vector3 };
}

export const HEAD_GLSL = /* glsl */ `
uniform vec3 uHeadPos[2];
uniform vec3 uHeadDir;
uniform vec3 uHeadCol;
// Light scattered toward the eye by the air inside the headlamp cones at p (V: from p toward the eye).
vec3 headLight(vec3 p, vec3 V) {
  vec3 s = vec3(0.0);
  for (int i = 0; i < 2; i++) {
    vec3 d = p - uHeadPos[i];
    float dist = length(d);
    float c = dot(d / max(dist, 1e-3), uHeadDir);
    float cone = smoothstep(0.9, 0.985, c);
    float fwd = 0.5 + 2.5 * pow(max(dot(-V, uHeadDir), 0.0), 4.0);
    s += uHeadCol * cone * fwd / (1.0 + dist * dist * 0.05) * smoothstep(0.05, 0.6, dist);
  }
  return s;
}`;

/** Ground height (road or pavement) and shelters, in GLSL, for things that fall. */
const GROUND_GLSL = /* glsl */ `
float groundY(vec2 p) {
  bool road = (p.y > ${f(BACK_KERB)} && p.y < ${f(FRONT_KERB)}) || (p.x > ${f(SIDE_KERB)} && p.y <= ${f(BACK_KERB)});
  return road ? ${f(STREET_Y)} : ${f(WALK_Y)};
}
// Height under which nothing falls here: the marquee, the awning, the buildings' roofs (roughly).
float ceilingY(vec2 p) {
  if (p.x > ${f(MARQUEE.x0)} && p.x < ${f(MARQUEE.x1)} && p.y < ${f(MARQUEE.z1)} && p.y > ${f(FACADE_Z - 2.0)}) return ${f(MARQUEE.y0)};
  if (p.x > ${f(AWNING.x0)} && p.x < ${f(AWNING.x1)} && p.y < ${f(AWNING.z1)} && p.y > ${f(FACADE_Z - 1.0)}) return ${f(AWNING.y)};
  if (p.y < ${f(FACADE_Z)} && p.x > ${f(CINE_X0)} && p.x < ${f(CINE_X1)}) return 8.6;
  if (p.y < ${f(FACADE_Z)} && p.x > ${f(CAFE_X0)} && p.x < ${f(CORNER_X)}) return 12.3;
  return -10.0;
}`;

function streakMaterial(shared: SharedUniforms, fx: FxLights, head: HeadLamps, drips: boolean): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...shared, ...fx, ...head, uPixel: { value: 0.0012 }, uWind: { value: new THREE.Vector2(0.9, 0.5) }, uGain: { value: drips ? 1.0 : 1.0 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    defines: drips ? { DRIPS: 1 } : {},
    vertexShader: /* glsl */ `
attribute vec4 aSeed;
attribute vec4 aSeed2;
uniform float uTime, uPixel, uGain, uInReflection;
uniform vec2 uWind;
varying vec2 vUv;
varying vec3 vCol;
${FX_LIGHTS_GLSL}
${HEAD_GLSL}
${GROUND_GLSL}
void main() {
  vec3 p;
  vec3 vel;
  float alive = 1.0;
#ifdef DRIPS
  // A drop gathers at the edge, lets go, and falls under gravity to the pavement.
  float period = aSeed2.x;
  float tau = mod(uTime + aSeed2.y * period, period);
  float hang = aSeed2.w > 0.5 ? 0.0 : period * 0.45;
  float ft = max(tau - hang, 0.0);
  p = aSeed.xyz - vec3(0.0, 4.9 * ft * ft, 0.0);
  vel = vec3(0.0, -9.8 * ft - 0.6, 0.0);
  alive = step(0.001, ft) * step(aSeed.w, p.y);
  float len = clamp(-vel.y * 0.028, 0.03, 0.42);
  float bright = aSeed2.z;
#else
  float top = ${f(13.6)};
  float H = top - ${f(STREET_Y - 0.2)};
  float speed = 8.5 * (0.85 + aSeed.w * 0.3);
  float fall = mod(uTime * speed + aSeed.z * H, H);
  float tf = fall / speed;
  vec2 start = mix(vec2(${f(-HALF - 1.2)}, ${f(-HALF - 0.8)}), vec2(${f(HALF - 0.6)}, ${f(HALF - 0.3)}), aSeed.xy);
  p = vec3(start.x + uWind.x * tf, top - fall, start.y + uWind.y * tf);
  vel = vec3(uWind.x, -speed, uWind.y);
  alive = step(abs(p.x), ${f(HALF - 0.05)}) * step(abs(p.z), ${f(HALF - 0.05)});
  alive *= step(groundY(p.xz), p.y) * step(ceilingY(p.xz), p.y);
  float len = 0.42 * (0.8 + 0.4 * aSeed.w);
  float bright = 0.6 + aSeed2.x * 0.8;
#endif
  vec3 axis = normalize(vel);
  // The quad: x across the streak, y from its head (0) back along its tail (1).
  vec3 q = p - axis * len * position.y;
  vec3 toCam = normalize(cameraPosition - q);
  vec3 side = normalize(cross(toCam, axis));
  vec4 vp = viewMatrix * vec4(q, 1.0);
  float pix = -vp.z * uPixel;
  float w0 = 0.011;
  float w = max(w0, pix * 1.6);
  q += side * position.x * w;
  vUv = vec2(position.x * 2.0, position.y);

  // Lit by what's near: each lamp, more when it's behind the drop (light scatters forward through water), the
  // headlamp cones, and a little of the overcast.
  // The overcast lights every drop a little; kept low, so the rain reads as threads by the lamps, not a veil.
  vec3 c = uAmbient * 1.6 + vec3(0.014, 0.013, 0.015);
  for (int i = 0; i < FX_LIGHTS; i++) {
    vec3 L = uLightPos[i] - p;
    float d2 = dot(L, L);
    float back = pow(max(dot(normalize(L), -toCam), 0.0), 3.0);
    c += uLightCol[i] * (0.4 + 3.0 * back) / (1.0 + d2 * 0.35);
  }
  c += headLight(p, toCam) * 1.4;
  vCol = c * bright * uGain * alive * (w0 / w) * 0.9;
  if (alive < 0.5) q = vec3(0.0, -200.0, 0.0);
  gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.0);
}`,
    fragmentShader: /* glsl */ `
varying vec2 vUv;
varying vec3 vCol;
void main() {
  float across = 1.0 - vUv.x * vUv.x;
  float along = smoothstep(0.0, 0.12, vUv.y) * (1.0 - vUv.y) * (1.0 - vUv.y);
  gl_FragColor = vec4(vCol * across * along, 1.0);
}`,
  });
}

function streakGeometry(n: number, seed: (i: number, r: () => number) => [number[], number[]]): THREE.InstancedBufferGeometry {
  const g = new THREE.InstancedBufferGeometry();
  const quad = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  g.index = quad.index;
  g.setAttribute('position', quad.attributes.position);
  const a = new Float32Array(n * 4);
  const b = new Float32Array(n * 4);
  const r = rng(5150 + n);
  for (let i = 0; i < n; i++) {
    const [s1, s2] = seed(i, r);
    a.set(s1, i * 4);
    b.set(s2, i * 4);
  }
  g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(a, 4));
  g.setAttribute('aSeed2', new THREE.InstancedBufferAttribute(b, 4));
  g.instanceCount = n;
  return g;
}

export interface Rain {
  group: THREE.Group;
  update(camera: THREE.PerspectiveCamera, height: number): void;
}

/**
 * Rain: thousands of falling streaks, each a thin camera-facing quad stretched along its fall and lit by the lamps
 * round it (so it shows as bright threads by the neon and the headlamps, and barely at all in the dark); drips
 * running off the marquee's edge and the awning's; and little crowns of splash on the street.
 */
export function buildRain(shared: SharedUniforms, fx: FxLights, head: HeadLamps, count: number, dripLines: { a: THREE.Vector3; b: THREE.Vector3; n: number; floor: number; period?: [number, number] }[]): Rain {
  const group = new THREE.Group();
  const streakMat = streakMaterial(shared, fx, head, false);
  const streaks = new THREE.Mesh(
    streakGeometry(count, (_i, r) => [
      [r(), r(), r(), r()],
      [r(), 0, 0, 0],
    ]),
    streakMat,
  );
  streaks.frustumCulled = false;
  streaks.layers.set(LAYER_FX);
  streaks.renderOrder = 6;
  group.add(streaks);

  const drops: [number[], number[]][] = [];
  const r = rng(808);
  for (const l of dripLines) {
    for (let i = 0; i < l.n; i++) {
      const t = (i + 0.2 + r() * 0.6) / l.n;
      const p = l.a.clone().lerp(l.b, t);
      const [p0, p1] = l.period ?? [0.5, 1.8];
      drops.push([
        [p.x + (l.period ? (r() - 0.5) * 0.03 : 0), p.y, p.z + (l.period ? (r() - 0.5) * 0.03 : 0), l.floor],
        [p0 + r() * (p1 - p0), r(), 0.8 + r() * 0.8, l.period ? 1 : 0],
      ]);
    }
  }
  const dripMat = streakMaterial(shared, fx, head, true);
  const drips = new THREE.Mesh(
    streakGeometry(drops.length, (i) => drops[i]),
    dripMat,
  );
  drips.frustumCulled = false;
  drips.layers.set(LAYER_FX);
  drips.renderOrder = 6;
  group.add(drips);

  group.add(buildSplashes(shared, fx, head, Math.round(count * 0.1)));

  return {
    group,
    update(camera, height) {
      const px = (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)) / Math.max(1, height);
      streakMat.uniforms.uPixel.value = px;
      dripMat.uniforms.uPixel.value = px;
    },
  };
}

/** Crowns of splash where drops hit: a brief upward flick and a flat ring, scattered over the wet ground. */
function buildSplashes(shared: SharedUniforms, fx: FxLights, head: HeadLamps, n: number): THREE.Mesh {
  const g = new THREE.InstancedBufferGeometry();
  const quad = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  g.index = quad.index;
  g.setAttribute('position', quad.attributes.position);
  const a = new Float32Array(n * 4);
  const r = rng(616);
  for (let i = 0; i < n; i++) a.set([-HALF + 0.2 + r() * (HALF * 2 - 0.4), -HALF + 0.2 + r() * (HALF * 2 - 0.4), r(), 0.45 + r() * 0.5], i * 4);
  g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(a, 4));
  g.instanceCount = n;
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...shared, ...fx, ...head },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
attribute vec4 aSeed;
uniform float uTime;
varying vec2 vUv;
varying vec3 vCol;
varying float vAge;
${FX_LIGHTS_GLSL}
${HEAD_GLSL}
${GROUND_GLSL}
void main() {
  float period = aSeed.w;
  float cyc = floor(uTime / period + aSeed.z);
  float age = fract(uTime / period + aSeed.z);
  // Each splash lands somewhere new every time.
  vec2 jit = vec2(fract(sin(cyc * 12.9898 + aSeed.x) * 43758.5453), fract(sin(cyc * 78.233 + aSeed.y) * 12345.678)) - 0.5;
  vec2 xz = aSeed.xy + jit * 1.6;
  float gy = groundY(xz);
  float alive = step(ceilingY(xz), gy) * step(abs(xz.x), ${f(HALF - 0.1)}) * step(abs(xz.y), ${f(HALF - 0.1)});
  vec3 p = vec3(xz.x, gy, xz.y);
  vec3 toCam = normalize(cameraPosition - p);
  vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), toCam));
  float life = 0.18;
  float u = age * period / life;
  float s = 0.05 + u * 0.09;
  vec3 q = p + side * position.x * s * 1.6 + vec3(0.0, position.y * s, 0.0);
  vUv = vec2(position.x * 2.0, position.y);
  vAge = u;
  vec3 c = uAmbient * 1.2;
  for (int i = 0; i < FX_LIGHTS; i++) {
    vec3 L = uLightPos[i] - p;
    c += uLightCol[i] / (1.0 + dot(L, L) * 0.6);
  }
  c += headLight(p + vec3(0.0, 0.2, 0.0), toCam);
  vCol = min(c, vec3(1.2)) * alive * step(u, 1.0) * 0.16;
  if (alive < 0.5 || u > 1.0) q = vec3(0.0, -200.0, 0.0);
  gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.0);
}`,
    fragmentShader: /* glsl */ `
varying vec2 vUv;
varying vec3 vCol;
varying float vAge;
void main() {
  // A crown: a few thin spikes fanning up from the point of impact.
  float a = atan(vUv.x, max(vUv.y, 0.02));
  float spikes = pow(abs(cos(a * 3.5)), 16.0);
  float r = length(vec2(vUv.x, vUv.y));
  float shape = spikes * smoothstep(1.0, 0.4, r) * smoothstep(0.0, 0.3, r) * (1.0 - vAge);
  gl_FragColor = vec4(vCol * shape, 1.0);
}`,
  });
  const m = new THREE.Mesh(g, mat);
  m.frustumCulled = false;
  m.layers.set(LAYER_FX);
  m.renderOrder = 6;
  return m;
}
