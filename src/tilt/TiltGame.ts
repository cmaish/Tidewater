import { CELL, SUB, Table, fillTable, type Move } from './table';
import { TiltSim } from './TiltSim';

/** Steepest tilt of the table, as a slope. */
export const K = Math.tan((12 * Math.PI) / 180);
export const STEP = 1 / 120;
/** Water this deep on a stack of goods soaks it. */
export const SOAK = 0.03;
/** Seconds the water has to settle after the last wheel wakes, goods still counting, before the table is done. */
export const SETTLE = 2.5;
/** Seconds a gate takes to open. */
const GATE_TIME = 1.6;

export type GameEvent = { type: 'wake'; wheel: number } | { type: 'soak'; store: number } | { type: 'gate'; gate: number } | { type: 'done' };

interface Gate {
  cells: number[];
  closed: number;
  open: number;
  wheel: number;
  /** 0 shut … 1 open. */
  t: number;
}

interface Sea {
  cells: number[];
  low: number;
  high: number;
  /** The middle of the sea, in world units: the tilted surface pivots about it. */
  x: number;
  z: number;
  period: number;
}

/**
 * The rules of a tilt table, apart from drawing it: the water, the wheels and the power through them, the goods
 * and whether they're wet, sluice gates that open as wheels wake, and the tide. The game and the tests both drive
 * it, so a table's known solution is checked against exactly what the player plays.
 */
export class TiltGame {
  readonly sim: TiltSim;
  readonly spans: ReturnType<Table['wheelSpan']>[];
  readonly power: number[];
  readonly awake: boolean[];
  readonly soaked: boolean[];
  /** Mean flow through each wheel over the last advance (volume per second, signed). */
  readonly flows: number[];
  readonly gates: Gate[] = [];
  private sea: Sea | null = null;
  private storeCells: number[][];
  time = 0;
  tideLevel = 0;
  finished = false;
  /** When the last wheel woke, in game time. */
  private finishedAt = 0;
  /** The eased pull `play` last left the table at, so a plan can be played a move at a time. */
  private pull = [0, 0];
  private acc = 0;

  constructor(readonly table: Table) {
    const t = table.simTerrain();
    this.sim = new TiltSim(t.nx, t.nz, t.dx, t.terrain);
    const { def } = table;
    this.spans = def.wheels.map((w) => table.wheelSpan(w));
    this.power = def.wheels.map(() => 0);
    this.awake = def.wheels.map(() => false);
    this.flows = def.wheels.map(() => 0);
    this.soaked = def.stores.map(() => false);
    const cellsOf = (test: (c: number, r: number) => boolean) => {
      const out: number[] = [];
      for (let j = 0; j < t.nz; j++) for (let i = 0; i < t.nx; i++) if (test(Math.floor(i / SUB), Math.floor(j / SUB))) out.push(j * t.nx + i);
      return out;
    };
    this.storeCells = def.stores.map((s) => cellsOf((c, r) => c >= s.c0 && c <= s.c1 && r >= s.r0 && r <= s.r1));
    for (const g of def.gates ?? []) {
      const closed = def.legend[g.char].height;
      this.gates.push({ cells: cellsOf((c, r) => def.map[r][c] === g.char), closed, open: g.open, wheel: g.wheel, t: 0 });
    }
    if (def.tide) {
      const s = def.tide;
      const cells = cellsOf((c, r) => c >= s.c0 && c <= s.c1 && r >= s.r0 && r <= s.r1);
      this.sea = { cells, low: s.low, high: s.high, period: s.period, x: ((s.c0 + s.c1 + 1) / 2) * CELL, z: ((s.r0 + s.r1 + 1) / 2) * CELL };
    }
    this.reset();
  }

  reset(): void {
    const { sim } = this;
    sim.d.fill(0);
    sim.qx.fill(0);
    sim.qz.fill(0);
    for (const g of this.gates) {
      g.t = 0;
      for (const k of g.cells) sim.b[k] = g.closed;
    }
    this.time = 0;
    this.acc = 0;
    this.finished = false;
    this.pull = [0, 0];
    fillTable(this.table, sim);
    if (this.sea) {
      this.tideLevel = this.sea.low;
      for (const k of this.sea.cells) sim.d[k] = Math.max(sim.d[k], this.tideLevel - sim.b[k]);
    }
    this.power.fill(0);
    this.awake.fill(false);
    this.flows.fill(0);
    this.soaked.fill(false);
  }

