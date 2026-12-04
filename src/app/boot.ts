import * as THREE from 'three';
import { AudioEngine } from '../audio/AudioEngine';
import { compileDistrict } from '../data/compile';
import { Nav } from '../data/nav';
import { town } from '../data/town';
import { Progress } from '../game/Progress';
import { Gestures } from '../input/Gestures';
import { DistrictView } from '../render/DistrictView';
import { Life } from '../render/Life';
import { loadMaterialTextures } from '../render/materialTextures';
import { Motes } from '../render/Motes';
import { LAYER_TRANSPARENT } from '../render/PostFX';
import { Stage } from '../render/Stage';
import { LETTERS } from '../story/letters';
import { EndCard, LetterView, Menu, TitleScreen } from '../ui/Screens';
import { Finale } from './Finale';
import { Play, type Cues } from './Play';

declare global {
  interface Window {
    /** Test and screenshot hooks. */
    __tw?: Record<string, unknown>;
  }
}

/** Where the camera rests over the whole table (all districts), in world coordinates. */
const TOWN_FOCUS = { x: 0.5, z: 5.5, zoom: 0.3 };
const TITLE_DRIFT = 0.035;

export function boot(canvas: HTMLCanvasElement, ui: HTMLDivElement): void {
  const params = new URLSearchParams(location.search);
  /** Screenshot and test runs skip the title card. */
  const direct = params.has('shots') || params.has('play');
  const stage = new Stage(canvas);
  const progress = new Progress();
  const views = town.map((t) => new DistrictView(compileDistrict(t.def), t.offset, stage.global));
  const box = new THREE.Box3();
  for (const v of views) {
    stage.scene.add(v.group);
    box.union(v.bounds());
  }
  stage.initSky(box);
  stage.rig.bounds.set(new THREE.Vector2(box.min.x, box.min.z), new THREE.Vector2(box.max.x, box.max.z));
  const lives = views.map((v) => {
    if (v.cd.def.villagers.length === 0 && !v.cd.def.props.some((p) => p.finale)) return null;
    const life = new Life(v, stage.global, new Nav(v.cd));
    v.group.add(life.group);
    return life;
  });

  void loadMaterialTextures(stage.global).catch((e) => console.warn(e));
  const motes = new Motes(stage.global);
  stage.scene.add(motes.points);

  const main = views[0];
  const mainLife = lives[0]!;
  const play = new Play(stage, main, main.cd, progress, ui);
  const audio = new AudioEngine();
  const settings = progress.settings;
  audio.setEnabled(settings.sound, settings.music);
  play.haptics = settings.haptics;

  const cues: Cues = {
    gate: (open, pan) => audio.play(open ? 'gate-open' : 'gate-close', { pan }),
    refuse: () => audio.play('refuse'),
    pour: (l) => audio.setPour(l),
    rewind: () => audio.play('rewind'),
    beatSolved: (beat) => {
      audio.play('solved');
      audio.setMusic(Math.min(1.9, 1 + 0.25 * (beat + 1)));
    },
    hint: () => audio.play('hint'),
  };
  play.cues = cues;

  // ---- Screens.
  const letterView = new LetterView(ui);
  const endCard = new EndCard(ui, () => {
    play.hud.show(true);
    play.hud.setHint(false);
  });
  const letter = main.cd.def.foundObject ? LETTERS[main.cd.def.foundObject.letter] : undefined;
  const finale = new Finale(stage, play, main, mainLife, audio, {
    townFocus: TOWN_FOCUS,
    letter: async () => {
      if (!letter || !main.cd.def.foundObject) return;
      await letterView.open(letter);
      progress.foundLetter(main.cd.def.foundObject.letter);
    },
    end: () => {
      endCard.show();
      // Up the valley: the next district, still flooded.
      const next = views[1];
      if (next) stage.rig.flyTo({ x: 3.5, z: 5, zoom: 0.62 }, 4.5, next.origin);
    },
  });
  play.onDistrictSolved = () => finale.start();

  const menu = new Menu(ui, settings, {
    onChange: (s) => {
      progress.save();
      audio.setEnabled(s.sound, s.music);
      play.haptics = s.haptics;
    },
    onRestart: () => {
      progress.clearDistrict(main.cd.def.id);
      location.reload();
    },
  });
  play.onMenu = () => menu.show();

  const finishedBefore = play.game.finished;
  if (finishedBefore) {
    finale.restoreInstant();
    play.hud.setHint(false);
  }

  const startPlay = (fresh: boolean) => {
    audio.unlock();
    if (fresh) {
      progress.clearDistrict(main.cd.def.id);
      location.reload();
      return;
    }
    stage.rig.drift = 0;
    stage.rig.snapYaw();
    stage.rig.flyTo(play.focus, 2.6, main.origin);
    play.active = !finishedBefore;
    play.hud.show(true);
    play.hud.showCaption();
    audio.setMusic(finishedBefore ? 2.4 : 1 + 0.25 * play.game.beat);
  };

  if (direct) {
    stage.rig.jumpTo(play.focus, main.origin);
    play.active = true;
  } else {
    // The title card floats over the slowly turning table.
    play.active = false;
    play.hud.show(false);
    stage.rig.jumpTo(main.cd.def.camera.overview, main.origin);
    stage.rig.drift = TITLE_DRIFT;
    const title = new TitleScreen(ui, {
      hasProgress: progress.hasProgress,
      finished: finishedBefore,
      onBegin: (fresh) => {
        void title.hide();
        startPlay(fresh);
      },
    });
    void title.show();
  }

  stage.onFrame(({ dt }) => {
    play.update(dt);
    finale.update(dt);
    const time = stage.global.uTime.value;
    lives.forEach((l) => l?.update(dt, time));
    for (const v of views) v.update(dt, stage.dpr, stage.rig.zoom, stage.sky.lantern);
    motes.update(stage.rig.target, stage.dpr);
    audio.update(dt, { gulls: play.gullsOut });
  });
  new Gestures(canvas, stage.rig, {
    onTap: (x, y) => {
      audio.unlock();
      return play.tap(x, y);
    },
    onSecret: () => play.debug.toggle(),
  });
  // Transparent things (water, spray, glows, motes) draw after the opaque scene, which they sample.
  stage.scene.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.Material | undefined;
    if (m && !Array.isArray(m) && m.transparent) o.layers.set(LAYER_TRANSPARENT);
  });
  document.addEventListener('visibilitychange', () => audio.suspend(document.hidden));
  // The first touch anywhere is allowed to start sound (iOS needs a gesture).
  window.addEventListener('pointerdown', () => audio.unlock(), { once: true });
  stage.start();

  window.__tw = {
    stage,
    views,
    play,
    progress,
    finale,
    lives,
    audio,
    /** Solve the current beat by following hints, without animation. */
    solveBeat() {
      const g = play.game;
      let guard = 0;
      while (!g.banking && !g.finished && guard++ < 30) {
        const h = g.hint();
        if (!h || h.gate < 0) break;
        g.tap(h.gate);
        for (let i = 0; i < 2000 && g.busy; i++) g.update(1 / 30);
      }
    },
    /** Solve every beat instantly (no finale). */
    finish(stopBeforeLast = false) {
      const prev = play.onDistrictSolved;
      play.onDistrictSolved = () => {};
      play.skipToEnd(stopBeforeLast);
      play.onDistrictSolved = prev;
    },
    /** Jump straight to the restored evening (as on a return visit). */
    evening() {
      const prev = play.onDistrictSolved;
      play.onDistrictSolved = () => {};
      play.skipToEnd(false);
      play.onDistrictSolved = prev;
      finale.restoreInstant();
      lives.forEach((l) => l?.update(0, 0));
    },
    /** Run the finale from its start (after `finish`). */
    runFinale() {
      finale.start();
    },
    setTime(t: number) {
      stage.sky.target = t;
      stage.sky.value = t;
      stage.invalidateShadows();
    },
    drainAll() {
      for (const v of views) {
        const lv = v.cd.puzzle.basins.map((b, i) => (b.kind === 'sea' ? v.levels[i] : v.net.floor[i]));
        v.setLevels(lv);
      }
    },
    restore(value = 1) {
      for (const v of views) {
        v.cd.def.beats.forEach((_, i) => v.setBeatRestore(i, value));
        v.houses.setShutters('all', value > 0.5, true);
        v.houses.setLight('all', value > 0.5, true);
      }
    },
    look(x: number, z: number, zoom: number, turn = 0) {
      stage.rig.jumpTo({ x, z, zoom, turn });
      stage.rig.goal.yaw = stage.rig.yaw = -0.5585 + turn * (Math.PI / 2);
      stage.rig.apply();
    },
    /** Tap a gate by id, through the same screen-space picking a finger uses. */
    tapGate(id: string) {
      const c = play.game.net.conn(id);
      const gv = main.gates.gates.find((x) => x.conn === c)!;
      const p = stage.toScreen(gv.anchor.clone().add(new THREE.Vector3(main.origin[0], 0, main.origin[1])));
      return play.tap(p.x, p.y);
    },
  };
}
