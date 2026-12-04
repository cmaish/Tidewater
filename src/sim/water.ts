import type { BasinSpec, ConnectionSpec, PuzzleSpec, WaterState } from './types';

/** Fixed simulation step, seconds. The game plays frames back at this rate, so logic and visuals agree. */
export const SIM_DT = 1 / 30;
/** Flow coefficient: volume per second per unit of head per unit of connection rate. */
export const FLOW_K = 4.5;
/** Minimum flow, volume per second, so a pour finishes in finite time instead of creeping. */
export const FLOW_MIN = 0.5;
/** When less than this much volume remains to move through a connection, it moves in one step. */
export const SNAP_VOLUME = 1e-3;
/** A street is clear when its water is at or below floor + this. */
export const CLEAR_EPS = 0.01;
/** Settled volumes are rounded to this, so equivalent states hash identically. */
const VOLUME_QUANTUM = 1e-6;
const LEVEL_TINY = 1e-9;
/** Level resolution used when hashing states for search (world units; 1 unit is roughly 4 m). */
export const KEY_LEVEL_QUANTUM = 0.005;
const MAX_STEPS = 60000;

/**
 * A compiled puzzle: index lookups and pure functions over WaterState.
 * Everything here is deterministic: the same state and toggle always settle to the same result.
 */
export class Network {
  readonly spec: PuzzleSpec;
  readonly basins: BasinSpec[];
  readonly connections: ConnectionSpec[];
  readonly basinIndex = new Map<string, number>();
  readonly connIndex = new Map<string, number>();
  /** Per connection: [a, b] basin indices. */
  readonly ends: Int32Array;
  readonly isSea: boolean[];
  readonly seaLevel: number[];
  readonly area: Float64Array;
  readonly floor: Float64Array;
  readonly sill: Float64Array;
  readonly rate: Float64Array;
  readonly isGate: boolean[];

  constructor(spec: PuzzleSpec) {
    this.spec = spec;
    this.basins = spec.basins;
    this.connections = spec.connections;
    spec.basins.forEach((b, i) => {
      if (this.basinIndex.has(b.id)) throw new Error(`Duplicate basin id "${b.id}"`);
      this.basinIndex.set(b.id, i);
    });
    spec.connections.forEach((c, i) => {
      if (this.connIndex.has(c.id)) throw new Error(`Duplicate connection id "${c.id}"`);
      this.connIndex.set(c.id, i);
    });
    const n = spec.basins.length;
    this.isSea = spec.basins.map((b) => b.kind === 'sea');
    this.seaLevel = spec.basins.map((b) => (b.kind === 'sea' ? b.initialLevel : NaN));
    this.area = Float64Array.from(spec.basins, (b) => (b.kind === 'sea' ? Infinity : b.area));
    this.floor = Float64Array.from(spec.basins, (b) => b.floor);
    this.ends = new Int32Array(spec.connections.length * 2);
    this.sill = Float64Array.from(spec.connections, (c) => c.sill);
    this.rate = Float64Array.from(spec.connections, (c) => c.rate ?? 1);
    this.isGate = spec.connections.map((c) => c.kind === 'gate');
    spec.connections.forEach((c, i) => {
      const a = this.basinIndex.get(c.a);
      const b = this.basinIndex.get(c.b);
      if (a === undefined) throw new Error(`Connection "${c.id}" references unknown basin "${c.a}"`);
      if (b === undefined) throw new Error(`Connection "${c.id}" references unknown basin "${c.b}"`);
      if (a === b) throw new Error(`Connection "${c.id}" joins basin "${c.a}" to itself`);
      if (this.isSea[a] && this.isSea[b]) throw new Error(`Connection "${c.id}" joins two seas`);
      this.ends[i * 2] = a;
      this.ends[i * 2 + 1] = b;
    });
    for (let i = 0; i < n; i++) {
      const b = spec.basins[i];
      if (b.kind !== 'sea' && !(b.area > 0)) throw new Error(`Basin "${b.id}" needs a positive area`);
      if (b.initialLevel < b.floor - 1e-9) throw new Error(`Basin "${b.id}" starts below its floor`);
    }
  }

