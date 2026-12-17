import {
  THREE,
  Batch,
  Flames,
  Props,
  catenary,
  lamp,
  lanternParts,
  normalFromHeight,
  lathe,
  rng,
  rod,
  tubeAlong,
  type Halos,
  type Rig,
  type SceneContext,
} from '../../common';
import { BELL, DECK, DECK_T, FLOOR, HOUSE, HUT_A, HUT_B, LADDER, UPPER, WALK, h } from './layout';
import { barTexture, fringeTexture, signTexture, thatchTexture } from './paint';

/**
 * The Barnacle & Bell itself: pilings and decks over the shelf, the clapboard tavern with its thatched skirt roof
 * and upper storey, the sign on the roof, the bar inside, the bell on its gallows by the front steps, rope rails,
 * plank walkways to the net-maker's hut and the cookshack, ladders down to the water, and a string of lanterns
 * round the front deck. Everything is merged by material.
 */

type V3 = THREE.Vector3;
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

export interface Tavern {
  group: THREE.Group;
  pickables: THREE.Mesh[];
  /** Points the folk need: seats, the hammock, the hearth, the ladders, the net-maker's stool. */
  spots: Record<string, V3>;
  /** Light it (after it is added): the room's lamp, the lanterns, the cook's fire. */
  light(rig: Rig, halos: Halos): void;
  /** Smoke from the cookshack (world point), for the scene's Smoke. */
  chimney: V3;
  hearth: V3;
  bell: THREE.Object3D;
  update(t: number): void;
}

const WOOD = 0x9a8a72;
const DARK_WOOD = 0x6a5844;
const PILE = 0x5e5040;
const WET = 0x2e3424;
const PAINT = { teal: 0x3f7f86, green: 0x5b8f6e, red: 0x9a4a3a, cream: 0xd8cfb4, blue: 0x3a5f8a, ochre: 0xc08a3a };

/** A box from its extents. */
function box(b: Batch, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, color: THREE.ColorRepresentation, uv?: number): void {
  b.add(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), null, { color, uv });
}

/** Deck boards running along x, staggered joints, a little gap and a different grey-brown each. */
function boards(b: Batch, r: () => number, x0: number, x1: number, z0: number, z1: number, top: number, w = 0.19, base = WOOD): void {
  for (let z = z0; z < z1 - 0.02; z += w) {
    const zw = Math.min(w, z1 - z);
    let x = x0 - r() * 1.2;
    while (x < x1) {
      const len = 1.6 + r() * 1.8;
      const a = Math.max(x, x0);
      const e = Math.min(x + len, x1);
      if (e - a > 0.08) {
        const c = new THREE.Color(base).multiplyScalar(0.78 + r() * 0.34).offsetHSL((r() - 0.5) * 0.02, (r() - 0.5) * 0.06, 0);
        const g = new THREE.BoxGeometry(e - a - 0.012, DECK_T * 0.45, zw - 0.014).translate((a + e) / 2, top - DECK_T * 0.225 - r() * 0.006, z + zw / 2);
        b.add(g, null, { color: c });
      }
      x += len;
    }
  }
}

/**
 * A hipped roof of thatch over a rectangle: eaves at yE, ridge `rise` above, a thick fringe at the eaves, and a
 * ridge cap. UVs run along the eaves (u) and up the slope (v), so the courses lie level.
 */
