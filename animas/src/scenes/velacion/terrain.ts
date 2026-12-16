import { THREE, Batch, M, boxUp, clamp, fbm2, smooth, type Materials } from '../../common';
import { weather } from './weather';

/**
 * The hillside: a street along the front, a low boundary wall, then four terraces climbing away from the viewer,
 * held up by curving stone retaining walls, with a stair through each wall and flagstones between them.
 */

/** The street outside the front wall. */
export const STREET_Y = 0.6;
/** The front boundary wall's line. */
export const FRONT_Z = 8.7;
/** Each terrace's height at its front edge. */
export const LEVEL = [0.85, 2.05, 3.25, 4.45];
const WALL_BASE = [4.2, -0.9, -5.4];
const WALL_AMP = [0.35, 0.42, 0.3];
const WALL_F = [0.21, 0.17, 0.24];
const WALL_PH = [0.4, 2.1, 4.0];
/** Where each retaining wall's stair is (x). */
export const STAIR_X = [-0.8, 1.3, -0.4];
export const STAIR_W = 1.25;
const TREAD = 0.27;
/** Half the retaining walls' thickness. */
export const WALL_T = 0.2;

/** The line of retaining wall i (0 is the lowest) at x. */
export function wallZ(i: number, x: number): number {
  return WALL_BASE[i] + WALL_AMP[i] * Math.sin(x * WALL_F[i] + WALL_PH[i]);
}

/** Which terrace (x, z) is on: 0 at the front, 3 at the top. */
export function terraceOf(x: number, z: number): number {
  if (z >= wallZ(0, x)) return 0;
  if (z >= wallZ(1, x)) return 1;
  if (z >= wallZ(2, x)) return 2;
  return 3;
}

/** The ground's height: flat-ish terraces, each rising a little toward the back, a little lumpy. */
export function ground(x: number, z: number): number {
  // under the street's gravel (which lies on top, at STREET_Y)
  if (z > FRONT_Z) return STREET_Y - 0.05;
  const i = terraceOf(x, z);
  const front = i === 0 ? FRONT_Z : wallZ(i - 1, x);
  return LEVEL[i] + (front - z) * 0.035 + fbm2(x * 0.35 + 3, z * 0.35, 3, 11) * 0.12;
}

/** Height of the front wall's coping top at x (the gate's pillars aside). */
export const frontTop = (_x: number) => 0.4 + 1.32 - 0.2 + 0.07;

/** Height of the terrace at the back of wall i (its top, before the coping). */
export const wallTop = (i: number, x: number) => ground(x, wallZ(i, x) - WALL_T - 0.05);

/** A stair through wall i: where it starts on the terrace below, its steps, and where it lands. */
export interface Stair {
  x: number;
  /** Front of the bottom step (on the lower terrace) and the landing at the top (on the upper). */
  bottom: THREE.Vector3;
  top: THREE.Vector3;
  steps: number;
  run: number;
}

export function stair(i: number): Stair {
  const x = STAIR_X[i];
  const zw = wallZ(i, x);
  const topY = wallTop(i, x);
  // first guess at the run, then the lower ground where it ends
  let run = 2;
  let lowY = ground(x, zw + WALL_T + run);
  const steps = Math.max(3, Math.round((topY - lowY) / 0.17));
  run = (steps - 1) * TREAD;
  lowY = ground(x, zw + WALL_T + run + 0.1);
  return { x, bottom: new THREE.Vector3(x, lowY, zw + WALL_T + run), top: new THREE.Vector3(x, topY, zw - WALL_T - 0.1), steps, run };
}

/** The main path, terrace by terrace: gate, stair, stair, stair, chapel door. */
export function pathLines(): THREE.Vector3[][] {
  const s = [0, 1, 2].map(stair);
  const P = (x: number, z: number) => new THREE.Vector3(x, ground(x, z), z);
  return [
    [P(0, FRONT_Z - 0.3), P(0.35, 7.7), P(-0.35, 6.9), P(s[0].x, s[0].bottom.z + 0.35)],
    [P(s[0].x, s[0].top.z - 0.2), P(-0.5, 2.9), P(0.9, 2.2), P(s[1].x, s[1].bottom.z + 0.35)],
    [P(s[1].x, s[1].top.z - 0.2), P(1.0, -2.0), P(0.1, -2.7), P(s[2].x, s[2].bottom.z + 0.35)],
    [P(s[2].x, s[2].top.z - 0.2), P(-0.4, -6.35)],
  ];
}

