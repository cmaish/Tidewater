import { describe, expect, it } from 'vitest';
import { TiltSim } from './TiltSim';
import { Table } from './table';
import { TABLES } from './tables';
import { SETTLE, TiltGame } from './TiltGame';

/** A walled flat box: rim cells high, the floor at zero. */
function box(nx: number, nz: number): TiltSim {
  const t = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) if (i === 0 || j === 0 || i === nx - 1 || j === nz - 1) t[j * nx + i] = 5;
  return new TiltSim(nx, nz, 0.25, t);
}

function centroidX(sim: TiltSim): number {
  let m = 0, mx = 0;
  for (let j = 0; j < sim.nz; j++) for (let i = 0; i < sim.nx; i++) {
    const d = sim.d[j * sim.nx + i];
    m += d;
    mx += d * i;
  }
  return mx / m;
}

describe('TiltSim', () => {
  it('keeps the volume of water exactly while sloshing', () => {
    const sim = box(24, 16);
    sim.fill(1, 1, 8, 14, 0.5);
    const v0 = sim.volume();
    for (let n = 0; n < 2400; n++) sim.step(1 / 120, Math.sin(n / 40) * 0.2, Math.cos(n / 55) * 0.15);
    expect(sim.volume()).toBeCloseTo(v0, 4);
    for (const d of sim.d) expect(d).toBeGreaterThanOrEqual(0);
  });

  it('settles flat on a level table', () => {
    const sim = box(24, 16);
    sim.fill(1, 1, 6, 14, 0.6);
    for (let n = 0; n < 120 * 30; n++) sim.step(1 / 120, 0, 0);
    let lo = Infinity, hi = -Infinity;
    for (let j = 1; j < 15; j++) for (let i = 1; i < 23; i++) {
      const d = sim.d[j * 24 + i];
      lo = Math.min(lo, d);
      hi = Math.max(hi, d);
    }
    expect(hi - lo).toBeLessThan(0.01);
  });

  it('runs downhill when the table tilts', () => {
    const sim = box(24, 16);
    sim.fill(1, 1, 22, 14, 0.3);
    const c0 = centroidX(sim);
    // Positive sx raises the +x side, so the water should gather towards -x.
    for (let n = 0; n < 120 * 5; n++) sim.step(1 / 120, 0.2, 0);
    expect(centroidX(sim)).toBeLessThan(c0 - 1);
  });

  for (const def of TABLES) {
    describe(def.name, () => {
      it('holds still on a level table: no wheel turns and nothing gets wet', () => {
        const game = new TiltGame(new Table(def));
        const v0 = game.sim.volume();
        game.play([[def.tide ? def.tide.period * 1.5 : 15, 0, 0]]);
        expect(game.awake.some(Boolean)).toBe(false);
        expect(game.soaked.some(Boolean)).toBe(false);
        if (!def.tide) expect(game.sim.volume()).toBeCloseTo(v0, 3);
      });

      it('is won by its known solution with everything dry', () => {
        const game = new TiltGame(new Table(def));
        // Then let it settle, as the game does before it calls the table done.
        game.play([...def.solution, [SETTLE + 0.5, 0, 0]]);
        expect(game.awake).toEqual(def.wheels.map(() => true));
        expect(game.soaked).toEqual(def.stores.map(() => false));
      });

      it('punishes the hasty line', () => {
        const game = new TiltGame(new Table(def));
        game.play([...def.blunder, [SETTLE + 0.5, 0, 0]]);
        expect(game.soaked.some(Boolean)).toBe(true);
      });
    });
  }
});
