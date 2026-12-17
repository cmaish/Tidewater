import * as THREE from 'three';
import { along, FigureBuilder, smooth, type Paint, type Weights } from './builder';
import { B, REST } from './rig';
import { blob, loft, longBone, tube, V, type Ring } from './shapes';

/** Arms, hands, legs and feet: sleeves and trouser legs that bend at the joint, and the bones that show. */

const mirror = (s: number) => new THREE.Matrix4().makeScale(s, 1, 1);

export interface Side {
  s: 1 | -1;
  arm: B;
  fore: B;
  hand: B;
  fingers: B;
  tips: B;
  thigh: B;
  shin: B;
  foot: B;
}

export const SIDES: Side[] = [
  { s: 1, arm: B.armL, fore: B.foreL, hand: B.handL, fingers: B.fingersL, tips: B.tipsL, thigh: B.thighL, shin: B.shinL, foot: B.footL },
  { s: -1, arm: B.armR, fore: B.foreR, hand: B.handR, fingers: B.fingersR, tips: B.tipsR, thigh: B.thighR, shin: B.shinR, foot: B.footR },
];

/**
 * A bony hand, built for the left side (palm toward the body, fingers down, thumb forward) and mirrored for the
 * right. Knuckles on the fingers bone, the last two finger joints on the tips bone.
 */
export function hand(f: FigureBuilder, side: Side, bone: Paint): void {
  const w = REST[side.hand];
  const m = new THREE.Matrix4().makeTranslation(w.x, w.y, w.z).multiply(mirror(side.s));
  const at = (g: THREE.BufferGeometry, b: B) => f.add(g, m, bone, b);
  const k0 = REST[side.fingers].y - w.y; // knuckles, relative to the wrist
  const k1 = REST[side.tips].y - w.y;
  // wrist (carpal) block
  at(blob(V(0.0, -0.012, 0.001), 0.009, 0.012, 0.017, 6, 4), side.hand);
  // four metacarpals spreading from the wrist to the knuckles, then the fingers
  const fingers = [
    { z: 0.016, len: 0.95 },
    { z: 0.0055, len: 1.0 },
    { z: -0.0055, len: 0.95 },
    { z: -0.016, len: 0.8 },
  ];
  for (const fi of fingers) {
    const base = V(0.0, -0.018, fi.z * 0.55);
    const knuckle = V(0.0, k0, fi.z);
    at(longBone(base, knuckle, 0.0042, 4, 1.35), side.hand);
    const mid = V(-0.0015, k1 * (0.55 + 0.45 * fi.len), fi.z * 1.02);
    at(longBone(knuckle, V(mid.x, k1 - (1 - fi.len) * 0.01, mid.z), 0.0039, 4, 1.3), side.fingers);
    const tip = V(-0.002, k1 - 0.03 * fi.len, fi.z * 1.03);
    at(longBone(V(mid.x, k1 - (1 - fi.len) * 0.01, mid.z), tip, 0.0034, 4, 1.3), side.tips);
  }
  // the thumb, from the wrist toward the front of the palm
  const t0 = V(-0.002, -0.012, 0.014);
  const t1 = V(-0.008, -0.034, 0.027);
  const t2 = V(-0.012, -0.052, 0.031);
  at(longBone(t0, t1, 0.0045, 4, 1.3), side.hand);
  at(longBone(t1, t2, 0.004, 4, 1.3), side.hand);
}

/** Forearm bones (radius and ulna) from the elbow to the wrist. */
export function forearmBones(f: FigureBuilder, side: Side, bone: Paint, top?: number): void {
  const e = REST[side.fore];
  const w = REST[side.hand];
  const y0 = top ?? e.y;
  for (const dz of [0.007, -0.007]) {
    const g = longBone(V(e.x, y0, e.z + dz * 0.6), V(w.x, w.y + 0.004, w.z + dz), dz > 0 ? 0.0068 : 0.0058, 5, 1.45);
    f.add(g, null, bone, along([
      [side.fore, w.y + 0.03],
      [side.hand, w.y - 0.005],
    ]));
  }
  // the elbow
  if (top === undefined) f.add(blob(V(e.x, e.y + 0.004, e.z - 0.008), 0.012, 0.014, 0.012, 7, 6), null, bone, side.fore);
}

