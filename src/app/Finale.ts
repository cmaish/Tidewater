import type { AudioEngine } from '../audio/AudioEngine';
import type { CameraFocus, ChoreoEvent } from '../data/types';
import type { DistrictView } from '../render/DistrictView';
import type { Life } from '../render/Life';
import type { Stage } from '../render/Stage';
import type { Play } from './Play';

export interface FinaleHooks {
  /** Show the found letter; resolves when it is folded away. */
  letter: () => Promise<void>;
  /** After the letter: the to-be-continued card. */
  end: () => void;
  /** Camera framing for the whole town (all districts on the table). */
  townFocus: CameraFocus;
}

/**
 * "Life returns": plays a district's finale script (data, see ChoreoEvent) once its last beat is banked.
 * `restoreInstant` puts a finished district straight into its evening state, for returning players.
 */
export class Finale {
  private t = -1;
  private next = 0;
  private events: ChoreoEvent[];
  private wave: { x: number; z: number; t: number; seconds: number } | null = null;
  private flicker = -1;
  private waiting = false;
  running = false;

  constructor(
    private stage: Stage,
    private play: Play,
    private view: DistrictView,
    private life: Life,
    private audio: AudioEngine,
    private hooks: FinaleHooks,
  ) {
    this.events = [...view.cd.def.finale].sort((a, b) => a.t - b.t);
  }

  start(): void {
    this.t = 0;
    this.next = 0;
    this.running = true;
    // Lamps stay dark through the dusk until the lanterns moment.
    this.stage.sky.lanternOverride = 0;
    this.play.hud.show(false);
    this.play.active = false;
  }

  private run(e: ChoreoEvent): void {
    const { stage, play, view, life, audio } = this;
    switch (e.type) {
      case 'pour':
        play.finaleFlowTarget = 1;
        break;
      case 'music':
        audio.setMusic(e.level);
        break;
      case 'camera': {
        const f = e.focus === 'overview' ? view.cd.def.camera.overview : e.focus === 'town' ? this.hooks.townFocus : e.focus;
        const origin: [number, number] = e.focus === 'town' ? [0, 0] : view.origin;
        stage.rig.flyTo(f, e.focus === 'town' ? 5 : 3.2, origin);
        break;
      }
      case 'dryWave':
        this.wave = { x: e.from[0] + view.origin[0], z: e.from[1] + view.origin[1], t: 0, seconds: e.seconds };
        break;
      case 'colour':
        if (e.beat === 'all') view.cd.def.beats.forEach((_, i) => play.restoreBeat(i));
        else play.restoreBeat(e.beat);
        break;
      case 'shutters':
        if (e.houses === 'all') view.houses.setShutters('all', true);
        else e.houses.forEach((h) => view.houses.setShutters(h, true));
        break;
      case 'lanterns':
        if (!e.houses || e.houses === 'all') view.houses.setLight('all', true);
        else e.houses.forEach((h) => view.houses.setLight(h, true));
        this.flicker = 0;
        break;
      case 'timeOfDay':
        stage.sky.target = e.value;
        break;
      case 'villagers':
        life.arrive(e.ids);
        break;
      case 'boats':
        life.boatsHome();
        break;
      case 'laundry':
        life.hangLaundry();
        break;
      case 'gulls':
        life.setGulls(e.count);
        play.gullsOut = true;
        break;
      case 'chime':
        audio.play('bell', { gain: 0.8 });
        break;
      case 'letter':
        this.waiting = true;
        audio.play('letter');
        void this.hooks.letter().then(() => {
          this.running = false;
          this.hooks.end();
        });
        break;
    }
  }

  update(dt: number): void {
    const u = this.view.uniforms.uWave.value;
    if (this.wave) {
      this.wave.t += dt;
      const k = Math.min(1, this.wave.t / this.wave.seconds);
      const maxR = Math.hypot(this.view.cd.grid.w, this.view.cd.grid.d) + 2;
      u.set(this.wave.x, this.wave.z, k * k * (3 - 2 * k) * maxR + 0.01, 1);
      if (k >= 1) {
        u.set(this.wave.x, this.wave.z, 1e4, 1);
        this.wave = null;
      }
    }
    if (this.flicker >= 0) {
      this.flicker += dt;
      // Lamps catch, stutter, then hold.
      const f = this.flicker;
      const on = f > 1.4 ? 1 : f < 0.15 ? 0 : Math.sin(f * 37) * Math.sin(f * 23) > -0.2 ? Math.min(1, f) : 0.15;
      this.stage.sky.lanternOverride = f > 1.4 ? null : on * Math.max(0.6, this.stage.sky.value);
      if (f > 1.4) this.flicker = -1;
    }
    if (!this.running || this.waiting) return;
    this.t += dt;
    while (this.next < this.events.length && this.events[this.next].t <= this.t) this.run(this.events[this.next++]);
  }

  /** A district finished in an earlier session: evening, clean, lit and lived in. */
  restoreInstant(): void {
    const { stage, play, view, life, audio } = this;
    play.finaleFlowTarget = 1;
    play.finaleFlow = 1;
    view.uniforms.uWave.value.set(0, 0, 1e4, 1);
    view.houses.setShutters('all', true, true);
    view.houses.setLight('all', true, true);
    stage.sky.target = 1;
    stage.sky.value = 1;
    stage.sky.lanternOverride = null;
    life.arrive('all', true);
    life.boatsHome(true);
    life.hangLaundry(true);
    life.setGulls(5, true);
    play.gullsOut = true;
    audio.setMusic(2.4);
  }
}
