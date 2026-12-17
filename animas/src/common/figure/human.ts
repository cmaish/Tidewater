import * as THREE from 'three';
import { along, FigureBuilder, smooth, type Paint, type Surface, type Weights } from './builder';
import { apron, frontOf, frontPanel, JACKET, rebozo, ringAt, seat, skirtSkin, torsoSkin } from './clothes';
import { hat } from './hats';
import { cuff, SIDES, shoe, sleeveSkin, trouserLeg, type Side } from './limbs';
import { B, REST } from './rig';
import { blob, decal, loft, ringPoint, tube, V, weldNormals, type Ring } from './shapes';

/**
 * Living people for the figure kit: a sculpted head with a face (eyes, lids, brows, nose, lips, ears), hair and
 * beards, skin-covered hands with jointed fingers, and the clothes of sailors, shipwrights, soldiers and tavern
 * folk, on the same skeleton (and so the same poses) as the calacas.
 */

export type HairStyle = 'short' | 'cropped' | 'long' | 'tied' | 'bald' | 'curly' | 'bun' | 'braid';
export type BeardStyle = 'none' | 'stubble' | 'moustache' | 'goatee' | 'full' | 'braided';

/** What a living figure wears and looks like (the human part of Style; see Style in world/people.ts). */
export interface HumanLook {
  skin?: number;
  eyes?: number;
  hair?: HairStyle;
  hairColor?: number;
  beard?: BeardStyle;
  beardColor?: number;
  patch?: 'L' | 'R';
  earring?: boolean;
  scar?: boolean;
  pipe?: boolean;
  /** The shirt and, for a striped one, its stripe. */
  shirt?: number;
  stripe?: number;
  /** Shirt sleeves pushed up past the elbow. */
  rolled?: boolean;
  waistcoat?: number;
  coat?: 'frock' | 'uniform';
  /** The coat's colour is `jacket`; facings are its cuffs, lapels and collar. */
  jacket?: number;
  facings?: number;
  sash?: number;
  trousers?: number;
  legs?: 'trousers' | 'wide' | 'breeches' | 'rolled';
  stockings?: number;
  feet?: 'shoes' | 'boots' | 'bare';
  /** A woman's bodice and skirt (dress), the underskirt (ruffle), an apron and a shawl. */
  dress?: number;
  ruffle?: number;
  apron?: number;
  shawl?: number;
  hat?: string;
  hatColor?: number;
  band?: number;
  cutlass?: boolean;
  pistol?: boolean;
  spyglass?: boolean;
  peg?: 'L' | 'R';
  hook?: 'L' | 'R';
  parrot?: number;
  child?: boolean;
}

// --- The head ------------------------------------------------------------------------------------------------------------

export interface HeadShape {
  width: number;
  jaw: number;
  cheek: number;
  nose: number;
  chin: number;
  brow: number;
}

const HC = V(0, 1.618, -0.004);
const HRX = 0.078;
const HRY = 0.11;
const HRZ = 0.097;
const EYES = [-1, 1].map((s) => V(s * 0.38, 0.03, 0.925).normalize());
const CHEEKS = [-1, 1].map((s) => V(s * 0.66, -0.24, 0.71).normalize());
const TEMPLES = [-1, 1].map((s) => V(s * 0.95, 0.25, 0.18).normalize());
const BROWS = EYES.map((e) => e.clone().add(V(0, 0.2, 0)).normalize());

/** The head's surface in direction d (unit) from its centre. */
export function headPoint(d: THREE.Vector3, sh: HeadShape, out = new THREE.Vector3()): THREE.Vector3 {
  const front = smooth(0.0, 0.85, d.z);
  const low = smooth(0.05, -0.95, d.y);
  let x = d.x * HRX * sh.width;
  let y = d.y * HRY;
  let z = d.z * HRZ;
  // the jaw and chin narrower than the cranium
  x *= 1 - (0.3 - 0.14 * (sh.jaw - 1)) * low ** 1.3;
  // the back of the skull tucks in above the neck
  z *= 1 - 0.32 * smooth(-0.2, -0.9, d.y) * smooth(0.1, -0.7, d.z);
  // under the jaw, a floor rising from the chin back to the neck
  const floor = -0.103 + 0.05 * smooth(0.65, -0.3, d.z);
  if (y < floor + 0.015) {
    const k = smooth(floor + 0.015, floor - 0.04, y);
    y += (floor - y) * k * 0.85;
  }
  // the chin forward, the face a little flatter than the ellipsoid
  z += 0.008 * sh.chin * Math.exp(-(((d.y + 0.8) / 0.2) ** 2)) * front;
  z -= 0.006 * front * smooth(0.25, 0.75, Math.abs(d.x));
  out.set(x, y, z).add(HC);
  let push = 0;
  for (const e of EYES) push -= 0.0065 * Math.exp(-(1 - d.dot(e)) / 0.011);
  for (const e of BROWS) push += 0.0035 * sh.brow * Math.exp(-(1 - d.dot(e)) / 0.012);
  for (const e of CHEEKS) push += 0.005 * sh.cheek * Math.exp(-(1 - d.dot(e)) / 0.03);
  for (const e of TEMPLES) push -= 0.003 * Math.exp(-(1 - d.dot(e)) / 0.04);
  return out.addScaledVector(d, push);
}

/** The head's outward normal in direction d (by finite differences). */
export function headNormal(d: THREE.Vector3, sh: HeadShape): THREE.Vector3 {
  const t1 = Math.abs(d.y) < 0.9 ? V(0, 1, 0).cross(d).normalize() : V(1, 0, 0).cross(d).normalize();
  const t2 = new THREE.Vector3().crossVectors(d, t1).normalize();
  const h = 0.01;
  const a = headPoint(d.clone().addScaledVector(t1, h).normalize(), sh);
  const b = headPoint(d.clone().addScaledVector(t1, -h).normalize(), sh);
  const c = headPoint(d.clone().addScaledVector(t2, h).normalize(), sh);
  const e = headPoint(d.clone().addScaledVector(t2, -h).normalize(), sh);
  const n = new THREE.Vector3().crossVectors(a.sub(b), c.sub(e));
  if (n.lengthSq() < 1e-14) return d.clone();
  n.normalize();
  if (n.dot(d) < 0) n.negate();
  return n;
}

/** The direction from the head's centre that lands nearest the front-facing point (x, y). */
function dirAt(x: number, y: number, sh: HeadShape): THREE.Vector3 {
  const u = x / (HRX * sh.width);
  const v = (y - HC.y) / HRY;
  const w = Math.sqrt(Math.max(0.05, 1 - u * u - v * v));
  return V(u, v, w).normalize();
}

/** Lower face on the jaw (so the mouth can open), the rest on the head. */
function faceSkin(p: THREE.Vector3): Weights {
  const j = smooth(1.551, 1.537, p.y) * smooth(-0.02, 0.04, p.z) * (1 - smooth(0.05, 0.075, Math.abs(p.x)));
  return j > 0 ? [[B.head, 1 - j], [B.jaw, j]] : [[B.head, 1]];
}

/** A shell lying on the head (hair, a beard, a scarf): mask 0..1 where it shows, thick its height there. */
interface ShellPart {
  /** Segments round and down. */
  w: number;
  h: number;
  /** The part of the sphere it covers: phi round (0 at −x, π/2 the front), theta down from the crown. */
  phi?: [number, number];
  theta?: [number, number];
}

function headShell(f: FigureBuilder, sh: HeadShape, mask: (d: THREE.Vector3) => number, thick: (d: THREE.Vector3) => number, paint: Paint, tint: ((d: THREE.Vector3, s: Surface) => void) | undefined, part: ShellPart): void {
  const g = new THREE.SphereGeometry(1, part.w, part.h, part.phi?.[0] ?? 0, part.phi?.[1] ?? Math.PI * 2, part.theta?.[0] ?? 0, part.theta?.[1] ?? Math.PI);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const d = new THREE.Vector3();
  const dirs: THREE.Vector3[] = [];
  for (let i = 0; i < pos.count; i++) {
    d.fromBufferAttribute(pos, i).normalize();
    dirs.push(d.clone());
    const m = mask(d);
    const p = headPoint(d, sh);
    const n = headNormal(d, sh);
    // where it doesn't show, tuck it under the skin
    p.addScaledVector(n, -0.004 + (thick(d) + 0.0048) * smooth(0.25, 0.75, m));
    pos.setXYZ(i, p.x, p.y, p.z);
  }
  g.computeVertexNormals();
  weldNormals(g);
  f.add(g, null, paint, faceSkin, (i, _p, _n, s) => {
    if (tint) tint(dirs[i], s);
  });
}

/** Where hair grows: above a hairline that dips to the nape behind and stops over the ears (unless it covers them). */
function hairMask(d: THREE.Vector3, coverEars: boolean): number {
  const fr = smooth(-0.35, 0.6, d.z);
  let h = -0.5 + 0.92 * fr;
  h -= 0.05 * Math.exp(-((d.x / 0.15) ** 2)) * fr;
  const side = Math.abs(d.x);
  const ear = Math.exp(-((d.z / 0.35) ** 2)) * smooth(0.6, 0.9, side);
  h += (coverEars ? -0.15 - h : 0.2 - h) * ear;
  const burns = Math.exp(-(((d.z - 0.3) / 0.1) ** 2)) * smooth(0.7, 0.9, side);
  h += (-0.22 - h) * burns * (coverEars ? 0 : 1);
  return smooth(h - 0.05, h + 0.05, d.y);
}

/** Where a beard grows: the jaw, chin and cheeks below the cheekbones, round the mouth. */
function beardMask(d: THREE.Vector3): number {
  // below a line from under the nose, along the cheeks to the sideburns; clear of the lips
  const top = -0.5 + 0.5 * smooth(0.3, 0.9, Math.abs(d.x));
  const below = smooth(top + 0.06, top - 0.08, d.y);
  const fwd = smooth(-0.36, 0.0, d.z);
  const e = (d.x / 0.3) ** 2 + ((d.y + 0.63) / 0.085) ** 2;
  return below * fwd * smooth(0.75, 1.15, e);
}

const hairTint = (base: THREE.Color) => (d: THREE.Vector3, s: Surface) => {
  // strands: fine streaks round the head, a sheen on the crown
  const n = Math.sin(d.x * 61 + d.z * 37) * Math.sin(d.y * 83 + d.x * 19);
  s.c.copy(base).multiplyScalar(0.86 + 0.22 * (0.5 + 0.5 * n) + 0.1 * smooth(0.6, 1, d.y));
};

