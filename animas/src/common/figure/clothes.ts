import * as THREE from 'three';
import { along, FigureBuilder, mixW, smooth, type Paint, type Skin, type Weights } from './builder';
import { B, REST } from './rig';
import { SIDES, type Side } from './limbs';
import { bead, blob, loft, tube, V, type Ring } from './shapes';

/** Tailoring: the jacket and what shows at its neck, waistcoats, trousers' seat, dresses with tiered skirts, aprons. */

/** Interpolate a loft's rings at height y. */
export function ringAt(rings: Ring[], y: number): Ring {
  for (let i = 0; i < rings.length - 1; i++) {
    const a = rings[i];
    const b = rings[i + 1];
    if (y <= a.y && y >= b.y) {
      const t = (a.y - y) / Math.max(1e-6, a.y - b.y);
      const l = (u: number | undefined, v: number | undefined, d: number) => (u ?? d) + ((v ?? d) - (u ?? d)) * t;
      return { y, rx: l(a.rx, b.rx, 0), rz: l(a.rz, b.rz, 0), x: l(a.x, b.x, 0), z: l(a.z, b.z, 0), p: l(a.p, b.p, 2) };
    }
  }
  return y > rings[0].y ? rings[0] : rings[rings.length - 1];
}

/** The front surface of a loft at (x, y), and its outward normal. */
export function frontOf(rings: Ring[], x: number, y: number): { p: THREE.Vector3; n: THREE.Vector3 } {
  const z = (xx: number, yy: number) => {
    const r = ringAt(rings, yy);
    const u = Math.min(0.999, Math.abs((xx - (r.x ?? 0)) / r.rx));
    return (r.z ?? 0) + r.rz * (1 - u ** (r.p ?? 2)) ** (1 / (r.p ?? 2));
  };
  const h = 0.004;
  const p = V(x, y, z(x, y));
  const dx = (z(x + h, y) - z(x - h, y)) / (2 * h);
  const dy = (z(x, y + h) - z(x, y - h)) / (2 * h);
  const n = V(-dx, -dy, 1).normalize();
  return { p, n };
}