/** Distance in plan from (x, z) to a polyline. */
export function distToLine(x: number, z: number, line: THREE.Vector3[]): number {
  let best = 1e9;
  for (let i = 0; i < line.length - 1; i++) {
    const a = line[i];
    const b = line[i + 1];
    const ex = b.x - a.x;
    const ez = b.z - a.z;
    const t = clamp(((x - a.x) * ex + (z - a.z) * ez) / (ex * ex + ez * ez), 0, 1);
    const dx = a.x + ex * t - x;
    const dz = a.z + ez * t - z;
    best = Math.min(best, Math.hypot(dx, dz));
  }
  return best;
}

/** The earth walk across each terrace, in front of its row of graves (z of its middle at x). */
export function walkZ(t: number, x: number): number {
  if (t === 0) return 7.45 + Math.sin(x * 0.3) * 0.15;
  if (t === 1) return 2.75 + Math.sin(x * 0.25 + 1) * 0.2;
  if (t === 2) return -2.0 + Math.sin(x * 0.28 + 2) * 0.18;
  return -6.0;
}

export interface Terrain {
  group: THREE.Group;
  pickables: THREE.Object3D[];
  /** The soil batch (graves' mounds go in it too) and the stone batch (walls, steps, flags, pillars). */
  soil: Batch;
  stone: Batch;
  lines: THREE.Vector3[][];
  stairs: Stair[];
  /** Builds the soil and stone meshes (call after everything is added). */
  finish(): void;
}

