import type { CompiledDistrict } from '../data/compile';
import { hint as solveHint, type HintResult } from '../sim/solver';
import type { WaterState } from '../sim/types';
import { Network, SIM_DT, type SimFrame } from '../sim/water';

export type GameEvent =
  | { type: 'gate'; conn: number; open: boolean; rewinding: boolean }
  | { type: 'flowStart'; conn: number }
  | { type: 'settled' }
  | { type: 'rewind' }
  | { type: 'rewound' }
  | { type: 'beatSolved'; beat: number }
  | { type: 'beatStart'; beat: number }
  | { type: 'districtSolved' }
  | { type: 'refused'; conn: number; reason: 'locked' | 'busy' | 'weir' };

interface Move {
  /** The settled state before the move. */
  before: WaterState;
  conn: number;
}

interface Playback {
  frames: SimFrame[];
  /** Fractional frame index. */
  t: number;
  /** Frames per second of game time. */
  rate: number;
  reverse: boolean;
  /** Seconds to wait before the water starts (lets the gate visibly open first). */
  delay: number;
  done: () => void;
}

/** Saved progress for one district. Moves are replayed from the beat's entry state (the sim is deterministic). */
export interface DistrictSave {
  v: 1;
  district: string;
  beat: number;
  entry: { volumes: number[]; open: boolean[] };
  moves: number[];
  done: boolean;
}

/**
 * How long a flow takes on screen. Real settle times run from a fraction of a second to ~16 s (long cascades down
 * the leat); the game compresses the long ones so nothing makes you wait, while short pours keep their weight.
 */
export function displaySeconds(rawSeconds: number): number {
  if (rawSeconds <= 1.6) return Math.max(rawSeconds, 0.6);
  return Math.min(5.2, 1.6 + (rawSeconds - 1.6) * 0.3);
}

/**
 * The rules of play for one district: the logical (always settled) water state, the beat in progress, the move
 * history for unlimited rewind, and playback of the recorded flow so the screen shows water actually moving.
 * Knows nothing about rendering or the DOM: it emits events and exposes display levels and flows.
 */
export class Game {
  readonly net: Network;
  beat = 0;
  /** The logical state: always settled. */
  state: WaterState;
  /** Where the current beat began. */
  entry: WaterState;
  readonly history: Move[] = [];
  readonly displayLevels: Float32Array;
  readonly displayFlows: Float32Array;
  private playback: Playback | null = null;
  private pending: number | null = null;
  private listeners: ((e: GameEvent) => void)[] = [];
  /** Waiting for the presentation to finish celebrating a solved beat before the next begins. */
  banking = false;
  finished = false;

  constructor(readonly cd: CompiledDistrict) {
    this.net = new Network(cd.puzzle);
    this.state = this.net.initialState();
    this.entry = this.net.clone(this.state);
    this.displayLevels = Float32Array.from(this.net.levels(this.state));
    this.displayFlows = new Float32Array(this.net.connections.length);
  }

  on(fn: (e: GameEvent) => void): void {
    this.listeners.push(fn);
  }

  private emit(e: GameEvent): void {
    for (const fn of this.listeners) fn(e);
  }

  get beatCount(): number {
    return this.cd.puzzle.beats.length;
  }

  /** Connection indices of the gates the player may turn right now. */
  get activeGates(): number[] {
    if (this.finished || this.banking) return [];
    return this.cd.puzzle.beats[this.beat].gates.map((id) => this.net.conn(id));
  }

  get busy(): boolean {
    return this.playback !== null;
  }

  get canRewind(): boolean {
    return !this.banking && !this.finished && (this.history.length > 0 || (this.playback !== null && !this.playback.reverse));
  }

  /** Turn a gate. Returns false if it can't be turned now. Taps during a flow are queued and the flow hurries. */
  tap(conn: number): boolean {
    if (!this.net.isGate[conn]) {
      this.emit({ type: 'refused', conn, reason: 'weir' });
      return false;
    }
    if (!this.activeGates.includes(conn)) {
      this.emit({ type: 'refused', conn, reason: 'locked' });
      return false;
    }
    if (this.playback) {
      if (this.playback.reverse || this.pending !== null) {
        this.emit({ type: 'refused', conn, reason: 'busy' });
        return false;
      }
      this.pending = conn;
      this.playback.rate *= 5;
      return true;
    }
    this.apply(conn);
    return true;
  }

  private apply(conn: number): void {
    const before = this.state;
    const toggled = this.net.withToggled(before, conn);
    const sim = this.net.simulate(toggled, { record: true });
    this.history.push({ before, conn });
    this.state = sim.final;
    this.emit({ type: 'gate', conn, open: toggled.open[conn], rewinding: false });
    const raw = sim.frames.length * SIM_DT;
    if (sim.steps === 0) {
      this.afterSettle();
      return;
    }
    this.emit({ type: 'flowStart', conn });
    this.playback = {
      frames: sim.frames,
      t: 0,
      rate: sim.frames.length / displaySeconds(raw),
      reverse: false,
      delay: toggled.open[conn] ? 0.35 : 0.1,
      done: () => this.afterSettle(),
    };
  }