/** A strip of cloth lying on the front of a loft, between left and right edges given per height. */
export function frontPanel(rings: Ring[], y0: number, y1: number, edge: (y: number) => [number, number], lift: (u: number, y: number) => number, rows = 8, cols = 3): THREE.BufferGeometry {
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= rows; i++) {
    const y = y0 + ((y1 - y0) * i) / rows;
    const [xa, xb] = edge(y);
    for (let j = 0; j <= cols; j++) {
      const u = j / cols;
      const x = xa + (xb - xa) * u;
      const { p, n } = frontOf(rings, x, y);
      p.addScaledVector(n, lift(u, y));
      pos.push(p.x, p.y, p.z);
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
  // keep it facing out of the body whichever way the rows ran
  const nn = g.attributes.normal as THREE.BufferAttribute;
  let sum = 0;
  for (let i = 0; i < nn.count; i++) sum += nn.getZ(i);
  if (sum < 0) {
    for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
    g.setIndex(idx);
    g.computeVertexNormals();
  }
  return g;
}

/** Weights for the torso: hips, spine and chest by height, with the shoulders following the arms a little. */
export function torsoSkin(p: THREE.Vector3): Weights {
  const base = along([
    [B.chest, 1.27],
    [B.spine, 1.17],
    [B.spine, 1.08],
    [B.hips, 0.98],
  ])(p);
  const s = smooth(0.11, 0.19, Math.abs(p.x)) * smooth(1.24, 1.34, p.y);
  if (s <= 0) return base;
  return mixW(base, [[p.x > 0 ? B.armL : B.armR, 1]], 0.5 * s);
}

export const JACKET: Ring[] = [
  { y: 1.452, rx: 0.056, rz: 0.05, z: -0.012 },
  { y: 1.432, rx: 0.08, rz: 0.062, z: -0.01 },
  { y: 1.408, rx: 0.148, rz: 0.078, z: -0.006, p: 2.4 },
  { y: 1.382, rx: 0.182, rz: 0.092, z: -0.002, p: 2.6 },
  { y: 1.34, rx: 0.192, rz: 0.104, z: 0.004, p: 2.6 },
  { y: 1.28, rx: 0.184, rz: 0.112, z: 0.01, p: 2.5 },
  { y: 1.2, rx: 0.172, rz: 0.108, z: 0.01, p: 2.4 },
  { y: 1.12, rx: 0.158, rz: 0.102, z: 0.008, p: 2.3 },
  { y: 1.04, rx: 0.15, rz: 0.098, z: 0.006, p: 2.3 },
  { y: 0.97, rx: 0.155, rz: 0.104, z: 0.004, p: 2.3 },
  { y: 0.9, rx: 0.163, rz: 0.113, z: 0.002, p: 2.3 },
  { y: 0.855, rx: 0.168, rz: 0.118, z: 0.0, p: 2.3 },
];

export interface SuitLook {
  jacket: Paint;
  shirt: Paint;
  tie?: Paint;
  bowtie?: boolean;
  studs?: boolean;
  /** Waistcoat only: shirt sleeves and shoulders show. */
  vest?: boolean;
  trousers: Paint;
}

const V_BOTTOM = 1.16;
const vEdge = (y: number) => 0.006 + (y - V_BOTTOM) * 0.2;

/** A suit jacket (or a waistcoat over shirt sleeves), with lapels, shirt front, tie, buttons and pockets. */
export function jacket(f: FigureBuilder, look: SuitLook): void {
  const rings = look.vest ? JACKET.map((r) => (r.y > 1.4 ? r : { ...r })) : JACKET;
  const vestCol = new THREE.Color(look.jacket.color);
  const shirtCol = new THREE.Color(look.shirt.color);
  f.add(loft(rings, 22, {}), null, look.jacket, torsoSkin, (_i, p, _n, s) => {
    // seams and the shade under the arms and at the collar
    const ax = Math.abs(p.x);
    s.ao = 1 - 0.3 * smooth(0.13, 0.19, ax) * smooth(1.3, 1.22, p.y) * smooth(1.12, 1.2, p.y) - 0.25 * smooth(1.43, 1.452, p.y);
    if (look.vest) {
      // the waistcoat: below the shoulders and inside the armholes; shirt everywhere else
      const armhole = smooth(0.11, 0.14, ax) * smooth(1.22, 1.27, p.y);
      const vest = (1 - armhole) * smooth(1.36, 1.33, p.y) * smooth(0.93, 0.95, p.y);
      s.c.copy(shirtCol).lerp(vestCol, vest);
      s.rough = 0.8 - 0.25 * vest;
      s.sheen = 0.35 + 0.2 * vest;
    }
  });
  // the inside of the hem
  const hem = rings[rings.length - 1];
  f.add(loft([{ ...hem, y: hem.y + 0.05, rx: hem.rx * 0.95, rz: hem.rz * 0.95 }, { ...hem, rx: hem.rx * 0.985, rz: hem.rz * 0.985 }], 16, { inward: true }), null, { ...look.jacket, ao: 0.3 }, B.hips);
  if (look.vest) {
    // the waistcoat ends in two points over the waistband
    for (const s of [-1, 1]) {
      const g = frontPanel(rings, 0.9, 0.97, (y) => [s * 0.004, s * (0.004 + (y - 0.9) * 1.6)], () => 0.002, 2, 2);
      f.add(g, null, look.jacket, B.hips);
    }
  }
  // Shirt front in the V, lapels either side.
  const top = 1.432;
  f.add(frontPanel(rings, V_BOTTOM - 0.01, top, (y) => [-vEdge(y) - 0.006, vEdge(y) + 0.006], () => 0.0018, 8, 4), null, look.shirt, B.chest);
  for (const s of [-1, 1]) {
    const lapel = (y: number) => {
      const t = (y - V_BOTTOM) / (top - V_BOTTOM);
      const w = look.vest ? 0.006 + 0.01 * t : 0.008 + 0.034 * smooth(0, 0.78, t) - 0.018 * smooth(0.8, 0.86, t);
      const a = s * vEdge(y);
      const b = s * (vEdge(y) + w);
      return (s > 0 ? [a, b] : [b, a]) as [number, number];
    };
    const g = frontPanel(rings, V_BOTTOM, top - 0.004, lapel, (u, _y) => 0.0035 + 0.0025 * (s > 0 ? 1 - u : u), 10, 2);
    f.add(g, null, { ...look.jacket, rough: (look.jacket.rough ?? 0.8) - 0.15 }, B.chest, (_i, p, _n, sf) => {
      // satin-faced lapels catch a bit more light along the roll
      sf.ao = 1 - 0.15 * smooth(1.3, 1.2, p.y);
    });
  }
  // Collar band round the neck and its two points.
  f.add(
    loft([
      { y: 1.468, rx: 0.05, rz: 0.047, z: -0.012 },
      { y: 1.445, rx: 0.056, rz: 0.054, z: -0.01 },
      { y: 1.425, rx: 0.062, rz: 0.06, z: -0.01 },
    ], 16),
    null,
    look.shirt,
    (p) => along([
      [B.head, 1.47],
      [B.chest, 1.43],
    ])(p),
  );
  for (const s of [-1, 1]) {
    const g = new THREE.BufferGeometry();
    const a = V(s * 0.006, 1.449, 0.051);
    const b = V(s * 0.04, 1.452, 0.033);
    const c = V(s * 0.026, 1.412, 0.059);
    g.setAttribute('position', new THREE.Float32BufferAttribute([...a.toArray(), ...b.toArray(), ...c.toArray()], 3));
    g.setIndex(s > 0 ? [0, 2, 1] : [0, 1, 2]);
    g.computeVertexNormals();
    f.add(g, null, look.shirt, B.chest);
  }
  // Tie, bow tie, or an open collar.
  if (look.tie && look.bowtie) {
    for (const s of [-1, 1]) f.add(blob(V(s * 0.019, 1.432, 0.064), 0.019, 0.0115, 0.0075, 8, 6), null, look.tie, B.chest);
    f.add(blob(V(0, 1.432, 0.068), 0.0075, 0.009, 0.007, 6, 5), null, look.tie, B.chest);
  } else if (look.tie) {
    f.add(blob(V(0, 1.43, 0.066), 0.011, 0.012, 0.008, 8, 6), null, look.tie, B.chest);
    const g = frontPanel(rings, V_BOTTOM - 0.02, 1.42, (y) => {
      const w = 0.009 + 0.008 * smooth(1.42, V_BOTTOM + 0.04, y) - 0.012 * smooth(V_BOTTOM + 0.02, V_BOTTOM - 0.02, y);
      return [-w, w];
    }, () => 0.0042, 8, 2);
    f.add(g, null, look.tie, B.chest);
  }
  // Buttons below the V, flap pockets at the hips, a square in the breast pocket.
  const metal: Paint = { color: 0xd4d4d4, rough: 0.25, metal: 1 };
  const button: Paint = look.studs ? metal : { color: 0x1a1612, rough: 0.35 };
  for (const y of look.vest ? [1.12, 1.07, 1.02, 0.97] : [1.125, 1.06]) {
    const { p, n } = frontOf(rings, 0, y);
    p.addScaledVector(n, 0.003);
    f.add(look.studs ? bead(p, 0.007) : blob(p, 0.0068, 0.0068, 0.0035, 6, 4), null, button, torsoSkin);
  }
  if (!look.vest) {
    for (const s of [-1, 1]) {
      const g = frontPanel(rings, 0.955, 0.972, () => [s > 0 ? 0.062 : -0.122, s > 0 ? 0.122 : -0.062], (_u) => 0.003, 1, 4);
      f.add(g, null, { ...look.jacket, ao: 0.85 }, B.hips);
    }
    const sq = frontPanel(rings, 1.262, 1.285, (y) => [0.085 + (1.285 - y) * 0.4, 0.125 - (1.285 - y) * 0.2], () => 0.003, 1, 2);
    f.add(sq, null, look.tie ?? look.shirt, B.chest);
  }
  if (look.studs) {
    // silver studs down the jacket's front edges
    for (const s of [-1, 1])
      for (let k = 0; k < 6; k++) {
        const y = 1.18 + k * 0.042;
        const { p, n } = frontOf(rings, s * (vEdge(y) + 0.03), y);
        p.addScaledVector(n, 0.004);
        f.add(bead(p, 0.0062), null, metal, B.chest);
      }
  }
}

/** The seat of the trousers, the waistband and belt, sitting inside the jacket. */
export function seat(f: FigureBuilder, cloth: Paint, belt = true): void {
  f.add(
    loft([
      { y: 1.04, rx: 0.144, rz: 0.097, z: 0.004 },
      { y: 0.96, rx: 0.156, rz: 0.106, z: -0.002 },
      { y: 0.9, rx: 0.156, rz: 0.108, z: -0.008 },
      { y: 0.86, rx: 0.126, rz: 0.088, z: -0.006 },
      { y: 0.838, rx: 0.05, rz: 0.04, z: -0.002 },
    ], 18, { capBottom: true }),
    null,
    cloth,
    along([
      [B.spine, 1.06],
      [B.hips, 0.99],
    ]),
  );
  if (belt) {
    f.add(loft([
      { y: 0.99, rx: 0.152, rz: 0.104, z: 0.0 },
      { y: 0.968, rx: 0.157, rz: 0.108, z: -0.001 },
    ], 18), null, { color: 0x1a120c, rough: 0.4 }, B.hips);
    f.add(new THREE.BoxGeometry(0.028, 0.022, 0.006).translate(0, 0.979, 0.106), null, { color: 0xc8a050, rough: 0.3, metal: 1 }, B.hips);
  }
}

/** Studs down the outer seam of each trouser leg. */
export function legStuds(f: FigureBuilder): void {
  const metal: Paint = { color: 0xd4d4d4, rough: 0.25, metal: 1 };
  for (const side of SIDES) {
    const h = REST[side.thigh];
    const k = REST[side.shin];
    for (let i = 0; i < 9; i++) {
      const y = 0.84 - i * 0.085;
      const r = y > k.y ? 0.066 + 0.01 * smooth(k.y, h.y, y) : 0.057;
      f.add(bead(V(h.x + side.s * (r + 0.002), y, 0.0), 0.0065).scale(1, 1, 1), null, metal, y > k.y ? side.thigh : side.shin);
    }
  }
}

// --- Dresses -----------------------------------------------------------------------------------------------------------

export interface DressLook {
  dress: Paint;
  ruffle: Paint;
  bone: Paint;
}

const BODICE: Ring[] = [
  { y: 1.345, rx: 0.148, rz: 0.088, z: 0.004, p: 2.4 },
  { y: 1.3, rx: 0.152, rz: 0.1, z: 0.008, p: 2.3 },
  { y: 1.22, rx: 0.145, rz: 0.104, z: 0.01 },
  { y: 1.14, rx: 0.132, rz: 0.094, z: 0.006 },
  { y: 1.06, rx: 0.126, rz: 0.088, z: 0.004 },
  { y: 0.98, rx: 0.132, rz: 0.092, z: 0.0 },
];

/**
 * How the skirt follows the legs: the hips at the waist, the thighs over the lap, and below the knees the hem bones,
 * which hang as the hips do (so it falls from the knees when sitting and pools on the ground when kneeling).
 */
export function skirtSkin(p: THREE.Vector3): Weights {
  const l = smooth(-0.12, 0.12, p.x);
  const u = smooth(0.98, 0.8, p.y) * 0.9;
  const kn = smooth(0.58, 0.4, p.y);
  return [
    [B.hips, 1 - u],
    [B.thighL, u * (1 - kn) * l],
    [B.thighR, u * (1 - kn) * (1 - l)],
    [B.hemL, u * kn * l],
    [B.hemR, u * kn * (1 - l)],
  ];
}

export function dress(f: FigureBuilder, look: DressLook): void {
  // Bodice, its neckline dipping at the front.
  const bod = loft(BODICE, 20);
  const bp = bod.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < bp.count; i++) {
    if (bp.getY(i) > 1.34 && bp.getZ(i) > 0) bp.setY(i, bp.getY(i) - 0.032 * Math.exp(-((bp.getX(i) / 0.06) ** 2)));
  }
  bod.computeVertexNormals();
  f.add(bod, null, look.dress, torsoSkin, (_i, p, _n, s) => {
    s.ao = 1 - 0.25 * smooth(0.1, 0.15, Math.abs(p.x)) * smooth(1.3, 1.22, p.y);
  });
  // a ruffled trim along the neckline
  f.add(loft([
    { y: 1.352, rx: 0.15, rz: 0.091, z: 0.004, p: 2.4, wave: [0.03, 16] },
    { y: 1.332, rx: 0.156, rz: 0.098, z: 0.006, p: 2.4, wave: [0.04, 16] },
  ], 48), null, look.ruffle, torsoSkin, (_i, p, _n, s) => {
    void p;
    s.ao = 0.9;
  });
  // The bony chest above it: ribcage, sternum, collarbones.
  const bone = look.bone;
  const bc = new THREE.Color(bone.color);
  const shade = bc.clone().multiplyScalar(0.45);
  f.add(blob(V(0, 1.27, -0.004), 0.122, 0.13, 0.086, 12, 9), null, bone, B.chest, (_i, p, _n, s) => {
    const rib = 0.5 + 0.5 * Math.cos(((p.y - 1.4) / 0.028) * Math.PI * 2);
    const mid = Math.exp(-((p.x / 0.014) ** 2));
    s.c.copy(bc).lerp(shade, 0.6 * smooth(0.55, 0.9, rib) * (1 - mid) * smooth(0.0, 0.04, p.z));
    s.ao = 0.9 - 0.3 * smooth(0.55, 0.9, rib);
  });
  f.add(blob(V(0, 1.36, 0.079), 0.016, 0.026, 0.008, 7, 6), null, bone, B.chest);
  for (const s of [-1, 1]) {
    const pts = [V(s * 0.014, 1.393, 0.076), V(s * 0.062, 1.394, 0.078), V(s * 0.115, 1.403, 0.058), V(s * 0.168, 1.406, 0.012)];
    f.add(tube(pts, [0.008, 0.007, 0.007, 0.009], 6), null, bone, B.chest);
  }
  // Puffed sleeves at the shoulders with a ruffled edge; bare arms below.
  for (const side of SIDES) {
    const a = REST[side.arm];
    const sk: Skin = (p) => mixW([[B.chest, 1]], [[side.arm, 1]], smooth(a.y + 0.06, a.y - 0.03, p.y) * 0.85 + 0.15);
    f.add(blob(V(a.x + side.s * 0.006, a.y - 0.008, a.z), 0.064, 0.058, 0.062, 10, 7), null, look.dress, sk, (_i, p, _n, s) => {
      // gathered: little pleats round the puff
      const ang = Math.atan2(p.z - a.z, p.x - a.x);
      s.ao = 0.85 + 0.15 * Math.cos(ang * 9);
    });
    f.add(loft([
      { y: a.y - 0.045, rx: 0.054, rz: 0.056, x: a.x + side.s * 0.004, wave: [0.06, 8] },
      { y: a.y - 0.072, rx: 0.05, rz: 0.052, x: a.x + side.s * 0.002, wave: [0.1, 8] },
    ], 32), null, look.ruffle, side.arm);
  }
  // The skirt: three tiers, each ending in a ruffle.
  const tiers: [number, number][][] = [
    [[0.995, 0.13], [0.93, 0.165], [0.8, 0.215], [0.68, 0.252], [0.64, 0.268]],
    [[0.69, 0.24], [0.55, 0.288], [0.42, 0.33], [0.365, 0.35]],
    [[0.415, 0.325], [0.26, 0.375], [0.11, 0.415], [0.06, 0.43]],
  ];
  const lighter = new THREE.Color(look.dress.color).offsetHSL(0, -0.04, 0.06);
  tiers.forEach((tier, ti) => {
    const rings: Ring[] = tier.map(([y, r]) => ({ y, rx: r, rz: r * 0.86, z: 0.01 }));
    const last = rings[rings.length - 1];
    last.wave = [0.02, 9];
    f.add(loft(rings, 27), null, ti === 1 ? { ...look.dress, color: lighter } : look.dress, skirtSkin, (_i, p, _n, s) => {
      // soft folds falling from the waist
      const ang = Math.atan2(p.z, p.x);
      const fold = Math.cos(ang * 9 + ti * 1.3);
      s.ao = 0.86 + 0.14 * fold * smooth(0.99, 0.6, p.y);
    });
    // the ruffle at its bottom edge
    const r = tier[tier.length - 1];
    f.add(loft([
      { y: r[0] + 0.022, rx: r[1] * 0.99, rz: r[1] * 0.86, z: 0.01, wave: [0.025, 9] },
      { y: r[0] - 0.006, rx: r[1] + 0.022, rz: (r[1] + 0.022) * 0.86, z: 0.01, wave: [0.05, 9] },
      { y: r[0] - 0.02, rx: r[1] + 0.03, rz: (r[1] + 0.03) * 0.86, z: 0.01, wave: [0.06, 9] },
    ], 36), null, look.ruffle, skirtSkin);
    if (ti === 2) {
      // the dark inside of the hem
      f.add(loft([
        { y: r[0] + 0.06, rx: r[1] * 0.93, rz: r[1] * 0.8, z: 0.01 },
        { y: r[0] - 0.018, rx: (r[1] + 0.028) * 0.99, rz: (r[1] + 0.028) * 0.85, z: 0.01 },
      ], 24, { inward: true }), null, { ...look.dress, ao: 0.2 }, skirtSkin);
    }
  });
}

