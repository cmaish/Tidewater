import { THREE, B, Batch, M, LAYER_FX, catenary, flame, rng, sitThighs, smooth, tubeAlong, type Figure, type Halos, type Materials, type Rig, type SharedUniforms, type Style, type Townsfolk } from '../../common';
import { LANDING, LANE_MID, LANE_MOORED, LANE_SOUTH, WY, ground } from './layout';
import { PAPER, hullBandTexture, hullWearTexture, nameBoardTexture, type BoardPaint } from './paint';
import { reach } from '../../world/people';
import type { CanalWater } from './water';

/**
 * The pleasure boats: long flat-bottomed punts under painted canopies, each with its name on a flowered arch over
 * the bow, a long table and chairs down the middle, a boatman poling at the stern. One is moored at the landing with
 * a family at supper by candlelight; one carries a trio of musicians; one drifts by with a couple; a little canoe
 * sells flowers along the bank.
 */

const L = 6.2;
const HW = 0.74;
const FLOOR = 0.02;

interface Spec {
  paint: BoardPaint;
  hull: number;
  stripe: number;
  roof: number;
  cloth: number;
  chairs: number[];
  band: string;
  /** Seats laid for supper (plates, cups and the rest on the table in front of them). */
  dinner?: number[];
}

const SPECS: Spec[] = [
  {
    paint: { name: 'Rosalba', ground: '#a61c2a', border: '#ffd23a', letters: ['#ffd23a', '#ffffff', '#5ad8ef', '#ff9a2e', '#a6ef5d', '#ffd23a', '#ffffff'], seed: 11 },
    hull: 0x9a1c24,
    stripe: 0xf0c020,
    roof: 0xb02030,
    cloth: 0xf4efe2,
    chairs: [0x1e5fb0, 0xf0c020, 0x2a9a5a, 0xe0287a],
    band: '#9a1c24',
  },
  {
    paint: { name: 'Celestina', ground: '#1c3c96', border: '#ff4f8b', letters: ['#ffd23a', '#ff9ad6', '#ffffff', '#86e6ff', '#ffb03a'], seed: 23 },
    hull: 0x1c4aa0,
    stripe: 0xe8508a,
    roof: 0x1c3c96,
    cloth: 0xffe9a8,
    chairs: [0xe8508a, 0xf0c020, 0xffffff, 0x2a9a5a],
    band: '#1c4aa0',
    dinner: [3, 4, 8],
  },
  {
    paint: { name: 'Florinda', ground: '#137046', border: '#ff8a1e', letters: ['#ffffff', '#ffd23a', '#ff7aa8', '#ffd23a'], seed: 37 },
    hull: 0x17804f,
    stripe: 0xf07a1a,
    roof: 0x137046,
    cloth: 0xf4c8d8,
    chairs: [0xf07a1a, 0x1e5fb0, 0xf0c020, 0xe0287a],
    band: '#17804f',
    dinner: [1, 2, 6, 7],
  },
];

/** Half-width, bottom and gunwale height of a punt at s (0 stern … 1 bow). */
function hullAt(s: number, hw = HW): [number, number, number] {
  const e = Math.abs(2 * s - 1);
  return [hw * (1 - 0.28 * Math.pow(e, 4)), -0.16 + 0.2 * Math.pow(e, 5), 0.4 + 0.05 * e * e];
}

/** The hull's outside skin: flared sides, a flat bottom with a little rocker, square ends. */
function hullGeometry(len: number, hw: number): THREE.BufferGeometry {
  const NS = 28;
  const NJ = 12;
  const pos: number[] = [];
  const uvs: number[] = [];
  const idx: number[] = [];
  const at = (s: number, j: number): [number, number, number] => {
    const [w, bot, top] = hullAt(s, hw);
    const x = (s - 0.5) * len;
    if (j <= 4) {
      const t = j / 4;
      return [x, top + (bot - top) * t, -w * (1 - 0.1 * t)];
    }
    if (j >= 8) {
      const t = (NJ - j) / 4;
      return [x, top + (bot - top) * t, w * (1 - 0.1 * t)];
    }
    const t = (j - 4) / 4;
    return [x, bot - 0.01 * Math.sin(Math.PI * t), -w * 0.9 + t * w * 1.8];
  };
  for (let i = 0; i <= NS; i++)
    for (let j = 0; j <= NJ; j++) {
      pos.push(...at(i / NS, j));
      uvs.push(i / NS, 1 - j / NJ);
    }
  const row = NJ + 1;
  for (let i = 0; i < NS; i++)
    for (let j = 0; j < NJ; j++) {
      const a = i * row + j;
      idx.push(a, a + 1, a + row, a + 1, a + row + 1, a + row);
    }
  // Transoms at both ends.
  for (const [i, flip] of [
    [0, false],
    [NS, true],
  ] as const) {
    const c = pos.length / 3;
    const [w, bot, top] = hullAt(i / NS, hw);
    void w;
    pos.push((i / NS - 0.5) * len, (bot + top) / 2, 0);
    uvs.push(i / NS, 0.5);
    for (let j = 0; j < NJ; j++) {
      const a = i * row + j;
      if (flip) idx.push(c, a, a + 1);
      else idx.push(c, a + 1, a);
    }
    // close across the top
    if (flip) idx.push(c, i * row + NJ, i * row);
    else idx.push(c, i * row, i * row + NJ);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** The same hull with its UVs stretched to plank-texture scale (u along the boat in metres, v round the section). */
function plankUV(g: THREE.BufferGeometry, len: number): THREE.BufferGeometry {
  const c = g.clone();
  const uv = c.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * len) / 1.2, uv.getY(i) * 2.4);
  return c;
}

/** A tissue-paper flower: a scalloped disc of paper with a darker heart, facing +x. */
function paperFlower(radius: number, petals: number): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(radius, radius * 0.9, radius * 0.35, petals * 2, 1);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const z = p.getZ(i);
    const a = Math.atan2(z, x);
    const k = 0.78 + 0.22 * Math.abs(Math.cos((a * petals) / 2));
    // ruffled: the petal tips lift toward the front
    p.setXYZ(i, x * k, p.getY(i) + (Math.hypot(x, z) / radius) * radius * 0.25 * Math.abs(Math.sin(a * petals * 1.5)), z * k);
  }
  g.computeVertexNormals();
  g.rotateZ(-Math.PI / 2);
  return g;
}