function hipRoof(th: Batch, cap: Batch, fringeB: Batch, x0: number, x1: number, z0: number, z1: number, yE: number, rise: number, color: THREE.ColorRepresentation, fringe = 0.2): void {
  const alongX = x1 - x0 >= z1 - z0;
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  const half = Math.min(x1 - x0, z1 - z0) / 2;
  const yR = yE + rise;
  const r0 = alongX ? v(x0 + half, yR, cz) : v(cx, yR, z0 + half);
  const r1 = alongX ? v(x1 - half, yR, cz) : v(cx, yR, z1 - half);
  const c00 = v(x0, yE, z0);
  const c10 = v(x1, yE, z0);
  const c11 = v(x1, yE, z1);
  const c01 = v(x0, yE, z1);
  const pos: number[] = [];
  const uv: number[] = [];
  const U = 1 / 1.3;
  const Vs = 1 / 1.0;
  /** A face from an eave edge (a → b) up to the ridge points (pa above a's end, pb above b's end). */
  const face = (a: V3, b: V3, pa: V3, pb: V3) => {
    const dir = b.clone().sub(a);
    const len = dir.length();
    dir.normalize();
    const uOf = (p: V3) => p.clone().sub(a).dot(dir) * U;
    const slope = (p: V3) => {
      // distance up the slope from the eave line
      const foot = a.clone().addScaledVector(dir, p.clone().sub(a).dot(dir));
      return p.distanceTo(foot) * Vs;
    };
    const tri = (p: V3, q: V3, s: V3) => {
      for (const k of [p, q, s]) {
        pos.push(k.x, k.y, k.z);
        uv.push(uOf(k), slope(k));
      }
    };
    tri(a, b, pb);
    if (pa.distanceTo(pb) > 1e-4) tri(a, pb, pa);
    void len;
  };
  if (alongX) {
    face(c01, c11, r0, r1); // front (+z)
    face(c10, c00, r1, r0); // back
    face(c11, c10, r1, r1); // east
    face(c00, c01, r0, r0); // west
  } else {
    face(c11, c10, r1, r0); // east
    face(c00, c01, r0, r1); // west
    face(c01, c11, r1, r1); // front
    face(c10, c00, r0, r0); // back
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(Array.from({ length: pos.length / 3 }, (_, i) => i));
  g.computeVertexNormals();
  th.add(g, null, { color });
  // the thick fringe along the eaves, and the eaves' underside
  const fr = (a: V3, b: V3) => {
    const d = b.clone().sub(a);
    const n = v(d.z, 0, -d.x).normalize().multiplyScalar(-1);
    const L = d.length();
    const gg = new THREE.PlaneGeometry(L, fringe * 1.6, Math.max(1, Math.round(L * 2)), 1);
    const uvA = gg.attributes.uv;
    for (let i = 0; i < uvA.count; i++) uvA.setX(i, uvA.getX(i) * L * 0.9);
    const m = new THREE.Matrix4().lookAt(new THREE.Vector3(), n, v(0, 1, 0));
    m.setPosition(a.clone().add(b).multiplyScalar(0.5).add(v(0, -fringe * 0.8 + 0.04, 0)).addScaledVector(n, 0.015));
    // lookAt points -z at the target: turn the plane to face outward
    gg.rotateY(Math.PI);
    fringeB.add(gg, m, { color: new THREE.Color(color).multiplyScalar(1.15) });
  };
  fr(c01, c11);
  fr(c11, c10);
  fr(c10, c00);
  fr(c00, c01);
  cap.add(new THREE.BoxGeometry(x1 - x0, 0.03, z1 - z0).translate(cx, yE - fringe + 0.03, cz), null, { color: 0x3a2e22 });
  // ridge and hip caps: bundled thatch
  const caps: [V3, V3][] = [
    [r0, r1],
    [c00, r0],
    [c01, r0],
    [c10, r1],
    [c11, r1],
  ];
  for (const [a, b] of caps) if (a.distanceTo(b) > 0.05) cap.add(rod(a.clone().add(v(0, 0.05, 0)), b.clone().add(v(0, 0.05, 0)), 0.075, 0.075, 6), null, { color: new THREE.Color(color).multiplyScalar(0.62) });
}

/** A skirt of thatch round a storey: from the outer eaves (yO) up to where it meets the upper walls (yI). */
function skirtRoof(th: Batch, cap: Batch, fringeB: Batch, o: { x0: number; x1: number; z0: number; z1: number }, i: { x0: number; x1: number; z0: number; z1: number }, yO: number, yI: number, color: THREE.ColorRepresentation, fringe = 0.2): void {
  const O = [v(o.x0, yO, o.z1), v(o.x1, yO, o.z1), v(o.x1, yO, o.z0), v(o.x0, yO, o.z0)];
  const I = [v(i.x0, yI, i.z1), v(i.x1, yI, i.z1), v(i.x1, yI, i.z0), v(i.x0, yI, i.z0)];
  const pos: number[] = [];
  const uv: number[] = [];
  for (let k = 0; k < 4; k++) {
    const a = O[k];
    const b = O[(k + 1) % 4];
    const pa = I[k];
    const pb = I[(k + 1) % 4];
    const dir = b.clone().sub(a).normalize();
    const put = (p: V3) => {
      const foot = a.clone().addScaledVector(dir, p.clone().sub(a).dot(dir));
      pos.push(p.x, p.y, p.z);
      uv.push(p.clone().sub(a).dot(dir) / 1.3, p.distanceTo(foot));
    };
    put(a);
    put(b);
    put(pb);
    put(a);
    put(pb);
    put(pa);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(Array.from({ length: pos.length / 3 }, (_, i) => i));
  g.computeVertexNormals();
  th.add(g, null, { color });
  for (let k = 0; k < 4; k++) {
    const a = O[k];
    const b = O[(k + 1) % 4];
    const d = b.clone().sub(a);
    const n = v(d.z, 0, -d.x).normalize().multiplyScalar(-1);
    const L = d.length();
    const gg = new THREE.PlaneGeometry(L, fringe * 1.6, Math.max(1, Math.round(L * 2)), 1).rotateY(Math.PI);
    const uvA = gg.attributes.uv;
    for (let i = 0; i < uvA.count; i++) uvA.setX(i, uvA.getX(i) * L * 0.9);
    const m = new THREE.Matrix4().lookAt(new THREE.Vector3(), n, v(0, 1, 0));
    m.setPosition(a.clone().add(b).multiplyScalar(0.5).add(v(0, -fringe * 0.8 + 0.04, 0)).addScaledVector(n, 0.015));
    fringeB.add(gg, m, { color: new THREE.Color(color).multiplyScalar(1.15) });
    cap.add(rod(a.clone().add(v(0, 0.04, 0)), I[k].clone().add(v(0, 0.04, 0)), 0.06, 0.06, 6), null, { color: new THREE.Color(color).multiplyScalar(0.62) });
  }
  // underside of the skirt
  const ring = new THREE.Shape([new THREE.Vector2(o.x0, o.z0), new THREE.Vector2(o.x1, o.z0), new THREE.Vector2(o.x1, o.z1), new THREE.Vector2(o.x0, o.z1)]);
  ring.holes.push(new THREE.Path([new THREE.Vector2(i.x0, i.z0), new THREE.Vector2(i.x0, i.z1), new THREE.Vector2(i.x1, i.z1), new THREE.Vector2(i.x1, i.z0)]));
  const under = new THREE.ShapeGeometry(ring).rotateX(Math.PI / 2).translate(0, yO - fringe + 0.03, 0);
  cap.add(under, null, { color: 0x3a2e22 });
}

interface Opening {
  /** Centre along the wall, width, sill and head heights (above the floor). */
  c: number;
  w: number;
  y0: number;
  y1: number;
  shutters?: number;
}

/**
 * A clapboard wall along x (at z, outer face toward `out`) or along z, from a to b, floor y0, height H, with
 * openings: framed, and shuttered windows with their shutters swung open.
 */
function wall(
  b: { wood: Batch; paint: Batch; clap: Batch },
  along: 'x' | 'z',
  a: number,
  e: number,
  at: number,
  out: 1 | -1,
  y0: number,
  H: number,
  ops: Opening[],
  color: THREE.ColorRepresentation,
  r: () => number,
): void {
  const T = 0.1;
  const put = (u0: number, u1: number, h0: number, h1: number, c: THREE.ColorRepresentation = color, t = T, off = 0, lap = false) => {
    if (u1 - u0 < 0.01 || h1 - h0 < 0.01) return;
    const w0 = at - (out * t) / 2 + out * off;
    if (!lap) {
      if (along === 'x') box(b.clap, u0, u1, y0 + h0, y0 + h1, w0 - t / 2, w0 + t / 2, c);
      else box(b.clap, w0 - t / 2, w0 + t / 2, y0 + h0, y0 + h1, u0, u1, c);
      return;
    }
    // the core, set back, and lapped weatherboards over it, each a slightly different tone
    const core = t - 0.03;
    const wc = at - out * (0.03 + core / 2);
    if (along === 'x') box(b.clap, u0, u1, y0 + h0, y0 + h1, wc - core / 2, wc + core / 2, new THREE.Color(c).multiplyScalar(0.7));
    else box(b.clap, wc - core / 2, wc + core / 2, y0 + h0, y0 + h1, u0, u1, new THREE.Color(c).multiplyScalar(0.7));
    const BH = 0.17;
    const n = Math.max(1, Math.round((h1 - h0) / BH));
    const bh = (h1 - h0) / n;
    for (let k = 0; k < n; k++) {
      const yc = y0 + h0 + (k + 0.5) * bh;
      const col = new THREE.Color(c).multiplyScalar(0.86 + r() * 0.2).offsetHSL(0, (r() - 0.5) * 0.04, 0);
      const ws = at - out * 0.016;
      if (along === 'x') b.clap.add(new THREE.BoxGeometry(u1 - u0, bh + 0.012, 0.024).rotateX(-0.075 * out).translate((u0 + u1) / 2, yc, ws), null, { color: col });
      else b.clap.add(new THREE.BoxGeometry(0.024, bh + 0.012, u1 - u0).rotateZ(0.075 * out).translate(ws, yc, (u0 + u1) / 2), null, { color: col });
    }
  };
  const sorted = [...ops].sort((p, q) => p.c - q.c);
  let u = a;
  for (const o of sorted) {
    put(u, o.c - o.w / 2, 0, H, color, T, 0, true);
    put(o.c - o.w / 2, o.c + o.w / 2, 0, o.y0, color, T, 0, true);
    put(o.c - o.w / 2, o.c + o.w / 2, o.y1, H, color, T, 0, true);
    u = o.c + o.w / 2;
  }
  put(u, e, 0, H, color, T, 0, true);
  // corner posts and a sill board, darker
  const post = (uu: number) => {
    if (along === 'x') box(b.clap, uu - 0.07, uu + 0.07, y0, y0 + H, at - (out > 0 ? 0.12 : -0.02), at + (out > 0 ? 0.02 : 0.12), DARK_WOOD);
    else box(b.clap, at - (out > 0 ? 0.12 : -0.02), at + (out > 0 ? 0.02 : 0.12), y0, y0 + H, uu - 0.07, uu + 0.07, DARK_WOOD);
  };
  post(a + 0.06);
  post(e - 0.06);
  put(a, e, H - 0.12, H, DARK_WOOD, 0.13, 0.015);
  put(a, e, 0, 0.14, DARK_WOOD, 0.13, 0.015);
  // frames and shutters
  for (const o of sorted) {
    const F = 0.06;
    const fc = PAINT.cream;
    const lo = o.c - o.w / 2;
    const hi = o.c + o.w / 2;
    const frame = (u0: number, u1: number, h0: number, h1: number) => {
      const w0 = at + out * 0.015;
      if (along === 'x') box(b.paint, u0, u1, y0 + h0, y0 + h1, w0 - 0.035, w0 + 0.035, fc);
      else box(b.paint, w0 - 0.035, w0 + 0.035, y0 + h0, y0 + h1, u0, u1, fc);
    };
    frame(lo - F, lo, o.y0 - F, o.y1 + F);
    frame(hi, hi + F, o.y0 - F, o.y1 + F);
    frame(lo - F, hi + F, o.y1, o.y1 + F);
    if (o.y0 > 0.05) frame(lo - F - 0.03, hi + F + 0.03, o.y0 - F - 0.02, o.y0);
    if (o.shutters !== undefined) {
      // swung open, standing a little off the wall either side of the window, louvred
      const sc = new THREE.Color(o.shutters).multiplyScalar(0.85 + r() * 0.25);
      const sw = o.w / 2;
      const hgt = o.y1 - o.y0;
      const frameM = along === 'x' ? new THREE.Matrix4() : new THREE.Matrix4().makeTranslation(at, 0, 0).multiply(new THREE.Matrix4().makeRotationY(-Math.PI / 2));
      const outL = along === 'x' ? out : -out;
      const wL = along === 'x' ? at : 0;
      for (const side of [-1, 1]) {
        const hinge = side < 0 ? lo - F : hi + F;
        const th = -side * (0.18 + r() * 0.2) * outL;
        const m = frameM
          .clone()
          .multiply(new THREE.Matrix4().makeTranslation(hinge, y0 + (o.y0 + o.y1) / 2, wL + outL * 0.045))
          .multiply(new THREE.Matrix4().makeRotationY(th));
        b.paint.add(new THREE.BoxGeometry(sw, hgt, 0.03).translate((side * sw) / 2, 0, 0), m, { color: sc });
        for (let k = 0; k < 6; k++)
          b.paint.add(new THREE.BoxGeometry(sw * 0.78, 0.018, 0.045).rotateX(0.55).translate((side * sw) / 2, -hgt / 2 + 0.09 + (k * (hgt - 0.18)) / 5, outL * 0.015), m, { color: sc.clone().multiplyScalar(0.85) });
      }
    }
  }
}

/** Rope rails on posts along a run of deck edge, with gaps; two ropes, sagging between posts. */
function rail(b: { wood: Batch; rope: Batch }, a: V3, e: V3, top: number, gaps: [number, number][] = [], step = 1.25): void {
  const L = a.distanceTo(e);
  const dir = e.clone().sub(a).normalize();
  // the runs between gaps (in distance along the edge)
  const runs: [number, number][] = [];
  let s = 0;
  for (const [g0, g1] of [...gaps].sort((p, q) => p[0] - q[0])) {
    if (g0 > s) runs.push([s, g0]);
    s = Math.max(s, g1);
  }
  if (s < L) runs.push([s, L]);
  for (const [r0, r1] of runs) {
    const n = Math.max(1, Math.round((r1 - r0) / step));
    const posts: V3[] = [];
    for (let k = 0; k <= n; k++) posts.push(a.clone().addScaledVector(dir, r0 + ((r1 - r0) * k) / n));
    for (const p of posts) b.wood.add(new THREE.CylinderGeometry(0.045, 0.055, 1.05, 6).translate(p.x, top + 0.45, p.z), null, { color: DARK_WOOD });
    for (const hy of [0.5, 0.92])
      for (let k = 0; k < posts.length - 1; k++) {
        const pts = catenary(posts[k].clone().setY(top + hy), posts[k + 1].clone().setY(top + hy), 0.06, 10);
        b.rope.add(tubeAlong(pts, 0.017, 4), null, { color: 0xb8a27a });
      }
  }
}

/** A ladder from (x, top, z) down to y bottom, its rails along y, facing `ry`. */
function ladder(b: Batch, p: V3, bottom: number, ry: number, w = 0.46): void {
  const m = new THREE.Matrix4().makeRotationY(ry).setPosition(p.x, 0, p.z);
  const H = p.y + 0.9 - bottom;
  for (const s of [-1, 1]) b.add(new THREE.BoxGeometry(0.06, H, 0.07).translate((s * w) / 2, bottom + H / 2, 0), m, { color: DARK_WOOD });
  for (let y = p.y - 0.02; y > bottom + 0.1; y -= 0.3) b.add(new THREE.CylinderGeometry(0.022, 0.022, w, 6).rotateZ(Math.PI / 2).translate(0, y, 0), m, { color: WOOD });
}

/** A pile (round post) from the bed up to the deck's underside, with a slimy, barnacled band at the tide line. */
function pile(wood: Batch, slime: Batch, x: number, z: number, top: number, r: () => number, R = 0.1): void {
  const bed = h(x, z) - 0.3;
  const lx = (r() - 0.5) * 0.04;
  const lz = (r() - 0.5) * 0.04;
  wood.add(new THREE.CylinderGeometry(R * 0.95, R, top - 0.3, 8).translate(0, (top - 0.3) / 2 + 0.3, 0), new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(lx, 0, lz)).setPosition(x, 0, z), {
    color: new THREE.Color(PILE).multiplyScalar(0.8 + r() * 0.35),
    uv: 2,
  });
  if (bed < 0.3) {
    const H = 0.3 - bed + 0.12;
    slime.add(new THREE.CylinderGeometry(R * 1.12, R * 1.18, H, 8, 1).translate(0, bed + H / 2, 0), new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(lx, 0, lz)).setPosition(x, 0, z), {
      color: WET,
      shade: (p, _n, c) => {
        // green weed low down, pale barnacle crust at the waterline
        if (p.y > 0.2) c.lerp(new THREE.Color(0x9a9478), 0.65);
        else if (p.y > -0.05) c.lerp(new THREE.Color(0x56603a), 0.4);
      },
    });
  }
}

