import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Materials } from '../materials';
import { plateTexture, strataTexture, walnutTexture } from '../textures';

/**
 * Every scene sits on the same display: a dark table, a lacquered walnut plinth with a brass plate, and the model
 * block on top, whose cut faces show layered earth up to the terrain along each edge.
 */
export interface PlinthOptions {
  /** Half the model block's width (the block is square, centred on the origin). */
  half?: number;
  /** Bottom of the model block (top of the walnut). */
  bottom?: number;
  /** Bottom of the walnut plinth (the table's surface). */
  plinthBottom?: number;
  /** Half the walnut's width: a little proud of the block. */
  plinthHalf?: number;
  /** The plate's engraving. */
  title: string;
  sub: string;
  /**
   * Height of the terrain along the block's edges; the cut faces rise to it. Leave out to build no cut faces
   * (the scene makes its own, as the harbour does where water meets the edge).
   */
  edge?: (x: number, z: number) => number;
  /** Faces to leave open (where the scene puts something else at the edge, like water). */
  skip?: ('n' | 's' | 'e' | 'w')[];
  /** Tint of the strata (multiplies the painted earth). */
  strataTint?: THREE.ColorRepresentation;
}

export interface Plinth {
  group: THREE.Group;
  pickables: THREE.Object3D[];
}

export function buildPlinth(mats: Materials, o: PlinthOptions): Plinth {
  const half = o.half ?? 10;
  const bottom = o.bottom ?? -3.2;
  const pBottom = o.plinthBottom ?? -4.05;
  const pHalf = o.plinthHalf ?? half + 0.55;
  const group = new THREE.Group();
  const pickables: THREE.Object3D[] = [];

  const table = new THREE.Mesh(new THREE.CircleGeometry(120, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x07080b, roughness: 0.85, metalness: 0 }));
  table.position.y = pBottom;
  table.receiveShadow = true;
  group.add(table);

  const wal = walnutTexture();
  wal.map.repeat.set(1.2, 1);
  const walnut = new THREE.MeshPhysicalMaterial({ color: 0xffffff, map: wal.map, roughnessMap: wal.rough, roughness: 1, clearcoat: 0.85, clearcoatRoughness: 0.12 });
  const ph = bottom - pBottom;
  const plinth = new THREE.Mesh(new RoundedBoxGeometry(pHalf * 2, ph, pHalf * 2, 4, 0.06), walnut);
  plinth.position.y = pBottom + ph / 2;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  group.add(plinth);
  pickables.push(plinth);

  const plate = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.53, 0.02), new THREE.MeshStandardMaterial({ map: plateTexture(o.title, o.sub), metalness: 0.95, roughness: 0.32, color: 0xffffff }));
  plate.position.set(0, pBottom + ph / 2, pHalf + 0.01);
  group.add(plate);
  for (const sx of [-1.58, 1.58]) {
    const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.02, 12).rotateX(Math.PI / 2), mats.plain(0x6b5430, 0.4, 1));
    screw.position.set(sx, plate.position.y, pHalf + 0.025);
    group.add(screw);
  }

  if (o.edge) {
    const faces = cutFaces(o.edge, half, bottom, o.skip ?? []);
    const m = new THREE.Mesh(faces, new THREE.MeshStandardMaterial({ map: strataTexture(), roughness: 0.95, color: o.strataTint ?? 0xbbb0a0 }));
    m.receiveShadow = true;
    group.add(m);
    pickables.push(m);
  }
  return { group, pickables };
}

/**
 * The block's four cut faces, from `bottom` up to `edge(x, z)`, sampled finely enough to follow the terrain,
 * wound to face outward. UVs: u along the edge, v from the bottom (the strata texture is painted bottom-up).
 */
export function cutFaces(edge: (x: number, z: number) => number, half = 10, bottom = -3.2, skip: string[] = [], steps = 80): THREE.BufferGeometry {
  const P: number[] = [];
  const UV: number[] = [];
  const N: number[] = [];
  const H = 4.2;
  const strip = (ax: number, az: number, bx: number, bz: number, nx: number, nz: number) => {
    for (let i = 0; i < steps; i++) {
      const t0 = i / steps;
      const t1 = (i + 1) / steps;
      const x0 = ax + (bx - ax) * t0;
      const z0 = az + (bz - az) * t0;
      const x1 = ax + (bx - ax) * t1;
      const z1 = az + (bz - az) * t1;
      const y0 = edge(x0, z0);
      const y1 = edge(x1, z1);
      const u0 = (x0 + z0) / 6;
      const u1 = (x1 + z1) / 6;
      const v = (y: number) => (y - bottom) / H;
      const a: [number, number, number, number, number] = [x0, bottom, z0, u0, 0];
      const b: [number, number, number, number, number] = [x1, bottom, z1, u1, 0];
      const c: [number, number, number, number, number] = [x1, y1, z1, u1, v(y1)];
      const d: [number, number, number, number, number] = [x0, y0, z0, u0, v(y0)];
      // (b - a) × (c - a) = (-ez·h, 0, ex·h): outward-facing when that points along the normal; else flip.
      const ex = x1 - x0;
      const ez = z1 - z0;
      const outward = -ez * nx + ex * nz > 0;
      const tris = outward ? [a, b, c, a, c, d] : [a, c, b, a, d, c];
      for (const q of tris) {
        P.push(q[0], q[1], q[2]);
        UV.push(q[3], q[4]);
        N.push(nx, 0, nz);
      }
    }
  };
  if (!skip.includes('s')) strip(-half, half, half, half, 0, 1);
  if (!skip.includes('e')) strip(half, half, half, -half, 1, 0);
  if (!skip.includes('n')) strip(half, -half, -half, -half, 0, -1);
  if (!skip.includes('w')) strip(-half, -half, -half, half, -1, 0);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  return g;
}
