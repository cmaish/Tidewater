import * as THREE from 'three';
import type { CompiledDistrict } from '../data/compile';
import type { HouseDef, PropDef, Side } from '../data/types';
import { GeoBuilder, KIND_BLOOM, KIND_DRY, KIND_EARTH, KIND_ROOF, KIND_STONE, KIND_SURFACE, hash2, mulberry } from './geometry';
import { P, pick } from './palette';

export const WALL_T = 0.14;
export const SHORE_RES = 8;

/** Everything static about one district's look, plus info the dynamic parts need. */
export interface DioramaBuild {
  geometry: THREE.BufferGeometry;
  cellTex: THREE.DataTexture;
  shoreTex: THREE.DataTexture;
  windows: WindowInfo[];
  lamps: THREE.Vector3[];
  houses: HouseInfo[];
  /** Wall top and lowest ground for every wall edge, keyed by edgeKey(). */
  edges: Map<string, EdgeInfo>;
  /** Beat index per basin (streets: their beat; others: nearest street's beat). */
  basinBeat: number[];
  /** Beat index per cell. */
  cellBeat: Int8Array;
  size: [number, number];
}

export interface EdgeInfo {
  top: number;
  bottom: number;
}

export interface WindowInfo {
  /** Centre of the pane, on the wall surface. */
  pos: THREE.Vector3;
  /** Outward normal (axis aligned). */
  normal: THREE.Vector3;
  w: number;
  h: number;
  house: number;
}

export interface HouseInfo {
  def: HouseDef;
  centre: THREE.Vector3;
  top: number;
  beat: number;
}

/** Edge keys: 'v:x:z' is the vertical grid line x between cells (x-1,z) and (x,z); 'h:x:z' the line z between (x,z-1) and (x,z). */
export function edgeKey(x: number, z: number, side: Side): string {
  switch (side) {
    case 'e':
      return `v:${x + 1}:${z}`;
    case 'w':
      return `v:${x}:${z}`;
    case 's':
      return `h:${x}:${z + 1}`;
    case 'n':
      return `h:${x}:${z}`;
  }
}

/** World-space centre of an edge (y not set) and its direction along the edge. */
export function edgeCentre(x: number, z: number, side: Side): { cx: number; cz: number; alongX: boolean; nx: number; nz: number } {
  switch (side) {
    case 'e':
      return { cx: x + 1, cz: z + 0.5, alongX: false, nx: 1, nz: 0 };
    case 'w':
      return { cx: x, cz: z + 0.5, alongX: false, nx: -1, nz: 0 };
    case 's':
      return { cx: x + 0.5, cz: z + 1, alongX: true, nx: 0, nz: 1 };
    case 'n':
      return { cx: x + 0.5, cz: z, alongX: true, nx: 0, nz: -1 };
  }
}

const SURFACE_COLOUR: Record<string, string> = {
  cobbles: P.cobbles,
  flags: P.flags,
  stone: P.floor,
  planks: P.planks,
  sand: P.sand,
  seabed: P.seabed,
  channel: P.channel,
  grass: P.grass,
  garden: P.garden,
  paving: P.paving,
  rock: P.rock,
  steps: P.paving,
};

