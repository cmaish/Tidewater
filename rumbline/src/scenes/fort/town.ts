import { THREE, Batch, M, fbm2, type Materials } from '../../common';
import { h } from './terrain';

/**
 * Lantern Cove, the little harbour under the fort: a crescent of single-storey houses round the beach (whitewash,
 * ochre and sea-green limewash, pantiled hip roofs, painted shutters, a lit window here and there), a timber jetty
 * out from the east end with bollards and a lamp at its head, and a stone slipway.
 */

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** A small seeded generator (mulberry32). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Town {
  group: THREE.Group;
  pickables: THREE.Object3D[];
  /** Lit windows and doorways (for lamps), chimney tops (for smoke), the jetty head's lamp. */
  windows: THREE.Vector3[];
  chimneys: THREE.Vector3[];
  jettyLamp: THREE.Vector3;
  /** The jetty's line (from the beach to its head) and its deck height. */
  jetty: { a: THREE.Vector3; b: THREE.Vector3; y: number };
  /** Doorsteps, facing out: where townsfolk stand. */
  doors: { p: THREE.Vector3; ry: number }[];
  /** The slipway's centre line (x) and its surface height along z. */
  slipway: { x: number };
  slipwayY(z: number): number;
}

const WASH = [0xf0e8d6, 0xe8d8b0, 0xd8b878, 0xb8d0c0, 0xf2e4c8, 0xe0b890, 0xc8d8d8];
const SHUTTER = [0x2e6a6a, 0x3a5a8a, 0x8a3a2a, 0x4a7a3a, 0x2a4a5a, 0xc89a3a];

