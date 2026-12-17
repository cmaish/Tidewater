import { THREE, Batch, Merge, M, fbm2, lathe, rod, smooth, waving, type Materials, type SharedUniforms } from '../../common';
import { flagTex, plaqueTex } from './paint';
import { FOOT, TOP } from './terrain';

/**
 * Fort Saltpetre: one five-sided bastion of coral stone on the headland. A battered scarp with a rounded cordon,
 * a thick parapet cut with embrasures on the seaward faces, a domed sentry turret corbelled out on the salient, a
 * bell tower at the west gorge corner, a vaulted powder magazine with an iron-strapped door, the gate, the
 * flagstaff, and the east face's breach, patched with a palisade, with grass and a fig tree growing out of it.
 */

const v2 = (x: number, z: number) => new THREE.Vector2(x, z);
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** The bastion in plan: salient, east shoulder, east gorge, west gorge, west shoulder. */
export const POLY = [v2(0.8, 0.6), v2(1.6, -4.0), v2(-1.6, -7.0), v2(-6.8, -5.4), v2(-5.0, 0.6)];
const N = POLY.length;
const BATTER = 0.12;
/** The parapet's thickness, its height over the platform, and the embrasure sills. */
const TH = 1.15;
const PH = 1.0;
export const SILL = 0.3;

/** Outward unit normal of edge i (POLY[i] → POLY[i+1]). */
function normals(P: THREE.Vector2[]): THREE.Vector2[] {
  const c = P.reduce((a, p) => a.add(p), v2(0, 0)).multiplyScalar(1 / P.length);
  return P.map((a, i) => {
    const b = P[(i + 1) % P.length];
    const d = b.clone().sub(a);
    const n = v2(d.y, -d.x).normalize();
    const mid = a.clone().add(b).multiplyScalar(0.5);
    if (n.dot(mid.sub(c)) < 0) n.negate();
    return n;
  });
}
export const NORMALS = normals(POLY);

/** The polygon moved out (d > 0) or in by d, with mitred corners. */
export function offsetPoly(d: number): THREE.Vector2[] {
  return POLY.map((p, k) => {
    const a = NORMALS[(k + N - 1) % N];
    const b = NORMALS[k];
    const m = a.clone().add(b).multiplyScalar(1 / (1 + a.dot(b)));
    return p.clone().addScaledVector(m, d);
  });
}

/** A point along edge i at t (0…1), on the wall's outer top line, moved inward by `inset`. */
export function edgePoint(i: number, t: number, inset = 0): THREE.Vector2 {
  const a = POLY[i];
  const b = POLY[(i + 1) % N];
  return a.clone().lerp(b, t).addScaledVector(NORMALS[i], -inset);
}

/** Edge i's facing (rotation about y that turns +z outward). */
export function edgeYaw(i: number): number {
  const n = NORMALS[i];
  return Math.atan2(n.x, n.y);
}

/** Embrasures: edge and position along it. The evening gun sits at the south face's (edge 4) third. */
export const EMBRASURES: { edge: number; t: number; evening?: boolean }[] = [
  { edge: 0, t: 0.4 },
  { edge: 3, t: 0.62 },
  { edge: 4, t: 0.16 },
  { edge: 4, t: 0.45, evening: true },
];
/** The breach in the east face: where along it, and how wide. */
const BREACH = { edge: 0, t: 0.72, w: 1.6 };
/** The gate in the gorge (edge 2). */
const GATE = { edge: 2, t: 0.35 };

/** Coral-stone weathering: pale honey stone, greyer and greener toward the foot and the sea, streaks, lichen. */
function stoneShade(base: number, damp = 1) {
  const b = new THREE.Color(base);
  const green = new THREE.Color(0x7a8a6a);
  const soot = new THREE.Color(0x4a4438);
  const lichen = new THREE.Color(0xc89a52);
  return (p: THREE.Vector3, n: THREE.Vector3, c: THREE.Color) => {
    c.copy(b);
    const k = fbm2(p.x * 0.8 + p.z * 0.6, p.y * 1.1 + p.z * 0.3, 3, 17);
    c.multiplyScalar(0.9 + k * 0.55);
    // rain streaks run down vertical faces
    if (Math.abs(n.y) < 0.6) {
      const s = fbm2((p.x + p.z * 0.8) * 3.1, p.y * 0.25, 2, 29);
      c.lerp(soot, Math.max(0, s) * 0.8);
    }
    // damp and weed toward the foot
    const low = 1 - smooth(1.2, 3.2, p.y);
    c.lerp(green, low * 0.35 * damp);
    // lichen blooms on the upper courses
    const l = fbm2(p.x * 1.7, p.z * 1.7 + p.y * 0.9, 2, 41);
    if (l > 0.18) c.lerp(lichen, Math.min(1, (l - 0.18) * 3.5) * 0.4 * smooth(2.0, 3.6, p.y));
  };
}

