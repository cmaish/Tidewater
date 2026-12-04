import * as THREE from 'three';
import { compileDistrict } from '../data/compile';
import { town } from '../data/town';
import { Gestures } from '../input/Gestures';
import { DistrictView } from '../render/DistrictView';
import { Stage } from '../render/Stage';

declare global {
  interface Window {
    /** Test and screenshot hooks. */
    __tw?: Record<string, unknown>;
  }
}

/** M2: the diorama on the table with camera controls. The game layer arrives in M3. */
export function boot(canvas: HTMLCanvasElement, _ui: HTMLDivElement): void {
  const stage = new Stage(canvas);
  const views = town.map((t) => new DistrictView(compileDistrict(t.def), t.offset, stage.global));
  const box = new THREE.Box3();
  for (const v of views) {
    stage.scene.add(v.group);
    box.union(v.bounds());
  }
  stage.initSky(box);
  const main = views[0];
  stage.rig.bounds.set(new THREE.Vector2(box.min.x, box.min.z), new THREE.Vector2(box.max.x, box.max.z));
  stage.rig.jumpTo(main.cd.def.camera.start, main.origin);
  stage.onFrame(({ dt }) => {
    for (const v of views) v.update(dt, stage.dpr, stage.rig.zoom, stage.sky.lantern);
  });
  new Gestures(canvas, stage.rig, { onTap: () => false });
  stage.start();

  window.__tw = {
    stage,
    views,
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
  };
}
