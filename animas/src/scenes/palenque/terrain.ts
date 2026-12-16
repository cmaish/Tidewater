import { THREE, fbm2, noise2, smooth, type Materials } from '../../common';

/**
 * The hill: a west-facing slope of red earth catching the last of the sun. Terraces of agave step down the west
 * side toward the light; the yard (the distillery, the roasting pit, the mill) sits on the brow.
 */

/** Where things stand. */
export const SITE = {
  shed: { x0: -3.2, x1: 6.2, z0: -7.9, z1: -3.3, cx: 1.5, cz: -5.6 },
  pit: new THREE.Vector3(-0.5, 0, 1.3),
  heap: new THREE.Vector3(-1.9, 0, 4.4),
  mill: new THREE.Vector3(6.0, 0, 0.55),
  /** The cart, unhitched by the gate, and the gate itself (the gap in the front wall). */
  cart: new THREE.Vector3(6.1, 0, 5.6),
  gate: new THREE.Vector3(4.8, 0, 9.1),
  field: { x1: -3.5 },
  tree: new THREE.Vector3(8.2, 0, -8.3),
};

/** Terrace benches on the west slope: their width, and the west edge of the first. */
const BENCH = 1.42;
const FIELD_X0 = -10.6;

function slope(x: number, z: number): number {
  let y = 1.62 - 1.05 * smooth(-2.8, -10.5, x);
  // the brow rises a little to the north-east, and a low knoll in the south-east
  y += 0.5 * smooth(-3, -10, z) * smooth(-7, 3, x);
  y += 0.18 * smooth(4, 10, x) * smooth(6, -2, z);
  return y;
}

function detail(x: number, z: number): number {
  return fbm2(x * 0.16 + 3.1, z * 0.16 - 1.7, 4, 3) * 0.34 + fbm2(x * 0.8, z * 0.8, 3, 9) * 0.035;
}

/** How much of the terracing applies here (1 in the field, 0 in the yard). */
export function fieldWeight(x: number, z: number): number {
  return smooth(-2.9, -3.7, x + noise2(z * 0.3, 1.3, 5) * 0.3);
}

/** Bench index and position across it (0 at the outer, sunward lip … 1 at the riser) in the field. */
export function bench(x: number): { k: number; t: number } {
  const u = (x - FIELD_X0) / BENCH;
  const k = Math.floor(u);
  return { k, t: u - k };
}

/** Centre line of bench k (where a row of agaves grows). */
export function benchX(k: number): number {
  return FIELD_X0 + (k + 0.38) * BENCH;
}

/** The agave the harvester is trimming, out on the third terrace, and where he stands to it (on its sunward
 * side, facing back toward the yard, so the evening light rims him). */
export const HARVEST = new THREE.Vector3(benchX(3), 0, 2.6);
export const HARVESTER = new THREE.Vector3(benchX(3) - 0.42, 0, 2.6 + 0.26);

const flats: { x0: number; x1: number; z0: number; z1: number; y: number; soft: number }[] = [];

function raw(x: number, z: number): number {
  const w = fieldWeight(x, z);
  let y = slope(x, z) + detail(x, z) * (1 - w * 0.6);
  if (w > 0) {
    // Terraces: flat benches with a short riser up to the next one (risers face west, into the sun).
    const { k, t } = bench(x);
    const xq = FIELD_X0 + (k + smooth(0.74, 1.0, t)) * BENCH;
    const yt = slope(xq, z) + detail(xq, z) * 0.4 - (t < 0.74 ? (0.74 - t) * 0.04 : 0);
    y = y * (1 - w) + yt * w;
  }
  return y;
}

/** Ground height. */
export function h(x: number, z: number): number {
  let y = raw(x, z);
  for (const f of flats) {
    const dx = Math.max(f.x0 - x, 0, x - f.x1);
    const dz = Math.max(f.z0 - z, 0, z - f.z1);
    const k = 1 - smooth(0, f.soft, Math.hypot(dx, dz));
    y = y * (1 - k) + f.y * k;
  }
  return y;
}