/** An apron over the front of a skirt or trousers, with its ties round the waist. */
export function apron(f: FigureBuilder, cloth: Paint, long: boolean): void {
  const bottom = long ? 0.22 : 0.5;
  const rings: Ring[] = [
    { y: 1.0, rx: 0.156, rz: 0.11, z: 0.0 },
    { y: 0.9, rx: 0.17, rz: 0.13, z: 0.006 },
    { y: 0.7, rx: 0.19, rz: 0.15, z: 0.012 },
    { y: bottom, rx: 0.2, rz: 0.16, z: 0.016 },
  ];
  const sk = (p: THREE.Vector3): Weights => {
    const l = smooth(-0.1, 0.1, p.x);
    const u = smooth(0.98, 0.75, p.y) * 0.8;
    const kn = smooth(0.56, 0.42, p.y);
    return [
      [B.hips, 1 - u],
      [B.thighL, u * (1 - kn) * l],
      [B.thighR, u * (1 - kn) * (1 - l)],
      [B.hemL, u * kn * l],
      [B.hemR, u * kn * (1 - l)],
    ];
  };
  f.add(loft(rings, 14, { a0: 0.42, a1: Math.PI - 0.42 }), null, cloth, sk, (_i, p, _n, s) => {
    s.ao = 0.9 + 0.1 * Math.cos(p.x * 90);
  });
  f.add(loft(rings, 14, { a0: 0.42, a1: Math.PI - 0.42, inward: true }), null, { ...cloth, ao: 0.6 }, sk);
  f.add(loft([
    { y: 1.008, rx: 0.157, rz: 0.11, z: 0.0 },
    { y: 0.99, rx: 0.159, rz: 0.112, z: 0.0 },
  ], 22), null, cloth, B.hips);
}