export function buildHead(f: FigureBuilder, look: HumanLook, vary: () => number): HeadShape {
  const sh: HeadShape = {
    width: 0.94 + vary() * 0.12,
    jaw: 0.85 + vary() * 0.35,
    cheek: 0.6 + vary() * 0.8,
    nose: 0.8 + vary() * 0.5,
    chin: 0.4 + vary() * 1.2,
    brow: 0.6 + vary() * 0.8,
  };
  const skinC = new THREE.Color(look.skin ?? 0xc89070);
  const skin: Paint = { color: skinC, rough: 0.55, sheen: 0.18 };
  const hairC = new THREE.Color(look.hairColor ?? 0x2a1c12);
  const beardC = new THREE.Color(look.beardColor ?? look.hairColor ?? 0x2a1c12);
  const blush = skinC.clone().lerp(new THREE.Color(0xc04030), 0.22);
  const beard = look.beard ?? 'none';
  const shadowed = beard === 'stubble' || beard === 'goatee' || beard === 'moustache';
  const bearded = beard === 'full' || beard === 'braided';
  const hs = look.hair ?? 'short';
  const cover = hs === 'long' || hs === 'curly' || hs === 'braid' || hs === 'bun';
  // under hair and beards the skin takes their colour, so their edges melt into it
  const scalp = hs !== 'bald' && look.hat !== 'headscarf';

  // --- The head itself ---------------------------------------------------------------------------------------------
  const g = new THREE.SphereGeometry(1, 22, 16);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const dirs: THREE.Vector3[] = [];
  const d = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    d.fromBufferAttribute(pos, i).normalize();
    dirs.push(d.clone());
    const p = headPoint(d, sh);
    pos.setXYZ(i, p.x, p.y, p.z);
  }
  g.computeVertexNormals();
  weldNormals(g);
  f.add(g, null, skin, faceSkin, (i, p, _n, s) => {
    const dd = dirs[i];
    let cheek = 0;
    for (const e of CHEEKS) cheek = Math.max(cheek, Math.exp(-(1 - dd.dot(e)) / 0.05));
    s.c.lerp(blush, 0.35 * cheek);
    if (shadowed) s.c.lerp(beardC, 0.3 * beardMask(dd));
    if (bearded) s.c.lerp(beardC, 0.85 * smooth(0.2, 0.5, beardMask(dd)));
    if (scalp) s.c.lerp(hairC, 0.9 * smooth(0.2, 0.5, hairMask(dd, cover)));
    let socket = 0;
    for (const e of EYES) socket = Math.max(socket, Math.exp(-(1 - dd.dot(e)) / 0.02));
    s.ao = 1 - 0.3 * socket - 0.35 * smooth(1.53, 1.505, p.y) * smooth(0.03, -0.03, p.z);
  });

  // --- Eyes, lids and brows ------------------------------------------------------------------------------------------
  const iris = new THREE.Color(look.eyes ?? [0x3a2414, 0x4a3018, 0x51606a, 0x55603a][Math.floor(vary() * 4)]);
  EYES.forEach((e, k) => {
    const side = k === 0 ? 'R' : 'L';
    const n = headNormal(e, sh);
    const c = headPoint(e, sh).addScaledVector(n, -0.0068);
    if (look.patch === side) {
      const pc = headPoint(e, sh).addScaledVector(n, 0.002);
      f.add(blob(pc, 0.017, 0.014, 0.005, 10, 6).applyMatrix4(new THREE.Matrix4().makeRotationY(Math.atan2(e.x, e.z)).setPosition(0, 0, 0)), null, { color: 0x0e0b09, rough: 0.5 }, B.head);
      return;
    }
    f.add(blob(c, 0.0104, 0.0104, 0.0104, 8, 6), null, { color: 0xe6ddd2, rough: 0.2, ao: 0.85 }, B.head);
    const front = c.clone().add(V(e.x * 0.12, 0, 1).normalize().multiplyScalar(0.0101));
    const fn = V(e.x * 0.12, 0, 1).normalize();
    f.add(decal(front, fn, 0.0052, 9), null, { color: iris, rough: 0.15 }, B.head);
    f.add(decal(front.clone().addScaledVector(fn, 0.0004), fn, 0.0023, 7), null, { color: 0x050403, rough: 0.1 }, B.head);
    // the upper lid over the top of the eye, a fold of skin
    f.add(blob(c.clone().add(V(0, 0.0058, 0.0012)), 0.0118, 0.0062, 0.0112, 8, 4), null, { ...skin, color: skinC.clone().multiplyScalar(0.93) }, B.head);
    // a brow
    const s = k === 0 ? -1 : 1;
    const pts: THREE.Vector3[] = [];
    for (const t of [-1, -0.2, 0.6, 1]) {
      const dd = V(e.x + s * 0.12 * t, 0.2 + 0.03 * (1 - t * t) - 0.02 * Math.max(0, t), e.z).normalize();
      pts.push(headPoint(dd, sh).addScaledVector(headNormal(dd, sh), 0.0018));
    }
    f.add(tube(pts, [0.0022, 0.003, 0.003, 0.0018], 4, { ry: [0.0014, 0.0018, 0.0018, 0.0012] }), null, { color: look.beard && look.beardColor ? beardC : hairC, rough: 0.8, sheen: 0.4 }, B.head);
  });
  if (look.patch) {
    // the patch's cord round the head, over the hair
    const s = look.patch === 'L' ? 1 : -1;
    const pts: THREE.Vector3[] = [];
    for (let k = 0; k <= 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      const dd = V(Math.sin(a) * 1.0, 0.06 + 0.42 * (0.5 - 0.5 * Math.cos(a)) * (k < 6 ? 1 : 0.8), Math.cos(a)).normalize();
      dd.x = s * Math.abs(dd.x) * (a < Math.PI ? 1 : -1);
      const lift = hairMask(dd, false) > 0.5 && look.hair !== 'bald' ? 0.012 : 0.002;
      pts.push(headPoint(dd.normalize(), sh).addScaledVector(headNormal(dd, sh), lift));
    }
    f.add(tube(pts, pts.map(() => 0.0016), 3, { caps: false }), null, { color: 0x0e0b09, rough: 0.6 }, B.head);
  }

  // --- Nose ---------------------------------------------------------------------------------------------------------
  {
    const k = sh.nose;
    const bridge = headPoint(V(0, 0.06, 1).normalize(), sh);
    const tipD = V(0, -0.33, 1).normalize();
    const tip = headPoint(tipD, sh).add(V(0, 0, 0.0105 * k));
    const mid = bridge.clone().lerp(tip, 0.55).add(V(0, 0, 0.004 * k));
    const pts = [bridge.clone().add(V(0, 0, -0.005)), mid, tip, tip.clone().add(V(0, -0.005, -0.006))];
    f.add(tube(pts, [0.004, 0.0048 * k, 0.0072 * k, 0.0055], 7, { ry: [0.004, 0.0052, 0.007, 0.0052] }), null, skin, B.head, (_i, p, _n, s) => {
      s.c.lerp(blush, 0.25 * smooth(mid.y, tip.y, p.y));
    });
    for (const s of [-1, 1]) {
      f.add(blob(tip.clone().add(V(s * 0.0075 * k, -0.003, -0.0065)), 0.0052, 0.0044, 0.0056, 6, 4), null, skin, B.head, (_i, p, _n, sf) => {
        sf.ao = 0.75 + 0.25 * smooth(tip.y - 0.006, tip.y, p.y);
      });
    }
  }

  // --- Mouth ----------------------------------------------------------------------------------------------------------
  {
    const lipC = skinC.clone().lerp(new THREE.Color(0x9a3a34), 0.35).multiplyScalar(0.92);
    const lip = (y: number, r: number, cup: number) => {
      const pts: THREE.Vector3[] = [];
      for (const x of [-0.021, -0.012, 0, 0.012, 0.021]) {
        const yy = y + cup * (1 - (x / 0.021) ** 2);
        pts.push(headPoint(dirAt(x, yy, sh), sh).add(V(0, 0, 0.0016 - 0.0022 * (x / 0.021) ** 2)));
      }
      return tube(pts, [r * 0.5, r * 0.9, r, r * 0.9, r * 0.5], 6, { ry: pts.map(() => r * 0.7) });
    };
    f.add(lip(1.5535, 0.0032, 0.0012), null, { color: lipC, rough: 0.4 }, B.head);
    f.add(lip(1.5465, 0.004, -0.0008), null, { color: lipC, rough: 0.4 }, B.jaw);
    // the dark of the mouth behind them, seen when the jaw drops
    f.add(blob(headPoint(dirAt(0, 1.55, sh), sh).add(V(0, 0, -0.01)), 0.017, 0.006, 0.008, 6, 4), null, { color: 0x2a0d0a, rough: 0.6, ao: 0.3 }, B.head);
    if (look.scar) {
      const c = headPoint(CHEEKS[1].clone().add(V(0.05, 0.12, 0)).normalize(), sh);
      f.add(decal(c.addScaledVector(headNormal(CHEEKS[1], sh), 0.0009), headNormal(CHEEKS[1], sh), 0.0016, 5, 9, 1.1), null, { color: skinC.clone().lerp(new THREE.Color(0xf0c8c0), 0.5), rough: 0.35 }, B.head);
    }
    if (look.pipe) {
      // a clay pipe in the corner of the mouth, its bowl held out
      const m0 = headPoint(dirAt(0.014, 1.55, sh), sh).add(V(0, 0, 0.003));
      const m1 = m0.clone().add(V(0.03, -0.03, 0.05));
      const m2 = m1.clone().add(V(0.012, -0.002, 0.016));
      f.add(tube([m0, m1, m2], [0.0022, 0.0022, 0.0028], 5), null, { color: 0xe8e0d0, rough: 0.6 }, B.jaw);
      f.add(new THREE.CylinderGeometry(0.0085, 0.0065, 0.022, 9).translate(m2.x, m2.y + 0.01, m2.z), null, { color: 0xe8e0d0, rough: 0.6 }, B.jaw);
      f.add(new THREE.CircleGeometry(0.007, 9).rotateX(-Math.PI / 2).translate(m2.x, m2.y + 0.0212, m2.z), null, { color: 0x2a1408, rough: 0.9 }, B.jaw);
    }
  }

  // --- Ears -----------------------------------------------------------------------------------------------------------
  for (const s of [-1, 1]) {
    const c = V(s * (HRX * sh.width - 0.002), 1.607, -0.008);
    const m = new THREE.Matrix4().makeRotationY(s * 0.35).setPosition(c);
    f.add(blob(V(0, 0, 0), 0.0075, 0.026, 0.017, 7, 6), m, skin, B.head, (_i, p, _n, sf) => {
      sf.c.lerp(blush, 0.3);
      sf.ao = 0.85;
      void p;
    });
    f.add(decal(V(s * 0.0072, 0.002, 0.002), V(s, 0, 0.15), 0.008, 7, 1.0).scale(1, 1.6, 1), m, { ...skin, color: skinC.clone().multiplyScalar(0.62), ao: 0.6 }, B.head);
    if (look.earring && s === -1) {
      f.add(new THREE.TorusGeometry(0.0075, 0.0014, 4, 10).rotateY(Math.PI / 2).translate(0, -0.03, 0.004), m, { color: 0xd8a640, rough: 0.25, metal: 1 }, B.head);
    }
  }

  // --- Neck -----------------------------------------------------------------------------------------------------------
  f.add(loft([
    { y: 1.575, rx: 0.05, rz: 0.052, z: -0.02 },
    { y: 1.51, rx: 0.057, rz: 0.058, z: -0.014 },
    { y: 1.46, rx: 0.061, rz: 0.06, z: -0.012 },
    { y: 1.42, rx: 0.078, rz: 0.066, z: -0.01 },
  ], 14), null, skin, along([
    [B.head, 1.53],
    [B.chest, 1.465],
  ]), (_i, p, _n, s) => {
    s.ao = 0.8 + 0.2 * smooth(1.5, 1.45, p.y);
  });

  // --- Hair ------------------------------------------------------------------------------------------------------------
  const hp: Paint = { color: hairC, rough: 0.62, sheen: 0.5 };
  const ht = hairTint(hairC);
  const thickOf: Record<HairStyle, number> = { short: 0.008, cropped: 0.004, long: 0.01, tied: 0.008, bald: 0.006, curly: 0.015, bun: 0.008, braid: 0.008 };
  const th = thickOf[hs];
  if (hs === 'bald') {
    // a fringe round the back and over the ears
    headShell(f, sh, (dd) => smooth(0.35, 0.15, dd.y) * smooth(-0.5, -0.3, dd.y) * smooth(0.45, 0.2, dd.z) * (1 - Math.exp(-((dd.z / 0.3) ** 2)) * smooth(0.7, 0.9, Math.abs(dd.x)) * smooth(-0.1, 0.25, dd.y)), () => th, hp, ht, { w: 20, h: 7, theta: [0.3 * Math.PI, 0.42 * Math.PI] });
  } else if (look.hat !== 'headscarf') {
    const covered = look.hat === 'bandana' || look.hat === 'knit';
    headShell(f, sh, (dd) => hairMask(dd, cover), (dd) => (hs === 'curly' ? th * (1 + 0.45 * Math.sin(dd.x * 41) * Math.sin(dd.y * 43) * Math.sin(dd.z * 39)) : th) * (1 + 0.4 * smooth(0.2, 0.9, dd.y)), hp, (dd, s) => {
      ht(dd, s);
      if (hs === 'cropped') s.c.lerp(skinC, 0.25);
    }, covered ? { w: 22, h: 6, theta: [0.36 * Math.PI, 0.38 * Math.PI] } : { w: 22, h: 12, theta: [0, 0.74 * Math.PI] });
  }
  const behind = (y: number, z: number) => V(0, y, z);
  const neckSkin = along([
    [B.head, 1.56],
    [B.chest, 1.44],
  ]);
  if (hs === 'long') {
    const rings: Ring[] = [
      { y: 1.64, rx: 0.084, rz: 0.082, z: -0.012 },
      { y: 1.56, rx: 0.084, rz: 0.075, z: -0.03 },
      { y: 1.48, rx: 0.092, rz: 0.06, z: -0.05 },
      { y: 1.41, rx: 0.11, rz: 0.05, z: -0.06 },
      { y: 1.38, rx: 0.11, rz: 0.04, z: -0.062 },
    ];
    const arc = { a0: Math.PI - 0.2, a1: Math.PI * 2 + 0.2 };
    f.add(loft(rings, 14, arc), null, hp, neckSkin, (_i, p, _n, s) => ht(p.clone().sub(HC).normalize(), s));
    f.add(loft(rings, 14, { ...arc, inward: true }), null, { ...hp, ao: 0.4 }, neckSkin);
  } else if (hs === 'tied') {
    const pts = [behind(1.585, -0.092), behind(1.53, -0.105), behind(1.47, -0.112), behind(1.42, -0.105)];
    f.add(tube(pts, [0.012, 0.011, 0.008, 0.004], 6), null, hp, neckSkin, (_i, p, _n, s) => ht(p.clone().sub(HC).normalize(), s));
    f.add(blob(behind(1.578, -0.1), 0.013, 0.008, 0.008, 7, 5), null, { color: 0x1a1412, rough: 0.5, sheen: 0.4 }, B.head);
  } else if (hs === 'bun') {
    f.add(blob(behind(1.655, -0.1), 0.032, 0.028, 0.028, 10, 8), null, hp, B.head, (_i, p, _n, s) => ht(p.clone().sub(HC).normalize(), s));
  } else if (hs === 'braid') {
    for (let k = 0; k < 9; k++) {
      const t = k / 8;
      const p = behind(1.57 - t * 0.27, -0.094 - t * 0.03).add(V((k % 2 ? 1 : -1) * 0.003, 0, 0));
      f.add(blob(p, 0.014 - t * 0.005, 0.02 - t * 0.004, 0.012 - t * 0.003, 7, 5), null, hp, neckSkin, (_i, q, _n, s) => ht(q.clone().sub(HC).normalize(), s));
    }
    f.add(blob(behind(1.29, -0.125), 0.008, 0.006, 0.008, 6, 4), null, { color: 0x8a2a1a, rough: 0.6 }, B.chest);
  }

  // --- Beard ----------------------------------------------------------------------------------------------------------
  const bp: Paint = { color: beardC, rough: 0.7, sheen: 0.5 };
  const bt = hairTint(beardC);
  if (beard === 'full' || beard === 'braided') {
    headShell(f, sh, beardMask, (dd) => 0.007 + 0.014 * smooth(-0.6, -0.95, dd.y) * smooth(0.2, 0.8, dd.z), bp, bt, { w: 22, h: 11, phi: [-0.35, Math.PI + 0.7], theta: [0.45 * Math.PI, 0.55 * Math.PI] });
  }
  if (beard === 'moustache' || beard === 'goatee' || beard === 'full' || beard === 'braided') {
    const pts = [-1, -0.5, 0, 0.5, 1].map((t) => {
      const x = t * 0.025;
      const droop = beard === 'moustache' ? 0.008 * t * t : 0.003 * t * t;
      return headPoint(dirAt(x, 1.5615 - droop, sh), sh).add(V(0, 0, 0.004 - 0.004 * t * t));
    });
    f.add(tube(pts, [0.0025, 0.0045, 0.0052, 0.0045, 0.0025], 6, { ry: [0.002, 0.0035, 0.0038, 0.0035, 0.002] }), null, bp, B.head, (_i, p, _n, s) => bt(p.clone().sub(HC).normalize(), s));
  }
  if (beard === 'goatee') {
    const c = headPoint(dirAt(0, 1.515, sh), sh).add(V(0, -0.004, 0.004));
    f.add(blob(c, 0.014, 0.017, 0.009, 8, 6), null, bp, B.jaw, (_i, p, _n, s) => bt(p.clone().sub(HC).normalize(), s));
  }
  if (beard === 'braided') {
    for (let k = 0; k < 4; k++) {
      const t = k / 3;
      const p = headPoint(dirAt(0, 1.505, sh), sh).add(V(0, -0.014 - t * 0.05, 0.012 - t * 0.004));
      f.add(blob(p, 0.011 - t * 0.003, 0.014, 0.009 - t * 0.002, 7, 5), null, bp, B.jaw, (_i, q, _n, s) => bt(q.clone().sub(HC).normalize(), s));
    }
  }

  // --- Head-hugging hats: a bandana, a knitted cap, a headscarf ----------------------------------------------------------
  const hk = look.hat ?? 'none';
  if (hk === 'bandana' || hk === 'knit' || hk === 'headscarf') {
    const cloth: Paint = { color: look.hatColor ?? 0x9a1a1a, rough: 0.8, sheen: hk === 'knit' ? 0.7 : 0.4 };
    const spot = new THREE.Color(look.band ?? 0xf0e8d8);
    const base = new THREE.Color(cloth.color);
    const line = (dd: THREE.Vector3) => {
      // the edge of the cloth: along the hairline in front, over the ears, down to the nape behind
      const fr = smooth(-0.35, 0.6, dd.z);
      return hk === 'knit' ? -0.12 + 0.44 * fr : hk === 'headscarf' ? -0.44 + 0.84 * fr : -0.24 + 0.62 * fr;
    };
    const lift = (hk === 'headscarf' ? 0.004 : th) + 0.005;
    // a wrapped headscarf stands up and back off the head, full of folds
    const volume = (dd: THREE.Vector3) => (hk === 'headscarf' ? 0.03 * smooth(-0.1, 0.6, dd.y) * smooth(0.7, -0.4, dd.z) + 0.006 * Math.sin(Math.atan2(dd.z, dd.x) * 7 + dd.y * 9) * smooth(0, 0.5, dd.y) : 0);
    headShell(f, sh, (dd) => smooth(line(dd) - 0.04, line(dd) + 0.04, dd.y), (dd) => lift + volume(dd) + (hk === 'knit' ? 0.012 * smooth(0.3, 1, dd.y) : 0.002), cloth, (dd, s) => {
      if (hk === 'knit') {
        // ribbed: stripes running up to the crown
        s.c.copy(base).multiplyScalar(0.85 + 0.15 * (0.5 + 0.5 * Math.sin(Math.atan2(dd.z, dd.x) * 22)));
      }
      if (hk === 'headscarf') s.ao = 0.88 + 0.12 * Math.sin(Math.atan2(dd.z, dd.x) * 7 + dd.y * 9);
      else s.ao = 0.95;
    }, { w: 22, h: 12, theta: [0, 0.8 * Math.PI] });
    if (look.band !== undefined && hk !== 'knit') {
      // small spots printed on the cloth, scattered evenly over it
      const spotPaint: Paint = { color: spot, rough: 0.8, sheen: 0.4 };
      const n = 70;
      for (let k = 0; k < n; k++) {
        const y = 1 - (2 * (k + 0.5)) / n;
        const r = Math.sqrt(1 - y * y);
        const a = k * 2.39996;
        const dd = V(Math.cos(a) * r, y, Math.sin(a) * r);
        if (dd.y < line(dd) + 0.07) continue;
        const nn = headNormal(dd, sh);
        const p = headPoint(dd, sh).addScaledVector(nn, lift + volume(dd) + 0.0028);
        f.add(decal(p, nn, 0.0042, 5), null, spotPaint, B.head);
      }
    }
    if (hk === 'knit') {
      // the turned-up band at its edge
      const pts: THREE.Vector3[] = [];
      for (let k = 0; k <= 24; k++) {
        const a = (k / 24) * Math.PI * 2;
        let dd = V(Math.cos(a), 0, Math.sin(a));
        dd.y = line(dd) + 0.06;
        dd = dd.normalize();
        pts.push(headPoint(dd, sh).addScaledVector(headNormal(dd, sh), lift + 0.006));
      }
      f.add(tube(pts, pts.map(() => 0.009), 5, { caps: false }), null, cloth, B.head);
    } else if (hk === 'headscarf') {
      // tied on top at the front, its ends tucked into a knot
      const dd = V(0.15, 0.7, 0.62).normalize();
      const k0 = headPoint(dd, sh).addScaledVector(headNormal(dd, sh), lift + 0.012);
      f.add(blob(k0, 0.019, 0.015, 0.016, 7, 5), null, cloth, B.head);
      for (const s of [-1, 1]) f.add(blob(k0.clone().add(V(s * 0.022, 0.006, -0.004)), 0.016, 0.009, 0.011, 6, 4), null, cloth, B.head);
    } else {
      // the knot at the back of the head, and its two ends hanging down
      const k0 = headPoint(V(0.12, -0.05, -1).normalize(), sh).add(V(0, 0, -lift - 0.008));
      f.add(blob(k0, 0.016, 0.013, 0.012, 7, 5), null, cloth, B.head);
      for (const s of [-1, 1]) {
        const pts = [k0, k0.clone().add(V(s * 0.012, -0.04, -0.01)), k0.clone().add(V(s * 0.02, -0.08, -0.016))];
        f.add(tube(pts, [0.008, 0.009, 0.006], 5, { ry: [0.003, 0.003, 0.002], up: V(0, 0, 1) }), null, cloth, neckSkin);
      }
    }
  } else if (hk !== 'none') {
    hat(f, hk, look.hatColor ?? 0x2a2420, look.band, vary, { scale: 0.88, base: 1.672 + th * 0.6 });
  }
  return sh;
}

