import type { CompiledDistrict } from './compile';

export interface NavPoint {
  x: number;
  y: number;
  z: number;
}

interface Stair {
  /** Foot of the flight (in the low cell) and its top (just over the wall in the high cell). */
  foot: NavPoint;
  top: NavPoint;
}

/** Height difference villagers simply step over without stairs. */
const STEP = 0.35;

/**
 * Where people can walk once a district is dry: land, street floors and the slabs over covered storage, joined
 * where heights match or where a flight of steps (a `steps` prop) climbs a wall. Houses block the cells they
 * stand on. Paths come back as points with heights, so feet stay on the ground and climb the steps.
 */
export class Nav {
  readonly w: number;
  readonly d: number;
  readonly height: Float32Array;
  readonly walkable: Uint8Array;
  private stairs = new Map<string, Stair>();

  constructor(private cd: CompiledDistrict) {
    const { grid, def, puzzle } = cd;
    this.w = grid.w;
    this.d = grid.d;
    this.height = new Float32Array(grid.w * grid.d);
    this.walkable = new Uint8Array(grid.w * grid.d);
    for (let i = 0; i < grid.w * grid.d; i++) {
      const b = grid.basin[i];
      const cover = grid.cover[i];
      if (!Number.isNaN(cover)) {
        this.height[i] = cover;
        this.walkable[i] = 1;
      } else if (b < 0) {
        this.height[i] = grid.ground[i];
        this.walkable[i] = 1;
      } else if (puzzle.basins[b].kind === 'street') {
        this.height[i] = grid.ground[i];
        this.walkable[i] = 1;
      } else {
        this.height[i] = grid.ground[i];
      }
    }
    // Houses take up their cells.
    for (const h of def.houses) {
      for (let z = Math.floor(h.at[1]); z < Math.ceil(h.at[1] + h.size[1]); z++) {
        for (let x = Math.floor(h.at[0]); x < Math.ceil(h.at[0] + h.size[0]); x++) {
          if (x < 0 || z < 0 || x >= this.w || z >= this.d) continue;
          const ox = Math.min(x + 1, h.at[0] + h.size[0]) - Math.max(x, h.at[0]);
          const oz = Math.min(z + 1, h.at[1] + h.size[1]) - Math.max(z, h.at[1]);
          if (ox * oz > 0.5) this.walkable[z * this.w + x] = 0;
        }
      }
    }
    for (const p of def.props) {
      if (p.kind !== 'steps' || !p.to) continue;
      const lx = Math.floor(p.at[0]);
      const lz = Math.floor(p.at[1]);
      const hx = Math.floor(p.to[0]);
      const hz = Math.floor(p.to[1]);
      const dx = Math.sign(hx - lx);
      const dz = Math.sign(hz - lz);
      const low = this.height[lz * this.w + lx];
      const high = this.height[hz * this.w + hx];
      // The flight runs along the wall: its foot is out in the low cell, its top at the wall line.
      const wallX = dx > 0 ? lx + 1 : dx < 0 ? lx : p.at[0];
      const wallZ = dz > 0 ? lz + 1 : dz < 0 ? lz : p.at[1];
      const foot = { x: dx !== 0 ? wallX - dx * 0.75 : p.at[0], y: low, z: dz !== 0 ? wallZ - dz * 0.75 : p.at[1] };
      const top = { x: dx !== 0 ? wallX + dx * 0.15 : p.at[0], y: high, z: dz !== 0 ? wallZ + dz * 0.15 : p.at[1] };
      this.stairs.set(`${lx},${lz}>${hx},${hz}`, { foot, top });
      this.stairs.set(`${hx},${hz}>${lx},${lz}`, { foot: top, top: foot });
    }
  }

  cellOf(x: number, z: number): number {
    const cx = Math.min(this.w - 1, Math.max(0, Math.floor(x)));
    const cz = Math.min(this.d - 1, Math.max(0, Math.floor(z)));
    return cz * this.w + cx;
  }

  isWalkable(x: number, z: number): boolean {
    return x >= 0 && z >= 0 && x < this.w && z < this.d && this.walkable[this.cellOf(x, z)] === 1;
  }

  heightAt(x: number, z: number): number {
    return this.height[this.cellOf(x, z)];
  }

  private canStep(a: number, b: number): boolean {
    if (!this.walkable[a] || !this.walkable[b]) return false;
    const ba = this.cd.grid.basin[a];
    const bb = this.cd.grid.basin[b];
    const coverA = !Number.isNaN(this.cd.grid.cover[a]);
    const coverB = !Number.isNaN(this.cd.grid.cover[b]);
    const landA = ba < 0 || coverA;
    const landB = bb < 0 || coverB;
    if (ba === bb && !coverA && !coverB) return true;
    // Walls stand between different basins, and between a basin and land: only stairs cross them.
    return landA && landB && Math.abs(this.height[a] - this.height[b]) <= STEP;
  }

  private stairBetween(a: number, b: number): Stair | undefined {
    return this.stairs.get(`${a % this.w},${Math.floor(a / this.w)}>${b % this.w},${Math.floor(b / this.w)}`);
  }

  /** Breadth-first path between two points; null if there is no way through. */
  path(from: [number, number], to: [number, number]): NavPoint[] | null {
    const start = this.cellOf(from[0], from[1]);
    const goal = this.cellOf(to[0], to[1]);
    if (!this.walkable[start] || !this.walkable[goal]) return null;
    const prev = new Int32Array(this.w * this.d).fill(-1);
    prev[start] = start;
    const queue = [start];
    for (let q = 0; q < queue.length && prev[goal] < 0; q++) {
      const c = queue[q];
      const x = c % this.w;
      const z = Math.floor(c / this.w);
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx;
        const nz = z + dz;
        if (nx < 0 || nz < 0 || nx >= this.w || nz >= this.d) continue;
        const n = nz * this.w + nx;
        if (prev[n] >= 0) continue;
        if (!this.canStep(c, n) && !(this.walkable[n] && this.stairBetween(c, n))) continue;
        prev[n] = c;
        queue.push(n);
      }
    }
    if (prev[goal] < 0) return null;
    const cells: number[] = [];
    for (let c = goal; c !== start; c = prev[c]) cells.push(c);
    cells.push(start);
    cells.reverse();
    const pts: NavPoint[] = [{ x: from[0], y: this.height[start], z: from[1] }];
    for (let i = 1; i < cells.length; i++) {
      const a = cells[i - 1];
      const b = cells[i];
      const stair = this.canStep(a, b) ? undefined : this.stairBetween(a, b);
      if (stair) {
        pts.push({ ...stair.foot }, { ...stair.top });
      }
      if (i < cells.length - 1) pts.push({ x: (b % this.w) + 0.5, y: this.height[b], z: Math.floor(b / this.w) + 0.5 });
    }
    pts.push({ x: to[0], y: this.height[goal], z: to[1] });
    return simplify(pts);
  }
}

/** Drop points that lie on a straight, level line between their neighbours. */
function simplify(pts: NavPoint[]): NavPoint[] {
  if (pts.length < 3) return pts;
  const out = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const a = out[out.length - 1];
    const b = pts[i];
    const c = pts[i + 1];
    const cross = (b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x);
    if (Math.abs(cross) < 1e-6 && a.y === b.y && b.y === c.y) continue;
    out.push(b);
  }
  out.push(pts[pts.length - 1]);
  return out;
}
