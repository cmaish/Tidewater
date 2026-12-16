import { M, THREE, noise3, rng } from '../../common';
import { shade } from './fx';
import { GROUND, HALL, SPOT } from './layout';
import type { Batches } from './parts';

const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** A soft blob: 1 inside radius r of (cx, cz), falling to 0 by r + soft (stretched by sx along x). */
const blob = (x: number, z: number, cx: number, cz: number, r: number, soft: number, sx = 1) => 1 - smooth(r, r + soft, Math.hypot((x - cx) / sx, z - cz));

/**
 * How wet the cobbles are: sluiced down before the hall's front and round the stalls' buckets, splashed round the
 * fountain, a trail where the sweeper has been, the gutter by the drain. Ragged at the edges, drying in the sun.
 */
export function wetAt(x: number, z: number): number {
  let w = 0;
  // before the hall: the pavement and the setts below it, washed with buckets
  w = Math.max(w, blob(x, z, -3.2, 1.75, 1.6, 1.6, 2.4));
  w = Math.max(w, blob(x, z, 0.2, 1.1, 0.7, 1.0, 1.6));
  // round the fountain, more on the side away from the sun
  const fd = Math.hypot(x - SPOT.fountain.x, z - SPOT.fountain.z);
  w = Math.max(w, (1 - smooth(1.55, 2.6, fd)) * (0.75 + 0.25 * Math.sign(SPOT.fountain.x - x)));
  // the atole stand's spills
  w = Math.max(w, blob(x, z, SPOT.atole.x - 0.2, SPOT.atole.z + 0.6, 0.35, 0.7) * 0.8);
  // a trail of drips from the fountain toward the hall (the buckets were filled there)
  for (let k = 0; k <= 8; k++) {
    const t = k / 8;
    const cx = SPOT.fountain.x + (-2.2 - SPOT.fountain.x) * t;
    const cz = SPOT.fountain.z + (1.6 - SPOT.fountain.z) * t + Math.sin(t * 7) * 0.25;
    w = Math.max(w, blob(x, z, cx, cz, 0.12, 0.35) * 0.7);
  }
  // the drain channel and the gutter along the house
  const along = Math.abs((x + 0.2) * Math.cos(0.12) - (z - 5.2) * Math.sin(0.12));
  w = Math.max(w, (1 - smooth(0.12, 0.55, along)) * 0.7 * smooth(-0.5, 2.0, z));
  w = Math.max(w, blob(x, z, 6.5, -4.9, 0.6, 0.9, 4.2) * 0.75);
  // the delivery door's apron, hosed down
  w = Math.max(w, blob(x, z, 2.7, -3.4, 0.4, 0.8, 1.3) * 0.85);
  // ragged edges
  const n = noise3(x * 1.7, 2.3, z * 1.7, 11) * 0.65 + noise3(x * 5.1, 7.7, z * 5.1, 12) * 0.35;
  return smooth(0.32, 0.62, w * (0.7 + 0.6 * n));
}

/** Puddles sit in the wettest, lowest places: where the setts have sunk. (centre x, z, radius, stretch, turn) */
const PUDDLES: [number, number, number, number, number][] = [
  [-4.6, 1.85, 0.55, 2.1, 0.15],
  [-2.3, 2.35, 0.32, 1.5, -0.4],
  [-1.15, 1.35, 0.22, 1.3, 0.8],
  [-3.6, 1.2, 0.18, 1.8, 0.05],
  [0.35, 1.45, 0.26, 1.4, 0.3],
  [2.95, 2.55, 0.3, 1.6, 1.1],
  [3.2, 4.65, 0.4, 1.4, 0.6],
  [6.3, 2.35, 0.24, 1.3, -0.2],
  [2.2, 1.6, 0.14, 1.2, 0.0],
  [-0.05, 6.4, 0.2, 2.6, 1.45],
  [0.3, 8.9, 0.18, 2.0, 1.45],
  [6.1, -4.95, 0.3, 2.4, 0.05],
  [2.75, -3.1, 0.28, 1.5, 0.4],
];

/**
 * The plaza's paving: the setts' top as a fine grid so it can carry its colour: relaid patches of greyer stone,
 * the polished path the carts and feet have worn from the hall's mouth to the fountain, grime toward the walls, and
 * the water the sellers have sluiced over it (darker, warmer). Then the puddles themselves, mirror-dark.
 */