/** Flat-shaded triangles from quads (a, b, c, d anticlockwise seen from outside). */
class Tris {
  private p: number[] = [];
  quad(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3): this {
    this.p.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z, a.x, a.y, a.z, c.x, c.y, c.z, d.x, d.y, d.z);
    return this;
  }
  tri(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3): this {
    this.p.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    return this;
  }
  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.computeVertexNormals();
    return g;
  }
}

/**
 * A block of parapet over footprint (outer a → outer b, inner b' → inner a'), from y0 up to yo at the outer edge
 * and yi at the inner, closed at both ends.
 */
function parapetBlock(t: Tris, oa: THREE.Vector2, ob: THREE.Vector2, ib: THREE.Vector2, ia: THREE.Vector2, y0: number, yo: number, yi: number): void {
  const OA0 = V(oa.x, y0, oa.y);
  const OB0 = V(ob.x, y0, ob.y);
  const IB0 = V(ib.x, y0, ib.y);
  const IA0 = V(ia.x, y0, ia.y);
  const OA = V(oa.x, yo, oa.y);
  const OB = V(ob.x, yo, ob.y);
  const IB = V(ib.x, yi, ib.y);
  const IA = V(ia.x, yi, ia.y);
  t.quad(OA0, OB0, OB, OA); // outer face
  t.quad(IB0, IA0, IA, IB); // inner face
  t.quad(OA, OB, IB, IA); // top
  t.quad(IA0, OA0, OA, IA); // end a
  t.quad(OB0, IB0, IB, OB); // end b
}

export interface Fort {
  group: THREE.Group;
  pickables: THREE.Object3D[];
  /** Where each embrasure's gun stands (on the platform) and which way it faces; the evening gun's among them. */
  guns: { p: THREE.Vector3; ry: number }[];
  evening: number;
  /** The flagstaff's foot, its top, and the flag's hoist (move it up and down the staff). */
  staff: { foot: THREE.Vector3; top: number; flag: THREE.Group; cleat: THREE.Vector3 };
  bell: THREE.Object3D;
  /** The sentry turret (its floor), the magazine door, the gate (for lamps and people). */
  garita: THREE.Vector3;
  magazineDoor: THREE.Vector3;
  /** The magazine's long axis turned about y (its door faces +z turned by this). */
  magazineYaw: number;
  gate: THREE.Vector3;
  /** Lantern points: the magazine door, the gate, the tower. */
  lamps: THREE.Vector3[];
  /** The fig in the breach and other plants (the scene's greenery plants them). */
  breachTree: THREE.Vector3;
  breach: { a: THREE.Vector2; b: THREE.Vector2 };
  update(t: number): void;
}

