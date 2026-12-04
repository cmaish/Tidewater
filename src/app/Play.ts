import * as THREE from 'three';
import type { CompiledDistrict } from '../data/compile';
import { Game, type GameEvent } from '../game/Game';
import type { Progress } from '../game/Progress';
import { DistrictView } from '../render/DistrictView';
import { Pours } from '../render/Pours';
import type { Stage } from '../render/Stage';
import { Debug } from '../ui/Debug';
import { Hud } from '../ui/Hud';

/** Things that make sound or buzz. The audio engine implements these; until then they are silent. */
export interface Cues {
  gate(open: boolean, pan: number): void;
  refuse(): void;
  /** Called every frame with the total pour intensity. */
  pour(loudness: number): void;
  rewind(): void;
  beatSolved(beat: number): void;
  hint(): void;
}

export const silentCues: Cues = { gate() {}, refuse() {}, pour() {}, rewind() {}, beatSolved() {}, hint() {} };

const TAP_RADIUS = 46;
const BANK_SECONDS = 3.4;

/**
 * Plays one district: connects the rules (Game) to the diorama (DistrictView), the pours, the HUD, input, the
 * camera and the save file. The finale and other set pieces hook in through `onDistrictSolved`.
 */
export class Play {
  readonly game: Game;
  readonly pours: Pours;
  readonly hud: Hud;
  readonly debug: Debug;
  cues: Cues = silentCues;
  haptics = true;
  /** Runs when the last beat is banked. */
  onDistrictSolved: () => void = () => {};
  private restore: number[];
  private restoreTarget: number[];
  private hintGate = -1;
  private hintTime = 0;
  private bankTimer = -1;
  private time = 0;
  active = true;
  /** Finale: a steady run of water out to sea and the fountains playing (0..1, eased). */
  finaleFlow = 0;
  finaleFlowTarget = 0;
  /** Gulls are about: the audio adds their calls. */
  gullsOut = false;
  private flows: Float32Array;
  /** Open connections that empty into the sea: the finale keeps a little water running through them. */
  private outfalls: { conn: number; sign: number }[] = [];
  private fountains: { pos: THREE.Vector3; beat: number }[] = [];

  constructor(
    readonly stage: Stage,
    readonly view: DistrictView,
    readonly cd: CompiledDistrict,
    private progress: Progress,
    ui: HTMLElement,
  ) {
    this.game = new Game(cd);
    this.pours = new Pours(view, stage.global);
    this.hud = new Hud(ui, {
      onRewind: () => this.rewind(),
      onHint: () => this.hint(),
      onMenu: () => this.onMenu(),
    });
    this.debug = new Debug(ui, stage, view, this.game);
    this.restore = cd.def.beats.map(() => 0);
    this.restoreTarget = cd.def.beats.map(() => 0);
    this.hud.setDistrict(cd.def.name);
    this.flows = new Float32Array(cd.puzzle.connections.length);
    const net = this.game.net;
    cd.puzzle.connections.forEach((c, i) => {
      const a = net.isSea[net.basinIndex.get(c.a)!];
      const b = net.isSea[net.basinIndex.get(c.b)!];
      if (a !== b) this.outfalls.push({ conn: i, sign: b ? 1 : -1 });
    });
    const w = cd.grid.w;
    for (const p of cd.def.props) {
      if (p.kind !== 'fountain') continue;
      const cx = Math.floor(p.at[0]);
      const cz = Math.floor(p.at[1]);
      this.fountains.push({ pos: new THREE.Vector3(p.at[0], cd.grid.ground[cz * w + cx] + 0.62, p.at[1]), beat: view.dio.cellBeat[cz * w + cx] });
    }

    const saved = progress.district(cd.def.id);
    if (saved) this.game.load(saved);
    this.syncFromGame(true);
    this.game.on((e) => this.onEvent(e));
  }

  onMenu: () => void = () => {};

  /** Snap every visual to the game's current state (after loading). */
  syncFromGame(instant: boolean): void {
    const g = this.game;
    g.net.connections.forEach((_, c) => this.view.gates.setOpen(c, g.state.open[c], instant));
    this.view.setLevels(g.displayLevels, true);
    this.view.resetMarks();
    const banked = g.finished ? g.beatCount : g.beat;
    for (let b = 0; b < g.beatCount; b++) {
      this.restoreTarget[b] = b < banked ? 1 : 0;
      if (instant) this.restore[b] = this.restoreTarget[b];
      this.view.setBeatRestore(b, this.restore[b]);
    }
    this.stage.sky.target = this.dayFor(banked);
    if (instant) this.stage.sky.value = this.stage.sky.target;
    this.refreshHud();
  }

  /** Bring a beat's colour back (the finale uses this for every street at once). */
  restoreBeat(beat: number): void {
    if (beat >= 0 && beat < this.restoreTarget.length) this.restoreTarget[beat] = 1;
  }