/** Candle flames that ride along with their parent (the boats'): Flames, in the parent's frame. */
class RidingFlames {
  readonly mesh: THREE.Mesh;
  constructor(shared: SharedUniforms, pts: THREE.Vector3[], size: number) {
    const g = new THREE.InstancedBufferGeometry();
    const quad = new THREE.PlaneGeometry(1, 1);
    g.index = quad.index;
    g.setAttribute('position', quad.attributes.position);
    g.setAttribute('uv', quad.attributes.uv);
    g.setAttribute('aOffset', new THREE.InstancedBufferAttribute(new Float32Array(pts.flatMap((p) => [p.x, p.y, p.z])), 3));
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(new Float32Array(pts.map((_, i) => i * 7.31 + 1.7)), 1));
    g.instanceCount = pts.length;
    const m = new THREE.ShaderMaterial({
      uniforms: { uTime: shared.uTime, uSize: { value: size } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
attribute vec3 aOffset;
attribute float aSeed;
uniform float uTime, uSize;
varying vec2 vUv;
varying float vFlick;
void main() {
  vUv = uv;
  float t = uTime + aSeed;
  float flick = 0.85 + 0.1 * sin(t * 13.0) + 0.08 * sin(t * 23.0 + 1.3) + 0.05 * sin(t * 37.0);
  vFlick = flick;
  vec4 c = viewMatrix * modelMatrix * vec4(aOffset, 1.0);
  float w = 0.045 * uSize;
  float h = 0.11 * uSize * flick;
  float lean = uv.y * (sin(t * 2.1) * 0.25 + sin(t * 5.3) * 0.12) * w;
  c.xy += vec2(position.x * w + lean, (position.y + 0.5) * h);
  gl_Position = projectionMatrix * c;
}`,
      fragmentShader: /* glsl */ `
varying vec2 vUv;
varying float vFlick;
void main() {
  vec2 p = vUv - vec2(0.5, 0.0);
  float y = vUv.y;
  float width = 0.5 * sqrt(max(0.0, y)) * (1.0 - y) * 1.9;
  float d = abs(p.x) / max(width, 0.001);
  float body = smoothstep(1.0, 0.35, d) * smoothstep(0.0, 0.12, y) * smoothstep(1.0, 0.55, y);
  float core = smoothstep(0.6, 0.0, d) * smoothstep(0.05, 0.25, y) * smoothstep(0.75, 0.3, y);
  vec3 col = vec3(3.2, 1.15, 0.28) * body + vec3(5.0, 3.6, 1.8) * core;
  col += vec3(0.15, 0.25, 1.0) * smoothstep(0.25, 0.0, y) * smoothstep(1.0, 0.2, d) * 0.6;
  gl_FragColor = vec4(col * vFlick * 2.4, 1.0);
}`,
    });
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.layers.set(LAYER_FX);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 7;
  }
}

interface Punt {
  group: THREE.Group;
  hull: THREE.Mesh;
  /** Local seat positions (port then starboard, stern to bow) and the stern deck where the boatman stands. */
  seats: THREE.Vector3[];
  stern: THREE.Vector3;
  lantern: THREE.Vector3;
}

function buildPunt(mats: Materials, spec: Spec): Punt {
  const group = new THREE.Group();
  const r = rng(spec.paint.seed);
  // Hull: painted outside, planked inside, a flowered band along each side, a gunwale stripe.
  const hg = hullGeometry(L, HW);
  const hull = new THREE.Mesh(hg, new THREE.MeshStandardMaterial({ map: hullWearTexture('#' + new THREE.Color(spec.hull).getHexString(), spec.paint.seed), roughness: 0.42, envMapIntensity: 1.2 }));
  hull.castShadow = true;
  hull.receiveShadow = true;
  const inside = new THREE.Mesh(plankUV(hg, L), mats.surface('planks', 0x8a6e50, { roughness: 0.75, side: THREE.BackSide }));
  inside.receiveShadow = true;
  group.add(hull, inside);
  {
    const bandTex = hullBandTexture(spec.band, spec.paint.seed);
    const P: number[] = [];
    const UV: number[] = [];
    const idx: number[] = [];
    const N = 24;
    for (const side of [-1, 1]) {
      const base = P.length / 3;
      for (let i = 0; i <= N; i++) {
        const s = 0.08 + (i / N) * 0.84;
        const [w, bot, top] = hullAt(s);
        for (const y of [0.1, 0.3]) {
          const t = (top - y) / (top - bot);
          P.push((s - 0.5) * L, y, side * (w * (1 - 0.1 * t) + 0.006));
          UV.push(((side > 0 ? s : 1 - s) * L) / 1.2, y < 0.2 ? 0 : 1);
        }
      }
      for (let i = 0; i < N; i++) {
        const a = base + i * 2;
        if (side > 0) idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
        else idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    const band = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: bandTex, roughness: 0.45, polygonOffset: true, polygonOffsetFactor: -2 }));
    band.receiveShadow = true;
    group.add(band);
  }
  const trim = new Batch();
  const wood = new Batch();
  const paint = new Batch();
  for (const side of [-1, 1]) {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 24; i++) {
      const s = i / 24;
      const [w, , top] = hullAt(s);
      pts.push(new THREE.Vector3((s - 0.5) * L, top + 0.015, side * (w + 0.01)));
    }
    trim.add(tubeAlong(pts, 0.035, 5), null, { color: spec.stripe });
  }
  for (const s of [0, 1]) {
    const [w, , top] = hullAt(s);
    trim.add(new THREE.BoxGeometry(0.07, 0.07, w * 2 + 0.04), M((s - 0.5) * L, top + 0.015, 0), { color: spec.stripe });
  }
  // Floor, stern deck where the boatman stands, a step at the bow.
  wood.add(new THREE.BoxGeometry(L - 0.7, 0.04, HW * 1.65), M(0, FLOOR, 0), { uv: 2.2, swapTop: true, color: 0x9a8064 });
  wood.add(new THREE.BoxGeometry(0.75, 0.12, HW * 1.5), M(-L / 2 + 0.55, 0.12, 0), { uv: 2.2, color: 0x8a7258 });
  // Canopy: six turned posts, a gently arched roof with a scalloped valance.
  const roofY = 2.22;
  const rx0 = -L / 2 + 0.55;
  const rx1 = L / 2 - 0.5;
  for (const px of [rx0 + 0.1, (rx0 + rx1) / 2, rx1 - 0.1])
    for (const side of [-1, 1]) {
      const [w, , top] = hullAt(px / L + 0.5);
      const h = roofY - top;
      trim.add(new THREE.CylinderGeometry(0.03, 0.035, h, 8).translate(0, h / 2, 0), M(px, top, side * (w - 0.07)), { color: spec.stripe });
      trim.add(new THREE.SphereGeometry(0.045, 8, 6), M(px, top + 0.06, side * (w - 0.07)), { color: spec.stripe });
    }
  {
    const rg = new THREE.BoxGeometry(rx1 - rx0, 0.05, HW * 2.25, 1, 1, 12);
    const p = rg.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + 0.12 * (1 - Math.pow(p.getZ(i) / (HW * 1.125), 2)));
    rg.computeVertexNormals();
    paint.add(rg, M((rx0 + rx1) / 2, roofY + 0.025, 0), { color: spec.roof });
    // Valance: a painted strip with scallops all round.
    for (const side of [-1, 1]) {
      paint.add(new THREE.BoxGeometry(rx1 - rx0, 0.12, 0.015), M((rx0 + rx1) / 2, roofY - 0.04, side * HW * 1.125), { color: spec.stripe });
      for (let k = 0; k < 22; k++) paint.add(new THREE.CylinderGeometry(0.06, 0.06, 0.015, 10, 1, false, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI), M(rx0 + 0.07 + k * ((rx1 - rx0 - 0.14) / 21), roofY - 0.1, side * HW * 1.125), { color: k % 2 ? spec.stripe : 0xffffff });
    }
    paint.add(new THREE.BoxGeometry(0.015, 0.12, HW * 2.25), M(rx0, roofY - 0.04, 0), { color: spec.stripe });
  }
  // The name arch over the bow: painted front, plain back.
  {
    const bw = 1.7;
    const bh = 0.95;
    const s = new THREE.Shape();
    s.moveTo(-bw / 2, 0);
    s.lineTo(bw / 2, 0);
    s.lineTo(bw / 2, bh * 0.58);
    s.absellipse(0, bh * 0.58, bw / 2, bh * 0.42, 0, Math.PI, false);
    s.lineTo(-bw / 2, 0);
    const g = new THREE.ShapeGeometry(s, 24);
    const uv = g.attributes.uv as THREE.BufferAttribute;
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + bw / 2) / bw, p.getY(i) / bh);
    g.rotateY(Math.PI / 2);
    const front = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: nameBoardTexture(spec.paint), roughness: 0.5, side: THREE.FrontSide }));
    front.position.set(rx1 + 0.03, roofY - 0.02, 0);
    front.castShadow = true;
    front.receiveShadow = true;
    const back = new THREE.Mesh(g, mats.plain(spec.roof, 0.6, 0, { side: THREE.BackSide, vertexColors: false }));
    back.position.copy(front.position);
    back.position.x -= 0.02;
    group.add(front, back);
    // edge trim of the arch
    const edge: THREE.Vector3[] = [];
    for (let k = 0; k <= 24; k++) {
      const a = Math.PI - (k / 24) * Math.PI;
      edge.push(new THREE.Vector3(rx1 + 0.01, roofY - 0.02 + bh * 0.58 + Math.sin(a) * bh * 0.42, -Math.cos(a) * (bw / 2)));
    }
    trim.add(tubeAlong(edge, 0.025, 5), null, { color: spec.stripe });
    for (const side of [-1, 1]) trim.add(new THREE.CylinderGeometry(0.025, 0.025, bh * 0.58, 6).translate(0, (bh * 0.58) / 2, 0), M(rx1 + 0.01, roofY - 0.02, side * (bw / 2)), { color: spec.stripe });
  }
  // Paper flowers round the name arch, rosettes on the canopy's corner posts, and swags of marigold heads under the
  // valance along both sides and across the bow.
  {
    const bw = 1.7;
    const bh = 0.95;
    const fx = rx1 + 0.06;
    const y0 = roofY - 0.02;
    const pf = [paperFlower(0.075, 6), paperFlower(0.058, 5), paperFlower(0.1, 7)];
    const n = 17;
    for (let k = 0; k <= n; k++) {
      const a = Math.PI - (k / n) * Math.PI;
      const kind = k % 4 === 0 ? 2 : k % 2;
      const rad = kind === 2 ? 0.05 : 0.03;
      paint.add(pf[kind], M(fx, y0 + bh * 0.58 + Math.sin(a) * (bh * 0.42 + rad), -Math.cos(a) * (bw / 2 + rad), 0, r() * 6, 0), { color: PAPER[(k * 3 + spec.paint.seed) % PAPER.length] });
    }
    for (const side of [-1, 1])
      for (let k = 0; k < 4; k++) paint.add(pf[k % 2], M(fx, y0 + 0.08 + k * 0.15, side * (bw / 2 + 0.03), 0, r() * 6, 0), { color: PAPER[(k * 5 + side + 9) % PAPER.length] });
    // corner rosettes, facing out from the canopy's four corners
    for (const px of [rx0 + 0.1, rx1 - 0.1])
      for (const side of [-1, 1]) {
        const [w] = hullAt(px / L + 0.5);
        paint.add(pf[2], M(px, roofY - 0.18, side * (w - 0.02), side * (Math.PI / 2), r() * 6, 0), { color: PAPER[(Math.round(px * 7) + side + 12) % PAPER.length] });
      }
    const ball = new THREE.IcosahedronGeometry(0.036, 0);
    const swag = (a: THREE.Vector3, b: THREE.Vector3, sag: number, ph: number) => {
      const pts = catenary(a, b, sag, 24);
      for (let k = 1; k < pts.length - 1; k++) paint.add(ball, M(pts[k].x, pts[k].y, pts[k].z, k, k * 0.7), { color: (k + ph) % 7 === 0 ? 0xc0184a : (k + ph) % 2 ? 0xff7a00 : 0xffa800 });
    };
    const ys = roofY - 0.16;
    const posts = [rx0 + 0.1, (rx0 + rx1) / 2, rx1 - 0.1];
    for (const side of [-1, 1])
      for (let k = 0; k < 2; k++) {
        const za = side * (hullAt(posts[k] / L + 0.5)[0] - 0.04);
        const zb = side * (hullAt(posts[k + 1] / L + 0.5)[0] - 0.04);
        swag(new THREE.Vector3(posts[k], ys, za), new THREE.Vector3(posts[k + 1], ys, zb), 0.26, k + side);
      }
    const zb = hullAt(posts[2] / L + 0.5)[0] - 0.04;
    swag(new THREE.Vector3(posts[2] - 0.04, ys, -zb), new THREE.Vector3(posts[2] - 0.04, ys, zb), 0.2, 3);
  }
  // The long table and chairs.
  const tx0 = -1.95;
  const tx1 = 1.45;
  const ty = FLOOR + 0.74;
  paint.add(new THREE.BoxGeometry(tx1 - tx0, 0.04, 0.64), M((tx0 + tx1) / 2, ty, 0), { color: spec.cloth });
  for (const side of [-1, 1]) paint.add(new THREE.BoxGeometry(tx1 - tx0, 0.12, 0.01), M((tx0 + tx1) / 2, ty - 0.07, side * 0.325), { color: spec.cloth });
  for (const lx of [tx0 + 0.1, (tx0 + tx1) / 2, tx1 - 0.1]) for (const side of [-1, 1]) wood.add(new THREE.BoxGeometry(0.05, ty - FLOOR, 0.05), M(lx, (ty + FLOOR) / 2, side * 0.25), { color: 0x6a4a30 });
  const seats: THREE.Vector3[] = [];
  let ci = 0;
  for (const side of [-1, 1])
    for (const sx of [-1.62, -1.02, -0.42, 0.18, 0.78]) {
      const cz = side * 0.56;
      const c = spec.chairs[ci++ % spec.chairs.length];
      paint.add(new THREE.BoxGeometry(0.38, 0.035, 0.36), M(sx, FLOOR + 0.44, cz), { color: c });
      for (const lx of [-0.16, 0.16]) for (const lz of [-0.15, 0.15]) paint.add(new THREE.BoxGeometry(0.03, 0.44, 0.03), M(sx + lx, FLOOR + 0.22, cz + lz), { color: c });
      for (const lx of [-0.16, 0.16]) paint.add(new THREE.BoxGeometry(0.03, 0.5, 0.03), M(sx + lx, FLOOR + 0.69, cz + side * 0.16), { color: c });
      paint.add(new THREE.BoxGeometry(0.36, 0.1, 0.02), M(sx, FLOOR + 0.86, cz + side * 0.16), { color: r() < 0.5 ? 0xffffff : spec.stripe });
      seats.push(new THREE.Vector3(sx, FLOOR + 0.46, cz - side * 0.02));
    }
  if (spec.dinner) setTable(paint, seats, spec.dinner, spec.paint.seed * 3 + 1);
  // A lantern hung from the roof over the table.
  const lantern = new THREE.Vector3(0.2, roofY - 0.42, 0);
  trim.add(new THREE.CylinderGeometry(0.005, 0.005, 0.3, 4), M(lantern.x, roofY - 0.15, 0), { color: 0x222222 });
  const meshes: [Batch, THREE.Material][] = [
    [trim, mats.plain(0xffffff, 0.45)],
    [wood, mats.surface('planks', 0xffffff, { roughness: 0.8 })],
    [paint, mats.plain(0xffffff, 0.55)],
  ];
  for (const [b, m] of meshes) group.add(b.mesh(m, true, true));
  return { group, hull, seats, stern: new THREE.Vector3(-L / 2 + 0.5, 0.18, 0), lantern };
}

/** A table laid for guests at the given seats: plates of food, cups, a jug, a basket of bread, a jar of flowers. */
function setTable(ware: Batch, seats: THREE.Vector3[], seatIdx: number[], seed: number): void {
  const rr = rng(seed);
  const ty = FLOOR + 0.76;
  const food = [0x9a3a1a, 0xc8602a, 0x6a8a2a, 0xe8c060, 0x7a2a1a];
  for (const i of seatIdx) {
    const st = seats[i];
    const z = st.z * 0.42;
    ware.add(new THREE.CylinderGeometry(0.1, 0.07, 0.02, 14), M(st.x, ty + 0.01, z), { color: 0xf4f0e8 });
    ware.add(new THREE.SphereGeometry(0.06, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.4, 1), M(st.x + 0.01, ty + 0.02, z), { color: food[Math.floor(rr() * food.length)] });
    ware.add(new THREE.CylinderGeometry(0.03, 0.025, 0.08, 10).translate(0, 0.04, 0), M(st.x + 0.15, ty, z + (st.z < 0 ? 0.08 : -0.08)), { color: rr() < 0.5 ? 0x2a6a9a : 0xe8e0d0 });
  }
  const cx = seats[seatIdx[0]].x;
  ware.add(new THREE.LatheGeometry([[0, 0], [0.07, 0.01], [0.09, 0.08], [0.05, 0.17], [0.045, 0.2], [0.055, 0.22], [0, 0.22]].map(([a, b]) => new THREE.Vector2(a, b)), 12), M(cx + 0.35, ty, 0.08), { color: 0xa0522d });
  ware.add(new THREE.CylinderGeometry(0.13, 0.1, 0.07, 12, 1, true).translate(0, 0.035, 0), M(cx - 0.3, ty, -0.05), { color: 0xb08a50 });
  for (let k = 0; k < 5; k++) ware.add(new THREE.SphereGeometry(0.045, 8, 5).scale(1.4, 0.7, 1), M(cx - 0.3 + (rr() - 0.5) * 0.12, ty + 0.07, -0.05 + (rr() - 0.5) * 0.1, rr() * 3), { color: 0xd89a50 });
  ware.add(new THREE.CylinderGeometry(0.05, 0.045, 0.14, 10).translate(0, 0.07, 0), M(cx + 0.05, ty, -0.02), { color: 0x2a7a8a });
  for (let k = 0; k < 7; k++) ware.add(new THREE.IcosahedronGeometry(0.042, 0), M(cx + 0.05 + Math.cos(k * 1.7) * 0.05, ty + 0.17 + (k % 3) * 0.035, -0.02 + Math.sin(k * 1.7) * 0.05), { color: k % 3 ? 0xff7a00 : 0xffa800 });
}

/** A pole planted on the bed behind a moving boat, pushed, then lifted and swung forward for the next stroke. */
class Pole {
  readonly mesh: THREE.Mesh;
  private planted = new THREE.Vector3();
  private cycle = -1;
  private hand = new THREE.Vector3();
  private tmp = new THREE.Vector3();
  constructor(
    mat: THREE.Material,
    private length: number,
    private period: number,
    private seed: number,
  ) {
    this.mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 1, 6).translate(0, 0.5, 0), mat);
    this.mesh.castShadow = true;
    this.mesh.frustumCulled = false;
  }
  /** Returns the stroke's phase (0 … 1): pushing below 0.62, recovering above. */
  update(t: number, boat: THREE.Object3D, handBone: THREE.Bone, side: number, dir: number): number {
    const u0 = t / this.period + this.seed;
    const cyc = Math.floor(u0);
    const u = u0 - cyc;
    handBone.localToWorld(this.hand.set(0, -0.25, 0));
    const plantAt = (v: THREE.Vector3) => {
      boat.worldToLocal(v.copy(this.hand));
      v.set(v.x - 0.65 * dir, 0, side * 1.0);
      boat.localToWorld(v);
      v.y = Math.min(ground(v.x, v.z), -0.3);
      return v;
    };
    if (cyc !== this.cycle) {
      this.cycle = cyc;
      plantAt(this.planted);
    }
    let bottom: THREE.Vector3;
    if (u < 0.62) bottom = this.planted;
    else {
      const k = (u - 0.62) / 0.38;
      const next = plantAt(this.tmp);
      bottom = this.planted.clone().lerp(next, smooth(0, 1, k));
      bottom.y += Math.sin(Math.PI * k) * 1.1 + smooth(0, 0.2, k) * smooth(1, 0.8, k) * 0.4;
    }
    const d = this.hand.clone().sub(bottom);
    const len = d.length();
    d.normalize();
    this.mesh.position.copy(bottom);
    this.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
    this.mesh.scale.set(1, Math.max(this.length, len + 0.7), 1);
    if (u >= 0.62) this.planted.copy(bottom);
    return u;
  }
}

export interface Boats {
  group: THREE.Group;
  pickables: THREE.Object3D[];
  /** The boat moored at the landing (its lantern's shadows fall on it). */
  moored: THREE.Object3D;
  update(t: number, dt: number): void;
}

export function buildBoats(mats: Materials, shared: SharedUniforms, rig: Rig, halos: Halos, water: CanalWater, folk: Townsfolk, cleats: THREE.Vector3[]): Boats {
  const group = new THREE.Group();
  water.wakeLen.set(L, L, 3.0);
  const pickables: THREE.Object3D[] = [];
  const anims: ((t: number, dt: number) => void)[] = [];
  const poleMat = mats.plain(0xb8a478, 0.6, 0, { vertexColors: false });
  const brass = mats.plain(0xc89a40, 0.3, 0.9);
  const darkWood = mats.plain(0x2a1810, 0.45);

  const place = (f: Figure, parent: THREE.Object3D, p: THREE.Vector3, ry: number) => {
    parent.add(f.mesh);
    f.mesh.position.copy(p);
    f.mesh.rotation.y = ry;
  };
  const seated = (f: Figure, parent: THREE.Object3D, seat: THREE.Vector3) => {
    // seats on the port side (z < 0) face +z, starboard faces -z
    place(f, parent, new THREE.Vector3(seat.x, seat.y - 0.86, seat.z), seat.z < 0 ? 0 : Math.PI);
  };
  const lanternGlow = (p: Punt, color: number, intensity: number, seed: number) => {
    const b = new Batch();
    b.add(new THREE.SphereGeometry(0.13, 14, 10).scale(1, 1.15, 1), M(p.lantern.x, p.lantern.y, p.lantern.z));
    p.group.add(b.mesh(mats.glow(color, 3.2), false, false));
    const ring = new Batch();
    ring.add(new THREE.TorusGeometry(0.07, 0.012, 5, 12).rotateX(Math.PI / 2), M(p.lantern.x, p.lantern.y + 0.15, p.lantern.z));
    ring.add(new THREE.TorusGeometry(0.07, 0.012, 5, 12).rotateX(Math.PI / 2), M(p.lantern.x, p.lantern.y - 0.15, p.lantern.z));
    p.group.add(ring.mesh(mats.plain(0x222222, 0.5), false, false));
    const light = new THREE.PointLight(color, intensity, 0, 2);
    light.position.copy(p.lantern).add(new THREE.Vector3(0, -0.05, 0));
    p.group.add(light);
    rig.add(light, 1.2, flame(seed));
    return halos.add(new THREE.Vector3(), [1.0, 0.6, 0.3], 0.42, 1.5, flame(seed));
  };
  const v = new THREE.Vector3();
  let moored: THREE.Object3D = group;

  // A boatman and his stroke: stands on the stern deck facing the bow, pole on one side.
  const boatman = (p: Punt, style: Style, side: number) => {
    const f = folk.figure(style, 0, 0, 0, 0);
    place(f, p.group, p.stern.clone().add(new THREE.Vector3(0, 0.0, -side * 0.15)), Math.PI / 2);
    const pole = new Pole(poleMat, 3.5, 6.2, (p.stern.x * 13.7) % 1);
    group.add(pole.mesh);
    return { f, pole, side };
  };
  const stroke = (bm: ReturnType<typeof boatman>, p: Punt, t: number, dir: number) => {
    const b = bm.f.bones;
    bm.f.rest();
    // The hand that holds the pole high is on the pole's side (figure's left is the boat's port side).
    const right = bm.side > 0;
    const [armHi, foreHi, armLo, foreLo] = right ? [B.armR, B.foreR, B.armL, B.foreL] : [B.armL, B.foreL, B.armR, B.foreR];
    const s = right ? -1 : 1;
    p.group.updateMatrixWorld(true);
    const u = bm.pole.update(t, p.group, b[foreHi], bm.side, dir);
    const push = u < 0.62 ? smooth(0, 0.62, u) : 1 - smooth(0.62, 1, u);
    b[B.spine].rotation.x = 0.1 + push * 0.22;
    b[B.chest].rotation.y = s * -0.25;
    b[B.hips].rotation.y = s * -0.15;
    b[armHi].rotation.set(-1.25 + push * 0.55, 0, s * 0.55);
    b[foreHi].rotation.set(-0.55 - push * 0.3, 0, 0);
    b[armLo].rotation.set(-0.7 + push * 0.3, 0, -s * 0.35);
    b[foreLo].rotation.set(-0.9, 0, 0);
    b[B.thighL].rotation.x = -0.22 * dir;
    b[B.thighR].rotation.x = 0.18 * dir;
    b[B.shinL].rotation.x = 0.15;
    b[B.head].rotation.x = 0.1;
    b[B.head].rotation.y = s * 0.3;
    bm.f.mesh.updateMatrixWorld(true);
    // the pole follows the hand after the pose, so read it again
    bm.pole.update(t, p.group, b[foreHi], bm.side, dir);
  };

  const bob = (g: THREE.Object3D, t: number, k: number, base: THREE.Vector3, yaw: number) => {
    g.position.set(base.x, base.y + Math.sin(t * 0.9 + k) * 0.03 + Math.sin(t * 1.7 + 1 + k) * 0.01, base.z);
    g.rotation.set(Math.sin(t * 0.63 + k) * 0.012, yaw, Math.sin(t * 0.8 + 0.6 + k) * 0.022);
  };

  // --- Rosalba, moored at the landing: a family at supper by candlelight. ---------------------------------------
  {
    const p = buildPunt(mats, SPECS[0]);
    const home = new THREE.Vector3((LANDING.x0 + LANDING.x1) / 2 - 0.05, WY, LANE_MOORED);
    group.add(p.group);
    moored = p.group;
    pickables.push(p.hull);
    // Supper on the table: plates, pots, bottles, bread, a vase of marigolds, candles in glass.
    const ware = new Batch();
    const glassB = new Batch();
    const ty = FLOOR + 0.76;
    for (const s of p.seats) ware.add(new THREE.CylinderGeometry(0.1, 0.07, 0.02, 14), M(s.x, ty + 0.01, s.z * 0.42), { color: 0xf4f0e8 });
    for (const [x, c] of [
      [-1.3, 0x8a3a1a],
      [-0.1, 0x9a4a22],
      [0.9, 0x7a3418],
    ] as const) {
      ware.add(new THREE.CylinderGeometry(0.1, 0.08, 0.12, 14).translate(0, 0.06, 0), M(x, ty, 0.02), { color: c });
      ware.add(new THREE.SphereGeometry(0.095, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), M(x, ty + 0.11, 0.02), { color: 0xc8603a });
    }
    for (const x of [-0.7, 0.45]) {
      glassB.add(new THREE.CylinderGeometry(0.035, 0.035, 0.24, 10).translate(0, 0.12, 0), M(x, ty, -0.06), { color: 0x3a6a3a });
      glassB.add(new THREE.CylinderGeometry(0.012, 0.016, 0.07, 8).translate(0, 0.27, 0), M(x, ty, -0.06), { color: 0x3a6a3a });
    }
    ware.add(new THREE.CylinderGeometry(0.06, 0.05, 0.16, 12).translate(0, 0.08, 0), M(0.3, ty, 0.06), { color: 0x2a6a9a });
    const mg = new Batch();
    for (let k = 0; k < 9; k++) mg.add(new THREE.IcosahedronGeometry(0.05, 1), M(0.3 + Math.cos(k) * 0.06, ty + 0.2 + (k % 3) * 0.04, 0.06 + Math.sin(k) * 0.06), { color: k % 3 ? 0xff7a00 : 0xffa000 });
    p.group.add(mg.mesh(mats.plain(0xffffff, 0.85), true, false));
    const candles = [new THREE.Vector3(-1.0, ty, 0.1), new THREE.Vector3(-0.35, ty, -0.12), new THREE.Vector3(0.65, ty, 0.12), new THREE.Vector3(1.25, ty, -0.08)];
    const wax = new Batch();
    for (const c of candles) {
      wax.add(new THREE.CylinderGeometry(0.02, 0.022, 0.11, 10).translate(0, 0.055, 0), M(c.x, c.y, c.z), { color: 0xf0e2c0 });
      glassB.add(new THREE.CylinderGeometry(0.045, 0.04, 0.16, 12, 1, true).translate(0, 0.08, 0), M(c.x, c.y, c.z), { color: 0xffe6c0 });
    }
    p.group.add(ware.mesh(mats.plain(0xffffff, 0.35), true, true));
    p.group.add(wax.mesh(mats.plain(0xffffff, 0.45, 0, { emissive: 0xff9a40, emissiveIntensity: 0.3 }), false, true));
    const gm = glassB.mesh(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.08, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false }), false, false);
    p.group.add(gm);
    p.group.add(new RidingFlames(shared, candles.map((c) => c.clone().add(new THREE.Vector3(0, 0.115, 0))), 0.75).mesh);
    const tableLight = new THREE.PointLight(0xff9a48, 2.6, 0, 2);
    tableLight.position.set(0, ty + 0.35, 0);
    p.group.add(tableLight);
    rig.add(tableLight, 1.3, flame(3.3));
    const hi = halos.add(new THREE.Vector3(), [1.0, 0.55, 0.22], 0.3, 2.0, flame(3.3));
    // The family: father, mother, grandfather, two children; the boatman resting at the stern.
    const fam: [Style, number][] = [
      [{ jacket: 0xe8e2d0, trousers: 0x3a3226, rolled: true, hat: 'straw', hatColor: 0xc8b078 }, 1],
      [{ jacket: 0, trousers: 0, dress: 0x1e7a6a, ruffle: 0xf0c020, hat: 'flowers', hatColor: 0x2a1a20, sugar: 0xe0287a }, 6],
      [{ jacket: 0x4a3a2a, trousers: 0x2a2420, shirt: 0xe8e0d0, hat: 'fedora', hatColor: 0x6a5a48, band: 0x2a1a10 }, 3],
      [{ jacket: 0, trousers: 0, dress: 0xe8508a, ruffle: 0xffffff, scale: 0.68, sugar: 0x1aa0c8 }, 8],
      [{ jacket: 0x2a6ab0, trousers: 0x2a2a3a, scale: 0.72 }, 2],
    ];
    const diners = fam.map(([st, seat], i) => {
      const f = folk.figure(st, 0, 0, 0, 0);
      const s = p.seats[seat].clone();
      if ((st.scale ?? 1) < 0.8) s.y += 0.2;
      seated(f, p.group, s);
      if ((st.scale ?? 1) < 0.8) f.mesh.position.y = s.y - 0.86 * (st.scale ?? 1);
      return { f, i };
    });
    const bm = folk.figure({ jacket: 0xe8e0d0, trousers: 0x2a2a2a, rolled: true, hat: 'straw', hatColor: 0xb8a070 }, 0, 0, 0, 0);
    place(bm, p.group, p.stern.clone().add(new THREE.Vector3(0.05, 0, 0.2)), Math.PI / 2 + 0.4);
    const restPole = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 4.2, 6).translate(0, 2.1, 0), poleMat);
    restPole.position.set(p.stern.x + 0.25, -1.4, 0.82);
    restPole.rotation.set(0.08, 0, -0.05);
    restPole.castShadow = true;
    p.group.add(restPole);
    // Mooring lines to the landing's posts.
    const rope = new Batch();
    for (const [c, lx] of [
      [cleats[0], -L / 2 + 0.4],
      [cleats[1], L / 2 - 0.3],
    ] as const) {
      const a = c.clone();
      const b = new THREE.Vector3(home.x + lx, 0.48, home.z - HW + 0.05);
      rope.add(tubeAlong(catenary(a, b, 0.12, 10), 0.014, 4), null, { color: 0x9a8a6a });
    }
    group.add(rope.mesh(mats.plain(0xffffff, 0.9), true, false));

    anims.push((t) => {
      bob(p.group, t * 0.8, 0.3, home, 0.012 + Math.sin(t * 0.17) * 0.01);
      water.ripples[0].set(home.x + 1.5, home.z + 0.85, t * 0.3, 0.12);
      p.group.updateMatrixWorld(true);
      halos.set(hi, p.group.localToWorld(v.set(0, ty + 0.2, 0)));
      for (const { f, i } of diners) {
        const b = f.bones;
        f.rest();
        sitThighs(b);
        // eating: a forkful now and then; talking; one turns to look at the water
        const ph = t * 0.9 + i * 1.9;
        const lift = Math.pow(Math.max(0, Math.sin(ph)), 6);
        b[B.armR].rotation.set(-0.55 - lift * 0.35, 0, 0.05);
        b[B.foreR].rotation.set(-1.15 - lift * 1.0, 0, 0.1);
        b[B.armL].rotation.set(-0.45, 0, -0.05);
        b[B.foreL].rotation.set(-1.15, 0, -0.1);
        b[B.spine].rotation.x = 0.12 + lift * 0.05;
        b[B.head].rotation.x = 0.08 - lift * 0.1 + Math.sin(t * 1.3 + i) * 0.04;
        b[B.head].rotation.y = Math.sin(t * 0.37 + i * 2.1) * 0.35;
        if (i === 2) {
          // the grandfather leans back with his glass
          b[B.spine].rotation.x = -0.08;
          b[B.armR].rotation.set(-0.9, 0, 0.1);
          b[B.foreR].rotation.set(-1.4 - Math.max(0, Math.sin(t * 0.4)) * 0.4, 0, 0);
        }
      }
      // the boatman smokes and watches the water
      const b = bm.bones;
      bm.rest();
      b[B.armR].rotation.set(-0.35, 0, -0.2);
      b[B.foreR].rotation.set(-1.6, 0, -0.4);
      b[B.armL].rotation.set(-0.3, 0, -0.55);
      b[B.foreL].rotation.set(-0.5, 0, 0);
      b[B.head].rotation.y = Math.sin(t * 0.21) * 0.4;
      b[B.hips].rotation.z = 0.04;
      b[B.thighR].rotation.x = 0.1;
    });
  }

  // --- Celestina, with a trio of musicians, and Florinda, with a couple, drifting up and down the canal. ------
  const traveller = (spec: Spec, lane: number, centre: number, reach: number, period: number, phase: number, rippleIndex: number, poleSide: number, wakeIndex: number) => {
    const p = buildPunt(mats, spec);
    group.add(p.group);
    pickables.push(p.hull);
    const hi = lanternGlow(p, 0xffa452, 2.4, phase * 3 + 1);
    const bm = boatman(p, { jacket: 0xf0ece0, trousers: 0x2a2a30, rolled: true, hat: 'straw', hatColor: 0xc8b078, band: 0x8a1a1a }, poleSide);
    const pos = new THREE.Vector3();
    const motion = (t: number) => {
      const a = (t / period) * Math.PI * 2 + phase;
      return { x: centre + Math.sin(a) * reach, v: Math.cos(a) };
    };
    return {
      p,
      update: (t: number) => {
        const m = motion(t);
        pos.set(m.x, WY, lane);
        bob(p.group, t, phase * 2, pos, Math.sin(t * 0.13 + phase) * 0.015);
        p.group.updateMatrixWorld(true);
        halos.set(hi, p.group.localToWorld(v.copy(p.lantern)));
        const dir = m.v >= 0 ? 1 : -1;
        stroke(bm, p, t, dir);
        water.ripples[rippleIndex].set(m.x + dir * 2.4, lane, t, 0.22);
        water.wakes[wakeIndex].set(m.x + dir * (L / 2 - 0.1), lane, dir * Math.min(1, Math.abs(m.v) * 1.2), 0);
      },
    };
  };
  const celestina = traveller(SPECS[1], LANE_SOUTH, 2.2, 4.0, 190, 0.6, 1, -1, 0);
  const florinda = traveller(SPECS[2], LANE_MID, 1.6, 3.4, 150, 2.4, 2, 1, 1);
  anims.push((t) => {
    celestina.update(t);
    florinda.update(t);
  });

  // A quartet on Celestina at the bow end (guitar, violin, trumpet and a big bass guitar), a couple listening at the
  // table. Each player's hands are placed on the instrument every frame: fretting, strumming, bowing, on the valves.
  {
    const p = celestina.p;
    const charro = (jacket: number, band: number, sugar: number): Style => ({ jacket, trousers: jacket, tie: 0x9a1a1a, bowtie: true, hat: 'sombrero', hatColor: jacket === 0xd8d0c0 ? 0xd8d0c0 : 0x1a1a1a, band, studs: true, sugar });
    const gx = 2.05;
    const guitarist = folk.figure(charro(0x161616, 0xbdbdbd, 0x1aa0c8), 0, 0, 0, 0);
    const violinist = folk.figure(charro(0x4a1022, 0xd8b050, 0xe0287a), 0, 0, 0, 0);
    const trumpeter = folk.figure(charro(0xd8d0c0, 0xc0a040, 0x20a060), 0, 0, 0, 0);
    const bassist = folk.figure(charro(0x1a2a4a, 0xc0c0c0, 0xff8a1e), 0, 0, 0, 0);
    place(guitarist, p.group, new THREE.Vector3(gx + 0.15, FLOOR, -0.42), -Math.PI / 2 - 0.5);
    place(violinist, p.group, new THREE.Vector3(gx + 0.35, FLOOR, 0.02), -Math.PI / 2);
    place(trumpeter, p.group, new THREE.Vector3(gx + 0.15, FLOOR, 0.45), -Math.PI / 2 + 0.5);
    place(bassist, p.group, new THREE.Vector3(1.72, FLOOR, 0.5), -Math.PI / 2 + 0.75);
    const lit = mats.plain(0xffffff, 0.35);
    // Guitar and bass: built standing up (body at the bottom, soundboard to +z), then slung across the belly with
    // the neck up to the player's left.
    const stringed = (sc: number, wood: number) => {
      const bb = new Batch();
      const prof = [[0, 0], [0.12, 0.012], [0.15, 0.09], [0.105, 0.19], [0.122, 0.28], [0.094, 0.36], [0, 0.372]];
      bb.add(new THREE.LatheGeometry(prof.map(([u, v]) => new THREE.Vector2(u * sc, v * sc)), 16), M(0, 0, 0, 0, 0, 0, 1, 1, 0.3), { color: wood });
      bb.add(new THREE.LatheGeometry(prof.map(([u, v]) => new THREE.Vector2(u * sc * 1.01, v * sc)), 16), M(0, 0, 0, 0, 0, 0, 1, 1, 0.18), { color: 0x2a170c });
      bb.add(new THREE.CircleGeometry(0.036 * sc, 12), M(0, 0.255 * sc, 0.0368 * sc), { color: 0x080503 });
      bb.add(new THREE.BoxGeometry(0.07 * sc, 0.012 * sc, 0.01 * sc), M(0, 0.11 * sc, 0.038 * sc), { color: 0x2a170c });
      bb.add(new THREE.BoxGeometry(0.042 * sc, 0.42 * sc, 0.024 * sc), M(0, 0.57 * sc, 0.012 * sc), { color: 0x2a170c });
      bb.add(new THREE.BoxGeometry(0.055 * sc, 0.1 * sc, 0.018 * sc), M(0, 0.825 * sc, 0.004 * sc, 0, -0.25), { color: 0x2a170c });
      const g = new THREE.Group();
      g.add(bb.mesh(lit, true, true));
      const neckDir = new THREE.Vector3(0.8, 0.58, 0.16).normalize();
      const face = new THREE.Vector3(-0.12, 0.22, 0.97);
      face.addScaledVector(neckDir, -face.dot(neckDir)).normalize();
      g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(neckDir, face), neckDir, face));
      g.position.set(-0.06 - (sc - 1) * 0.05, 0.03 - (sc - 1) * 0.12, 0.21 + (sc - 1) * 0.06).addScaledVector(neckDir, -0.17 * sc);
      return { g, fret: new THREE.Vector3(0.01, 0.6 * sc, -0.028 * sc), sound: new THREE.Vector3(0, 0.25 * sc, 0.07 * sc) };
    };
    const guitar = stringed(1, 0xb0743a);
    folk.attach(guitarist.bones[B.spine], guitar.g);
    const bass = stringed(1.4, 0x8a4a22);
    folk.attach(bassist.bones[B.spine], bass.g);
    // Violin: built along +y (tail to scroll), top to +z; tucked under the chin on the left collarbone, pointing
    // forward and left, its top turned a little toward the bow. The bow rides the strings by the bridge.
    const violin = new THREE.Group();
    {
      const vb = new Batch();
      const prof = [[0, 0], [0.07, 0.01], [0.08, 0.06], [0.05, 0.12], [0.07, 0.18], [0.05, 0.22], [0, 0.23]];
      vb.add(new THREE.LatheGeometry(prof.map(([u, v]) => new THREE.Vector2(u, v)), 12), M(0, 0, 0, 0, 0, 0, 1, 1, 0.32), { color: 0x7a3a16 });
      vb.add(new THREE.BoxGeometry(0.022, 0.19, 0.016), M(0, 0.32, 0.012), { color: 0x1a0e08 });
      vb.add(new THREE.SphereGeometry(0.014, 8, 6), M(0, 0.425, 0.006), { color: 0x1a0e08 });
      vb.add(new THREE.BoxGeometry(0.04, 0.006, 0.014), M(0, 0.085, 0.03), { color: 0xd8c8a0 });
      vb.add(new THREE.BoxGeometry(0.032, 0.05, 0.008), M(0, 0.02, 0.026), { color: 0x1a0e08 });
      violin.add(vb.mesh(lit, true, true));
      const dir = new THREE.Vector3(0.5, -0.12, 0.86).normalize();
      const top = new THREE.Vector3(-0.4, 1, 0.1);
      top.addScaledVector(dir, -top.dot(dir)).normalize();
      violin.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(dir, top), dir, top));
      violin.position.set(0.07, 0.05, 0.05);
    }
    folk.attach(violinist.bones[B.chest], violin);
    const bowDir = new THREE.Vector3(1, 0, 0.12).normalize();
    const bridgeAt = new THREE.Vector3(0, 0.085, 0.045);
    const bow = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.0045, 0.62, 5), darkWood);
    bow.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), bowDir);
    bow.castShadow = true;
    violin.add(bow);
    // Trumpet: tube, valves and bell, held level at the mouth, bell out front.
    const trumpet = new THREE.Group();
    {
      const tb = new Batch();
      tb.add(new THREE.CylinderGeometry(0.011, 0.011, 0.36, 8), M(0, 0, 0));
      tb.add(new THREE.CylinderGeometry(0.011, 0.011, 0.22, 8), M(0, 0.03, -0.045));
      tb.add(new THREE.TorusGeometry(0.0225, 0.011, 6, 10, Math.PI), M(0, 0.14, -0.0225, Math.PI / 2));
      tb.add(new THREE.CylinderGeometry(0.06, 0.012, 0.12, 14, 1, true), M(0, 0.24, 0));
      for (let k = 0; k < 3; k++) tb.add(new THREE.CylinderGeometry(0.009, 0.009, 0.09, 6), M(0, -0.01 + k * 0.024, -0.02, 0, Math.PI / 2));
      tb.add(new THREE.CylinderGeometry(0.008, 0.014, 0.03, 8), M(0, -0.19, 0));
      trumpet.add(tb.mesh(brass, true, true));
    }
    trumpet.position.set(0, 1.5, 0.28);
    trumpet.rotation.set(Math.PI / 2 - 0.15, 0, 0);
    trumpeter.mesh.add(trumpet);
    // Listeners at the table.
    const he = folk.figure({ jacket: 0xe8dcc0, trousers: 0x3a3a3a, tie: 0x8a1a2a, hat: 'fedora', hatColor: 0x3a2a1a, band: 0x1a1210 }, 0, 0, 0, 0);
    const she = folk.figure({ jacket: 0, trousers: 0, dress: 0x8a2ab0, ruffle: 0x14101a, hat: 'flowers', hatColor: 0x1e141e, sugar: 0xffd23a, scale: 0.95 }, 0, 0, 0, 0);
    seated(he, p.group, p.seats[4]);
    seated(she, p.group, p.seats[8]);
    const tmp = new THREE.Vector3();
    /** A point on a prop, in the player's own space (what reach wants). */
    const inFigure = (f: Figure, prop: THREE.Object3D, q: THREE.Vector3) => f.mesh.worldToLocal(prop.localToWorld(tmp.copy(q))).clone();
    const V3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    anims.push((t) => {
      const beat = t * 2.2 * Math.PI;
      // the stringed pair: left hand on the frets (moving between chords), right hand strumming or plucking
      for (const [f, ins, k] of [
        [guitarist, guitar, 0],
        [bassist, bass, 1],
      ] as const) {
        const b = f.bones;
        f.rest();
        b[B.spine].rotation.x = 0.08 + k * 0.04;
        b[B.chest].rotation.x = 0.05;
        b[B.head].rotation.set(0.12 + Math.sin(beat + k) * 0.05, k ? -0.25 : 0.15, Math.sin(t * 0.5 + k) * 0.06);
        b[B.hips].rotation.z = Math.sin(beat * 0.5 + k) * 0.025;
        b[k ? B.thighL : B.thighR].rotation.x = -Math.max(0, Math.sin(beat)) * 0.07;
        f.mesh.updateMatrixWorld(true);
        const chord = Math.floor(t / (k ? 3.4 : 2.85) + k) % 3;
        reach(f, 'L', inFigure(f, ins.g, ins.fret.clone().setY(ins.fret.y - 0.04 + chord * 0.045)), { elbow: V3(0.3, -1, -0.2), roll: 0.35 });
        const strum = k ? Math.max(0, Math.sin(beat)) : Math.sin(beat * 2);
        reach(f, 'R', inFigure(f, ins.g, ins.sound.clone().add(V3(strum * 0.035, strum * 0.01, 0))), { elbow: V3(-0.4, -0.2, -1), roll: -0.25 });
        if (B.handR !== undefined) b[B.handR].rotation.x = strum * 0.2;
      }
      {
        const f = violinist;
        const b = f.bones;
        f.rest();
        b[B.spine].rotation.z = Math.sin(t * 0.9) * 0.05;
        // chin down on the rest, the head tipped onto the violin
        b[B.head].rotation.set(0.28, 0.35, -0.3);
        f.mesh.updateMatrixWorld(true);
        reach(f, 'L', inFigure(f, violin, V3(0, 0.36, -0.018)), { elbow: V3(-0.2, -1, 0.1), roll: 0.6 });
        const along = 0.08 + 0.38 * (0.5 + 0.5 * Math.sin(t * 2.6));
        const frog = bridgeAt.clone().addScaledVector(bowDir, along);
        bow.position.copy(bridgeAt).addScaledVector(bowDir, along - 0.31);
        reach(f, 'R', inFigure(f, violin, frog), { elbow: V3(-1, -0.3, -0.2), roll: -0.2 });
      }
      {
        const f = trumpeter;
        const b = f.bones;
        f.rest();
        const blow = Math.sin(t * 0.7) * 0.5 + 0.5;
        b[B.spine].rotation.x = -0.12 - blow * 0.08;
        b[B.head].rotation.x = -0.15 - blow * 0.1;
        trumpet.rotation.x = Math.PI / 2 - 0.15 - blow * 0.18;
        trumpet.position.y = 1.5 + blow * 0.03;
        f.mesh.updateMatrixWorld(true);
        const press = Math.max(0, Math.sin(beat * 2)) * 0.008;
        reach(f, 'R', inFigure(f, trumpet, V3(0, 0.015, -0.055 + press)), { elbow: V3(-1, -0.6, 0), roll: -0.4 });
        reach(f, 'L', inFigure(f, trumpet, V3(0.01, -0.03, 0.03)), { elbow: V3(1, -0.6, 0), roll: 0.4 });
      }
      for (const [f, k] of [
        [he, 0],
        [she, 1],
      ] as const) {
        const b = f.bones;
        f.rest();
        sitThighs(b);
        b[B.armR].rotation.set(-0.5, 0, 0.05);
        b[B.foreR].rotation.set(-1.1, 0, 0.1);
        b[B.armL].rotation.set(-0.45, 0, -0.05);
        b[B.foreL].rotation.set(-1.1, 0, -0.1);
        // turned toward the music, swaying
        b[B.chest].rotation.y = (k ? -1 : 1) * 0.5;
        b[B.head].rotation.y = (k ? -1 : 1) * 0.6;
        b[B.head].rotation.z = Math.sin(beat * 0.5 + k) * 0.1;
      }
    });
  }

  // A couple on Florinda, one pointing at the lights.
  {
    const p = florinda.p;
    const a = folk.figure({ jacket: 0x2a3a5a, trousers: 0x1a1a22, shirt: 0xf0e8d8, tie: 0xc0a030, hat: 'fedora', hatColor: 0x1a1a1a, band: 0x8a1a1a }, 0, 0, 0, 0);
    const b2 = folk.figure({ jacket: 0, trousers: 0, dress: 0xf07a1a, ruffle: 0x2a1020, hat: 'rebozo', hatColor: 0x6a1a3a, sugar: 0x1aa0c8 }, 0, 0, 0, 0);
    seated(a, p.group, p.seats[2]);
    seated(b2, p.group, p.seats[7]);
    // Their friends across the corner of the table, eating and talking.
    const c = folk.figure({ jacket: 0x7a2a3a, trousers: 0x2a2a2a, shirt: 0xf0e8d8, bowtie: true, tie: 0x1a1a1a, hat: 'straw', hatColor: 0xd0b880, band: 0x1a3a7a }, 0, 0, 0, 0);
    const d = folk.figure({ jacket: 0, trousers: 0, dress: 0x2a8a5a, ruffle: 0xffd23a, hat: 'flowers', hatColor: 0x1e141e, sugar: 0xff4f8b, scale: 0.94 }, 0, 0, 0, 0);
    seated(c, p.group, p.seats[1]);
    seated(d, p.group, p.seats[6]);
    anims.push((t) => {
      for (const [f, k] of [
        [c, 0],
        [d, 1],
      ] as const) {
        const b = f.bones;
        f.rest();
        sitThighs(b);
        const ph = t * 0.8 + k * 2.3;
        const lift = Math.pow(Math.max(0, Math.sin(ph)), 6);
        b[B.armR].rotation.set(-0.55 - lift * 0.35, 0, 0.05);
        b[B.foreR].rotation.set(-1.15 - lift * 1.0, 0, 0.1);
        b[B.armL].rotation.set(-0.45, 0, -0.05);
        b[B.foreL].rotation.set(-1.15 + (k ? Math.sin(t * 1.9) * 0.15 : 0), 0, -0.1);
        b[B.spine].rotation.x = 0.1 + lift * 0.05;
        b[B.head].rotation.x = 0.05 - lift * 0.1;
        b[B.head].rotation.y = (k ? -0.35 : 0.35) + Math.sin(t * 0.41 + k) * 0.25;
      }
    });
    anims.push((t) => {
      for (const [f, k] of [
        [a, 0],
        [b2, 1],
      ] as const) {
        const b = f.bones;
        f.rest();
        sitThighs(b);
        b[B.armL].rotation.set(-0.45, 0, -0.05);
        b[B.foreL].rotation.set(-1.1, 0, -0.1);
        const point = k === 0 ? smooth(0.3, 0.6, Math.sin(t * 0.25) * 0.5 + 0.5) : 0;
        b[B.armR].rotation.set(-0.5 - point * 1.1, 0, 0.05 - point * 0.6);
        b[B.foreR].rotation.set(-1.1 + point * 0.9, 0, 0.1);
        b[B.head].rotation.y = Math.sin(t * 0.3 + k * 2) * 0.5;
        b[B.head].rotation.x = -0.1;
      }
    });
  }

  // --- The flower seller's canoe, heaped with marigolds, poled slowly along the north bank. ---------------------
  {
    const canoe = new THREE.Group();
    group.add(canoe);
    const cl = 3.0;
    const cw = 0.3;
    const hg = hullGeometry(cl, cw);
    const hullMesh = new THREE.Mesh(hg, mats.surface('planks', 0x6a5038, { roughness: 0.7 }));
    hullMesh.scale.set(1, 0.6, 1);
    hullMesh.castShadow = true;
    hullMesh.receiveShadow = true;
    const inside = new THREE.Mesh(hg, mats.surface('planks', 0x5a4430, { roughness: 0.8, side: THREE.BackSide }));
    inside.scale.copy(hullMesh.scale);
    canoe.add(hullMesh, inside);
    pickables.push(hullMesh);
    const load = new Batch();
    const rr = rng(808);
    for (let k = 0; k < 70; k++) {
      const x = -0.6 + rr() * 1.9;
      const z = (rr() - 0.5) * 0.4;
      const y = 0.08 + (1 - Math.abs(x - 0.35) / 1.0) * 0.22 * rr();
      const kind = rr();
      load.add(new THREE.IcosahedronGeometry(kind < 0.65 ? 0.06 : 0.07, 1), M(x, y, z), { color: kind < 0.5 ? 0xff7a00 : kind < 0.65 ? 0xffa800 : kind < 0.85 ? 0xb01848 : 0xf4eef0 });
    }
    for (let k = 0; k < 6; k++) load.add(new THREE.CylinderGeometry(0.06, 0.04, 0.55, 6).rotateZ(Math.PI / 2), M(-0.5 + k * 0.3, 0.06, (rr() - 0.5) * 0.3, rr()), { color: 0x4a6a2a });
    canoe.add(load.mesh(mats.plain(0xffffff, 0.85), true, true));
    // A lamp on a stick at the bow.
    const stick = new Batch();
    stick.add(new THREE.CylinderGeometry(0.012, 0.012, 1.2, 5).translate(0, 0.6, 0), M(cl / 2 - 0.25, 0.1, 0, 0, 0, -0.15));
    canoe.add(stick.mesh(darkWood, true, false));
    const lampP = new THREE.Vector3(cl / 2 - 0.08, 1.24, 0);
    const lamp = new Batch();
    lamp.add(new THREE.SphereGeometry(0.06, 10, 8), M(lampP.x, lampP.y, lampP.z));
    canoe.add(lamp.mesh(mats.glow(0xffb060, 3), false, false));
    const light = new THREE.PointLight(0xffa452, 1.3, 0, 2);
    light.position.copy(lampP);
    canoe.add(light);
    rig.add(light, 1.0, flame(9.1));
    const hi = halos.add(new THREE.Vector3(), [1.0, 0.6, 0.3], 0.3, 1.0, flame(9.1));
    const seller = folk.figure({ jacket: 0, trousers: 0, dress: 0x1a6a9a, ruffle: 0xf0c020, hat: 'rebozo', hatColor: 0xa01a4a, sugar: 0xffd23a, scale: 0.92 }, 0, 0, 0, 0);
    place(seller, canoe, new THREE.Vector3(-cl / 2 + 0.45, 0.02, 0), Math.PI / 2);
    const pole = new Pole(poleMat, 2.9, 5.0, 0.3);
    group.add(pole.mesh);
    const lane = -2.32;
    const pos = new THREE.Vector3();
    anims.push((t) => {
      const a = (t / 120) * Math.PI * 2 + 1.0;
      const x = 6.1 + Math.sin(a) * 1.3;
      const dir = Math.cos(a) >= 0 ? 1 : -1;
      pos.set(x, WY + 0.03, lane);
      bob(canoe, t * 1.2, 4, pos, Math.sin(t * 0.2) * 0.03);
      canoe.updateMatrixWorld(true);
      halos.set(hi, canoe.localToWorld(v.copy(lampP)));
      const b = seller.bones;
      seller.rest();
      const u = pole.update(t, canoe, b[B.foreL], -1, dir);
      const push = u < 0.62 ? smooth(0, 0.62, u) : 1 - smooth(0.62, 1, u);
      b[B.spine].rotation.x = 0.1 + push * 0.18;
      b[B.armL].rotation.set(-1.2 + push * 0.5, 0, 0.5);
      b[B.foreL].rotation.set(-0.6 - push * 0.3, 0, 0);
      b[B.armR].rotation.set(-0.8 + push * 0.3, 0, -0.3);
      b[B.foreR].rotation.set(-0.9, 0, 0);
      b[B.head].rotation.y = 0.3;
      seller.mesh.updateMatrixWorld(true);
      pole.update(t, canoe, b[B.foreL], -1, dir);
      water.ripples[3].set(x, lane, t, 0.15);
      water.wakes[2].set(x + dir * (cl / 2 - 0.05), lane, dir * Math.min(1, Math.abs(Math.cos(a)) * 0.8), 0);
    });
  }

  return {
    group,
    pickables,
    moored,
    update(t, dt) {
      for (const a of anims) a(t, dt);
    },
  };
}