/** The upper arm bone with the ball of the shoulder. */
export function upperArmBone(f: FigureBuilder, side: Side, bone: Paint): void {
  const a = REST[side.arm];
  const e = REST[side.fore];
  f.add(longBone(V(a.x, a.y - 0.01, a.z), V(e.x, e.y + 0.01, e.z), 0.011, 6, 1.6), null, bone, side.arm);
  f.add(blob(V(a.x, a.y - 0.004, a.z), 0.02, 0.019, 0.02, 8, 6), null, bone, side.arm);
}

/** Weights for a sleeve: chest at the shoulder, the upper arm, bending into the forearm at the elbow. */
export function sleeveSkin(side: Side): (p: THREE.Vector3) => Weights {
  const a = REST[side.arm].y;
  const e = REST[side.fore].y;
  return along([
    [B.chest, a + 0.05],
    [side.arm, a - 0.06],
    [side.arm, e + 0.045],
    [side.fore, e - 0.05],
  ]);
}

/** A sleeve from the shoulder down to y, a tube that tapers to the cuff. */
export function sleeve(f: FigureBuilder, side: Side, cloth: Paint, bottom: number, opts: { puff?: boolean; open?: boolean } = {}): void {
  const a = REST[side.arm];
  const x = a.x * 1.0;
  const rings: Ring[] = [];
  const prof: [number, number][] = [
    [a.y + 0.055, 0.046],
    [a.y + 0.02, 0.058],
    [a.y - 0.04, 0.056],
    [a.y - 0.13, 0.05],
    [a.y - 0.22, 0.047],
    [a.y - 0.29, 0.046],
    [a.y - 0.36, 0.043],
    [a.y - 0.43, 0.039],
    [a.y - 0.47, 0.039],
  ];
  for (const [y, r] of prof) {
    if (y < bottom - 0.001) break;
    rings.push({ y, rx: r * 0.95, rz: r, x: x + side.s * 0.004 * smooth(a.y, a.y - 0.2, y), z: 0.004 * smooth(a.y - 0.2, a.y - 0.4, y) });
  }
  const last = rings[rings.length - 1];
  if (last.y > bottom + 0.001) {
    const r = last.rz;
    rings.push({ y: bottom, rx: r * 0.95, rz: r, x: last.x, z: last.z });
  }
  f.add(loft(rings, 10, { capTop: true }), null, cloth, sleeveSkin(side), (_i, p, _n, s) => {
    // creases inside the elbow and under the arm hold a little shade
    const el = Math.exp(-(((p.y - REST[side.fore].y) / 0.05) ** 2));
    s.ao = 1 - 0.25 * el * smooth(0.0, 0.03, p.z) - 0.2 * smooth(0.06, 0.0, side.s * (p.x - x)) * smooth(a.y - 0.05, a.y - 0.15, p.y) * smooth(a.y - 0.3, a.y - 0.2, p.y);
  });
  if (bottom < REST[side.fore].y - 0.04) {
    // A round of cloth at the elbow, on the forearm: hidden inside the sleeve when the arm is straight, it fills the
    // outside of the bend when the elbow folds, where the sleeve's skin would otherwise thin to a sharp corner.
    const e = REST[side.fore];
    const g = blob(V(e.x + side.s * 0.004, e.y + 0.004, 0.0), 0.041, 0.042, 0.043, 7, 5);
    f.add(g, null, cloth, side.fore, (_i, p, _n, s) => {
      s.ao = 0.92 - 0.2 * smooth(0.0, 0.03, p.z);
    });
  }
  if (opts.open !== false) {
    // the dark inside of the cuff
    const r = rings[rings.length - 1];
    f.add(loft([{ ...r, rx: r.rx * 0.94, rz: r.rz * 0.94 }, { ...r, y: r.y + 0.03, rx: r.rx * 0.9, rz: r.rz * 0.9 }], 8, { inward: true }), null, { ...cloth, ao: 0.25 }, side.fore);
  }
}