  /** The tide's height at a time: low water at the start, high water half a period later. */
  tideAt(time: number): number {
    if (!this.sea) return 0;
    const { low, high, period } = this.sea;
    return low + (high - low) * (0.5 - 0.5 * Math.cos((2 * Math.PI * time) / period));
  }

  /** Rising (1), falling (-1). */
  tideRising(): boolean {
    return this.sea ? Math.sin((2 * Math.PI * this.time) / this.sea.period) > 0 : false;
  }

  /** Run as many fixed steps as dt allows (at most maxSteps) with the table tilted by (sx, sz). */
  advance(dt: number, sx: number, sz: number, maxSteps = 6): GameEvent[] {
    const events: GameEvent[] = [];
    this.acc = Math.min(this.acc + dt, STEP * maxSteps);
    this.flows.fill(0);
    let n = 0;
    while (this.acc >= STEP) {
      this.step(sx, sz, events);
      this.acc -= STEP;
      n++;
    }
    if (n) for (let w = 0; w < this.flows.length; w++) this.flows[w] /= n;
    return events;
  }

  private step(sx: number, sz: number, events: GameEvent[]): void {
    const { sim, table } = this;
    const { wheels } = table.def;
    this.time += STEP;
    // Gates swing open once their wheel is awake.
    for (const [i, g] of this.gates.entries()) {
      if (!this.awake[g.wheel] || g.t >= 1) continue;
      if (g.t === 0) events.push({ type: 'gate', gate: i });
      g.t = Math.min(1, g.t + STEP / GATE_TIME);
      const f = g.t * g.t * (3 - 2 * g.t);
      for (const k of g.cells) sim.b[k] = g.closed + (g.open - g.closed) * f;
    }
    if (this.sea) this.tide(sx, sz);
    sim.step(STEP, sx, sz);
    this.spans.forEach((sp, w) => {
      const q = wheels[w].axis === 'z' ? sim.flowZ(sp.edge, sp.from, sp.to) : sim.flowX(sp.edge, sp.from, sp.to);
      this.flows[w] += q;
      this.power[w] += Math.abs(q) * STEP;
      if (!this.awake[w] && this.power[w] >= wheels[w].target) {
        this.awake[w] = true;
        events.push({ type: 'wake', wheel: w });
        if (!this.finished && this.awake.every((a) => a)) {
          this.finished = true;
          this.finishedAt = this.time;
          events.push({ type: 'done' });
        }
      }
    });
    // Once every wheel turns and the water has had a moment to settle, the table is done: what the water does
    // after that doesn't count against it.
    if (!this.finished || this.time < this.finishedAt + SETTLE) this.storeCells.forEach((cells, k) => {
      if (this.soaked[k]) return;
      for (const c of cells) {
        if (sim.d[c] > SOAK) {
          this.soaked[k] = true;
          events.push({ type: 'soak', store: k });
          return;
        }
      }
    });
  }

  /**
   * The tide comes in from the open sea at the edge of the table: hold the sea cells' surface at the tide's height,
   * tilted with the table about the middle of the sea, so they fill and drain like water open to the ocean.
   */
  private tide(sx: number, sz: number): void {
    const sea = this.sea!;
    const { sim } = this;
    const level = (this.tideLevel = this.tideAt(this.time));
    const rate = Math.min(1, STEP * 2.5);
    for (const k of sea.cells) {
      const x = ((k % sim.nx) + 0.5) * sim.dx, z = (Math.floor(k / sim.nx) + 0.5) * sim.dx;
      const want = Math.max(0, level - sx * (x - sea.x) - sz * (z - sea.z) - sim.b[k]);
      sim.d[k] += (want - sim.d[k]) * rate;
    }
  }

  /** Play a known solution from the start, as the tests do. Returns the events it raised. */
  play(moves: Move[]): GameEvent[] {
    const events: GameEvent[] = [];
    let [px, pz] = this.pull;
    const ease = 1 - Math.exp(-STEP * 7);
    for (const [secs, wx, wz] of moves) {
      for (let n = 0; n < Math.round(secs / STEP); n++) {
        px += (wx - px) * ease;
        pz += (wz - pz) * ease;
        // One step at a time, the same easing the game gives a held drag.
        events.push(...this.advance(STEP, -px * K, -pz * K, 1));
      }
    }
    this.pull = [px, pz];
    return events;
  }
}
