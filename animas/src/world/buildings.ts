import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { Batch, M, boxUp, catenary, lathe, tubeAlong } from '../kit';
import { LAYER_FX } from '../pipeline';
import type { Materials } from '../materials';
import {
  barWallTexture,
  blindsTexture,
  bladeLetters,
  bulbLetters,
  checkerTexture,
  neonBackTexture,
  neonTexture,
  posterTexture,
  rng,
  roomWallTexture,
  tileTexture,
} from '../textures';
import type { SharedUniforms } from '../pipeline';
import { curtainTexture, silhouetteTexture } from '../scenes/puerto/art';
import { weathered } from '../scenes/puerto/weather';
import { FACADE_Z, HOTEL_Z, SIDEWALK_Y } from './layout';
import type { Lights } from './lights';

/** The cantina's footprint and heights (its south front stands on FACADE_Z). */
export const CANTINA = { x0: -3.2, x1: 6.0, zBack: -9.7, corner: 1.6, wall: 0.25, yCornice: 4.4, yRoof: 7.5, yTop: 8.15 };
/** The hotel: from the west edge of the model to the cantina's party wall. */
export const HOTEL = { x0: -9.8, x1: -3.22, z: HOTEL_Z, top: 11.4 };

const UP = new THREE.Vector3(0, 1, 0);

/** A wall's local frame: x along the wall, y up, z out of the wall's outer face. */
class Frame {
  readonly basis: THREE.Matrix4;
  constructor(origin: THREE.Vector3, u: THREE.Vector3, w: THREE.Vector3) {
    this.basis = new THREE.Matrix4().makeBasis(u, UP, w).setPosition(origin);
  }
  m(x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, sx = 1, sy = sx, sz = sx): THREE.Matrix4 {
    return this.basis.clone().multiply(M(x, y, z, ry, rx, rz, sx, sy, sz));
  }
}

interface Hole {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  /** Round-headed opening. */
  arch?: boolean;
}

/** A wall slab `w` × `h`, `t` thick, with openings; its outer face at local z = 0. */
function wallGeometry(w: number, h: number, t: number, holes: Hole[]): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.lineTo(w, 0);
  s.lineTo(w, h);
  s.lineTo(0, h);
  s.lineTo(0, 0);
  for (const o of holes) {
    const p = new THREE.Path();
    if (o.arch) {
      const r = (o.x1 - o.x0) / 2;
      const spring = o.y1 - r;
      p.moveTo(o.x0, o.y0);
      p.lineTo(o.x1, o.y0);
      p.lineTo(o.x1, spring);
      p.absarc(o.x0 + r, spring, r, 0, Math.PI, false);
      p.lineTo(o.x0, o.y0);
    } else {
      p.moveTo(o.x0, o.y0);
      p.lineTo(o.x1, o.y0);
      p.lineTo(o.x1, o.y1);
      p.lineTo(o.x0, o.y1);
      p.lineTo(o.x0, o.y0);
    }
    s.holes.push(p);
  }
  const g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false, curveSegments: 10 });
  g.translate(0, 0, -t);
  return g;
}

/** Outline of an opening as a flat shape (for glass and interiors of arched windows). */
function openingShape(o: Hole, grow = 0): THREE.ShapeGeometry {
  const s = new THREE.Shape();
  const x0 = o.x0 - grow;
  const x1 = o.x1 + grow;
  const y0 = o.y0 - grow;
  if (o.arch) {
    const r = (x1 - x0) / 2;
    const spring = o.y1 - (o.x1 - o.x0) / 2;
    s.moveTo(x0, y0);
    s.lineTo(x1, y0);
    s.lineTo(x1, spring);
    s.absarc(x0 + r, spring, r, 0, Math.PI, false);
    s.lineTo(x0, y0);
  } else {
    const y1 = o.y1 + grow;
    s.moveTo(x0, y0);
    s.lineTo(x1, y0);
    s.lineTo(x1, y1);
    s.lineTo(x0, y1);
    s.lineTo(x0, y0);
  }
  return new THREE.ShapeGeometry(s, 12);
}

/** Batches shared by both buildings, one per material. */
class Parts {
  rose = new Batch();
  ochre = new Batch();
  cream = new Batch();
  creamPlain = new Batch();
  tile = new Batch();
  frames = new Batch();
  green = new Batch();
  wood = new Batch();
  iron = new Batch();
  tar = new Batch();
  brick = new Batch();
  glass = new Batch();
  roomA = new Batch();
  roomB = new Batch();
  blinds = new Batch();
  awning = new Batch();
  bulbs = new Batch();
  copper = new Batch();
  brass = new Batch();
  /** Curtains in lit rooms (unlit material: they glow with the lamp behind them). */
  curtain = new Batch();
  /** Shadows of people moving in lit rooms, thrown on the far wall. */
  shadow = new Batch();
  /** Balcony plants: leaves and a few flowers. */
  leaf = new Batch();
}

interface WindowOpts {
  /** 0 dark … 1 lit room. */
  lit: number;
  room?: 'A' | 'B' | 'none';
  frame?: 'deco' | 'sash' | 'shop';
  frameBatch?: Batch;
  blinds?: number;
  shutters?: number;
  sill?: boolean;
  balcony?: boolean;
  /** How far drawn the curtains are (0 pulled right back … 1 nearly closed); omit for none. */
  curtain?: number;
  /** Which of the four shadows of people moves about the lit room; omit for none. */
  shadow?: number;
  /** A window box of geraniums under the sill. */
  flowerBox?: boolean;
  t: number;
}

/** A clump of leaves round a point (in the frame `F`), with a few flower heads. */
function plant(P: Parts, F: Frame, x: number, y: number, z: number, r: () => number, size = 1, bloom = 0xb0182a): void {
  for (let i = 0; i < 9; i++)
    P.leaf.add(new THREE.IcosahedronGeometry((0.06 + r() * 0.05) * size, 0), F.m(x + (r() - 0.5) * 0.24 * size, y + r() * 0.2 * size, z + (r() - 0.5) * 0.2 * size, r() * 6, r() * 3, r() * 3, 1, 0.7 + r() * 0.5, 1), {
      color: new THREE.Color().setHSL(0.26 + r() * 0.08, 0.5, 0.12 + r() * 0.08),
    });
  for (let i = 0; i < 4; i++) P.leaf.add(new THREE.IcosahedronGeometry(0.032 * size, 1), F.m(x + (r() - 0.5) * 0.22 * size, y + (0.16 + r() * 0.1) * size, z + (r() - 0.5) * 0.18 * size), { color: bloom });
}