/** A trouser leg from the hip to the hem, bending at the knee. */
export function trouserLeg(f: FigureBuilder, side: Side, cloth: Paint, hem: number, o: { flare?: number } = {}): void {
  const h = REST[side.thigh];
  const k = REST[side.shin];
  const x = h.x;
  const prof: [number, number, number][] = [
    [h.y + 0.06, 0.078, 0.0],
    [h.y - 0.03, 0.08, 0.004],
    [h.y - 0.14, 0.074, 0.006],
    [h.y - 0.28, 0.066, 0.004],
    [k.y + 0.02, 0.059, 0.002],
    [k.y - 0.06, 0.056, -0.002],
    [k.y - 0.2, 0.054, -0.004],
    [k.y - 0.33, 0.056, 0.0],
    [0.075, 0.059, 0.006],
  ];
  const rings: Ring[] = [];
  for (const [y0, r0, z] of prof) {
    if (y0 < hem - 0.001) break;
    // wide sailor's trousers: the leg widens from the knee down
    const r = o.flare ? r0 * (1 + o.flare * smooth(k.y + 0.05, 0.1, y0)) : r0;
    rings.push({ y: y0, rx: r * 0.94, rz: r, x: x + side.s * 0.004 * smooth(h.y, k.y, y0), z });
  }
  const last = rings[rings.length - 1];
  if (last.y > hem + 0.001) rings.push({ ...last, y: hem });
  const skin = along([
    [B.hips, h.y + 0.04],
    [side.thigh, h.y - 0.07],
    [side.thigh, k.y + 0.05],
    [side.shin, k.y - 0.05],
  ]);
  f.add(loft(rings, 10), null, cloth, skin, (_i, p, _n, s) => {
    // a crease down the front and back, and shade behind the knee and at the crotch
    s.ao = 1 - 0.3 * Math.exp(-(((p.y - k.y) / 0.05) ** 2)) * smooth(0.0, -0.03, p.z) - 0.35 * smooth(0.04, -0.01, side.s * (p.x - x)) * smooth(h.y - 0.02, h.y - 0.12, p.y) * smooth(h.y - 0.25, h.y - 0.12, p.y);
  });
  const r = rings[rings.length - 1];
  f.add(loft([{ ...r, rx: r.rx * 0.95, rz: r.rz * 0.95 }, { ...r, y: r.y + 0.04, rx: r.rx * 0.9, rz: r.rz * 0.9 }], 8, { inward: true }), null, { ...cloth, ao: 0.25 }, side.shin);
  if (hem < k.y - 0.05) {
    // A round of cloth at the knee, on the shin: inside the leg when it is straight, the rounded knee of the
    // trousers when it bends (sitting, kneeling), so the cloth never thins to a corner over the joint.
    const g = blob(V(x + side.s * 0.004, k.y + 0.004, 0.001), 0.053, 0.056, 0.055, 7, 5);
    f.add(g, null, cloth, side.shin, (_i, p, _n, s) => {
      s.ao = 0.95 - 0.25 * smooth(0.0, -0.04, p.z);
    });
  }
}

/** Shin bones from the knee down to the ankle, and the knee cap. */
export function shinBones(f: FigureBuilder, side: Side, bone: Paint, top?: number): void {
  const k = REST[side.shin];
  const a = REST[side.foot];
  const y0 = top ?? k.y;
  f.add(longBone(V(k.x, y0, k.z + 0.004), V(a.x - side.s * 0.003, a.y + 0.005, a.z + 0.006), 0.012, 6, 1.5), null, bone, side.shin);
  f.add(longBone(V(k.x + side.s * 0.018, y0 - 0.01, k.z - 0.006), V(a.x + side.s * 0.017, a.y + 0.002, a.z - 0.006), 0.006, 5, 1.5), null, bone, side.shin);
  if (top === undefined) f.add(blob(V(k.x, k.y + 0.012, k.z + 0.02), 0.014, 0.016, 0.01, 7, 6), null, bone, side.shin);
}

/** Thigh bone with the ball of the hip. */
export function thighBone(f: FigureBuilder, side: Side, bone: Paint): void {
  const h = REST[side.thigh];
  const k = REST[side.shin];
  f.add(longBone(V(h.x, h.y - 0.01, h.z), V(k.x, k.y + 0.015, k.z), 0.014, 6, 1.6), null, bone, side.thigh);
}

/** Bare foot bones: heel, the arch of metatarsals, and toes, on the ankle. */
export function bareFoot(f: FigureBuilder, side: Side, bone: Paint): void {
  const a = REST[side.foot];
  const m = new THREE.Matrix4().makeTranslation(a.x, 0, a.z).multiply(mirror(side.s));
  f.add(blob(V(0, 0.03, -0.028), 0.017, 0.02, 0.026, 7, 6), m, bone, side.foot);
  f.add(blob(V(0.002, 0.055, -0.004), 0.018, 0.018, 0.02, 7, 6), m, bone, side.foot);
  for (let k = 0; k < 5; k++) {
    const x = (k - 2) * 0.0105 + 0.004;
    const len = k === 0 ? 1 : 1 - k * 0.06;
    const base = V(x * 0.6, 0.045, 0.0);
    const ball = V(x, 0.012, 0.075 * len);
    f.add(longBone(base, ball, k === 0 ? 0.0055 : 0.0042, 4, 1.35), m, bone, side.foot);
    f.add(longBone(ball, V(x * 1.05, 0.007, 0.075 * len + 0.03 * len), k === 0 ? 0.005 : 0.0036, 4, 1.3), m, bone, side.foot);
  }
}