  /** Morning at the start, late afternoon by the last beat; the finale takes it on to dusk. */
  dayFor(banked: number): number {
    return 0.04 + 0.68 * (banked / this.game.beatCount);
  }

  private refreshHud(): void {
    const g = this.game;
    if (g.finished) this.hud.setBeat('Restored', 'The harbour is dry again. Stay as long as you like.', g.beatCount, g.beatCount, g.beatCount);
    else {
      const beat = this.cd.def.beats[g.beat];
      this.hud.setBeat(beat.name, beat.caption, g.beat, g.beatCount, g.beat);
    }
    this.hud.setRewind(g.canRewind);
    this.hud.setHint(!g.finished && !g.banking);
  }

  get focus() {
    const g = this.game;
    return g.finished ? this.cd.def.camera.overview : this.cd.def.beats[g.beat].focus;
  }

  private onEvent(e: GameEvent): void {
    const g = this.game;
    switch (e.type) {
      case 'gate': {
        this.view.gates.setOpen(e.conn, e.open);
        const gv = this.view.gates.gates.find((x) => x.conn === e.conn);
        const pan = gv ? THREE.MathUtils.clamp((this.stage.toScreen(this.world(gv.anchor)).x / this.stage.width) * 2 - 1, -1, 1) : 0;
        this.cues.gate(e.open, pan);
        if (!e.rewinding) this.buzz(12);
        if (e.conn === this.hintGate) this.clearHint();
        break;
      }
      case 'settled':
        this.save();
        break;
      case 'rewind':
        this.cues.rewind();
        this.hud.nudgeRewind(false);
        this.clearHint();
        break;
      case 'rewound':
        this.save();
        break;
      case 'beatSolved': {
        const beat = this.cd.def.beats[e.beat];
        this.hud.toast(e.beat === g.beatCount - 1 ? `${beat.name} is dry. The harbour is clear.` : `${beat.name} is dry.`);
        this.restoreTarget[e.beat] = 1;
        this.stage.sky.target = this.dayFor(e.beat + 1);
        this.cues.beatSolved(e.beat);
        this.buzz([10, 60, 18]);
        this.clearHint();
        this.bankTimer = BANK_SECONDS;
        break;
      }
      case 'beatStart': {
        const beat = this.cd.def.beats[e.beat];
        this.stage.rig.flyTo(beat.focus, 2.2, this.view.origin);
        this.save();
        break;
      }
      case 'districtSolved':
        this.save();
        this.onDistrictSolved();
        break;
      case 'refused':
        if (e.reason === 'locked') {
          const beatOf = this.cd.def.beats.findIndex((b) => b.gates.includes(this.cd.puzzle.connections[e.conn].id));
          this.hud.toast(beatOf >= 0 && beatOf < g.beat ? 'That gate’s work is done.' : 'Not that one yet. Start where the water is highest.');
          this.cues.refuse();
          this.buzz(6);
        }
        break;
    }
    this.refreshHud();
  }

  private save(): void {
    this.progress.setDistrict(this.game.toSave());
  }

  private buzz(pattern: number | number[]): void {
    if (!this.haptics) return;
    try {
      navigator.vibrate?.(pattern);
    } catch {
      // Not supported: fine.
    }
  }

  private world(local: THREE.Vector3): THREE.Vector3 {
    return local.clone().add(new THREE.Vector3(this.view.origin[0], 0, this.view.origin[1]));
  }

  /** Find the gate nearest a screen point: distance to the gate's upright (sill to wheel) in screen space. */
  pickGate(x: number, y: number): { conn: number; dist: number } | null {
    let best: { conn: number; dist: number } | null = null;
    const p = new THREE.Vector2(x, y);
    for (const gv of this.view.gates.gates) {
      if (!gv.isGate) continue;
      const a = this.stage.toScreen(this.world(gv.mouth));
      const b = this.stage.toScreen(this.world(gv.anchor).setY(gv.anchor.y + 0.95));
      const ab = b.clone().sub(a);
      const t = THREE.MathUtils.clamp(p.clone().sub(a).dot(ab) / Math.max(1e-6, ab.lengthSq()), 0, 1);
      const d = a.clone().addScaledVector(ab, t).distanceTo(p);
      if (!best || d < best.dist) best = { conn: gv.conn, dist: d };
    }
    return best;
  }

  /** A tap on the table. Returns true if it hit a gate. */
  tap(x: number, y: number): boolean {
    if (!this.active) return false;
    const g = this.game;
    // Prefer the playable gates: a slightly generous radius for them, a tight one for the rest.
    let best: { conn: number; dist: number } | null = null;
    const p = new THREE.Vector2(x, y);
    for (const c of g.activeGates) {
      const hit = this.pickOne(c, p);
      if (hit < TAP_RADIUS && (!best || hit < best.dist)) best = { conn: c, dist: hit };
    }
    if (!best) {
      const any = this.pickGate(x, y);
      if (any && any.dist < TAP_RADIUS * 0.6) best = any;
    }
    if (!best) return false;
    g.tap(best.conn);
    return true;
  }

