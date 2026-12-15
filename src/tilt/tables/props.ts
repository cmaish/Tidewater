import { KIND_BLOOM, KIND_DRY, KIND_ROOF, type GeoBuilder } from '../../render/geometry';
import { P, pick } from '../../render/palette';

/** Small set pieces the tables share: houses, trees, sheep, fences, boats. */

export interface HouseOpts {
  /** Footprint and the ground it stands on. */
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  y: number;
  /** Wall height to the eaves. */
  h: number;
  ridge: 'x' | 'z';
  wall?: string;
  roof?: string;
  rise?: number;
  /** Which face has the door: +z (front), -z, +x, -x. */
  door?: '+z' | '-z' | '+x' | '-x';
  chimney?: boolean;
  /** Windows per storey along the door's face. */
  windows?: number;
}

/** A house with a pitched roof, a door, a chimney, and windows (drawn into `wg` so they light up at the end). */
export function house(g: GeoBuilder, wg: GeoBuilder, o: HouseOpts): void {
  const wall = o.wall ?? P.plaster[0];
  const roof = o.roof ?? P.terracotta[0];
  g.kind = 0;
  g.ground = o.y;
  const top = o.y + o.h;
  g.box(o.x0, o.y, o.z0, o.x1, top, o.z1, wall);
  g.kind = KIND_ROOF;
  g.gable(o.x0, o.z0, o.x1, o.z1, top, o.rise ?? Math.min(o.x1 - o.x0, o.z1 - o.z0) * 0.42, o.ridge, roof, wall, 0.09);
  g.kind = 0;
  if (o.chimney !== false) {
    const cx = o.ridge === 'x' ? o.x0 + (o.x1 - o.x0) * 0.22 : (o.x0 + o.x1) / 2 + 0.12;
    const cz = o.ridge === 'x' ? (o.z0 + o.z1) / 2 + 0.12 : o.z0 + (o.z1 - o.z0) * 0.22;
    g.box(cx - 0.12, top, cz - 0.12, cx + 0.12, top + (o.rise ?? 0.5) + 0.3, cz + 0.12, P.plaster[3]);
  }
  const face = o.door ?? '+z';
  const along = face.endsWith('z') ? [o.x0, o.x1] : [o.z0, o.z1];
  const at = face === '+z' ? o.z1 : face === '-z' ? o.z0 : face === '+x' ? o.x1 : o.x0;
  const out = face.startsWith('+') ? 1 : -1;
  const slab = (a0: number, a1: number, y0: number, y1: number, col: string, b: GeoBuilder, depth = 0.03) => {
    const p0 = at, p1 = at + out * depth;
    if (face.endsWith('z')) b.box(a0, y0, Math.min(p0, p1), a1, y1, Math.max(p0, p1), col);
    else b.box(Math.min(p0, p1), y0, a0, Math.max(p0, p1), y1, a1, col);
  };
  const mid = (along[0] + along[1]) / 2;
  slab(mid - 0.15, mid + 0.15, o.y, o.y + Math.min(0.58, o.h * 0.62), pick(P.door, (o.x0 * 7 + o.z0 * 3) % 1), g, 0.04);
  const n = o.windows ?? 2;
  const span = along[1] - along[0];
  const storeys = o.h > 1.1 ? 2 : 1;
  for (let s = 0; s < storeys; s++) {
    const wy = o.y + (s === 0 ? 0.3 : 0.82) + (storeys === 1 ? 0.0 : 0);
    for (let k = 0; k < n; k++) {
      const a = along[0] + ((k + 0.5) * span) / n;
      if (s === 0 && Math.abs(a - mid) < 0.3) continue;
      slab(a - 0.12, a + 0.12, wy, wy + 0.24, '#ffffff', wg);
    }
  }
}

/** A round-crowned tree. */
export function tree(g: GeoBuilder, x: number, y: number, z: number, s: number, rand: () => number, colours: readonly string[] = P.tree): void {
  g.kind = KIND_BLOOM;
  g.ground = y;
  g.cylinder(x, y, z, 0.045 + s * 0.05, s * 1.1, P.wood, 6);
  g.puff(x, y + s * 2.2, z, s, pick(colours, rand()), 0.9, 0.16, Math.floor(rand() * 99), 1);
}

/** A weeping willow: a tall soft crown that droops to the ground. */
export function willow(g: GeoBuilder, x: number, y: number, z: number, s: number, rand: () => number): void {
  g.kind = KIND_BLOOM;
  g.ground = y;
  g.cylinder(x, y, z, 0.06, s * 1.4, P.woodDark, 6);
  g.puff(x, y + s * 1.9, z, s * 1.05, pick(['#9bb764', '#a5bf6c', '#8fae5a'], rand()), 1.2, 0.2, Math.floor(rand() * 99), 1);
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2 + rand();
    g.puff(x + Math.cos(a) * s * 0.75, y + s * 1.1, z + Math.sin(a) * s * 0.75, s * 0.45, pick(['#9bb764', '#8fae5a'], rand()), 1.6, 0.2, Math.floor(rand() * 99), 1);
  }
}

