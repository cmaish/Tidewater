import { M, RoundedBoxGeometry, THREE, catenary, festoon, lathe, noise3, rng } from '../../common';
import type { Flora } from './flora';
import { shade } from './fx';
import { FLOOR, GROUND, HALL } from './layout';
import { panel, type Atlas } from './paint';
import { beam, rod, type Batches } from './parts';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
type FlowerKind = 'marigold' | 'cockscomb' | 'cloud' | 'statice';

/** Where the extra townsfolk sit (shared with the life builder). */
export const SEATS = {
  /** The old man's bench under the tree: the seat's centre, facing +x. */
  bench: V(-7.25, GROUND + 0.45, 8.75),
  /** The plaza seller's stool and the mat she sells from. */
  stool: V(7.8, GROUND + 0.3, 7.95),
  mat: V(6.95, GROUND, 7.5),
};

/** The roof cat (its tail, the only thing about it that moves). */
export interface Clutter {
  group: THREE.Group;
  update(t: number): void;
}

/**
 * The small things that make the market look used: crates stacked and empty, sacks, a parked bicycle, a platform
 * scale, buckets of ready-made bouquets on the pavement, baskets hung from the frieze, petals and stems underfoot,
 * drains and a manhole, the corner house's awnings, window boxes, gutters and laundry, its roof with a water tank and
 * a cat, a bench under the tree, and a seller's mat in the open plaza. All merged into the scene's batches (the
 * flowers into its instanced flora), so they cost almost no draw calls.
 */