/** A rebozo: a striped shawl over the head and round the shoulders, fringed at the ends. */
export function rebozo(f: FigureBuilder, cloth: Paint, o: { hood?: boolean } = {}): void {
  const base = new THREE.Color(cloth.color);
  const stripe = base.clone().offsetHSL(0, 0.05, 0.12);
  const deep = base.clone().multiplyScalar(0.55);
  const stripes = (y: number) => {
    const t = (Math.sin(y * 260) + 1) / 2;
    return t > 0.82 ? stripe : t < 0.12 ? deep : base;
  };
  // the hood, open at the face, lined inside (a shawl worn on the shoulders only has none)
  if (o.hood !== false) rebozoHood(f, cloth, stripes);
  rebozoDrape(f, cloth, deep, stripes);
}

function rebozoHood(f: FigureBuilder, cloth: Paint, stripes: (y: number) => THREE.Color): void {
  const hood = new THREE.SphereGeometry(0.142, 18, 11, Math.PI / 2 + 0.78, Math.PI * 2 - 1.56, 0, 2.45);
  hood.scale(1.0, 1.06, 1.12);
  hood.translate(0, 1.602, -0.024);
  f.add(hood, null, cloth, B.head, (_i, p, _n, s) => {
    s.c.copy(stripes(p.y * 0.6 + p.z));
    s.ao = 0.9;
  });
  const lining = new THREE.SphereGeometry(0.137, 18, 11, Math.PI / 2 + 0.78, Math.PI * 2 - 1.56, 0, 2.45);
  lining.scale(1.0, 1.06, 1.12);
  lining.translate(0, 1.602, -0.024);
  const li = lining.index!;
  for (let i = 0; i < li.count; i += 3) {
    const t = li.getX(i + 1);
    li.setX(i + 1, li.getX(i + 2));
    li.setX(i + 2, t);
  }
  lining.computeVertexNormals();
  f.add(lining, null, { ...cloth, ao: 0.35 }, B.head);
}

