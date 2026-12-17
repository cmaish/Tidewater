import { M, THREE, festoon, rng } from '../../common';
import type { Flora } from './flora';
import { BAY_Z, DOOR_BAY, FLOOR, HALL } from './layout';
import { panel, type Atlas, type Region } from './paint';
import { beam, rod, type Batches } from './parts';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
type FlowerKind = 'marigold' | 'cockscomb' | 'cloud' | 'statice';

const PAINT = [0x2f7f7a, 0xc4902f, 0xc0566a, 0x2f55a0, 0x6f9a3c, 0x37a6a0, 0xc8502e, 0x7a4f9a];

/** Where the townsfolk inside work and wander. */
export const STALL_SPOTS = {
  vendorA: V(-0.95, FLOOR, -5.15),
  vendorB: V(-5.95, FLOOR, -3.05),
  shopper: V(-2.05, FLOOR, -3.6),
  porterDrop: V(-3.95, FLOOR, -1.15),
};

/** A hanging dial scale with its pan on three chains. */
function scale(B: Batches, atlas: Atlas, at: THREE.Vector3, ry: number): void {
  const dial = atlas.dial;
  rod(B.black, at, at.clone().add(V(0, -0.25, 0)), 0.008, 4);
  const c = at.clone().add(V(0, -0.4, 0));
  B.chrome.add(new THREE.CylinderGeometry(0.15, 0.15, 0.07, 20).rotateX(Math.PI / 2), M(c.x, c.y, c.z, ry));
  const face = new THREE.CircleGeometry(0.125, 20);
  const uv = face.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, dial.u0 + uv.getX(i) * (dial.u1 - dial.u0), dial.v0 + uv.getY(i) * (dial.v1 - dial.v0));
  const m = M(c.x, c.y, c.z, ry);
  B.atlas.add(face.clone().translate(0, 0, 0.037), m);
  B.atlas.add(face.clone().rotateY(Math.PI).translate(0, 0, -0.037), m);
  const pan = c.clone().add(V(0, -0.55, 0));
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2;
    rod(B.black, c.clone().add(V(0, -0.15, 0)), pan.clone().add(V(Math.cos(a) * 0.2, 0.03, Math.sin(a) * 0.2)), 0.004, 3);
  }
  B.chrome.add(new THREE.SphereGeometry(0.22, 18, 6, 0, Math.PI * 2, Math.PI * 0.62, Math.PI * 0.38), M(pan.x, pan.y + 0.18, pan.z));
}

/** An enamel sign hung on two short chains from a rail, facing along `face` (+x or -x, or ±z). */
function hangSign(B: Batches, rg: Region, top: THREE.Vector3, ry: number, w = 1.25): void {
  const h = w / rg.aspect;
  const c = top.clone().add(V(0, -0.18 - h / 2, 0));
  const m = M(c.x, c.y, c.z, ry);
  B.black.add(new THREE.BoxGeometry(w + 0.04, h + 0.04, 0.025), m);
  B.atlas.add(panel(rg, w, h), m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.0145)));
  B.atlas.add(panel(rg, w, h).rotateY(Math.PI), m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, -0.0145)));
  const dx = Math.cos(ry) * w * 0.4;
  const dz = -Math.sin(ry) * w * 0.4;
  for (const s of [-1, 1]) rod(B.black, top.clone().add(V(s * dx, 0, s * dz)), c.clone().add(V(s * dx, h / 2, s * dz)), 0.006, 3);
}

interface Tiered {
  /** Footprint: from the customers' edge (x0) to the back (x1), and along z. */
  xa: number;
  xb: number;
  za: number;
  zb: number;
  heights: number[];
  paint: number;
}

/** Stepped benches rising away from the customers; returns the top centre-line of each step. */
function tiers(B: Batches, t: Tiered): { x: number; y: number }[] {
  const n = t.heights.length;
  const out: { x: number; y: number }[] = [];
  const zc = (t.za + t.zb) / 2;
  const L = Math.abs(t.za - t.zb);
  for (let k = 0; k < n; k++) {
    const xa = t.xa + ((t.xb - t.xa) * k) / n;
    const xb = t.xa + ((t.xb - t.xa) * (k + 1)) / n;
    const y = FLOOR + t.heights[k];
    const w = Math.abs(xb - xa);
    B.wood.add(new THREE.BoxGeometry(w, t.heights[k] - 0.05, L - 0.06), M((xa + xb) / 2, FLOOR + (t.heights[k] - 0.05) / 2, zc), { uv: 2.2, color: new THREE.Color(t.paint).multiplyScalar(0.75), uvOffset: k * 0.31 });
    B.wood.add(new THREE.BoxGeometry(w + 0.03, 0.05, L), M((xa + xb) / 2, y - 0.025, zc), { uv: 2.2, color: 0x9a7a58, uvOffset: k * 0.71 });
    out.push({ x: (xa + xb) / 2, y });
  }
  return out;
}