// --- Hands and feet ------------------------------------------------------------------------------------------------------

const mirror = (s: number) => new THREE.Matrix4().makeScale(s, 1, 1);

/** A hand with skin: the palm, four fingers in two joints and a thumb, on the same bones as the calacas' hands. */
export function fleshHand(f: FigureBuilder, side: Side, skin: Paint): void {
  const w = REST[side.hand];
  const m = new THREE.Matrix4().makeTranslation(w.x, w.y, w.z).multiply(mirror(side.s));
  const k0 = REST[side.fingers].y - w.y;
  const k1 = REST[side.tips].y - w.y;
  const at = (g: THREE.BufferGeometry, b: B | ((p: THREE.Vector3) => Weights)) => f.add(g, m, skin, b);
  at(blob(V(0.0, -0.006, 0.0), 0.014, 0.014, 0.019, 7, 5), side.hand);
  at(blob(V(-0.001, -0.031, 0.0), 0.0105, 0.029, 0.026, 8, 6), side.hand);
  const fingers = [
    { z: 0.0155, len: 0.92 },
    { z: 0.0052, len: 1.0 },
    { z: -0.0052, len: 0.96 },
    { z: -0.0155, len: 0.8 },
  ];
  for (const fi of fingers) {
    const knuckle = V(0.0, k0 + 0.003, fi.z);
    const mid = V(-0.0015, k1 - (1 - fi.len) * 0.01, fi.z * 1.02);
    const tip = V(-0.002, k1 - 0.028 * fi.len, fi.z * 1.03);
    at(tube([knuckle, mid], [0.0054, 0.0049], 5), side.fingers);
    at(tube([mid, tip], [0.0049, 0.0042], 5), side.tips);
  }
  const t0 = V(-0.002, -0.012, 0.012);
  const t1 = V(-0.008, -0.032, 0.026);
  const t2 = V(-0.012, -0.05, 0.03);
  at(tube([t0, t1, t2], [0.0075, 0.0058, 0.0048], 5), side.hand);
}