// The shed's floor and the mill's ring are levelled into the slope.
const S = SITE.shed;
export const FLOOR = raw(S.cx, S.cz) + 0.02;
flats.push({ x0: S.x0 - 0.3, x1: S.x1 + 0.3, z0: S.z0 - 0.3, z1: S.z1 + 0.25, y: FLOOR, soft: 1.6 });
export const MILL_Y = raw(SITE.mill.x, SITE.mill.z);
flats.push({ x0: SITE.mill.x - 2.0, x1: SITE.mill.x + 2.0, z0: SITE.mill.z - 2.0, z1: SITE.mill.z + 2.0, y: MILL_Y, soft: 1.6 });
export const PIT_Y = raw(SITE.pit.x, SITE.pit.z) - 0.04;
flats.push({ x0: SITE.pit.x - 1.0, x1: SITE.pit.x + 1.0, z0: SITE.pit.z - 1.0, z1: SITE.pit.z + 1.0, y: PIT_Y, soft: 2.2 });
SITE.pit.y = PIT_Y;
SITE.mill.y = MILL_Y;
SITE.heap.y = h(SITE.heap.x, SITE.heap.z);
SITE.tree.y = h(SITE.tree.x, SITE.tree.z);
HARVEST.y = h(HARVEST.x, HARVEST.z);
HARVESTER.y = h(HARVESTER.x, HARVESTER.z);

/** The track: in from the gap in the wall at the front right, up past the pit to the shed. */
export const PATH: [number, number][] = [
  [4.8, 10.4],
  [4.5, 8.2],
  [3.4, 5.9],
  [2.45, 3.6],
  [2.15, 1.0],
  [1.95, -1.6],
  [1.5, -3.2],
];

/** Footpaths beaten between the works: shed to oven, oven to heap, shed to mill. */
const TRAILS: [number, number][][] = [
  [[-1.2, -3.4], [-0.9, -1.4], [-0.9, -0.4]],
  [[-1.4, 3.1], [-1.7, 3.6]],
  [[4.2, -3.2], [4.3, -2.2]],
  [[-2.6, -3.3], [-3.0, -1.6], [-3.5, 0.6]],
];

function segDist(x: number, z: number, pts: [number, number][]): { d: number; t: number; side: number } {
  let best = { d: 1e9, t: 0, side: 0 };
  let acc = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i];
    const [bx, bz] = pts[i + 1];
    const vx = bx - ax;
    const vz = bz - az;
    const L = Math.hypot(vx, vz) || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / (L * L)));
    const px = x - ax - vx * t;
    const pz = z - az - vz * t;
    const d = Math.hypot(px, pz);
    if (d < best.d) best = { d, t: acc + t * L, side: (px * vz - pz * vx) / L };
    acc += L;
  }
  return best;
}

/** How deep the cart's two wheel ruts are cut here (0 … 1), along the track. */
export function rut(x: number, z: number): number {
  const { d, side } = segDist(x, z, PATH);
  if (d > 0.7) return 0;
  const g = 0.33 + 0.04 * Math.sin(z * 1.3);
  const a = Math.abs(Math.abs(side) - g);
  return smooth(0.09, 0.02, a) * smooth(0.7, 0.45, d);
}

/** Distance to the nearest beaten footpath. */
export function trailDist(x: number, z: number): number {
  let d = 1e9;
  for (const t of TRAILS) d = Math.min(d, segDist(x, z, t).d);
  return d;
}

/** Distance from (x, z) to the track. */
export function pathDist(x: number, z: number): number {
  return segDist(x, z, PATH).d;
}