  private afterSettle(): void {
    this.playback = null;
    this.displayFlows.fill(0);
    this.displayLevels.set(this.net.levels(this.state));
    this.emit({ type: 'settled' });
    if (this.net.beatSolved(this.state, this.beat)) {
      this.pending = null;
      this.banking = true;
      this.emit({ type: 'beatSolved', beat: this.beat });
      return;
    }
    if (this.pending !== null) {
      const c = this.pending;
      this.pending = null;
      this.apply(c);
    }
  }

  /** Undo the last move: the water runs back up where it came from, then the gate turns back. */
  rewind(): boolean {
    if (!this.canRewind) return false;
    this.pending = null;
    const last = this.history[this.history.length - 1];
    const finish = () => {
      this.history.pop();
      this.state = last.before;
      this.playback = null;
      this.displayFlows.fill(0);
      this.displayLevels.set(this.net.levels(this.state));
      this.emit({ type: 'gate', conn: last.conn, open: last.before.open[last.conn], rewinding: true });
      this.emit({ type: 'rewound' });
    };
    this.emit({ type: 'rewind' });
    if (this.playback && !this.playback.reverse) {
      // Mid-flow: just run the tape backwards from here.
      this.playback.reverse = true;
      this.playback.delay = 0;
      this.playback.rate = Math.max(this.playback.rate, this.playback.frames.length / 1.4) * 1.6;
      this.playback.done = finish;
      return true;
    }
    const sim = this.net.simulate(this.net.withToggled(last.before, last.conn), { record: true });
    if (sim.steps === 0) {
      finish();
      return true;
    }
    this.playback = {
      frames: sim.frames,
      t: sim.frames.length - 1,
      rate: sim.frames.length / Math.max(1.1, displaySeconds(sim.frames.length * SIM_DT) * 0.55),
      reverse: true,
      delay: 0,
      done: finish,
    };
    return true;
  }

  /** The next gate on a shortest solution, or `stuck` if this beat can no longer be solved without rewinding. */
  hint(): HintResult | null {
    if (this.banking || this.finished || this.playback) return null;
    return solveHint(this.net, this.beat, this.state);
  }

  /** Start the next beat (called by the presentation once it has celebrated the last one). */
  advance(): void {
    if (!this.banking) return;
    this.banking = false;
    this.history.length = 0;
    if (this.beat + 1 >= this.beatCount) {
      this.finished = true;
      this.emit({ type: 'districtSolved' });
      return;
    }
    this.beat++;
    this.entry = this.net.clone(this.state);
    this.emit({ type: 'beatStart', beat: this.beat });
  }

  update(dt: number): void {
    const p = this.playback;
    if (!p) return;
    if (p.delay > 0) {
      p.delay -= dt;
      return;
    }
    const last = p.frames.length - 1;
    p.t += (p.reverse ? -1 : 1) * p.rate * dt;
    const t = Math.max(0, Math.min(last, p.t));
    const i = Math.min(last - 1, Math.floor(t));
    const f = t - i;
    const a = p.frames[Math.max(0, i)];
    const b = p.frames[Math.min(last, i + 1)];
    for (let k = 0; k < this.displayLevels.length; k++) this.displayLevels[k] = a.levels[k] + (b.levels[k] - a.levels[k]) * f;
    for (let k = 0; k < this.displayFlows.length; k++) this.displayFlows[k] = (a.flows[k] + (b.flows[k] - a.flows[k]) * f) * (p.reverse ? -1 : 1);
    if ((!p.reverse && p.t >= last) || (p.reverse && p.t <= 0)) p.done();
  }

  // ---- Saving.

  toSave(): DistrictSave {
    return {
      v: 1,
      district: this.cd.def.id,
      beat: this.beat,
      entry: { volumes: Array.from(this.entry.volumes), open: [...this.entry.open] },
      moves: this.history.map((m) => m.conn),
      done: this.finished,
    };
  }

  /** Restore a save by replaying its moves. Returns false (and leaves the game fresh) if it doesn't fit this district. */
  load(save: DistrictSave): boolean {
    try {
      if (save.v !== 1 || save.district !== this.cd.def.id) return false;
      const n = this.net.basins.length;
      const nc = this.net.connections.length;
      if (save.entry.volumes.length !== n || save.entry.open.length !== nc || save.beat < 0 || save.beat >= this.beatCount) return false;
      let state: WaterState = this.net.settle({ volumes: save.entry.volumes.slice(), open: save.entry.open.slice() });
      this.entry = this.net.clone(state);
      this.history.length = 0;
      const beatGates = this.cd.puzzle.beats[save.beat].gates.map((id) => this.net.conn(id));
      for (const c of save.moves) {
        if (!beatGates.includes(c)) return false;
        const before = state;
        state = this.net.settle(this.net.withToggled(state, c));
        this.history.push({ before, conn: c });
      }
      this.beat = save.beat;
      this.state = state;
      this.finished = save.done;
      this.banking = false;
      this.displayLevels.set(this.net.levels(state));
      // A save made just as a beat was solved: bank it now.
      if (!this.finished && this.net.beatSolved(state, this.beat)) {
        this.banking = true;
        this.advance();
      }
      return true;
    } catch {
      return false;
    }
  }
}