export function buildDiorama(cd: CompiledDistrict): DioramaBuild {
  const { def, grid, puzzle } = cd;
  const { w, d } = grid;
  const g = new GeoBuilder();
  const basins = puzzle.basins;
  const seaIdx = basins.findIndex((b) => b.kind === 'sea');
  const idx = (x: number, z: number) => z * w + x;
  const inside = (x: number, z: number) => x >= 0 && z >= 0 && x < w && z < d;
  const basinAt = (x: number, z: number) => (inside(x, z) ? grid.basin[idx(x, z)] : -2);
  const groundAt = (x: number, z: number) => grid.ground[idx(x, z)];
  const wallRim = (b: number) => (b === seaIdx ? -Infinity : basins[b].rim);
  const coverAt = (x: number, z: number) => grid.cover[idx(x, z)];

  // ---- Beat regions: each cell belongs to the beat of its nearest street cell.
  const beatOfBasin = new Map<string, number>();
  def.beats.forEach((b, i) => b.streets.forEach((s) => beatOfBasin.set(s, i)));
  const cellBeat = new Int8Array(w * d).fill(-1);
  const queue: number[] = [];
  for (let i = 0; i < w * d; i++) {
    const b = grid.basin[i];
    if (b >= 0 && beatOfBasin.has(basins[b].id)) {
      cellBeat[i] = beatOfBasin.get(basins[b].id)!;
      queue.push(i);
    }
  }
  for (let q = 0; q < queue.length; q++) {
    const i = queue[q];
    const x = i % w;
    const z = (i / w) | 0;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx;
      const nz = z + dz;
      if (!inside(nx, nz)) continue;
      const j = idx(nx, nz);
      if (cellBeat[j] < 0) {
        cellBeat[j] = cellBeat[i];
        queue.push(j);
      }
    }
  }
  // A district with no beats yet (a preview) is one faded region.
  if (def.beats.length === 0) cellBeat.fill(0);
  const basinBeat = basins.map((b, bi) => {
    if (beatOfBasin.has(b.id)) return beatOfBasin.get(b.id)!;
    for (let i = 0; i < w * d; i++) if (grid.basin[i] === bi) return cellBeat[i];
    return 0;
  });

  // ---- Openings in walls from connections.
  const openings = new Map<string, { a0: number; a1: number; sill: number; gate: boolean }[]>();
  for (const c of def.connections) {
    const key = edgeKey(c.at[0], c.at[1], c.side);
    const e = edgeCentre(c.at[0], c.at[1], c.side);
    const width = c.width ?? (c.kind === 'gate' ? 0.7 : 1);
    const mid = e.alongX ? e.cx : e.cz;
    const list = openings.get(key) ?? [];
    list.push({ a0: mid - width / 2, a1: mid + width / 2, sill: c.sill, gate: c.kind === 'gate' });
    openings.set(key, list);
  }

  // ---- Terrain tops.
  for (let z = 0; z < d; z++) {
    for (let x = 0; x < w; x++) {
      const i = idx(x, z);
      const b = grid.basin[i];
      const y = grid.ground[i];
      const surface = b >= 0 ? (def.basins[b].surface ?? 'stone') : (grid.land[i] ?? 'paving');
      const base = new THREE.Color(SURFACE_COLOUR[surface] ?? P.paving);
      const tiles = surface === 'cobbles' ? 3 : surface === 'flags' || surface === 'paving' || surface === 'stone' ? 2 : surface === 'planks' ? 4 : 1;
      // The fraction of the kind carries the tiling (joints drawn in the shader): cobbles 3, flags 2, planks 4.
      g.kind = (surface === 'grass' || surface === 'garden' ? KIND_BLOOM : KIND_SURFACE) + (surface === 'channel' || surface === 'sand' || surface === 'seabed' ? 0 : tiles) * 0.01;
      g.ground = y;
      for (let tz = 0; tz < (surface === 'planks' ? 1 : tiles); tz++) {
        for (let tx = 0; tx < tiles; tx++) {
          const jit = hash2(x * 7 + tx, z * 7 + tz, 3);
          const c = base.clone().multiplyScalar(0.9 + jit * 0.16);
          if (surface === 'grass' || surface === 'garden') c.lerp(new THREE.Color(P.grassDark), hash2(x, z, 9) * 0.5);
          const pw = 1 / tiles;
          const ph = surface === 'planks' ? 1 : 1 / tiles;
          const gap = surface === 'cobbles' || surface === 'flags' || surface === 'paving' ? 0.0 : 0;
          const x0 = x + tx * pw + gap;
          const x1 = x + (tx + 1) * pw - gap;
          const z0 = z + tz * ph + gap;
          const z1 = z + (tz + 1) * ph - gap;
          // Slight per-tile height wobble for a hand-laid look.
          const yy = y + (surface === 'cobbles' ? (jit - 0.5) * 0.012 : 0);
          g.quad({ x: x0, y: yy, z: z1 }, { x: x1, y: yy, z: z1 }, { x: x1, y: yy, z: z0 }, { x: x0, y: yy, z: z0 }, c);
        }
      }
      // Covered storage: a slab with a cap.
      const cover = grid.cover[i];
      if (!Number.isNaN(cover)) {
        g.kind = KIND_STONE;
        g.ground = cover;
        const c = new THREE.Color(P.stone).multiplyScalar(0.92 + hash2(x, z, 4) * 0.1);
        g.box(x, cover - 0.18, z, x + 1, cover, z + 1, c.clone().multiplyScalar(0.85), { top: c, faces: [true, true, true, true, true, true] });
      }
    }
  }

  // ---- Walls between cells, and retaining faces between land at different heights.
  const edges = new Map<string, EdgeInfo>();
  const rand = mulberry(42);
  const wallColour = () => new THREE.Color(P.stone).multiplyScalar(0.9 + rand() * 0.12);
  const drawWall = (key: string, alongX: boolean, line: number, s0: number, s1: number, y0: number, top: number, lowSide: number) => {
    const ops = (openings.get(key) ?? []).slice().sort((a, b) => a.a0 - b.a0);
    edges.set(key, { top, bottom: y0 });
    const t = WALL_T / 2;
    const pieces: [number, number, number][] = [];
    let s = s0;
    for (const op of ops) {
      if (op.a0 > s) pieces.push([s, op.a0, top]);
      pieces.push([Math.max(s, op.a0), Math.min(s1, op.a1), Math.max(y0, op.sill)]);
      s = op.a1;
    }
    if (s < s1) pieces.push([s, s1, top]);
    g.kind = KIND_STONE;
    g.ground = top;
    const col = wallColour();
    const cap = new THREE.Color(P.stoneCap).multiplyScalar(0.95 + rand() * 0.08);
    for (const [a, b, yTop] of pieces) {
      if (b - a < 0.001 || yTop - y0 < 0.005) continue;
      const isFull = yTop === top;
      if (alongX) {
        g.box(a, y0, line - t, b, yTop, line + t, col, { top: isFull ? cap : P.stoneDark });
        if (isFull) g.box(a - 0.005, yTop, line - t - 0.025, b + 0.005, yTop + 0.05, line + t + 0.025, cap);
      } else {
        g.box(line - t, y0, a, line + t, yTop, b, col, { top: isFull ? cap : P.stoneDark });
        if (isFull) g.box(line - t - 0.025, yTop, a - 0.005, line + t + 0.025, yTop + 0.05, b + 0.005, cap);
      }
    }
    void lowSide;
  };
  const edgeBetween = (ax: number, az: number, bx: number, bz: number, key: string, alongX: boolean, line: number, s0: number, s1: number) => {
    const ba = basinAt(ax, az);
    const bb = basinAt(bx, bz);
    const ga = groundAt(ax, az);
    const gb = groundAt(bx, bz);
    if (ba === bb && (ba >= 0 || Math.abs(ga - gb) < 1e-4)) return;
    let top: number;
    if (ba < 0 && bb < 0) top = Math.max(ga, gb);
    else if (ba >= 0 && bb >= 0) top = Math.max(wallRim(ba), wallRim(bb));
    else top = Math.max(ba >= 0 ? wallRim(ba) : ga, bb >= 0 ? wallRim(bb) : gb);
    // Covered storage reaches up to its slab.
    const ca = coverAt(ax, az);
    const cb = coverAt(bx, bz);
    if (!Number.isNaN(ca)) top = Math.max(top, Math.min(ca - 0.18, top));
    if (!Number.isNaN(cb)) top = Math.max(top, Math.min(cb - 0.18, top));
    const y0 = Math.min(ga, gb);
    if (top <= y0 + 0.005) return;
    drawWall(key, alongX, line, s0, s1, y0, top, ga < gb ? 0 : 1);
  };
  for (let z = 0; z < d; z++) {
    for (let x = 0; x < w; x++) {
      if (x + 1 < w) edgeBetween(x, z, x + 1, z, `v:${x + 1}:${z}`, false, x + 1, z, z + 1);
      if (z + 1 < d) edgeBetween(x, z, x, z + 1, `h:${x}:${z + 1}`, true, z + 1, x, x + 1);
    }
  }
  // Pillars where walls meet, for a built, toy-like finish.
  for (let z = 0; z <= d; z++) {
    for (let x = 0; x <= w; x++) {
      const around = [edges.get(`v:${x}:${z - 1}`), edges.get(`v:${x}:${z}`), edges.get(`h:${x - 1}:${z}`), edges.get(`h:${x}:${z}`)].filter(Boolean) as EdgeInfo[];
      if (around.length < 2) continue;
      const vert = (edges.has(`v:${x}:${z - 1}`) || edges.has(`v:${x}:${z}`)) && (edges.has(`h:${x - 1}:${z}`) || edges.has(`h:${x}:${z}`));
      if (!vert && around.length < 3) continue;
      const top = Math.max(...around.map((e) => e.top));
      const bottom = Math.min(...around.map((e) => e.bottom));
      g.kind = KIND_STONE;
      g.ground = top;
      const s = 0.1;
      g.box(x - s, bottom, z - s, x + s, top + 0.08, z + s, new THREE.Color(P.stone).multiplyScalar(0.93), { top: P.stoneCap });
    }
  }

  // ---- The cut-away: earth strata on the outside of the block.
  const sideFace = (x: number, z: number, side: Side) => {
    const i = idx(x, z);
    const top = grid.ground[i];
    g.kind = KIND_EARTH;
    g.ground = Number.isNaN(grid.cover[i]) ? top : grid.cover[i];
    const y0 = def.base;
    const c = '#ffffff';
    switch (side) {
      case 'n':
        g.quad({ x: x + 1, y: y0, z }, { x, y: y0, z }, { x, y: top, z }, { x: x + 1, y: top, z }, c);
        break;
      case 's':
        g.quad({ x, y: y0, z: z + 1 }, { x: x + 1, y: y0, z: z + 1 }, { x: x + 1, y: top, z: z + 1 }, { x, y: top, z: z + 1 }, c);
        break;
      case 'w':
        g.quad({ x, y: y0, z }, { x, y: y0, z: z + 1 }, { x, y: top, z: z + 1 }, { x, y: top, z }, c);
        break;
      case 'e':
        g.quad({ x: x + 1, y: y0, z: z + 1 }, { x: x + 1, y: y0, z }, { x: x + 1, y: top, z }, { x: x + 1, y: top, z: z + 1 }, c);
        break;
    }
    // A thin stone lip around the top edge of land, so the block reads as a built model.
    if (grid.basin[i] < 0) {
      g.kind = KIND_SURFACE;
      const lip = new THREE.Color(P.stoneCap).multiplyScalar(0.97);
      const t = 0.05;
      if (side === 'n') g.box(x, top - 0.06, z - t, x + 1, top + 0.015, z, lip);
      if (side === 's') g.box(x, top - 0.06, z + 1, x + 1, top + 0.015, z + 1 + t, lip);
      if (side === 'w') g.box(x - t, top - 0.06, z, x, top + 0.015, z + 1, lip);
      if (side === 'e') g.box(x + 1, top - 0.06, z, x + 1 + t, top + 0.015, z + 1, lip);
    }
  };
  for (let x = 0; x < w; x++) {
    sideFace(x, 0, 'n');
    sideFace(x, d - 1, 's');
  }
  for (let z = 0; z < d; z++) {
    sideFace(0, z, 'w');
    sideFace(w - 1, z, 'e');
  }
  // Glass frame: slim posts at the block's corners and along the waterline edges.
  g.kind = KIND_DRY;
  const frame = new THREE.Color('#3d3a38');
  const corner = (x: number, z: number, top: number) => g.box(x - 0.04, def.base, z - 0.04, x + 0.04, top, z + 0.04, frame);
  corner(0, 0, groundAt(0, 0) + 0.05);
  corner(w, 0, groundAt(w - 1, 0) + 0.05);
  corner(0, d, Math.max(groundAt(0, d - 1), def.seaLevel + 0.25));
  corner(w, d, Math.max(groundAt(w - 1, d - 1), def.seaLevel + 0.25));
  // Base plinth: a dark wooden board the diorama sits on.
  g.kind = KIND_DRY;
  g.ground = def.base;
  g.box(-0.18, def.base - 0.32, -0.18, w + 0.18, def.base, d + 0.18, '#5a4636', { top: '#6b5442' });
  g.box(-0.24, def.base - 0.42, -0.24, w + 0.24, def.base - 0.3, d + 0.24, '#4a392c');

  // ---- Houses.
  const windows: WindowInfo[] = [];
  const lamps: THREE.Vector3[] = [];
  const houses: HouseInfo[] = [];
  def.houses.forEach((h, hi) => buildHouse(g, h, hi, grid.ground[idx(Math.floor(h.at[0]), Math.floor(h.at[1]))], windows, houses, cellBeat[idx(Math.floor(h.at[0]), Math.floor(h.at[1]))]));

  // ---- Props.
  for (const p of def.props) {
    if (p.finale) continue;
    const cx = Math.floor(p.at[0]);
    const cz = Math.floor(p.at[1]);
    const i = idx(Math.min(w - 1, Math.max(0, cx)), Math.min(d - 1, Math.max(0, cz)));
    const cover = grid.cover[i];
    const y = p.y ?? (Number.isNaN(cover) ? grid.ground[i] : cover);
    buildProp(g, p, y, lamps, (x, z) => (inside(x, z) ? (Number.isNaN(grid.cover[idx(x, z)]) ? grid.ground[idx(x, z)] : grid.cover[idx(x, z)]) : 0));
  }

  // ---- Cell texture: R = basin + 1, G = beat + 1.
  const cellData = new Uint8Array(w * d * 4);
  for (let i = 0; i < w * d; i++) {
    cellData[i * 4] = grid.basin[i] + 1;
    cellData[i * 4 + 1] = cellBeat[i] + 1;
    cellData[i * 4 + 3] = 255;
  }
  const cellTex = new THREE.DataTexture(cellData, w, d, THREE.RGBAFormat, THREE.UnsignedByteType);
  cellTex.minFilter = THREE.NearestFilter;
  cellTex.magFilter = THREE.NearestFilter;
  cellTex.needsUpdate = true;

  const shoreTex = buildShoreTexture(cd, edges, openings);

  return {
    geometry: g.build(),
    cellTex,
    shoreTex,
    windows,
    lamps,
    houses,
    edges,
    basinBeat,
    cellBeat,
    size: [w, d],
  };
}