export function buildTavern(ctx: SceneContext): Tavern {
  const { mats, shared } = ctx;
  const r = rng(77);
  const wood = new Batch();
  const deck = new Batch();
  const clap = new Batch();
  const paint = new Batch();
  const slime = new Batch();
  const rope = new Batch();
  const thatch = new Batch();
  const thatch2 = new Batch();
  const cap = new Batch();
  const fringe = new Batch();
  const iron = new Batch();
  const bronze = new Batch();
  const crust = new Batch();
  const glow = new Batch();
  const glass = new Batch();
  const dark = new Batch();
  const clay = new Batch();
  const B = { wood, paint, rope, clap };
  const spots: Record<string, V3> = {};
  const deckUnder = FLOOR - DECK_T;

  // --- pilings, bearers and bracing under the main deck -----------------------------------------------------------
  const xs = [-3.3, -1.8, -0.3, 1.2, 2.7, 4.2, 5.5];
  const zs = [-5.1, -3.4, -1.7, 0.0, 1.5];
  for (const x of xs) for (const z of zs) pile(wood, slime, x + (r() - 0.5) * 0.12, z + (r() - 0.5) * 0.12, deckUnder - 0.2, r, 0.11);
  for (const z of zs) box(wood, DECK.x0 - 0.05, DECK.x1 + 0.05, deckUnder - 0.22, deckUnder, z - 0.08, z + 0.08, DARK_WOOD, 1);
  for (const x of xs) box(wood, x - 0.06, x + 0.06, deckUnder - 0.12, deckUnder - 0.0, DECK.z0, DECK.z1, DARK_WOOD, 1);
  // X-bracing between the front and side piles (where the view sees under the deck)
  const brace = (a: V3, b: V3) => wood.add(rod(a, b, 0.035, 0.035, 4), null, { color: DARK_WOOD });
  for (let i = 0; i < xs.length - 1; i++) {
    const z = zs[zs.length - 1] + 0.12;
    brace(v(xs[i], 0.15, z), v(xs[i + 1], deckUnder - 0.3, z));
    if (i % 2 === 0) brace(v(xs[i + 1], 0.15, z), v(xs[i], deckUnder - 0.3, z));
  }
  for (let k = 0; k < zs.length - 1; k++) {
    brace(v(xs[xs.length - 1] + 0.12, 0.15, zs[k]), v(xs[xs.length - 1] + 0.12, deckUnder - 0.3, zs[k + 1]));
    brace(v(xs[0] - 0.12, 0.15, zs[k + 1]), v(xs[0] - 0.12, deckUnder - 0.3, zs[k]));
  }
  // the deck: boards, and a fascia board round the edge
  boards(deck, r, DECK.x0, DECK.x1, DECK.z0, DECK.z1, FLOOR);
  box(wood, DECK.x0 - 0.04, DECK.x1 + 0.04, FLOOR - DECK_T - 0.08, FLOOR - 0.02, DECK.z1 - 0.01, DECK.z1 + 0.04, DARK_WOOD, 1);
  box(wood, DECK.x0 - 0.04, DECK.x1 + 0.04, FLOOR - DECK_T - 0.08, FLOOR - 0.02, DECK.z0 - 0.04, DECK.z0 + 0.01, DARK_WOOD, 1);
  box(wood, DECK.x0 - 0.04, DECK.x0 + 0.01, FLOOR - DECK_T - 0.08, FLOOR - 0.02, DECK.z0, DECK.z1, DARK_WOOD, 1);
  box(wood, DECK.x1 - 0.01, DECK.x1 + 0.04, FLOOR - DECK_T - 0.08, FLOOR - 0.02, DECK.z0, DECK.z1, DARK_WOOD, 1);

  // --- the ground floor: clapboard walls, washed teal, with a wide door and shuttered windows ----------------------
  const wallC = 0x86a29a;
  const H = HOUSE;
  const door = { c: 1.55, w: 1.15, y0: 0, y1: 1.95 };
  wall(B, 'x', H.x0, H.x1, H.z1, 1, FLOOR, H.wall, [door, { c: -0.2, w: 0.85, y0: 0.85, y1: 1.65, shutters: PAINT.red }, { c: 3.25, w: 0.85, y0: 0.85, y1: 1.65, shutters: PAINT.red }], wallC, r);
  wall(B, 'x', H.x0, H.x1, H.z0, -1, FLOOR, H.wall, [{ c: 1.5, w: 0.8, y0: 0.9, y1: 1.6, shutters: PAINT.red }], wallC, r);
  wall(B, 'z', H.z0, H.z1, H.x1, 1, FLOOR, H.wall, [{ c: -2.8, w: 0.85, y0: 0.85, y1: 1.65, shutters: PAINT.red }], wallC, r);
  wall(B, 'z', H.z0, H.z1, H.x0, -1, FLOOR, H.wall, [{ c: -2.0, w: 0.85, y0: 0.85, y1: 1.65, shutters: PAINT.red }, { c: -3.8, w: 0.9, y0: 0, y1: 1.9 }], wallC, r);
  // the doors, swung open inward against the wall
  for (const s of [-1, 1]) {
    const hx = door.c + (s * door.w) / 2;
    paint.add(new THREE.BoxGeometry(door.w / 2, 1.9, 0.05).translate((-s * door.w) / 4, 0.95, 0), new THREE.Matrix4().makeRotationY(-s * 1.45).setPosition(hx - s * 0.03, FLOOR, H.z1 - 0.12), { color: PAINT.green });
  }
  // the room: ceiling, the inner floor's darker boards, the bar counter and the back-bar
  box(dark, H.x0 + 0.1, H.x1 - 0.1, FLOOR + H.wall - 0.06, FLOOR + H.wall - 0.02, H.z0 + 0.1, H.z1 - 0.1, 0x3a2a1c);
  for (let x = H.x0 + 0.5; x < H.x1; x += 1.1) box(dark, x - 0.06, x + 0.06, FLOOR + H.wall - 0.22, FLOOR + H.wall - 0.06, H.z0 + 0.1, H.z1 - 0.1, 0x4a3422);
  box(wood, 0.0, 3.3, FLOOR, FLOOR + 1.05, -3.85, -3.35, 0x6a4a30, 1.5);
  box(wood, -0.05, 3.35, FLOOR + 1.05, FLOOR + 1.11, -3.9, -3.28, 0x5a3a22, 1.5);
  const barMat = new THREE.MeshStandardMaterial({ map: barTexture(), roughness: 0.55, color: 0xbbbbbb });
  const back = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 1.5), barMat);
  back.position.set(1.65, FLOOR + 1.6, H.z0 + 0.105);
  back.receiveShadow = true;
  // barrels on a rack, end-on, behind the counter's east end
  for (let k = 0; k < 2; k++) wood.add(new THREE.CylinderGeometry(0.2, 0.2, 0.5, 12).rotateX(Math.PI / 2).translate(3.75, FLOOR + 0.25 + k * 0.42, -4.2), null, { color: 0x7a5a3a, uv: 2 });
  // stools at the bar
  for (let k = 0; k < 4; k++) {
    const x = 0.4 + k * 0.85;
    wood.add(new THREE.CylinderGeometry(0.17, 0.15, 0.05, 10).translate(x, FLOOR + 0.72, -3.05), null, { color: 0x5a3a22 });
    for (let q = 0; q < 3; q++) {
      const a = (q / 3) * Math.PI * 2;
      wood.add(rod(v(x + Math.cos(a) * 0.12, FLOOR, -3.05 + Math.sin(a) * 0.12), v(x + Math.cos(a) * 0.06, FLOOR + 0.7, -3.05 + Math.sin(a) * 0.06), 0.018, 0.018, 4), null, { color: 0x4a3020 });
    }
  }
  // a table inside, by the east window
  box(wood, 3.0, 3.9, FLOOR + 0.72, FLOOR + 0.77, -2.4, -1.6, 0x6a4a30);
  for (const [dx, dz] of [
    [3.1, -2.3],
    [3.8, -2.3],
    [3.1, -1.7],
    [3.8, -1.7],
  ])
    box(wood, dx - 0.03, dx + 0.03, FLOOR, FLOOR + 0.72, dz - 0.03, dz + 0.03, 0x4a3020);
  spots.bartender = v(1.6, FLOOR, -4.1);
  spots.room = v(1.6, FLOOR + 2.0, -2.6);
  {
    const m = new THREE.Matrix4().makeTranslation(1.6, FLOOR + 1.82, -2.6);
    lanternParts(iron, glow, m, 0.8);
    rope.add(new THREE.CylinderGeometry(0.005, 0.005, 0.38, 3).translate(1.6, FLOOR + H.wall - 0.25, -2.6), null, { color: 0x222222 });
  }

  // --- the upper storey: ochre-washed clapboard, little windows, its floor ------------------------------------------
  const U = UPPER;
  const upC = 0xc4a46a;
  wall(B, 'x', U.x0, U.x1, U.z1, 1, U.y0, U.wall, [{ c: 0.55, w: 0.6, y0: 0.85, y1: 1.5, shutters: PAINT.blue }, { c: 2.45, w: 0.6, y0: 0.85, y1: 1.5, shutters: PAINT.blue }], upC, r);
  wall(B, 'x', U.x0, U.x1, U.z0, -1, U.y0, U.wall, [{ c: 1.5, w: 0.6, y0: 0.85, y1: 1.5, shutters: PAINT.blue }], upC, r);
  wall(B, 'z', U.z0, U.z1, U.x1, 1, U.y0, U.wall, [{ c: -2.95, w: 0.6, y0: 0.85, y1: 1.5, shutters: PAINT.blue }], upC, r);
  wall(B, 'z', U.z0, U.z1, U.x0, -1, U.y0, U.wall, [{ c: -2.95, w: 0.6, y0: 0.85, y1: 1.5, shutters: PAINT.blue }], upC, r);
  box(dark, U.x0, U.x1, U.y0 - 0.1, U.y0, U.z0, U.z1, 0x2a1e14);
  box(dark, U.x0 + 0.1, U.x1 - 0.1, U.y0 + U.wall - 0.04, U.y0 + U.wall, U.z0 + 0.1, U.z1 - 0.1, 0x2a1e14);

  // --- the roofs: a skirt of thatch round the ground floor, a hipped roof on top -------------------------------------
  const TH = 0xa89474;
  skirtRoof(thatch, cap, fringe, { x0: H.x0 - 0.42, x1: H.x1 + 0.42, z0: H.z0 - 0.42, z1: H.z1 + 0.42 }, U, FLOOR + H.wall - 0.1, U.y0 + 0.5, TH, 0.22);
  hipRoof(thatch, cap, fringe, U.x0 - 0.42, U.x1 + 0.42, U.z0 - 0.42, U.z1 + 0.42, U.y0 + U.wall, 1.55, TH, 0.22);
  // a weathervane: a fish on a rod, on the ridge
  const vane = new THREE.Group();
  {
    const ridgeY = U.y0 + U.wall + 1.55 + 0.05;
    iron.add(new THREE.CylinderGeometry(0.015, 0.015, 0.7, 5).translate(1.5, ridgeY + 0.35, (U.z0 + U.z1) / 2), null, { color: 0x2a2a2a });
    const fish = new THREE.Shape();
    fish.moveTo(-0.28, 0);
    fish.quadraticCurveTo(-0.05, 0.12, 0.2, 0.02);
    fish.lineTo(0.3, 0.09);
    fish.lineTo(0.28, -0.08);
    fish.lineTo(0.2, -0.02);
    fish.quadraticCurveTo(-0.05, -0.12, -0.28, 0);
    const fm = new THREE.Mesh(new THREE.ExtrudeGeometry(fish, { depth: 0.012, bevelEnabled: false }).translate(0, 0, -0.006), mats.plain(0x5a8a7a, 0.4, 0.8));
    fm.castShadow = true;
    vane.add(fm);
    vane.position.set(1.5, ridgeY + 0.62, (U.z0 + U.z1) / 2);
  }

  // --- the sign, standing on the front of the skirt roof ----------------------------------------------------------------
  const signMat = new THREE.MeshStandardMaterial({ map: signTexture(), roughness: 0.75 });
  const sign = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.73, 0.06), [mats.plain(0x24403d, 0.8), mats.plain(0x24403d, 0.8), mats.plain(0x24403d, 0.8), mats.plain(0x24403d, 0.8), signMat, mats.plain(0x3a3024, 0.8)]);
  sign.position.set(1.5, FLOOR + H.wall + 0.6, H.z1 - 0.12);
  sign.rotation.x = -0.12;
  sign.castShadow = true;
  for (const s of [-1, 1]) box(wood, 1.5 + s * 0.95 - 0.04, 1.5 + s * 0.95 + 0.04, FLOOR + H.wall - 0.1, FLOOR + H.wall + 0.55, H.z1 - 0.24, H.z1 - 0.16, DARK_WOOD);

  // --- the porch over the door: a little lean-to on two posts, and a bench by the wall -----------------------------------
  {
    const z1 = H.z1 + 1.05;
    for (const x of [door.c - 0.95, door.c + 0.95]) box(wood, x - 0.06, x + 0.06, FLOOR, FLOOR + 2.3, z1 - 0.06, z1 + 0.06, DARK_WOOD);
    box(wood, door.c - 1.05, door.c + 1.05, FLOOR + 2.24, FLOOR + 2.36, z1 - 0.07, z1 + 0.07, DARK_WOOD);
    hipRoof(thatch2, cap, fringe, door.c - 1.2, door.c + 1.2, H.z1 - 0.1, z1 + 0.3, FLOOR + 2.36, 0.55, 0xa08c6c, 0.16);
    spots.porch = v(door.c, FLOOR, z1);
  }
  box(wood, -1.0, 0.5, FLOOR + 0.42, FLOOR + 0.47, H.z1 + 0.06, H.z1 + 0.42, 0x6a4a30);
  for (const x of [-0.9, 0.4]) box(wood, x - 0.03, x + 0.03, FLOOR, FLOOR + 0.42, H.z1 + 0.1, H.z1 + 0.38, 0x4a3020);
  spots.bench = v(-0.25, FLOOR + 0.47, H.z1 + 0.24);

  // --- tables on the front deck ---------------------------------------------------------------------------------------------
  // A: a barrel table with two stools (west); B: a long table with benches (east); C: a small square table (middle)
  const tableTop = FLOOR + 0.78;
  const barrelTable = (x: number, z: number) => {
    wood.add(new THREE.CylinderGeometry(0.27, 0.3, 0.74, 12).translate(x, FLOOR + 0.37, z), null, { color: 0x7a5a3a, uv: 2 });
    for (const y of [0.1, 0.64]) iron.add(new THREE.CylinderGeometry(0.305, 0.305, 0.04, 12, 1, true).translate(x, FLOOR + y, z), null, { color: 0x2a2622 });
    wood.add(new THREE.CylinderGeometry(0.46, 0.46, 0.05, 16).translate(x, tableTop - 0.02, z), null, { color: 0x6a4a30 });
  };
  const stool = (x: number, z: number, top = 0.46) => {
    wood.add(new THREE.CylinderGeometry(0.17, 0.16, 0.05, 10).translate(x, FLOOR + top - 0.025, z), null, { color: 0x5a3a22 });
    for (let q = 0; q < 3; q++) {
      const a = (q / 3) * Math.PI * 2 + 0.4;
      wood.add(rod(v(x + Math.cos(a) * 0.14, FLOOR, z + Math.sin(a) * 0.14), v(x + Math.cos(a) * 0.08, FLOOR + top - 0.04, z + Math.sin(a) * 0.08), 0.018, 0.018, 4), null, { color: 0x4a3020 });
    }
  };
  const TA = v(-2.35, FLOOR, -0.1);
  barrelTable(TA.x, TA.z);
  stool(TA.x - 0.62, TA.z + 0.18);
  stool(TA.x + 0.55, TA.z + 0.35);
  spots.seatA1 = v(TA.x - 0.62, FLOOR + 0.46, TA.z + 0.18);
  spots.seatA2 = v(TA.x + 0.55, FLOOR + 0.46, TA.z + 0.35);
  spots.tableA = v(TA.x, tableTop, TA.z);
  const TB = v(3.65, FLOOR, 0.35);
  box(wood, TB.x - 0.85, TB.x + 0.85, tableTop - 0.05, tableTop, TB.z - 0.32, TB.z + 0.32, 0x6a4a30, 1.5);
  for (const sx of [-0.7, 0.7]) {
    box(wood, TB.x + sx - 0.04, TB.x + sx + 0.04, FLOOR, tableTop - 0.05, TB.z - 0.25, TB.z + 0.25, 0x4a3020);
    box(wood, TB.x + sx - 0.03, TB.x + sx + 0.03, FLOOR + 0.12, FLOOR + 0.18, TB.z - 0.25, TB.z + 0.25, 0x4a3020);
  }
  for (const sz of [-0.62, 0.62]) {
    box(wood, TB.x - 0.85, TB.x + 0.85, FLOOR + 0.42, FLOOR + 0.46, TB.z + sz - 0.14, TB.z + sz + 0.14, 0x6a4a30, 1.5);
    for (const sx of [-0.7, 0.7]) box(wood, TB.x + sx - 0.03, TB.x + sx + 0.03, FLOOR, FLOOR + 0.42, TB.z + sz - 0.11, TB.z + sz + 0.11, 0x4a3020);
  }
  spots.seatB1 = v(TB.x - 0.4, FLOOR + 0.46, TB.z - 0.62);
  spots.seatB2 = v(TB.x + 0.45, FLOOR + 0.46, TB.z - 0.62);
  spots.seatB3 = v(TB.x + 0.1, FLOOR + 0.46, TB.z + 0.62);
  spots.tableB = v(TB.x, tableTop, TB.z);
  const TC = v(-0.35, FLOOR, 0.05);
  box(wood, TC.x - 0.38, TC.x + 0.38, tableTop - 0.05, tableTop, TC.z - 0.38, TC.z + 0.38, 0x6a4a30, 1.5);
  for (const [dx, dz] of [
    [-0.32, -0.32],
    [0.32, -0.32],
    [-0.32, 0.32],
    [0.32, 0.32],
  ])
    box(wood, TC.x + dx - 0.03, TC.x + dx + 0.03, FLOOR, tableTop - 0.05, TC.z + dz - 0.03, TC.z + dz + 0.03, 0x4a3020);
  stool(TC.x - 0.62, TC.z - 0.05);
  spots.seatC = v(TC.x - 0.62, FLOOR + 0.46, TC.z - 0.05);
  spots.tableC = v(TC.x, tableTop, TC.z);

  // --- the bell on its gallows ------------------------------------------------------------------------------------------
  const bell = new THREE.Group();
  {
    const p = BELL;
    for (const s of [-1, 1]) box(wood, p.x + s * 0.55 - 0.06, p.x + s * 0.55 + 0.06, FLOOR, FLOOR + 2.15, p.z - 0.06, p.z + 0.06, DARK_WOOD);
    box(wood, p.x - 0.72, p.x + 0.72, FLOOR + 2.1, FLOOR + 2.24, p.z - 0.07, p.z + 0.07, DARK_WOOD);
    for (const s of [-1, 1]) wood.add(rod(v(p.x + s * 0.55, FLOOR + 1.7, p.z), v(p.x + s * 0.2, FLOOR + 2.1, p.z), 0.03, 0.03, 4), null, { color: DARK_WOOD });
    // the bell: bronze, gone green in places, with barnacles round its lip
    const prof: [number, number][] = [
      [0.0, 0.42],
      [0.06, 0.42],
      [0.1, 0.39],
      [0.12, 0.3],
      [0.14, 0.16],
      [0.19, 0.04],
      [0.215, 0.0],
      [0.2, 0.0],
      [0.17, 0.05],
      [0.0, 0.08],
    ];
    const bg = lathe(prof, 20);
    bronze.add(bg, null, { color: 0xb08a48, shade: (q, _n, c) => (q.y < 0.18 ? c.lerp(new THREE.Color(0x5a8a6a), 0.25) : c) });
    for (let k = 0; k < 22; k++) {
      const a = r() * Math.PI * 2;
      const y = 0.015 + r() * 0.07;
      const rr = 0.2 - y * 0.35;
      crust.add(new THREE.ConeGeometry(0.009 + r() * 0.007, 0.016, 6).rotateX(Math.PI / 2).lookAt(v(Math.cos(a), 0.4, Math.sin(a))).translate(Math.cos(a) * (rr + 0.006), y, Math.sin(a) * (rr + 0.006)), null, { color: 0xa8a290 });
    }
    bell.position.set(p.x, FLOOR + 2.06, p.z);
    rope.add(tubeAlong([v(p.x, FLOOR + 2.1, p.z), v(p.x, FLOOR + 2.04, p.z)], 0.02, 5), null, { color: 0x3a3024 });
    spots.bellRope = v(p.x + 0.05, FLOOR + 1.3, p.z + 0.12);
    spots.bellPerch = v(p.x + 0.42, FLOOR + 2.24, p.z);
  }

  // --- rails, the ladder at the front, and the string of lanterns ------------------------------------------------------
  const D = DECK;
  rail(B, v(D.x0, 0, D.z1), v(D.x1, 0, D.z1), FLOOR, [
    [LADDER.x - D.x0 - 0.45, LADDER.x - D.x0 + 0.45],
    [BELL.x - D.x0 - 1.0, BELL.x - D.x0 + 0.7],
  ]);
  rail(B, v(D.x0, 0, D.z0), v(D.x1, 0, D.z0), FLOOR);
  rail(B, v(D.x0, 0, D.z0), v(D.x0, 0, D.z1), FLOOR, [
    [-3.0 - D.z0 - 0.6, -3.0 - D.z0 + 0.6],
    [1.0 - D.z0 - 0.55, 1.0 - D.z0 + 0.55],
  ]);
  rail(B, v(D.x1, 0, D.z0), v(D.x1, 0, D.z1), FLOOR, [
    [-2.6 - D.z0 - 0.6, -2.6 - D.z0 + 0.6],
    [0.1 - D.z0, 1.6 - D.z0 + 0.1],
  ]);
  ladder(wood, v(LADDER.x, FLOOR, LADDER.z + 0.08), -0.7, 0);
  spots.ladder = v(LADDER.x, FLOOR, LADDER.z + 0.08);
  // the lanterns: poles at the front corners and by the ladder, a sagging line between them and up to the eaves
  const lanternLights: V3[] = [];
  const flames = new Flames(shared);
  {
    const poles = [v(D.x0 + 0.1, FLOOR, D.z1 - 0.1), v(LADDER.x - 0.6, FLOOR, D.z1 - 0.08), v(D.x1 - 0.1, FLOOR, D.z1 - 0.1)];
    const PH = 2.75;
    for (const p of poles) wood.add(new THREE.CylinderGeometry(0.045, 0.06, PH, 6).translate(p.x, FLOOR + PH / 2, p.z), null, { color: DARK_WOOD });
    const eaves = [v(H.x0 - 0.35, FLOOR + H.wall - 0.25, H.z1 + 0.35), v(H.x1 + 0.35, FLOOR + H.wall - 0.25, H.z1 + 0.35)];
    const lines: [V3, V3][] = [
      [poles[0].clone().setY(FLOOR + PH - 0.05), poles[1].clone().setY(FLOOR + PH - 0.05)],
      [poles[1].clone().setY(FLOOR + PH - 0.05), poles[2].clone().setY(FLOOR + PH - 0.05)],
      [poles[0].clone().setY(FLOOR + PH - 0.05), eaves[0]],
      [poles[2].clone().setY(FLOOR + PH - 0.05), eaves[1]],
    ];
    let n = 0;
    for (const [a, b] of lines) {
      const pts = catenary(a, b, 0.35, 16);
      rope.add(tubeAlong(pts, 0.008, 3), null, { color: 0x2a2620 });
      const L = a.distanceTo(b);
      const k = Math.max(2, Math.round(L / 1.1));
      for (let i = 1; i < k; i++) {
        const q = pts[Math.round((i / k) * (pts.length - 1))];
        const m = new THREE.Matrix4().makeTranslation(q.x, q.y - 0.32, q.z);
        rope.add(new THREE.CylinderGeometry(0.004, 0.004, 0.14, 3).translate(q.x, q.y - 0.07, q.z), null, { color: 0x2a2620 });
        const c = lanternParts(iron, glow, m, 0.55);
        flames.add(c.clone().add(v(0, -0.02, 0)), 0.5);
        if (n++ % 3 === 1) lanternLights.push(c);
      }
    }
  }

  // --- walkways: west toward the islet, east to the net-maker's hut, and from the front corner to the cookshack -----------
  const walk = (a: V3, b: V3, w = 0.95, rails: 'both' | 'L' | 'R' | 'none' = 'both') => {
    const L = a.distanceTo(b);
    const dir = b.clone().sub(a).setY(0).normalize();
    const side = v(-dir.z, 0, dir.x);
    const ry = Math.atan2(-dir.z, dir.x);
    const mm = (d: number) => new THREE.Matrix4().makeRotationY(ry).setPosition(a.clone().addScaledVector(dir, d).setY(WALK));
    // planks across the way
    for (let d = 0.08; d < L - 0.05; d += 0.2) {
      const c = new THREE.Color(WOOD).multiplyScalar(0.72 + r() * 0.35);
      deck.add(new THREE.BoxGeometry(0.17, 0.05, w * (0.96 + r() * 0.08)).translate(0, -0.025 + (r() - 0.5) * 0.01, (r() - 0.5) * 0.04).rotateY((r() - 0.5) * 0.05), mm(d), { color: c });
    }
    // stringers and piles
    for (const s of [-1, 1]) wood.add(new THREE.BoxGeometry(L, 0.12, 0.09).translate(L / 2, -0.11, (s * w) / 2 - s * 0.06), mm(0), { color: DARK_WOOD, uv: 1 });
    const n = Math.max(1, Math.round(L / 1.6));
    for (let k = 0; k <= n; k++) {
      const p = a.clone().addScaledVector(dir, (L * k) / n);
      for (const s of [-1, 1]) {
        const q = p.clone().addScaledVector(side, (s * w) / 2);
        if (h(q.x, q.z) < WALK - 0.35) pile(wood, slime, q.x, q.z, WALK - 0.06, r, 0.075);
      }
    }
    if (rails !== 'none')
      for (const s of [-1, 1]) {
        if ((rails === 'L' && s > 0) || (rails === 'R' && s < 0)) continue;
        const o = side.clone().multiplyScalar((s * w) / 2 + s * 0.02);
        rail(B, a.clone().add(o), b.clone().add(o), WALK, [], 1.3);
      }
  };
  // west: from the west deck toward the islet, stepping down onto the sand where it rises
  {
    const a = v(D.x0, 0, -3.0);
    const dir = v(-0.82, 0, -0.57).normalize();
    let L = 0.5;
    while (L < 7 && h(a.x + dir.x * L, a.z + dir.z * L) < WALK - 0.45) L += 0.1;
    const b = a.clone().addScaledVector(dir, L + 0.4);
    walk(a, b);
    spots.westEnd = b.clone().setY(WALK);
  }
  walk(v(D.x1, 0, -2.6), v(HUT_A.x0, 0, -2.6), 0.95);
  walk(v(D.x0, 0, 1.0), v(HUT_B.x1, 0, 1.2), 0.95);

  // --- the net-maker's hut (east) ------------------------------------------------------------------------------------------
  const hut = (P: typeof HUT_A, wallCol: number, roofCol: number, doorAt: 'z1' | 'x1') => {
    const xsH = [P.x0 + 0.12, (P.x0 + P.x1) / 2, P.x1 - 0.12];
    const zsH = [P.z0 + 0.12, (P.z0 + P.z1) / 2, P.z1 - 0.12];
    for (const x of xsH) for (const z of zsH) pile(wood, slime, x + (r() - 0.5) * 0.1, z + (r() - 0.5) * 0.1, deckUnder - 0.16, r, 0.09);
    for (const z of zsH) box(wood, P.x0 - 0.04, P.x1 + 0.04, deckUnder - 0.18, deckUnder, z - 0.07, z + 0.07, DARK_WOOD, 1);
    boards(deck, r, P.x0, P.x1, P.z0, P.z1, FLOOR, 0.2);
    // the cabin: woven palm-rib walls (planks texture, tinted straw) on corner posts
    const ch = 2.1;
    const ops: Opening[] = [];
    wall(B, 'x', P.cx0, P.cx1, P.cz1, 1, FLOOR, ch, doorAt === 'z1' ? [{ c: (P.cx0 + P.cx1) / 2, w: 0.75, y0: 0, y1: 1.75 }] : ops, wallCol, r);
    wall(B, 'x', P.cx0, P.cx1, P.cz0, -1, FLOOR, ch, [], wallCol, r);
    wall(B, 'z', P.cz0, P.cz1, P.cx1, 1, FLOOR, ch, doorAt === 'x1' ? [{ c: (P.cz0 + P.cz1) / 2, w: 0.75, y0: 0, y1: 1.75 }] : [{ c: (P.cz0 + P.cz1) / 2, w: 0.55, y0: 0.9, y1: 1.45, shutters: PAINT.green }], wallCol, r);
    wall(B, 'z', P.cz0, P.cz1, P.cx0, -1, FLOOR, ch, [{ c: (P.cz0 + P.cz1) / 2, w: 0.55, y0: 0.9, y1: 1.45, shutters: PAINT.green }], wallCol, r);
    box(dark, P.cx0 + 0.1, P.cx1 - 0.1, FLOOR + ch - 0.05, FLOOR + ch - 0.01, P.cz0 + 0.1, P.cz1 - 0.1, 0x2a1e14);
    hipRoof(thatch2, cap, fringe, P.cx0 - 0.45, P.cx1 + 0.45, P.cz0 - 0.45, P.cz1 + 0.45, FLOOR + ch, 1.15, roofCol, 0.18);
    // fascia
    box(wood, P.x0 - 0.03, P.x1 + 0.03, FLOOR - DECK_T - 0.06, FLOOR - 0.02, P.z1 - 0.01, P.z1 + 0.03, DARK_WOOD, 1);
  };
  hut(HUT_A, 0xa89a78, 0xa08c6c, 'z1');
  rail(B, v(HUT_A.x1, 0, HUT_A.z0), v(HUT_A.x1, 0, HUT_A.z1), FLOOR);
  rail(B, v(HUT_A.x0, 0, HUT_A.z1), v(HUT_A.x1, 0, HUT_A.z1), FLOOR, [
    [0.3, 1.0],
    [1.15, 1.95],
  ]);
  ladder(wood, v(8.15, FLOOR, HUT_A.z1 + 0.08), -0.75, 0, 0.42);
  spots.hutLadder = v(8.15, FLOOR, HUT_A.z1 + 0.08);
  spots.jumpFrom = v(7.25, FLOOR, HUT_A.z1 - 0.12);
  spots.netStool = v(8.7, FLOOR, -1.55);
  stool(8.75, -1.6, 0.4);

  // --- the cookshack (west, toward the front) ------------------------------------------------------------------------------
  hut(HUT_B, 0x9a8a6c, 0x9c8868, 'x1');
  rail(B, v(HUT_B.x0, 0, HUT_B.z1), v(HUT_B.x1, 0, HUT_B.z1), FLOOR, [[0.85, 1.65]]);
  rail(B, v(HUT_B.x0, 0, HUT_B.z0), v(HUT_B.x0, 0, HUT_B.z1), FLOOR);
  ladder(wood, v(-6.45, FLOOR, HUT_B.z1 + 0.08), -0.75, 0, 0.42);
  spots.cookLadder = v(-6.45, FLOOR, HUT_B.z1 + 0.08);
  // the hearth: a clay box of sand on the open platform, a pot on three stones; a chimney of clay through the roof
  const hearth = v(-5.15, FLOOR, 2.2);
  box(clay, hearth.x - 0.38, hearth.x + 0.38, FLOOR, FLOOR + 0.55, hearth.z - 0.34, hearth.z + 0.34, 0xa8704a);
  box(clay, hearth.x - 0.3, hearth.x + 0.3, FLOOR + 0.55, FLOOR + 0.58, hearth.z - 0.26, hearth.z + 0.26, 0x4a3a2a);
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2;
    clay.add(new THREE.DodecahedronGeometry(0.07).translate(hearth.x + Math.cos(a) * 0.14, FLOOR + 0.62, hearth.z + Math.sin(a) * 0.14), null, { color: 0x3a3632 });
  }
  iron.add(lathe([[0, 0], [0.12, 0.01], [0.17, 0.06], [0.18, 0.16], [0.16, 0.22], [0.17, 0.23]], 14).translate(hearth.x, FLOOR + 0.66, hearth.z), null, { color: 0x1e1c1a });
  flames.add(v(hearth.x, FLOOR + 0.64, hearth.z), 1.6);
  flames.add(v(hearth.x + 0.06, FLOOR + 0.63, hearth.z - 0.05), 1.2);
  spots.pot = v(hearth.x, FLOOR + 0.9, hearth.z);
  spots.cook = v(hearth.x, FLOOR, hearth.z + 0.62);
  const chimney = v((HUT_B.cx0 + HUT_B.cx1) / 2 - 0.4, FLOOR + 3.55, 1.4);
  box(clay, chimney.x - 0.16, chimney.x + 0.16, FLOOR + 2.0, chimney.y, chimney.z - 0.16, chimney.z + 0.16, 0x9a6a48);
  box(clay, chimney.x - 0.2, chimney.x + 0.2, chimney.y - 0.08, chimney.y + 0.02, chimney.z - 0.2, chimney.z + 0.2, 0x7a5238);
  // the cook's water jar
  clay.add(lathe([[0, 0], [0.1, 0.01], [0.16, 0.12], [0.15, 0.3], [0.08, 0.4], [0.09, 0.44]], 12).translate(-4.95, FLOOR, 1.85), null, { color: 0xb07a50 });

  // --- meshes ---------------------------------------------------------------------------------------------------------------
  const group = new THREE.Group();
  const pickables: THREE.Mesh[] = [];
  const thatchMap = thatchTexture(7);
  const thatchMat = new THREE.MeshStandardMaterial({
    map: thatchMap,
    normalMap: normalFromHeight(thatchMap.image as HTMLCanvasElement, 3.5),
    normalScale: new THREE.Vector2(1.2, 1.2),
    vertexColors: true,
    roughness: 0.95,
    side: THREE.DoubleSide,
  });
  const fringeMat = new THREE.MeshStandardMaterial({ map: fringeTexture(), vertexColors: true, roughness: 0.95, alphaTest: 0.45, side: THREE.DoubleSide });
  const list: [Batch, THREE.Material, boolean][] = [
    [wood, mats.surface('planks', 0xffffff, { roughness: 0.88 }), true],
    [deck, mats.plain(0xffffff, 0.82), true],
    [clap, mats.plain(0xffffff, 0.8), true],
    [paint, mats.plain(0xffffff, 0.65), true],
    [slime, mats.plain(0xffffff, 0.55), true],
    [rope, mats.plain(0xffffff, 0.95), true],
    [thatch, thatchMat, true],
    [thatch2, thatchMat, true],
    [fringe, fringeMat, true],
    [cap, mats.plain(0xffffff, 0.95, 0, { side: THREE.DoubleSide }), true],
    [iron, mats.plain(0xffffff, 0.45, 0.7), true],
    [glow, mats.glow(0xffb468, 3.2), false],
    [glass, mats.plain(0xffffff, 0.12, 0, { transparent: true, opacity: 0.8 }), false],
    [dark, mats.plain(0xffffff, 0.9), true],
    [clay, mats.plain(0xffffff, 0.85), true],
  ];
  for (const [b, mat, cast] of list) {
    if (b.empty) continue;
    const m = b.mesh(mat, cast, true);
    group.add(m);
    pickables.push(m);
  }
  const bellMesh = bronze.mesh(mats.plain(0xffffff, 0.32, 0.95), true, true);
  const crustMesh = crust.mesh(mats.plain(0xffffff, 0.8), false, true);
  bellMesh.position.y = crustMesh.position.y = -0.44;
  bell.add(bellMesh, crustMesh);
  group.add(bell, back, sign, vane, flames.build());
  pickables.push(back, sign, bellMesh);

  return {
    group,
    pickables,
    spots,
    chimney: chimney.clone().add(v(0, 0.1, 0)),
    hearth: v(hearth.x, FLOOR + 0.9, hearth.z),
    bell,
    light(rig, halos) {
      // the room: a warm lamp hung over the bar, and its spill out of the door
      lamp(rig, spots.room, { color: 0xffa050, intensity: 7, distance: 9, halos, halo: 0.7, haloStrength: 0.15 });
      for (const p of lanternLights) lamp(rig, p, { color: 0xffb060, intensity: 1.6, distance: 6, halos, halo: 0.55, haloStrength: 0.25 });
      lamp(rig, v(hearth.x, FLOOR + 0.8, hearth.z), { color: 0xff8a3a, intensity: 4, distance: 6, halos, halo: 0.7, haloStrength: 0.2 });
    },
    update(t) {
      // the bell sways a touch in the breeze; the weathervane hunts
      bell.rotation.z = 0.04 * Math.sin(t * 1.3) + 0.015 * Math.sin(t * 3.1);
      bell.rotation.x = 0.02 * Math.sin(t * 0.9 + 1);
      vane.rotation.y = 0.9 + 0.25 * Math.sin(t * 0.21) + 0.08 * Math.sin(t * 1.3);
    },
  };
}

export { Props };
