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
  mill: new THREE.Vector3(6.0, 0, 3.9),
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
flats.push({ x0: SITE.mill.x - 2.2, x1: SITE.mill.x + 2.2, z0: SITE.mill.z - 2.2, z1: SITE.mill.z + 2.2, y: MILL_Y, soft: 1.8 });
export const PIT_Y = raw(SITE.pit.x, SITE.pit.z) - 0.04;
flats.push({ x0: SITE.pit.x - 1.0, x1: SITE.pit.x + 1.0, z0: SITE.pit.z - 1.0, z1: SITE.pit.z + 1.0, y: PIT_Y, soft: 2.2 });
SITE.pit.y = PIT_Y;
SITE.mill.y = MILL_Y;
SITE.heap.y = h(SITE.heap.x, SITE.heap.z);
SITE.tree.y = h(SITE.tree.x, SITE.tree.z);

/** The track: in from the gap in the wall at the front right, up past the pit to the shed. */
export const PATH: [number, number][] = [
  [4.9, 10.4],
  [4.2, 8.2],
  [3.1, 5.6],
  [2.6, 3.0],
  [2.4, 0.2],
  [1.9, -2.2],
  [1.5, -3.2],
];

/** Distance from (x, z) to the track. */
export function pathDist(x: number, z: number): number {
  let d = 1e9;
  for (let i = 0; i < PATH.length - 1; i++) {
    const [ax, az] = PATH[i];
    const [bx, bz] = PATH[i + 1];
    const vx = bx - ax;
    const vz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz)));
    d = Math.min(d, Math.hypot(x - ax - vx * t, z - az - vz * t));
  }
  return d;
}

/** The ground: one heightfield of red earth, tinted where it's trodden, burnt, ploughed or strewn with fibre. */
export function buildTerrain(mats: Materials): THREE.Mesh {
  const N = 150;
  const g = new THREE.PlaneGeometry(20, 20, N, N).rotateX(-Math.PI / 2);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const col = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  const earth = new THREE.Color(0xb27452);
  const red = new THREE.Color(0xb05a3c);
  const dust = new THREE.Color(0xc39a78);
  const dark = new THREE.Color(0x5a3a2c);
  const ash = new THREE.Color(0x3a3330);
  const fibre = new THREE.Color(0xc4ad84);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = h(x, z);
    pos.setY(i, y);
    c.copy(earth);
    const n = noise2(x * 0.7, z * 0.7, 11);
    c.lerp(red, n * 0.5);
    // the field: furrowed benches, raw red earth on the risers
    const w = fieldWeight(x, z);
    if (w > 0) {
      const { t } = bench(x);
      const riser = smooth(0.7, 0.82, t) * smooth(1.0, 0.92, t);
      c.lerp(red, riser * w * 0.6);
      c.lerp(dark, w * 0.18 * (0.5 + 0.5 * Math.sin(z * 9 + x)));
    }
    // the trodden yard, the track
    const yard = 1 - w;
    c.lerp(dust, yard * 0.28 * smooth(0.3, 1, noise2(x * 0.35, z * 0.35, 4)));
    const pd = pathDist(x, z);
    c.lerp(dust, smooth(0.9, 0.35, pd + (n - 0.5) * 0.3) * 0.6);
    // under the shed: packed earth, darkened by years of smoke
    const sx = Math.max(S.x0 - x, 0, x - S.x1);
    const sz = Math.max(S.z0 - z, 0, z - S.z1);
    c.lerp(dark, smooth(0.6, 0, Math.hypot(sx, sz)) * 0.28);
    // ash and charcoal round the pit
    const dp = Math.hypot(x - SITE.pit.x, z - SITE.pit.z);
    c.lerp(ash, smooth(2.9, 2.0, dp + (n - 0.5) * 0.6) * 0.75);
    // crushed fibre strewn round the mill and the heap
    const dm = Math.hypot(x - SITE.mill.x, z - SITE.mill.z);
    c.lerp(fibre, smooth(3.6, 2.3, dm + (n - 0.5)) * 0.55);
    const dh = Math.hypot(x - SITE.heap.x, z - SITE.heap.z);
    c.lerp(fibre, smooth(2.0, 0.8, dh + (n - 0.5)) * 0.35);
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