  private pickOne(conn: number, p: THREE.Vector2): number {
    const gv = this.view.gates.gates.find((x) => x.conn === conn)!;
    const a = this.stage.toScreen(this.world(gv.mouth));
    const b = this.stage.toScreen(this.world(gv.anchor).setY(gv.anchor.y + 0.95));
    const ab = b.clone().sub(a);
    const t = THREE.MathUtils.clamp(p.clone().sub(a).dot(ab) / Math.max(1e-6, ab.lengthSq()), 0, 1);
    return a.clone().addScaledVector(ab, t).distanceTo(p);
  }

  /** Debug and screenshots: solve every remaining beat instantly by following hints. */
  skipToEnd(stopBeforeLast = false): void {
    const g = this.game;
    let guard = 0;
    while (!g.finished && guard++ < 200) {
      if (stopBeforeLast && g.beat === g.beatCount - 1 && !g.banking) break;
      if (g.banking) {
        this.bankTimer = -1;
        g.advance();
        continue;
      }
      const h = g.hint();
      if (!h || h.gate < 0) break;
      g.tap(h.gate);
      for (let i = 0; i < 4000 && g.busy; i++) g.update(1 / 30);
    }
    this.syncFromGame(true);
  }

  rewind(): void {
    if (!this.active) return;
    if (!this.game.rewind()) this.hud.toast('Back at the start of this street.');
  }

  hint(): void {
    if (!this.active) return;
    const g = this.game;
    if (g.busy) {
      this.hud.toast('Let the water settle first.');
      return;
    }
    const h = g.hint();
    if (!h) return;
    this.cues.hint();
    this.hud.showCaption();
    if (h.stuck) {
      this.hud.nudgeRewind(true);
      this.hud.toast('The water can’t all leave from here. Rewind a step or two.', 4.5);
      return;
    }
    if (h.gate < 0) return;
    this.hintGate = h.gate;
    this.hintTime = 12;
    // If the gate is off screen, bring it into view.
    const gv = this.view.gates.gates.find((x) => x.conn === h.gate)!;
    const s = this.stage.toScreen(this.world(gv.anchor));
    if (s.x < this.stage.width * 0.12 || s.x > this.stage.width * 0.88 || s.y < this.stage.height * 0.18 || s.y > this.stage.height * 0.8) {
      this.stage.rig.flyTo({ x: gv.anchor.x, z: gv.anchor.z, zoom: Math.max(0.8, this.stage.rig.goal.zoom) }, 1.2, this.view.origin);
    }
  }

  private clearHint(): void {
    this.hintGate = -1;
    this.hintTime = 0;
  }

  update(dt: number): void {
    this.time += dt;
    const g = this.game;
    g.update(dt);
    this.view.setLevels(g.displayLevels);
    // Gate markers: soft rings over the playable gates while the water is still; the hint shimmers.
    const active = g.activeGates;
    for (const gv of this.view.gates.gates) {
      const want = this.active && active.includes(gv.conn) && !g.busy ? 1 : 0;
      gv.highlight += (want - gv.highlight) * Math.min(1, dt * 4);
      const shimmer = gv.conn === this.hintGate ? 1 : 0;
      gv.shimmer += (shimmer - gv.shimmer) * Math.min(1, dt * 3);
    }
    if (this.hintTime > 0) {
      this.hintTime -= dt;
      if (this.hintTime <= 0) this.clearHint();
    }
    // Colour seeps back into a street's surroundings once it is banked.
    for (let b = 0; b < this.restore.length; b++) {
      const d = this.restoreTarget[b] - this.restore[b];
      if (Math.abs(d) > 1e-4) {
        this.restore[b] += Math.sign(d) * Math.min(Math.abs(d), dt / 2.8);
        this.view.setBeatRestore(b, this.restore[b] * this.restore[b] * (3 - 2 * this.restore[b]));
      }
    }
    if (this.bankTimer > 0) {
      this.bankTimer -= dt;
      if (this.bankTimer <= 0) g.advance();
    }
    this.finaleFlow += (this.finaleFlowTarget - this.finaleFlow) * Math.min(1, dt * 0.6);
    this.flows.set(g.displayFlows);
    if (this.finaleFlow > 0.01) {
      for (const o of this.outfalls) if (g.state.open[o.conn]) this.flows[o.conn] += o.sign * 0.3 * this.finaleFlow;
    }
    for (const f of this.fountains) {
      const amt = Math.max(this.finaleFlow, f.beat >= 0 ? this.restore[f.beat] ?? 0 : 0);
      if (amt > 0.05) this.pours.fountain(f.pos.x, f.pos.y, f.pos.z, amt, dt);
    }
    this.pours.update(dt, this.flows, this.stage.global.uTime.value, this.stage.dpr);
    this.cues.pour(this.pours.loudness);
    this.hud.setRewind(g.canRewind);
    this.debug.update(dt);
  }
}
