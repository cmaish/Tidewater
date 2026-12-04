import * as THREE from 'three';
import { compileDistrict } from '../data/compile';
import { town } from '../data/town';
import { Progress } from '../game/Progress';
import { Gestures } from '../input/Gestures';
import { DistrictView } from '../render/DistrictView';
import { Stage } from '../render/Stage';
import { Play } from './Play';

declare global {
  interface Window {
    /** Test and screenshot hooks. */
    __tw?: Record<string, unknown>;
  }
}

export function boot(canvas: HTMLCanvasElement, ui: HTMLDivElement): void {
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

  const main = views[0];
  const play = new Play(stage, main, main.cd, progress, ui);
  stage.rig.jumpTo(play.focus, main.origin);

  stage.onFrame(({ dt }) => {
    play.update(dt);
    for (const v of views) v.update(dt, stage.dpr, stage.rig.zoom, stage.sky.lantern);
  });
  new Gestures(canvas, stage.rig, {
    onTap: (x, y) => play.tap(x, y),
    onSecret: () => play.debug.toggle(),
  });
  stage.start();

  window.__tw = {
    stage,
    views,
    play,
    progress,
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
    finish(stopBeforeLast = false) {
      play.skipToEnd(stopBeforeLast);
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
