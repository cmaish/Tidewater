import { describe, expect, it } from 'vitest';
import { TiltSim } from './TiltSim';
import { SUB, Table, fillTable } from './table';
import { TABLES } from './tables';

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
    it(`holds the water still on a level ${def.name} table`, () => {
      const table = new Table(def);
      const { nx, nz, dx, terrain } = table.simTerrain();
      const sim = new TiltSim(nx, nz, dx, terrain);
      fillTable(table, sim);
      const d0 = Float32Array.from(sim.d);
      const v0 = sim.volume();
      for (let n = 0; n < 120 * 10; n++) sim.step(1 / 120, 0, 0);
      // Without a tilt nothing should move: no flow through any wheel, no water on any stack of goods.
      let moved = 0;
      for (let k = 0; k < d0.length; k++) moved = Math.max(moved, Math.abs(sim.d[k] - d0[k]));
      expect(moved).toBeLessThan(1e-3);
      for (const s of def.stores) {
        for (let j = s.r0 * SUB; j < (s.r1 + 1) * SUB; j++) for (let i = s.c0 * SUB; i < (s.c1 + 1) * SUB; i++) expect(sim.d[j * nx + i]).toBe(0);
      }
      expect(sim.volume()).toBeCloseTo(v0, 4);
    });
  }

  it('steers the Weavers\' Flume round its corners without wetting the cloth', () => {
    const table = new Table(TABLES[1]);
    const { nx, nz, dx, terrain } = table.simTerrain();
    const sim = new TiltSim(nx, nz, dx, terrain);
    fillTable(table, sim);
    const { wheels, stores } = table.def;
    const spans = wheels.map((w) => table.wheelSpan(w));
    const power = wheels.map(() => 0);
    let wet = 0;
    const K = Math.tan((12 * Math.PI) / 180);
    // A careful line: [seconds, x pull (+ east), z pull (+ south)], each a fraction of the steepest tilt.
    const plan: [number, number, number][] = [[6, -0.5, 0.4], [3, -0.3, 0], [8, -0.3, -0.35], [3, -0.2, 0], [8, -0.4, 0.3], [4, -0.5, 0.2]];
    let px = 0, pz = 0;
    const STEP = 1 / 120;
    for (const [secs, wx, wz] of plan) {
      for (let n = 0; n < secs * 120; n++) {
        px += (wx - px) * (1 - Math.exp(-STEP * 7));
        pz += (wz - pz) * (1 - Math.exp(-STEP * 7));
        sim.step(STEP, -px * K, -pz * K);
        spans.forEach((sp, w) => {
          const q = wheels[w].axis === 'z' ? sim.flowZ(sp.edge, sp.from, sp.to) : sim.flowX(sp.edge, sp.from, sp.to);
          power[w] += Math.abs(q) * STEP;
        });
        for (const s of stores) {
          for (let j = s.r0 * SUB; j < (s.r1 + 1) * SUB; j++) for (let i = s.c0 * SUB; i < (s.c1 + 1) * SUB; i++) wet = Math.max(wet, sim.d[j * nx + i]);
        }
      }
    }
    wheels.forEach((w, i) => expect(power[i]).toBeGreaterThanOrEqual(w.target));
    expect(wet).toBeLessThan(0.03);
  });
});
