import * as THREE from 'three';
import { FigureBuilder, smooth, type Paint } from './builder';
import { B } from './rig';
import { bead, loft, tube, V, type Ring } from './shapes';

/** Hats, turned on a lathe and then shaped by hand: a pinched felt hat, a tall-crowned sombrero, straw, flowers. */

const BASE = 1.688;

/** A brim: a thick ring from r0 to r1, its height at each angle and radius given by lift(r, a). */
function brim(r0: number, r1: number, thick: number, lift: (r: number, a: number) => number, seg = 40, steps = 5): THREE.BufferGeometry {
  const pos: number[] = [];
  const idx: number[] = [];
  // a closed section: inner top → outer top → rolled edge → outer bottom → inner bottom
  const sec: [number, number][] = [];
  for (let i = 0; i <= steps; i++) sec.push([r0 + ((r1 - r0) * i) / steps, thick / 2]);
  sec.push([r1 + thick * 0.35, 0]);
  for (let i = steps; i >= 0; i--) sec.push([r0 + ((r1 - r0) * i) / steps, -thick / 2]);
  const cols = seg + 1;
  for (const [r, dy] of sec)
    for (let j = 0; j <= seg; j++) {
      const a = (j / seg) * Math.PI * 2;
      pos.push(Math.cos(a) * r, lift(Math.min(r, r1), a) + dy, Math.sin(a) * r);
    }
  for (let i = 0; i < sec.length - 1; i++)
    for (let j = 0; j < seg; j++) {
      const a = i * cols + j;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** A crown from a profile of [radius, height] pairs, top last, closed at the top. */
function crown(profile: [number, number][], seg = 22, shape?: (p: THREE.Vector3) => void): THREE.BufferGeometry {
  const rings: Ring[] = profile
    .slice()
    .reverse()
    .map(([r, y]) => ({ y, rx: Math.max(r, 1e-4), rz: Math.max(r, 1e-4) }));
  const g = loft(rings, seg, { capTop: rings[0].rx > 1e-3 });
  if (shape) {
    const p = g.attributes.position as THREE.BufferAttribute;
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      shape(v);
      p.setXYZ(i, v.x, v.y, v.z);
    }
    g.computeVertexNormals();
  }
  return g;
}

/**
 * A brim whose outer edge runs round a shape that changes with the angle (a cocked hat's triangle or crescent):
 * r1(a) is the edge's distance from the crown, lift(t, a) its height at a fraction t of the way out.
 */
function cockedBrim(r0: number, r1: (a: number) => number, thick: number, lift: (t: number, a: number) => number, seg = 48, steps = 5): THREE.BufferGeometry {
  const pos: number[] = [];
  const idx: number[] = [];
  // a closed section: inner top → outer top → the bound edge → outer bottom → inner bottom
  const sec: [number, number, number][] = [];
  for (let i = 0; i <= steps; i++) sec.push([i / steps, thick / 2, 0]);
  sec.push([1, 0, thick * 0.6]);
  for (let i = steps; i >= 0; i--) sec.push([i / steps, -thick / 2, 0]);
  const cols = seg + 1;
  for (const [t, dy, out] of sec)
    for (let j = 0; j <= seg; j++) {
      const a = (j / seg) * Math.PI * 2;
      const r = r0 + (r1(a) - r0) * t + out;
      // a turned-up brim stands up: its thickness lies across the wall, not across the height
      const up = lift(t, a);
      const steep = smooth(0.2, 1, t) * Math.min(1, up / Math.max(1e-4, (r1(a) - r0) * 0.8));
      pos.push(Math.cos(a) * (r - dy * steep), up + dy * (1 - steep), Math.sin(a) * (r - dy * steep));
    }
  for (let i = 0; i < sec.length - 1; i++)
    for (let j = 0; j < seg; j++) {
      const a = i * cols + j;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Polar radius of a rounded triangle (n = 3) or lens (n = 2) round the crown, pointing at angle a0. */
function lobes(a: number, n: number, a0: number, rIn: number, rOut: number, round = 3.5): number {
  const k = 0.5 + 0.5 * Math.cos(n * (a - a0));
  return rIn + (rOut - rIn) * k ** round;
}

/**
 * Where a hat sits: on a calaca's skull by default; a living head is smaller, so its hats are scaled to it and set
 * lower (base: the height of the crown's rim).
 */
export interface HatFit {
  scale?: number;
  base?: number;
}

export function hat(f: FigureBuilder, kind: string, color: number, band: number | undefined, vary: () => number, fit: HatFit = {}): void {
  const felt: Paint = { color, rough: 0.88, sheen: 0.7 };
  const at = (tilt: THREE.Matrix4) => {
    const m = new THREE.Matrix4().makeTranslation(0, fit.base ?? BASE, -0.008);
    if (fit.scale !== undefined && fit.scale !== 1) m.multiply(new THREE.Matrix4().makeScale(fit.scale, fit.scale, fit.scale));
    return m.multiply(tilt);
  };
  switch (kind) {
    case 'fedora': {
      const m = at(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-0.07 + vary() * 0.06, 0, (vary() - 0.5) * 0.1)));
      const c = crown(
        [
          [0.113, -0.004],
          [0.111, 0.04],
          [0.106, 0.085],
          [0.096, 0.11],
          [0.07, 0.122],
          [0.03, 0.126],
          [0, 0.124],
        ],
        22,
        (v) => {
          // a crease along the top and a pinch either side of the front
          v.y -= 0.024 * Math.exp(-((v.x / 0.035) ** 2)) * smooth(0.07, 0.12, v.y) * smooth(-0.11, -0.04, v.z) ;
          const pinch = smooth(0.05, 0.115, v.y) * smooth(0.0, 0.09, v.z);
          v.x *= 1 - 0.2 * pinch;
          v.z -= 0.012 * pinch;
        },
      );
      f.add(c, m, felt, B.head, (_i, p, _n, s) => {
        s.ao = 1 - 0.3 * smooth(0.03, 0.0, Math.abs(p.x)) * smooth(BASE + 0.08, BASE + 0.11, p.y);
      });
      f.add(crown([[0.1145, 0.004], [0.1145, 0.03], [0, 0.03]], 22).translate(0, 0, 0), m, { color: band ?? 0x111111, rough: 0.55, sheen: 0.3 }, B.head);
      // snap brim: down at the front, up at the sides and back
      f.add(brim(0.11, 0.205, 0.006, (r, a) => {
        const t = (r - 0.11) / 0.095;
        const front = Math.max(0, Math.sin(a));
        return t * t * (0.022 * Math.cos(a) ** 2 - 0.016 * front ** 3 + 0.01 * Math.max(0, -Math.sin(a)));
      }, 30, 2), m, felt, B.head, (_i, p, _n, s) => {
        s.ao = 1 - 0.25 * smooth(0.14, 0.11, Math.hypot(p.x, p.z + 0.008));
      });
      break;
    }
    case 'sombrero': {
      const m = at(new THREE.Matrix4().makeRotationX(-0.05));
      const c = crown(
        [
          [0.108, -0.004],
          [0.104, 0.06],
          [0.094, 0.13],
          [0.08, 0.18],
          [0.06, 0.215],
          [0.03, 0.232],
          [0, 0.236],
        ],
        22,
      );
      f.add(c, m, felt, B.head);
      const trim: Paint = { color: band ?? 0xc8c8c8, rough: 0.35, metal: band === undefined ? 1 : 0.3 };
      f.add(crown([[0.11, 0.004], [0.106, 0.042], [0, 0.042]], 22), m, trim, B.head);
      f.add(crown([[0.0965, 0.11], [0.0925, 0.13], [0, 0.13]], 22), m, trim, B.head);
      // a broad brim, flat round the crown, rolling up at the edge
      const lift = (r: number) => 0.055 * smooth(0.22, 0.36, r) ** 1.5 - 0.006 * smooth(0.11, 0.2, r);
      f.add(brim(0.105, 0.36, 0.008, (r) => lift(r), 34, 4), m, felt, B.head, (_i, p, _n, s) => {
        const r = Math.hypot(p.x, p.z + 0.008);
        s.ao = 1 - 0.3 * smooth(0.14, 0.105, r);
      });
      // embroidered rings on the brim and a cord round the edge
      for (const [r0, r1] of [
        [0.255, 0.268],
        [0.29, 0.296],
      ]) {
        const ring = loft([
          { y: lift(r0) + 0.0046, rx: r0, rz: r0 },
          { y: lift(r1) + 0.0046, rx: r1, rz: r1 },
        ], 34);
        // a flat ring lying on the brim: turn it to face up
        const ix = ring.index!;
        for (let i = 0; i < ix.count; i += 3) {
          const t = ix.getX(i + 1);
          ix.setX(i + 1, ix.getX(i + 2));
          ix.setX(i + 2, t);
        }
        ring.computeVertexNormals();
        f.add(ring, m, trim, B.head);
      }
      const edge: THREE.Vector3[] = [];
      for (let k = 0; k <= 34; k++) {
        const a = (k / 34) * Math.PI * 2;
        edge.push(V(Math.cos(a) * 0.364, lift(0.36) + 0.002, Math.sin(a) * 0.364));
      }
      f.add(tube(edge, edge.map(() => 0.006), 3, { caps: false }), m, trim, B.head);
      break;
    }
    case 'straw': {
      const straw: Paint = { color, rough: 0.82, sheen: 0.25 };
      const m = at(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-0.04 + vary() * 0.08, 0, (vary() - 0.5) * 0.08)));
      const weave = (p: THREE.Vector3, s: { c: THREE.Color; ao: number }) => {
        // woven rings: alternating bands of lighter and darker straw
        const r = Math.hypot(p.x, p.z + 0.008);
        const band2 = Math.sin(r * 420) * 0.5 + 0.5;
        const ring = Math.sin(p.y * 520) * 0.5 + 0.5;
        s.c.multiplyScalar(0.86 + 0.2 * (band2 * 0.5 + ring * 0.5));
      };
      const c = crown(
        [
          [0.11, -0.004],
          [0.107, 0.05],
          [0.1, 0.088],
          [0.075, 0.1],
          [0, 0.104],
        ],
        22,
        (v) => {
          v.y -= 0.012 * Math.exp(-((Math.hypot(v.x, v.z) / 0.05) ** 2)) * smooth(0.08, 0.1, v.y);
        },
      );
      f.add(c, m, straw, B.head, (_i, p, _n, s) => weave(p, s));
      f.add(crown([[0.112, 0.002], [0.111, 0.022], [0, 0.022]], 22), m, { color: band ?? 0x2a1a12, rough: 0.7 }, B.head);
      f.add(brim(0.105, 0.27, 0.006, (r, a) => 0.012 * smooth(0.2, 0.27, r) - 0.008 * smooth(0.12, 0.27, r) * Math.max(0, Math.sin(a)), 30, 3), m, straw, B.head, (_i, p, _n, s) => {
        weave(p, s);
        // a frayed, sun-bleached edge
        const r = Math.hypot(p.x, p.z + 0.008);
        s.c.lerp(new THREE.Color(0xe8d8a8), 0.3 * smooth(0.24, 0.27, r));
      });
      break;
    }
    case 'flowers': {
      const m = at(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-0.16, 0, 0.08)));
      f.add(crown([[0.118, -0.004], [0.122, 0.07], [0.11, 0.09], [0, 0.094]], 22), m, felt, B.head);
      f.add(brim(0.115, 0.31, 0.006, (r, a) => 0.016 * smooth(0.2, 0.31, r) * (0.6 + 0.4 * Math.cos(a)), 32, 3), m, felt, B.head);
      // a heaped garland of open flowers and leaves round the crown
      const palette = [0xff7a00, 0xd0206a, 0xf2e6d6, 0x8a2ab0, 0xffb000, 0xe8345a];
      const leaf: Paint = { color: 0x2e5a22, rough: 0.6 };
      for (let k = 0; k < 6; k++) {
        const a = -0.7 + k * 0.72 + (vary() - 0.5) * 0.2;
        const r = 0.122 + vary() * 0.02;
        const c = V(Math.cos(a) * r, 0.055 + vary() * 0.03, Math.sin(a) * r);
        const out = V(Math.cos(a), 0.6, Math.sin(a)).normalize();
        const col = palette[(k + Math.floor(vary() * 3)) % palette.length];
        const size = 0.026 + vary() * 0.014;
        const petals = 5;
        const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), out);
        for (let j = 0; j < petals; j++) {
          const b = (j / petals) * Math.PI * 2;
          const pp = V(Math.cos(b) * size * 0.55, 0, Math.sin(b) * size * 0.55).applyQuaternion(q).add(c);
          const g = new THREE.OctahedronGeometry(1, 0);
          g.scale(size * 0.62, size * 0.2, size * 0.42);
          g.rotateY(-b);
          g.applyQuaternion(q);
          g.translate(pp.x, pp.y, pp.z);
          f.add(g, m, { color: col, rough: 0.6, sheen: 0.4 }, B.head, (_i, p, _n, s) => {
            s.ao = 0.75 + 0.25 * smooth(0, size, p.distanceTo(c));
          });
        }
        f.add(bead(c.clone().addScaledVector(out, size * 0.12), size * 0.3), m, { color: 0xf8c020, rough: 0.6 }, B.head);
        const lp = c.clone().add(V(Math.cos(a + 0.3) * 0.03, -0.012, Math.sin(a + 0.3) * 0.03));
        f.add(bead(V(0, 0, 0), 1).scale(0.03, 0.005, 0.013).rotateY(-a).translate(lp.x, lp.y, lp.z), m, leaf, B.head);
      }
      // two plumes sweeping back
      for (const [x, ang] of [
        [-0.07, 0.5],
        [-0.04, 0.3],
      ]) {
        const pts: THREE.Vector3[] = [];
        for (let k = 0; k <= 7; k++) {
          const t = k / 7;
          pts.push(V(x - t * 0.06, 0.07 + Math.sin(t * 2.2) * 0.17, -0.06 - t * 0.2 * ang - t * t * 0.1));
        }
        f.add(tube(pts, pts.map((_, k) => 0.014 * Math.sin(((k + 0.5) / 8) * Math.PI) + 0.002), 6, { ry: pts.map((_, k) => 0.005 + 0.002 * Math.sin((k / 7) * Math.PI)) }), m, { color: k2(ang), rough: 0.7, sheen: 0.9 }, B.head);
      }
      break;
    }
    case 'tricorn':
    case 'captain': {
      // A cocked hat: a low round crown, its brim turned up on three sides into a triangle, a point to the front.
      // The captain's is larger, edged in gold lace, with a plume laid along the brim.
      const big = kind === 'captain' ? 1.12 : 1;
      const m = at(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-0.08 + vary() * 0.04, (vary() - 0.5) * 0.08, (vary() - 0.5) * 0.06)));
      f.add(crown([[0.108, -0.004], [0.108, 0.05], [0.098, 0.082], [0.06, 0.098], [0, 0.102]], 22), m, felt, B.head);
      const r1 = (a: number) => big * lobes(a, 3, Math.PI / 2, 0.15, 0.235, 2.2);
      const lift = (t: number, a: number) => {
        const corner = (0.5 + 0.5 * Math.cos(3 * (a - Math.PI / 2))) ** 2.2;
        return big * (0.085 - 0.06 * corner) * smooth(0.0, 0.85, t) ** 1.4;
      };
      f.add(cockedBrim(0.104, r1, 0.006, lift, 30, 3), m, felt, B.head, (_i, p, _n, s) => {
        s.ao = 1 - 0.3 * smooth(0.13, 0.105, Math.hypot(p.x, p.z + 0.008));
      });
      if (kind === 'captain' || band !== undefined) {
        // lace along the bound edge
        const edge: THREE.Vector3[] = [];
        for (let k = 0; k <= 30; k++) {
          const a = (k / 30) * Math.PI * 2;
          const r = r1(a) + 0.003;
          edge.push(V(Math.cos(a) * r, lift(1, a) + 0.002, Math.sin(a) * r));
        }
        const lace: Paint = band !== undefined ? { color: band, rough: 0.5, sheen: 0.3 } : { color: 0xd8a640, rough: 0.3, metal: 1 };
        f.add(tube(edge, edge.map(() => 0.0045), 3, { caps: false }), m, lace, B.head);
      }
      if (kind === 'captain') {
        // a cockade at the left turn, and a plume curling back over the brim
        f.add(bead(V(0.1, 0.06, 0.1), 0.016, 0.5).rotateY(-0.8), m, { color: band ?? 0x1a1a1a, rough: 0.6 }, B.head);
        const pts: THREE.Vector3[] = [];
        for (let k = 0; k <= 9; k++) {
          const t = k / 9;
          pts.push(V(0.09 - t * 0.16, 0.075 + Math.sin(t * 2.6) * 0.07, 0.07 - t * 0.2));
        }
        f.add(tube(pts, pts.map((_, k) => 0.022 * Math.sin(((k + 0.6) / 10) * Math.PI) + 0.003), 6, { ry: pts.map(() => 0.006) }), m, { color: 0xf2eee6, rough: 0.7, sheen: 0.9 }, B.head);
      }
      break;
    }
    case 'bicorne': {
      // Worn side to side: the brim turned up hard at the front and back into a crescent with points over the ears.
      const m = at(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-0.05, (vary() - 0.5) * 0.06, 0)));
      f.add(crown([[0.106, -0.004], [0.106, 0.045], [0.094, 0.075], [0.055, 0.09], [0, 0.093]], 22), m, felt, B.head);
      const r1 = (a: number) => lobes(a, 2, 0, 0.13, 0.27, 2.6);
      const lift = (t: number, a: number) => {
        const side = (0.5 + 0.5 * Math.cos(2 * a)) ** 2.6;
        return (0.13 - 0.1 * side) * smooth(0.0, 0.9, t) ** 1.3;
      };
      f.add(cockedBrim(0.102, r1, 0.006, lift, 30, 3), m, felt, B.head);
      // a cockade on the front wall
      f.add(bead(V(0, 0.09, 0.135), 0.022, 0.4), m, { color: band ?? 0xb8902a, rough: 0.4, metal: band === undefined ? 1 : 0 }, B.head);
      break;
    }
    default:
      break;
  }
}

const k2 = (a: number) => (a > 0.4 ? 0x1a1a1e : 0xe8e0d8);
