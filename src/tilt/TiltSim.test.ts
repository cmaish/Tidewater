import { describe, expect, it } from 'vitest';
import { TiltSim } from './TiltSim';
import { POND, SUB, simTerrain } from './level';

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

  it('holds the mill pond still on a level table', () => {
    const { nx, nz, dx, terrain } = simTerrain();
    const sim = new TiltSim(nx, nz, dx, terrain);
    sim.fill(POND.c0 * SUB, POND.r0 * SUB, (POND.c1 + 1) * SUB - 1, (POND.r1 + 1) * SUB - 1, POND.level);
    const v0 = sim.volume();
    for (let n = 0; n < 120 * 10; n++) sim.step(1 / 120, 0, 0);
    // Nothing should cross the pond's sill without a tilt.
    let outside = 0;
    for (let j = (POND.r1 + 1) * SUB; j < nz; j++) for (let i = 0; i < nx; i++) outside += sim.d[j * nx + i];
    expect(outside * dx * dx).toBeLessThan(1e-3);
    expect(sim.volume()).toBeCloseTo(v0, 4);
  });
});