export function buildClutter(B: Batches, F: Flora, atlas: Atlas): Clutter {
  const group = new THREE.Group();
  const r = rng(6061);

  // --- Crates, stacked and lying about ---------------------------------------------------------------------------
  const crate = (x: number, y: number, z: number, ry: number, o: { tint?: number; missing?: number; tilt?: number } = {}) => {
    const tint = new THREE.Color(o.tint ?? 0xa07a52).multiplyScalar(0.85 + r() * 0.25);
    const post = new THREE.Color(0x7a5a3a).multiplyScalar(0.85 + r() * 0.25);
    const m = M(x, y, z, ry, o.tilt ?? 0);
    let slat = 0;
    for (const s of [-1, 1]) {
      for (const yy of [0.06, 0.2]) {
        if (slat++ !== o.missing) B.wood.add(new THREE.BoxGeometry(0.6, 0.06, 0.02).translate(0, yy, s * 0.2), m, { color: tint });
        B.wood.add(new THREE.BoxGeometry(0.02, 0.06, 0.4).translate(s * 0.3, yy, 0), m, { color: tint });
      }
      for (const t of [-1, 1]) B.wood.add(new THREE.BoxGeometry(0.04, 0.28, 0.04).translate(s * 0.28, 0.14, t * 0.18), m, { color: post });
    }
    B.wood.add(new THREE.BoxGeometry(0.58, 0.02, 0.38).translate(0, 0.02, 0), m, { color: tint });
  };
  // by the truck's tail, the empties waiting to go back
  crate(-8.75, GROUND, 2.3, 0.15);
  crate(-8.72, GROUND + 0.29, 2.32, -0.05, { missing: 1 });
  crate(-8.78, GROUND + 0.58, 2.28, 0.25);
  crate(-8.7, GROUND, 2.85, 1.5, { tint: 0x8a6a4a });
  crate(-8.15, GROUND, 2.55, 0.6, { missing: 2 });
  // in the alley between the hall and the house
  for (let k = 0; k < 4; k++) crate(2.75, GROUND + k * 0.29, -8.6, (r() - 0.5) * 0.3, { missing: k === 2 ? 0 : -1 });
  for (let k = 0; k < 3; k++) crate(2.72, GROUND + k * 0.29, -9.1, (r() - 0.5) * 0.3, { tint: 0x9a8060 });
  crate(2.6, GROUND, -7.85, 1.2, { tint: 0x7a6a50, tilt: 0 });
  // two by the papel picado's pole, out of the way
  crate(-9.3, GROUND, 6.9, 0.4);
  crate(-9.32, GROUND + 0.29, 6.9, 0.2, { missing: 3 });

  // --- Sacks: jute, lumpy, tied at the neck ------------------------------------------------------------------------
  const sack = (x: number, z: number, ry: number, s = 1, lying = false) => {
    const g = new THREE.SphereGeometry(0.22, 12, 9);
    const pos = g.attributes.position as THREE.BufferAttribute;
    const q = new THREE.Vector3();
    const seed = r() * 50;
    for (let i = 0; i < pos.count; i++) {
      q.fromBufferAttribute(pos, i);
      q.y = q.y < 0 ? q.y * 0.55 : q.y * 1.35;
      q.multiplyScalar(0.88 + noise3(q.x * 9 + seed, q.y * 9, q.z * 9, 3) * 0.24);
      if (q.y > 0.2) q.x *= 0.6, q.z *= 0.6;
      pos.setXYZ(i, q.x, q.y, q.z);
    }
    g.computeVertexNormals();
    const c = new THREE.Color(0x9a8058).multiplyScalar(0.85 + r() * 0.2);
    const m = lying ? M(x, GROUND + 0.13 * s, z, ry, 0, Math.PI / 2 - 0.2, s) : M(x, GROUND + 0.12 * s, z, ry, 0, 0, s);
    B.cloth.add(g, m, { color: c });
    if (!lying) B.cloth.add(new THREE.CylinderGeometry(0.05, 0.07, 0.12, 7), M(x, GROUND + 0.43 * s, z, ry, 0, 0, s), { color: c.clone().multiplyScalar(0.85) });
  };
  sack(2.45, -2.25, 0.3);
  sack(2.62, -1.88, 1.2, 0.92);
  sack(2.25, -1.7, 2.1, 0.95, true);
  sack(2.4, -7.6, 0.8);
  sack(-8.2, 3.25, 0.4, 0.9);
  sack(-8.55, 3.45, 2.0, 0.95, true);

  // --- A platform scale on the apron by the delivery door, a crate of flowers on it ----------------------------
  {
    const p = V(2.55, GROUND, -2.95);
    const T = new THREE.Matrix4().makeRotationY(-0.35).setPosition(p);
    const at = (m: THREE.Matrix4) => T.clone().multiply(m);
    const P = (x: number, y: number, z: number) => V(x, y, z).applyMatrix4(T);
    B.iron.add(new RoundedBoxGeometry(0.62, 0.1, 0.82, 2, 0.02), at(M(0, 0.05, 0)));
    B.black.add(new THREE.BoxGeometry(0.56, 0.015, 0.76), at(M(0, 0.105, 0)));
    for (const s of [-1, 1]) B.rubber.add(new THREE.CylinderGeometry(0.05, 0.05, 0.04, 10).rotateZ(Math.PI / 2), at(M(s * 0.33, 0.05, -0.36)));
    B.iron.add(new THREE.BoxGeometry(0.07, 1.0, 0.07), at(M(0, 0.6, -0.42)));
    B.iron.add(new THREE.BoxGeometry(0.16, 0.12, 0.12), at(M(0, 1.12, -0.42)));
    beam(B.chrome, P(-0.28, 1.12, -0.42), P(0.32, 1.12, -0.42), 0.03, 0.03);
    B.black.add(new THREE.BoxGeometry(0.06, 0.08, 0.05), at(M(0.14, 1.12, -0.42)));
    B.chrome.add(new THREE.SphereGeometry(0.035, 8, 6), at(M(0.34, 1.12, -0.42)));
    crate(p.x, GROUND + 0.11, p.z + 0.05, -0.2);
    F.heap(V(p.x, GROUND + 0.35, p.z + 0.05), 0.24, 0.16, 0.12, -0.2, 'cockscomb', 1.2);
  }

  // --- Buckets of flowers and ready-made bouquets out on the pavement before the hall -------------------------------
  const kinds: FlowerKind[] = ['marigold', 'cockscomb', 'statice', 'cloud', 'marigold'];
  const wrapped = (base: THREE.Vector3, dir: THREE.Vector3, len: number, kind: FlowerKind, paper: number) => {
    // a cone of paper, the stems down in its point, the heads spilling from its mouth
    const d = dir.clone().normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d);
    const g = new THREE.CylinderGeometry(0.11, 0.02, len, 9, 1, true).translate(0, len / 2, 0);
    const pos = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) if (pos.getY(i) > len * 0.9) pos.setY(i, pos.getY(i) + Math.max(0, pos.getX(i)) * 0.5);
    const m = new THREE.Matrix4().compose(base, q, V(1, 1, 1));
    B.cloth.add(g, m, { color: new THREE.Color(paper).multiplyScalar(0.9 + r() * 0.15) });
    F.bunch(kind, base.clone().addScaledVector(d, len * 0.55), len * 0.45, 0.1, d, kind === 'cloud' ? 4 : 7);
  };
  const KRAFT = 0xc8a676;
  const NEWS = 0xd6d0c0;
  const display = (x0: number, z0: number, cols: number, rows: number) => {
    for (let i = 0; i < cols; i++)
      for (let j = 0; j < rows; j++) {
        const p = V(x0 + i * 0.38 + (r() - 0.5) * 0.05, GROUND + 0.045, z0 + j * 0.4 + (r() - 0.5) * 0.05);
        if (j === 0 && i === cols - 1) {
          // the bucket of bouquets, ready wrapped
          F.add('bucket', M(p.x, p.y, p.z, r() * 6, 0, 0, 1.05), new THREE.Color().setScalar(0.85 + r() * 0.15));
          for (let k = 0; k < 4; k++) {
            const a = (k / 4) * Math.PI * 2 + r();
            wrapped(p.clone().add(V(Math.cos(a) * 0.05, 0.06, Math.sin(a) * 0.05)), V(Math.cos(a) * 0.25, 1, Math.sin(a) * 0.25), 0.42, kinds[(k + i) % kinds.length], k % 2 ? KRAFT : NEWS);
          }
          continue;
        }
        F.bucketOf(kinds[(i * 2 + j + Math.floor(r() * 2)) % kinds.length], p, 1.05 + r() * 0.1, 0.55 + r() * 0.15);
      }
  };
  display(-8.75, 0.0, 4, 2);
  display(-0.3, 0.05, 2, 2);
  B.atlas.add(panel(atlas.slates[1], 0.48), M(-7.2, GROUND + 0.3, 0.88, 0, -0.32));
  B.wood.add(new THREE.BoxGeometry(0.5, 0.03, 0.03), M(-7.2, GROUND + 0.06, 0.95), { color: 0x6b4a2c });
  B.atlas.add(panel(atlas.slates[0], 0.42), M(0.55, GROUND + 0.27, 0.72, -0.3, -0.3));

  // --- Hanging baskets from the frieze, trailing flowers ------------------------------------------------------------
  for (const x of [-8.15, -7.25, 0.3]) {
    const top = V(x, 5.24, HALL.z1 + 0.06);
    const b = V(x, 4.32, HALL.z1 + 0.06);
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2;
      rod(B.black, top, b.clone().add(V(Math.cos(a) * 0.2, 0.24, Math.sin(a) * 0.2)), 0.005, 3);
    }
    F.basket(b, 0.95, r() * 3, new THREE.Color(0.55, 0.42, 0.26));
    F.bunch(r() < 0.5 ? 'cockscomb' : 'marigold', b.clone().add(V(0, 0.08, 0)), 0.14, 0.22, V(0, 1, 0), 12);
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 + r();
      F.bunch(k % 2 ? 'statice' : 'marigold', b.clone().add(V(Math.cos(a) * 0.22, 0.2, Math.sin(a) * 0.22)), 0.25 + r() * 0.25, 0.06, V(Math.cos(a) * 0.35, -1, Math.sin(a) * 0.35), 3);
    }
  }

  // --- Underfoot: dropped heads, petals, stems and leaves --------------------------------------------------------
  const litter = (cx: number, cz: number, rx: number, rz: number, n: number, y = GROUND) => {
    for (let k = 0; k < n; k++) {
      const a = r() * Math.PI * 2;
      const d = Math.sqrt(r());
      const x = cx + Math.cos(a) * d * rx;
      const z = cz + Math.sin(a) * d * rz;
      const pick = r();
      if (pick < 0.55) {
        const kind: FlowerKind = r() < 0.75 ? 'marigold' : r() < 0.6 ? 'cockscomb' : 'statice';
        // mostly loose petals and trodden heads, flattened
        const sc = 0.3 + r() * 0.4;
        F.add(kind, M(x, y + 0.008, z, r() * 6, (r() - 0.5) * 0.4, (r() - 0.5) * 0.4, sc, sc * (0.25 + r() * 0.3), sc), F.flowerColor(kind));
      } else if (pick < 0.85) {
        // a broken stem lying flat
        const len = 0.12 + r() * 0.3;
        const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, r() * 6, 0, 'YXZ'));
        F.add('stem', new THREE.Matrix4().compose(V(x, y + 0.008, z), q, V(0.012, len, 0.012)), new THREE.Color(0.24, 0.38, 0.13).multiplyScalar(0.7 + r() * 0.4));
      } else {
        F.add('leaf', M(x, y + 0.006, z, r() * 6, 0, 0, 0.7 + r() * 0.4, 0.4, 0.7 + r() * 0.4), new THREE.Color(0.2, 0.32, 0.1).multiplyScalar(0.7 + r() * 0.5));
      }
    }
  };
  litter(-4.3, 1.4, 2.6, 0.9, 55);
  litter(-1.6, 1.9, 0.9, 0.6, 25);
  litter(2.55, 1.35, 0.8, 0.7, 18);
  litter(-7.3, 2.6, 1.0, 1.2, 30);
  litter(2.6, -3.3, 0.5, 1.4, 25);
  litter(6.9, 7.5, 1.5, 1.2, 30);
  // and inside, in the aisles
  litter(-1.95, -3.0, 0.5, 2.0, 45, FLOOR);
  litter(-6.15, -4.6, 0.55, 3.6, 55, FLOOR);
  litter(-4.0, -5.05, 1.2, 0.35, 20, FLOOR);

  // --- A broom and a pail left against the hall's corner pier -------------------------------------------------------
  {
    const base = V(1.62, GROUND + 0.04, -0.62);
    const top = V(1.39, GROUND + 1.35, -0.6);
    rod(B.wood, base.clone().add(V(0, 0.32, 0)), top, 0.014, 5, { color: 0x8a6a40 });
    const d = top.clone().sub(base).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(V(0, -1, 0), d.clone().negate());
    B.cloth.add(new THREE.ConeGeometry(0.12, 0.42, 9, 1, true).translate(0, 0.21, 0).scale(1, 1, 0.5), new THREE.Matrix4().compose(base, q, V(1, 1, 1)), { color: 0xb09a60 });
    F.add('bucket', M(1.82, GROUND + 0.045, -0.2, 0.4, 0, 0, 1.1), new THREE.Color(0.62, 0.66, 0.72));
  }

  // --- Drains in the channel, and a manhole --------------------------------------------------------------------
  for (const t of [2.0, -2.9]) {
    const c = V(-0.2 + Math.sin(0.12) * t, GROUND, 5.2 + Math.cos(0.12) * t);
    B.dark.add(new THREE.BoxGeometry(0.34, 0.01, 0.52), M(c.x, GROUND + 0.004, c.z, 0.12));
    for (let k = 0; k < 7; k++) B.black.add(new THREE.BoxGeometry(0.34, 0.02, 0.025), M(c.x, GROUND + 0.01, c.z, 0.12).multiply(M(0, 0, -0.21 + k * 0.07)));
    B.black.add(new THREE.BoxGeometry(0.4, 0.02, 0.58), M(c.x, GROUND + 0.002, c.z, 0.12), { color: 0x2a2a2a });
  }
  {
    const c = V(4.15, GROUND, 8.55);
    B.zinc.add(new THREE.CylinderGeometry(0.38, 0.38, 0.02, 28), M(c.x, GROUND + 0.006, c.z), { color: 0x6a645c });
    B.zinc.add(new THREE.TorusGeometry(0.36, 0.018, 4, 28).rotateX(Math.PI / 2), M(c.x, GROUND + 0.014, c.z), { color: 0x5a5650 });
    for (let k = -3; k <= 3; k++) {
      const L = 2 * Math.sqrt(Math.max(0, 0.33 * 0.33 - (k * 0.09) ** 2));
      B.zinc.add(new THREE.BoxGeometry(L, 0.012, 0.022), M(c.x, GROUND + 0.018, c.z + k * 0.09, 0.6), { color: 0x5a5650 });
    }
  }

  // --- Tin pails stacked by the fountain, where the buckets are filled ---------------------------------------------
  for (let k = 0; k < 3; k++) F.add('bucket', M(3.25 + k * 0.012, GROUND + k * 0.06, 2.45 + k * 0.01, r() * 6, 0.04 * k, 0, 1.12 - k * 0.04), new THREE.Color().setScalar(0.75 + r() * 0.2));
  F.add('bucket', M(3.62, GROUND, 2.3, 0.2, 0, 0, 1.12), new THREE.Color(0.6, 0.66, 0.78));
  F.add('bucket', M(2.95, GROUND + 0.1, 2.85, 0, 0, Math.PI / 2 - 0.08, 1.1), new THREE.Color().setScalar(0.85));

  // --- A cargo tricycle parked out in the plaza, its box heaped with marigolds ---------------------------------------
  trike(B, F, V(-3.1, GROUND, 8.55), 2.5);

  // --- Bollards at the pavement's corners -------------------------------------------------------------------------
  for (const [x, z] of [
    [-9.55, 1.25],
    [1.55, 1.25],
    [2.45, -0.15],
  ]) {
    B.iron.add(lathe([[0, 0], [0.09, 0], [0.09, 0.04], [0.075, 0.06], [0.07, 0.62], [0.085, 0.66], [0.085, 0.7], [0.05, 0.78], [0, 0.8]], 12), M(x, GROUND, z));
  }

  // --- A bicycle left against the lamp post, flowers in its basket --------------------------------------------
  bicycle(B, F, V(2.1, GROUND, 7.6), 0, -0.1, r, wrapped);

  // --- String bulbs out across the plaza, still on ----------------------------------------------------------------
  festoon(V(0.7, GROUND + 3.82, 4.9), V(3.3, 6.0, -6.32), 0.7, B.wire, B.bulbs, 0.45);
  festoon(V(0.7, GROUND + 3.82, 4.9), V(1.9, GROUND + 3.3, 7.4), 0.25, B.wire, B.bulbs, 0.45);

  // --- The corner house: awnings, window boxes, gutters, laundry, the roof ----------------------------------------
  const HZ = -6.4;
  for (const x of [6.5, 8.5]) {
    // a striped canvas awning over each ground-floor window, on iron arms, with a scalloped valance
    const w = 1.5;
    const y0 = GROUND + 2.8;
    const y1 = GROUND + 2.38;
    const out = 0.72;
    const N = 8;
    for (let k = 0; k < N; k++) {
      const xa = x - w / 2 + (k * w) / N;
      const xb = xa + w / N;
      const c = new THREE.Color(k % 2 ? 0xe8e0cc : 0x2f6a58).multiplyScalar(0.92 + r() * 0.1);
      const g = new THREE.BufferGeometry();
      const sag = 0.03;
      const pts = [V(xa, y0, HZ), V(xb, y0, HZ), V(xb, y1 - sag, HZ + out), V(xa, y0, HZ), V(xb, y1 - sag, HZ + out), V(xa, y1 - sag, HZ + out)];
      g.setAttribute('position', new THREE.Float32BufferAttribute(pts.flatMap((p) => [p.x, p.y, p.z]), 3));
      g.computeVertexNormals();
      B.cloth.add(g, null, { color: c });
      // the valance: a scalloped flap
      const v = new THREE.Shape();
      v.moveTo(0, 0);
      v.lineTo(w / N, 0);
      v.lineTo(w / N, -0.1);
      v.absarc(w / N / 2, -0.1, w / N / 2, 0, Math.PI, true);
      B.cloth.add(new THREE.ShapeGeometry(v, 5), M(xa, y1 - sag, HZ + out), { color: c });
    }
    for (const s of [-1, 1]) rod(B.black, V(x + s * (w / 2 - 0.05), GROUND + 2.05, HZ + 0.02), V(x + s * (w / 2 - 0.05), y1 - 0.02, HZ + out - 0.02), 0.01, 4);
    // the window box below, geraniums and trailing green
    const by = GROUND + 1.05;
    const bz = HZ + 0.23;
    B.wood.add(new THREE.BoxGeometry(1.05, 0.2, 0.21), M(x, by, bz), { uv: 3, color: 0x3c6e5a });
    for (const s of [-1, 1]) B.black.add(new THREE.BoxGeometry(0.03, 0.16, 0.16), M(x + s * 0.4, by - 0.17, bz - 0.04));
    for (let k = 0; k < 5; k++) F.bunch(k % 2 ? 'cockscomb' : 'marigold', V(x - 0.42 + k * 0.21, by + 0.06, bz), 0.1, 0.1, V((r() - 0.5) * 0.3, 1, 0.2), 4);
    for (let k = 0; k < 4; k++) F.add('leaf', M(x - 0.4 + k * 0.27, by - 0.06, bz + 0.12, 0, 0.5, 0, 1.2), new THREE.Color(0.18, 0.32, 0.1));
  }
  // by the door: two big pots of agave, a rush-seated chair set out for later, a pail; under the vine, its fallen
  // bracts drifting along the pavement
  const agave = (x: number, z: number, s: number) => {
    B.clay.add(lathe([[0, 0], [0.16, 0], [0.24, 0.3], [0.27, 0.42], [0.23, 0.44], [0, 0.42]], 14), M(x, GROUND + 0.045, z, 0, 0, 0, s), { color: 0x9a4e2e });
    for (let k = 0; k < 13; k++) {
      const a = (k / 13) * Math.PI * 2 + r();
      const lean = 0.35 + (k % 3) * 0.3;
      const g = new THREE.ConeGeometry(0.045, 0.6, 4).translate(0, 0.3, 0).scale(1, 1, 0.35);
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(lean, a, 0, 'YXZ'));
      B.foliage.add(g, new THREE.Matrix4().compose(V(x, GROUND + 0.045 + 0.4 * s, z), q, V(s, s * (0.8 + r() * 0.4), s)), {
        shade: (p, _n, c) => c.setRGB(0.36, 0.5, 0.42).multiplyScalar(0.75 + Math.min(0.5, (p.y - GROUND - 0.4) * 0.8)),
      });
    }
  };
  agave(3.55, HZ + 0.32, 1.0);
  agave(5.22, HZ + 0.3, 0.9);
  {
    const c = V(5.75, GROUND + 0.045, HZ + 0.42);
    const T = M(c.x, c.y, c.z, -0.35);
    for (const [x, z] of [
      [-0.18, -0.18],
      [0.18, -0.18],
      [-0.18, 0.18],
      [0.18, 0.18],
    ])
      B.wood.add(new THREE.CylinderGeometry(0.018, 0.018, z < 0 ? 0.92 : 0.44, 6).translate(0, z < 0 ? 0.46 : 0.22, 0), T.clone().multiply(M(x, 0, z)), { color: 0x2f5a48 });
    B.cloth.add(new THREE.BoxGeometry(0.38, 0.03, 0.38), T.clone().multiply(M(0, 0.45, 0)), { color: 0xb8a070 });
    for (const y of [0.62, 0.78, 0.88]) B.wood.add(new THREE.BoxGeometry(0.38, 0.03, 0.02), T.clone().multiply(M(0, y, -0.18)), { color: 0x2f5a48 });
    B.wood.add(new THREE.BoxGeometry(0.36, 0.015, 0.36), T.clone().multiply(M(0, 0.15, 0)), { color: 0x2f5a48 });
  }
  F.add('bucket', M(6.1, GROUND + 0.045, HZ + 0.3, 0.3, 0, 0, 1.05), new THREE.Color(0.55, 0.62, 0.78));
  for (let k = 0; k < 40; k++) {
    const x = 7.6 + r() * 2.3;
    const z = HZ + 0.15 + r() * (k < 28 ? 0.8 : 2.2);
    F.add('statice', M(x, GROUND + (z < -5.5 ? 0.05 : 0.008), z, r() * 6, Math.PI / 2 + (r() - 0.5), 0, 0.4 + r() * 0.35), new THREE.Color().setHSL(0.9 + r() * 0.05, 0.8, 0.42 + r() * 0.12));
  }
  // fruit boxes stacked at the end of the house
  crate(9.4, GROUND + 0.045, HZ + 0.4, 1.4, { tint: 0x8a6a4a });
  crate(9.38, GROUND + 0.335, HZ + 0.42, 1.55);

  // pots on the balconies
  for (const x of [4.4, 6.5, 8.5])
    for (const dx of [-0.55, 0.5]) {
      const p = V(x + dx, 4.45, HZ + 0.3);
      B.clay.add(lathe([[0, 0], [0.08, 0], [0.11, 0.12], [0.12, 0.18], [0.1, 0.19], [0, 0.19]], 10), M(p.x, p.y, p.z), { color: 0xa65a34 });
      F.bunch(r() < 0.5 ? 'cockscomb' : 'statice', p.clone().add(V(0, 0.15, 0)), 0.12, 0.12, V(0, 1, 0), 6);
    }
  // spouts through the parapet, each with the stain it has run down the wall
  for (const x of [3.9, 6.0, 9.35]) {
    B.zinc.add(new THREE.BoxGeometry(0.1, 0.07, 0.5), M(x, 7.72, HZ + 0.1, 0, -0.12));
    const h = 2.2 + r() * 1.2;
    B.plaster.add(new THREE.BoxGeometry(0.16 + r() * 0.08, h, 0.006), M(x, 7.3 - h / 2, HZ + 0.004), { uv: 0.8, color: 0x9a6660 });
  }
  // a downpipe on the west end
  B.zinc.add(new THREE.CylinderGeometry(0.045, 0.045, 7.4 - GROUND, 8), M(3.13, (7.4 + GROUND) / 2, HZ - 0.25));
  // laundry across the alley, house to hall
  const laundry = (a: THREE.Vector3, b: THREE.Vector3, sag: number, items: [number, number, number, string][]) => {
    const pts = catenary(a, b, sag, 18);
    for (let i = 0; i < pts.length - 1; i++) rod(B.wire, pts[i], pts[i + 1], 0.005, 3);
    for (const [t, w, h, kind] of items) {
      const i = Math.min(pts.length - 2, Math.floor(t * (pts.length - 1)));
      const p = pts[i].clone().lerp(pts[i + 1], t * (pts.length - 1) - i);
      const dir = b.clone().sub(a).setY(0).normalize();
      const ry = Math.atan2(dir.x, dir.z) + Math.PI / 2;
      const col = kind === 'sheet' ? 0xe9e4d8 : kind === 'shirt' ? [0x7a9cc8, 0xd8c890, 0xc8463a][Math.floor(r() * 3)] : kind === 'skirt' ? 0xb0384a : kind === 'towel' ? 0x3a7a8a : 0x5a4a6a;
      const c = new THREE.Color(col).multiplyScalar(0.9 + r() * 0.1);
      const m = M(p.x, p.y - h / 2 - 0.01, p.z, ry + (r() - 0.5) * 0.2, (r() - 0.5) * 0.1);
      if (kind === 'shirt') {
        B.cloth.add(new THREE.PlaneGeometry(w, h * 0.8).translate(0, -h * 0.1, 0), m, { color: c });
        B.cloth.add(new THREE.PlaneGeometry(w * 1.7, h * 0.25).translate(0, h * 0.37, 0), m, { color: c });
      } else if (kind === 'skirt') {
        const g = new THREE.CylinderGeometry(w * 0.3, w * 0.55, h, 8, 1, true).scale(1, 1, 0.25);
        B.cloth.add(g, m, { color: c });
      } else {
        const g = new THREE.PlaneGeometry(w, h, 4, 1);
        const pp = g.attributes.position as THREE.BufferAttribute;
        for (let k = 0; k < pp.count; k++) pp.setZ(k, Math.sin(pp.getX(k) * 9 + r()) * 0.02);
        g.computeVertexNormals();
        B.cloth.add(g, m, { color: c });
        if (kind === 'towel') B.cloth.add(new THREE.PlaneGeometry(w, 0.05).translate(0, -h * 0.3, 0.003), m, { color: 0xe8e0d0 });
      }
      for (const s of [-1, 1]) B.wood.add(new THREE.BoxGeometry(0.015, 0.05, 0.02), M(p.x, p.y - 0.01, p.z, ry).multiply(M(s * w * 0.4, 0, 0)), { color: 0xc8b088 });
    }
  };
  laundry(V(1.25, 5.5, -8.95), V(3.18, 5.75, -8.35), 0.22, [
    [0.18, 0.34, 0.42, 'shirt'],
    [0.42, 0.62, 0.78, 'sheet'],
    [0.68, 0.3, 0.42, 'skirt'],
    [0.86, 0.26, 0.22, 'sock'],
  ]);
  laundry(V(1.38, 4.55, -9.2), V(3.18, 4.7, -9.3), 0.16, [
    [0.25, 0.4, 0.55, 'towel'],
    [0.55, 0.36, 0.44, 'shirt'],
    [0.8, 0.44, 0.6, 'towel'],
  ]);
  // the roof: a water tank on its stand, the stair's hutch, vent pipes, more washing, and the cat
  const RY = 8.025;
  B.brick.add(new THREE.BoxGeometry(0.95, 0.3, 0.95), M(8.7, RY + 0.15, -8.95), { uv: 2.6 });
  B.black.add(new THREE.CylinderGeometry(0.42, 0.42, 0.82, 20), M(8.7, RY + 0.71, -8.95), { color: 0x2a2c2e });
  B.black.add(new THREE.CylinderGeometry(0.28, 0.3, 0.06, 18), M(8.7, RY + 1.15, -8.95), { color: 0x3a3c3e });
  for (const k of [0.2, 0.62]) B.black.add(new THREE.TorusGeometry(0.42, 0.012, 4, 24).rotateX(Math.PI / 2), M(8.7, RY + 0.3 + k, -8.95));
  rod(B.zinc, V(8.3, RY + 0.4, -8.95), V(7.6, RY + 0.06, -8.95), 0.02, 5);
  B.plaster.add(new THREE.BoxGeometry(1.25, 1.15, 1.35), M(4.05, RY + 0.575, -8.95), { uv: 0.8, color: 0xd09088 });
  B.stone.add(new THREE.BoxGeometry(1.35, 0.08, 1.45), M(4.05, RY + 1.17, -8.95), { uv: 1.6, color: 0xe8dcc8 });
  B.wood.add(new THREE.BoxGeometry(0.62, 0.95, 0.04), M(4.2, RY + 0.48, -8.26), { uv: 2.4, color: 0x5a3422 });
  for (const [x, z] of [
    [6.1, -9.35],
    [7.15, -9.45],
  ]) {
    B.zinc.add(new THREE.CylinderGeometry(0.05, 0.05, 0.55, 8), M(x, RY + 0.27, z));
    B.zinc.add(new THREE.ConeGeometry(0.11, 0.1, 8), M(x, RY + 0.6, z));
  }
  for (const x of [5.3, 8.0]) rod(B.wood, V(x, RY, -7.7), V(x, RY + 1.3, -7.7), 0.025, 5, { color: 0x6a5038 });
  laundry(V(5.3, RY + 1.27, -7.7), V(8.0, RY + 1.27, -7.7), 0.12, [
    [0.2, 0.7, 0.85, 'sheet'],
    [0.47, 0.36, 0.46, 'shirt'],
    [0.72, 0.62, 0.8, 'sheet'],
  ]);
  // the cat, sitting at the roof's edge over the plaza, its tail laid along the parapet behind it
  const catAt = V(7.25, RY, HZ - 0.13);
  const catRy = Math.PI / 2 - 0.55;
  const catCol = 0x3c3732;
  const catBody = (g: THREE.BufferGeometry, m: THREE.Matrix4, c = catCol) => B.clay.add(g, M(catAt.x, catAt.y, catAt.z, catRy).multiply(m), { color: c });
  catBody(new THREE.SphereGeometry(0.09, 12, 9), M(0, 0.1, 0, 0, -0.25, 0, 0.9, 1.25, 1.1));
  catBody(new THREE.SphereGeometry(0.07, 10, 8), M(0, 0.05, -0.04, 0, 0, 0, 1.2, 0.7, 1.3));
  catBody(new THREE.SphereGeometry(0.058, 12, 9), M(0, 0.25, 0.04, 0, 0, 0, 1, 0.92, 0.95));
  for (const s of [-1, 1]) {
    catBody(new THREE.ConeGeometry(0.022, 0.05, 4), M(s * 0.034, 0.3, 0.035, 0, 0, s * -0.3));
    catBody(new THREE.SphereGeometry(0.009, 6, 4), M(s * 0.022, 0.26, 0.09), 0xb0a040);
    catBody(new THREE.CylinderGeometry(0.016, 0.014, 0.12, 6), M(s * 0.03, 0.05, 0.06, 0, 0.1));
  }
  catBody(new THREE.SphereGeometry(0.03, 8, 6), M(0, 0.235, 0.085, 0, 0, 0, 1.1, 0.8, 0.8), 0x4a4440);
  const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.009, 0.3, 6).translate(0, 0.15, 0).rotateX(Math.PI / 2), shade(new THREE.MeshStandardMaterial({ color: catCol, roughness: 0.85 }), { key: 'cat' }));
  const rearRy = catRy + Math.PI;
  tail.position.copy(catAt).add(V(Math.sin(rearRy) * 0.08, 0.025, Math.cos(rearRy) * 0.08));
  tail.castShadow = true;
  group.add(tail);

  // --- A bench under the tree --------------------------------------------------------------------------------------
  {
    const c = SEATS.bench;
    const L = 1.55;
    for (let k = 0; k < 3; k++) B.wood.add(new THREE.BoxGeometry(0.11, 0.035, L), M(c.x - 0.14 + k * 0.13, c.y - 0.02, c.z), { uv: 3, color: new THREE.Color(0x8a6a48).multiplyScalar(0.85 + r() * 0.2) });
    for (let k = 0; k < 2; k++) B.wood.add(new THREE.BoxGeometry(0.03, 0.1, L), M(c.x - 0.24 - k * 0.02, c.y + 0.22 + k * 0.17, c.z, 0, 0, -0.18), { uv: 3, color: 0x7a5a3a });
    for (const s of [-1, 1]) {
      const z = c.z + s * (L / 2 - 0.12);
      beam(B.black, V(c.x + 0.16, GROUND, z), V(c.x + 0.12, c.y - 0.04, z), 0.04, 0.03);
      beam(B.black, V(c.x - 0.2, GROUND, z), V(c.x - 0.18, c.y - 0.04, z), 0.04, 0.03);
      beam(B.black, V(c.x - 0.2, c.y - 0.04, z), V(c.x - 0.3, c.y + 0.5, z), 0.035, 0.03);
      beam(B.black, V(c.x + 0.14, c.y + 0.2, z), V(c.x - 0.22, c.y + 0.24, z), 0.035, 0.03);
      beam(B.black, V(c.x + 0.14, c.y + 0.2, z), V(c.x + 0.14, c.y - 0.04, z), 0.03, 0.03);
    }
  }

  // --- The plaza seller's pitch: a woven mat, bunches laid out in rows, buckets, a low stool, a parasol ------------
  {
    const c = SEATS.mat;
    const ry = -0.45;
    const T = new THREE.Matrix4().makeRotationY(ry).setPosition(c);
    const P = (x: number, y: number, z: number) => V(x, y, z).applyMatrix4(T);
    const mat = new THREE.PlaneGeometry(1.7, 1.15, 8, 6).rotateX(-Math.PI / 2);
    B.cloth.add(mat, T.clone().multiply(M(0, 0.008, 0)), {
      shade: (p, _n, col) => {
        const q = p.clone().applyMatrix4(T.clone().invert());
        const weave = Math.floor((q.x + 2) * 7) % 2 ^ Math.floor((q.z + 2) * 7) % 2;
        col.set(0xc0a066).multiplyScalar(0.85 + weave * 0.1);
        if (Math.abs(q.x) > 0.75 || Math.abs(q.z) > 0.5) col.multiplyScalar(0.75);
      },
    });
    const dirLay = V(0, 0.08, 1).applyAxisAngle(V(0, 1, 0), ry);
    const rows: FlowerKind[] = ['marigold', 'cockscomb', 'marigold', 'statice', 'marigold'];
    rows.forEach((kind, i) => {
      for (let j = 0; j < 2; j++) F.lying(kind, P(-0.65 + i * 0.32, 0.07, -0.2 + j * 0.42), dirLay, 0.38, 0.12);
    });
    wrapped(P(0.7, 0.06, 0.35), V(0.2, 0.15, 1).applyAxisAngle(V(0, 1, 0), ry), 0.4, 'cloud', NEWS);
    wrapped(P(0.55, 0.06, 0.45), V(-0.1, 0.15, 1).applyAxisAngle(V(0, 1, 0), ry), 0.42, 'marigold', KRAFT);
    for (const [x, z, kind] of [
      [-0.95, -0.45, 'marigold'],
      [-0.95, 0.0, 'cockscomb'],
      [-0.6, -0.75, 'cloud'],
      [0.95, -0.55, 'marigold'],
    ] as [number, number, FlowerKind][])
      F.bucketOf(kind, P(x, 0, z), 1.1, 0.6);
    F.basket(P(0.25, 0.01, -0.82), 1.05, 0.3);
    F.heap(P(0.25, 0.03, -0.82), 0.16, 0.16, 0.14, 0, 'marigold', 1.1);
    B.atlas.add(panel(atlas.slates[0], 0.4), T.clone().multiply(M(-0.35, 0.2, 0.68, 0, -0.35)));
    // the stool
    const s = SEATS.stool;
    B.wood.add(new THREE.CylinderGeometry(0.17, 0.17, 0.04, 12), M(s.x, s.y - 0.02, s.z), { color: 0x8a6440 });
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2 + 0.3;
      rod(B.wood, V(s.x + Math.cos(a) * 0.1, s.y - 0.03, s.z + Math.sin(a) * 0.1), V(s.x + Math.cos(a) * 0.16, GROUND, s.z + Math.sin(a) * 0.16), 0.016, 4, { color: 0x6a4a30 });
    }
    // the parasol: patched, faded, tipped toward the sun
    const pole0 = V(8.3, GROUND, 8.45);
    const tilt = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.12, 0, -0.28));
    const up = V(0, 1, 0).applyQuaternion(tilt);
    const hub = pole0.clone().addScaledVector(up, 2.25);
    rod(B.black, pole0, hub.clone().addScaledVector(up, 0.1), 0.022, 6);
    B.stone.add(new THREE.CylinderGeometry(0.16, 0.18, 0.12, 10), M(pole0.x, GROUND + 0.06, pole0.z), { uv: 2 });
    const can = new THREE.ConeGeometry(1.05, 0.34, 10, 1, true).toNonIndexed();
    const pos = can.attributes.position as THREE.BufferAttribute;
    const segCol = [0x3a6a9a, 0xe6dccb, 0x3a6a9a, 0xe6dccb, 0xc8a040, 0xe6dccb, 0x3a6a9a, 0xe6dccb, 0x3a6a9a, 0xd8c8b0];
    for (let i = 0; i < pos.count; i += 3) {
      const cxv = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3;
      const czv = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3;
      const seg = Math.floor(((Math.atan2(czv, cxv) + Math.PI) / (Math.PI * 2)) * 10) % 10;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([0, 1, 2].flatMap((j) => [pos.getX(i + j), pos.getY(i + j), pos.getZ(i + j)]), 3));
      g.computeVertexNormals();
      B.cloth.add(g, new THREE.Matrix4().compose(hub.clone().addScaledVector(up, -0.12), tilt, V(1, 1, 1)), { color: new THREE.Color(segCol[seg]).multiplyScalar(0.85 + r() * 0.12) });
    }
  }

  return {
    group,
    update(t: number) {
      // the cat's tail: hangs still, then a lazy flick
      const c = t % 7.3;
      const flick = c < 1.6 ? Math.sin((c / 1.6) * Math.PI * 2) * Math.sin((c / 1.6) * Math.PI) : 0;
      tail.rotation.set(-0.08 - Math.max(0, flick) * 0.25, rearRy + 0.6 + flick * 0.5 + Math.sin(t * 0.4) * 0.08, 0);
    },
  };
}