export function buildGround(B: Batches): THREE.Mesh {
  const N = 96;
  const top = new THREE.PlaneGeometry(20, 20, N, N).rotateX(-Math.PI / 2);
  const basalt = new THREE.Color(0.74, 0.77, 0.83);
  const sand = new THREE.Color(1.06, 0.93, 0.8);
  const wetTone = new THREE.Color(0.42, 0.38, 0.34);
  const worn = new THREE.Color(1.1, 1.05, 0.98);
  const grime = new THREE.Color(0.62, 0.58, 0.52);
  const moss = new THREE.Color(0.52, 0.58, 0.4);
  B.setts.add(top, M(0, GROUND, 0), {
    uv: 1.25,
    shade: (p, _n, c) => {
      const x = p.x;
      const z = p.z;
      const k = noise3(x * 0.35, 0, z * 0.35, 3);
      c.setRGB(0.86 + k * 0.28, 0.85 + k * 0.24, 0.84 + k * 0.2);
      // patches relaid with other stone
      const k2 = noise3(x * 0.9, 5, z * 0.9, 7);
      if (k2 > 0.58) c.lerp(basalt, Math.min(1, (k2 - 0.58) * 4.0));
      if (k2 < 0.34) c.lerp(sand, Math.min(1, (0.34 - k2) * 3.5));
      // per-sett speckle at the grid's scale
      c.multiplyScalar(0.9 + noise3(x * 6.3, 1, z * 6.3, 2) * 0.2);
      // the worn way: hall mouth → fountain → the house's corner
      const dPath = Math.min(segDist(x, z, -4.0, 0.9, SPOT.fountain.x - 1.2, SPOT.fountain.z - 0.6), segDist(x, z, SPOT.fountain.x, SPOT.fountain.z - 1.4, 7.0, -4.6), segDist(x, z, -6.6, 0.9, -6.9, 9.5));
      c.lerp(worn, (1 - smooth(0.4, 1.6, dPath)) * 0.45);
      // grime toward the walls and the plinth's edge, where nobody walks
      const dWall = Math.min(Math.abs(x - (HALL.x1 + 1.3)) + (z > -0.2 ? 9 : 0), Math.abs(z - -5.45) + (x < 3.0 ? 9 : 0), 10 - Math.abs(x), 10 - Math.abs(z));
      c.lerp(grime, (1 - smooth(0.0, 0.9, dWall)) * 0.5);
      // moss and weeds in the joints out at the edges, where nobody treads
      const edge = Math.min(10 - Math.abs(x), 10 - Math.abs(z));
      c.lerp(moss, (1 - smooth(0.05, 0.6, edge)) * (0.25 + 0.35 * noise3(x * 2.1, 9, z * 2.1, 4)));
      // wet
      const w = wetAt(x, z);
      c.lerp(wetTone.clone().multiply(c), w);
    },
  });

  // Puddles: ragged outlines, the edges a little lifted so they meet the setts cleanly.
  const parts: THREE.BufferGeometry[] = [];
  const r = rng(4242);
  for (const [cx, cz, rad, sx, ry] of PUDDLES) {
    const seg = 28;
    const shape = new THREE.Shape();
    const seed = r() * 100;
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      const k = 0.72 + noise3(Math.cos(a) * 1.3 + seed, Math.sin(a) * 1.3, seed, 5) * 0.5 + Math.sin(a * 3 + seed) * 0.06;
      const px = Math.cos(a) * rad * sx * k;
      const pz = Math.sin(a) * rad * k;
      if (i === 0) shape.moveTo(px, pz);
      else shape.lineTo(px, pz);
    }
    const g = new THREE.ShapeGeometry(shape, 1).rotateX(-Math.PI / 2);
    g.rotateY(ry);
    g.translate(cx, GROUND + 0.006, cz);
    parts.push(g.toNonIndexed());
  }
  const merged = mergeFlat(parts);
  // thin water over the stone: the setts show through, darkened, under a mirror sheen
  const mat = shade(new THREE.MeshStandardMaterial({ color: 0x5c5046, roughness: 0.07, metalness: 0, envMapIntensity: 2.4, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), { key: 'puddle' });
  const mesh = new THREE.Mesh(merged, mat);
  mesh.receiveShadow = true;
  mesh.name = 'puddles';
  return mesh;
}

function segDist(x: number, z: number, ax: number, az: number, bx: number, bz: number): number {
  const dx = bx - ax;
  const dz = bz - az;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(x - (ax + dx * t), z - (az + dz * t));
}

function mergeFlat(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let n = 0;
  for (const p of parts) n += p.attributes.position.count;
  const pos = new Float32Array(n * 3);
  let o = 0;
  for (const p of parts) {
    pos.set(p.attributes.position.array as Float32Array, o);
    o += p.attributes.position.count * 3;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const nor = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) nor[i * 3 + 1] = 1;
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.computeBoundingSphere();
  return g;
}