/** A bare foot: heel, sole and arch, and the toes. */
export function fleshFoot(f: FigureBuilder, side: Side, skin: Paint): void {
  const a = REST[side.foot];
  const m = new THREE.Matrix4().makeTranslation(a.x, 0, a.z).multiply(mirror(side.s));
  f.add(blob(V(0, 0.04, -0.022), 0.024, 0.036, 0.034, 8, 6), m, skin, side.foot);
  f.add(blob(V(0.002, 0.026, 0.045), 0.032, 0.022, 0.072, 9, 6), m, skin, side.foot);
  // the big toe, and the rest in a row
  f.add(blob(V(-0.017, 0.012, 0.112), 0.0085, 0.0068, 0.01, 6, 4), m, skin, side.foot);
  f.add(blob(V(0.01, 0.011, 0.104), 0.02, 0.0058, 0.0095, 8, 4), m, skin, side.foot);
}

/** A forearm with skin, from the elbow (or a rolled cuff) to the wrist. */
function bareForearm(f: FigureBuilder, side: Side, skin: Paint, top: number): void {
  const e = REST[side.fore];
  const w = REST[side.hand];
  const x = e.x;
  const rings: Ring[] = [
    { y: top, rx: 0.036, rz: 0.038, x },
    { y: e.y - 0.07, rx: 0.034, rz: 0.036, x },
    { y: e.y - 0.15, rx: 0.026, rz: 0.03, x },
    { y: w.y + 0.012, rx: 0.019, rz: 0.024, x },
    { y: w.y - 0.004, rx: 0.016, rz: 0.022, x },
  ];
  f.add(loft(rings, 10), null, skin, along([
    [side.fore, w.y + 0.03],
    [side.hand, w.y - 0.005],
  ]));
}

/** A loose sleeve from a rounded shoulder (no tailored cap) down to bottom, perhaps striped. */
function softSleeve(f: FigureBuilder, side: Side, cloth: Paint, bottom: number, tint?: (p: THREE.Vector3, s: Surface) => void, open = true): void {
  const a = REST[side.arm];
  const x = a.x * 0.97;
  const prof: [number, number][] = [
    [a.y + 0.044, 0.022],
    [a.y + 0.03, 0.044],
    [a.y + 0.004, 0.056],
    [a.y - 0.05, 0.056],
    [a.y - 0.13, 0.052],
    [a.y - 0.22, 0.049],
    [a.y - 0.29, 0.047],
    [a.y - 0.36, 0.044],
    [a.y - 0.43, 0.04],
    [a.y - 0.47, 0.04],
  ];
  const rings: Ring[] = [];
  for (const [y, r] of prof) {
    if (y < bottom - 0.001) break;
    rings.push({ y, rx: r * 0.95, rz: r, x: x + side.s * 0.004 * smooth(a.y, a.y - 0.2, y), z: 0.004 * smooth(a.y - 0.2, a.y - 0.4, y) });
  }
  const last = rings[rings.length - 1];
  if (last.y > bottom + 0.001) rings.push({ ...last, y: bottom });
  f.add(loft(rings, 10, { capTop: true }), null, cloth, sleeveSkin(side), (_i, p, _n, s) => {
    tint?.(p, s);
    const el = Math.exp(-(((p.y - REST[side.fore].y) / 0.05) ** 2));
    s.ao = 1 - 0.25 * el * smooth(0.0, 0.03, p.z) - 0.2 * smooth(0.06, 0.0, side.s * (p.x - x)) * smooth(a.y - 0.05, a.y - 0.15, p.y) * smooth(a.y - 0.3, a.y - 0.2, p.y);
  });
  if (bottom < REST[side.fore].y - 0.04) {
    // a round of cloth that fills the outside of the elbow when it bends
    const e = REST[side.fore];
    f.add(blob(V(e.x + side.s * 0.004, e.y + 0.004, 0.0), 0.041, 0.042, 0.043, 7, 5), null, cloth, side.fore, (_i, p, _n, s) => {
      tint?.(p, s);
      s.ao = 0.92 - 0.2 * smooth(0.0, 0.03, p.z);
    });
  }
  if (open) {
    const r = rings[rings.length - 1];
    f.add(loft([{ ...r, rx: r.rx * 0.94, rz: r.rz * 0.94 }, { ...r, y: r.y + 0.03, rx: r.rx * 0.9, rz: r.rz * 0.9 }], 8, { inward: true }), null, { ...cloth, ao: 0.25 }, side.fore);
  }
}

/** A stocking or a bare leg below the knee, shaped to the calf. */
function lowerLeg(f: FigureBuilder, side: Side, paint: Paint, top: number): void {
  const k = REST[side.shin];
  const x = k.x;
  const prof: [number, number][] = [
    [k.y + 0.02, 0.05],
    [k.y - 0.06, 0.048],
    [k.y - 0.14, 0.052],
    [k.y - 0.24, 0.044],
    [0.13, 0.034],
    [0.085, 0.033],
  ];
  const rings: Ring[] = [];
  for (const [y, r] of prof) if (y <= top + 0.001) rings.push({ y, rx: r * 0.92, rz: r, x, z: -0.004 + 0.008 * smooth(k.y - 0.2, k.y - 0.1, y) });
  if (!rings.length || rings[0].y < top - 0.001) rings.unshift({ ...(rings[0] ?? { y: top, rx: 0.046, rz: 0.05, x }), y: top });
  f.add(loft(rings, 10), null, paint, along([
    [side.thigh, k.y + 0.03],
    [side.shin, k.y - 0.04],
  ]));
}