/** Distance (in cells, capped) from every point of the water to the nearest wall or house: drives shoreline foam. */
function buildShoreTexture(cd: CompiledDistrict, edges: Map<string, EdgeInfo>, openings: Map<string, { a0: number; a1: number; sill: number }[]>): THREE.DataTexture {
  const { w, d } = cd.grid;
  const R = SHORE_RES;
  const W = w * R;
  const D = d * R;
  const INF = 1e9;
  const dist = new Float32Array(W * D).fill(INF);
  const mark = (px: number, pz: number) => {
    if (px >= 0 && pz >= 0 && px < W && pz < D) dist[pz * W + px] = 0;
  };
  for (const key of edges.keys()) {
    const [t, a, b] = key.split(':');
    const A = Number(a);
    const B = Number(b);
    const ops = openings.get(key) ?? [];
    for (let k = 0; k < R; k++) {
      const s = (k + 0.5) / R;
      const along = (t === 'v' ? B : A) + s;
      if (ops.some((o) => along > o.a0 && along < o.a1)) continue;
      if (t === 'v') {
        mark(A * R, B * R + k);
        mark(A * R - 1, B * R + k);
      } else {
        mark(A * R + k, B * R);
        mark(A * R + k, B * R - 1);
      }
    }
  }
  for (const h of cd.def.houses) {
    for (let pz = Math.floor(h.at[1] * R); pz < Math.ceil((h.at[1] + h.size[1]) * R); pz++) {
      for (let px = Math.floor(h.at[0] * R); px < Math.ceil((h.at[0] + h.size[0]) * R); px++) mark(px, pz);
    }
  }
  for (const p of cd.def.props) {
    if (!['well', 'fountain', 'tree', 'bollard', 'lamp', 'crate', 'barrel', 'cart', 'pier'].includes(p.kind)) continue;
    const r = p.kind === 'fountain' ? 0.35 : p.kind === 'well' ? 0.25 : 0.1;
    for (let pz = Math.floor((p.at[1] - r) * R); pz <= Math.ceil((p.at[1] + r) * R); pz++) {
      for (let px = Math.floor((p.at[0] - r) * R); px <= Math.ceil((p.at[0] + r) * R); px++) {
        if (Math.hypot(px / R - p.at[0], pz / R - p.at[1]) <= r) mark(px, pz);
      }
    }
  }
  // Two-pass chamfer distance transform.
  const D1 = 1;
  const D2 = Math.SQRT2;
  for (let z = 0; z < D; z++) {
    for (let x = 0; x < W; x++) {
      const i = z * W + x;
      let v = dist[i];
      if (x > 0) v = Math.min(v, dist[i - 1] + D1);
      if (z > 0) {
        v = Math.min(v, dist[i - W] + D1);
        if (x > 0) v = Math.min(v, dist[i - W - 1] + D2);
        if (x < W - 1) v = Math.min(v, dist[i - W + 1] + D2);
      }
      dist[i] = v;
    }
  }
  for (let z = D - 1; z >= 0; z--) {
    for (let x = W - 1; x >= 0; x--) {
      const i = z * W + x;
      let v = dist[i];
      if (x < W - 1) v = Math.min(v, dist[i + 1] + D1);
      if (z < D - 1) {
        v = Math.min(v, dist[i + W] + D1);
        if (x < W - 1) v = Math.min(v, dist[i + W + 1] + D2);
        if (x > 0) v = Math.min(v, dist[i + W - 1] + D2);
      }
      dist[i] = v;
    }
  }
  const data = new Uint8Array(W * D);
  const cap = 0.75 * R;
  for (let i = 0; i < W * D; i++) data[i] = Math.round((Math.min(dist[i], cap) / cap) * 255);
  const tex = new THREE.DataTexture(data, W, D, THREE.RedFormat, THREE.UnsignedByteType);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

function buildHouse(g: GeoBuilder, h: HouseDef, hi: number, ground: number, windows: WindowInfo[], houses: HouseInfo[], beat: number): void {
  const inset = 0.05;
  const x0 = h.at[0] + inset;
  const z0 = h.at[1] + inset;
  const x1 = h.at[0] + h.size[0] - inset;
  const z1 = h.at[1] + h.size[1] - inset;
  const y = ground + (h.plinth ?? 0);
  const top = y + h.height;
  const rand = mulberry(hi * 31 + 7);
  g.kind = KIND_SURFACE;
  g.ground = y;
  if (h.plinth) g.box(x0 - 0.03, ground, z0 - 0.03, x1 + 0.03, y, z1 + 0.03, P.stoneDark, { top: P.stone });
  const wall = new THREE.Color(h.wall);
  g.box(x0, y, z0, x1, top, z1, wall, { faces: [true, true, false, false, true, true] });
  // A darker plinth course along the bottom of the walls.
  g.box(x0 - 0.012, y, z0 - 0.012, x1 + 0.012, y + 0.09, z1 + 0.012, wall.clone().multiplyScalar(0.8), { faces: [true, true, false, false, true, true] });
  const roof = new THREE.Color(h.roofColour);
  const ridge = h.ridge ?? (x1 - x0 >= z1 - z0 ? 'x' : 'z');
  const span = ridge === 'x' ? z1 - z0 : x1 - x0;
  const rise = Math.min(0.55, span * 0.55);
  let roofTop = top;
  const ridgeCap = roof.clone().multiplyScalar(0.78);
  // A plain band under the eaves, like a painted fascia board.
  g.box(x0 - 0.02, top - 0.07, z0 - 0.02, x1 + 0.02, top, z1 + 0.02, wall.clone().multiplyScalar(0.9), { faces: [true, true, false, false, true, true] });
  g.kind = KIND_ROOF;
  switch (h.roof) {
    case 'gable': {
      const ox = 0.1;
      g.gable(x0, z0, x1, z1, top, rise, ridge, roof, wall, ox);
      roofTop = top + rise;
      g.kind = KIND_SURFACE;
      if (ridge === 'x') g.box(x0 - ox - 0.01, top + rise - 0.025, (z0 + z1) / 2 - 0.035, x1 + ox + 0.01, top + rise + 0.03, (z0 + z1) / 2 + 0.035, ridgeCap);
      else g.box((x0 + x1) / 2 - 0.035, top + rise - 0.025, z0 - ox - 0.01, (x0 + x1) / 2 + 0.035, top + rise + 0.03, z1 + ox + 0.01, ridgeCap);
      break;
    }
    case 'hip': {
      const hr = rise * 0.85;
      g.hip(x0, z0, x1, z1, top, hr, roof, 0.1);
      roofTop = top + hr;
      g.kind = KIND_SURFACE;
      const inset = Math.min(x1 - x0, z1 - z0) / 2;
      if (x1 - x0 >= z1 - z0) g.box(x0 + inset - 0.02, top + hr - 0.025, (z0 + z1) / 2 - 0.035, x1 - inset + 0.02, top + hr + 0.03, (z0 + z1) / 2 + 0.035, ridgeCap);
      else g.box((x0 + x1) / 2 - 0.035, top + hr - 0.025, z0 + inset - 0.02, (x0 + x1) / 2 + 0.035, top + hr + 0.03, z1 - inset + 0.02, ridgeCap);
      break;
    }
    case 'flat':
      g.box(x0 - 0.04, top, z0 - 0.04, x1 + 0.04, top + 0.07, z1 + 0.04, roof.clone().multiplyScalar(0.9), { top: roof });
      roofTop = top + 0.07;
      break;
    case 'lean': {
      // Single slope falling toward the front.
      const hi2 = top + rise * 0.6;
      const o = 0.07;
      const f = h.front;
      const pts = (a: [number, number], b: [number, number], c: [number, number], dd: [number, number], ya: number, yb: number) =>
        g.quad({ x: a[0], y: ya, z: a[1] }, { x: b[0], y: ya, z: b[1] }, { x: c[0], y: yb, z: c[1] }, { x: dd[0], y: yb, z: dd[1] }, roof);
      if (f === 's') pts([x0 - o, z1 + o], [x1 + o, z1 + o], [x1 + o, z0 - o], [x0 - o, z0 - o], top, hi2);
      else if (f === 'n') pts([x1 + o, z0 - o], [x0 - o, z0 - o], [x0 - o, z1 + o], [x1 + o, z1 + o], top, hi2);
      else if (f === 'e') pts([x1 + o, z1 + o], [x1 + o, z0 - o], [x0 - o, z0 - o], [x0 - o, z1 + o], top, hi2);
      else pts([x0 - o, z0 - o], [x0 - o, z1 + o], [x1 + o, z1 + o], [x1 + o, z0 - o], top, hi2);
      roofTop = hi2;
      break;
    }
  }
  g.kind = KIND_SURFACE;
  if (h.chimney ?? (h.roof !== 'flat' && h.height > 0.9 && rand() < 0.7)) {
    const cx = ridge === 'x' ? x0 + (x1 - x0) * (rand() < 0.5 ? 0.22 : 0.78) : (x0 + x1) / 2 + (rand() - 0.5) * 0.2;
    const cz = ridge === 'x' ? (z0 + z1) / 2 + (rand() - 0.5) * 0.2 : z0 + (z1 - z0) * (rand() < 0.5 ? 0.22 : 0.78);
    g.box(cx - 0.075, top, cz - 0.075, cx + 0.075, roofTop + 0.2, cz + 0.075, wall.clone().multiplyScalar(0.92), { top: '#4a3f3a' });
    g.box(cx - 0.09, roofTop + 0.18, cz - 0.09, cx + 0.09, roofTop + 0.23, cz + 0.09, wall.clone().multiplyScalar(0.82), { top: '#4a3f3a' });
    g.cylinder(cx - 0.035, roofTop + 0.23, cz, 0.026, 0.07, '#b8664c', 6, '#3d3430', 0.02);
    g.cylinder(cx + 0.035, roofTop + 0.23, cz, 0.026, 0.055, '#c8794b', 6, '#3d3430', 0.02);
  }

  // Front face geometry: door, windows, window boxes.
  const faces: { side: Side; main: boolean }[] = [{ side: h.front, main: true }];
  const sides: Side[] = h.front === 's' || h.front === 'n' ? ['e', 'w'] : ['n', 's'];
  for (const s of sides) faces.push({ side: s, main: false });
  const floorH = 0.6;
  const rows = Math.max(1, Math.floor((h.height + 0.08) / floorH));
  for (const { side, main } of faces) {
    const alongX = side === 'n' || side === 's';
    const len = alongX ? x1 - x0 : z1 - z0;
    const nrm = new THREE.Vector3(side === 'e' ? 1 : side === 'w' ? -1 : 0, 0, side === 's' ? 1 : side === 'n' ? -1 : 0);
    const facePos = side === 'e' ? x1 : side === 'w' ? x0 : side === 's' ? z1 : z0;
    const at = (s: number, yy: number) =>
      alongX ? new THREE.Vector3(x0 + s, yy, facePos) : new THREE.Vector3(facePos, yy, z0 + s);
    const count = main ? Math.max(1, Math.floor(len / 0.36)) : len > 0.7 ? 1 : 0;
    const doorSlot = main ? Math.floor(count / 2) : -1;
    for (let r = 0; r < rows; r++) {
      const wy = y + floorH * r + (r === 0 ? 0.3 : 0.32);
      for (let k = 0; k < count; k++) {
        const s = (len * (k + 0.5)) / count;
        if (r === 0 && k === doorSlot) {
          // Door.
          const dc = new THREE.Color(pick(P.door, rand()));
          const p = at(s, y);
          const dw = 0.11;
          g.kind = KIND_SURFACE;
          const out = 0.018;
          const sur = new THREE.Color(P.stoneCap);
          const so = 0.012;
          if (alongX) {
            g.box(p.x - dw - 0.025, y, Math.min(p.z, p.z + nrm.z * so), p.x + dw + 0.025, y + 0.46, Math.max(p.z, p.z + nrm.z * so), sur);
            g.box(p.x - dw, y, Math.min(p.z, p.z + nrm.z * out), p.x + dw, y + 0.42, Math.max(p.z, p.z + nrm.z * out), dc);
            g.box(p.x - dw - 0.03, y, Math.min(p.z, p.z + nrm.z * 0.07), p.x + dw + 0.03, y + 0.025, Math.max(p.z, p.z + nrm.z * 0.07), P.stone);
            g.blob(p.x + nrm.z * 0 + dw * 0.55, y + 0.21, p.z + nrm.z * (out + 0.004), 0.008, P.brass, 1, 0, 1);
          } else {
            g.box(Math.min(p.x, p.x + nrm.x * so), y, p.z - dw - 0.025, Math.max(p.x, p.x + nrm.x * so), y + 0.46, p.z + dw + 0.025, sur);
            g.box(Math.min(p.x, p.x + nrm.x * out), y, p.z - dw, Math.max(p.x, p.x + nrm.x * out), y + 0.42, p.z + dw, dc);
            g.box(Math.min(p.x, p.x + nrm.x * 0.07), y, p.z - dw - 0.03, Math.max(p.x, p.x + nrm.x * 0.07), y + 0.025, p.z + dw + 0.03, P.stone);
            g.blob(p.x + nrm.x * (out + 0.004), y + 0.21, p.z + dw * 0.55, 0.008, P.brass, 1, 0, 1);
          }
          continue;
        }
        if (h.height < 0.5) continue;
        const pos = at(s, wy + 0.06).addScaledVector(nrm, 0.006);
        windows.push({ pos, normal: nrm.clone(), w: 0.15, h: 0.2, house: hi });
        if (h.flowers !== false && main && (r > 0 || rows === 1 || rand() < 0.3)) {
          g.kind = KIND_BLOOM;
          const bp = at(s, wy - 0.07).addScaledVector(nrm, 0.04);
          const bw = 0.11;
          if (alongX) g.box(bp.x - bw, bp.y - 0.04, bp.z - 0.035, bp.x + bw, bp.y + 0.02, bp.z + 0.035, P.wood);
          else g.box(bp.x - 0.035, bp.y - 0.04, bp.z - bw, bp.x + 0.035, bp.y + 0.02, bp.z + bw, P.wood);
          for (let f = 0; f < 3; f++) {
            const fp = bp.clone();
            if (alongX) fp.x += (f - 1) * 0.07;
            else fp.z += (f - 1) * 0.07;
            g.blob(fp.x, fp.y + 0.04, fp.z, 0.038, pick(P.leaf, rand()), 0.8, 0.2, hi * 10 + f);
            g.blob(fp.x + (rand() - 0.5) * 0.03, fp.y + 0.065, fp.z + (rand() - 0.5) * 0.02, 0.022, pick(P.boxFlowers, rand()), 1, 0.25, hi * 10 + f + 5);
          }
        }
      }
    }
  }
  houses.push({ def: h, centre: new THREE.Vector3((x0 + x1) / 2, y, (z0 + z1) / 2), top: roofTop, beat });
}

function buildProp(g: GeoBuilder, p: PropDef, y: number, lamps: THREE.Vector3[], groundAt: (x: number, z: number) => number): void {
  const [x, z] = p.at;
  const s = p.scale ?? 1;
  const rot = p.angle ?? ((p.turn ?? 0) * Math.PI) / 2;
  const m = new THREE.Matrix4().makeTranslation(x, y, z).multiply(new THREE.Matrix4().makeRotationY(rot)).multiply(new THREE.Matrix4().makeScale(s, s, s));
  const rand = mulberry(Math.round(x * 100 + z * 7919));
  g.kind = KIND_SURFACE;
  g.ground = y;
  g.setMatrix(m);
  switch (p.kind) {
    case 'crate': {
      const c = new THREE.Color(p.colour ?? P.wood).multiplyScalar(0.9 + rand() * 0.2);
      g.block(0, 0, 0, 0.22, 0.2, 0.22, c, c.clone().multiplyScalar(1.1));
      g.block(0, 0.2, 0, 0.23, 0.02, 0.23, c.clone().multiplyScalar(0.8));
      break;
    }
    case 'barrel':
      g.cylinder(0, 0, 0, 0.09, 0.24, p.colour ?? P.wood, 8, P.woodDark, 0.085);
      g.cylinder(0, 0.05, 0, 0.094, 0.025, P.iron, 8);
      g.cylinder(0, 0.17, 0, 0.092, 0.025, P.iron, 8);
      break;
    case 'lamp':
      g.kind = KIND_DRY;
      g.cylinder(0, 0, 0, 0.05, 0.12, P.lampPost, 8);
      g.cylinder(0, 0.12, 0, 0.026, 0.72, P.lampPost, 6);
      g.cylinder(0, 0.82, 0, 0.05, 0.04, P.lampPost, 6);
      g.block(0, 0.86, 0, 0.13, 0.16, 0.13, P.lantern);
      for (const [cx, cz] of [[-0.065, -0.065], [0.065, -0.065], [-0.065, 0.065], [0.065, 0.065]]) g.block(cx, 0.86, cz, 0.018, 0.16, 0.018, P.lampPost);
      g.cylinder(0, 1.02, 0, 0.1, 0.07, P.lampPost, 4, P.lampPost, 0.01);
      g.blob(0, 1.105, 0, 0.022, P.lampPost, 1, 0, 2);
      g.setMatrix(null);
      lamps.push(new THREE.Vector3(x, y + 0.94 * s, z));
      break;
    case 'bollard':
      g.cylinder(0, 0, 0, 0.05, 0.16, P.iron, 7, '#5a5d63', 0.04);
      break;
    case 'bench':
      g.block(0, 0.12, 0, 0.42, 0.03, 0.13, P.wood);
      g.block(0, 0.2, -0.06, 0.42, 0.1, 0.02, P.wood);
      g.block(-0.17, 0, 0, 0.03, 0.12, 0.12, P.iron);
      g.block(0.17, 0, 0, 0.03, 0.12, 0.12, P.iron);
      break;
    case 'tree': {
      // A round village tree: a forked trunk under a cluster of soft canopy puffs.
      g.cylinder(0, 0, 0, 0.055, 0.5, P.woodDark, 7, P.woodDark, 0.04);
      g.cylinder(0.04, 0.32, 0.02, 0.025, 0.22, P.woodDark, 5, P.woodDark, 0.018);
      g.kind = KIND_BLOOM;
      const leaf = new THREE.Color(p.colour ?? pick(P.tree, rand()));
      const seed = Math.floor(rand() * 1e6);
      g.puff(0, 0.74, 0, 0.32, leaf, 0.92, 0.16, seed);
      g.puff(0.17, 0.62, 0.1, 0.22, leaf.clone().multiplyScalar(0.92), 0.95, 0.14, seed + 1);
      g.puff(-0.16, 0.66, -0.06, 0.21, leaf.clone().multiplyScalar(0.96), 0.95, 0.14, seed + 2);
      g.puff(-0.04, 0.95, 0.06, 0.2, leaf.clone().multiplyScalar(1.08), 0.95, 0.14, seed + 3);
      g.puff(0.06, 0.66, -0.17, 0.18, leaf.clone().multiplyScalar(0.9), 0.95, 0.14, seed + 4);
      break;
    }
    case 'bush':
      g.kind = KIND_BLOOM;
      g.puff(0, 0.11, 0, 0.16, p.colour ?? pick(P.tree, rand()), 0.78, 0.18, Math.floor(rand() * 1e6), 1);
      if (rand() < 0.7) g.blob(0.06, 0.2, 0.05, 0.04, pick(P.flowers, rand()), 1, 0.1, 3);
      break;
    case 'flowerbed': {
      g.box(-0.3, 0, -0.12, 0.3, 0.1, 0.12, P.stoneDark, { top: '#6b5340' });
      g.kind = KIND_BLOOM;
      for (let i = 0; i < 6; i++) g.blob(-0.24 + i * 0.096, 0.15, (rand() - 0.5) * 0.1, 0.06, i % 2 ? pick(P.flowers, rand()) : pick(P.leaf, rand()), 1, 0.15, i + 1);
      break;
    }
    case 'well':
      g.cylinder(0, 0, 0, 0.22, 0.22, P.stone, 10, '#47423c', 0.22);
      g.block(-0.18, 0.22, 0, 0.03, 0.4, 0.03, P.wood);
      g.block(0.18, 0.22, 0, 0.03, 0.4, 0.03, P.wood);
      g.gable(-0.26, -0.2, 0.26, 0.2, 0.6, 0.16, 'x', P.terracotta[1], P.wood, 0.03);
      g.log(-0.16, 0.16, 0.45, 0, 0.025, P.woodDark, 6);
      break;
    case 'fountain':
      g.cylinder(0, 0, 0, 0.4, 0.14, P.stone, 12, '#7aa7a6', 0.4);
      g.cylinder(0, 0.14, 0, 0.07, 0.36, P.stone, 8);
      g.cylinder(0, 0.5, 0, 0.16, 0.05, P.stoneCap, 10, '#7aa7a6');
      g.blob(0, 0.6, 0, 0.06, P.stoneCap, 1.4, 0.1, 5);
      break;
    case 'desk':
      g.block(0, 0.2, 0, 0.36, 0.03, 0.2, P.wood);
      g.block(-0.15, 0, 0, 0.04, 0.2, 0.18, P.woodDark);
      g.block(0.15, 0, 0, 0.04, 0.2, 0.18, P.woodDark);
      g.block(0.04, 0.23, 0.0, 0.1, 0.006, 0.07, '#f4ecdc');
      g.block(-0.08, 0.23, 0.02, 0.05, 0.05, 0.05, P.brass);
      break;
    case 'chapel': {
      // A small chapel with a bell tower. Footprint about 2.4 × 1.4, door facing south.
      const wall = new THREE.Color(p.colour ?? P.plaster[2]);
      g.box(-1.1, 0, -0.6, 0.6, 1.0, 0.6, wall, { faces: [true, true, false, false, true, true] });
      g.gable(-1.1, -0.6, 0.6, 0.6, 1.0, 0.55, 'x', P.slate[1], wall, 0.07);
      g.box(0.6, 0, -0.45, 1.2, 1.9, 0.45, wall.clone().multiplyScalar(0.97));
      g.box(0.56, 1.9, -0.49, 1.24, 1.96, 0.49, P.stoneCap);
      g.box(0.7, 1.96, -0.35, 1.1, 2.3, 0.35, wall);
      g.hip(0.66, -0.39, 1.14, 0.39, 2.3, 0.6, P.slate[0], 0.04);
      g.block(0.9, 1.98, 0.36, 0.12, 0.2, 0.01, '#3a3430');
      g.block(-0.25, 0, 0.6, 0.26, 0.5, 0.03, P.door[1]);
      g.cylinder(-0.25, 0.5, 0.615, 0.13, 0.01, P.door[1], 8);
      for (const wx of [-0.85, 0.3]) g.block(wx, 0.45, 0.605, 0.12, 0.32, 0.01, P.window);
      break;
    }
    case 'bell':
      g.cylinder(0, 0, 0, 0.08, 0.12, P.brass, 8, P.brass, 0.05);
      break;
    case 'cart':
      g.block(0, 0.12, 0, 0.36, 0.12, 0.22, P.wood);
      g.log(-0.05, 0.05, 0.08, 0.12, 0.08, P.woodDark, 8);
      g.log(-0.05, 0.05, 0.08, -0.12, 0.08, P.woodDark, 8);
      g.block(0.27, 0.15, 0, 0.2, 0.02, 0.04, P.wood);
      break;
    case 'ropecoil':
      g.cylinder(0, 0, 0, 0.1, 0.05, P.rope, 10, '#a8916c', 0.09);
      break;
    case 'nets':
      g.block(0, 0, 0, 0.04, 0.5, 0.04, P.wood);
      g.block(0.5, 0, 0, 0.04, 0.5, 0.04, P.wood);
      g.box(0.02, 0.18, -0.02, 0.48, 0.48, 0.02, '#6f8f8a');
      g.block(0.25, 0.48, 0, 0.52, 0.03, 0.03, P.woodDark);
      break;
    case 'lobsterpots':
      for (let i = 0; i < 3; i++) g.block((i - 1) * 0.15, 0, 0, 0.13, 0.11, 0.13, i === 1 ? '#a3815a' : '#8b6a48');
      g.block(-0.07, 0.11, 0, 0.13, 0.11, 0.13, '#987452');
      break;
    case 'buoy':
      g.kind = KIND_DRY;
      g.blob(0, 0.07, 0, 0.08, p.colour ?? '#d65a4a', 1, 0.05, 2);
      g.block(0, 0.12, 0, 0.03, 0.1, 0.03, '#f4efe6');
      break;
    case 'noticeboard':
      g.block(-0.12, 0, 0, 0.03, 0.4, 0.03, P.woodDark);
      g.block(0.12, 0, 0, 0.03, 0.4, 0.03, P.woodDark);
      g.block(0, 0.24, 0, 0.3, 0.2, 0.025, P.wood);
      g.block(-0.05, 0.27, 0.014, 0.08, 0.1, 0.004, '#f4ecdc');
      g.block(0.07, 0.25, 0.014, 0.06, 0.08, 0.004, '#f2d27a');
      break;
    case 'anchor':
      g.block(0, 0, 0, 0.04, 0.3, 0.04, P.iron);
      g.block(0, 0.02, 0, 0.26, 0.04, 0.04, P.iron);
      g.block(0, 0.28, 0, 0.14, 0.03, 0.03, P.iron);
      break;
    case 'grate':
      g.kind = KIND_DRY;
      g.box(-0.22, 0, -0.22, 0.22, 0.012, 0.22, '#3a3a3e');
      for (let i = -2; i <= 2; i++) g.box(i * 0.08 - 0.012, 0.012, -0.2, i * 0.08 + 0.012, 0.03, 0.2, '#56585e');
      break;
    case 'pier': {
      // A short wooden jetty along +x from the cell, posts down to the seabed.
      const len = p.height ?? 1.6;
      g.box(0, -0.04, -0.2, len, 0.02, 0.2, P.planks, { top: '#b08b66' });
      for (let i = 0; i <= Math.floor(len / 0.5); i++) {
        for (const zz of [-0.17, 0.17]) g.cylinder(i * 0.5 + 0.05, -2.4, zz, 0.035, 2.5, P.woodDark, 6);
      }
      break;
    }
    case 'steps': {
      // A flight of steps rising from this cell toward `to`, against the wall between them.
      g.setMatrix(null);
      const [tx, tz] = p.to ?? [x, z - 1];
      const lowY = y;
      const highY = groundAt(Math.floor(tx), Math.floor(tz));
      const rise = highY - lowY;
      if (rise <= 0.02) break;
      const n = Math.max(2, Math.round(rise / 0.13));
      const stepH = rise / n;
      const run = Math.min(0.9, n * 0.11);
      const dx = Math.sign(Math.floor(tx) - Math.floor(x));
      const dz = Math.sign(Math.floor(tz) - Math.floor(z));
      const cx = Math.floor(x) + 0.5;
      const cz = Math.floor(z) + 0.5;
      const width = 0.46 * s;
      // The wall line is the cell boundary toward `to`.
      const wallX = dx > 0 ? Math.floor(x) + 1 : dx < 0 ? Math.floor(x) : cx;
      const wallZ = dz > 0 ? Math.floor(z) + 1 : dz < 0 ? Math.floor(z) : cz;
      const off = (p.at[0] - cx) * (dz !== 0 ? 1 : 0) + (p.at[1] - cz) * (dx !== 0 ? 1 : 0);
      const col = new THREE.Color(P.stoneCap);
      for (let i = 0; i < n; i++) {
        const tread = run * (1 - i / n);
        const y0 = lowY;
        const y1 = lowY + stepH * (i + 1);
        const c = col.clone().multiplyScalar(i % 2 ? 0.95 : 1.0);
        if (dz !== 0) {
          const zA = wallZ - dz * tread;
          const x0 = cx + off - width / 2;
          g.box(x0, y0, Math.min(zA, wallZ), x0 + width, y1, Math.max(zA, wallZ), c.clone().multiplyScalar(0.9), { top: c });
        } else {
          const xA = wallX - dx * tread;
          const z0 = cz + off - width / 2;
          g.box(Math.min(xA, wallX), y0, z0, Math.max(xA, wallX), y1, z0 + width, c.clone().multiplyScalar(0.9), { top: c });
        }
      }
      break;
    }
    case 'fence': {
      const len = p.height ?? 1;
      g.block(len / 2, 0.16, 0, len, 0.025, 0.025, P.wood);
      g.block(len / 2, 0.08, 0, len, 0.025, 0.025, P.wood);
      for (let i = 0; i <= Math.round(len / 0.25); i++) g.block(i * 0.25, 0, 0, 0.03, 0.22, 0.03, P.woodDark);
      break;
    }
    case 'mast':
      g.block(0, 0, 0, 0.04, 1.2, 0.04, '#e8dcc8');
      g.block(0, 1.0, 0, 0.5, 0.025, 0.025, P.woodDark);
      break;
    default:
      break;
  }
  g.setMatrix(null);
}