/** Fill a tier's top with buckets of flowers (or a heap). */
function fillTier(F: Flora, x: number, y: number, za: number, zb: number, kinds: FlowerKind[], heap: boolean, h = 0.5): void {
  const r = F.r;
  const z0 = Math.min(za, zb) + 0.2;
  const z1 = Math.max(za, zb) - 0.2;
  if (heap) {
    F.heap(V(x, y, (z0 + z1) / 2), 0.2, (z1 - z0) / 2 + 0.05, 0.24, 0, kinds[0] === 'cockscomb' ? 'cockscomb' : 'marigold');
    return;
  }
  for (let z = z0; z <= z1 + 1e-3; z += 0.36 + r() * 0.06) {
    const kind = kinds[Math.floor(r() * kinds.length)];
    F.bucketOf(kind, V(x + (r() - 0.5) * 0.06, y, z), 0.95 + r() * 0.15, h * (0.85 + r() * 0.3));
  }
}

export interface Stalls {
  group: THREE.Group;
}

/**
 * The flower stalls: a low row along the sunny east wall, two islands down the middle with their backs together,
 * a taller row along the west wall; enamel signs, scales, slates, crates and baskets; the night's string bulbs
 * still burning overhead.
 */
export function buildStalls(B: Batches, F: Flora, atlas: Atlas): Stalls {
  const group = new THREE.Group();
  const r = rng(77);

  // --- East row: low tiers under the windows ---------------------------------------------------------------------
  const east: [number, number][] = [];
  for (let i = 0; i < BAY_Z.length - 1; i++) {
    if (i === DOOR_BAY) continue;
    const zf = BAY_Z[i] - (i === 0 ? 0.42 : 0.14);
    const zb = BAY_Z[i + 1] + (i === BAY_Z.length - 2 ? 0.42 : 0.14);
    east.push([zf, zb]);
  }
  east.forEach(([zf, zb], k) => {
    const paint = PAINT[k % PAINT.length];
    const steps = tiers(B, { xa: -0.45, xb: 0.8, za: zf, zb, heights: [0.32, 0.52, 0.72], paint });
    const mix: FlowerKind[][] = [
      ['marigold', 'marigold', 'cockscomb'],
      ['marigold', 'cloud', 'statice'],
      ['cockscomb', 'marigold', 'marigold'],
      ['statice', 'cloud', 'marigold'],
    ];
    steps.forEach((s, j) => fillTier(F, s.x, s.y, zf, zb, mix[k % mix.length], j === 0 && k % 2 === 0, 0.45 + j * 0.05));
    // buckets on the floor in front
    for (let z = Math.min(zf, zb) + 0.22; z < Math.max(zf, zb) - 0.15; z += 0.34) F.bucketOf(r() < 0.6 ? 'marigold' : 'cockscomb', V(-0.62, FLOOR, z), 1.15, 0.65);
  });
  // The east row's sign, on the window panel's inner face.
  {
    const zc = (BAY_Z[2] + BAY_Z[3]) / 2;
    B.black.add(new THREE.BoxGeometry(0.03, 0.36, 1.34), M(HALL.x1 - 0.05, 5.0, zc));
    B.atlas.add(panel(atlas.signs.cempoal, 1.3), M(HALL.x1 - 0.07, 5.0, zc, -Math.PI / 2));
  }

  // --- Two islands down the middle ---------------------------------------------------------------------------------
  const islands: [number, number, string, string][] = [
    [-1.55, -4.45, 'rosaura', 'talamantes'],
    [-5.6, -8.85, 'nube', 'garza'],
  ];
  islands.forEach(([za, zb, signE, signW], k) => {
    const xs = -4.0;
    const zc = (za + zb) / 2;
    const L = za - zb;
    // spine
    B.wood.add(new THREE.BoxGeometry(0.06, 1.55, L - 0.1), M(xs, FLOOR + 0.775, zc), { uv: 2.2, color: 0x6a4a32 });
    for (const side of [1, -1]) {
      const paint = PAINT[(k * 2 + (side > 0 ? 2 : 5)) % PAINT.length];
      const steps = tiers(B, { xa: xs + side * 1.3, xb: xs + side * 0.05, za, zb, heights: [0.38, 0.7, 1.02], paint });
      const kinds: FlowerKind[][] =
        k === 0 ? (side > 0 ? [['marigold'], ['marigold', 'cockscomb'], ['cloud', 'statice', 'marigold']] : [['cockscomb'], ['statice', 'marigold'], ['cloud', 'marigold']]) : side > 0 ? [['statice'], ['cloud', 'statice'], ['marigold', 'cockscomb']] : [['marigold'], ['marigold', 'cloud'], ['cockscomb', 'statice']];
      steps.forEach((s, j) => fillTier(F, s.x, s.y, za, zb, kinds[j], j === 0, 0.5 + j * 0.06));
      // frame: corner posts, top rail, and the sign
      const xo = xs + side * 1.28;
      for (const z of [za - 0.05, zb + 0.05]) B.wood.add(new THREE.BoxGeometry(0.07, 2.75, 0.07), M(xo, FLOOR + 1.375, z), { uv: 2.2, color: 0x5a3e2a });
      beam(B.wood, V(xo, FLOOR + 2.72, za - 0.05), V(xo, FLOOR + 2.72, zb + 0.05), 0.07, 0.07, { uv: 2.2, color: 0x5a3e2a });
      hangSign(B, atlas.signs[side > 0 ? signE : signW], V(xo + side * 0.04, FLOOR + 2.68, zc + (side > 0 ? 0.3 : -0.3)), side > 0 ? Math.PI / 2 : -Math.PI / 2, 1.25);
      // bunches hung upside down to dry along the rail
      for (let z = zb + 0.3; z < za - 0.25; z += 0.42) {
        if (Math.abs(z - (zc + (side > 0 ? 0.3 : -0.3))) < 0.75) continue;
        const top = V(xo, FLOOR + 2.68, z);
        rod(B.black, top, top.clone().add(V(0, -0.12, 0)), 0.005, 3);
        F.bunch(r() < 0.7 ? 'marigold' : 'statice', top.clone().add(V(0, -0.12, 0)), 0.32, 0.11, V(0, -1, 0), 6);
      }
      // a crate or two and a basket on the floor at the aisle end
      if (k === 0 && side > 0) {
        F.basket(V(xs + side * 1.55, FLOOR, za - 0.2), 1.1, r() * 3);
        F.bunch('marigold', V(xs + side * 1.55, FLOOR + 0.12, za - 0.2), 0.12, 0.2, V(0, 1, 0), 16);
      }
    }
    beam(B.wood, V(xs + 1.28, FLOOR + 2.72, zc), V(xs - 1.28, FLOOR + 2.72, zc), 0.06, 0.06, { uv: 2.2, color: 0x5a3e2a });
    // a scale on each island
    scale(B, atlas, V(xs + (k === 0 ? 1.2 : -1.2), FLOOR + 2.68, zb + 0.55), k === 0 ? Math.PI / 2 : -Math.PI / 2);
    // big heaps on tarps at the aisle-facing ends
    const hz = k === 0 ? za + 0.05 : zb - 0.05;
    const tz = hz + (k === 0 ? 0.32 : -0.25);
    B.cloth.add(new THREE.PlaneGeometry(1.2, 0.62).rotateX(-Math.PI / 2), M(xs, FLOOR + 0.006, tz), { color: 0x8a7a5a });
    F.heap(V(xs, FLOOR, tz), 0.5, 0.26, 0.32, 0, 'marigold', 0.9);
  });
  // a price slate leaning on island A, facing the front
  B.atlas.add(panel(atlas.slates[0], 0.55), M(-2.55, FLOOR + 0.36, -1.45, 0, -0.25));
  B.wood.add(new THREE.BoxGeometry(0.58, 0.04, 0.03), M(-2.55, FLOOR + 0.02, -1.4), { color: 0x6b4a2c });

  // --- West row: taller stalls against the wall ---------------------------------------------------------------------
  const west: [number, number][] = [
    [-1.3, -3.75],
    [-3.85, -6.35],
    [-6.45, -9.0],
  ];
  west.forEach(([za, zb], k) => {
    const paint = PAINT[(k + 4) % PAINT.length];
    const steps = tiers(B, { xa: -7.5, xb: -8.82, za, zb, heights: [0.4, 0.78, 1.15], paint });
    const table: FlowerKind[][][] = [
      [['marigold'], ['marigold', 'cockscomb'], ['cloud', 'cockscomb']],
      [['cloud'], ['statice', 'cloud'], ['marigold', 'statice']],
      [['marigold'], ['cockscomb', 'marigold'], ['statice', 'cloud']],
    ];
    const kinds = table[k];
    steps.forEach((s, j) => fillTier(F, s.x, s.y, za, zb, kinds[j], j === 0 && k !== 1, 0.55 + j * 0.05));
    const xo = -7.52;
    for (const z of [za - 0.05, zb + 0.05]) B.wood.add(new THREE.BoxGeometry(0.07, 2.85, 0.07), M(xo, FLOOR + 1.425, z), { uv: 2.2, color: 0x5a3e2a });
    beam(B.wood, V(xo, FLOOR + 2.82, za - 0.05), V(xo, FLOOR + 2.82, zb + 0.05), 0.07, 0.07, { uv: 2.2, color: 0x5a3e2a });
    for (const z of [za - 0.05, zb + 0.05]) beam(B.wood, V(xo, FLOOR + 2.82, z), V(HALL.x0 + 0.16, FLOOR + 2.82, z), 0.06, 0.06, { uv: 2.2, color: 0x5a3e2a });
    if (k === 1) hangSign(B, atlas.signs.rocio, V(xo + 0.04, FLOOR + 2.78, (za + zb) / 2), Math.PI / 2, 1.3);
    if (k === 0) scale(B, atlas, V(xo, FLOOR + 2.78, zb + 0.5), Math.PI / 2);
    if (k === 2) B.atlas.add(panel(atlas.slates[1], 0.6), M(xo + 0.02, FLOOR + 2.3, (za + zb) / 2, Math.PI / 2));
    for (let z = zb + 0.35; z < za - 0.3; z += 0.45) {
      if (k === 1 && Math.abs(z - (za + zb) / 2) < 0.8) continue;
      const top = V(xo, FLOOR + 2.78, z);
      F.bunch(r() < 0.6 ? 'marigold' : 'cockscomb', top.clone().add(V(0, -0.1, 0)), 0.3, 0.1, V(0, -1, 0), 6);
    }
    // buckets on the floor in front
    for (let z = zb + 0.25; z < za - 0.2; z += 0.38) if (r() < 0.75) F.bucketOf(r() < 0.5 ? 'marigold' : r() < 0.5 ? 'cloud' : 'statice', V(-7.25, FLOOR, z), 1.15, 0.6);
  });

  // --- Crates, baskets, wrapped bunches about the floor ---------------------------------------------------------
  const crate = (x: number, y: number, z: number, ry: number, tint = 0xa07a52) => {
    const m = M(x, y, z, ry);
    for (const s of [-1, 1]) {
      B.wood.add(new THREE.BoxGeometry(0.6, 0.06, 0.02).translate(0, 0.06, s * 0.2), m, { color: tint });
      B.wood.add(new THREE.BoxGeometry(0.6, 0.06, 0.02).translate(0, 0.2, s * 0.2), m, { color: tint });
      B.wood.add(new THREE.BoxGeometry(0.02, 0.06, 0.4).translate(s * 0.3, 0.06, 0), m, { color: tint });
      B.wood.add(new THREE.BoxGeometry(0.02, 0.06, 0.4).translate(s * 0.3, 0.2, 0), m, { color: tint });
      for (const t of [-1, 1]) B.wood.add(new THREE.BoxGeometry(0.04, 0.28, 0.04).translate(s * 0.28, 0.14, t * 0.18), m, { color: 0x7a5a3a });
    }
    B.wood.add(new THREE.BoxGeometry(0.58, 0.02, 0.38).translate(0, 0.02, 0), m, { color: tint });
  };
  crate(-8.45, FLOOR, -0.95, 0.1);
  crate(-8.45, FLOOR + 0.29, -0.95, -0.15);
  crate(-6.45, FLOOR, -9.0, 0.3);
  F.basket(V(-6.9, FLOOR, -1.3), 1.0, 0.4);
  F.bunch('cloud', V(-6.9, FLOOR + 0.1, -1.3), 0.14, 0.22, V(0, 1, 0), 7);

  // --- String bulbs, still burning from the night ------------------------------------------------------------------
  for (let i = 1; i < BAY_Z.length - 1; i++) festoon(V(HALL.x1 - 0.15, 4.85, BAY_Z[i]), V(HALL.x0 + 0.15, 4.85, BAY_Z[i]), 0.6, B.wire, B.bulbs, 0.42);
  for (const x of [-1.55, -6.45]) festoon(V(x, 5.0, HALL.z1 - 0.1), V(x, 5.0, HALL.z0 + 0.2), 0.45, B.wire, B.bulbs, 0.4);

  return { group };
}
