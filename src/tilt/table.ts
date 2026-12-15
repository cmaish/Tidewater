import type { GeoBuilder } from '../render/geometry';

/**
 * A tilt table: a map drawn at half a world unit per character, rows from the back of the table (north) to the
 * front. The water simulation runs at twice that resolution.
 */
export const CELL = 0.5;
export const SUB = 2;

export type Surface =
  | 'rim'
  | 'wall'
  | 'low'
  | 'hedge'
  | 'sill'
  | 'pond'
  | 'yard'
  | 'setts'
  | 'quay'
  | 'harbour'
  | 'flume'
  | 'garden'
  | 'meadow'
  | 'sand'
  | 'gravel';

export interface CellType {
  height: number;
  surface: Surface;
}

export interface WheelDef {
  /** Map character of its channel. */
  char: string;
  /** Which way the water crosses it. */
  axis: 'x' | 'z';
  /** Volume that must pass (either way) to wake it. */
  target: number;
  name: string;
}

/** A rectangle of map cells, inclusive. */
export interface Rect {
  c0: number;
  r0: number;
  c1: number;
  r1: number;
}

/** Dyed cloth: madder, indigo, weld, woad, undyed and a mulberry purple. */
export const DYES = ['#b04a3c', '#3d5a87', '#d4ae45', '#6f93b5', '#eadfca', '#8c5a7a'];

/** What must stay dry. */
export type Goods = 'flour' | 'cloth' | 'hay' | 'paper' | 'tea' | 'wool' | 'salt' | 'malt' | 'books' | 'cargo';

/** Things that float: planks and barrels from the yards, ducks, lily pads, paper lanterns. */
export type DebrisKind = 'plank' | 'barrel' | 'duck' | 'lily' | 'lantern';

/** A sluice gate: its cells start at their legend height and drop to `open` when a wheel wakes. */
export interface GateDef {
  char: string;
  /** Height of the channel floor once open. */
  open: number;
  /** The wheel whose waking opens it. */
  wheel: number;
  /** Which way the water crosses it. */
  axis: 'x' | 'z';
}

/** The sea at the edge of a table, rising and falling. Water that leaves the region is made up by the tide. */
export interface TideDef extends Rect {
  low: number;
  high: number;
  /** Seconds from low water to low water. */
  period: number;
}

/** One move of a known solution: hold this tilt (world x east, z south, as fractions of the steepest) for seconds. */
export type Move = [seconds: number, x: number, z: number];

export interface TableDef {
  id: string;
  name: string;
  caption: string;
  goods: Goods;
  map: string[];
  legend: Record<string, CellType>;
  wheels: WheelDef[];
  /** Stacks of goods: the map cells of each footprint. */
  stores: Rect[];
  /** Water at the start: each rectangle filled to a surface height. */
  fills: (Rect & { level: number })[];
  /** Lamps: x, z, the wheel that lights them, and the height they stand on. */
  lamps: [number, number, number, number][];
  /** Floating debris: world-space areas to scatter it in, how many pieces in each, and of what (cycled). */
  debris: { x0: number; z0: number; x1: number; z1: number; n: number; kinds?: DebrisKind[] }[];
  gates?: GateDef[];
  tide?: TideDef;
  /** Time of day at the start and once every wheel is turning (0 morning, 0.4 noon, 0.75 afternoon, 1 dusk). */
  sky?: [number, number];
  /** A careful line that wakes every wheel and keeps the goods dry; the tests replay it. */
  solution: Move[];
  /** The obvious hasty line, which the tests check gets something wet: proof the table has a catch. */
  blunder: Move[];
  /** Houses, trees and frames, and (into the second builder) the windows that light up at the end. */
  decorate(g: GeoBuilder, windows: GeoBuilder): void;
  endTitle: string;
  endText: string;
}

/** A table definition with its sizes and lookups worked out. */
export class Table {
  readonly cols: number;
  readonly rows: number;
  readonly width: number;
  readonly depth: number;

  constructor(readonly def: TableDef) {
    this.cols = def.map[0].length;
    this.rows = def.map.length;
    this.width = this.cols * CELL;
    this.depth = this.rows * CELL;
    def.map.forEach((row, r) => {
      if (row.length !== this.cols) throw new Error(`${def.id}: row ${r} is ${row.length} wide, not ${this.cols}`);
      for (const ch of row) if (!def.legend[ch]) throw new Error(`${def.id}: no legend for '${ch}' in row ${r}`);
    });
  }

  cellAt(c: number, r: number): CellType {
    return this.def.legend[this.def.map[r][c]];
  }

  /** Terrain heights at simulation resolution. */
  simTerrain(): { nx: number; nz: number; dx: number; terrain: Float32Array } {
    const nx = this.cols * SUB;
    const nz = this.rows * SUB;
    const terrain = new Float32Array(nx * nz);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) terrain[j * nx + i] = this.cellAt(Math.floor(i / SUB), Math.floor(j / SUB)).height;
    return { nx, nz, dx: CELL / SUB, terrain };
  }

  /** A wheel's channel in map cells, and the simulation edges its flow is measured across. */
  wheelSpan(w: WheelDef): Rect & { edge: number; from: number; to: number } {
    let c0 = 99, r0 = 99, c1 = -1, r1 = -1;
    this.def.map.forEach((row, r) => [...row].forEach((ch, c) => {
      if (ch !== w.char) return;
      c0 = Math.min(c0, c);
      r0 = Math.min(r0, r);
      c1 = Math.max(c1, c);
      r1 = Math.max(r1, r);
    }));
    if (c1 < 0) throw new Error(`${this.def.id}: no channel '${w.char}' for ${w.name}`);
    // Measure at the middle of the channel: the edge between its two halves.
    if (w.axis === 'z') return { c0, r0, c1, r1, edge: r0 * SUB + (SUB * (r1 - r0 + 1)) / 2 - 1, from: c0 * SUB, to: (c1 + 1) * SUB - 1 };
    return { c0, r0, c1, r1, edge: c0 * SUB + (SUB * (c1 - c0 + 1)) / 2 - 1, from: r0 * SUB, to: (r1 + 1) * SUB - 1 };
  }
}

/** Fill a simulation with the table's starting water. */
export function fillTable(table: Table, d: { fill(i0: number, j0: number, i1: number, j1: number, level: number): void }): void {
  for (const f of table.def.fills) d.fill(f.c0 * SUB, f.r0 * SUB, (f.c1 + 1) * SUB - 1, (f.r1 + 1) * SUB - 1, f.level);
}