  basin(id: string): number {
    const i = this.basinIndex.get(id);
    if (i === undefined) throw new Error(`Unknown basin "${id}"`);
    return i;
  }

  conn(id: string): number {
    const i = this.connIndex.get(id);
    if (i === undefined) throw new Error(`Unknown connection "${id}"`);
    return i;
  }

  /** The state described by the spec's initial levels and gate positions. */
  initialState(): WaterState {
    return {
      volumes: this.basins.map((b, i) => (this.isSea[i] ? 0 : (b.initialLevel - b.floor) * b.area)),
      open: this.connections.map((c) => c.kind === 'weir' || !!c.open),
    };
  }

  level(state: WaterState, i: number): number {
    return this.isSea[i] ? this.seaLevel[i] : this.floor[i] + state.volumes[i] / this.area[i];
  }

  levels(state: WaterState): number[] {
    return this.basins.map((_, i) => this.level(state, i));
  }

  /** Total water held in finite basins (the sea is excluded). */
  totalVolume(state: WaterState): number {
    let v = 0;
    for (let i = 0; i < this.basins.length; i++) if (!this.isSea[i]) v += state.volumes[i];
    return v;
  }

  isClear(state: WaterState, i: number): boolean {
    return state.volumes[i] <= CLEAR_EPS * this.area[i] + 1e-12;
  }

  /** True when every street of the beat is clear. */
  beatSolved(state: WaterState, beat: number): boolean {
    for (const id of this.spec.beats[beat].streets) if (!this.isClear(state, this.basin(id))) return false;
    return true;
  }

  /**
   * A canonical string for hashing settled states. Levels are quantised to KEY_LEVEL_QUANTUM, so states that
   * differ by less than that are treated as the same state. Without this, repeatedly opening and closing a gate
   * produces geometric sequences of ever-so-slightly different states and the search never closes.
   */
  key(state: WaterState): string {
    let s = '';
    for (let i = 0; i < state.volumes.length; i++) {
      if (this.isSea[i]) continue;
      s += Math.round(state.volumes[i] / this.area[i] / KEY_LEVEL_QUANTUM) + ',';
    }
    s += '|';
    for (let i = 0; i < state.open.length; i++) if (this.isGate[i]) s += state.open[i] ? '1' : '0';
    return s;
  }

  clone(state: WaterState): WaterState {
    return { volumes: state.volumes.slice(), open: state.open.slice() };
  }

  withToggled(state: WaterState, conn: number): WaterState {
    if (!this.isGate[conn]) throw new Error(`"${this.connections[conn].id}" is a weir and cannot be toggled`);
    const next = this.clone(state);
    next.open[conn] = !next.open[conn];
    return next;
  }

  /**
   * Volume that would move through connection c (from `src` to `dst`) to reach its steady state,
   * given the current levels. The source drops to the higher of the sill and the equalised level.
   */
  private transferLimit(src: number, dst: number, hs: number, hd: number, sill: number): number {
    if (this.isSea[src]) {
      // The sea pours in until the basin reaches sea level.
      return (hs - hd) * this.area[dst];
    }
    if (this.isSea[dst]) {
      return (hs - Math.max(sill, hd)) * this.area[src];
    }
    const as = this.area[src];
    const ad = this.area[dst];
    const equal = (hs * as + hd * ad) / (as + ad);
    return (hs - Math.max(sill, equal)) * as;
  }