/** A sheep facing +x or -x. */
export function sheep(g: GeoBuilder, x: number, y: number, z: number, facing: 1 | -1, rand: () => number): void {
  g.kind = KIND_DRY;
  g.ground = y;
  g.puff(x, y + 0.16, z, 0.13, pick(['#f3eee3', '#ebe4d6', '#f7f3ea'], rand()), 0.75, 0.25, Math.floor(rand() * 99), 1);
  g.puff(x + facing * 0.13, y + 0.2, z, 0.05, '#3a3330', 1.1, 0.05, 2, 1);
  for (const [dx, dz] of [[-0.06, -0.05], [-0.06, 0.05], [0.06, -0.05], [0.06, 0.05]]) g.box(x + dx - 0.012, y, z + dz - 0.012, x + dx + 0.012, y + 0.08, z + dz + 0.012, '#3a3330');
}

/** A round haystack. */
export function haystack(g: GeoBuilder, x: number, y: number, z: number, r: number, rand: () => number): void {
  g.kind = KIND_DRY;
  g.ground = y;
  g.cylinder(x, y, z, r, r * 0.9, '#d2b25c', 12, '#d8b862', r * 0.95);
  g.puff(x, y + r * 0.95, z, r * 0.98, pick(['#dcbd66', '#d5b45d'], rand()), 0.75, 0.12, Math.floor(rand() * 99), 1);
}

/** A post-and-rail fence from (x0, z0) to (x1, z1). */
export function fence(g: GeoBuilder, x0: number, z0: number, x1: number, z1: number, y: number): void {
  g.kind = KIND_DRY;
  g.ground = y;
  const len = Math.hypot(x1 - x0, z1 - z0);
  const n = Math.max(1, Math.round(len / 0.45));
  for (let k = 0; k <= n; k++) {
    const x = x0 + ((x1 - x0) * k) / n, z = z0 + ((z1 - z0) * k) / n;
    g.box(x - 0.025, y, z - 0.025, x + 0.025, y + 0.28, z + 0.025, P.woodDark);
  }
  for (const h of [0.12, 0.23]) {
    if (Math.abs(z1 - z0) < 1e-3) g.box(Math.min(x0, x1), y + h, z0 - 0.012, Math.max(x0, x1), y + h + 0.03, z0 + 0.012, P.wood);
    else g.box(x0 - 0.012, y + h, Math.min(z0, z1), x0 + 0.012, y + h + 0.03, Math.max(z0, z1), P.wood);
  }
}

/** A rowing boat drawn up on a quay, bow towards +x. */
export function boat(g: GeoBuilder, x: number, y: number, z: number, colour: string): void {
  g.kind = KIND_DRY;
  g.ground = y;
  g.box(x - 0.38, y + 0.02, z - 0.15, x + 0.3, y + 0.17, z + 0.15, colour, { top: '#8a6446' });
  g.box(x + 0.3, y + 0.04, z - 0.09, x + 0.44, y + 0.17, z + 0.09, colour, { top: '#8a6446' });
  g.box(x - 0.1, y + 0.17, z - 0.14, x + 0.0, y + 0.19, z + 0.14, P.wood);
}

/** A few barrels and crates. */
export function clutter(g: GeoBuilder, x: number, y: number, z: number, rand: () => number): void {
  g.kind = KIND_DRY;
  g.ground = y;
  g.cylinder(x, y, z, 0.11, 0.28, '#7d5a3c', 10, '#8f6a48');
  g.cylinder(x + 0.22, y, z + 0.06, 0.11, 0.28, '#7d5a3c', 10, '#8f6a48');
  g.box(x - 0.05, y, z + 0.14, x + 0.2, y + 0.22, z + 0.36, pick(['#a07850', '#b08a5e'], rand()), { top: '#c09a6c' });
}

/** A bench along x. */
export function bench(g: GeoBuilder, x: number, y: number, z: number): void {
  g.kind = KIND_DRY;
  g.ground = y;
  g.box(x - 0.3, y + 0.16, z - 0.08, x + 0.3, y + 0.2, z + 0.08, P.wood);
  for (const dx of [-0.24, 0.24]) g.box(x + dx - 0.03, y, z - 0.07, x + dx + 0.03, y + 0.16, z + 0.07, P.woodDark);
}
