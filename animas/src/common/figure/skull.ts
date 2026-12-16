import * as THREE from 'three';
import { FigureBuilder, smooth, type Paint, type Surface } from './builder';
import { B, REST } from './rig';
import { blob, decal, longBone, tube, V, weldNormals } from './shapes';

/**
 * The skull: one sculpted cranium (sockets, nose, cheekbones, upper teeth), a hinged jaw with its own teeth,
 * neck vertebrae that bend between the shoulders and the head, and, for sugar skulls, painted petals and dots.
 */

export interface SkullLook {
  bone: THREE.Color;
  socket: THREE.Color;
  teeth: THREE.Color;
  sugar?: number;
  /** A little variety between figures: 0..1 values from the figure's seed. */
  vary: () => number;
}

const C = V(0, 1.603, -0.012);
const RX = 0.106;
const RY = 0.12;
const RZ = 0.126;

const left = (d: THREE.Vector3, e: THREE.Vector3) => {
  // Local 2D coordinates of direction d around direction e (u across, v up), in about radians.
  const tx = new THREE.Vector3(0, 1, 0).cross(e).normalize().negate();
  const ty = new THREE.Vector3().crossVectors(e, tx).normalize().negate();
  const dd = d.clone().sub(e);
  return [dd.dot(tx), dd.dot(ty), d.dot(e)] as const;
};

const SOCKETS = [-1, 1].map((s) => V(s * 0.41, 0.1, 0.906).normalize());
const NOSE = V(0, -0.3, 0.954).normalize();
const CHEEKS = [-1, 1].map((s) => V(s * 0.68, -0.24, 0.69).normalize());
const TEMPLES = [-1, 1].map((s) => V(s * 0.96, 0.14, 0.2).normalize());

interface SkullPoint {
  p: THREE.Vector3;
  /** How deep into a socket or the nose (0 = on the surface, 1 = deep). */
  cavity: number;
  /** Under the skull where the mouth opens. */
  palate: number;
}

/** Where the cranium's surface lies in direction d (unit) from its centre. */
export function skullAt(d: THREE.Vector3): SkullPoint {
  const front = smooth(-0.2, 0.9, d.z);
  const low = smooth(-0.15, -0.85, d.y);
  let x = d.x * RX * (1 - 0.3 * low * front) * (1 - 0.06 * front);
  let y = d.y * RY;
  let z = d.z * RZ;
  // The maxilla juts forward over the upper teeth.
  z += 0.022 * smooth(-0.25, -0.72, d.y) * smooth(0.2, 0.85, d.z);
  // A level base: the palate at the front, the base of the skull at the back.
  const floor = -0.088 + 0.012 * (1 - front);
  let palate = 0;
  if (y < floor + 0.018) {
    const k = smooth(floor + 0.018, floor - 0.03, y);
    y += (floor + (y - floor) * 0.12 - y) * k;
    palate = k * front;
    x *= 1 - 0.22 * k;
    z = z * (1 - 0.12 * k) + 0.008 * k * front;
  }
  const p = V(x, y, z).add(C);
  const out = d.clone();
  let push = 0;
  let cavity = 0;
  for (const e of SOCKETS) {
    if (d.dot(e) < 0.6) continue;
    const [u, v] = left(d, e);
    const dist = (Math.abs(u / 0.27) ** 3 + Math.abs((v - 0.01) / (v > 0 ? 0.22 : 0.25)) ** 3) ** (1 / 3);
    const inside = smooth(1.0, 0.45, dist);
    push -= 0.055 * inside;
    cavity = Math.max(cavity, smooth(0.98, 0.62, dist));
    // The brow and the rim of the socket stand out a little.
    const rim = Math.exp(-(((dist - 1.12) / 0.16) ** 2));
    push += rim * (v > 0 ? 0.009 : 0.004);
  }
  {
    const [u, v, c] = left(d, NOSE);
    if (c > 0.8) {
      const t = smooth(0.07, -0.12, v);
      const half = 0.016 + 0.062 * t ** 0.9;
      const inside = smooth(0, 0.016, half - Math.abs(u)) * smooth(-0.14, -0.105, v) * smooth(0.075, 0.045, v);
      push -= 0.032 * inside;
      cavity = Math.max(cavity, inside);
      // a bony ridge down the middle of the hole
      push += 0.012 * inside * Math.exp(-((u / 0.012) ** 2)) * smooth(0.05, -0.02, v);
    }
  }
  for (const e of CHEEKS) push += 0.012 * Math.exp(-((1 - d.dot(e)) / 0.03));
  for (const e of TEMPLES) push -= 0.009 * Math.exp(-((1 - d.dot(e)) / 0.05));
  p.addScaledVector(out, push);
  return { p, cavity, palate };
}