/** A tall upright bicycle (frame along +x, leaning by `lean` about its length), a basket of flowers up front. */
function bicycle(B: Batches, F: Flora, base: THREE.Vector3, ry: number, lean: number, r: () => number, wrapped: (b: THREE.Vector3, d: THREE.Vector3, len: number, k: FlowerKind, paper: number) => void): void {
  const T = new THREE.Matrix4().makeRotationY(ry).multiply(new THREE.Matrix4().makeRotationX(lean)).setPosition(base);
  const at = (m: THREE.Matrix4) => T.clone().multiply(m);
  const P = (x: number, y: number, z: number) => V(x, y, z).applyMatrix4(T);
  const R = 0.34;
  const frame = { color: 0x7a2424 };
  for (const x of [-0.54, 0.54]) {
    B.rubber.add(new THREE.TorusGeometry(R, 0.022, 6, 32), at(M(x, R, 0)));
    B.chrome.add(new THREE.TorusGeometry(R - 0.03, 0.009, 4, 32), at(M(x, R, 0)));
    B.chrome.add(new THREE.CylinderGeometry(0.025, 0.025, 0.09, 8).rotateX(Math.PI / 2), at(M(x, R, 0)));
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * Math.PI * 2;
      rod(B.chrome, P(x, R, (k % 2 ? 1 : -1) * 0.03), P(x + Math.cos(a) * (R - 0.03), R + Math.sin(a) * (R - 0.03), 0), 0.0022, 3);
    }
    // mudguard
    B.paint.add(new THREE.TorusGeometry(R + 0.04, 0.03, 4, 16, Math.PI * 0.7).scale(1, 1, 0.6), at(M(x, R, 0, 0, 0, x > 0 ? Math.PI * 0.12 : Math.PI * 0.18)), { color: 0x2a2a2a });
  }
  const rear = V(-0.54, R, 0);
  const front = V(0.54, R, 0);
  const bb = V(-0.04, 0.3, 0);
  const seat = V(-0.2, 0.82, 0);
  const headTop = V(0.36, 0.86, 0);
  const headBot = V(0.4, 0.7, 0);
  const tube = (a: THREE.Vector3, b: THREE.Vector3, rr = 0.016, dz = 0) => rod(B.paint, P(a.x, a.y, a.z + dz), P(b.x, b.y, b.z + dz), rr, 6, frame);
  tube(seat, bb);
  tube(bb, headBot);
  tube(seat.clone().add(V(0.02, -0.02, 0)), headTop);
  for (const s of [-1, 1]) {
    tube(bb, rear, 0.011, s * 0.04);
    tube(seat, rear, 0.01, s * 0.035);
    tube(headBot, front, 0.012, s * 0.04);
  }
  tube(headBot, headTop, 0.022);
  // bars, saddle, crank
  rod(B.chrome, P(0.36, 0.86, 0), P(0.34, 1.0, 0), 0.012, 5);
  const bar = [V(0.22, 1.02, -0.26), V(0.32, 1.0, -0.2), V(0.34, 1.0, 0), V(0.32, 1.0, 0.2), V(0.22, 1.02, 0.26)];
  for (let i = 0; i < bar.length - 1; i++) rod(B.chrome, P(bar[i].x, bar[i].y, bar[i].z), P(bar[i + 1].x, bar[i + 1].y, bar[i + 1].z), 0.011, 5);
  for (const s of [-1, 1]) rod(B.rubber, P(0.22, 1.02, s * 0.26), P(0.16, 1.03, s * 0.3), 0.016, 6);
  rod(B.chrome, P(seat.x, seat.y, 0), P(seat.x - 0.02, 0.9, 0), 0.011, 5);
  B.rubber.add(new RoundedBoxGeometry(0.24, 0.05, 0.15, 2, 0.02), at(M(-0.23, 0.93, 0)), { color: 0x4a2e1c });
  B.chrome.add(new THREE.TorusGeometry(0.085, 0.01, 4, 20), at(M(bb.x, bb.y, 0.05)));
  for (const s of [-1, 1]) {
    const pdl = P(bb.x + s * 0.12, bb.y - s * 0.1, s * 0.07);
    rod(B.black, P(bb.x, bb.y, s * 0.06), pdl, 0.009, 4);
    B.rubber.add(new THREE.BoxGeometry(0.08, 0.02, 0.06), at(M(bb.x + s * 0.12, bb.y - s * 0.1, s * 0.11)));
  }
  // the rear rack, a crate of bunches strapped on it
  for (const s of [-1, 1]) rod(B.black, P(-0.2, 0.74, s * 0.06), P(-0.72, 0.74, s * 0.06), 0.008, 4);
  for (const s of [-1, 1]) rod(B.black, P(-0.66, 0.74, s * 0.06), P(-0.54, R, s * 0.05), 0.007, 4);
  // the front basket on its bracket, full
  const bk = P(0.6, 0.86, 0);
  rod(B.black, P(0.38, 0.86, 0), bk, 0.008, 4);
  F.basket(bk.clone().add(V(0, -0.08, 0)), 0.92, r() * 3, new THREE.Color(0.7, 0.55, 0.34));
  F.bunch('marigold', bk.clone().add(V(0, 0.06, 0)), 0.08, 0.17, V(0, 1, 0), 14);
  wrapped(bk.clone().add(V(-0.05, 0.02, 0.05)), V(-0.4, 1, 0.3), 0.42, 'cloud', 0xd6d0c0);
  wrapped(bk.clone().add(V(0.05, 0.02, -0.05)), V(0.3, 1, -0.4), 0.4, 'cockscomb', 0xc8a676);
}