// --- Torso garments ------------------------------------------------------------------------------------------------------

/** The rings of a woman's body under her clothes: narrower shoulders, a bust, a waist. */
const BODY_W: Ring[] = [
  { y: 1.452, rx: 0.05, rz: 0.046, z: -0.012 },
  { y: 1.435, rx: 0.088, rz: 0.06, z: -0.01 },
  { y: 1.41, rx: 0.142, rz: 0.072, z: -0.006, p: 2.4 },
  { y: 1.385, rx: 0.165, rz: 0.084, z: -0.002, p: 2.5 },
  { y: 1.345, rx: 0.166, rz: 0.096, z: 0.004, p: 2.4 },
  { y: 1.29, rx: 0.156, rz: 0.106, z: 0.012 },
  { y: 1.22, rx: 0.143, rz: 0.1, z: 0.01 },
  { y: 1.14, rx: 0.126, rz: 0.088, z: 0.006 },
  { y: 1.06, rx: 0.12, rz: 0.083, z: 0.004 },
  { y: 0.98, rx: 0.13, rz: 0.09, z: 0.0 },
];

/** Rings resampled every dy between top and bottom, each scaled out by k (a garment over another). */
function resample(rings: Ring[], top: number, bottom: number, dy: number, k = 1, add = 0): Ring[] {
  const out: Ring[] = [];
  const n = Math.max(2, Math.round((top - bottom) / dy));
  for (let i = 0; i <= n; i++) {
    const r = ringAt(rings, top + ((bottom - top) * i) / n);
    out.push({ ...r, rx: r.rx * k + add, rz: r.rz * k + add });
  }
  return out;
}

/** The angle round a ring where its surface reaches x: on the front (0..π) or, with back, behind (π..2π). */
function angleAt(r: Ring, x: number, back = false): number {
  const u = Math.max(-1, Math.min(1, (x - (r.x ?? 0)) / r.rx));
  const c = Math.sign(u) * Math.abs(u) ** ((r.p ?? 2) / 2);
  const a = Math.acos(Math.max(-1, Math.min(1, c)));
  return back ? Math.PI * 2 - a : a;
}

/**
 * A piece of cloth lying on a loft from height top down to bottom, from angle a0 round to a1 (a1 > a0, both may
 * change with height), lifted off it: its edges fall exactly where they are asked to, with no jagged steps.
 */
function arcPatch(rings: Ring[], top: number, bottom: number, a0: (y: number, r: Ring) => number, a1: (y: number, r: Ring) => number, rows: number, cols: number, lift: number): THREE.BufferGeometry {
  const pos: number[] = [];
  const idx: number[] = [];
  const p = new THREE.Vector3();
  for (let i = 0; i <= rows; i++) {
    const y = top + ((bottom - top) * i) / rows;
    const r = ringAt(rings, y);
    const A0 = a0(y, r);
    const A1 = Math.max(A0, a1(y, r));
    for (let j = 0; j <= cols; j++) {
      ringPoint(r, A0 + ((A1 - A0) * j) / cols, p);
      const ox = p.x - (r.x ?? 0);
      const oz = p.z - (r.z ?? 0);
      const l = Math.hypot(ox, oz) || 1;
      pos.push(p.x + (ox / l) * lift, p.y, p.z + (oz / l) * lift);
    }
  }
  const c = cols + 1;
  for (let i = 0; i < rows; i++)
    for (let j = 0; j < cols; j++) {
      const a = i * c + j;
      idx.push(a, a + 1, a + c, a + 1, a + c + 1, a + c);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return outward(g, rings);
}

/** Turn a garment's faces outward from the loft it lies on, whichever way its rows and columns ran. */
function outward(g: THREE.BufferGeometry, rings: Ring[]): THREE.BufferGeometry {
  const n = g.attributes.normal as THREE.BufferAttribute;
  const p = g.attributes.position as THREE.BufferAttribute;
  let out = 0;
  for (let i = 0; i < n.count; i++) {
    const r = ringAt(rings, p.getY(i));
    out += n.getX(i) * (p.getX(i) - (r.x ?? 0)) + n.getZ(i) * (p.getZ(i) - (r.z ?? 0));
  }
  if (out < 0) {
    const idx = Array.from(g.index!.array);
    for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
    g.setIndex(idx);
    g.computeVertexNormals();
  }
  return g;
}

/** A garment all round a loft whose top edge dips and rises with the angle (a neckline): from top(a) down to bottom. */
function scoop(rings: Ring[], top: (a: number) => number, bottom: number, rows: number, cols: number, lift: number): THREE.BufferGeometry {
  const pos: number[] = [];
  const idx: number[] = [];
  const p = new THREE.Vector3();
  for (let i = 0; i <= rows; i++)
    for (let j = 0; j <= cols; j++) {
      const a = (j / cols) * Math.PI * 2;
      const t = top(a);
      const y = t + ((bottom - t) * i) / rows;
      const r = ringAt(rings, y);
      ringPoint(r, a, p);
      const ox = p.x - (r.x ?? 0);
      const oz = p.z - (r.z ?? 0);
      const l = Math.hypot(ox, oz) || 1;
      pos.push(p.x + (ox / l) * lift, p.y, p.z + (oz / l) * lift);
    }
  const c = cols + 1;
  for (let i = 0; i < rows; i++)
    for (let j = 0; j < cols; j++) {
      const a = i * c + j;
      idx.push(a, a + 1, a + c, a + 1, a + c + 1, a + c);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  weldNormals(g);
  return outward(g, rings);
}

/** A point on a loft at height y, angle a round it, lifted off the surface by lift. */
function onRings(rings: Ring[], y: number, a: number, lift: number): THREE.Vector3 {
  const r = ringAt(rings, y);
  const p = ringPoint(r, a);
  const c = V(r.x ?? 0, y, r.z ?? 0);
  const out = p.clone().sub(c).normalize();
  return p.addScaledVector(out, lift);
}

const stripes = (base: THREE.Color, stripe: THREE.Color | null, pitch = 0.034) => (p: THREE.Vector3, s: Surface) => {
  if (!stripe) return;
  const t = (p.y / pitch) % 1;
  s.c.copy(t < 0.42 ? stripe : base);
};

interface Wardrobe {
  skin: Paint;
  shirt: Paint;
  shirtTint: (p: THREE.Vector3, s: Surface) => void;
  vest?: Paint;
  coat?: Paint;
  facings: Paint;
}

/** A loose shirt over a man's chest, open at the neck, perhaps striped. */
function shirtTorso(f: FigureBuilder, w: Wardrobe, full: boolean): void {
  const rings = resample(JACKET, 1.452, 0.855, 0.05, 1, 0.002);
  if (full)
    f.add(loft(rings, 22), null, w.shirt, torsoSkin, (_i, p, n, s) => {
      w.shirtTint(p, s);
      // soft folds gathered at the waist
      s.ao = 1 - 0.12 * smooth(1.05, 0.92, p.y) * (0.5 + 0.5 * Math.cos(Math.atan2(n.z, n.x) * 9)) - 0.25 * smooth(0.13, 0.19, Math.abs(p.x)) * smooth(1.3, 1.22, p.y) * smooth(1.12, 1.2, p.y);
    });
  // under a coat and waistcoat only the shirt's front shows
  else f.add(frontPanel(rings, 1.13, 1.445, (y) => [-0.03 - Math.max(0, y - 1.2) * 0.22, 0.03 + Math.max(0, y - 1.2) * 0.22], () => 0.0005, 6, 4), null, w.shirt, torsoSkin);
  // the open neck: skin in a V, the collar's two points lying on the chest
  const v = (y: number) => 0.004 + (y - 1.33) * 0.36;
  const pts: number[] = [];
  const idx: number[] = [];
  const rows = 4;
  for (let i = 0; i <= rows; i++) {
    const y = 1.33 + (0.105 * i) / rows;
    for (const x of [-v(y), 0, v(y)]) {
      const { p, n } = frontOf(rings, x, y);
      p.addScaledVector(n, 0.0009);
      pts.push(p.x, p.y, p.z);
    }
  }
  for (let i = 0; i < rows; i++)
    for (let j = 0; j < 2; j++) {
      const a = i * 3 + j;
      idx.push(a, a + 3, a + 1, a + 1, a + 3, a + 4);
    }
  const vg = new THREE.BufferGeometry();
  vg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  vg.setIndex(idx);
  vg.computeVertexNormals();
  f.add(vg, null, w.skin, B.chest);
  // the collar, folded open: a band round the back of the neck and its two flat points down the V
  f.add(loft([
    { y: 1.472, rx: 0.068, rz: 0.066, z: -0.016 },
    { y: 1.442, rx: 0.076, rz: 0.07, z: -0.012 },
  ], 12, { a0: Math.PI * 0.68, a1: Math.PI * 2.32 }), null, w.shirt, along([
    [B.head, 1.48],
    [B.chest, 1.44],
  ]));
  for (const s of [-1, 1]) {
    const edge = (y: number) => {
      const a = s * (v(y) - 0.001);
      const b = s * (v(y) + 0.006 + 0.026 * smooth(1.34, 1.43, y));
      return (s > 0 ? [a, b] : [b, a]) as [number, number];
    };
    f.add(frontPanel(rings, 1.335, 1.446, edge, (u) => 0.0025 + 0.002 * (s > 0 ? 1 - u : u), 6, 2), null, w.shirt, B.chest, (_i, p, _n, sf) => {
      w.shirtTint(p, sf);
      sf.ao = 0.92;
    });
  }
}

/** A waistcoat over the shirt: open armholes, a V at the neck, buttons down the front. */
function waistcoat(f: FigureBuilder, w: Wardrobe): void {
  const rings = resample(JACKET, 1.44, 0.9, 0.03, 1.02, 0.004);
  const edge = (y: number) => 0.008 + Math.max(0, y - 1.2) * 0.22;
  // the armholes: nothing below the armpit, cut back to here above it
  const arm = (y: number, r: Ring) => r.rx + (0.13 - r.rx) * smooth(1.19, 1.27, y);
  const paint = (_i: number, p: THREE.Vector3, _n: THREE.Vector3, s: Surface) => {
    s.ao = 1 - 0.2 * smooth(0.95, 0.9, p.y);
  };
  const T = 1.44;
  const Bm = 0.9;
  // under a coat only the fronts show
  const cols = w.coat ? 3 : 5;
  f.add(arcPatch(rings, T, Bm, (y, r) => angleAt(r, -edge(y)), (y, r) => angleAt(r, -arm(y, r)), 14, cols, 0), null, w.vest!, torsoSkin, paint);
  if (!w.coat) f.add(arcPatch(rings, T, Bm, (y, r) => angleAt(r, -arm(y, r), true), (y, r) => angleAt(r, arm(y, r), true), 14, 12, 0), null, w.vest!, torsoSkin, paint);
  f.add(arcPatch(rings, T, Bm, (y, r) => Math.PI * 2 + angleAt(r, arm(y, r)), (y, r) => Math.PI * 2 + angleAt(r, edge(y)), 14, cols, 0), null, w.vest!, torsoSkin, paint);
  // two points over the waistband, brass buttons
  for (const s of [-1, 1]) {
    const pts = [onRings(rings, 0.905, Math.PI / 2 - s * 0.05, 0.001), onRings(rings, 0.905, Math.PI / 2 - s * 0.45, 0.001), V(s * 0.03, 0.865, onRings(rings, 0.9, Math.PI / 2, 0).z + 0.004)];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts.flatMap((v) => v.toArray()), 3));
    g.setIndex(s > 0 ? [0, 1, 2] : [0, 2, 1]);
    g.computeVertexNormals();
    f.add(g, null, w.vest!, B.hips);
  }
  for (const y of [1.14, 1.09, 1.04, 0.99, 0.94]) {
    const { p, n } = frontOf(rings, edge(y) + 0.012, y);
    p.addScaledVector(n, 0.003);
    f.add(blob(p, 0.0055, 0.0055, 0.003, 5, 3), null, { color: 0xc8a050, rough: 0.3, metal: 1 }, torsoSkin);
  }
}