export function buildTown(mats: Materials): Town {
  const group = new THREE.Group();
  const pickables: THREE.Object3D[] = [];
  const walls = new Batch();
  const roofs = new Batch();
  const wood = new Batch();
  const paint = new Batch();
  const dark = new Batch();
  const glow = new Batch();
  const stone = new Batch();
  const windows: THREE.Vector3[] = [];
  const chimneys: THREE.Vector3[] = [];
  const doors: { p: THREE.Vector3; ry: number }[] = [];
  const r = rng(77);

  // the houses: along the crescent, set back from the sand, facing the water
  const spots: [number, number, number, number, number][] = [
    // centre x, z, width, depth, wall height
    [3.9, -6.75, 1.6, 1.4, 1.5],
    [5.2, -8.2, 1.9, 1.5, 1.6],
    [7.3, -8.3, 2.0, 1.6, 2.2],
    [8.9, -7.0, 1.7, 1.5, 1.6],
    [9.35, -5.35, 1.0, 1.2, 1.4],
    [9.1, -9.3, 1.2, 1.1, 1.5],
  ];
  const bayC = new THREE.Vector2(6.2, -3.0);
  spots.forEach(([x, sz, w, d, ht], k) => {
    void r;
    const ry = Math.atan2(bayC.x - x, bayC.y - sz) * 0.5;
    // the ground under the footprint: stand the house on its lowest corner, a plinth under it
    let lo = 99;
    let hi = -99;
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]]) {
      const q = new THREE.Vector3((u * w) / 2, 0, (v * d) / 2).applyAxisAngle(V(0, 1, 0), ry);
      const y = h(x + q.x, sz + q.z);
      lo = Math.min(lo, y);
      hi = Math.max(hi, y);
    }
    const base = hi + 0.08;
    const wash = WASH[(k * 3 + 1) % WASH.length];
    const sh = SHUTTER[(k * 5 + 2) % SHUTTER.length];
    const m = (u: number, y: number, v: number, extra = 0) => M(x + Math.cos(ry) * u + Math.sin(ry) * v, y, sz - Math.sin(ry) * u + Math.cos(ry) * v, ry + extra);
    stone.add(new THREE.BoxGeometry(w + 0.12, base - lo + 0.3, d + 0.12).translate(0, -(base - lo + 0.3) / 2, 0), m(0, base, 0), { color: 0xa89878, uv: 0.8 });
    walls.add(new THREE.BoxGeometry(w, ht, d).translate(0, ht / 2, 0), m(0, base, 0), {
      color: wash,
      uv: 0.8,
      shade: (p, n, c) => {
        // limewash wears thin toward the foot and in streaks under the eaves
        const s = fbm2(p.x * 2.3 + p.z * 1.7, p.y * 4, 2, 5 + k);
        c.multiplyScalar(0.92 + s * 0.25 - (1 - Math.min(1, (p.y - base) / 0.5)) * 0.12);
        if (Math.abs(n.y) < 0.5 && s > 0.2) c.lerp(new THREE.Color(0xb8a890), 0.3);
      },
    });
    // a hip roof with deep eaves: a four-sided pyramid stretched to the plan
    const eave = 0.22;
    const rh = 0.7 + w * 0.12;
    const R = (d + eave * 2) / Math.SQRT2;
    const roof = new THREE.CylinderGeometry(0.04, R, rh, 4, 1).rotateY(Math.PI / 4).scale((w + eave * 2) / (d + eave * 2), 1, 1).translate(0, rh / 2, 0);
    roofs.add(roof, m(0, base + ht - 0.02, 0), { color: k % 3 === 0 ? 0xa85838 : k % 3 === 1 ? 0xb8683e : 0x985030, uv: 1.2 });
    // the eaves board
    wood.add(new THREE.BoxGeometry(w + eave * 2, 0.06, d + eave * 2), m(0, base + ht - 0.03, 0), { color: 0x5a4430 });
    // front: a door and one or two windows with shutters folded back; a lit window or two
    const front = d / 2 + 0.01;
    const doorU = (r() - 0.5) * (w - 0.8);
    paint.add(new THREE.BoxGeometry(0.46, 0.98, 0.04).translate(0, 0.49, 0), m(doorU, base, front), { color: sh });
    const lit = k !== 1 && k !== 4;
    if (lit) {
      glow.add(new THREE.PlaneGeometry(0.3, 0.5), m(doorU + (doorU > 0 ? -0.6 : 0.6), base + 0.82, front + 0.005), { color: 0xffffff });
      const wp = m(doorU + (doorU > 0 ? -0.6 : 0.6), base + 0.82, front + 0.35);
      windows.push(new THREE.Vector3().setFromMatrixPosition(wp));
    } else dark.add(new THREE.PlaneGeometry(0.3, 0.5), m(doorU + (doorU > 0 ? -0.6 : 0.6), base + 0.82, front + 0.005), { color: 0x16120e });
    for (const s of [-1, 1]) paint.add(new THREE.BoxGeometry(0.17, 0.52, 0.03), m(doorU + (doorU > 0 ? -0.6 : 0.6) + s * 0.25, base + 0.82, front + 0.03, s * 0.35), { color: sh });
    // a sill and a lintel in stone
    stone.add(new THREE.BoxGeometry(0.4, 0.05, 0.08), m(doorU + (doorU > 0 ? -0.6 : 0.6), base + 0.55, front + 0.02), { color: 0xd8ccb0 });
    stone.add(new THREE.BoxGeometry(0.62, 0.08, 0.06), m(doorU, base + 1.02, front + 0.02), { color: 0xd8ccb0 });
    // a step
    stone.add(new THREE.BoxGeometry(0.6, 0.12, 0.3), m(doorU, base - 0.06, front + 0.15), { color: 0xb8a888 });
    const dp = new THREE.Vector3().setFromMatrixPosition(m(doorU, base, front + 0.5));
    doors.push({ p: dp, ry });
    // a little chimney (a cookhouse) on a few
    if (k === 1 || k === 3 || k === 5) {
      const cu = -w / 2 + 0.3;
      walls.add(new THREE.BoxGeometry(0.28, 0.6, 0.28).translate(0, 0.3, 0), m(cu, base + ht + rh * 0.45, -d / 4), { color: 0xd8ccb8, uv: 0.8 });
      chimneys.push(new THREE.Vector3().setFromMatrixPosition(m(cu, base + ht + rh * 0.45 + 0.65, -d / 4)));
    }
  });

  // the jetty: a deck of planks on two rows of piles, out from the east end of the beach
  const a = V(8.7, 0, -5.2);
  const b = V(8.3, 0, -2.2);
  const deckY = 0.52;
  {
    const len = a.distanceTo(b);
    const dir = b.clone().sub(a).normalize();
    const yaw = Math.atan2(dir.x, dir.z);
    const side = V(dir.z, 0, -dir.x);
    const n = Math.round(len / 0.22);
    for (let i = 0; i < n; i++) {
      const p = a.clone().lerp(b, (i + 0.5) / n);
      wood.add(new THREE.BoxGeometry(0.95, 0.05, 0.2), M(p.x, deckY + Math.sin(i * 7.1) * 0.006, p.z, yaw + Math.sin(i * 3.3) * 0.02), { color: i % 5 === 0 ? 0x8a7458 : 0x9a8264, uv: 2 });
    }
    for (const s of [-1, 1]) {
      // the stringers under the planks
      const p0 = a.clone().addScaledVector(side, s * 0.38);
      const p1 = b.clone().addScaledVector(side, s * 0.38);
      wood.add(new THREE.BoxGeometry(0.1, 0.14, len), M((p0.x + p1.x) / 2, deckY - 0.1, (p0.z + p1.z) / 2, yaw), { color: 0x5a4834 });
      for (let i = 0; i <= Math.ceil(len / 0.9); i++) {
        const p = a.clone().lerp(b, i / Math.ceil(len / 0.9)).addScaledVector(side, s * 0.42);
        const top = deckY + (i % 2 === 0 ? 0.32 : 0.06);
        wood.add(new THREE.CylinderGeometry(0.07, 0.08, top + 1.6, 7).translate(0, (top - 1.6) / 2, 0), M(p.x, 0, p.z, i), {
          color: 0x5a4a38,
          uv: 2,
          shade: (q, _n, c) => {
            // tide-dark and weedy below the high-water line
            if (q.y < 0.25) c.lerp(new THREE.Color(0x2a3a2a), 0.6);
          },
        });
      }
    }
    // bollards at the head
    for (const s of [-1, 1]) {
      const p = b.clone().addScaledVector(dir, -0.25).addScaledVector(side, s * 0.3);
      wood.add(new THREE.CylinderGeometry(0.07, 0.08, 0.3, 8).translate(0, 0.15, 0), M(p.x, deckY + 0.03, p.z), { color: 0x3a2e22 });
    }
  }
  const lampPost = b.clone().addScaledVector(V(0, 0, 0), 0);
  {
    const dir = b.clone().sub(a).normalize();
    const side = V(dir.z, 0, -dir.x);
    const p = b.clone().addScaledVector(side, -0.42).addScaledVector(dir, -0.08);
    wood.add(new THREE.CylinderGeometry(0.045, 0.05, 1.6, 7).translate(0, 0.8, 0), M(p.x, deckY, p.z), { color: 0x4a3a2a });
    wood.add(new THREE.BoxGeometry(0.4, 0.05, 0.05), M(p.x - side.x * 0.15, deckY + 1.55, p.z - side.z * 0.15, Math.atan2(side.x, side.z) + Math.PI / 2), { color: 0x4a3a2a });
    lampPost.copy(p).addScaledVector(side, -0.3).setY(deckY + 1.32);
  }

  // a stone slipway down into the water in the middle of the beach
  const SX = 6.2;
  const SZ0 = -6.6;
  const SZ1 = -3.6;
  const slipwayY = (z: number) => THREE.MathUtils.lerp(h(SX, SZ0) + 0.04, -0.5, (z - SZ0) / (SZ1 - SZ0));
  {
    const len = SZ1 - SZ0;
    const y0 = slipwayY(SZ0);
    const y1 = slipwayY(SZ1);
    const g = new THREE.BoxGeometry(1.3, 0.6, Math.hypot(len, y0 - y1)).translate(0, -0.3, 0);
    stone.add(g, M(SX, (y0 + y1) / 2, (SZ0 + SZ1) / 2, 0, Math.atan2(y0 - y1, len)), {
      color: 0xb8aa8a,
      uv: 0.8,
      shade: (q, _n, c) => {
        if (q.y < 0.1) c.lerp(new THREE.Color(0x4a5a42), 0.55);
      },
    });
  }

  const add = (bt: Batch, m: THREE.Material, cast = true) => {
    if (bt.empty) return;
    const mesh = bt.mesh(m, cast, true);
    group.add(mesh);
    pickables.push(mesh);
  };
  add(walls, mats.surface('plaster', 0xffffff, { roughness: 0.92 }));
  add(roofs, mats.surface('pantiles', 0xffffff, { roughness: 0.75 }));
  add(wood, mats.surface('planks', 0xffffff, { roughness: 0.85 }));
  add(paint, mats.plain(0xffffff, 0.6));
  add(dark, mats.plain(0xffffff, 0.9), false);
  add(stone, mats.surface('ashlar', 0xffffff, { roughness: 0.95 }));
  add(glow, mats.glow(0xffa858, 3.2), false);

  return { group, pickables, windows, chimneys, jettyLamp: lampPost, jetty: { a, b, y: deckY }, doors, slipway: { x: SX }, slipwayY };
}