function rebozoDrape(f: FigureBuilder, cloth: Paint, deep: THREE.Color, stripes: (y: number) => THREE.Color): void {
  // draped round the shoulders, hanging to a point down the back, its two ends falling in front
  const TOP = 1.5;
  const BOT = 1.08;
  const rings: Ring[] = [
    { y: TOP, rx: 0.1, rz: 0.1, z: -0.02 },
    { y: 1.445, rx: 0.165, rz: 0.12, z: -0.014 },
    { y: 1.395, rx: 0.238, rz: 0.128, z: -0.006 },
    { y: 1.32, rx: 0.262, rz: 0.136, z: -0.002 },
    { y: 1.21, rx: 0.256, rz: 0.14, z: 0.0 },
    { y: BOT, rx: 0.246, rz: 0.142, z: 0.0 },
  ];
  // where the hem falls at each angle round the body (0 = the left side, π/2 = the front)
  const hemAt = (a: number) => {
    const back = Math.max(0, -Math.sin(a));
    const front = Math.max(0, Math.sin(a));
    return 1.23 - 0.22 * back ** 0.8 - 0.14 * front ** 3;
  };
  const drape = (g: THREE.BufferGeometry) => {
    const pp = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pp.count; i++) {
      const y = pp.getY(i);
      const a = Math.atan2(pp.getZ(i), pp.getX(i));
      const t = (TOP - y) / (TOP - BOT);
      // the shoulders keep their shape; below them the cloth stretches or gathers to the hem
      const k = smooth(0.2, 0.55, t);
      pp.setY(i, y + (TOP - t * (TOP - hemAt(a)) - y) * k);
    }
    g.computeVertexNormals();
    return g;
  };
  const sk = (p: THREE.Vector3): Weights => {
    const head = smooth(1.44, 1.5, p.y);
    const arm = smooth(0.14, 0.23, Math.abs(p.x)) * smooth(1.42, 1.3, p.y) * 0.6;
    const b = torsoSkin(p);
    const w = mixW(b, [[B.head, 1]], head * 0.8);
    return arm > 0 ? mixW(w, [[p.x > 0 ? B.armL : B.armR, 1]], arm) : w;
  };
  const arc = { a0: Math.PI / 2 + 0.5, a1: Math.PI / 2 + Math.PI * 2 - 0.5 };
  f.add(drape(loft(rings, 24, arc)), null, cloth, sk, (_i, p, _n, s) => {
    s.c.copy(stripes(p.y));
    s.ao = 0.84 + 0.16 * Math.cos(Math.atan2(p.z, p.x) * 7);
  });
  f.add(drape(loft(rings, 24, { ...arc, inward: true })), null, { ...cloth, color: deep, ao: 0.5 }, sk);
  // the fringe along the hem
  for (let k = 0; k < 30; k++) {
    const a = arc.a0 + 0.04 + ((arc.a1 - arc.a0 - 0.08) * k) / 29;
    const y = hemAt(a);
    const r = ringAt(rings, Math.max(BOT, Math.min(TOP, 1.21)));
    const x = Math.cos(a) * r.rx * 1.01;
    const z = Math.sin(a) * r.rz * 1.01;
    f.add(new THREE.CylinderGeometry(0.0024, 0.0024, 0.045, 3, 1, true).translate(x, y - 0.02, z), null, { ...cloth, color: deep }, sk);
  }
}

export type { Side };