/** A long coat to the knee: open in front, turned-back facings, a standing collar, gilt buttons, flared skirts. */
function frockCoat(f: FigureBuilder, w: Wardrobe, uniform: boolean): void {
  const coat = w.coat!;
  const rings = resample(JACKET, 1.452, 0.92, 0.035, 1.04, 0.006);
  const open = (y: number) => 0.05 + Math.max(0, y - 1.12) * 0.34;
  f.add(arcPatch(rings, 1.452, 0.92, (y, r) => angleAt(r, -open(y)), (y, r) => Math.PI * 2 + angleAt(r, open(y)), 13, 22, 0), null, coat, torsoSkin, (_i, p, _n, s) => {
    s.ao = 1 - 0.3 * smooth(0.13, 0.19, Math.abs(p.x)) * smooth(1.3, 1.22, p.y) * smooth(1.12, 1.2, p.y);
  });
  // facings down both front edges, widening into lapels at the chest
  for (const s of [-1, 1]) {
    const pts: number[] = [];
    const idx: number[] = [];
    const rows = 10;
    for (let i = 0; i <= rows; i++) {
      const y = 0.95 + ((1.44 - 0.95) * i) / rows;
      const wd = 0.016 + 0.03 * smooth(1.18, 1.36, y) - 0.02 * smooth(1.38, 1.44, y);
      for (const x of [open(y) - 0.001, open(y) + wd]) {
        const { p, n } = frontOf(rings, s * x, y);
        p.addScaledVector(n, 0.003);
        pts.push(p.x, p.y, p.z);
      }
    }
    for (let i = 0; i < rows; i++) {
      const a = i * 2;
      idx.push(...(s > 0 ? [a, a + 1, a + 2, a + 1, a + 3, a + 2] : [a, a + 2, a + 1, a + 1, a + 2, a + 3]));
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    f.add(g, null, w.facings, torsoSkin);
    for (const y of [1.3, 1.21, 1.12, 1.03]) {
      const { p, n } = frontOf(rings, s * (open(y) + 0.008 + 0.02 * smooth(1.18, 1.3, y)), y);
      p.addScaledVector(n, 0.005);
      f.add(blob(p, 0.006, 0.006, 0.0035, 5, 3), null, { color: 0xd8a640, rough: 0.28, metal: 1 }, torsoSkin);
    }
  }
  // a standing collar round the back of the neck
  f.add(loft([
    { y: 1.495, rx: 0.07, rz: 0.068, z: -0.02 },
    { y: 1.44, rx: 0.078, rz: 0.072, z: -0.014 },
  ], 16, { a0: Math.PI * 0.95, a1: Math.PI * 2.05 }), null, w.facings, along([
    [B.head, 1.5],
    [B.chest, 1.45],
  ]));
  // the skirts, flaring to the knee, open at the front and lined
  const skirt: Ring[] = [
    { y: 0.96, rx: 0.172, rz: 0.12, z: 0.0 },
    { y: 0.88, rx: 0.186, rz: 0.132, z: -0.004 },
    { y: 0.74, rx: 0.204, rz: 0.15, z: -0.01 },
    { y: 0.6, rx: 0.218, rz: 0.164, z: -0.016 },
    { y: 0.5, rx: 0.226, rz: 0.172, z: -0.02 },
  ];
  const arc = { a0: Math.PI / 2 + 0.26, a1: Math.PI / 2 + Math.PI * 2 - 0.26 };
  f.add(loft(skirt, 20, arc), null, coat, skirtSkin, (_i, p, _n, s) => {
    const ang = Math.atan2(p.z, p.x);
    s.ao = 0.88 + 0.12 * Math.cos(ang * 7) * smooth(0.95, 0.6, p.y);
  });
  f.add(loft(skirt, 20, { ...arc, inward: true }), null, { ...w.facings, ao: 0.5 }, skirtSkin);
  // pocket flaps on the hips
  for (const s of [-1, 1]) {
    const c = onRings(skirt, 0.86, Math.PI / 2 - s * 0.95, 0.004);
    f.add(new THREE.BoxGeometry(0.075, 0.03, 0.006).rotateY(-s * 0.95 + (s > 0 ? 0 : 0)).translate(c.x, c.y, c.z), null, coat, B.hips);
  }
  if (uniform) {
    // two cross-belts in buff leather over the coat, and a cartridge box behind
    const buff: Paint = { color: 0xe6d8b4, rough: 0.55 };
    for (const s of [-1, 1]) {
      const front: THREE.Vector3[] = [];
      for (let k = 0; k <= 6; k++) {
        const t = k / 6;
        const y = 1.41 - t * 0.44;
        const x = s * (0.12 - t * 0.25);
        const { p, n } = frontOf(rings, x, y);
        front.push(p.addScaledVector(n, 0.008 + 0.002 * s));
      }
      f.add(tube(front, front.map(() => 0.014), 4, { ry: front.map(() => 0.003), caps: false }), null, buff, torsoSkin);
      const back: THREE.Vector3[] = [];
      for (let k = 0; k <= 6; k++) {
        const t = k / 6;
        const y = 1.41 - t * 0.44;
        const x = s * (0.12 - t * 0.25);
        const a = Math.PI * 1.5 + Math.asin(Math.max(-0.95, Math.min(0.95, x / ringAt(rings, y).rx)));
        back.push(onRings(rings, y, a, 0.008 + 0.002 * s));
      }
      f.add(tube(back, back.map(() => 0.014), 4, { ry: back.map(() => 0.003), caps: false }), null, buff, torsoSkin);
    }
    const bx = onRings(rings, 0.98, Math.PI * 1.5 + 0.5, 0.02);
    f.add(new THREE.BoxGeometry(0.09, 0.06, 0.035).translate(bx.x, bx.y, bx.z), null, { color: 0x1a1210, rough: 0.35 }, B.hips);
    // a brass plate where the belts cross
    const { p, n } = frontOf(rings, 0, 1.19);
    f.add(blob(p.addScaledVector(n, 0.014), 0.012, 0.016, 0.004, 8, 4), null, { color: 0xd8a640, rough: 0.28, metal: 1 }, B.chest);
  }
}

/** A sash wound round the waist, knotted on the left hip with its ends hanging. */
function sash(f: FigureBuilder, color: number): void {
  const cloth: Paint = { color, rough: 0.6, sheen: 0.6 };
  f.add(loft([
    { y: 1.02, rx: 0.155, rz: 0.108, z: 0.002 },
    { y: 0.985, rx: 0.162, rz: 0.114, z: 0.0, wave: [0.015, 14] },
    { y: 0.945, rx: 0.164, rz: 0.115, z: -0.002 },
  ], 22), null, cloth, B.hips, (_i, p, _n, s) => {
    s.ao = 0.85 + 0.15 * Math.sin(p.y * 260);
  });
  const k = V(0.148, 0.975, 0.05);
  f.add(blob(k, 0.02, 0.022, 0.02, 7, 5), null, cloth, B.hips);
  for (const [dx, len] of [
    [0.0, 0.2],
    [0.018, 0.16],
  ]) {
    const pts = [k.clone(), k.clone().add(V(0.012 + dx * 0.3, -len * 0.5, 0.01 - dx)), k.clone().add(V(0.016 + dx * 0.5, -len, 0.004 - dx))];
    f.add(tube(pts, [0.016, 0.018, 0.016], 5, { ry: [0.004, 0.004, 0.004], up: V(1, 0, 0) }), null, cloth, along([
      [B.hips, 0.95],
      [B.thighL, 0.84],
    ]));
  }
}

/** A woman's chemise, laced bodice and full skirts. */
function bodiceAndSkirts(f: FigureBuilder, w: Wardrobe, look: HumanLook): void {
  const dressC = look.dress ?? 0x6a2a2a;
  const dress: Paint = { color: dressC, rough: 0.78, sheen: 0.5 };
  // skin of the shoulders and chest, under the chemise's neckline
  f.add(loft(resample(BODY_W, 1.452, 1.3, 0.03, 0.985), 18), null, w.skin, torsoSkin);
  // the chemise: scooped at the neck (low in front, a little at the back), gathered
  const chem = resample(BODY_W, 1.445, 1.2, 0.04, 1.0, 0.003);
  const drop = (a: number) => 0.022 + (0.06 * Math.max(0, Math.sin(a)) + 0.014 * Math.max(0, -Math.sin(a))) * Math.exp(-((Math.cos(a) / 0.62) ** 2));
  f.add(scoop(chem, (a) => 1.445 - drop(a), 1.2, 5, 26, 0), null, w.shirt, torsoSkin, (_i, p, _n, s) => {
    s.ao = 0.88 + 0.12 * Math.cos(Math.atan2(p.z, p.x) * 14);
  });
  // the bodice over it, laced up the front
  const bod = resample(BODY_W, 1.33, 0.97, 0.045, 1.035, 0.004);
  f.add(loft(bod, 24), null, dress, torsoSkin, (_i, p, _n, s) => {
    s.ao = 1 - 0.2 * smooth(0.11, 0.15, Math.abs(p.x)) * smooth(1.3, 1.24, p.y);
  });
  for (const ph of [0, 1]) {
    const lace: THREE.Vector3[] = [];
    for (let k = 0; k <= 8; k++) {
      const { p, n } = frontOf(bod, ((k + ph) % 2 ? 1 : -1) * 0.014, 1.31 - k * 0.036);
      lace.push(p.addScaledVector(n, 0.003 + ph * 0.0008));
    }
    f.add(tube(lace, lace.map(() => 0.002), 3, { caps: false }), null, { color: 0xe8dcc0, rough: 0.6 }, torsoSkin);
  }
  // skirts: a long underskirt, an overskirt open at the front over it
  const under: Ring[] = [
    { y: 0.99, rx: 0.135, rz: 0.095, z: 0.0 },
    { y: 0.9, rx: 0.172, rz: 0.126, z: 0.0 },
    { y: 0.6, rx: 0.22, rz: 0.176, z: 0.004 },
    { y: 0.3, rx: 0.25, rz: 0.208, z: 0.006 },
    { y: 0.05, rx: 0.266, rz: 0.224, z: 0.008, wave: [0.02, 11] },
  ];
  const underC = look.ruffle ?? new THREE.Color(dressC).offsetHSL(0.04, -0.1, 0.12).getHex();
  f.add(loft(under, 24), null, { color: underC, rough: 0.8, sheen: 0.45 }, skirtSkin, (_i, p, _n, s) => {
    s.ao = 0.86 + 0.14 * Math.cos(Math.atan2(p.z, p.x) * 11) * smooth(0.95, 0.5, p.y);
  });
  f.add(loft([{ ...under[4], y: 0.12, rx: 0.256, rz: 0.214 }, { ...under[4], rx: 0.264, rz: 0.222 }], 20, { inward: true }), null, { color: underC, rough: 0.8, ao: 0.25 }, skirtSkin);
  const overR: Ring[] = [
    { y: 1.0, rx: 0.142, rz: 0.1, z: 0.0 },
    { y: 0.9, rx: 0.182, rz: 0.134, z: 0.0 },
    { y: 0.6, rx: 0.232, rz: 0.188, z: 0.004 },
    { y: 0.3, rx: 0.264, rz: 0.222, z: 0.006, wave: [0.03, 9] },
  ];
  const arc = { a0: Math.PI / 2 + 0.38, a1: Math.PI / 2 + Math.PI * 2 - 0.38 };
  f.add(loft(overR, 22, arc), null, dress, skirtSkin, (_i, p, _n, s) => {
    s.ao = 0.84 + 0.16 * Math.cos(Math.atan2(p.z, p.x) * 9) * smooth(0.97, 0.5, p.y);
  });
  f.add(loft(overR, 22, { ...arc, inward: true }), null, { ...dress, ao: 0.35 }, skirtSkin);
  if (look.apron !== undefined) apron(f, { color: look.apron, rough: 0.8, sheen: 0.3 }, false);
  if (look.shawl !== undefined) rebozo(f, { color: look.shawl, rough: 0.82, sheen: 0.6 }, { hood: false });
}

// --- Accessories -----------------------------------------------------------------------------------------------------------

function cutlassAtHip(f: FigureBuilder): void {
  const leather: Paint = { color: 0x2a1a10, rough: 0.45 };
  const brass: Paint = { color: 0xc8a050, rough: 0.3, metal: 1 };
  // the scabbard, curving back along the left thigh
  const pts = [V(0.16, 0.98, 0.07), V(0.18, 0.84, 0.02), V(0.19, 0.68, -0.05), V(0.19, 0.55, -0.12)];
  f.add(tube(pts, [0.013, 0.013, 0.012, 0.009], 5, { ry: [0.005, 0.005, 0.005, 0.004], up: V(1, 0, 0) }), null, leather, B.hips);
  f.add(blob(V(0.19, 0.548, -0.124), 0.008, 0.008, 0.006, 5, 4), null, brass, B.hips);
  // the hilt, forward and up, with a knuckle bow
  const g0 = V(0.158, 0.995, 0.08);
  const g1 = V(0.15, 1.06, 0.12);
  f.add(tube([g0, g1], [0.0065, 0.0065], 5), null, { color: 0x1a1210, rough: 0.6 }, B.hips);
  f.add(blob(g1.clone().add(V(0, 0.006, 0.003)), 0.009, 0.009, 0.009, 6, 5), null, brass, B.hips);
  const bow = [g0.clone().add(V(0, -0.004, 0.008)), V(0.15, 1.01, 0.122), V(0.148, 1.05, 0.136), g1.clone().add(V(0, 0.004, 0.006))];
  f.add(tube(bow, bow.map(() => 0.0028), 4), null, brass, B.hips);
  f.add(blob(g0.clone().add(V(0, -0.006, -0.002)), 0.012, 0.004, 0.014, 6, 4), null, brass, B.hips);
}

function pistolInBelt(f: FigureBuilder): void {
  const wood: Paint = { color: 0x5a3418, rough: 0.45 };
  const steel: Paint = { color: 0x5a5a5e, rough: 0.35, metal: 1 };
  f.add(tube([V(-0.06, 1.02, 0.12), V(-0.07, 0.9, 0.118)], [0.0055, 0.0055], 6), null, steel, B.hips);
  f.add(tube([V(-0.06, 1.02, 0.12), V(-0.045, 1.06, 0.13), V(-0.035, 1.075, 0.14)], [0.009, 0.011, 0.014], 6), null, wood, B.hips);
}

function spyglassInBelt(f: FigureBuilder): void {
  const brass: Paint = { color: 0xc8a050, rough: 0.28, metal: 1 };
  f.add(tube([V(-0.17, 1.03, 0.0), V(-0.175, 0.86, -0.012)], [0.014, 0.012], 8), null, brass, B.hips);
  f.add(tube([V(-0.17, 1.03, 0.0), V(-0.169, 1.07, 0.003)], [0.0105, 0.0105], 8), null, { color: 0x3a2214, rough: 0.5 }, B.hips);
}

function parrotOnShoulder(f: FigureBuilder, color: number): void {
  const body: Paint = { color, rough: 0.55, sheen: 0.5 };
  const c = new THREE.Color(color);
  const wing: Paint = { color: c.clone().offsetHSL(0.45, 0, -0.1), rough: 0.55, sheen: 0.5 };
  const yellow: Paint = { color: 0xf2c020, rough: 0.55 };
  const s = 1;
  const base = V(s * 0.135, 1.43, -0.005);
  f.add(blob(base.clone().add(V(0, 0.045, 0)), 0.022, 0.045, 0.026, 9, 7), null, body, B.chest);
  f.add(blob(base.clone().add(V(0, 0.098, 0.012)), 0.019, 0.019, 0.021, 8, 7), null, body, B.chest);
  f.add(blob(base.clone().add(V(0, 0.094, 0.03)), 0.006, 0.01, 0.01, 5, 4), null, { color: 0x2a2624, rough: 0.4 }, B.chest);
  for (const k of [-1, 1]) {
    f.add(blob(base.clone().add(V(k * 0.02, 0.045, -0.006)), 0.006, 0.034, 0.02, 6, 5), null, wing, B.chest);
    f.add(decal(base.clone().add(V(k * 0.014, 0.104, 0.02)), V(k, 0, 0.6), 0.0035, 6), null, { color: 0xf8f4ec, rough: 0.3 }, B.chest);
  }
  f.add(tube([base.clone().add(V(0, 0.01, -0.012)), base.clone().add(V(0, -0.06, -0.035))], [0.014, 0.004], 5, { ry: [0.004, 0.002] }), null, wing, B.chest);
  f.add(blob(base.clone().add(V(0, 0.075, 0.016)), 0.012, 0.01, 0.008, 6, 4), null, yellow, B.chest);
}

// --- The whole person ---------------------------------------------------------------------------------------------------

/** Build a living figure into the builder (the skeleton and the mesh are made by makeFigure). */
export function buildHuman(f: FigureBuilder, look: HumanLook, vary: () => number, head: FigureBuilder = f): void {
  const skinC = new THREE.Color(look.skin ?? 0xc89070);
  const skin: Paint = { color: skinC, rough: 0.55, sheen: 0.18 };
  const shirtC = new THREE.Color(look.shirt ?? 0xe6ddc8);
  const w: Wardrobe = {
    skin,
    shirt: { color: shirtC, rough: 0.82, sheen: 0.35 },
    shirtTint: stripes(shirtC, look.stripe !== undefined ? new THREE.Color(look.stripe) : null),
    vest: look.waistcoat !== undefined ? { color: look.waistcoat, rough: 0.7, sheen: 0.5 } : undefined,
    coat: look.coat ? { color: look.jacket ?? 0x2a3a5a, rough: 0.84, sheen: 0.55 } : undefined,
    facings: { color: look.facings ?? look.jacket ?? 0x2a3a5a, rough: 0.75, sheen: 0.5 },
  };
  // the head sits a little lower than a calaca's skull, on a shorter neck
  buildHead(transformed(head, new THREE.Matrix4().makeTranslation(0, -0.012, 0)), look, vary);
  const woman = look.dress !== undefined;

  // --- Body ---
  if (woman) bodiceAndSkirts(f, w, look);
  else {
    shirtTorso(f, w, !(w.coat && w.vest));
    if (w.vest) waistcoat(f, w);
    if (w.coat) frockCoat(f, w, look.coat === 'uniform');
  }

  // --- Arms ---
  const rolled = woman || (look.rolled && !w.coat);
  for (const side of SIDES) {
    const fore = REST[side.fore];
    const sleevePaint = w.coat ?? w.shirt;
    const tint = w.coat ? undefined : w.shirtTint;
    if (rolled) {
      softSleeve(f, side, sleevePaint, fore.y + 0.035, tint, false);
      // the roll of cloth above the elbow
      f.add(loft([
        { y: fore.y + 0.07, rx: 0.05, rz: 0.053, x: fore.x },
        { y: fore.y + 0.05, rx: 0.056, rz: 0.059, x: fore.x },
        { y: fore.y + 0.028, rx: 0.054, rz: 0.057, x: fore.x },
        { y: fore.y + 0.018, rx: 0.044, rz: 0.046, x: fore.x },
      ], 12), null, w.shirt, side.arm, tint ? (_i, p, _n, s) => tint(p, s) : undefined);
      bareForearm(f, side, skin, fore.y + 0.03);
    } else {
      softSleeve(f, side, sleevePaint, REST[side.hand].y + 0.012, tint);
      if (w.coat) {
        // a deep turned-back cuff in the facings' colour, with the shirt's frill below
        const wr = REST[side.hand];
        f.add(loft([
          { y: wr.y + 0.115, rx: 0.056, rz: 0.06, x: wr.x },
          { y: wr.y + 0.1, rx: 0.053, rz: 0.057, x: wr.x },
          { y: wr.y + 0.025, rx: 0.048, rz: 0.052, x: wr.x },
          { y: wr.y + 0.012, rx: 0.044, rz: 0.048, x: wr.x },
        ], 12), null, w.facings, side.fore);
        for (const dy of [0.05, 0.08]) f.add(blob(V(wr.x + side.s * 0.05, wr.y + dy, 0.0), 0.004, 0.0045, 0.0045, 5, 4), null, { color: 0xd8a640, rough: 0.28, metal: 1 }, side.fore);
      }
      cuff(f, side, w.shirt);
    }
    if (look.hook === (side.s > 0 ? 'L' : 'R')) {
      const wr = REST[side.hand];
      f.add(new THREE.CylinderGeometry(0.022, 0.02, 0.04, 10).translate(wr.x, wr.y + 0.004, 0), null, { color: 0x3a2214, rough: 0.45 }, side.hand);
      f.add(tube([V(wr.x, wr.y - 0.014, 0), V(wr.x, wr.y - 0.045, 0.004)], [0.0045, 0.004], 5), null, { color: 0x8a8a8e, rough: 0.25, metal: 1 }, side.hand);
      f.add(new THREE.TorusGeometry(0.019, 0.004, 5, 12, Math.PI * 1.25).rotateY(Math.PI / 2).rotateX(Math.PI * 0.62).translate(wr.x, wr.y - 0.064, 0.016), null, { color: 0x8a8a8e, rough: 0.25, metal: 1 }, side.hand);
    } else fleshHand(f, side, skin);
  }

  // --- Legs and feet ---
  if (woman) {
    for (const side of SIDES) {
      if (look.feet === 'bare') fleshFoot(f, side, skin);
      else shoe(f, side, { color: 0x2a1a10, rough: 0.4 }, { heel: 0.022, slim: 0.86, sole: 0.007 });
      lowerLeg(f, side, look.stockings !== undefined ? { color: look.stockings, rough: 0.8, sheen: 0.4 } : skin, REST[side.shin].y - 0.08);
    }
  } else {
    const tr: Paint = { color: look.trousers ?? 0x3a3428, rough: 0.84, sheen: 0.5 };
    seat(f, tr, look.sash === undefined);
    if (look.sash !== undefined) sash(f, look.sash);
    const legs = look.legs ?? 'trousers';
    for (const side of SIDES) {
      const k = REST[side.shin];
      const peg = look.peg === (side.s > 0 ? 'L' : 'R');
      if (peg) {
        trouserLeg(f, side, tr, k.y - 0.03);
        const wood: Paint = { color: 0x6a4a2a, rough: 0.6 };
        f.add(new THREE.CylinderGeometry(0.03, 0.013, k.y - 0.01, 9).translate(k.x, (k.y - 0.01) / 2 + 0.005, 0), null, wood, side.shin, (_i, p, _n, s) => {
          s.c.multiplyScalar(0.85 + 0.15 * Math.sin(p.y * 90 + Math.atan2(p.z, p.x - k.x) * 3));
        });
        f.add(new THREE.CylinderGeometry(0.016, 0.016, 0.02, 8).translate(k.x, 0.012, 0), null, { color: 0x4a4a4e, rough: 0.4, metal: 1 }, side.shin);
        f.add(new THREE.CylinderGeometry(0.056, 0.05, 0.05, 12, 1, true).translate(k.x, k.y - 0.03, 0), null, { color: 0x3a2214, rough: 0.5 }, side.shin);
        continue;
      }
      const feet = look.feet ?? (legs === 'rolled' || legs === 'wide' ? 'bare' : 'shoes');
      if (legs === 'breeches') {
        trouserLeg(f, side, tr, k.y - 0.085);
        lowerLeg(f, side, look.stockings !== undefined ? { color: look.stockings, rough: 0.8, sheen: 0.4 } : { color: 0xe8e0d0, rough: 0.8, sheen: 0.4 }, k.y - 0.06);
        // the garter's band at the knee
        f.add(loft([
          { y: k.y - 0.06, rx: 0.052, rz: 0.055, x: k.x },
          { y: k.y - 0.088, rx: 0.052, rz: 0.055, x: k.x },
        ], 10), null, { ...tr, color: new THREE.Color(tr.color).multiplyScalar(0.8) }, side.shin);
      } else if (legs === 'rolled') {
        trouserLeg(f, side, tr, k.y - 0.11);
        f.add(loft([
          { y: k.y - 0.08, rx: 0.058, rz: 0.062, x: k.x },
          { y: k.y - 0.1, rx: 0.064, rz: 0.068, x: k.x },
          { y: k.y - 0.125, rx: 0.06, rz: 0.064, x: k.x },
          { y: k.y - 0.13, rx: 0.05, rz: 0.052, x: k.x },
        ], 12), null, tr, side.shin);
        lowerLeg(f, side, skin, k.y - 0.1);
      } else if (feet === 'boots') {
        trouserLeg(f, side, tr, k.y - 0.08, { flare: legs === 'wide' ? 0.15 : 0 });
      } else {
        trouserLeg(f, side, tr, legs === 'wide' ? 0.075 : 0.07, { flare: legs === 'wide' ? 0.55 : 0 });
        if (feet === 'bare') lowerLeg(f, side, skin, 0.12);
      }
      if (feet === 'boots') {
        const leather: Paint = { color: 0x2a1a10, rough: 0.42 };
        const rings: Ring[] = [
          { y: k.y + 0.05, rx: 0.07, rz: 0.074, x: k.x, z: 0.004 },
          { y: k.y - 0.01, rx: 0.066, rz: 0.07, x: k.x },
          { y: k.y - 0.03, rx: 0.058, rz: 0.062, x: k.x },
          { y: k.y - 0.16, rx: 0.054, rz: 0.058, x: k.x },
          { y: 0.16, rx: 0.044, rz: 0.048, x: k.x },
          { y: 0.07, rx: 0.044, rz: 0.05, x: k.x, z: 0.004 },
        ];
        f.add(loft(rings, 12), null, leather, along([
          [side.thigh, k.y + 0.04],
          [side.shin, k.y - 0.03],
        ]), (_i, p, _n, s) => {
          // the turned-down top, lighter and rougher
          if (p.y > k.y - 0.02) s.c.multiplyScalar(1.4);
          s.rough = 0.42 + 0.2 * smooth(0.3, 0.1, p.y);
        });
        f.add(loft([{ ...rings[0], rx: rings[0].rx * 0.95, rz: rings[0].rz * 0.95 }, { ...rings[0], y: rings[0].y - 0.04, rx: rings[0].rx * 0.85, rz: rings[0].rz * 0.85 }], 10, { inward: true }), null, { ...leather, ao: 0.3 }, side.shin);
        shoe(f, side, leather, { heel: 0.024 });
      } else if (feet === 'bare') fleshFoot(f, side, skin);
      else {
        shoe(f, side, { color: 0x1e140e, rough: 0.35 }, { heel: 0.016 });
        const a = REST[side.foot];
        f.add(new THREE.BoxGeometry(0.03, 0.006, 0.022).translate(a.x, 0.074, a.z + 0.075), null, { color: 0xc8b070, rough: 0.3, metal: 1 }, side.foot);
      }
    }
    if (look.cutlass) {
      cutlassAtHip(f);
      if (look.coat !== 'uniform') {
        // a baldric over the right shoulder to carry it
        const rings = resample(JACKET, 1.452, 0.855, 0.05, 1, 0.002);
        const pts: THREE.Vector3[] = [];
        for (let k = 0; k <= 6; k++) {
          const t = k / 6;
          const { p, n } = frontOf(rings, -0.13 + t * 0.27, 1.4 - t * 0.42);
          pts.push(p.addScaledVector(n, w.coat ? 0.016 : w.vest ? 0.01 : 0.005));
        }
        f.add(tube(pts, pts.map(() => 0.012), 4, { ry: pts.map(() => 0.0028), caps: false }), null, { color: 0x3a2214, rough: 0.45 }, torsoSkin);
      }
    }
    if (look.pistol) pistolInBelt(f);
    if (look.spyglass) spyglassInBelt(f);
  }
  if (look.parrot !== undefined) parrotOnShoulder(f, look.parrot);
}

/**
 * A builder that moves everything added through it by m, and skins and paints it as if it had not moved (so parts
 * written for the head's usual place still find the jaw and the head bones).
 */
export function transformed(f: FigureBuilder, m: THREE.Matrix4): FigureBuilder {
  const inv = m.clone().invert();
  const back = (p: THREE.Vector3) => p.clone().applyMatrix4(inv);
  const proxy = Object.create(f) as FigureBuilder;
  proxy.add = (g, mm, paint, skin, tint) =>
    f.add(g, mm ? m.clone().multiply(mm) : m.clone(), paint, typeof skin === 'function' ? (p) => skin(back(p)) : skin, tint ? (i, p, n, s) => tint(i, back(p), n, s) : undefined);
  return proxy;
}

/** Children: the head (and what is on it) a little larger than an adult's for the body, as children's are. */
export function childHead(f: FigureBuilder): FigureBuilder {
  const s = 1.24;
  const pivot = V(0, 1.44, -0.01);
  return transformed(f, new THREE.Matrix4().makeTranslation(pivot.x, pivot.y, pivot.z).multiply(new THREE.Matrix4().makeScale(s, s, s)).multiply(new THREE.Matrix4().makeTranslation(-pivot.x, -pivot.y, -pivot.z)));
}