/** Everything that fills an opening: sill, frame and glazing bars, glass, a room behind, blinds, shutters. */
function fillWindow(P: Parts, F: Frame, o: Hole, opt: WindowOpts, r: () => number): void {
  const w = o.x1 - o.x0;
  const h = o.y1 - o.y0;
  const cx = (o.x0 + o.x1) / 2;
  const t = opt.t;
  const fb = opt.frameBatch ?? P.frames;
  const zf = -t * 0.55;
  // Frame: four bars round the opening, set back in the reveal.
  const bar = 0.05;
  if (!o.arch) {
    fb.add(new THREE.BoxGeometry(w, bar, 0.06), F.m(cx, o.y0 + bar / 2, zf));
    fb.add(new THREE.BoxGeometry(w, bar, 0.06), F.m(cx, o.y1 - bar / 2, zf));
    fb.add(new THREE.BoxGeometry(bar, h, 0.06), F.m(o.x0 + bar / 2, o.y0 + h / 2, zf));
    fb.add(new THREE.BoxGeometry(bar, h, 0.06), F.m(o.x1 - bar / 2, o.y0 + h / 2, zf));
  } else {
    const rr = w / 2;
    const spring = o.y1 - rr;
    fb.add(new THREE.BoxGeometry(w, bar, 0.06), F.m(cx, o.y0 + bar / 2, zf));
    fb.add(new THREE.BoxGeometry(bar, spring - o.y0, 0.06), F.m(o.x0 + bar / 2, (o.y0 + spring) / 2, zf));
    fb.add(new THREE.BoxGeometry(bar, spring - o.y0, 0.06), F.m(o.x1 - bar / 2, (o.y0 + spring) / 2, zf));
    fb.add(new THREE.TorusGeometry(rr - bar / 2, bar / 2, 4, 16, Math.PI), F.m(cx, spring, zf));
    fb.add(new THREE.BoxGeometry(w, bar * 0.7, 0.05), F.m(cx, spring, zf));
  }
  const style = opt.frame ?? 'deco';
  if (style === 'deco') {
    // Steel windows: horizontal glazing bars, a centre post.
    const n = Math.max(2, Math.round(h / 0.38));
    for (let i = 1; i < n; i++) fb.add(new THREE.BoxGeometry(w, 0.022, 0.04), F.m(cx, o.y0 + (h * i) / n, zf));
    fb.add(new THREE.BoxGeometry(0.03, h, 0.04), F.m(cx, o.y0 + h / 2, zf));
  } else if (style === 'sash') {
    fb.add(new THREE.BoxGeometry(w, 0.04, 0.05), F.m(cx, o.y0 + h * 0.52, zf + 0.01));
    for (const f of [0.26, 0.78]) fb.add(new THREE.BoxGeometry(w, 0.018, 0.035), F.m(cx, o.y0 + h * f, zf));
    fb.add(new THREE.BoxGeometry(0.018, h, 0.035), F.m(cx, o.y0 + h / 2, zf));
  } else {
    fb.add(new THREE.BoxGeometry(w, 0.04, 0.05), F.m(cx, o.y1 - h * 0.22, zf));
    for (let i = 1; i < 4; i++) fb.add(new THREE.BoxGeometry(0.028, h * 0.22, 0.04), F.m(o.x0 + (w * i) / 4, o.y1 - h * 0.11, zf));
  }
  // Glass.
  P.glass.add(openingShape(o), F.m(0, 0, zf - 0.005));
  // A room behind: an open box facing out, with a wall picture and a lamp-lit gradient painted in.
  if ((opt.room ?? 'A') !== 'none') {
    const rb = opt.room === 'B' ? P.roomB : P.roomA;
    const depth = 1.0;
    const W2 = w + 0.6;
    const H2 = h + 0.5;
    const z0 = -t - 0.02;
    const col = new THREE.Color().setScalar(opt.lit > 0 ? 0.25 + opt.lit * 0.75 : 0.012 + r() * 0.01);
    const back = new THREE.PlaneGeometry(W2, H2);
    rb.add(back, F.m(cx, o.y0 + h / 2, z0 - depth), { color: col });
    const side = new THREE.PlaneGeometry(depth, H2);
    rb.add(side, F.m(cx - W2 / 2, o.y0 + h / 2, z0 - depth / 2, Math.PI / 2), { color: col.clone().multiplyScalar(0.7) });
    rb.add(side, F.m(cx + W2 / 2, o.y0 + h / 2, z0 - depth / 2, -Math.PI / 2), { color: col.clone().multiplyScalar(0.7) });
    const cap = new THREE.PlaneGeometry(W2, depth);
    rb.add(cap, F.m(cx, o.y0 + h / 2 + H2 / 2, z0 - depth / 2, 0, Math.PI / 2), { color: col.clone().multiplyScalar(0.5) });
    rb.add(cap, F.m(cx, o.y0 + h / 2 - H2 / 2, z0 - depth / 2, 0, -Math.PI / 2), { color: col.clone().multiplyScalar(0.35) });
    if (opt.curtain !== undefined) {
      // Two gathered panels just inside the reveal, on a rod; lit from behind when the lamp is on.
      const k = Math.floor(r() * 4);
      const glow = opt.lit > 0 ? 0.3 + opt.lit * 0.85 : 0.02 + r() * 0.015;
      const ph = (o.arch ? o.y1 - w / 2 - o.y0 : h) + 0.12;
      const pw = Math.max(0.12, w * (0.16 + 0.3 * opt.curtain));
      for (const side of [-1, 1]) {
        const g = new THREE.PlaneGeometry(pw, ph, 8, 1);
        const p = g.attributes.position as THREE.BufferAttribute;
        const uv = g.attributes.uv as THREE.BufferAttribute;
        for (let i = 0; i < p.count; i++) {
          p.setZ(i, Math.sin((p.getX(i) / pw + 0.5) * Math.PI * 5) * 0.018);
          uv.setX(i, (k + uv.getX(i) * 0.98 + 0.01) / 4);
        }
        g.computeVertexNormals();
        const x = side < 0 ? o.x0 - 0.05 + pw / 2 : o.x1 + 0.05 - pw / 2;
        P.curtain.add(g, F.m(x, o.y0 - 0.06 + ph / 2, -t - 0.05), { color: new THREE.Color(glow, glow * 0.93, glow * 0.82) });
      }
      P.frames.add(new THREE.CylinderGeometry(0.008, 0.008, w + 0.22, 4).rotateZ(Math.PI / 2), F.m(cx, o.y0 - 0.06 + ph, -t - 0.06), { color: 0x8a6a3a });
    }
    if (opt.shadow !== undefined && opt.lit > 0.3) {
      const sh = H2 * 0.82;
      const g = new THREE.PlaneGeometry(sh * 0.5, sh);
      const uv = g.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) uv.setX(i, (opt.shadow + uv.getX(i)) / 4);
      // red = a seed for its wandering, green = how dark (a nearer lamp throws a darker shadow)
      P.shadow.add(g, F.m(cx + (r() - 0.5) * 0.2, o.y0 - 0.25 + H2 / 2 - (H2 - sh) / 2, z0 - depth + 0.04), { color: new THREE.Color(r(), 0.45 + opt.lit * 0.3, 0) });
    }
  }
  if (opt.blinds) {
    const bh = h * opt.blinds;
    const g = new THREE.PlaneGeometry(w - 0.04, bh);
    const uv = g.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w * 2, uv.getY(i) * bh * 1.6);
    P.blinds.add(g, F.m(cx, o.y1 - bh / 2, -t - 0.01));
  }
  if (opt.sill !== false) P.cream.add(new THREE.BoxGeometry(w + 0.18, 0.07, t * 0.5 + 0.12), F.m(cx, o.y0 - 0.035, 0.06 - t * 0.25), { uv: 1 });
  if (opt.shutters !== undefined) {
    // Louvred shutters, hinged at the jambs: `shutters` = how far open (0 shut, 1 flat against the wall).
    const sw = w / 2;
    const ang = (opt.shutters * Math.PI * 0.92);
    for (const side of [-1, 1]) {
      const hx = side < 0 ? o.x0 : o.x1;
      const a = side < 0 ? ang : -ang;
      const hinge = F.basis.clone().multiply(M(hx, o.y0, 0.03, a));
      const leaf = new THREE.BoxGeometry(sw, h, 0.035);
      leaf.translate((-side * sw) / 2, h / 2, 0);
      P.green.add(leaf, hinge, { color: new THREE.Color().setScalar(0.85 + r() * 0.2) });
      for (let y = 0.1; y < h - 0.06; y += 0.075) {
        const slat = new THREE.BoxGeometry(sw * 0.84, 0.02, 0.05);
        slat.rotateX(-0.5);
        slat.translate((-side * sw) / 2, y, 0.01);
        P.green.add(slat, hinge, { color: new THREE.Color().setScalar(0.7) });
      }
    }
  }
  if (opt.balcony) {
    const bw = w + 0.5;
    P.cream.add(new THREE.BoxGeometry(bw, 0.1, 0.62), F.m(cx, o.y0 - 0.05, 0.31), { uv: 1 });
    for (const dx of [-bw / 2 + 0.12, bw / 2 - 0.12]) P.cream.add(new THREE.CylinderGeometry(0.04, 0.02, 0.3, 6), F.m(cx + dx, o.y0 - 0.25, 0.25, 0, Math.PI / 2 - 0.9));
    P.iron.add(new THREE.BoxGeometry(bw, 0.03, 0.03), F.m(cx, o.y0 + 0.82, 0.6));
    P.iron.add(new THREE.BoxGeometry(0.03, 0.03, 0.6), F.m(cx - bw / 2 + 0.02, o.y0 + 0.82, 0.3));
    P.iron.add(new THREE.BoxGeometry(0.03, 0.03, 0.6), F.m(cx + bw / 2 - 0.02, o.y0 + 0.82, 0.3));
    for (let x = -bw / 2 + 0.02; x <= bw / 2; x += 0.1) {
      P.iron.add(new THREE.BoxGeometry(0.014, 0.82, 0.014), F.m(cx + x, o.y0 + 0.41, 0.6));
    }
    for (let z = 0.1; z < 0.6; z += 0.1)
      for (const dx of [-bw / 2 + 0.02, bw / 2 - 0.02]) P.iron.add(new THREE.BoxGeometry(0.014, 0.82, 0.014), F.m(cx + dx, o.y0 + 0.41, z));
    // A pot of marigolds on the balcony, and a geranium in the other corner with ivy trailing through the rail.
    P.creamPlain.add(new THREE.CylinderGeometry(0.1, 0.08, 0.16, 10), F.m(cx + bw / 2 - 0.22, o.y0 + 0.08, 0.38), { color: 0xa0522d });
    P.creamPlain.add(new THREE.CylinderGeometry(0.11, 0.085, 0.2, 10), F.m(cx - bw / 2 + 0.24, o.y0 + 0.1, 0.34), { color: 0x8e4426 });
    plant(P, F, cx - bw / 2 + 0.24, o.y0 + 0.2, 0.34, r, 1.1);
    for (let i = 0; i < 16; i++) {
      const x = cx - bw / 2 + 0.08 + r() * 0.75;
      P.leaf.add(new THREE.IcosahedronGeometry(0.035 + r() * 0.02, 0), F.m(x, o.y0 + 0.8 - r() * r() * 1.1, 0.63 + r() * 0.03, r() * 6, r() * 3, 0, 1, 0.6, 1), {
        color: new THREE.Color().setHSL(0.3, 0.45, 0.08 + r() * 0.06),
      });
    }
  }
  if (opt.flowerBox) {
    P.wood.add(new THREE.BoxGeometry(w + 0.1, 0.17, 0.2), F.m(cx, o.y0 - 0.16, 0.2), { color: 0x4a6a5a });
    for (let x = o.x0 + 0.12; x < o.x1 - 0.05; x += 0.26) plant(P, F, x, o.y0 - 0.06, 0.2, r, 0.8, r() < 0.5 ? 0xc01a30 : 0xe0507a);
  }
}

