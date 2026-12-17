import * as THREE from 'three';
import { Batch, M, catenary, clamp, noise2, smooth, tubeAlong } from '../../../animas/src/kit';
import type { Materials } from '../../../animas/src/materials';
import { LAYER_FX, type SharedUniforms } from '../../../animas/src/pipeline';
import type { Halos } from '../../../animas/src/common/atmo';
import type { Rig } from '../../../animas/src/world/lights';
import { rng } from '../../../animas/src/textures';
import { flagTexture, normalFromHeight, plankTexture, ragTexture, sailTexture, sternTexture, type FlagKind } from './paint';
import { anchorParts, cannonParts, lamp, lanternParts } from './props';
import { Merge, rod, waving } from './util';

/**
 * Ships and boats, built from a lofted hull: a sloop, a brig, a galleon, a jolly boat and a dugout canoe. Each has
 * its planking painted in bands (bottom, boot-top, wales, topsides, a stripe along the gunports), a deck, bulwarks
 * and a rail; gunports with guns run out; a stern with the cabin windows and the ship's name; masts, tops, yards,
 * bowsprit; sails set (bellying and breathing in the wind) or furled; standing and running rigging with ratlines;
 * original flags; stern lanterns; anchors at the catheads. `wreck` breaks it (holed, ribs showing, masts snapped,
 * rags of sail); `planked` < 1 shows it half-built on the slip, frames standing.
 *
 * Local frame: origin on the waterline amidships, bow toward +x, up +y, port side +z.
 */

export type ShipKind = 'sloop' | 'brig' | 'galleon' | 'jolly' | 'canoe';
export type SailState = 'set' | 'furled' | 'bare';

export interface ShipOptions {
  kind: ShipKind;
  /** On the stern board. */
  name?: string;
  /** Topsides, the band along the gunports, the bottom (below the waterline), and the rails and carving. */
  hull?: THREE.ColorRepresentation;
  stripe?: THREE.ColorRepresentation;
  bottom?: THREE.ColorRepresentation;
  trim?: THREE.ColorRepresentation;
  /** 'set' (bellied, breathing), 'furled' on the yards (default), or 'bare' (yards only). */
  sails?: SailState;
  sailColor?: THREE.ColorRepresentation;
  /** At the main masthead (default 'pirate'; null for none), at the stern staff (default none), the fore pennant. */
  flag?: FlagKind | null;
  ensign?: FlagKind | null;
  pennant?: boolean;
  /** Stern windows and lanterns lit (call ship.light(rig, halos) for the light itself). */
  lit?: boolean;
  /** Gunports open with the guns run out (default true for brig and galleon, false for the sloop). */
  guns?: boolean;
  wreck?: boolean;
  /** Fraction of the planking on, from the keel up (default 1); below 1 the frames show, as on the slip. */
  planked?: number;
  /** Masts, rigging and sails (default true for sloop, brig, galleon; false if planked < 1). */
  masts?: boolean;
  /** Rides the swell (default true unless a wreck or half-built). */
  float?: boolean;
  /** Roll in radians: positive lays her over toward -z (masts lean to -z, the +z side and keel lift toward +z). */
  heel?: number;
  /** Weed and barnacles on the bottom (0 clean … 1 foul; a wreck defaults to 1). */
  fouled?: number;
  /** Boats: oars 'shipped' (lying in the boat, the default), 'out' (as if rowing), or 'none'. */
  oars?: 'shipped' | 'out' | 'none';
  seed?: number;
}

export interface Ship {
  /** Place this. Origin on the waterline amidships, bow toward +x. */
  group: THREE.Group;
  /** Everything on the ship, rocking on the swell inside `group`. */
  body: THREE.Group;
  kind: ShipKind;
  length: number;
  /** Full beam. */
  beam: number;
  /** Keel below the waterline (amidships). */
  draft: number;
  /** Height of the main deck (in a boat: the bottom boards) at local x. */
  deckY(x: number): number;
  /** Half-breadth of the hull at local x and height y (0 off the ends). */
  halfBeam(x: number, y: number): number;
  /** Lantern centres, in body space. */
  lanterns: THREE.Vector3[];
  /** Masthead points (body space), for gulls or a lookout. */
  mastheads: THREE.Vector3[];
  pickables: THREE.Mesh[];
  /** Light the lanterns (after the ship is placed): a point light each in the rig, with halos if given. */
  light(rig: Rig, halos?: Halos, o?: { intensity?: number; shadow?: boolean }): THREE.PointLight[];
  update(t: number): void;
}

interface Spec {
  L: number;
  B: number;
  D: number;
  H: number;
  sheer: number;
  bulwark: number;
  transom: number;
  uMax: number;
  rakeBow: number;
  rakeStern: number;
  run: number;
  tumble: number;
  full: number;
  castleS: number;
  castleF: number;
  open: boolean;
  double: boolean;
  keel: number;
  thick: number;
}

const SPEC: Record<ShipKind, Spec> = {
  sloop: { L: 9, B: 1.45, D: 1.15, H: 1.5, sheer: 0.35, bulwark: 0.7, transom: 0.62, uMax: 0.47, rakeBow: 1.0, rakeStern: 0.35, run: 0.7, tumble: 0.05, full: 3.0, castleS: 0, castleF: 0, open: false, double: false, keel: 0.14, thick: 0.08 },
  brig: { L: 13, B: 2.0, D: 1.7, H: 2.15, sheer: 0.45, bulwark: 0.95, transom: 0.66, uMax: 0.45, rakeBow: 1.5, rakeStern: 0.5, run: 1.1, tumble: 0.1, full: 3.2, castleS: 0, castleF: 0, open: false, double: false, keel: 0.2, thick: 0.1 },
  galleon: { L: 16, B: 2.5, D: 2.0, H: 2.5, sheer: 0.3, bulwark: 1.0, transom: 0.72, uMax: 0.45, rakeBow: 2.0, rakeStern: 0.6, run: 1.4, tumble: 0.2, full: 3.4, castleS: 2.0, castleF: 1.1, open: false, double: false, keel: 0.22, thick: 0.12 },
  jolly: { L: 4.2, B: 0.8, D: 0.32, H: 0.42, sheer: 0.12, bulwark: 0, transom: 0.55, uMax: 0.42, rakeBow: 0.3, rakeStern: 0.12, run: 0.1, tumble: 0, full: 2.2, castleS: 0, castleF: 0, open: true, double: false, keel: 0.06, thick: 0.035 },
  canoe: { L: 4.6, B: 0.38, D: 0.22, H: 0.24, sheer: 0.12, bulwark: 0, transom: 0, uMax: 0.5, rakeBow: 0.3, rakeStern: 0.3, run: 0, tumble: 0.06, full: 2.0, castleS: 0, castleF: 0, open: true, double: true, keel: 0, thick: 0.05 },
};

interface MastSpec {
  u: number;
  h: number;
  /** Square yards (0 for none), a gaff-and-boom sail aft of it, a lateen yard. */
  yards: number;
  gaff?: number;
  lateen?: boolean;
}

const RIGS: Record<ShipKind, { masts: MastSpec[]; bowsprit: number; jibs: number }> = {
  sloop: { masts: [{ u: 0.63, h: 9, yards: 0, gaff: 0.58 }], bowsprit: 3.8, jibs: 2 },
  brig: { masts: [{ u: 0.74, h: 10.5, yards: 3 }, { u: 0.42, h: 11.5, yards: 3, gaff: 0.3 }], bowsprit: 4.4, jibs: 2 },
  galleon: { masts: [{ u: 0.8, h: 10.5, yards: 2 }, { u: 0.52, h: 13, yards: 2 }, { u: 0.22, h: 8, yards: 0, lateen: true }], bowsprit: 5, jibs: 1 },
  jolly: { masts: [], bowsprit: 0, jibs: 0 },
  canoe: { masts: [], bowsprit: 0, jibs: 0 },
};

let hullTex: { map: THREE.CanvasTexture; normal: THREE.CanvasTexture } | null = null;
function hullTextures() {
  if (!hullTex) {
    const map = plankTexture(5);
    hullTex = { map, normal: normalFromHeight(map.image as HTMLCanvasElement, 3) };
  }
  return hullTex;
}
const flagTex = new Map<FlagKind, THREE.CanvasTexture>();
const flagT = (k: FlagKind) => {
  if (!flagTex.has(k)) flagTex.set(k, flagTexture(k));
  return flagTex.get(k)!;
};

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

