import { THREE, LAYER_FX, fbm2, smooth, type SharedUniforms } from '../../common';
import { FLAT, POOLS } from './terrain';

/**
 * The reef flat: a shelf of old dead coral just clear of the low water, grey and pitted, furred green-brown with
 * weed toward its edges and sunk into tide pools (the sea fills them; sand and weed on their floors). And the
 * surf: a line of breakers rolling in over the outer edge of the reef, white water spreading behind each.
 */

const ell = (x: number, z: number) => {
  const c = Math.cos(FLAT.rot);
  const s = Math.sin(FLAT.rot);
  const dx = x - FLAT.x;
  const dz = z - FLAT.z;
  const u = (dx * c + dz * s) / FLAT.rx;
  const v = (-dx * s + dz * c) / FLAT.rz;
  return Math.sqrt(u * u + v * v) + fbm2(x * 0.9, z * 0.9, 3, 12) * 0.22;
};

/** The shelf's top at x, z (well under the ground off its edge). */
export function flatTop(x: number, z: number): number {
  const df = ell(x, z);
  if (df > 1.1) return -2;
  let y = 0.09 + fbm2(x * 3.1, z * 3.1, 4, 21) * 0.16 + fbm2(x * 9.5, z * 9.5, 2, 23) * 0.05;
  // the edge falls away in a low step of rock into the lagoon
  y -= 0.42 * smooth(0.8, 1.06, df);
  // cracks and gullies
  const crack = Math.abs(fbm2(x * 1.7 + 3.1, z * 1.7, 3, 29));
  y -= 0.09 * (1 - smooth(0.0, 0.045, crack));
  for (const p of POOLS) {
    const d = Math.hypot(x - p.x, z - p.z) / p.r + fbm2(x * 4, z * 4, 2, 31) * 0.25;
    if (d < 1.15) y -= 0.36 * (1 - smooth(0.6, 1.05, d));
  }
  return df > 1.06 ? -1.4 : y;
}

export function buildFlat(): THREE.Mesh {
  const W = 6.6;
  const D = 5.0;
  const g = new THREE.PlaneGeometry(W, D, 104, 80).rotateX(-Math.PI / 2).translate(FLAT.x, 0, FLAT.z);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const col = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  const rock = new THREE.Color(0x7a7264);
  const rock2 = new THREE.Color(0x968c7c);
  const weed = new THREE.Color(0x4e5a34);
  const sand = new THREE.Color(0xb4a482);
  const barn = new THREE.Color(0xd0c8b8);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = flatTop(x, z);
    pos.setY(i, y);
    const n = fbm2(x * 5.3, z * 5.3, 3, 41) + 0.5;
    c.copy(rock).lerp(rock2, Math.min(1, Math.max(0, n)));
    // weed toward the water line, darker where it's wet
    c.lerp(weed, 0.75 * smooth(0.09, -0.01, y) * (0.6 + 0.4 * n));
    if (y < 0.03) c.multiplyScalar(0.72);
    // pale crusts of barnacles in the dry tops
    if (fbm2(x * 14, z * 14, 2, 43) > 0.2 && y > 0.06) c.lerp(barn, 0.45);
    // the pools' floors: sand and weed
    if (y < -0.12) c.copy(sand).lerp(weed, 0.35 + 0.3 * n);
    col[i * 3] = c.r;
    col[i * 3 + 1] = c.g;
    col[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88 }));
  m.castShadow = true;
  m.receiveShadow = true;
  m.name = 'reef flat';
  return m;
}

/**
 * Breakers along the outer reef: a ribbon of white water following the reef's edge (z = line(x) + offset), each
 * breaker rolling in across it, its lip standing up and spilling, a lace of foam fading behind. Draw it in the
 * effects layer over the sea (and keep it out of the reflection).
 */
export function buildSurf(shared: SharedUniforms, line: (x: number) => number, o: { x0: number; x1: number; offset: number; width: number }): THREE.Mesh {
  const NX = 220;
  const NA = 8;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let j = 0; j <= NA; j++) {
    const a = j / NA; // 0 out at sea … 1 over the crest
    for (let i = 0; i <= NX; i++) {
      const x = o.x0 + ((o.x1 - o.x0) * i) / NX;
      pos.push(x, 0.025, line(x) + o.offset + (a - 0.5) * o.width);
      uv.push(x, a);
    }
  }
  for (let j = 0; j < NA; j++)
    for (let i = 0; i < NX; i++) {
      const p = j * (NX + 1) + i;
      idx.push(p, p + NX + 1, p + 1, p + 1, p + NX + 1, p + NX + 2);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: shared.uTime, uX0: { value: o.x0 }, uX1: { value: o.x1 } },
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
uniform float uTime;
varying vec2 vUv;
varying float vPh;
float phaseAt(float x) {
  // sets of breakers, each arriving a little later further along the reef
  return fract(uTime * 0.085 + x * 0.021 + sin(x * 0.37) * 0.07);
}
void main() {
  vec3 p = position;
  float ph = phaseAt(p.x);
  float d = uv.y - ph * 1.05;
  // the lip: a ridge that stands up as it comes in, then spills
  float lip = exp(-d * d * 160.0) * smoothstep(0.0, 0.25, ph) * (1.0 - smoothstep(0.55, 0.95, ph));
  p.y += lip * 0.11;
  vUv = uv;
  vPh = ph;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`,
    fragmentShader: /* glsl */ `
uniform float uTime, uX0, uX1;
varying vec2 vUv;
varying float vPh;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
void main() {
  float ph = vPh;
  float a = vUv.y;
  float x = vUv.x;
  float d = a - ph * 1.05;
  float n = noise(vec2(x * 5.0, a * 7.0 - uTime * 0.25)) * 0.6 + noise(vec2(x * 13.0 + 7.0, a * 15.0 + uTime * 0.4)) * 0.4;
  // the breaking crest, bright and broken; the white water left behind it, thinning into lace
  float crest = exp(-d * d * 220.0) * smoothstep(0.05, 0.3, ph) * (1.0 - smoothstep(0.7, 1.0, ph));
  float behind = step(d, 0.0) * exp(d * 6.0);
  float lace = behind * smoothstep(0.42 - 0.3 * exp(d * 3.0), 0.75, n) * (1.0 - smoothstep(0.75, 1.0, ph) * 0.6);
  // and a standing line of broken water where the swell spills over the crest
  float spill = smoothstep(0.5, 0.72, a) * (1.0 - smoothstep(0.86, 1.0, a)) * smoothstep(0.35, 0.7, n);
  float alpha = clamp(crest * (0.8 + 0.2 * n) + lace * 0.9 + spill * 0.45, 0.0, 1.0);
  // fade out at the ribbon's edges and the block's ends
  alpha *= smoothstep(0.0, 0.12, a) * (1.0 - smoothstep(0.82, 1.0, a));
  alpha *= smoothstep(uX0, uX0 + 0.3, x) * (1.0 - smoothstep(uX1 - 0.3, uX1, x));
  vec3 col = mix(vec3(0.85, 0.86, 0.95), vec3(1.5, 1.3, 1.15), 0.45 + 0.55 * n);
  gl_FragColor = vec4(col, alpha * 0.92);
}`,
  });
  const m = new THREE.Mesh(g, mat);
  m.renderOrder = 2;
  m.layers.set(LAYER_FX);
  m.frustumCulled = false;
  m.name = 'surf';
  return m;
}