/** The skull's outward surface normal in direction d (by finite differences). */
export function skullNormal(d: THREE.Vector3): THREE.Vector3 {
  const t1 = Math.abs(d.y) < 0.9 ? V(0, 1, 0).cross(d).normalize() : V(1, 0, 0).cross(d).normalize();
  const t2 = new THREE.Vector3().crossVectors(d, t1).normalize();
  const h = 0.01;
  const a = skullAt(d.clone().addScaledVector(t1, h).normalize()).p;
  const b = skullAt(d.clone().addScaledVector(t1, -h).normalize()).p;
  const c = skullAt(d.clone().addScaledVector(t2, h).normalize()).p;
  const e = skullAt(d.clone().addScaledVector(t2, -h).normalize()).p;
  const n = new THREE.Vector3().crossVectors(a.sub(b), c.sub(e)).normalize();
  if (n.dot(d) < 0) n.negate();
  return n;
}

export function buildSkull(f: FigureBuilder, look: SkullLook): void {
  const bone: Paint = { color: look.bone, rough: 0.5, ao: 1 };
  // --- The cranium -------------------------------------------------------------------------------------------------
  const sphere = new THREE.SphereGeometry(1, 30, 24);
  const pos = sphere.attributes.position as THREE.BufferAttribute;
  const cav = new Float32Array(pos.count);
  const pal = new Float32Array(pos.count);
  const dir = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    dir.fromBufferAttribute(pos, i).normalize();
    const s = skullAt(dir);
    pos.setXYZ(i, s.p.x, s.p.y, s.p.z);
    cav[i] = s.cavity;
    pal[i] = s.palate;
  }
  sphere.computeVertexNormals();
  weldNormals(sphere);
  const dark = look.socket;
  const warm = new THREE.Color(0x8a6a40);
  f.add(sphere, null, bone, B.head, (i, p, _n, s: Surface) => {
    // Aged bone: a touch warmer and darker toward the jaw and back, and in every hollow.
    const below = smooth(1.66, 1.5, p.y);
    s.c.lerp(warm, 0.12 * below + 0.05 * smooth(0.0, -0.1, p.z));
    const k = Math.max(cav[i], pal[i] * 0.9);
    s.c.lerp(dark, smooth(0.12, 0.62, k));
    s.rough = 0.5 + 0.4 * k;
    s.ao = 1 - 0.75 * smooth(0.1, 0.9, k);
  });

  // --- Upper teeth, set into the maxilla ------------------------------------------------------------------------------
  const tooth = (x: number, y: number, h: number, back: number, bone2: number, gold: boolean, w = 0.0088) => {
    const z = 0.106 - back - 13 * x * x;
    const g = new THREE.BoxGeometry(w, h, 0.0075);
    // narrower at the biting edge
    const tp = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < tp.count; i++) {
      const yy = tp.getY(i);
      if (Math.sign(yy) === (bone2 === B.head ? -1 : 1)) tp.setX(i, tp.getX(i) * 0.8);
    }
    g.computeVertexNormals();
    g.rotateY(Math.atan2(-26 * x, 1) * 0.9);
    g.translate(x, y, z);
    f.add(g, null, gold ? { color: 0xd8a640, rough: 0.25, metal: 1 } : { color: look.teeth, rough: 0.32, ao: 0.92 }, bone2, (_i, _p, _n, s) => {
      if (!gold) s.c.multiplyScalar(0.92 + look.vary() * 0.16);
    });
  };
  const goldAt = look.vary() < 0.22 ? Math.floor(look.vary() * 8) : -1;
  const missing = look.vary() < 0.3 ? 1 + Math.floor(look.vary() * 8) : -1;
  for (let k = 0; k < 10; k++) {
    const x = (k - 4.5) * 0.0092;
    if (k !== missing) tooth(x, 1.508, 0.019 - Math.abs(k - 4.5) * 0.0008, 0, B.head, k === goldAt);
  }
  // the gum line behind them
  f.add(tube([-0.05, -0.025, 0, 0.025, 0.05].map((x) => V(x, 1.517, 0.099 - 13 * x * x)), [0.006, 0.006, 0.006, 0.006, 0.006], 5, { ry: [0.009, 0.009, 0.009, 0.009, 0.009] }), null, bone, B.head);

  // --- The jaw ---------------------------------------------------------------------------------------------------------
  const jawPts = [
    V(-0.083, 1.488, 0.004),
    V(-0.072, 1.481, 0.04),
    V(-0.05, 1.476, 0.075),
    V(-0.022, 1.471, 0.096),
    V(0, 1.469, 0.101),
    V(0.022, 1.471, 0.096),
    V(0.05, 1.476, 0.075),
    V(0.072, 1.481, 0.04),
    V(0.083, 1.488, 0.004),
  ];
  const th = [0.009, 0.0085, 0.0085, 0.009, 0.0095, 0.009, 0.0085, 0.0085, 0.009];
  const hh = [0.014, 0.0145, 0.015, 0.016, 0.017, 0.016, 0.015, 0.0145, 0.014];
  f.add(tube(jawPts, hh, 6, { ry: th, up: V(0, 1, 0) }), null, bone, B.jaw, (_i, p, _n, s) => {
    s.c.lerp(warm, 0.12);
    // the inside of the mouth is in shadow
    if (p.y > 1.483) s.ao = 0.7;
  });
  for (const s of [-1, 1]) {
    // the ramus rising to the hinge, and its notch
    f.add(longBone(V(s * 0.083, 1.488, 0.004), V(s * 0.087, 1.552, -0.012), 0.008, 5, 1.3), null, bone, B.jaw);
    f.add(blob(V(s * 0.084, 1.533, 0.008), 0.006, 0.015, 0.012, 6, 5), null, bone, B.jaw);
  }
  f.add(blob(V(0, 1.462, 0.1), 0.02, 0.009, 0.01, 8, 6), null, bone, B.jaw);
  for (let k = 0; k < 10; k++) {
    const x = (k - 4.5) * 0.0086;
    if (k !== missing + 1 || look.vary() < 0.5) tooth(x, 1.4955, 0.016 - Math.abs(k - 4.5) * 0.0006, 0.005, B.jaw, false, 0.0082);
  }

  // --- Neck --------------------------------------------------------------------------------------------------------------
  const neckY = REST[B.head].y;
  for (let k = 0; k < 3; k++) {
    const y = neckY - 0.008 + k * 0.03;
    const w = Math.min(1, Math.max(0, (k - 0.3) / 2));
    const g = new THREE.CylinderGeometry(0.019, 0.021, 0.016, 8);
    g.translate(0, y, -0.026);
    f.add(g, null, bone, () => [
      [B.chest, 1 - w],
      [B.head, w],
    ]);
    // the spinous process behind and the little wings at the sides
    const sp = new THREE.BoxGeometry(0.01, 0.01, 0.026);
    sp.rotateX(0.35);
    sp.translate(0, y - 0.003, -0.05);
    f.add(sp, null, bone, () => [
      [B.chest, 1 - w],
      [B.head, w],
    ]);
    const wing = new THREE.BoxGeometry(0.056, 0.007, 0.012);
    wing.translate(0, y, -0.024);
    f.add(wing, null, bone, () => [
      [B.chest, 1 - w],
      [B.head, w],
    ]);
  }

  // --- Sugar-skull paint -------------------------------------------------------------------------------------------------
  if (look.sugar !== undefined) {
    const sugar: Paint = { color: look.sugar, rough: 0.35, sheen: 0 };
    const hsl = { h: 0, s: 0, l: 0 };
    new THREE.Color(look.sugar).getHSL(hsl);
    const second: Paint = { color: new THREE.Color().setHSL((hsl.h + 0.45) % 1, 0.75, 0.5), rough: 0.35 };
    const gold: Paint = { color: 0xf0b020, rough: 0.35 };
    const onSkull = (d: THREE.Vector3, r: number, paint: Paint, stretch = 1, spin = 0) => {
      const dn = d.clone().normalize();
      const sp = skullAt(dn);
      const n = skullNormal(dn);
      f.add(decal(sp.p.clone().addScaledVector(n, 0.0012), n, r, 7, stretch, spin), null, paint, B.head);
    };
    // petals round each socket
    for (const e of SOCKETS) {
      const tx = new THREE.Vector3(0, 1, 0).cross(e).normalize();
      const ty = new THREE.Vector3().crossVectors(e, tx).normalize();
      for (let k = 0; k < 9; k++) {
        const a = (k / 9) * Math.PI * 2 + 0.2;
        const d = e.clone().addScaledVector(tx, Math.cos(a) * 0.36).addScaledVector(ty, Math.sin(a) * 0.32);
        onSkull(d, 0.0085, k % 2 ? sugar : second, 1.5, a);
      }
    }
    // a flower on the brow
    const brow = V(0, 0.62, 0.79);
    onSkull(brow, 0.011, gold);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      onSkull(brow.clone().add(V(Math.cos(a) * 0.15, Math.sin(a) * 0.15, 0)), 0.011, sugar, 1.5, a);
    }
    // leaves out to the temples, dots on the cheeks and a line down the chin
    for (const s of [-1, 1]) {
      for (let k = 0; k < 3; k++) onSkull(V(s * (0.28 + k * 0.14), 0.55 - k * 0.05, 0.78 - k * 0.1), 0.007, second, 1.8, s * 0.4);
      for (let k = 0; k < 3; k++) onSkull(V(s * (0.6 + k * 0.08), -0.2 - k * 0.1, 0.72), 0.0055, k === 1 ? gold : sugar);
    }
    void longBone;
  }
}