/** A cargo tricycle: two wheels under a wooden box in front, one behind under the saddle. Faces +z by `ry`. */
function trike(B: Batches, F: Flora, base: THREE.Vector3, ry: number): void {
  const T = new THREE.Matrix4().makeRotationY(ry).setPosition(base);
  const at = (m: THREE.Matrix4) => T.clone().multiply(m);
  const P = (x: number, y: number, z: number) => V(x, y, z).applyMatrix4(T);
  const R = 0.27;
  const wheel = (x: number, z: number, rr: number) => {
    B.rubber.add(new THREE.TorusGeometry(rr, 0.022, 6, 28).rotateY(Math.PI / 2), at(M(x, rr, z)));
    B.chrome.add(new THREE.TorusGeometry(rr - 0.028, 0.008, 4, 28).rotateY(Math.PI / 2), at(M(x, rr, z)));
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      rod(B.chrome, P(x + (k % 2 ? 0.025 : -0.025), rr, z), P(x, rr + Math.sin(a) * (rr - 0.028), z + Math.cos(a) * (rr - 0.028)), 0.002, 3);
    }
  };
  wheel(-0.4, 0.55, R);
  wheel(0.4, 0.55, R);
  wheel(0, -0.62, 0.32);
  rod(B.black, P(-0.45, R, 0.55), P(0.45, R, 0.55), 0.018, 6);
  // the box: planks, painted, a name in chalk long since rubbed off
  const box = 0x2f6f8f;
  B.wood.add(new THREE.BoxGeometry(0.95, 0.03, 0.68), at(M(0, 0.48, 0.55)), { uv: 2.4, color: 0x8a6a48 });
  for (const s of [-1, 1]) {
    B.wood.add(new THREE.BoxGeometry(0.03, 0.36, 0.68), at(M(s * 0.475, 0.66, 0.55)), { uv: 2.4, color: box });
    B.wood.add(new THREE.BoxGeometry(0.95, 0.36, 0.03), at(M(0, 0.66, 0.55 + s * 0.34)), { uv: 2.4, color: box });
  }
  F.heap(P(0, 0.62, 0.55), 0.4, 0.28, 0.2, ry, 'marigold', 1.0);
  F.bucketOf('cockscomb', P(0.28, 0.5, 0.7), 0.95, 0.5);
  // the frame back to the saddle and the rear wheel
  const tube = (a: THREE.Vector3, b: THREE.Vector3, rr = 0.017) => rod(B.paint, P(a.x, a.y, a.z), P(b.x, b.y, b.z), rr, 6, { color: 0x2a2a2a });
  tube(V(0, 0.48, 0.2), V(0, 0.35, -0.1));
  tube(V(0, 0.35, -0.1), V(0, 0.82, -0.32));
  tube(V(0, 0.35, -0.1), V(0, 0.32, -0.62));
  tube(V(0, 0.82, -0.32), V(0, 0.32, -0.62), 0.012);
  tube(V(0, 0.48, 0.21), V(0, 0.95, 0.08), 0.02);
  rod(B.chrome, P(-0.26, 0.98, 0.04), P(0.26, 0.98, 0.04), 0.011, 5);
  for (const s of [-1, 1]) rod(B.rubber, P(s * 0.26, 0.98, 0.04), P(s * 0.33, 0.98, 0.02), 0.016, 6);
  B.rubber.add(new RoundedBoxGeometry(0.15, 0.05, 0.25, 2, 0.02), at(M(0, 0.9, -0.35)), { color: 0x3a2418 });
  B.chrome.add(new THREE.TorusGeometry(0.08, 0.01, 4, 18).rotateY(Math.PI / 2), at(M(0.05, 0.35, -0.1)));
}