/**
 * A shoe on the ankle bone: a rounded last with a raised heel and a sole, from the heel at −z to the toe at +z.
 * Women's shoes are slimmer with a taller, narrower heel.
 */
export function shoe(f: FigureBuilder, side: Side, leather: Paint, o: { heel?: number; slim?: number; sole?: number } = {}): void {
  const a = REST[side.foot];
  const slim = o.slim ?? 1;
  const heel = o.heel ?? 0.018;
  const m = new THREE.Matrix4().makeTranslation(a.x, 0, a.z).multiply(mirror(side.s));
  const g = new THREE.SphereGeometry(1, 10, 6);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const toe = smooth(0.0, 1.0, z);
    const zz = z > 0 ? 0.045 + z * 0.115 * (0.92 + 0.08 * slim) : 0.045 + z * 0.088;
    const width = 0.041 * slim * (1 - 0.38 * toe ** 1.6) * (z < 0 ? 1 - 0.18 * -z : 1);
    const top = 0.082 - 0.044 * smooth(-0.2, 0.9, z);
    const yy = y > 0 ? heel * (1 - toe) + 0.012 + y * (top - 0.012) : heel * (1 - toe) + 0.012 + y * 0.004;
    p.setXYZ(i, x * width + 0.004 * z, yy, zz);
  }
  g.computeVertexNormals();
  f.add(g, m, leather, side.foot, (_i, q, _n, s) => {
    // polished toe caps, scuffed sides
    s.rough = (leather.rough ?? 0.35) + 0.15 * smooth(0.12, 0.02, q.z);
  });
  // sole and heel block
  const sole: Paint = { color: 0x16110d, rough: 0.8 };
  const sp = new THREE.Shape();
  const n = 12;
  for (let k = 0; k <= n; k++) {
    const t = (k / n) * Math.PI * 2;
    const z = Math.sin(t) > 0 ? 0.045 + Math.sin(t) * 0.118 : 0.045 + Math.sin(t) * 0.09;
    const w = 0.043 * slim * (1 - 0.35 * smooth(0, 1, Math.sin(t)) ** 1.6);
    const x = Math.cos(t) * w;
    if (k === 0) sp.moveTo(x, z);
    else sp.lineTo(x, z);
  }
  const sg = new THREE.ExtrudeGeometry(sp, { depth: o.sole ?? 0.01, bevelEnabled: false, curveSegments: 1 });
  sg.rotateX(Math.PI / 2);
  // the sole rises under the arch to meet a raised heel
  const sv = sg.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < sv.count; i++) {
    const z = sv.getZ(i);
    sv.setY(i, sv.getY(i) + (o.sole ?? 0.01) + heel * smooth(0.11, 0.0, z));
  }
  sg.computeVertexNormals();
  f.add(sg, m, sole, side.foot);
  if (heel > 0.002) {
    const hw = slim < 0.9 ? 0.012 : 0.03;
    const hg = new THREE.CylinderGeometry(hw, hw * (slim < 0.9 ? 0.6 : 0.95), heel + 0.002, 8);
    hg.scale(1, 1, slim < 0.9 ? 1 : 0.8);
    hg.translate(0, (heel + 0.002) / 2, slim < 0.9 ? -0.03 : -0.022);
    f.add(hg, m, sole, side.foot);
  }
}

/** A shirt cuff at the wrist. */
export function cuff(f: FigureBuilder, side: Side, cloth: Paint): void {
  const w = REST[side.hand];
  f.add(loft([
    { y: w.y + 0.03, rx: 0.026, rz: 0.03, x: w.x },
    { y: w.y + 0.004, rx: 0.026, rz: 0.03, x: w.x },
    { y: w.y - 0.002, rx: 0.024, rz: 0.028, x: w.x },
  ], 8), null, cloth, side.fore);
}

export { tube };
