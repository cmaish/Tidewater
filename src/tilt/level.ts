/**
 * "Mill Steps", the tilt prototype's one table. The map is drawn at half a world unit per character, rows from
 * the back of the table (north) to the front; the water simulation runs at twice that resolution.
 *
 * Water starts in the mill pond at the top. Tilt the table to slosh it over the pond's sill through the first
 * wheel, steer it across the terrace to the second, then rock it back and forth over the low sill in the
 * harbour to keep the third turning. Three stacks of flour sacks stand on quays along the way.
 */
export const CELL = 0.5;
export const SUB = 2;

export const MAP = [
  '####################',
  '#pppppppppppp=hhhhh#',
  '#pppppppppppp=hhhhh#',
  '#pppppppppppp=hhhhh#',
  '#pppppppppppp=hhhhh#',
  '#pppppppppppp=hhhhh#',
  '#pppppppppppp=hhhhh#',
  '#pppppppppppp=hhhhh#',
  '#========111==hhhhh#',
  '#qqqccccccccccccccc#',
  '#qqqcccccccccqqqqqc#',
  '#ccccccccccccqqqqqc#',
  '#ccccccccccccqqqqqc#',
  '#cccccccccccccccccc#',
  '#cccccccccccccccccc#',
  '#cccccccccccccccccc#',
  '#cccccccccccccccccc#',
  '#222===============#',
  '#aaaaaaaaaaa=aaaaaa#',
  '#aaaaaaaaaaa=aaaaaa#',
  '#aaaaaaaaaaa=aaaaaa#',
  '#aaaaaaaaaaa=aaaaaa#',
  '#aaaaaaaaaaa3aaaaaa#',
  '#aaaaaaaaaaa3aaaaaa#',
  '#aaakkkkaaaa=aaaaaa#',
  '#aaakkkkaaaa=aaaaaa#',
  '#aaakkkkaaaa=aaaaaa#',
  '####################',
];

export type Surface = 'rim' | 'wall' | 'pond' | 'yard' | 'setts' | 'quay' | 'harbour' | 'sill';

export interface CellType {
  height: number;
  surface: Surface;
}

export const LEGEND: Record<string, CellType> = {
  '#': { height: 1.7, surface: 'rim' },
  '=': { height: 1.45, surface: 'wall' },
  p: { height: 0.25, surface: 'pond' },
  h: { height: 1.05, surface: 'yard' },
  c: { height: 0.3, surface: 'setts' },
  q: { height: 0.68, surface: 'quay' },
  a: { height: 0.0, surface: 'harbour' },
  k: { height: 0.6, surface: 'quay' },
  '1': { height: 0.62, surface: 'sill' },
  '2': { height: 0.3, surface: 'sill' },
  '3': { height: 0.08, surface: 'sill' },
};

export interface WheelDef {
  id: string;
  /** Map character of its channel. */
  char: string;
  /** Which way the water crosses it. */
  axis: 'x' | 'z';
  /** Volume that must pass (either way) to wake it. */
  target: number;
  name: string;
}

export const WHEELS: WheelDef[] = [
  { id: 'pond', char: '1', axis: 'z', target: 3, name: 'Pond wheel' },
  { id: 'lane', char: '2', axis: 'z', target: 3, name: 'Lane wheel' },
  { id: 'harbour', char: '3', axis: 'x', target: 4.5, name: 'Harbour wheel' },
];

/** Flour sacks: the map cells (column, row) of each stack's footprint. */
export const SACKS: { c0: number; r0: number; c1: number; r1: number }[] = [
  { c0: 14, r0: 10, c1: 16, r1: 12 },
  { c0: 1, r0: 9, c1: 3, r1: 10 },
  { c0: 4, r0: 24, c1: 7, r1: 26 },
];

/** Water at the start: the pond, filled to this surface height. */
export const POND = { c0: 1, r0: 1, c1: 12, r1: 7, level: 0.6 };

export const COLS = MAP[0].length;
export const ROWS = MAP.length;
export const WIDTH = COLS * CELL;
export const DEPTH = ROWS * CELL;

export function cellAt(c: number, r: number): CellType {
  return LEGEND[MAP[r][c]];
}

/** Terrain heights at simulation resolution. */
export function simTerrain(): { nx: number; nz: number; dx: number; terrain: Float32Array } {
  const nx = COLS * SUB;
  const nz = ROWS * SUB;
  const terrain = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) terrain[j * nx + i] = cellAt(Math.floor(i / SUB), Math.floor(j / SUB)).height;
  return { nx, nz, dx: CELL / SUB, terrain };
}

/** A wheel's channel in map cells, and the simulation edges its flow is measured across. */
export function wheelSpan(w: WheelDef): { c0: number; r0: number; c1: number; r1: number; edge: number; from: number; to: number } {
  let c0 = 99, r0 = 99, c1 = -1, r1 = -1;
  MAP.forEach((row, r) => [...row].forEach((ch, c) => {
    if (ch !== w.char) return;
    c0 = Math.min(c0, c);
    r0 = Math.min(r0, r);
    c1 = Math.max(c1, c);
    r1 = Math.max(r1, r);
  }));
  // Measure at the middle of the channel: the edge between its two halves.
  if (w.axis === 'z') return { c0, r0, c1, r1, edge: r0 * SUB + (SUB * (r1 - r0 + 1)) / 2 - 1, from: c0 * SUB, to: (c1 + 1) * SUB - 1 };
  return { c0, r0, c1, r1, edge: c0 * SUB + (SUB * (c1 - c0 + 1)) / 2 - 1, from: r0 * SUB, to: (r1 + 1) * SUB - 1 };
}