export function buildFort(mats: Materials, shared: SharedUniforms): Fort {
  const group = new THREE.Group();
  const pickables: THREE.Object3D[] = [];
  const stone = new Batch();
  const flags = new Batch();
  const wood = new Batch();
  const iron = new Batch();
  const tiles = new Batch();
  const dark = new Batch();
  const STONE = 0xc4b08a;
  const shade = stoneShade(STONE);

  // --- The scarp: battered walls from below the rock up to the platform, gridded so the weathering can vary -------
  const foot = offsetPoly(BATTER * (TOP - FOOT));
  {
    const t = new Tris();
    for (let i = 0; i < N; i++) {
      const a = POLY[i];
      const b = POLY[(i + 1) % N];
      const A = foot[i];
      const B = foot[(i + 1) % N];
      const nu = Math.max(2, Math.ceil(a.distanceTo(b) / 0.7));
      const nv = 8;
      const at = (u: number, v: number) => {
        const top = a.clone().lerp(b, u);
        const bot = A.clone().lerp(B, u);
        const q = bot.lerp(top, v);
        return V(q.x, FOOT + (TOP - FOOT) * v, q.y);
      };
      for (let iu = 0; iu < nu; iu++)
        for (let iv = 0; iv < nv; iv++) {
          const u0 = iu / nu;
          const u1 = (iu + 1) / nu;
          const w0 = iv / nv;
          const w1 = (iv + 1) / nv;
          t.quad(at(u0, w0), at(u1, w0), at(u1, w1), at(u0, w1));
        }
    }
    stone.add(t.geometry(), null, { uv: 0.75, shade });
  }
  // the cordon: a rounded moulding round the top of the scarp
  {
    const ring = offsetPoly(0.06);
    for (let i = 0; i < N; i++) {
      const a = ring[i];
      const b = ring[(i + 1) % N];
      stone.add(rod(V(a.x, TOP - 0.08, a.y), V(b.x, TOP - 0.08, b.y), 0.1, 0.1, 8), null, { color: 0xe2d6b8, uv: 0.75 });
      stone.add(new THREE.SphereGeometry(0.1, 8, 6), M(a.x, TOP - 0.08, a.y), { color: 0xe2d6b8 });
    }
  }

  // --- The platform: flagstones inside the parapet, the parapet walk round it ----------------------------------------
  const inner = offsetPoly(-TH);
  {
    const shape = new THREE.Shape(inner.map((p) => new THREE.Vector2(p.x, -p.y)));
    const g = new THREE.ShapeGeometry(shape, 1);
    g.rotateX(-Math.PI / 2);
    g.translate(0, TOP, 0);
    flags.add(g, null, { uv: 0.9, color: 0xcab894, shade: (p, _n, c) => c.multiplyScalar(0.9 + fbm2(p.x * 0.7, p.z * 0.7, 3, 3) * 0.4) });
  }

  // --- The parapet, cut with embrasures (flared outward), broken at the breach -----------------------------------------
  const guns: { p: THREE.Vector3; ry: number }[] = [];
  let evening = 0;
  const breach = { a: edgePoint(BREACH.edge, BREACH.t - BREACH.w / 2 / POLY[0].distanceTo(POLY[1])), b: edgePoint(BREACH.edge, BREACH.t + BREACH.w / 2 / POLY[0].distanceTo(POLY[1])) };
  {
    const t = new Tris();
    for (let i = 0; i < N; i++) {
      const a = POLY[i];
      const b = POLY[(i + 1) % N];
      const ia = inner[i];
      const ib = inner[(i + 1) % N];
      const len = a.distanceTo(b);
      const n = NORMALS[i];
      // cuts along the edge: [t0, t1] gaps in outer and inner terms
      const gaps: { o0: number; o1: number; i0: number; i1: number; sill: number }[] = [];
      for (const e of EMBRASURES)
        if (e.edge === i) {
          const wo = 1.15 / len;
          const wi = 0.62 / len;
          gaps.push({ o0: e.t - wo / 2, o1: e.t + wo / 2, i0: e.t - wi / 2, i1: e.t + wi / 2, sill: SILL });
          const p = a.clone().lerp(b, e.t).addScaledVector(n, -TH - 0.5);
          if (e.evening) evening = guns.length;
          guns.push({ p: V(p.x, TOP, p.y), ry: edgeYaw(i) });
        }
      if (i === BREACH.edge) {
        const w = BREACH.w / len;
        gaps.push({ o0: BREACH.t - w / 2, o1: BREACH.t + w / 2, i0: BREACH.t - w / 2 + 0.05, i1: BREACH.t + w / 2 - 0.05, sill: -0.55 });
      }
      gaps.sort((p, q) => p.o0 - q.o0);
      // project a point on the outer line to the inner line (straight in along the normal)
      const innerAt = (u: number) => a.clone().lerp(b, u).addScaledVector(n, -TH);
      let po = a.clone();
      let pi = ia.clone();
      for (const g of gaps) {
        const o0 = a.clone().lerp(b, g.o0);
        const i0 = innerAt(g.i0);
        parapetBlock(t, po, o0, i0, pi, TOP, TOP + PH - 0.08, TOP + PH);
        const o1 = a.clone().lerp(b, g.o1);
        const i1 = innerAt(g.i1);
        // the sill (the embrasure's floor), or the breach's broken stub
        if (g.sill > 0) parapetBlock(t, o0, o1, i1, i0, TOP, TOP + g.sill - 0.05, TOP + g.sill);
        po = o1;
        pi = i1;
      }
      parapetBlock(t, po, b.clone(), ib.clone(), pi, TOP, TOP + PH - 0.08, TOP + PH);
    }
    stone.add(t.geometry(), null, { uv: 0.75, shade });
  }
  // the breach: the wall's top crumbled away below the platform, rubble at the foot, a palisade across the gap
  {
    const mid = breach.a.clone().lerp(breach.b, 0.5);
    const n = NORMALS[BREACH.edge];
    const along = breach.b.clone().sub(breach.a).normalize();
    // a dark bite out of the scarp's top (the core showing): rubble-faced, rough
    for (let k = 0; k < 14; k++) {
      const u = (k / 13 - 0.5) * BREACH.w * 1.1;
      const p = mid.clone().addScaledVector(along, u).addScaledVector(n, 0.05 + Math.sin(k * 2.1) * 0.08);
      const y = TOP - 0.15 - Math.abs(Math.sin(k * 1.7)) * 0.5 - (1 - Math.abs(u) / BREACH.w) * 0.35;
      stone.add(new THREE.DodecahedronGeometry(0.16 + (k % 3) * 0.05, 0), M(p.x, y, p.y, k, k * 0.7), { color: 0xb8a684, shade });
    }
    // fallen blocks at the foot of the wall
    for (let k = 0; k < 16; k++) {
      const u = (Math.sin(k * 3.3) * 0.5) * BREACH.w * 1.6;
      const out = 0.7 + (k % 4) * 0.35;
      const p = mid.clone().addScaledVector(along, u).addScaledVector(n, BATTER * (TOP - 1.6) + out);
      stone.add(new THREE.BoxGeometry(0.34, 0.24, 0.26).translate(0, 0.08, 0), M(p.x, 1.05 + (k % 3) * 0.12 - out * 0.35, p.y, k * 1.3, k * 0.4, k * 0.9), { color: 0xc8b896, shade });
    }
    // the palisade: rough stakes driven in along the gap, lashed to a rail
    const pal0 = breach.a.clone().addScaledVector(n, -0.55);
    const pal1 = breach.b.clone().addScaledVector(n, -0.55);
    const stakes = 11;
    for (let k = 0; k < stakes; k++) {
      const p = pal0.clone().lerp(pal1, (k + 0.5) / stakes);
      const hgt = 1.15 + Math.sin(k * 2.7) * 0.12;
      wood.add(new THREE.CylinderGeometry(0.06, 0.07, hgt, 6).translate(0, hgt / 2, 0), M(p.x, TOP - 0.45, p.y, k, Math.sin(k) * 0.05, Math.cos(k * 1.3) * 0.06), { color: 0x6a5238, uv: 2 });
      wood.add(new THREE.ConeGeometry(0.062, 0.14, 6).translate(0, 0.07, 0), M(p.x, TOP - 0.45 + hgt, p.y, k), { color: 0x5a4430 });
    }
    for (const y of [TOP + 0.05, TOP + 0.45]) wood.add(rod(V(pal0.x, y, pal0.y), V(pal1.x, y, pal1.y), 0.04, 0.04, 5), null, { color: 0x5a4430 });
  }

  // --- The sentry turret on the salient: a corbelled cone, a drum with slits, a dome ----------------------------------
  const sal = POLY[0];
  const m0 = NORMALS[4].clone().add(NORMALS[0]).normalize();
  const g0 = sal.clone().addScaledVector(m0, 0.12);
  const GB = TOP + PH - 0.04;
  const garita = V(g0.x, GB, g0.y);
  {
    const R = 0.5;
    // corbelled out over the salient: rings of moulding stepping in down the scarp
    stone.add(lathe([[0.05, -1.9], [0.18, -1.75], [0.32, -1.3], [0.42, -0.8], [R + 0.06, -0.3], [R + 0.1, -0.12], [R + 0.1, 0.0], [0, 0.0]], 18), M(g0.x, GB, g0.y), { color: 0xd8caa8, shade });
    stone.add(new THREE.CylinderGeometry(R, R, 1.6, 18, 3, true).translate(0, 0.8, 0), M(g0.x, GB, g0.y), { color: 0xe0d2b2, uv: 0.75, shade });
    stone.add(new THREE.TorusGeometry(R + 0.02, 0.05, 6, 18).rotateX(Math.PI / 2), M(g0.x, GB + 1.62, g0.y), { color: 0xe4d8bc });
    stone.add(new THREE.SphereGeometry(R + 0.03, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2), M(g0.x, GB + 1.64, g0.y), { color: 0xe4d8bc, shade });
    stone.add(lathe([[0, 0], [0.07, 0.02], [0.05, 0.12], [0.08, 0.2], [0, 0.3]], 10), M(g0.x, GB + 2.16, g0.y), { color: 0xe4d8bc });
    // slits to the sea, and the doorway to the parapet walk
    const yaw = Math.atan2(m0.x, m0.y);
    for (const a of [-1.0, 0, 1.0]) dark.add(new THREE.BoxGeometry(0.07, 0.36, 0.06), M(g0.x + Math.sin(yaw + a) * R, GB + 1.12, g0.y + Math.cos(yaw + a) * R, yaw + a), { color: 0x0a0806 });
    dark.add(new THREE.BoxGeometry(0.42, 1.2, 0.08), M(g0.x - Math.sin(yaw) * R, GB + 0.02, g0.y - Math.cos(yaw) * R, yaw), { color: 0x0e0b08 });
    // two steps up to it from the platform
    for (let k = 0; k < 2; k++) {
      const q = g0.clone().addScaledVector(m0, -(R + 0.25 + k * 0.28));
      stone.add(new THREE.BoxGeometry(0.6, 0.32 * (2 - k), 0.3).translate(0, 0.16 * (2 - k), 0), M(q.x, TOP, q.y, yaw), { color: 0xd4c6a2, shade });
    }
  }

  // --- The bell tower in the west gorge corner ----------------------------------------------------------------------------
  const tw = inner[3].clone().lerp(POLY[3], 0.15);
  const TW = 1.9;
  const towerYaw = edgeYaw(2);
  const TT = TOP + 2.7;
  const bell = new THREE.Group();
  {
    stone.add(new THREE.BoxGeometry(TW, TT - TOP, TW).translate(0, (TT - TOP) / 2, 0), M(tw.x, TOP, tw.y, towerYaw), { color: 0xd4c4a0, uv: 0.75, shade });
    stone.add(new THREE.BoxGeometry(TW + 0.16, 0.12, TW + 0.16), M(tw.x, TT, tw.y, towerYaw), { color: 0xe2d6b8 });
    // the open belfry: four piers, a pantiled pyramid roof
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const q = new THREE.Vector3(sx * (TW / 2 - 0.12), 0, sz * (TW / 2 - 0.12)).applyAxisAngle(V(0, 1, 0), towerYaw);
      stone.add(new THREE.BoxGeometry(0.2, 1.25, 0.2).translate(0, 0.62, 0), M(tw.x + q.x, TT + 0.06, tw.y + q.z, towerYaw), { color: 0xe0d2b2, shade });
    }
    tiles.add(new THREE.ConeGeometry(TW * 0.82, 0.9, 4, 1).rotateY(Math.PI / 4).translate(0, 0.45, 0), M(tw.x, TT + 1.32, tw.y, towerYaw), { color: 0xb05a36, uv: 1.2 });
    tiles.add(new THREE.BoxGeometry(TW + 0.1, 0.08, TW + 0.1), M(tw.x, TT + 1.3, tw.y, towerYaw), { color: 0x8a4a30 });
    // the bell, hung from a beam, swinging a little in the wind
    wood.add(new THREE.BoxGeometry(TW - 0.2, 0.1, 0.1), M(tw.x, TT + 1.18, tw.y, towerYaw), { color: 0x4a3424 });
    const bellGeo = lathe([[0, 0.0], [0.05, 0.0], [0.08, -0.03], [0.12, -0.2], [0.2, -0.38], [0.22, -0.42], [0.0, -0.42]], 18);
    const bm = new THREE.Mesh(bellGeo, mats.plain(0x8a6a2a, 0.35, 0.85));
    bm.castShadow = true;
    bell.add(bm);
    bell.position.set(tw.x, TT + 1.12, tw.y);
    group.add(bell);
    // a ladder up the tower's inside face
    const lp = new THREE.Vector3(0, 0, TW / 2 + 0.12).applyAxisAngle(V(0, 1, 0), towerYaw + Math.PI);
    for (const s of [-0.2, 0.2]) {
      const q = new THREE.Vector3(s, 0, 0).applyAxisAngle(V(0, 1, 0), towerYaw);
      wood.add(rod(V(tw.x + lp.x + q.x, TOP, tw.y + lp.z + q.z), V(tw.x + lp.x * 0.92 + q.x, TT + 0.3, tw.y + lp.z * 0.92 + q.z), 0.03), null, { color: 0x6a5038 });
    }
    for (let k = 1; k < 9; k++) {
      const y = TOP + k * 0.3;
      const f = 1 - (k / 9) * 0.08;
      const q = new THREE.Vector3(0.22, 0, 0).applyAxisAngle(V(0, 1, 0), towerYaw);
      wood.add(rod(V(tw.x + lp.x * f - q.x, y, tw.y + lp.z * f - q.z), V(tw.x + lp.x * f + q.x, y, tw.y + lp.z * f + q.z), 0.018), null, { color: 0x6a5038 });
    }
  }

  // --- The powder magazine: a vaulted stone store with buttresses and an iron-strapped door ---------------------------
  const magYaw = edgeYaw(2) + Math.PI;
  const mc = v2(-2.85, -4.85);
  const ML = 2.6;
  const MW = 1.7;
  const MH = 1.45;
  const rotY = (x: number, z: number, yaw: number) => new THREE.Vector3(x, 0, z).applyAxisAngle(V(0, 1, 0), yaw);
  const magazineDoor = (() => {
    stone.add(new THREE.BoxGeometry(ML, MH, MW).translate(0, MH / 2, 0), M(mc.x, TOP, mc.y, magYaw), { color: 0xd0c09c, uv: 0.75, shade });
    // the vault: a half-cylinder along the long axis, pantiled over
    const vault = new THREE.CylinderGeometry(MW / 2 + 0.06, MW / 2 + 0.06, ML + 0.12, 16, 1, false, -Math.PI / 2, Math.PI);
    vault.rotateZ(Math.PI / 2);
    tiles.add(vault, M(mc.x, TOP + MH, mc.y, magYaw), { color: 0xa85a3a, uv: 1.2 });
    for (const e of [-1, 1]) {
      const q = rotY(e * (ML / 2 + 0.02), 0, magYaw);
      stone.add(new THREE.CylinderGeometry(MW / 2, MW / 2, 0.08, 16, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2), M(mc.x + q.x, TOP + MH, mc.y + q.z, magYaw + Math.PI / 2), { color: 0xd8caa8 });
    }
    // buttresses down the long sides
    for (let k = 0; k < 3; k++)
      for (const s of [-1, 1]) {
        const q = rotY((k - 1) * 0.95, s * (MW / 2 + 0.18), magYaw);
        if (s > 0) continue;
        stone.add(new THREE.BoxGeometry(0.32, 1.3, 0.36).translate(0, 0.65, 0), M(mc.x + q.x, TOP, mc.y + q.z, magYaw, s * 0.12), { color: 0xd4c6a2, shade });
      }
    // the door on the south side, under a stone plaque with the fort's name
    const dq = rotY(0, MW / 2 + 0.02, magYaw);
    const door = V(mc.x + dq.x, TOP, mc.y + dq.z);
    const dyaw = magYaw;
    stone.add(new THREE.BoxGeometry(1.0, 1.25, 0.12).translate(0, 0.62, 0), M(door.x, TOP, door.z, dyaw), { color: 0xe4d8bc });
    wood.add(new THREE.BoxGeometry(0.74, 1.08, 0.08).translate(0, 0.54, 0), M(door.x + Math.sin(dyaw) * 0.04, TOP, door.z + Math.cos(dyaw) * 0.04, dyaw), { color: 0x3a2a1c, uv: 2 });
    for (const y of [0.2, 0.55, 0.9]) iron.add(new THREE.BoxGeometry(0.76, 0.06, 0.02), M(door.x + Math.sin(dyaw) * 0.09, TOP + y, door.z + Math.cos(dyaw) * 0.09, dyaw), { color: 0x24201c });
    for (let k = 0; k < 12; k++) iron.add(new THREE.SphereGeometry(0.018, 5, 4), M(door.x + Math.sin(dyaw) * 0.1 + Math.cos(dyaw) * ((k % 4) - 1.5) * 0.2, TOP + 0.2 + Math.floor(k / 4) * 0.35, door.z + Math.cos(dyaw) * 0.1 - Math.sin(dyaw) * ((k % 4) - 1.5) * 0.2), { color: 0x24201c });
    const plq = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.3), new THREE.MeshStandardMaterial({ map: plaqueTex(), roughness: 0.9 }));
    plq.position.set(door.x + Math.sin(dyaw) * 0.07, TOP + 1.32, door.z + Math.cos(dyaw) * 0.07);
    plq.rotation.y = dyaw;
    group.add(plq);
    return V(door.x + Math.sin(dyaw) * 0.6, TOP, door.z + Math.cos(dyaw) * 0.6);
  })();

  // --- The gate in the gorge: an arched doorway through the scarp, studded doors, a lamp over it ---------------------
  const gate = (() => {
    const n = NORMALS[GATE.edge];
    const yaw = edgeYaw(GATE.edge);
    const p = edgePoint(GATE.edge, GATE.t).addScaledVector(n, BATTER * 1.2);
    const gy = 2.35;
    const W = 1.2;
    const H = 1.75;
    stone.add(new THREE.BoxGeometry(W + 0.5, H + 0.55, 0.3).translate(0, (H + 0.55) / 2, 0), M(p.x, gy, p.y, yaw), { color: 0xe2d4b4, uv: 0.75, shade });
    dark.add(new THREE.BoxGeometry(W, H - W / 2, 0.06).translate(0, (H - W / 2) / 2, 0), M(p.x + n.x * 0.16, gy, p.y + n.y * 0.16, yaw), { color: 0x0a0806 });
    dark.add(new THREE.CircleGeometry(W / 2, 14, 0, Math.PI), M(p.x + n.x * 0.16, gy + H - W / 2, p.y + n.y * 0.16, yaw), { color: 0x0a0806 });
    stone.add(new THREE.TorusGeometry(W / 2 + 0.08, 0.09, 6, 14, Math.PI), M(p.x + n.x * 0.16, gy + H - W / 2, p.y + n.y * 0.16, yaw), { color: 0xeee2c4 });
    for (const s of [-1, 1]) {
      const q = p.clone().addScaledVector(v2(n.y, -n.x), (s * W) / 4).addScaledVector(n, 0.2);
      wood.add(new THREE.BoxGeometry(W / 2 - 0.03, H - W / 2 - 0.02, 0.06).translate(0, (H - W / 2) / 2, 0), M(q.x, gy, q.y, yaw), { color: 0x4a3222, uv: 2 });
    }
    return V(p.x + n.x * 0.5, gy, p.y + n.y * 0.5);
  })();

  // --- The flagstaff: a tall pole on a stepped base, a crosstree, stays, the halyard to a cleat -------------------------
  const sf = V(-0.85, TOP, -3.25);
  const STAFF = 6.8;
  {
    stone.add(new THREE.BoxGeometry(0.9, 0.22, 0.9).translate(0, 0.11, 0), M(sf.x, TOP, sf.z, 0.2), { color: 0xe0d2b2 });
    stone.add(new THREE.BoxGeometry(0.55, 0.22, 0.55).translate(0, 0.33, 0), M(sf.x, TOP, sf.z, 0.2), { color: 0xe4d8bc });
    wood.add(rod(V(sf.x, TOP + 0.2, sf.z), V(sf.x, TOP + STAFF, sf.z), 0.075, 0.04, 8), null, { color: 0xd8c8a8 });
    wood.add(new THREE.SphereGeometry(0.075, 8, 6), M(sf.x, TOP + STAFF + 0.05, sf.z), { color: 0xc8a050 });
    wood.add(rod(V(sf.x - 0.7, TOP + 5.0, sf.z), V(sf.x + 0.7, TOP + 5.0, sf.z), 0.03, 0.03, 5), null, { color: 0xd0c0a0 });
    // stays to three iron rings in the platform
    for (const [a, r] of [[1.05, 1.5], [3.2, 1.5], [4.9, 0.95]]) {
      const g = V(sf.x + Math.cos(a) * r, TOP + 0.02, sf.z + Math.sin(a) * r);
      iron.add(rod(V(sf.x, TOP + 5.0, sf.z), g, 0.008, 0.008, 3), null, { color: 0x3a3630 });
      iron.add(new THREE.TorusGeometry(0.05, 0.012, 4, 8).rotateX(Math.PI / 2), M(g.x, g.y + 0.01, g.z), { color: 0x2a2622 });
    }
  }
  const cleat = V(sf.x + 0.09, TOP + 1.05, sf.z + 0.02);
  wood.add(new THREE.BoxGeometry(0.04, 0.2, 0.04), M(cleat.x, cleat.y, cleat.z), { color: 0x4a3424 });
  // the flag: hoisted on the halyard (the scene moves it); streams east on the evening breeze
  const flag = new THREE.Group();
  {
    const W = 1.7;
    const H = 1.05;
    const g = new THREE.PlaneGeometry(W, H, 16, 8).translate(W / 2 + 0.05, -H / 2, 0);
    const m = new Merge();
    m.add(g, null, { wave: (p) => [0, 0, 0.15 * W, Math.min(1, Math.max(0, p.x / W)) ** 1.2, -(p.x / W) * 6, 4.6] });
    const fm = waving(new THREE.MeshStandardMaterial({ map: flagTex(), side: THREE.DoubleSide, roughness: 0.85, vertexColors: true }), shared, { key: 'fort-flag', flutter: 0.01, glow: 0.08, gust: 0.25 });
    const mesh = m.mesh(fm, true, false);
    flag.add(mesh);
    flag.position.set(sf.x, TOP + STAFF - 0.15, sf.z);
    flag.rotation.y = -0.35;
    group.add(flag);
    pickables.push(mesh);
  }

  // lantern points: on brackets by the magazine door, over the gate and on the tower
  const lamps = [
    magazineDoor.clone().add(rotY(0.7, -0.45, magYaw)).setY(TOP + 1.3),
    gate.clone().add(V(0, 2.0, 0)),
    V(tw.x, TOP + 1.9, tw.y).add(rotY(0, -(TW / 2 + 0.12), towerYaw)),
  ];

  // --- The meshes ------------------------------------------------------------------------------------------------------
  const add = (b: Batch, m: THREE.Material, cast = true) => {
    if (b.empty) return;
    const mesh = b.mesh(m, cast, true);
    group.add(mesh);
    pickables.push(mesh);
  };
  add(stone, mats.surface('ashlar', 0xffffff, { roughness: 0.95, normalScale: 1.3 }));
  add(flags, mats.surface('flags', 0xffffff, { roughness: 0.92 }), false);
  add(wood, mats.surface('planks', 0xffffff, { roughness: 0.8 }));
  add(iron, mats.plain(0xffffff, 0.55, 0.6));
  add(tiles, mats.surface('pantiles', 0xffffff, { roughness: 0.75 }));
  add(dark, mats.plain(0xffffff, 0.9));

  const breachTree = (() => {
    const p = breach.a.clone().lerp(breach.b, 0.18).addScaledVector(NORMALS[BREACH.edge], 0.25);
    return V(p.x, TOP - 0.7, p.y);
  })();

  return {
    group,
    pickables,
    guns,
    evening,
    staff: { foot: sf, top: TOP + STAFF - 0.15, flag, cleat },
    bell,
    garita,
    magazineDoor,
    magazineYaw: magYaw,
    gate,
    lamps,
    breachTree,
    breach,
    update(t: number) {
      bell.rotation.x = Math.sin(t * 0.9) * 0.04 + Math.sin(t * 2.3) * 0.015;
      bell.rotation.z = Math.sin(t * 0.7 + 1) * 0.03;
    },
  };
}