export function buildTerrain(mats: Materials, r: () => number): Terrain {
  const group = new THREE.Group();
  const pickables: THREE.Object3D[] = [];
  const soil = new Batch();
  const stone = new Batch();
  const lines = pathLines();
  const stairs = [0, 1, 2].map(stair);

  // --- The ground: one heightfield, its colour from damp, paths and worn grass ---------------------------------------
  const N = 128;
  const g = new THREE.PlaneGeometry(20, 20, N, N).rotateX(-Math.PI / 2);
  const pos = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) pos.setY(i, ground(pos.getX(i), pos.getZ(i)));
  g.computeVertexNormals();
  const dry = new THREE.Color(0x8a7458);
  const damp = new THREE.Color(0x4a3e32);
  const green = new THREE.Color(0x4e5636);
  const worn = new THREE.Color(0x9c8a6e);
  const tmp = new THREE.Color();
  soil.add(g, null, {
    uv: 0.9,
    shade: (p, _n, c) => {
      const t = terraceOf(p.x, p.z);
      const grassy = smooth(0.0, 0.2, fbm2(p.x * 0.5, p.z * 0.5, 4, 5) + 0.05);
      c.copy(dry).lerp(green, grassy * 0.55);
      // damp at the foot of each wall
      const back = t < 3 ? p.z - wallZ(t, p.x) : 9;
      c.lerp(damp, (1 - smooth(0.2, 1.2, back)) * 0.6);
      // paths worn pale
      let path = 1e9;
      for (const l of lines) path = Math.min(path, distToLine(p.x, p.z, l));
      const walk = t < 3 ? Math.abs(p.z - walkZ(t, p.x)) : 9;
      const w = Math.max(1 - smooth(0.4, 0.8, path), 1 - smooth(0.35, 0.65, walk));
      c.lerp(worn, w * 0.7);
      if (p.z > FRONT_Z) c.set(0x5a5550);
      c.multiplyScalar(0.92 + fbm2(p.x * 3, p.z * 3, 2, 9) * 0.5);
    },
  });

  // --- Retaining walls: dressed stone along the curve, a gap for each stair, a coping on top -------------------------
  const stoneShade = (base: number) => (p: THREE.Vector3, _n: THREE.Vector3, c: THREE.Color) => {
    c.set(base);
    c.multiplyScalar(0.85 + fbm2(p.x * 1.7, p.y * 1.7 + p.z, 3, 21) * 0.6);
    // green-black damp low down
    const low = 1 - smooth(0, 0.7, p.y - ground(p.x, p.z + 0.4));
    c.lerp(tmp.set(0x2e3424), low * 0.35);
  };
  for (let i = 0; i < 3; i++) {
    const s = stairs[i];
    const step = 0.5;
    for (let x = -10; x < 10 - 1e-6; x += step) {
      const x1 = Math.min(10, x + step);
      const xm = (x + x1) / 2;
      if (Math.abs(xm - s.x) < STAIR_W / 2 + 0.05) continue;
      const za = wallZ(i, x);
      const zb = wallZ(i, x1);
      const len = Math.hypot(x1 - x, zb - za) + 0.02;
      const ang = -Math.atan2(zb - za, x1 - x);
      const zm = (za + zb) / 2;
      const top = wallTop(i, xm) + 0.06;
      const bot = Math.min(ground(xm, zm + WALL_T + 0.05), ground(xm, zm + 0.6)) - 0.25;
      stone.add(boxUp(len, top - bot, WALL_T * 2), M(xm, bot, zm, ang), { uv: 1.1, uvOffset: i * 3.1, shade: stoneShade(0x8c8172) });
      stone.add(boxUp(len, 0.08, WALL_T * 2 + 0.1), M(xm, top, zm, ang), { uv: 1.6, shade: stoneShade(0xa49a8a) });
    }
    // The stair: steps of dressed stone, cheek walls each side, a landing through the wall.
    const rise = (s.top.y - s.bottom.y) / s.steps;
    const zw = wallZ(i, s.x);
    for (let k = 0; k < s.steps; k++) {
      const zf = s.bottom.z - k * TREAD;
      const y = s.bottom.y + rise * (k + 1);
      const depth = k === s.steps - 1 ? zf - (zw - WALL_T - 0.15) : TREAD + 0.02;
      const bot = s.bottom.y - 0.3;
      stone.add(wornStep(STAIR_W, y - bot, depth, 0.018 + r() * 0.012), M(s.x, bot, zf - depth / 2), { uv: 1.3, shade: stoneShade(k % 2 ? 0x9a9182 : 0x958c7c) });
    }
    for (const side of [-1, 1]) {
      const cx = s.x + side * (STAIR_W / 2 + 0.12);
      const n = s.steps;
      for (let k = 0; k < n; k++) {
        const zf = s.bottom.z - k * TREAD + 0.12;
        const y = s.bottom.y + rise * (k + 1) + 0.28;
        const bot = s.bottom.y - 0.3;
        stone.add(boxUp(0.24, y - bot, TREAD + 0.02), M(cx, bot, zf - TREAD / 2 - 0.06), { uv: 1.2, shade: stoneShade(0x887d6e) });
      }
    }
  }

  // --- The front wall, plastered and limewashed, on a stone footing; the gate pillars --------------------------------
  const wallH = 1.32;
  for (const [a, b] of [
    [-10, -1.2],
    [1.2, 10],
  ]) {
    const n = Math.ceil(b - a);
    const w = (b - a) / n;
    for (let k = 0; k < n; k++) {
      const x = a + w * (k + 0.5);
      stone.add(boxUp(w + 0.01, wallH - 0.2, 0.34), M(x, 0.4, FRONT_Z), { uv: 1.1, uvOffset: x * 0.37, shade: stoneShade(0x9a9080) });
      stone.add(boxUp(w + 0.02, 0.07, 0.44), M(x, 0.4 + wallH - 0.2, FRONT_Z), { uv: 1.5, shade: stoneShade(0xb0a696) });
    }
  }
  // Gate pillars, threshold and the step down to the street.
  for (const s of [-1, 1]) {
    const px = s * 1.03;
    stone.add(boxUp(0.42, 2.0, 0.46), M(px, 0.4, FRONT_Z), { uv: 1.1, shade: stoneShade(0xa09684) });
    stone.add(boxUp(0.52, 0.08, 0.56), M(px, 2.4, FRONT_Z), { uv: 1.5, shade: stoneShade(0xb4aa98) });
    stone.add(boxUp(0.36, 0.05, 0.4), M(px, 2.48, FRONT_Z), { uv: 1.5, shade: stoneShade(0xb4aa98) });
  }
  stone.add(boxUp(1.7, 0.86 - 0.3, 0.6), M(0, 0.3, FRONT_Z - 0.05), { uv: 1.3, shade: stoneShade(0xa39886) });
  stone.add(boxUp(1.9, 0.72 - 0.3, 0.35), M(0, 0.3, FRONT_Z + 0.38), { uv: 1.3, shade: stoneShade(0x9a907e) });

  // --- Flagstones along the path ------------------------------------------------------------------------------------
  const flag = new THREE.CylinderGeometry(1, 1, 1, 7);
  for (const line of lines) {
    for (let i = 0; i < line.length - 1; i++) {
      const a = line[i];
      const b = line[i + 1];
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      const n = Math.max(1, Math.floor(len / 0.36));
      const dx = (b.x - a.x) / len;
      const dz = (b.z - a.z) / len;
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) / n;
        const cx = a.x + (b.x - a.x) * t;
        const cz = a.z + (b.z - a.z) * t;
        for (const off of [-0.27, 0.0, 0.27]) {
          if (r() < 0.12) continue;
          const x = cx - dz * off + (r() - 0.5) * 0.06;
          const z = cz + dx * off + (r() - 0.5) * 0.06;
          const y = ground(x, z);
          const sz = 0.13 + r() * 0.04;
          stone.add(flag, M(x, y + 0.01, z, r() * 6, (r() - 0.5) * 0.05, (r() - 0.5) * 0.05, sz, 0.06, sz * (0.75 + r() * 0.35)), {
            uv: 2.2,
            shade: (p, _n, c) => c.set(0x8e8576).multiplyScalar(0.8 + fbm2(p.x * 4, p.z * 4, 2, 31) * 0.6),
          });
        }
      }
    }
  }

  // --- The street: setts, and a kerb -------------------------------------------------------------------------------
  const setts = new Batch();
  setts.add(boxUp(20, 0.04, 10 - FRONT_Z - 0.17), M(0, STREET_Y - 0.04, (10 + FRONT_Z + 0.17) / 2), { uv: 1.6 });
  const street = setts.mesh(mats.surface('gravel', 0x6a6050, { roughness: 1, envMapIntensity: 0.7 }), false, true);
  group.add(street);
  pickables.push(street);

  return {
    group,
    pickables,
    soil,
    stone,
    lines,
    stairs,
    finish() {
      const s = soil.mesh(mats.surface('soil', 0x7a6a56, { roughness: 1 }), false, true);
      const st = stone.mesh(weather(mats.surface('ashlar', 0x9c968a, { roughness: 1, normalScale: 1.1 }).clone(), 'wall'), true, true);
      group.add(s, st);
      pickables.push(s, st);
    },
  };
}

/**
 * A stone step worn by a century of feet: its tread dished in the middle (most toward the front, where feet land),
 * its nosing rounded off. Base at y = 0, front at +z.
 */
export function wornStep(w: number, h: number, d: number, wear = 0.022): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d, 10, 1, 3);
  g.translate(0, h / 2, 0);
  const pos = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    let y = pos.getY(i);
    let z = pos.getZ(i);
    if (y < h - 1e-4) continue;
    const u = pos.getX(i) / (w / 2);
    const fz = (z + d / 2) / d;
    y -= wear * Math.max(0, 1 - u * u) * (0.35 + 0.65 * fz);
    if (z > d / 2 - 1e-4) {
      y -= 0.012;
      z -= 0.012;
    }
    pos.setY(i, y);
    pos.setZ(i, z);
  }
  g.computeVertexNormals();
  return g;
}