  /**
   * Advance one fixed step. Connections are processed in order and each transfer is applied immediately
   * (Gauss–Seidel), and capped at its steady-state limit, so no transfer can overshoot.
   * Returns the absolute volume moved. `flows` (optional) receives signed flow per connection (+ means a→b).
   */
  step(state: WaterState, dt = SIM_DT, flows?: Float64Array): number {
    let moved = 0;
    const vol = state.volumes;
    for (let c = 0; c < this.connections.length; c++) {
      if (flows) flows[c] = 0;
      if (!state.open[c]) continue;
      const a = this.ends[c * 2];
      const b = this.ends[c * 2 + 1];
      const ha = this.level(state, a);
      const hb = this.level(state, b);
      if (Math.abs(ha - hb) <= LEVEL_TINY) continue;
      const aHigher = ha > hb;
      const src = aHigher ? a : b;
      const dst = aHigher ? b : a;
      const hs = aHigher ? ha : hb;
      const hd = aHigher ? hb : ha;
      const sill = this.sill[c];
      if (hs <= sill + LEVEL_TINY) continue;
      const limit = this.transferLimit(src, dst, hs, hd, sill);
      if (limit <= 0) continue;
      const head = hs - Math.max(hd, sill);
      let q = (FLOW_K * this.rate[c] * head + FLOW_MIN) * dt;
      if (q >= limit || limit - q < SNAP_VOLUME) q = limit;
      if (!this.isSea[src]) vol[src] = Math.max(0, vol[src] - q);
      if (!this.isSea[dst]) vol[dst] += q;
      moved += q;
      if (flows) flows[c] = aHigher ? q / dt : -q / dt;
    }
    return moved;
  }

  /** Round volumes so that equivalent settled states compare equal. */
  normalise(state: WaterState): WaterState {
    for (let i = 0; i < state.volumes.length; i++) {
      if (this.isSea[i]) {
        state.volumes[i] = 0;
        continue;
      }
      const v = Math.round(state.volumes[i] / VOLUME_QUANTUM) * VOLUME_QUANTUM;
      state.volumes[i] = v < VOLUME_QUANTUM ? 0 : v;
    }
    return state;
  }

  /** Run the flow until nothing moves. Returns a new, normalised, settled state. */
  settle(state: WaterState): WaterState {
    return this.simulate(state).final;
  }

  /**
   * Run the flow until nothing moves, optionally recording every step for animated playback.
   * The final state is exactly what the solver sees, so the animation always lands on the logical result.
   */
  simulate(start: WaterState, opts: { record?: boolean } = {}): SimResult {
    const state = this.clone(start);
    const nb = this.basins.length;
    const nc = this.connections.length;
    const frames: SimFrame[] = [];
    const maxLevels = new Float64Array(nb);
    for (let i = 0; i < nb; i++) maxLevels[i] = this.level(state, i);
    const flows = opts.record ? new Float64Array(nc) : undefined;
    const startTotal = this.totalVolume(state);
    let seaNet = 0; // volume gained by the sea(s)
    let steps = 0;
    if (opts.record) frames.push(this.frame(state, new Float64Array(nc)));
    for (; steps < MAX_STEPS; steps++) {
      const moved = this.step(state, SIM_DT, flows);
      for (let i = 0; i < nb; i++) {
        const h = this.level(state, i);
        if (h > maxLevels[i]) maxLevels[i] = h;
      }
      if (opts.record) frames.push(this.frame(state, flows!));
      if (moved <= 1e-12) break;
    }
    if (steps >= MAX_STEPS) throw new Error(`Water did not settle within ${MAX_STEPS} steps`);
    this.normalise(state);
    seaNet = startTotal - this.totalVolume(state);
    if (opts.record && frames.length) {
      // Make the last frame match the normalised final state exactly.
      frames[frames.length - 1] = this.frame(state, new Float64Array(nc));
    }
    return { final: state, frames, steps, maxLevels: Array.from(maxLevels), seaNet };
  }

  private frame(state: WaterState, flows: Float64Array): SimFrame {
    const levels = new Float32Array(this.basins.length);
    for (let i = 0; i < levels.length; i++) levels[i] = this.level(state, i);
    return { levels, flows: Float32Array.from(flows) };
  }

  /** True if no open connection would move water. */
  isSteady(state: WaterState): boolean {
    const probe = this.clone(state);
    return this.step(probe, SIM_DT) <= 1e-9;
  }
}

export interface SimFrame {
  /** Surface height per basin. */
  levels: Float32Array;
  /** Signed flow rate per connection, volume per second (+ means from a to b). */
  flows: Float32Array;
}

export interface SimResult {
  final: WaterState;
  /** One frame per SIM_DT step, first frame = start, last frame = final. Empty unless recorded. */
  frames: SimFrame[];
  steps: number;
  /** Highest surface each basin reached during the flow (for rim checks). */
  maxLevels: number[];
  /** Net volume that left the finite basins (into the sea; negative if the sea poured in). */
  seaNet: number;
}