/** The ground: one heightfield of red earth, tinted where it's trodden, rutted, burnt, ploughed or strewn with fibre. */
export function buildTerrain(mats: Materials): THREE.Mesh {
  const N = 172;
  const g = new THREE.PlaneGeometry(20, 20, N, N).rotateX(-Math.PI / 2);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const col = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  const earth = new THREE.Color(0xb27452);
  const red = new THREE.Color(0xb05a3c);
  const ochre = new THREE.Color(0xc0844a);
  const dust = new THREE.Color(0xc39a78);
  const pale = new THREE.Color(0xd2b08e);
  const dark = new THREE.Color(0x5a3a2c);
  const damp = new THREE.Color(0x7a4632);
  const ash = new THREE.Color(0x3a3330);
  const fibre = new THREE.Color(0xc4ad84);
  const mossy = new THREE.Color(0x8a7a52);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    let y = h(x, z);
    c.copy(earth);
    const n = noise2(x * 0.7, z * 0.7, 11);
    const fine = noise2(x * 4.1, z * 4.1, 12);
    c.lerp(red, n * 0.5);
    // broad patches of yellower, sandier earth, and fine mottling everywhere
    c.lerp(ochre, smooth(0.55, 0.85, noise2(x * 0.22 + 4, z * 0.22, 13)) * 0.35);
    c.multiplyScalar(0.9 + fine * 0.2);
    // the field: furrowed benches, raw red earth on the risers
    const w = fieldWeight(x, z);
    if (w > 0) {
      const { t } = bench(x);
      const riser = smooth(0.7, 0.82, t) * smooth(1.0, 0.92, t);
      c.lerp(red, riser * w * 0.6);
      c.lerp(dark, w * 0.18 * (0.5 + 0.5 * Math.sin(z * 9 + x)));
      // dry weeds greying the bench lips
      c.lerp(mossy, w * smooth(0.0, 0.2, t) * smooth(0.45, 0.25, t) * 0.25 * noise2(x * 2, z * 2, 14));
    }
    // the trodden yard, the track and its two ruts, the footpaths
    const yard = 1 - w;
    c.lerp(dust, yard * 0.28 * smooth(0.3, 1, noise2(x * 0.35, z * 0.35, 4)));
    const pd = pathDist(x, z);
    c.lerp(dust, smooth(0.95, 0.35, pd + (n - 0.5) * 0.3) * 0.6);
    c.lerp(pale, smooth(0.5, 0.15, pd + (fine - 0.5) * 0.2) * 0.25);
    const ru = rut(x, z);
    c.lerp(damp, ru * 0.55);
    y -= ru * 0.035;
    const td = trailDist(x, z);
    c.lerp(dust, smooth(0.42, 0.12, td + (fine - 0.5) * 0.12) * 0.55 * yard);
    // under the shed: packed earth, darkened by years of smoke
    const sx = Math.max(S.x0 - x, 0, x - S.x1);
    const sz = Math.max(S.z0 - z, 0, z - S.z1);
    c.lerp(dark, smooth(0.6, 0, Math.hypot(sx, sz)) * 0.28);
    // ash and charcoal round the pit, a scorched ring on the ground
    const dp = Math.hypot(x - SITE.pit.x, z - SITE.pit.z);
    c.lerp(ash, smooth(2.9, 2.0, dp + (n - 0.5) * 0.6) * 0.75);
    c.lerp(ash, smooth(3.6, 2.9, dp + (fine - 0.5) * 0.5) * 0.25);
    // crushed fibre strewn round the mill and the heap
    const dm = Math.hypot(x - SITE.mill.x, z - SITE.mill.z);
    c.lerp(fibre, smooth(3.4, 2.1, dm + (n - 0.5)) * 0.55);
    const dh = Math.hypot(x - SITE.heap.x, z - SITE.heap.z);
    c.lerp(fibre, smooth(2.0, 0.8, dh + (n - 0.5)) * 0.35);
    // the damp, shaded strip along the foot of the front wall
    c.lerp(damp, smooth(0.6, 0.1, Math.abs(z - 9.1)) * 0.25 * (Math.abs(x - 4.8) > 1.1 ? 1 : 0));
    // the cart's shadow has kept a patch darker and damper
    c.lerp(damp, smooth(1.3, 0.4, Math.hypot(x - SITE.cart.x, (z - SITE.cart.z) * 0.8)) * 0.25);
    pos.setY(i, y);
    col[i * 3] = c.r;
    col[i * 3 + 1] = c.g;
    col[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  // world-projected UVs (the plane's own, scaled)
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) * 0.42, pos.getZ(i) * 0.42);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, mats.surface('soil', 0xffffff, { roughness: 1, normalScale: 1.2 }));
  m.receiveShadow = true;
  m.castShadow = true;
  return m;
}