export interface Buildings {
  group: THREE.Group;
  pickables: THREE.Object3D[];
  /** Spots where figures sit or stand, in world coordinates. */
  spots: Record<string, THREE.Vector3>;
  update(t: number): void;
}

export function buildBuildings(mats: Materials, lights: Lights, neonFont: string, shared?: SharedUniforms): Buildings {
  const group = new THREE.Group();
  const pickables: THREE.Object3D[] = [];
  const P = new Parts();
  const r = rng(101);
  const spots: Record<string, THREE.Vector3> = {};
  const Y0 = SIDEWALK_Y;

  // =============================================================================================================
  // The cantina: two storeys of streamline deco with a rounded corner, a stepped parapet and neon.
  const X0 = CANTINA.x0;
  const X1 = CANTINA.x1;
  const ZB = CANTINA.zBack;
  const R = CANTINA.corner;
  const CX = X1 - R;
  const CZ = FACADE_Z - R;
  const T = 0.25;
  const yCornice = 4.4;
  const yRoof = 7.5;
  const yTop = 8.15;
  const hL = yTop - Y0;
  const L = (y: number) => y - Y0;

  // South front.
  const S = new Frame(new THREE.Vector3(X0, Y0, FACADE_Z), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1));
  const g1: Hole = { x0: 0.4, x1: 2.7, y0: L(1.9), y1: L(3.75) };
  const door: Hole = { x0: 3.55, x1: 4.85, y0: 0, y1: L(3.6) };
  const g2: Hole = { x0: 5.55, x1: 7.25, y0: L(1.9), y1: L(3.75) };
  const u1: Hole = { x0: 0.45, x1: 1.45, y0: L(5.25), y1: L(6.85) };
  const u2: Hole = { x0: 2.25, x1: 3.25, y0: L(5.25), y1: L(6.85) };
  const strip: Hole = { x0: 3.95, x1: 4.45, y0: L(4.95), y1: L(7.0) };
  const u3: Hole = { x0: 5.15, x1: 6.15, y0: L(5.25), y1: L(6.85) };
  const frontW = CX - X0;
  P.rose.add(wallGeometry(frontW, hL, T, [g1, door, g2, u1, u2, strip, u3]), S.m(), { uv: 0.42 });
  fillWindow(P, S, g1, { lit: 1, room: 'none', frame: 'shop', t: T }, r);
  fillWindow(P, S, g2, { lit: 1, room: 'none', frame: 'shop', t: T }, r);
  fillWindow(P, S, u1, { lit: 0.9, room: 'A', blinds: 0.3, curtain: 0.2, shadow: 3, flowerBox: true, t: T }, r);
  fillWindow(P, S, u2, { lit: 0, room: 'B', blinds: 0.7, curtain: 0.5, t: T }, r);
  fillWindow(P, S, u3, { lit: 0.55, room: 'B', blinds: 0.2, curtain: 0.35, flowerBox: true, t: T }, r);
  // Glass-block strip above the door: lit softly from the stair behind.
  P.glass.add(openingShape(strip), S.m(0, 0, -T * 0.5));
  P.roomA.add(new THREE.PlaneGeometry(0.5, strip.y1 - strip.y0), S.m(4.2, (strip.y0 + strip.y1) / 2, -T - 0.05), { color: new THREE.Color().setScalar(0.6) });
  for (let y = strip.y0 + 0.17; y < strip.y1; y += 0.17) P.frames.add(new THREE.BoxGeometry(0.5, 0.02, 0.05), S.m(4.2, y, -T * 0.5), { color: 0xc8c0b0 });
  P.frames.add(new THREE.BoxGeometry(0.02, strip.y1 - strip.y0, 0.05), S.m(4.2, (strip.y0 + strip.y1) / 2, -T * 0.5), { color: 0xc8c0b0 });

  // Door: one leaf open into the bar, a transom light over it.
  const dW = door.x1 - door.x0;
  const leafW = dW / 2;
  const dH = L(3.0);
  P.frames.add(new THREE.BoxGeometry(dW, 0.08, 0.1), S.m(door.x0 + dW / 2, dH, -0.1), { color: 0x7a5a2a });
  P.glass.add(new THREE.PlaneGeometry(dW - 0.1, door.y1 - dH - 0.1), S.m(door.x0 + dW / 2, (dH + door.y1) / 2, -0.12));
  for (let k = 1; k < 4; k++) P.frames.add(new THREE.BoxGeometry(0.025, door.y1 - dH, 0.05), S.m(door.x0 + (dW * k) / 4, (dH + door.y1) / 2, -0.12));
  const leaf = (hingeX: number, ang: number, side: number) => {
    const hinge = S.basis.clone().multiply(M(hingeX, 0, -0.08, ang));
    const g = new THREE.BoxGeometry(leafW, dH - 0.02, 0.05);
    g.translate((side * leafW) / 2, (dH - 0.02) / 2, 0);
    P.wood.add(g, hinge, { color: 0x2e6e6a });
    const pane = new THREE.PlaneGeometry(leafW - 0.16, dH * 0.5);
    pane.translate((side * leafW) / 2, dH * 0.62, 0.03);
    P.glass.add(pane, hinge);
    const panel = new THREE.BoxGeometry(leafW - 0.16, dH * 0.25, 0.02);
    panel.translate((side * leafW) / 2, dH * 0.2, 0.03);
    P.wood.add(panel, hinge, { color: 0x26605c });
    const handle = new THREE.BoxGeometry(0.02, 0.14, 0.03);
    handle.translate(side * (leafW - 0.08), dH * 0.45, 0.045);
    P.brass.add(handle, hinge);
  };
  leaf(door.x0, 0, 1);
  leaf(door.x1, 1.75, -1);
  // Step at the door.
  P.cream.add(new THREE.BoxGeometry(dW + 0.3, 0.06, 0.35), S.m(door.x0 + dW / 2, 0.03, 0.1), { uv: 1 });

  // Glazed tile dado round the base, a cornice over the ground floor, and deco speed lines on the parapet.
  P.tile.add(new THREE.BoxGeometry(g1.x0 + 0.02, L(1.75), 0.03), S.m(g1.x0 / 2, L(1.75) / 2, 0.015), { uv: 1.6 });
  P.tile.add(new THREE.BoxGeometry(door.x0 - g1.x1, L(1.75), 0.03), S.m((g1.x1 + door.x0) / 2, L(1.75) / 2, 0.015), { uv: 1.6 });
  P.tile.add(new THREE.BoxGeometry(g2.x0 - door.x1, L(1.75), 0.03), S.m((door.x1 + g2.x0) / 2, L(1.75) / 2, 0.015), { uv: 1.6 });
  P.tile.add(new THREE.BoxGeometry(frontW - g2.x1, L(1.75), 0.03), S.m((g2.x1 + frontW) / 2, L(1.75) / 2, 0.015), { uv: 1.6 });
  P.cream.add(new THREE.BoxGeometry(frontW, 0.05, 0.05), S.m(frontW / 2, L(1.78), 0.035), { uv: 1 });
  P.cream.add(new THREE.BoxGeometry(frontW, 0.22, 0.16), S.m(frontW / 2, L(yCornice) + 0.11, 0.08), { uv: 1 });
  for (const y of [7.62, 7.78, 7.94]) P.cream.add(new THREE.BoxGeometry(frontW, 0.05, 0.05), S.m(frontW / 2, L(y), 0.025), { uv: 1 });
  P.cream.add(new THREE.BoxGeometry(frontW, 0.08, 0.32), S.m(frontW / 2, hL + 0.04, -0.08), { uv: 1 });
  // Stepped centre of the parapet (a ziggurat of two steps), with fluting.
  P.rose.add(boxUp(4.0, 0.7, T), S.m(4.2, hL, -T / 2), { uv: 0.42 });
  P.rose.add(boxUp(2.0, 1.35, T), S.m(4.2, hL, -T / 2), { uv: 0.42 });
  P.cream.add(new THREE.BoxGeometry(4.0, 0.08, 0.32), S.m(4.2, hL + 0.74, -0.08), { uv: 1 });
  P.cream.add(new THREE.BoxGeometry(2.0, 0.08, 0.32), S.m(4.2, hL + 1.39, -0.08), { uv: 1 });
  for (let k = -3; k <= 3; k++) P.cream.add(new THREE.BoxGeometry(0.06, 0.9, 0.05), S.m(4.2 + k * 0.22, hL + 0.86, 0.02));

  // Rounded corner: solid bands, curved ribbon windows, cornice and speed lines following the curve.
  const curve = (r0: number, y0: number, y1: number) => {
    const g = new THREE.CylinderGeometry(r0, r0, y1 - y0, 24, 1, true, 0, Math.PI / 2);
    g.translate(0, (y0 + y1) / 2, 0);
    return g;
  };
  const C = M(CX, 0, CZ);
  P.rose.add(curve(R, Y0, 1.9), C, { uv: 0.42 });
  P.rose.add(curve(R, 3.75, 5.25), C, { uv: 0.42 });
  P.rose.add(curve(R, 6.85, yTop), C, { uv: 0.42 });
  P.tile.add(curve(R + 0.015, Y0, Y0 + L(1.75)), C, { uv: 1.6 });
  for (const [y0, y1] of [
    [1.9, 3.75],
    [5.25, 6.85],
  ]) {
    const gl = new THREE.CylinderGeometry(R - 0.12, R - 0.12, y1 - y0, 24, 1, true, 0, Math.PI / 2);
    gl.translate(0, (y0 + y1) / 2, 0);
    P.glass.add(gl, C);
    for (let k = 0; k <= 6; k++) {
      const a = (k / 6) * (Math.PI / 2);
      P.frames.add(new THREE.BoxGeometry(0.05, y1 - y0, 0.06), M(CX + Math.sin(a) * (R - 0.12), (y0 + y1) / 2, CZ + Math.cos(a) * (R - 0.12), a));
    }
    for (const yy of [y0, y1]) {
      // Reveal ledges: flat curved bands joining the wall to the glass.
      P.cream.add(lathe([[R - 0.14, 0], [R + 0.06, 0], [R + 0.06, 0.05], [R - 0.14, 0.05]], 24).rotateY(0), M(CX, yy - (yy === y0 ? 0.05 : 0), CZ), { uv: 1 });
    }
    for (let k = 1; k < 4; k++) {
      const yy = y0 + ((y1 - y0) * k) / 4;
      P.frames.add(new THREE.TorusGeometry(R - 0.12, 0.012, 3, 24, Math.PI / 2).rotateX(Math.PI / 2).rotateY(-Math.PI / 2), M(CX, yy, CZ));
    }
  }
  // Sections of the curved glass ribbon need rooms behind them: the ground floor shows the bar itself.
  P.roomA.add(new THREE.CylinderGeometry(R - 1.0, R - 1.0, 1.6, 16, 1, true, 0, Math.PI / 2).scale(-1, 1, 1), M(CX, 6.05, CZ), { color: new THREE.Color().setScalar(0.5) });
  const corn = lathe([[R, 0], [R + 0.16, 0.02], [R + 0.16, 0.2], [R, 0.22]], 24);
  P.cream.add(corn, M(CX, yCornice, CZ), { uv: 1 });
  for (const y of [7.62, 7.78, 7.94]) P.cream.add(lathe([[R, 0], [R + 0.05, 0], [R + 0.05, 0.05], [R, 0.05]], 24), M(CX, y - 0.025, CZ), { uv: 1 });
  P.cream.add(lathe([[R - 0.25, 0], [R + 0.08, 0], [R + 0.08, 0.08], [R - 0.25, 0.08]], 24), M(CX, yTop, CZ), { uv: 1 });
  P.cream.add(lathe([[R, 0], [R + 0.05, 0], [R + 0.05, 0.05], [R, 0.05]], 24), M(CX, 1.78 - 0.025, CZ), { uv: 1 });

  // East side.
  const E = new Frame(new THREE.Vector3(X1, Y0, CZ), new THREE.Vector3(0, 0, -1), new THREE.Vector3(1, 0, 0));
  const eW = CZ - ZB;
  const e1: Hole = { x0: 0.7, x1: 2.4, y0: L(1.9), y1: L(3.75) };
  const e2: Hole = { x0: 1.05, x1: 2.05, y0: L(5.25), y1: L(6.85) };
  P.rose.add(wallGeometry(eW, hL, T, [e1, e2]), E.m(), { uv: 0.42 });
  fillWindow(P, E, e1, { lit: 1, room: 'none', frame: 'shop', t: T }, r);
  fillWindow(P, E, e2, { lit: 0.8, room: 'A', blinds: 0.3, curtain: 0.3, shadow: 2, t: T }, r);
  P.tile.add(new THREE.BoxGeometry(eW, L(1.75), 0.03), E.m(eW / 2, L(1.75) / 2, 0.015), { uv: 1.6 });
  P.cream.add(new THREE.BoxGeometry(eW, 0.22, 0.16), E.m(eW / 2, L(yCornice) + 0.11, 0.08), { uv: 1 });
  for (const y of [7.62, 7.78, 7.94]) P.cream.add(new THREE.BoxGeometry(eW, 0.05, 0.05), E.m(eW / 2, L(y), 0.025), { uv: 1 });
  P.cream.add(new THREE.BoxGeometry(eW, 0.08, 0.32), E.m(eW / 2, hL + 0.04, -0.08), { uv: 1 });

  // Back and west sides: plainer, with a back door and small windows.
  const B = new Frame(new THREE.Vector3(X1, Y0, ZB), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, -1));
  const bW = X1 - X0;
  const b1: Hole = { x0: 1.2, x1: 2.1, y0: 0, y1: L(3.2) };
  const b2: Hole = { x0: 4.0, x1: 4.8, y0: L(2.2), y1: L(3.4) };
  const b3: Hole = { x0: 2.0, x1: 2.9, y0: L(5.3), y1: L(6.7) };
  const b4: Hole = { x0: 6.0, x1: 6.9, y0: L(5.3), y1: L(6.7) };
  P.rose.add(wallGeometry(bW, hL, T, [b1, b2, b3, b4]), B.m(), { uv: 0.42, color: 0xd8d0c8 });
  P.wood.add(new THREE.BoxGeometry(0.9, L(3.2), 0.06), B.m(1.65, L(3.2) / 2, -T * 0.6), { color: 0x4a3626 });
  fillWindow(P, B, b2, { lit: 0.4, room: 'B', frame: 'sash', curtain: 0.6, t: T }, r);
  fillWindow(P, B, b3, { lit: 0, room: 'A', frame: 'sash', curtain: 0.4, t: T }, r);
  fillWindow(P, B, b4, { lit: 0.7, room: 'B', frame: 'sash', blinds: 0.5, curtain: 0.25, shadow: 0, t: T }, r);
  P.cream.add(new THREE.BoxGeometry(bW, 0.08, 0.32), B.m(bW / 2, hL + 0.04, -0.08), { uv: 1 });
  const Wf = new Frame(new THREE.Vector3(X0, Y0, ZB), new THREE.Vector3(0, 0, 1), new THREE.Vector3(-1, 0, 0));
  P.rose.add(wallGeometry(FACADE_Z - ZB, hL, T, []), Wf.m(), { uv: 0.42 });

  // Roof: tar and gravel inside the parapet, a water tank, a chimney, a stair hut.
  const roof = new THREE.Shape();
  roof.moveTo(X0, -ZB);
  roof.lineTo(X1, -ZB);
  roof.lineTo(X1, -CZ);
  roof.absarc(CX, -CZ, R, 0, Math.PI / 2, false);
  roof.lineTo(X0, -FACADE_Z);
  roof.lineTo(X0, -ZB);
  const roofG = new THREE.ExtrudeGeometry(roof, { depth: 0.3, bevelEnabled: false, curveSegments: 12 });
  roofG.rotateX(Math.PI / 2);
  roofG.scale(1, 1, -1);
  P.tar.add(roofG, M(0, yRoof, 0), { uv: 0.5 });
  // Ground-floor ceiling (seen through the windows) and the upper floor slab.
  P.tar.add(roofG, M(0, yCornice - 0.0, 0), { uv: 0.5, color: 0x8a7a6a });
  addRoofThings(P, -0.8, yRoof, -8.4, r, 'cantina');
  spots.chimneyCantina = new THREE.Vector3(4.6, yRoof + 1.55, -8.9);
  P.brick.add(boxUp(0.5, 1.5, 0.5), M(4.6, yRoof, -8.9), { uv: 1.2 });
  P.brick.add(boxUp(0.6, 0.08, 0.6), M(4.6, yRoof + 1.5, -8.9), { uv: 1.2, color: 0x9a9a9a });
  P.rose.add(boxUp(1.2, 1.5, 1.4), M(-2.2, yRoof, -8.6), { uv: 0.42 });
  P.cream.add(boxUp(1.3, 0.08, 1.5), M(-2.2, yRoof + 1.5, -8.6), { uv: 1 });
  P.wood.add(boxUp(0.6, 1.2, 0.04), M(-2.2, yRoof, -7.88), { color: 0x2e6e6a });

  // The bar inside: floor tiles, the back bar, counter, stools, pendant lamps and a few tables.
  const inner = new THREE.Group();
  const checker = checkerTexture();
  checker.repeat.set(4, 2.4);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(X1 - X0 - 0.4, FACADE_Z - ZB - 0.4).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: checker, roughness: 0.3 }));
  floor.position.set((X0 + X1) / 2, Y0 + 0.005, (FACADE_Z + ZB) / 2);
  floor.receiveShadow = true;
  inner.add(floor);
  const barTex = barWallTexture();
  const backWall = new THREE.Mesh(
    new THREE.PlaneGeometry(7.4, yCornice - Y0),
    new THREE.MeshStandardMaterial({ map: barTex, emissiveMap: barTex, emissive: 0xffc890, emissiveIntensity: 0.22, roughness: 0.7 }),
  );
  backWall.position.set(1.0, (Y0 + yCornice) / 2, ZB + T + 0.02);
  backWall.receiveShadow = true;
  inner.add(backWall);
  const wallpaper = new THREE.MeshStandardMaterial({ color: 0x5a4028, roughness: 0.85 });
  for (const [x, ry] of [
    [X0 + T + 0.01, Math.PI / 2],
    [X1 - T - 0.01, -Math.PI / 2],
  ] as const) {
    const sw = new THREE.Mesh(new THREE.PlaneGeometry(FACADE_Z - ZB, yCornice - Y0), wallpaper);
    sw.position.set(x, (Y0 + yCornice) / 2, (FACADE_Z + ZB) / 2);
    sw.rotation.y = ry;
    sw.receiveShadow = true;
    inner.add(sw);
  }
  const bar = new Batch();
  bar.add(boxUp(5.4, 1.05, 0.55), M(1.0, Y0, -8.1), { uv: 2, color: 0x6a3a1e });
  bar.add(boxUp(5.6, 0.06, 0.7), M(1.0, Y0 + 1.05, -8.1), { uv: 2, color: 0x2a1408 });
  for (let x = -1.5; x <= 3.5; x += 0.8) {
    bar.add(new THREE.CylinderGeometry(0.17, 0.17, 0.06, 12), M(x, Y0 + 0.75, -7.55), { color: 0x7a2020 });
    bar.add(new THREE.CylinderGeometry(0.025, 0.025, 0.75, 6), M(x, Y0 + 0.37, -7.55), { color: 0x333333 });
  }
  for (const [x, z] of [
    [-1.9, -5.8],
    [3.6, -5.9],
    [4.6, -7.0],
  ]) {
    bar.add(new THREE.CylinderGeometry(0.4, 0.4, 0.04, 16), M(x, Y0 + 0.75, z), { color: 0xd8d0c0 });
    bar.add(new THREE.CylinderGeometry(0.04, 0.12, 0.75, 8), M(x, Y0 + 0.37, z), { color: 0x222222 });
    for (const a of [0.4, 2.5, 4.4]) bar.add(boxUp(0.36, 0.45, 0.36), M(x + Math.cos(a) * 0.62, Y0, z + Math.sin(a) * 0.62, a), { color: 0x5a3520 });
  }
  const barMesh = bar.mesh(mats.plain(0xffffff, 0.55), true, true);
  barMesh.material = mats.surface('planks', 0xffffff, { roughness: 0.6 });
  inner.add(barMesh);
  const lamps = new Batch();
  for (let x = -1.8; x <= 4.0; x += 1.45) {
    lamps.add(new THREE.SphereGeometry(0.14, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI), M(x, yCornice - 0.75, -6.6));
    P.iron.add(new THREE.CylinderGeometry(0.006, 0.006, 0.7, 4), M(x, yCornice - 0.37, -6.6));
  }
  inner.add(lamps.mesh(mats.glow(0xffb36a, 9), false, false));
  // Light for the room itself, kept inside by a short range.
  const roomFill = new THREE.PointLight(0xffaa66, 12, 7.5, 1.3);
  roomFill.position.set(1.0, yCornice - 0.7, -6.6);
  group.add(roomFill);
  lights.add(roomFill, 0);
  group.add(inner);
  spots.bartender = new THREE.Vector3(1.6, Y0, -8.75);

  // The awning over the ground floor: striped canvas on iron arms, with a scalloped valance and festoon bulbs.
  const aw0 = -3.0;
  const aw1 = 4.35;
  const aDepth = 1.15;
  const aTop = 4.15;
  const aDrop = 0.5;
  const slope = Math.atan2(aDrop, aDepth);
  const aLen = Math.hypot(aDrop, aDepth);
  const nStripes = Math.round((aw1 - aw0) / 0.24);
  const sw = (aw1 - aw0) / nStripes;
  for (let i = 0; i < nStripes; i++) {
    const col = i % 2 === 0 ? 0x8e1f24 : 0xe6dcc2;
    const x = aw0 + sw * (i + 0.5);
    const g = new THREE.PlaneGeometry(sw, aLen, 1, 4);
    // a slight belly in the canvas
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let k = 0; k < p.count; k++) {
      const v = p.getY(k) / aLen + 0.5;
      p.setZ(k, -Math.sin(v * Math.PI) * 0.04);
    }
    g.computeVertexNormals();
    P.awning.add(g, M(x, aTop - aDrop / 2, FACADE_Z + aDepth / 2, 0, -Math.PI / 2 + slope), { color: col });
    // valance with a scalloped edge
    const val = new THREE.Shape();
    val.moveTo(-sw / 2, 0);
    val.lineTo(sw / 2, 0);
    val.lineTo(sw / 2, -0.16);
    val.absarc(0, -0.16, sw / 2, 0, -Math.PI, true);
    val.lineTo(-sw / 2, 0);
    P.awning.add(new THREE.ShapeGeometry(val, 6), M(x, aTop - aDrop, FACADE_Z + aDepth + 0.005), { color: col });
  }
  for (const x of [aw0 + 0.05, aw1 - 0.05]) {
    // Side cheeks.
    const cheek = new THREE.Shape();
    cheek.moveTo(0, 0);
    cheek.lineTo(aDepth, -aDrop);
    cheek.lineTo(aDepth, -aDrop - 0.16);
    cheek.lineTo(0, -0.1);
    cheek.lineTo(0, 0);
    P.awning.add(new THREE.ShapeGeometry(cheek), M(x, aTop, FACADE_Z, -Math.PI / 2), { color: 0x8e1f24 });
  }
  for (let x = aw0 + 0.4; x < aw1; x += 1.8) P.iron.add(new THREE.CylinderGeometry(0.014, 0.014, aLen + 0.15, 5), M(x, aTop - aDrop / 2 - 0.05, FACADE_Z + aDepth / 2, 0, slope + Math.PI / 2 - Math.PI / 2 + Math.PI / 2));
  for (let x = aw0 + 0.15; x < aw1 - 0.1; x += 0.3) {
    P.bulbs.add(new THREE.SphereGeometry(0.035, 8, 6), M(x, aTop - aDrop - 0.24 - 0.02 * Math.sin(((x - aw0) / 0.3) * 1.3), FACADE_Z + aDepth + 0.02));
  }
  P.iron.add(new THREE.CylinderGeometry(0.004, 0.004, aw1 - aw0, 3).rotateZ(Math.PI / 2), M((aw0 + aw1) / 2, aTop - aDrop - 0.2, FACADE_Z + aDepth + 0.02));

  // Cafe tables on the pavement under the awning.
  const tables: [number, number][] = [
    [-2.0, -3.75],
    [2.9, -3.8],
  ];
  for (const [x, z] of tables) {
    P.creamPlain.add(new THREE.CylinderGeometry(0.32, 0.32, 0.035, 18), M(x, Y0 + 0.74, z), { color: 0xe8e2d6 });
    P.iron.add(new THREE.CylinderGeometry(0.025, 0.025, 0.72, 6), M(x, Y0 + 0.37, z));
    P.iron.add(new THREE.CylinderGeometry(0.2, 0.22, 0.03, 12), M(x, Y0 + 0.015, z));
    for (const a of [0.3, 3.4]) {
      const cx = x + Math.cos(a) * 0.55;
      const cz = z + Math.sin(a) * 0.42;
      P.wood.add(new THREE.CylinderGeometry(0.19, 0.19, 0.04, 14), M(cx, Y0 + 0.46, cz), { color: 0x5a3520 });
      for (const [lx, lz] of [
        [0.12, 0.12],
        [-0.12, 0.12],
        [0.12, -0.12],
        [-0.12, -0.12],
      ])
        P.wood.add(new THREE.CylinderGeometry(0.012, 0.012, 0.46, 4), M(cx + lx, Y0 + 0.23, cz + lz), { color: 0x3a2416 });
      const back = new THREE.TorusGeometry(0.17, 0.012, 4, 12, Math.PI);
      P.wood.add(back, M(cx + Math.cos(a) * 0.17, Y0 + 0.62, cz + Math.sin(a) * 0.17, -a + Math.PI / 2), { color: 0x3a2416 });
    }
  }
  spots.tableA = new THREE.Vector3(tables[0][0], Y0 + 0.78, tables[0][1]);
  spots.tableB = new THREE.Vector3(tables[1][0], Y0 + 0.78, tables[1][1]);
  spots.chairA = new THREE.Vector3(tables[0][0] + Math.cos(0.3) * 0.55, Y0 + 0.48, tables[0][1] + Math.sin(0.3) * 0.42);
  spots.door = new THREE.Vector3(X0 + 4.2, Y0, FACADE_Z + 0.2);

  // =============================================================================================================
  // The hotel: three storeys of ochre render, arched ground floor, shutters and a bulb sign.
  const HX0 = HOTEL.x0;
  const HX1 = HOTEL.x1;
  const HZ = HOTEL.z;
  const hTop = HOTEL.top;
  const hH = hTop - Y0;
  const H = new Frame(new THREE.Vector3(HX0, Y0, HZ), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1));
  const hw = HX1 - HX0;
  const ha1: Hole = { x0: 0.45, x1: 1.65, y0: L(1.85), y1: L(3.85), arch: true };
  const hEnt: Hole = { x0: 2.55, x1: 4.0, y0: 0, y1: L(3.95), arch: true };
  const ha2: Hole = { x0: 4.9, x1: 6.1, y0: L(1.85), y1: L(3.85), arch: true };
  const hHoles: Hole[] = [ha1, hEnt, ha2];
  const floorsY = [5.05, 8.2];
  const colsX = [1.05, 3.275, 5.5];
  const upper: Hole[] = [];
  for (const fy of floorsY)
    for (const cx of colsX) {
      const o = { x0: cx - 0.42, x1: cx + 0.42, y0: L(fy), y1: L(fy + 1.6) };
      upper.push(o);
      hHoles.push(o);
    }
  P.ochre.add(wallGeometry(hw, hH, T, hHoles), H.m(), { uv: 0.42 });
  fillWindow(P, H, ha1, { lit: 0.9, room: 'B', frame: 'sash', t: T, frameBatch: P.wood, curtain: 0.15 }, r);
  fillWindow(P, H, ha2, { lit: 0.6, room: 'B', frame: 'sash', t: T, frameBatch: P.wood, curtain: 0.2 }, r);
  const litPattern = [0.0, 0.95, 0.0, 0.7, 0.0, 0.85];
  const shut = [0.95, 0.85, 0.05, 0.9, 0.3, 0.98];
  const drawn = [0.55, 0.15, 0.8, 0.3, 0.6, 0.2];
  const shadows: (number | undefined)[] = [undefined, 1, undefined, 0, undefined, 2];
  upper.forEach((o, i) =>
    fillWindow(P, H, o, { lit: litPattern[i], room: i % 2 ? 'A' : 'B', frame: 'sash', t: T, shutters: shut[i], balcony: i < 3, blinds: i === 3 ? 0.35 : 0, curtain: drawn[i], shadow: shadows[i] }, r),
  );
  // Entrance: double doors with a fanlight, set back; a lobby glow; marble step.
  P.wood.add(new THREE.BoxGeometry(1.45, L(3.1), 0.06), H.m(3.275, L(3.1) / 2, -T * 0.8), { color: 0x3a2618 });
  P.glass.add(openingShape({ x0: 2.6, x1: 3.95, y0: L(3.15), y1: L(3.95), arch: true }), H.m(0, 0, -T * 0.6));
  P.roomA.add(new THREE.PlaneGeometry(1.45, 0.8), H.m(3.275, L(3.55), -T - 0.1), { color: new THREE.Color().setScalar(0.9) });
  for (const dx of [-0.36, 0.36]) {
    P.glass.add(new THREE.PlaneGeometry(0.4, 1.2), H.m(3.275 + dx, L(2.3), -T * 0.8 + 0.035));
    P.roomA.add(new THREE.PlaneGeometry(0.4, 1.2), H.m(3.275 + dx, L(2.3), -T * 0.8 + 0.032), { color: new THREE.Color().setScalar(0.55) });
  }
  P.cream.add(new THREE.BoxGeometry(1.9, 0.12, 0.5), H.m(3.275, 0.06, 0.15), { uv: 1 });
  // Marquee canopy over the door with bulbs.
  P.cream.add(new THREE.BoxGeometry(2.4, 0.16, 1.0), H.m(3.275, L(4.15), 0.5), { uv: 1, color: 0x2a2a2a });
  P.brass.add(new THREE.BoxGeometry(2.42, 0.05, 1.02), H.m(3.275, L(4.15) - 0.08, 0.5));
  for (let x = -1.05; x <= 1.06; x += 0.21) P.bulbs.add(new THREE.SphereGeometry(0.03, 8, 6), H.m(3.275 + x, L(4.15) - 0.1, 0.98));
  for (const dx of [-1.0, 1.0]) P.iron.add(new THREE.CylinderGeometry(0.01, 0.01, 1.2, 4), H.m(3.275 + dx, L(4.15) + 0.5, 0.5, 0, -0.95));
  // Rustication lines on the ground floor, a string course, a deep cornice.
  for (let y = 0.35; y < L(4.3); y += 0.35) P.ochre.add(new THREE.BoxGeometry(hw, 0.03, 0.03), H.m(hw / 2, y, 0.0), { color: 0x8a7050, uv: 1 });
  P.cream.add(new THREE.BoxGeometry(hw, 0.16, 0.12), H.m(hw / 2, L(4.45), 0.06), { uv: 1 });
  P.cream.add(new THREE.BoxGeometry(hw, 0.1, 0.08), H.m(hw / 2, L(7.65), 0.04), { uv: 1 });
  P.cream.add(new THREE.BoxGeometry(hw + 0.2, 0.3, 0.42), H.m(hw / 2, L(10.85), 0.12), { uv: 1 });
  for (let x = 0.2; x < hw; x += 0.4) P.cream.add(new THREE.BoxGeometry(0.12, 0.18, 0.2), H.m(x, L(10.62), 0.1), { uv: 1 });
  P.cream.add(new THREE.BoxGeometry(hw + 0.1, 0.08, 0.35), H.m(hw / 2, hH + 0.04, -0.08), { uv: 1 });
  // Pilasters at the corners.
  for (const x of [0.12, hw - 0.12]) P.cream.add(new THREE.BoxGeometry(0.24, hH - 0.6, 0.08), H.m(x, (hH - 0.6) / 2, 0.04), { uv: 1 });
  // Posters on the ground floor wall.
  const posters = new THREE.Group();
  const pA = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.7), new THREE.MeshStandardMaterial({ map: posterTexture(3, 'GRAN BAILE', 'sábado · muelle 3', '#7a1d2c', '#e8dcc0'), transparent: true, alphaTest: 0.5, roughness: 0.9 }));
  pA.position.set(HX0 + 2.15, Y0 + 1.6, HZ + 0.012);
  const pB = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.7), new THREE.MeshStandardMaterial({ map: posterTexture(8, 'NOCHE DE', 'ánimas · faro viejo', '#1d3a6a', '#e3d6b4'), transparent: true, alphaTest: 0.5, roughness: 0.9 }));
  pB.position.set(HX0 + 4.45, Y0 + 1.5, HZ + 0.012);
  pB.rotation.z = 0.04;
  for (const p of [pA, pB]) {
    p.receiveShadow = true;
    posters.add(p);
  }
  group.add(posters);

  // Hotel east wall (above the cantina), west and back walls.
  const HE = new Frame(new THREE.Vector3(HX1, Y0, HZ), new THREE.Vector3(0, 0, -1), new THREE.Vector3(1, 0, 0));
  const he1: Hole = { x0: 1.9, x1: 2.75, y0: L(8.2), y1: L(9.8) };
  P.ochre.add(wallGeometry(HZ - ZB, hH, T, [he1]), HE.m(), { uv: 0.42 });
  fillWindow(P, HE, he1, { lit: 0.85, room: 'A', frame: 'sash', t: T, shutters: 0.9, curtain: 0.25, shadow: 3 }, r);
  P.cream.add(new THREE.BoxGeometry(HZ - ZB, 0.3, 0.42), HE.m((HZ - ZB) / 2, L(10.85), 0.12), { uv: 1 });
  const HW = new Frame(new THREE.Vector3(HX0, Y0, ZB), new THREE.Vector3(0, 0, 1), new THREE.Vector3(-1, 0, 0));
  const hwHoles: Hole[] = [];
  for (const fy of [1.9, 5.05, 8.2]) for (const cx of [1.2, 3.4]) hwHoles.push({ x0: cx - 0.42, x1: cx + 0.42, y0: L(fy), y1: L(fy + 1.6) });
  P.ochre.add(wallGeometry(HZ - ZB, hH, T, hwHoles), HW.m(), { uv: 0.42 });
  hwHoles.forEach((o, i) =>
    fillWindow(P, HW, o, { lit: [0, 0.8, 0, 0, 0.6, 0][i], room: i % 2 ? 'A' : 'B', frame: 'sash', t: T, shutters: [0.9, 0.95, 0, 0.8, 0.9, 0.2][i], curtain: [0.6, 0.2, 0.9, 0.4, 0.25, 0.7][i], shadow: i === 1 ? 1 : undefined, flowerBox: i === 2 || i === 4 }, r),
  );
  P.cream.add(new THREE.BoxGeometry(HZ - ZB + 0.2, 0.3, 0.42), HW.m((HZ - ZB) / 2, L(10.85), 0.12), { uv: 1 });
  for (const y of [4.45, 7.65]) P.cream.add(new THREE.BoxGeometry(HZ - ZB, 0.12, 0.1), HW.m((HZ - ZB) / 2, L(y), 0.05), { uv: 1 });
  const HB = new Frame(new THREE.Vector3(HX1, Y0, ZB), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, -1));
  const hbHoles: Hole[] = [];
  for (const fy of [5.05, 8.2]) for (const cx of [1.0, 3.2, 5.4]) hbHoles.push({ x0: cx - 0.42, x1: cx + 0.42, y0: L(fy), y1: L(fy + 1.6) });
  P.ochre.add(wallGeometry(hw, hH, T, hbHoles), HB.m(), { uv: 0.42, color: 0xd8ccb8 });
  hbHoles.forEach((o, i) => fillWindow(P, HB, o, { lit: [0, 0, 0.7, 0, 0.5, 0][i], room: 'B', frame: 'sash', t: T, curtain: 0.3 + (i % 3) * 0.2 }, r));
  P.cream.add(new THREE.BoxGeometry(hw + 0.2, 0.3, 0.42), HB.m(hw / 2, L(10.85), 0.12), { uv: 1 });
  // Hotel roof.
  P.tar.add(boxUp(hw - 0.1, 0.3, HZ - ZB - 0.1), M((HX0 + HX1) / 2, 10.75, (HZ + ZB) / 2), { uv: 0.5 });
  P.tar.add(boxUp(hw - 0.3, 0.1, HZ - ZB - 0.3), M((HX0 + HX1) / 2, 4.38, (HZ + ZB) / 2), { uv: 0.5, color: 0x6a5a4a });
  addRoofThings(P, -8.4, 11.05, -7.9, r, 'hotel');
  for (const x of [-9.1, -5.0]) {
    P.brick.add(boxUp(0.55, 1.3, 0.45), M(x, 11.05, -9.3), { uv: 1.2 });
    P.brick.add(boxUp(0.65, 0.08, 0.55), M(x, 12.35, -9.3), { uv: 1.2, color: 0x9a9a9a });
    for (const dx of [-0.12, 0.12]) P.copper.add(new THREE.CylinderGeometry(0.06, 0.06, 0.25, 8), M(x + dx, 12.5, -9.3), { color: 0x8a5a3a });
  }
  spots.chimneyHotel = new THREE.Vector3(-5.0, 12.6, -9.3);
  // A radio mast with a wire to the cantina roof.
  P.iron.add(new THREE.CylinderGeometry(0.02, 0.03, 2.6, 5), M(-4.0, 11.05 + 1.3, -8.8));
  // Drainpipes.
  for (const [x, z, h] of [
    [HX1 - 0.12, HZ + 0.1, hTop],
    [HX0 + 0.12, HZ + 0.1, hTop],
    [X1 - 0.1, ZB - 0.1, yTop],
  ] as const) {
    P.iron.add(new THREE.CylinderGeometry(0.045, 0.045, h - Y0 - 0.3, 8), M(x, (h - 0.3 + Y0) / 2, z));
    for (let y = Y0 + 0.8; y < h - 0.4; y += 1.6) P.iron.add(new THREE.BoxGeometry(0.12, 0.03, 0.12), M(x, y, z));
    // A rainwater head under the parapet, and a shoe kicking out at the foot.
    P.iron.add(new THREE.CylinderGeometry(0.15, 0.07, 0.24, 4, 1).rotateY(Math.PI / 4), M(x, h - 0.32, z));
    P.iron.add(new THREE.CylinderGeometry(0.045, 0.045, 0.22, 8).rotateX(-0.9), M(x, Y0 + 0.08, z + 0.08));
  }
  // Wires: from the radio mast to the stair hut and the hotel's back corner, with porcelain insulators.
  const mastTop = new THREE.Vector3(-4.0, 11.05 + 2.55, -8.8);
  for (const [b, sag] of [
    [new THREE.Vector3(-2.2, yRoof + 1.45, -8.6), 0.35],
    [new THREE.Vector3(HX0 + 0.3, hTop + 0.05, ZB + 0.3), 0.3],
    [new THREE.Vector3(X1 - 0.3, yTop + 0.3, ZB + 0.4), 0.55],
  ] as const) {
    P.iron.add(tubeAlong(catenary(mastTop, b, sag, 18), 0.008, 3));
    P.creamPlain.add(new THREE.CylinderGeometry(0.025, 0.035, 0.07, 6), M(b.x, b.y - 0.03, b.z), { color: 0xe8e4da });
  }
  P.iron.add(new THREE.CylinderGeometry(0.02, 0.02, 0.6, 4), M(X1 - 0.3, yTop, ZB + 0.4));
  for (const y of [0.8, 1.6, 2.3]) P.iron.add(new THREE.BoxGeometry(0.4, 0.015, 0.015), M(mastTop.x, 11.05 + y, mastTop.z, 0.7));

  // =============================================================================================================
  // Signs.
  // Neon script on the cantina's stepped parapet: a dark backboard of glass tubes, and the lit tubes in front.
  const signW = 4.3;
  const signH = signW / 4;
  const back = new THREE.Mesh(
    new RoundedBoxGeometry(signW + 0.2, signH + 0.15, 0.06, 2, 0.04),
    new THREE.MeshStandardMaterial({ color: 0x111215, roughness: 0.35, metalness: 0.4, map: neonBackTexture('La Última Ola', neonFont) }),
  );
  back.position.set(1.0, 8.35, FACADE_Z + 0.32);
  back.castShadow = true;
  group.add(back);
  const neonMat = new THREE.MeshBasicMaterial({ map: neonTexture('La Última Ola', neonFont), color: new THREE.Color(1.0, 0.16, 0.42).multiplyScalar(26), transparent: true, alphaTest: 0.25, depthWrite: true });
  const neon = new THREE.Mesh(new THREE.PlaneGeometry(signW, signH), neonMat);
  neon.position.set(1.0, 8.35, FACADE_Z + 0.37);
  group.add(neon);
  for (const dx of [-1.7, 1.7]) P.iron.add(new THREE.CylinderGeometry(0.015, 0.015, 0.32, 4).rotateX(Math.PI / 2), M(1.0 + dx, 8.35, FACADE_Z + 0.16));

  // The blade sign on the corner, at 45°: red enamel with cream edges and cyan neon letters on both faces.
  const bladeTex = bladeLetters('CANTINA');
  const bladeGroup = new THREE.Group();
  const bladeH = 3.6;
  const bladeW = 0.62;
  const bladeBody = new THREE.Mesh(new RoundedBoxGeometry(bladeW, bladeH, 0.14, 2, 0.04), mats.plain(0x7e1820, 0.45, 0.1));
  bladeBody.castShadow = true;
  bladeGroup.add(bladeBody);
  const bladeEdge = new THREE.Mesh(new THREE.BoxGeometry(bladeW + 0.06, bladeH + 0.06, 0.1), mats.plain(0xe6dcc2, 0.5));
  bladeGroup.add(bladeEdge);
  const bladeNeon = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.2, 0.85, 1.0).multiplyScalar(8), alphaMap: bladeTex, transparent: true, alphaTest: 0.3 });
  for (const s of [-1, 1]) {
    const face = new THREE.Mesh(new THREE.PlaneGeometry(bladeW * 0.86, bladeH * 0.94), bladeNeon);
    face.position.z = s * 0.075;
    if (s < 0) face.rotation.y = Math.PI;
    bladeGroup.add(face);
  }
  const bladeCap = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.5, 8), mats.plain(0xc9a24a, 0.35, 0.9));
  bladeCap.position.y = bladeH / 2 + 0.3;
  bladeGroup.add(bladeCap);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), mats.plain(0xc9a24a, 0.35, 0.9));
  ball.position.y = bladeH / 2 + 0.6;
  bladeGroup.add(ball);
  const a45 = Math.PI / 4;
  const out = 0.55;
  bladeGroup.position.set(CX + Math.sin(a45) * (R + out), 6.45, CZ + Math.cos(a45) * (R + out));
  bladeGroup.rotation.y = a45 + Math.PI / 2;
  group.add(bladeGroup);
  for (const y of [5.0, 7.9]) P.iron.add(new THREE.BoxGeometry(0.05, 0.05, out + 0.1), M(CX + Math.sin(a45) * (R + out / 2), y, CZ + Math.cos(a45) * (R + out / 2), a45));

  // Hotel bulb sign, on the east pilaster, standing out from the wall.
  const bulbTex = bulbLetters('HOTEL');
  const hs = new THREE.Group();
  const hsBody = new THREE.Mesh(new RoundedBoxGeometry(0.12, 3.6, 0.7, 2, 0.03), mats.plain(0x1e2a24, 0.5, 0.2));
  hsBody.castShadow = true;
  hs.add(hsBody);
  const bulbMat = new THREE.MeshStandardMaterial({ color: 0x222222, emissive: new THREE.Color(1.0, 0.82, 0.55), emissiveIntensity: 7, emissiveMap: bulbTex, roughness: 0.4 });
  for (const s of [-1, 1]) {
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 3.45), bulbMat);
    face.position.x = s * 0.065;
    face.rotation.y = s * Math.PI / 2;
    hs.add(face);
  }
  hs.position.set(HX1 - 0.45, 7.6, HZ + 0.55);
  group.add(hs);

  // =============================================================================================================
  // Materials and meshes.
  const tile = tileTexture();
  const tileMat = new THREE.MeshStandardMaterial({ map: tile, roughness: 0.18, metalness: 0, vertexColors: true, envMapIntensity: 1.5 });
  const roomMatA = new THREE.MeshBasicMaterial({ map: roomWallTexture(1, '#8a6a48'), color: new THREE.Color(2.2, 1.45, 0.85), vertexColors: true });
  const roomMatB = new THREE.MeshBasicMaterial({ map: roomWallTexture(2, '#6a7a6a'), color: new THREE.Color(2.0, 1.35, 0.85), vertexColors: true });
  const blindsMat = new THREE.MeshStandardMaterial({ map: blindsTexture(), transparent: false, alphaTest: 0.5, roughness: 0.8, emissive: 0xffaa66, emissiveIntensity: 0.25, side: THREE.DoubleSide, vertexColors: true });
  // Window glass: drawn after everything else, adding only its reflection (it transmits nearly all light).
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x000000, roughness: 0.04, metalness: 0.0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, envMapIntensity: 1.5, vertexColors: true, side: THREE.DoubleSide });
  // Curtains glow with the lamp behind them; the shadows of people drift slowly about the far wall.
  const curtainMat = new THREE.MeshBasicMaterial({ map: curtainTexture(), vertexColors: true, color: new THREE.Color(1.5, 1.2, 0.85), side: THREE.DoubleSide });
  const shadowMat = new THREE.ShaderMaterial({
    uniforms: { uTime: shared ? shared.uTime : { value: 0 }, tSil: { value: silhouetteTexture() } },
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
uniform float uTime;
varying vec2 vUv;
varying float vDark;
void main() {
  vUv = uv;
  vDark = color.g;
  float s = color.r * 40.0;
  // wander along the wall (the plane is vertical, so its tangent is the normal turned a quarter in plan)
  vec3 tng = vec3(normal.z, 0.0, -normal.x);
  float drift = sin(uTime * 0.17 + s) * 0.6 + sin(uTime * 0.11 + s * 1.7) * 0.4;
  vec3 p = position + tng * drift * 0.16 + vec3(0.0, sin(uTime * 0.5 + s) * 0.01, 0.0);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`,
    fragmentShader: /* glsl */ `
uniform sampler2D tSil;
varying vec2 vUv;
varying float vDark;
void main() {
  float a = texture2D(tSil, vUv).a * clamp(vDark, 0.0, 1.0);
  if (a < 0.01) discard;
  gl_FragColor = vec4(0.0, 0.0, 0.0, a);
}`,
  });
  const plaster = (c: number, n: number) => mats.surface('plaster', c, { roughness: 1, normalScale: n });
  const meshes: [Batch, THREE.Material, boolean, boolean][] = [
    [P.rose, weathered(plaster(0xc28479, 0.8), 'plaster', { ground: SIDEWALK_Y }), true, true],
    [P.ochre, weathered(plaster(0xbf8e48, 0.8), 'plaster', { ground: SIDEWALK_Y }), true, true],
    [P.cream, weathered(plaster(0xe4d9c2, 0.5), 'plaster', { ground: SIDEWALK_Y, amount: 0.55 }), true, true],
    [P.creamPlain, mats.plain(0xffffff, 0.6), true, true],
    [P.tile, tileMat, false, true],
    [P.frames, mats.plain(0x2d3a36, 0.45, 0.5), true, true],
    [P.green, mats.plain(0x355a40, 0.7), true, true],
    [P.wood, mats.surface('planks', 0xffffff, { roughness: 0.75 }), true, true],
    [P.iron, weathered(mats.iron, 'iron', { amount: 0.7 }), true, true],
    [P.curtain, curtainMat, false, false],
    [P.shadow, shadowMat, false, false],
    [P.leaf, mats.plain(0xffffff, 0.7), true, true],
    [P.tar, mats.surface('gravel', 0x2c2a28, { roughness: 1 }), true, true],
    [P.brick, mats.surface('ashlar', 0x7a4a3a, { roughness: 1 }), true, true],
    [P.roomA, roomMatA, false, false],
    [P.roomB, roomMatB, false, false],
    [P.blinds, blindsMat, true, true],
    [P.awning, mats.plain(0xffffff, 0.85, 0, { side: THREE.DoubleSide }), true, true],
    [P.bulbs, mats.glow(0xffc580, 10), false, false],
    [P.copper, mats.plain(0x7a9a8a, 0.6, 0.6), true, true],
    [P.brass, mats.plain(0xc9a24a, 0.3, 1), true, true],
  ];
  for (const [b, m, cast, recv] of meshes) {
    if (b.empty) continue;
    const mesh = b.mesh(m, cast, recv);
    group.add(mesh);
    pickables.push(mesh);
  }
  if (!P.glass.empty) {
    const glass = P.glass.mesh(glassMat, false, false);
    glass.layers.set(LAYER_FX);
    glass.renderOrder = 5;
    group.add(glass);
  }

  let tt = 0;
  return {
    group,
    pickables,
    spots,
    update(t: number) {
      tt = t;
      const f = lights.level.neon ?? 1;
      neonMat.color.setRGB(1.0, 0.16, 0.42).multiplyScalar(26 * f);
      // the blade's letters chase upward once in a while
      void tt;
    },
  };
}

/** Rooftop clutter: a timber water tank on legs and a vent. */
function addRoofThings(P: Parts, x: number, y: number, z: number, r: () => number, _kind: string): void {
  const legs = 0.9;
  for (const [dx, dz] of [
    [-0.42, -0.42],
    [0.42, -0.42],
    [-0.42, 0.42],
    [0.42, 0.42],
  ])
    P.wood.add(boxUp(0.08, legs, 0.08), M(x + dx, y, z + dz), { color: 0x5a4532 });
  P.wood.add(boxUp(1.1, 0.06, 1.1), M(x, y + legs, z), { color: 0x5a4532 });
  const tank = new THREE.CylinderGeometry(0.58, 0.62, 1.1, 20, 1, false);
  tank.translate(0, 0.55, 0);
  P.wood.add(tank, M(x, y + legs + 0.06, z), { uv: 2.2, color: 0x8a7058 });
  for (const h of [0.2, 0.55, 0.9]) P.iron.add(new THREE.TorusGeometry(0.61, 0.018, 4, 24).rotateX(Math.PI / 2), M(x, y + legs + 0.06 + h, z));
  const lid = new THREE.ConeGeometry(0.68, 0.45, 20);
  P.wood.add(lid, M(x, y + legs + 0.06 + 1.1 + 0.22, z), { uv: 2.2, color: 0x6a5240 });
  P.iron.add(new THREE.CylinderGeometry(0.12, 0.12, 0.4, 10), M(x + 1.5, y + 0.2, z + 0.6 + r() * 0.2));
  P.iron.add(new THREE.ConeGeometry(0.2, 0.18, 10), M(x + 1.5, y + 0.5, z + 0.7));
}