export function buildShip(ctx: { mats: Materials; shared: SharedUniforms }, o: ShipOptions): Ship {
  const { mats, shared } = ctx;
  const kind = o.kind;
  const S = SPEC[kind];
  const seed = o.seed ?? kind.length * 7 + 3;
  const r = rng(seed);
  const wreck = !!o.wreck;
  const planked = clamp(o.planked ?? 1, 0, 1);
  const building = planked < 1;
  const boat = S.open;
  const sails: SailState = wreck ? 'bare' : o.sails ?? 'furled';
  const hasMasts = !boat && (o.masts ?? !building);
  const guns = !boat && !building && (o.guns ?? (kind === 'brig' || kind === 'galleon'));
  const fouled = o.fouled ?? (wreck ? 1 : 0.15);
  const L = S.L;

  // --- Hull shape --------------------------------------------------------------------------------------------------
  const Hbase = (u: number) => S.H + S.sheer * (2 * u - 1) ** 2;
  const Hu = (u: number) => Hbase(u) + S.castleS * smooth(0.3, 0.24, u) + S.castleF * smooth(0.8, 0.86, u);
  const Du = (u: number) => {
    let d = S.D * (1 - 0.9 * smooth(0.7, 1.0, u) ** 1.3);
    if (S.double) d *= 1 - 0.9 * smooth(0.3, 0, u) ** 1.3;
    else d *= 1 + 0.08 * (1 - u);
    return d;
  };
  const plan = (u: number) => {
    if (u > S.uMax) {
      const t = (u - S.uMax) / (1 - S.uMax);
      return S.B * Math.pow(Math.max(0, 1 - t * t), 0.62);
    }
    const t = (S.uMax - u) / S.uMax;
    return S.double ? S.B * Math.pow(Math.max(0, 1 - t * t), 0.62) : S.B * (1 + (S.transom - 1) * t * t);
  };
  const kU = (u: number) => 1.25 + (S.full - 1.25) * Math.pow(Math.sin(Math.PI * clamp(u, 0, 1)), 0.7);
  const sec = (u: number, hn: number) => {
    const hw = Du(u) / (Hu(u) + Du(u));
    const hw2 = hw + 0.2 * (1 - hw);
    if (hn < hw2) return 1 - Math.pow(1 - clamp(hn / hw2, 0, 1), kU(u));
    const t = (hn - hw2) / (1 - hw2);
    return 1 - S.tumble * t * t;
  };
  const bowF = (u: number) => smooth(0.6, 1, u) ** 2;
  const sternF = (u: number) => smooth(0.4, 0, u) ** 2;
  const X = (u: number, hn: number) =>
    (u - 0.5) * L + S.rakeBow * bowF(u) * Math.pow(hn, 1.2) - (S.double ? S.rakeBow * sternF(u) * Math.pow(hn, 1.2) : S.rakeStern * sternF(u) * hn - S.run * sternF(u) * (1 - hn) ** 2);
  const Y = (u: number, hn: number) => -Du(u) + hn * (Hu(u) + Du(u));
  const hnOf = (u: number, y: number) => (y + Du(u)) / (Hu(u) + Du(u));
  /** A point on the hull's outer skin: station u (stern 0 … bow 1), height fraction hn (keel 0 … sheer 1). */
  const P = (u: number, hn: number, side: number, inset = 0) => V(X(u, hn), Y(u, hn), side * Math.max(0, plan(u) * sec(u, hn) - inset));
  const deckU = (u: number) => (boat ? -Du(u) + 0.1 : Hbase(u) - S.bulwark);
  const uOfX = (x: number) => clamp(x / L + 0.5, 0, 1);
  const hb = (u: number, y: number) => plan(u) * sec(u, clamp(hnOf(u, y), 0, 1));
  const normalAt = (u: number, hn: number, side: number) => {
    const a = P(u - 0.005, hn, side);
    const b = P(u + 0.005, hn, side);
    const c = P(u, hn - 0.01, side);
    const d = P(u, hn + 0.01, side);
    const n = b.sub(a).cross(d.sub(c));
    if (side < 0) n.negate();
    const l = n.length();
    return l > 1e-6 ? n.multiplyScalar(1 / l) : V(0, 0, side);
  };

  // --- Colours -----------------------------------------------------------------------------------------------------
  const hullC = new THREE.Color(o.hull ?? (boat ? (kind === 'canoe' ? 0x6a4a2e : 0xe8e0d0) : 0x2a2420));
  const stripeC = new THREE.Color(o.stripe ?? (boat ? 0x2a5a7a : kind === 'galleon' ? 0x8a2a1e : 0xb08a3a));
  const bottomC = new THREE.Color(o.bottom ?? (kind === 'canoe' ? 0x5a3e26 : boat ? 0x8a3a2a : kind === 'galleon' ? 0xa0623a : 0xd8ceb4));
  const trimC = new THREE.Color(o.trim ?? (kind === 'galleon' ? 0xc8a04a : 0x8a6a44));
  const weed = new THREE.Color(0x3a4a2a);
  const age = (c: THREE.Color) => (wreck ? c.lerp(new THREE.Color(0x6a6660), 0.45).multiplyScalar(0.75) : c);
  [hullC, stripeC, bottomC, trimC].forEach(age);
  const waleYs = (u: number) => (boat ? [] : kind === 'galleon' ? [deckU(u) - 0.25, deckU(u) - 1.35] : [deckU(u) - 0.25]);
  const portBand = (u: number): [number, number][] => {
    if (boat) return [];
    const d = deckU(u);
    const bands: [number, number][] = [[d + 0.18, d + 0.18 + (kind === 'sloop' ? 0.36 : 0.44)]];
    if (kind === 'galleon') bands.push([d - 1.08, d - 0.62]);
    return bands;
  };
  const colourAt = (u: number, p: THREE.Vector3, c: THREE.Color) => {
    const y = p.y;
    const n = noise2(p.x * 1.3, p.y * 2.1 + p.z, seed);
    if (y < 0.0) {
      c.copy(bottomC);
      const f = fouled * smooth(0.0, -0.5, y) * smooth(0.35, 0.65, noise2(p.x * 0.9, p.y * 3, seed + 4));
      c.lerp(weed, f * 0.8);
    } else if (y < (boat ? 0.04 : 0.1)) c.set(boat ? 0x1a1a1a : 0x16120e);
    else {
      c.copy(hullC);
      if (boat && kind === 'jolly' && y > Hu(u) - 0.1) c.copy(stripeC);
      for (const w of waleYs(u)) if (Math.abs(y - w) < 0.11) c.set(0x14110e);
      for (const [a, b] of portBand(u)) if (y > a - 0.04 && y < b + 0.04) c.copy(stripeC);
      if (!boat && y > Hu(u) - 0.09) c.copy(trimC).multiplyScalar(0.8);
    }
    c.multiplyScalar(0.82 + n * 0.32);
  };

  // --- Hull mesh ---------------------------------------------------------------------------------------------------
  const NU = boat ? 36 : 60;
  const NS = boat ? 12 : 20;
  const hole = (u: number, hn: number, side: number) => {
    if (building && hn > planked + (noise2(u * 40, 3, seed) - 0.5) * 0.06) return true;
    if (!wreck || side < 0) return false;
    const m = smooth(0.26, 0.36, u) * smooth(0.76, 0.66, u) * smooth(0.15, 0.3, hn) * smooth(0.95, 0.8, hn);
    return noise2(u * 9, hn * 5, seed + 2) * m > 0.32;
  };
  const hullPos: number[] = [];
  const hullCol: number[] = [];
  const hullUV: number[] = [];
  const tmpC = new THREE.Color();
  const pushV = (p: THREE.Vector3, c: THREE.Color, uu: number, vv: number) => {
    hullPos.push(p.x, p.y, p.z);
    hullCol.push(c.r, c.g, c.b);
    hullUV.push(uu, vv);
  };
  /** A skin over (u, hn) in [u0, u1] × [h0(u), h1(u)], each side; colour by `paint`; `flip` faces it inward. */
  const skin = (inset: number, h0: (u: number) => number, h1: (u: number) => number, paint: (u: number, p: THREE.Vector3, c: THREE.Color) => void, flip: boolean, holes: boolean) => {
    for (const side of [1, -1]) {
      const grid: { p: THREE.Vector3; c: THREE.Color; g: number; u: number; hn: number }[][] = [];
      for (let i = 0; i <= NU; i++) {
        const u = i / NU;
        const col: { p: THREE.Vector3; c: THREE.Color; g: number; u: number; hn: number }[] = [];
        let girth = 0;
        let prev: THREE.Vector3 | null = null;
        for (let j = 0; j <= NS; j++) {
          const hn = h0(u) + (h1(u) - h0(u)) * (j / NS);
          const p = P(u, hn, side, inset);
          if (prev) girth += p.distanceTo(prev);
          prev = p;
          const c = new THREE.Color();
          paint(u, p, c);
          col.push({ p, c, g: girth, u, hn });
        }
        grid.push(col);
      }
      for (let i = 0; i < NU; i++)
        for (let j = 0; j < NS; j++) {
          const a = grid[i][j];
          const b = grid[i + 1][j];
          const c = grid[i][j + 1];
          const d = grid[i + 1][j + 1];
          if (holes && hole((a.u + b.u) / 2, (a.hn + c.hn) / 2, side)) continue;
          const out = side > 0 !== flip;
          const tris = out ? [a, b, c, b, d, c] : [a, c, b, b, c, d];
          for (const q of tris) pushV(q.p, q.c, q.p.x / 2.4, q.g / 3.5 + (side > 0 ? 0 : 0.37));
        }
    }
  };
  // the outer skin
  skin(0, () => 0, () => 1, colourAt, false, true);
  // the inside of the bulwarks (from the deck up), or the whole inside of an open boat
  const innerC = new THREE.Color(boat ? (kind === 'canoe' ? 0x5a3e26 : 0x9a7a52) : kind === 'galleon' ? 0x8a3a24 : 0x9a6a3a);
  age(innerC);
  const innerFrom = (u: number) => (boat ? 0.02 : clamp(hnOf(u, deckU(u)), 0, 1));
  if (!building) skin(S.thick, innerFrom, () => 1, (_u, p, c) => c.copy(innerC).multiplyScalar(0.85 + noise2(p.x * 2, p.y * 4, seed + 7) * 0.3), true, wreck);
  // the rail cap over the top of the bulwarks
  if (!building)
    for (const side of [1, -1])
      for (let i = 0; i < NU; i++) {
        const u0 = i / NU;
        const u1 = (i + 1) / NU;
        const a = P(u0, 1, side);
        const b = P(u1, 1, side);
        const c = P(u0, 1, side, S.thick);
        const d = P(u1, 1, side, S.thick);
        for (const q of [a, b, c, d]) q.y += 0.012;
        tmpC.copy(trimC);
        const tris = side > 0 ? [a, b, c, b, d, c] : [a, c, b, b, c, d];
        for (const q of tris) pushV(q, tmpC, q.x / 2.4, q.z / 3.5);
      }
  // the transom: a strip across the stern from keel to rail
  if (!S.double && !(building && planked < 0.5)) {
    const NT = 16;
    for (let j = 0; j < NT; j++) {
      const h0 = j / NT;
      const h1 = (j + 1) / NT;
      if (building && h1 > planked) break;
      const a = P(0, h0, 1);
      const b = P(0, h0, -1);
      const c = P(0, h1, 1);
      const d = P(0, h1, -1);
      const ca = new THREE.Color();
      colourAt(0, a.clone().setZ(0), ca);
      for (const q of [a, c, b, b, c, d]) pushV(q, ca, q.z / 2.4, q.y / 3.5);
    }
  }
  // the deck (or bottom boards), with holes in a wreck
  const deckC = new THREE.Color(wreck ? 0x6a665e : 0xc8b090);
  if (!building) {
    const NZ = 6;
    for (let i = 0; i < NU; i++) {
      const u0 = i / NU;
      const u1 = (i + 1) / NU;
      const row = (u: number) => {
        const y = deckU(u);
        const w = Math.max(0, hb(u, y) - S.thick);
        const hn = clamp(hnOf(u, y), 0, 1);
        return Array.from({ length: NZ + 1 }, (_, k) => {
          const zz = (k / NZ - 0.5) * 2 * w;
          return V(X(u, hn), y + (boat ? 0 : 0.05 * (1 - (zz / Math.max(w, 0.01)) ** 2)), zz);
        });
      };
      const A = row(u0);
      const B = row(u1);
      for (let k = 0; k < NZ; k++) {
        const um = (u0 + u1) / 2;
        if (wreck && k >= NZ / 2 && noise2(um * 11, k * 0.7, seed + 9) * smooth(0.3, 0.4, um) * smooth(0.72, 0.62, um) > 0.3) continue;
        tmpC.copy(deckC).multiplyScalar(0.85 + noise2(um * 30, k * 3.1, seed) * 0.3);
        for (const q of [A[k], A[k + 1], B[k], B[k], A[k + 1], B[k + 1]]) pushV(q, tmpC, q.x / 2.4, q.z / 3.5 + 0.11);
      }
    }
  }
  // a galleon's castles: the quarterdeck and forecastle decks, and the bulkheads under their fronts
  if (!building && (S.castleS > 0 || S.castleF > 0)) {
    const castles: [number, number, number][] = [];
    if (S.castleS > 0) castles.push([0, 0.25, 0.25]);
    if (S.castleF > 0) castles.push([0.86, 1, 0.86]);
    const NZ = 4;
    for (const [ua, ub, uf] of castles) {
      const top = (u: number) => Hu(u) - S.bulwark;
      for (let i = 0; i < 16; i++) {
        const u0 = ua + ((ub - ua) * i) / 16;
        const u1 = ua + ((ub - ua) * (i + 1)) / 16;
        const row = (u: number) => {
          const y = top(u);
          const w = Math.max(0, hb(u, y) - S.thick);
          const hn = clamp(hnOf(u, y), 0, 1);
          return Array.from({ length: NZ + 1 }, (_, k) => V(X(u, hn), y, (k / NZ - 0.5) * 2 * w));
        };
        const A = row(u0);
        const B = row(u1);
        for (let k = 0; k < NZ; k++) {
          tmpC.copy(deckC).multiplyScalar(0.9 + noise2(u0 * 30, k * 3.1, seed + 1) * 0.25);
          for (const q of [A[k], A[k + 1], B[k], B[k], A[k + 1], B[k + 1]]) pushV(q, tmpC, q.x / 2.4, q.z / 3.5 + 0.21);
        }
      }
      // the bulkhead: a wall across the ship from the main deck up to the castle's deck, with a door
      const y0 = deckU(uf);
      const y1 = top(uf);
      const face = uf < 0.5 ? 1 : -1;
      const wAt = (y: number) => Math.max(0, hb(uf, y) - S.thick);
      const xAt = (y: number) => X(uf, clamp(hnOf(uf, y), 0, 1));
      const NY = 6;
      for (let j = 0; j < NY; j++) {
        const ya = y0 + ((y1 - y0) * j) / NY;
        const yb = y0 + ((y1 - y0) * (j + 1)) / NY;
        const a = V(xAt(ya), ya, -wAt(ya));
        const b = V(xAt(ya), ya, wAt(ya));
        const c = V(xAt(yb), yb, -wAt(yb));
        const d = V(xAt(yb), yb, wAt(yb));
        tmpC.copy(innerC).multiplyScalar(0.9);
        const tris = face > 0 ? [a, b, c, b, d, c] : [a, c, b, b, c, d];
        for (const q of tris) pushV(q, tmpC, q.z / 2.4, q.y / 3.5);
      }
      for (const dz of [-0.7, 0.7]) hullGeoAdd(new THREE.BoxGeometry(0.06, 1.5, 0.7).translate(0, 0.75, 0), M(xAt(y0) + face * 0.03, y0, dz), 0x2a1a10);
    }
  }
  const tex = hullTextures();
  const hullMat = new THREE.MeshStandardMaterial({ map: tex.map, normalMap: tex.normal, normalScale: new THREE.Vector2(0.7, 0.7), vertexColors: true, roughness: 0.72, side: THREE.DoubleSide });

  // --- Fittings ----------------------------------------------------------------------------------------------------
  const wood = new Batch(); // spars, frames, deck furniture
  const rope = new Batch();
  const iron = new Batch();
  const gold = new Batch();
  const glass = new Batch(); // things that glow: lit lantern glass, the cabin's light behind the stern windows
  const pane = new Batch(); // unlit lantern glass
  const sailM = new Merge();
  const flags = new Map<FlagKind, Merge>();
  const lanterns: THREE.Vector3[] = [];
  const mastheads: THREE.Vector3[] = [];
  let ragMesh: THREE.Mesh | null = null;
  const sparC = age(new THREE.Color(0x8a6a44));
  const tarC = 0x1a1510;
  const hempC = 0x8a7a5a;
  const line = (a: THREE.Vector3, b: THREE.Vector3, rr = 0.014, c: THREE.ColorRepresentation = tarC) => rope.add(rod(a, b, rr, rr, 3), null, { color: c });
  const sag = (a: THREE.Vector3, b: THREE.Vector3, s: number, rr = 0.012, c: THREE.ColorRepresentation = hempC) => rope.add(tubeAlong(catenary(a, b, s, 8), rr, 3), null, { color: c });
  const deckPt = (u: number, z = 0) => {
    const y = deckU(u);
    return V(X(u, clamp(hnOf(u, y), 0, 1)), y, z);
  };

  // keel, stem and sternpost: a fin under the hull
  if (S.keel > 0) {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 24; i++) pts.push(P(i / 24, 0, 1));
    for (let i = 0; i < 24; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const mid = a.clone().add(b).multiplyScalar(0.5);
      const len = a.distanceTo(b);
      const ang = Math.atan2(b.y - a.y, b.x - a.x);
      wood.add(new THREE.BoxGeometry(len + 0.02, S.keel, S.keel * 0.7), M(mid.x, mid.y - S.keel * 0.45, 0, 0, 0, ang), { color: bottomC.clone().multiplyScalar(0.8) });
    }
    // the stem up the bow, the sternpost and rudder at the stern
    const stem: THREE.Vector3[] = [];
    for (let j = 0; j <= 10; j++) stem.push(P(1, j / 10, 1).add(V(0.04, 0, 0)));
    wood.add(tubeAlong(stem, S.keel * 0.45, 4), null, { color: hullC });
    if (!S.double && !building) {
      const r0 = P(0, 0.02, 1);
      const r1 = P(0, clamp(hnOf(0, deckU(0) - 0.2), 0, 1), 1);
      const ang = Math.atan2(r1.y - r0.y, r1.x - r0.x);
      const len = r0.distanceTo(r1);
      const w = boat ? 0.25 : 0.55;
      const rg = new THREE.BoxGeometry(len, w, 0.09).translate(len / 2, -w / 2, 0);
      wood.add(rg, M(r0.x - 0.05, r0.y, 0, 0, 0, ang).multiply(M(0, 0, 0, 0, Math.PI, 0)), { color: bottomC.clone().multiplyScalar(0.85) });
      if (boat || kind === 'sloop') {
        // a tiller over the stern
        const top = r1.clone();
        wood.add(rod(top, top.clone().add(V(boat ? 0.9 : 1.6, boat ? 0.15 : 0.35, 0)), 0.04, 0.03, 6), null, { color: sparC });
      }
    }
  }

  // frames (ribs): on the slip, and where a wreck is holed
  if (building || wreck) {
    const step = boat ? 0.3 : 0.45;
    for (let x = -L / 2 + 0.6; x < L / 2 - 0.4; x += step) {
      const u = uOfX(x);
      if (wreck && !(u > 0.27 && u < 0.75)) continue;
      for (const side of wreck ? [1] : [1, -1]) {
        const pts: THREE.Vector3[] = [];
        const top = wreck ? 0.75 + r() * 0.25 : 1;
        for (let j = 0; j <= 10; j++) pts.push(P(u, (j / 10) * top, side, 0.05));
        wood.add(tubeAlong(pts, 0.06, 4), null, { color: wreck ? 0x4a4038 : 0xb09068 });
      }
      if (building) {
        // the floors across, and a deck beam
        wood.add(rod(P(u, 0.06, 1, 0.05), P(u, 0.06, -1, 0.05), 0.05, 0.05, 4), null, { color: 0xa88860 });
        const y = deckU(u) - 0.08;
        const w = hb(u, y);
        if (w > 0.2) wood.add(rod(V(X(u, clamp(hnOf(u, y), 0, 1)), y, w - 0.05), V(X(u, clamp(hnOf(u, y), 0, 1)), y, -w + 0.05), 0.06, 0.06, 4), null, { color: 0xa88860 });
      }
    }
    if (building) {
      // keelson and a stern frame
      const ks: THREE.Vector3[] = [];
      for (let i = 1; i < 24; i++) ks.push(P(i / 24, 0.06, 1).setZ(0));
      wood.add(tubeAlong(ks, 0.08, 4), null, { color: 0x9a7a52 });
    }
  }

  // boats: thwarts, bottom boards, oars or paddles
  if (boat) {
    const seats = kind === 'jolly' ? [0.22, 0.45, 0.68] : [0.35, 0.65];
    for (const u of seats) {
      const y = Hu(u) * 0.55;
      const w = hb(u, y) - S.thick;
      const x = X(u, clamp(hnOf(u, y), 0, 1));
      wood.add(new THREE.BoxGeometry(0.22, 0.035, w * 2), M(x, y, 0), { color: kind === 'canoe' ? 0x6a4a30 : 0xa08060, uv: 2 });
    }
    if (kind === 'jolly') {
      // rowlocks, and the gunwale
      const oars = o.oars ?? 'shipped';
      for (const u of [0.3, 0.55]) {
        for (const side of [1, -1]) {
          const p = P(u, 1, side);
          iron.add(new THREE.TorusGeometry(0.03, 0.008, 4, 8, Math.PI), M(p.x, p.y + 0.02, p.z * 0.98), { color: 0x6a5a3a });
          if (oars === 'out') {
            const dir = V(-0.15, -0.35, side).normalize();
            const a = p.clone().addScaledVector(dir, -0.9);
            const b = p.clone().addScaledVector(dir, 1.8);
            wood.add(rod(a, b, 0.025, 0.02, 6), null, { color: 0xb09068 });
            wood.add(new THREE.BoxGeometry(0.55, 0.02, 0.13), M(b.x, b.y, b.z, Math.atan2(-dir.x, dir.z) + Math.PI / 2, 0, Math.atan2(dir.y, Math.hypot(dir.x, dir.z))), { color: 0xb09068 });
          }
        }
      }
      if (oars === 'shipped')
        for (const zz of [-0.18, 0.18]) {
          const a = V(-L * 0.38, Hu(0.5) * 0.62, zz);
          const b = V(L * 0.3, Hu(0.5) * 0.62, zz * 0.7);
          wood.add(rod(a, b, 0.025, 0.02, 6), null, { color: 0xb09068 });
          wood.add(new THREE.BoxGeometry(0.55, 0.02, 0.13), M(a.x - 0.2, a.y, a.z), { color: 0xb09068 });
        }
      // painter (bow line), coiled
      const bow = P(0.97, 0.95, 1).setZ(0);
      rope.add(new THREE.TorusGeometry(0.1, 0.015, 4, 14).rotateX(Math.PI / 2), M(bow.x - 0.35, deckU(0.85) + 0.05, 0), { color: hempC });
    } else if (o.oars !== 'none') {
      // a paddle lying in the canoe
      wood.add(rod(V(-0.9, 0.05, 0.05), V(0.5, 0.12, -0.04), 0.02, 0.02, 5), null, { color: 0x8a6a44 });
      wood.add(new THREE.SphereGeometry(0.1, 8, 6).scale(2.2, 0.15, 1), M(-1.05, 0.04, 0.06), { color: 0x8a6a44 });
    }
  }

  // gunports, with guns run out; channels; catheads and anchors
  if (!boat && !building) {
    const ports: { u: number; band: number }[] = [];
    const tiers = portBand(0.5).length;
    for (let t = 0; t < tiers; t++) {
      const n = kind === 'sloop' ? 3 : kind === 'brig' ? 6 : t === 0 ? 6 : 7;
      const [u0, u1] = kind === 'sloop' ? [0.3, 0.7] : t === 0 ? [0.27, 0.76] : [0.24, 0.8];
      for (let k = 0; k < n; k++) ports.push({ u: u0 + ((u1 - u0) * (k + 0.5)) / n, band: t });
    }
    for (const side of [1, -1])
      for (const pt of ports) {
        const [y0, y1] = portBand(pt.u)[pt.band];
        const h = y1 - y0;
        const w = h * 1.1;
        const hn = clamp(hnOf(pt.u, (y0 + y1) / 2), 0, 1);
        const p = P(pt.u, hn, side);
        const N = normalAt(pt.u, hn, side);
        const T = V(X(pt.u + 0.01, hn) - X(pt.u - 0.01, hn), 0, 0).normalize().multiplyScalar(side);
        const U = N.clone().cross(T).normalize();
        const basis = new THREE.Matrix4().makeBasis(T, U, N).setPosition(p);
        const open = guns && !(wreck && r() < 0.5);
        hullGeoAdd(new THREE.BoxGeometry(w, h, 0.05), basis.clone().multiply(M(0, 0, 0.012)), 0x0a0806);
        const lidAng = wreck ? -0.4 - r() * 1.6 : open ? -1.2 : 0;
        if (!(wreck && r() < 0.3)) hullGeoAdd(new THREE.BoxGeometry(w + 0.06, h + 0.06, 0.045).translate(0, -(h + 0.06) / 2, 0.022), basis.clone().multiply(M(0, h / 2 + 0.03, 0.03)).multiply(M(0, 0, 0, 0, lidAng)), open ? 0x8a2418 : stripeC.getHex());
        if (open) {
          if (pt.band === 0 && kind !== 'sloop') {
            // the gun on its carriage on deck, muzzle out through the port
            const inward = V(N.x, 0, N.z).normalize();
            const base = V(p.x, deckU(pt.u), p.z).addScaledVector(inward, -0.62);
            const ry = Math.atan2(inward.x, inward.z);
            cannonParts(wood, iron, M(base.x, base.y, base.z, ry, 0, 0, 0.9));
          } else iron.add(rod(p.clone().addScaledVector(N, -0.4), p.clone().addScaledVector(N, 0.22), 0.09, 0.08, 10), null, { color: 0x262422 });
        }
      }
    if (hasMasts && !wreck)
      for (const m of RIGS[kind].masts)
        for (const side of [1, -1]) {
          const y = Hu(m.u) - 0.25;
          const hn = clamp(hnOf(m.u, y), 0, 1);
          const p = P(m.u - 0.015, hn, side);
          wood.add(new THREE.BoxGeometry(1.5, 0.07, 0.3), M(p.x, p.y, p.z + side * 0.12), { color: hullC.clone().multiplyScalar(0.9) });
        }
    // catheads and anchors
    for (const side of [1, -1]) {
      const u = 0.88;
      const y = Hu(u) - 0.15;
      const p = P(u, clamp(hnOf(u, y), 0, 1), side);
      wood.add(new THREE.BoxGeometry(0.16, 0.16, 0.7), M(p.x, p.y, p.z + side * 0.25), { color: sparC });
      if (!(wreck && side > 0)) anchorParts(iron, wood, M(p.x - 0.1, p.y - 1.75 * (L / 13), p.z + side * 0.42, Math.PI / 2, 0, 0, 0.9 * (L / 13)), 1);
    }
  }

  function hullGeoAdd(g: THREE.BufferGeometry, m: THREE.Matrix4, color: THREE.ColorRepresentation) {
    const ng = g.index ? g.toNonIndexed() : g.clone();
    ng.applyMatrix4(m);
    const pos = ng.attributes.position as THREE.BufferAttribute;
    const c = new THREE.Color(color);
    for (let i = 0; i < pos.count; i++) pushV(new THREE.Vector3().fromBufferAttribute(pos, i), c, pos.getX(i) * 2, pos.getY(i) * 2);
  }

  // stern board with the name and windows, the cabin glow behind it when lit, the stern lanterns
  let sternMesh: THREE.Mesh | null = null;
  if (!boat && !building) {
    const yA = deckU(0) - (kind === 'galleon' ? 0.6 : 0.55);
    const yB = Hu(0) - 0.03;
    const patch = (off: number, v0: number, v1: number) => {
      const g = new THREE.BufferGeometry();
      const pos: number[] = [];
      const uv: number[] = [];
      const NZ = 8;
      const NY = 6;
      const pts: THREE.Vector3[][] = [];
      for (let j = 0; j <= NY; j++) {
        const t = v0 + (v1 - v0) * (j / NY);
        const y = yA + (yB - yA) * (1 - t);
        const hn = clamp(hnOf(0, y), 0, 1);
        const w = plan(0) * sec(0, hn) - 0.02;
        const x = X(0, hn) - off;
        pts.push(Array.from({ length: NZ + 1 }, (_, k) => V(x, y, (k / NZ - 0.5) * 2 * w)));
      }
      for (let j = 0; j < NY; j++)
        for (let k = 0; k < NZ; k++) {
          const quad = [pts[j][k], pts[j + 1][k], pts[j][k + 1], pts[j][k + 1], pts[j + 1][k], pts[j + 1][k + 1]];
          const qi = [[j, k], [j + 1, k], [j, k + 1], [j, k + 1], [j + 1, k], [j + 1, k + 1]];
          quad.forEach((q, n) => {
            pos.push(q.x, q.y, q.z);
            uv.push(qi[n][1] / NZ, 1 - (v0 + (v1 - v0) * (qi[n][0] / NY)));
          });
        }
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.computeVertexNormals();
      return g;
    };
    const lit = !!o.lit && !wreck;
    const sternT = sternTexture(o.name ?? 'Unnamed', { paint: `#${hullC.getHexString()}`, trim: `#${trimC.getHexString()}`, lit, windows: kind === 'galleon' ? 6 : kind === 'brig' ? 5 : 4 });
    sternMesh = new THREE.Mesh(patch(0.03, 0, 1), new THREE.MeshStandardMaterial({ map: sternT, roughness: 0.7, alphaTest: 0.5, side: THREE.DoubleSide }));
    sternMesh.castShadow = true;
    sternMesh.receiveShadow = true;
    if (lit) glass.add(patch(0.015, 0.12, 0.5), null, { color: 0xffffff });
    // stern lanterns on the taffrail
    const lpos = kind === 'galleon' ? [0, 1, -1] : [0];
    for (const k of lpos) {
      const hn = 1;
      const w = plan(0) * sec(0, hn);
      const base = V(X(0, hn) - 0.25, Hu(0) + 0.05, k * w * 0.8);
      const s = kind === 'galleon' ? (k === 0 ? 2.4 : 1.6) : kind === 'brig' ? 1.8 : 1.4;
      iron.add(rod(V(base.x + 0.25, base.y - 0.05, base.z), base.clone().add(V(-0.1, 0.35, 0)), 0.03, 0.025, 5), null, { color: 0x2a2622 });
      lanterns.push(lanternParts(iron, lit ? glass : pane, M(base.x - 0.1, base.y + 0.35, base.z), s));
    }
    // the ensign staff
    if (o.ensign) {
      const a = V(X(0, 1) + 0.1, Hu(0), 0);
      const b = a.clone().add(V(-0.9, 2.0, 0));
      wood.add(rod(a, b, 0.04, 0.025, 6), null, { color: sparC });
      addFlag(o.ensign, b, 1.4, 0.9, -1);
    }
    // ship's wheel (brig, galleon), capstan, hatches, bell
    if (kind !== 'sloop') {
      const u = kind === 'galleon' ? 0.12 : 0.16;
      const y = kind === 'galleon' ? Hu(u) - S.bulwark : deckU(u);
      const p = V(X(u, clamp(hnOf(u, y), 0, 1)) + (kind === 'galleon' ? 0 : 0), y, 0);
      wood.add(new THREE.BoxGeometry(0.2, 0.9, 0.5).translate(0, 0.45, 0), M(p.x, p.y, p.z), { color: sparC });
      wood.add(new THREE.TorusGeometry(0.42, 0.03, 5, 20).rotateY(Math.PI / 2), M(p.x + 0.14, p.y + 1.0, p.z), { color: sparC });
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        wood.add(rod(V(p.x + 0.14, p.y + 1.0, p.z), V(p.x + 0.14, p.y + 1.0 + Math.sin(a) * 0.55, p.z + Math.cos(a) * 0.55), 0.018, 0.014, 4), null, { color: sparC });
      }
    }
    const hatchU = kind === 'sloop' ? [0.45] : kind === 'brig' ? [0.3, 0.58] : [0.38, 0.66];
    for (const u of hatchU) {
      const p = deckPt(u);
      wood.add(new THREE.BoxGeometry(1.1, 0.22, 1.0).translate(0, 0.11, 0), M(p.x, p.y + 0.03, 0), { color: 0x5a4430 });
      for (let k = 0; k < 5; k++) wood.add(new THREE.BoxGeometry(1.0, 0.03, 0.06).translate(0, 0.235, -0.4 + k * 0.2), M(p.x, p.y + 0.03, 0), { color: 0x7a6040 });
    }
    if (kind !== 'sloop') {
      const p = deckPt(kind === 'brig' ? 0.52 : 0.6);
      p.x -= 0.9;
      wood.add(new THREE.CylinderGeometry(0.28, 0.36, 0.8, 12).translate(0, 0.4, 0), M(p.x, p.y, 0), { color: sparC });
      wood.add(new THREE.CylinderGeometry(0.42, 0.42, 0.14, 12).translate(0, 0.85, 0), M(p.x, p.y, 0), { color: sparC });
      const bell = deckPt(0.84);
      wood.add(new THREE.BoxGeometry(0.08, 0.8, 0.08).translate(0, 0.4, 0), M(bell.x, bell.y, 0.25), { color: sparC });
      wood.add(new THREE.BoxGeometry(0.08, 0.8, 0.08).translate(0, 0.4, 0), M(bell.x, bell.y, -0.25), { color: sparC });
      wood.add(new THREE.BoxGeometry(0.1, 0.08, 0.6), M(bell.x, bell.y + 0.84, 0), { color: sparC });
      gold.add(new THREE.CylinderGeometry(0.06, 0.13, 0.22, 12, 1, true).translate(0, -0.13, 0), M(bell.x, bell.y + 0.8, 0), { color: 0xc8963a });
    } else {
      // a windlass at the bow
      const p = deckPt(0.86);
      wood.add(new THREE.CylinderGeometry(0.13, 0.13, 1.2, 10).rotateX(Math.PI / 2).translate(0, 0.25, 0), M(p.x, p.y, 0), { color: sparC });
    }
    // a gilded scroll at the stem head (the figurehead)
    const head = P(1, 0.97, 1).setZ(0);
    gold.add(new THREE.TorusGeometry(0.16 * (L / 9), 0.05 * (L / 9), 6, 14, Math.PI * 1.6), M(head.x + 0.05, head.y - 0.25 * (L / 9), 0, 0, 0, 0.4), { color: trimC.clone().lerp(new THREE.Color(0xd8b050), 0.6) });
  }

  // --- Masts, yards, sails, rigging ------------------------------------------------------------------------------
  const sailSet = sails === 'set';
  const sailCol = age(new THREE.Color(o.sailColor ?? 0xf0e6d0));
  const flagDir = sailSet ? 1 : -1;
  let bowTip: THREE.Vector3 | null = null;
  let bowMid: THREE.Vector3 | null = null;
  if (hasMasts) {
    const R = RIGS[kind];
    // bowsprit and jib boom
    const stemTop = P(1, 1, 1).setZ(0);
    const bd = V(Math.cos(0.3), Math.sin(0.3), 0);
    const bLen = R.bowsprit * (wreck ? 0.45 : 1);
    const b0 = stemTop.clone().addScaledVector(bd, -1.4);
    const b1 = stemTop.clone().addScaledVector(bd, bLen);
    wood.add(rod(b0, b1, 0.14 * (L / 13), 0.08 * (L / 13), 8), null, { color: sparC });
    bowTip = b1.clone();
    bowMid = stemTop.clone().addScaledVector(bd, bLen * 0.55);
    if (!wreck && kind !== 'sloop') {
      const j1 = b1.clone().addScaledVector(bd, R.bowsprit * 0.55);
      wood.add(rod(b1.clone().addScaledVector(bd, -0.8), j1, 0.06, 0.04, 6), null, { color: sparC });
      bowTip = j1;
    }
    line(bowTip, P(0.985, hnOf(1, 0.4), 1).setZ(0), 0.018);
    const masts = R.masts;
    masts.forEach((ms, mi) => {
      const base = deckPt(ms.u);
      const rake = kind === 'sloop' ? 0.05 : 0.035;
      const dir = V(-Math.sin(rake), Math.cos(rake), 0);
      const cut = wreck ? [0.42, 0.28, 0.55][mi] : 1;
      const h = ms.h;
      const at = (f: number) => base.clone().addScaledVector(dir, f * h);
      const r0 = 0.012 * h + 0.06;
      // lower mast, top, topmast, topgallant
      const lowTop = wreck ? Math.min(cut, 0.64) : 0.64;
      wood.add(rod(at(0).addScaledVector(dir, -0.5), at(lowTop), r0, r0 * 0.8, 10), null, { color: sparC });
      if (wreck) {
        const tip = at(lowTop);
        for (let k = 0; k < 5; k++) wood.add(new THREE.ConeGeometry(0.04, 0.3 + r() * 0.3, 4), M(tip.x + (r() - 0.5) * r0, tip.y + 0.1, tip.z + (r() - 0.5) * r0, r() * 3, (r() - 0.5) * 0.4, (r() - 0.5) * 0.4), { color: 0xb09878 });
        mastheads.push(tip);
      } else {
        const topY = 0.6;
        const topW = (kind === 'sloop' ? 0.9 : 1.5) * (h / 11);
        wood.add(new THREE.BoxGeometry(topW * 0.8, 0.08, topW * 1.3), M(at(topY).x, at(topY).y, 0, 0, 0, rake), { color: sparC.clone().multiplyScalar(0.8) });
        wood.add(new THREE.BoxGeometry(r0 * 3.4, 0.16, r0 * 2.2), M(at(0.64).x, at(0.64).y + 0.08, 0, 0, 0, rake), { color: 0x2a2018 });
        wood.add(rod(at(0.56), at(ms.yards >= 3 ? 0.88 : 1.0), r0 * 0.62, r0 * 0.45, 8), null, { color: sparC });
        if (ms.yards >= 3) wood.add(rod(at(0.84), at(1.0), r0 * 0.36, r0 * 0.26, 6), null, { color: sparC });
        wood.add(new THREE.SphereGeometry(r0 * 0.5, 8, 6), M(at(1.0).x, at(1.0).y + 0.04, 0), { color: 0xd8c8a0 });
        mastheads.push(at(1.0));
      }
      // shrouds with ratlines (lower), topmast shrouds, backstays
      if (!wreck) {
        const chY = Hu(ms.u) - 0.1;
        const hb0 = hb(ms.u, chY) + 0.4;
        for (const side of [1, -1]) {
          const lowers: [THREE.Vector3, THREE.Vector3][] = [];
          const n = kind === 'sloop' ? 3 : 4;
          for (let k = 0; k < n; k++) {
            const top = at(0.6).add(V(0, -0.05, side * r0 * 1.2));
            const bot = V(base.x + (k - (n - 1) / 2) * 0.42 - 0.3, chY, side * hb0);
            line(top, bot, 0.016);
            lowers.push([bot, top]);
          }
          const rungs = Math.floor((0.6 * h) / 0.42);
          for (let q = 1; q < rungs; q++) {
            const f = q / rungs;
            for (let k = 0; k < n - 1; k++) line(lowers[k][0].clone().lerp(lowers[k][1], f), lowers[k + 1][0].clone().lerp(lowers[k + 1][1], f), 0.007);
          }
          const tw = (kind === 'sloop' ? 0.45 : 0.75) * (h / 11);
          for (let k = 0; k < 2; k++) {
            const top = at(0.9).add(V(0, 0, side * r0 * 0.6));
            const bot = at(0.6).add(V((k - 0.5) * 0.4, 0, side * tw));
            line(top, bot, 0.012);
            for (let q = 1; q < 6; q++) if (k === 0) line(top.clone().lerp(bot, q / 6), at(0.9).add(V(0.4, 0, side * r0 * 0.6)).lerp(at(0.6).add(V(0.2, 0, side * tw)), q / 6), 0.006);
          }
          line(at(0.97).add(V(0, 0, side * r0 * 0.5)), V(base.x - 2.2 * (h / 11), chY, side * (hb0 - 0.05)), 0.014);
        }
      } else {
        // a few slack lines hanging off the stump
        for (const side of [1, -1]) sag(at(cut * 0.9), V(base.x - 1, Hu(ms.u), side * hb(ms.u, Hu(ms.u))), 0.8, 0.014, tarC);
      }
      // stays forward
      if (!wreck) {
        const fwd = mi === 0 ? null : masts[mi - 1];
        if (fwd) {
          const fb = deckPt(fwd.u);
          line(at(0.6), fb.clone().add(V(0.3, 0.9, 0)), 0.02);
          const fdir = V(-Math.sin(rake), Math.cos(rake), 0);
          line(at(0.97), fb.clone().addScaledVector(fdir, fwd.h * 0.6), 0.014);
        } else if (bowTip && bowMid) {
          line(at(0.6), bowMid, 0.02);
          line(at(0.97), bowTip, 0.014);
        }
      }

      // yards and square sails
      const yardH = ms.yards === 3 ? [0.5, 0.76, 0.94] : ms.yards === 2 ? [0.55, 0.86] : [];
      const yardW = (B: number) => S.B * 2 * (kind === 'galleon' ? 1.9 : 2.2) * B;
      let prevY: THREE.Vector3 | null = null;
      let prevW = 0;
      yardH.forEach((f, yi) => {
        if (wreck && f > cut) return;
        const w = yardW([1, 0.78, 0.56][yi]) * (h / 11.5);
        const c = at(f).add(V(r0 + 0.12, 0, 0));
        const canted = wreck ? 0.35 : 0;
        const ya = c.clone().add(V(0, -Math.sin(canted) * w * 0.5, -w / 2));
        const yb = c.clone().add(V(0, Math.sin(canted) * w * 0.5, w / 2));
        wood.add(rod(c, ya, 0.07 * (h / 11), 0.035, 6), null, { color: sparC });
        wood.add(rod(c, yb, 0.07 * (h / 11), 0.035, 6), null, { color: sparC });
        // footropes under the yard, braces aft to the rail
        if (!wreck) {
          for (const e of [ya, yb]) sag(e.clone().add(V(0, -0.1, 0)), c.clone().add(V(0, -0.1, Math.sign(e.z) * 0.3)), 0.35, 0.008, tarC);
          for (const e of [ya, yb]) line(e, V(base.x - 2.6 - yi * 0.6, Hu(clamp(ms.u - 0.18, 0, 1)), Math.sign(e.z) * hb(clamp(ms.u - 0.18, 0, 1), Hu(clamp(ms.u - 0.18, 0, 1)))), 0.009, hempC);
        }
        // the sail: from this yard down to the one below (or to the foot over the deck for a course)
        const footY = prevY ? prevY.y : deckU(ms.u) + (kind === 'galleon' ? 2.4 : 2.0);
        const footW = prevY ? prevW * 0.95 : w * 1.02;
        if (sailSet) squareSail(c, w * 0.95, footY, footW, h, seed + mi * 7 + yi);
        else if (sails === 'furled') furl(ya, yb, 0.11 * (h / 11));
        prevY = c;
        prevW = w;
      });
      // a wreck: a broken yard hanging askew from the foremast's stump, rags of sail from it
      if (wreck && mi === 0) {
        const w = S.B * 2 * 1.4 * (h / 11.5);
        const c = at(cut * 0.92).add(V(r0 + 0.12, 0, 0));
        const ya = c.clone().add(V(0, -0.22 * w, -w / 2));
        const yb = c.clone().add(V(0, 0.22 * w, w / 2));
        wood.add(rod(ya, yb, 0.07 * (h / 11), 0.04, 6), null, { color: sparC });
        rag(ya, yb, Math.min(2.6, c.y - deckU(ms.u) - 0.4));
      }
      // gaff and boom (sloop's main, brig's spanker)
      if (ms.gaff && !wreck) {
        const swing = sailSet ? 0.3 : 0.04;
        const boomLen = L * ms.gaff;
        const p0 = at(0).add(V(-r0, kind === 'sloop' ? 1.25 : 1.6, 0));
        const bdir = V(-Math.cos(swing), -0.04, Math.sin(swing));
        const p1 = p0.clone().addScaledVector(bdir, boomLen);
        wood.add(rod(p0, p1, 0.09 * (h / 9), 0.06, 8), null, { color: sparC });
        const g0 = at(kind === 'sloop' ? 0.62 : 0.56).add(V(-r0, 0, 0));
        const gdir = V(-Math.cos(0.5) * Math.cos(swing), Math.sin(0.5), Math.cos(0.5) * Math.sin(swing));
        const g1 = g0.clone().addScaledVector(gdir, boomLen * 0.62);
        wood.add(rod(g0, g1, 0.07 * (h / 9), 0.045, 8), null, { color: sparC });
        line(at(0.97), g1, 0.01, hempC);
        if (sailSet) foreAft(p0.clone().add(V(0, 0.05, 0)), g0.clone().add(V(0, -0.05, 0)), g1, p1, 1, seed + mi);
        else if (sails === 'furled') furl(p0.clone().add(V(-0.3, 0.12, 0)), p1.clone().add(V(0.4, 0.12, 0)), 0.16);
        // mainsheet to the taffrail
        line(p1, V(X(0, 1) + 0.6, Hu(0) + 0.05, p1.z * 0.5), 0.012, hempC);
      }
      // lateen (galleon mizzen)
      if (ms.lateen && !wreck) {
        const c = at(0.55).add(V(r0 + 0.08, 0, 0));
        const ld = V(Math.cos(2.45), Math.sin(2.45), 0);
        const la = c.clone().addScaledVector(ld, -h * 0.45);
        const lb = c.clone().addScaledVector(ld, h * 0.6);
        wood.add(rod(la, lb, 0.08, 0.05, 6), null, { color: sparC });
        if (sailSet) foreAft(la, la.clone().lerp(lb, 0.5), lb, V(lb.x + 0.4, deckU(ms.u) + 2.6, 0.2), 1, seed + 9);
        else if (sails === 'furled') furl(la, lb, 0.12);
      }
    });
    // headsails on the stays
    if (!wreck && bowTip && bowMid) {
      const fm = masts[0];
      const fb = deckPt(fm.u);
      const fdir = V(-Math.sin(0.035), Math.cos(0.035), 0);
      const heads = [fb.clone().addScaledVector(fdir, fm.h * 0.95), fb.clone().addScaledVector(fdir, fm.h * 0.6)];
      const tacks = [bowTip, bowMid];
      for (let k = 0; k < R.jibs; k++) {
        const head = heads[k].clone().add(V(0.2, -0.2, 0));
        const tack = tacks[k].clone().add(V(-0.2, 0.15, 0));
        const clew = V(X(0.97, 1) - 1.0 - k * 1.3 * (L / 13), deckU(0.92) + 1.3 + k * 0.4, sailSet ? 0.5 : 0);
        if (sailSet) foreAft(tack, head, head, clew, 0.6, seed + 20 + k);
        else if (sails === 'furled') furl(tack, tack.clone().lerp(head, 0.18), 0.07);
      }
    }
    // the flags
    const flagKind: FlagKind | null = o.flag === undefined ? 'pirate' : o.flag;
    if (!wreck && flagKind) {
      const mi = masts.length > 1 ? 1 : 0;
      addFlag(flagKind, mastheads[mi].clone().add(V(0, 0.1, 0)), 1.6 * (L / 13) + 0.5, 1.0 * (L / 13) + 0.3, flagDir);
    }
    if (!wreck && o.pennant) addFlag('pennant', mastheads[0].clone().add(V(0, 0.08, 0)), 3.2, 0.5, flagDir);
    if (wreck && o.flag) addFlag(o.flag, mastheads[1 % mastheads.length].clone().add(V(0, -0.2, 0)), 1.3, 0.8, -1);
    // the fallen topmast of a wreck, over the side
    if (wreck) {
      const a = deckPt(0.58, 0.6);
      const b = V(a.x + 2.5, -0.6, hb(0.58, deckU(0.58)) + 3.5);
      wood.add(rod(a.clone().add(V(0, 0.2, 0)), b, 0.12, 0.08, 8), null, { color: 0x6a5a48 });
      sag(a.clone().add(V(0.5, 0.25, 0.2)), b.clone().add(V(-0.6, 0.4, 0)), 0.9, 0.014, tarC);
    }
  }

  function squareSail(top: THREE.Vector3, wTop: number, footY: number, wFoot: number, h: number, sd: number) {
    const NX = 10;
    const NY = 8;
    const g = new THREE.PlaneGeometry(1, 1, NX, NY);
    const pos = g.attributes.position as THREE.BufferAttribute;
    const depth = (top.y - footY) * 0.16;
    for (let i = 0; i < pos.count; i++) {
      const u = pos.getX(i) + 0.5; // across
      const vv = pos.getY(i) + 0.5; // 0 foot … 1 head
      const w = wFoot + (wTop - wFoot) * vv;
      const y = footY + (top.y - footY) * vv + Math.sin(Math.PI * u) * (1 - vv) * 0.25 * (vv < 0.02 ? 1 : 1);
      const belly = Math.sin(Math.PI * u) * Math.sin(Math.PI * (1 - vv) * 0.75);
      pos.setXYZ(i, top.x + 0.06 + belly * depth, y, (u - 0.5) * w);
    }
    g.computeVertexNormals();
    sailM.add(g, null, {
      color: sailCol,
      wave: (_p, uv) => [depth * 0.18, 0, 0, Math.sin(Math.PI * uv.x) * Math.sin(Math.PI * (1 - uv.y) * 0.75), sd, 1.1],
    });
    void h;
  }

  function foreAft(tack: THREE.Vector3, throat: THREE.Vector3, peak: THREE.Vector3, clew: THREE.Vector3, sideBelly: number, sd: number) {
    const NX = 8;
    const NY = 8;
    const g = new THREE.PlaneGeometry(1, 1, NX, NY);
    const pos = g.attributes.position as THREE.BufferAttribute;
    const span = Math.max(tack.distanceTo(clew), throat.distanceTo(peak), 0.5);
    const depth = span * 0.1 * sideBelly;
    for (let i = 0; i < pos.count; i++) {
      const u = pos.getX(i) + 0.5; // luff 0 … leech 1
      const vv = pos.getY(i) + 0.5; // foot 0 … head 1
      const lo = tack.clone().lerp(clew, u);
      const hi = throat.clone().lerp(peak, u);
      const p = lo.lerp(hi, vv);
      p.z += Math.sin(Math.PI * u) * Math.sin(Math.PI * clamp(vv * 0.9 + 0.05, 0, 1)) * depth;
      pos.setXYZ(i, p.x, p.y, p.z);
    }
    g.computeVertexNormals();
    sailM.add(g, null, {
      color: sailCol,
      wave: (_p, uv) => [0, 0, depth * 0.2, Math.sin(Math.PI * uv.x) * Math.sin(Math.PI * uv.y), sd, 1.0],
    });
  }

  function furl(a: THREE.Vector3, b: THREE.Vector3, rad: number) {
    const len = a.distanceTo(b);
    const g = new THREE.CapsuleGeometry(rad, Math.max(len - rad * 2, 0.05), 3, 8);
    const pos = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const k = 1 + 0.18 * Math.sin(y * 9 + seed) - 0.25 * (Math.abs(y) / (len / 2)) ** 2;
      pos.setX(i, pos.getX(i) * k);
      pos.setZ(i, pos.getZ(i) * k + (1 - (2 * y / len) ** 2) * rad * 0.4);
    }
    g.computeVertexNormals();
    const d = b.clone().sub(a);
    const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize());
    const mid = a.clone().add(b).multiplyScalar(0.5).add(V(0, -rad * 0.6, 0));
    sailM.add(g, new THREE.Matrix4().compose(mid, q, V(1, 1, 1)), { color: sailCol.clone().multiplyScalar(0.92) });
  }

  function rag(a: THREE.Vector3, b: THREE.Vector3, drop: number) {
    const g = new THREE.PlaneGeometry(1, 1, 8, 6);
    const pos = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const u = pos.getX(i) + 0.5;
      const vv = pos.getY(i) + 0.5;
      const top = a.clone().lerp(b, u);
      pos.setXYZ(i, top.x + 0.1 + Math.sin(u * 7) * 0.08 * (1 - vv), top.y - (1 - vv) * drop * (0.7 + 0.3 * Math.sin(u * 5 + 1)), top.z);
    }
    g.computeVertexNormals();
    const m = new Merge().add(g, null, { color: sailCol, wave: (p) => [0.15, 0, 0.05, clamp((a.y - p.y) / drop, 0, 1), seed, 1.4] });
    ragMesh = m.mesh(waving(new THREE.MeshStandardMaterial({ map: ragTexture(seed), vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.9 }), shared, { key: 'rag', glow: 0.08 }), true, true);
  }

  function addFlag(k: FlagKind, at: THREE.Vector3, w: number, h: number, dir: number) {
    if (!flags.has(k)) flags.set(k, new Merge());
    const g = new THREE.PlaneGeometry(w, h, 12, 4).translate(w / 2, -h / 2, 0);
    const pos = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const t = x / w;
      pos.setY(i, pos.getY(i) - t * t * h * 0.12);
      pos.setZ(i, Math.sin(t * 6 + seed) * 0.06 * t * w);
    }
    g.computeVertexNormals();
    const m = M(at.x, at.y, at.z, dir > 0 ? 0 : Math.PI);
    flags.get(k)!.add(g, m, { color: wreck ? 0x9a9a9a : 0xffffff, wave: (p) => [0, 0, 0.16 * w, clamp(p.x / w, 0, 1), -p.x / w * 6 + seed, 5.0] });
    wood.add(new THREE.CylinderGeometry(0.02, 0.02, h + 0.4, 4).translate(0, -h / 2, 0), M(at.x, at.y + 0.1, at.z), { color: sparC });
  }

  // --- Assemble ----------------------------------------------------------------------------------------------------
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  const pickables: THREE.Mesh[] = [];
  const add = (mesh: THREE.Mesh) => {
    body.add(mesh);
    pickables.push(mesh);
  };
  // the hull last of all its parts, since ports and lids were pushed into it above
  const finalHull = new THREE.BufferGeometry();
  finalHull.setAttribute('position', new THREE.Float32BufferAttribute(hullPos, 3));
  finalHull.setAttribute('color', new THREE.Float32BufferAttribute(hullCol, 3));
  finalHull.setAttribute('uv', new THREE.Float32BufferAttribute(hullUV, 2));
  finalHull.computeVertexNormals();
  const hullMesh = new THREE.Mesh(finalHull, hullMat);
  hullMesh.castShadow = true;
  hullMesh.receiveShadow = true;
  add(hullMesh);
  if (sternMesh) add(sternMesh);
  const list: [Batch, THREE.Material, boolean][] = [
    [wood, mats.plain(0xffffff, 0.75), true],
    [rope, mats.plain(0xffffff, 0.9), true],
    [iron, mats.plain(0xffffff, 0.45, 0.7), true],
    [gold, mats.plain(0xffffff, 0.3, 1.0), true],
    [glass, mats.glow(0xffb060, 4), false],
    [pane, mats.plain(0x6a7468, 0.12, 0.2), false],
  ];
  for (const [b, m, cast] of list) if (!b.empty) add(b.mesh(m, cast, true));
  if (!sailM.empty) {
    const sm = waving(new THREE.MeshStandardMaterial({ map: sailTexture(seed % 7, 0.4), vertexColors: true, side: THREE.DoubleSide, roughness: 0.85 }), shared, { key: 'sail', glow: 0.1, gust: 0.35 });
    add(sailM.mesh(sm, true, true));
  }
  if (ragMesh) add(ragMesh);
  for (const [k, m] of flags) {
    const fm = waving(new THREE.MeshStandardMaterial({ map: flagT(k), vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.85 }), shared, { key: `flag-${k}`, flutter: 0.01, glow: 0.06, gust: 0.25 });
    add(m.mesh(fm, true, true));
  }
  // an open boat keeps the sea out: an invisible lid over the gunwales, in the effects layer, holds the water back
  if (boat && !wreck && !building) {
    const pos: number[] = [];
    for (let i = 0; i < NU; i++) {
      const u0 = i / NU;
      const u1 = (i + 1) / NU;
      const a = P(u0, 0.97, 1);
      const b = P(u0, 0.97, -1);
      const c = P(u1, 0.97, 1);
      const d = P(u1, 0.97, -1);
      for (const q of [a, c, b, b, c, d]) pos.push(q.x, q.y, q.z);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    const lid = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide }));
    lid.layers.set(LAYER_FX);
    lid.renderOrder = -1;
    body.add(lid);
  }
  const heel = o.heel ?? 0;
  body.rotation.x = -heel;
  const float = o.float ?? (!wreck && !building);
  const ph = r() * 10;

  return {
    group,
    body,
    kind,
    length: L,
    beam: S.B * 2,
    draft: S.D,
    deckY: (x) => deckU(uOfX(x)),
    halfBeam: (x, y) => {
      const u = x / L + 0.5;
      return u < 0 || u > 1 ? 0 : hb(u, y);
    },
    lanterns,
    mastheads,
    pickables,
    light(rig, halos, lo = {}) {
      group.updateMatrixWorld(true);
      return lanterns.map((p, i) => lamp(rig, body.localToWorld(p.clone()), { intensity: (lo.intensity ?? 1) * (kind === 'galleon' ? 4 : 3), shadow: !!lo.shadow && i === 0, halos, halo: 1.3 }));
    },
    update(t) {
      if (!float) return;
      body.position.y = Math.sin(t * 0.55 + ph) * 0.035 * (boat ? 1.4 : 1);
      body.rotation.x = -heel + Math.sin(t * 0.42 + ph) * (boat ? 0.02 : 0.012);
      body.rotation.z = Math.sin(t * 0.33 + ph * 1.3) * 0.005;
    },
  };
}
