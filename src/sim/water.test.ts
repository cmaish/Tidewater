import { describe, expect, it } from 'vitest';
import { Network, CLEAR_EPS } from './water';
import { gate, puzzle, sea, storage, street, weir } from './testkit';

const close = (a: number, b: number, eps = 1e-4) => expect(Math.abs(a - b)).toBeLessThan(eps);

describe('basin levels', () => {
  it('level is floor + volume / area', () => {
    const net = new Network(puzzle([street('a', 2, 4, 3)], []));
    const s = net.initialState();
    expect(s.volumes[0]).toBeCloseTo(4);
    expect(net.level(s, 0)).toBeCloseTo(3);
  });

  it('rejects malformed puzzles', () => {
    expect(() => new Network(puzzle([street('a', 0, 1, 1)], [gate('g', 'a', 'nope', 0)]))).toThrow(/unknown basin/);
    expect(() => new Network(puzzle([street('a', 0, 0, 1)], []))).toThrow(/positive area/);
    expect(() => new Network(puzzle([street('a', 2, 1, 1)], []))).toThrow(/below its floor/);
    expect(() => new Network(puzzle([street('a', 0, 1, 1), street('a', 0, 1, 1)], []))).toThrow(/Duplicate/);
  });
});

describe('conservation of volume', () => {
  it('equalising two basins conserves volume exactly', () => {
    const net = new Network(puzzle([street('a', 0, 3, 4), street('b', 0, 5, 1)], [gate('g', 'a', 'b', 0, true)]));
    const start = net.initialState();
    const end = net.settle(start);
    close(net.totalVolume(end), net.totalVolume(start), 1e-5);
    // Equal level: (4*3 + 1*5) / 8
    close(net.level(end, 0), 17 / 8);
    close(net.level(end, 1), 17 / 8);
  });

  it('a network with no sea conserves volume through any sequence of moves', () => {
    const net = new Network(
      puzzle(
        [street('a', 3, 4, 5), street('b', 2, 6, 2.5), storage('c', 0, 2, 0.5), street('d', 1, 3, 1)],
        [gate('ab', 'a', 'b', 3), gate('bc', 'b', 'c', 2), gate('cd', 'c', 'd', 1), gate('ad', 'a', 'd', 3.5), weir('w', 'b', 'd', 2.8)],
      ),
    );
    let s = net.settle(net.initialState());
    const total = net.totalVolume(s);
    const moves = [0, 1, 2, 0, 3, 1, 2, 3, 0];
    for (const m of moves) {
      s = net.settle(net.withToggled(s, m));
      close(net.totalVolume(s), total, 1e-4);
      for (const v of s.volumes) expect(v).toBeGreaterThanOrEqual(0);
    }
  });

  it('accounts for every drop that leaves to the sea', () => {
    const net = new Network(puzzle([street('a', 1, 10, 3), sea(1.5)], [gate('g', 'a', 'sea', 1, true)]));
    const start = net.initialState();
    const r = net.simulate(start);
    close(r.seaNet, net.totalVolume(start) - net.totalVolume(r.final), 1e-6);
    close(r.seaNet, (3 - 1.5) * 10, 1e-4);
  });
});

describe('sills', () => {
  it('water only drops to the sill when the receiver stays below it', () => {
    // a: floor 2, level 4. b: deep pit. Sill at 3 — a should stop at exactly 3.
    const net = new Network(puzzle([street('a', 2, 4, 4), storage('b', -10, 4, -10)], [gate('g', 'a', 'b', 3, true)]));
    const end = net.settle(net.initialState());
    close(net.level(end, 0), 3);
    close(net.level(end, 1), -10 + 1); // 4 volume over area 4
  });

  it('levels equalise when both sides end above the sill', () => {
    const net = new Network(puzzle([street('a', 0, 2, 5), street('b', 0, 2, 3)], [gate('g', 'a', 'b', 1, true)]));
    const end = net.settle(net.initialState());
    close(net.level(end, 0), 4);
    close(net.level(end, 1), 4);
  });

  it('no flow when both sides are at or below the sill', () => {
    const net = new Network(puzzle([street('a', 0, 2, 2), street('b', 0, 2, 0.5)], [gate('g', 'a', 'b', 2.5, true)]));
    const start = net.initialState();
    expect(net.isSteady(start)).toBe(true);
    const end = net.settle(start);
    expect(end.volumes).toEqual(start.volumes);
  });

  it('water can pour over a sill that is below the receiver floor', () => {
    // A pipe whose lip is below the lower basin's floor: flow still stops when levels meet.
    const net = new Network(puzzle([street('a', 1, 2, 4), street('b', 2, 2, 2)], [gate('g', 'a', 'b', 1, true)]));
    const end = net.settle(net.initialState());
    close(net.level(end, 0), net.level(end, 1));
    close(net.totalVolume(end), 6, 1e-5);
  });

  it('closed gates block flow; weirs never close', () => {
    const net = new Network(puzzle([street('a', 0, 2, 3), street('b', 0, 2, 0)], [gate('g', 'a', 'b', 0, false)]));
    expect(net.isSteady(net.initialState())).toBe(true);
    const w = new Network(puzzle([street('a', 0, 2, 3), street('b', 0, 2, 0)], [weir('w', 'a', 'b', 2)]));
    const end = w.settle(w.initialState());
    close(w.level(end, 0), 2);
    expect(() => w.withToggled(end, 0)).toThrow(/weir/);
  });
});

describe('sea level', () => {
  it('drains to sea level, not below', () => {
    const net = new Network(puzzle([street('q', 0.5, 10, 2), sea(1)], [gate('g', 'q', 'sea', 0.5, true)]));
    const end = net.settle(net.initialState());
    close(net.level(end, 0), 1);
  });

  it('drains to the sill when the sill is above sea level', () => {
    const net = new Network(puzzle([street('q', 0.5, 10, 2), sea(1)], [gate('g', 'q', 'sea', 1.4, true)]));
    const end = net.settle(net.initialState());
    close(net.level(end, 0), 1.4);
  });

  it('the sea pours in to a basin below sea level', () => {
    const net = new Network(puzzle([storage('c', -1, 2, -1), sea(1)], [gate('g', 'c', 'sea', -0.5, true)]));
    const r = net.simulate(net.initialState());
    close(net.level(r.final, 0), 1);
    close(r.seaNet, -4, 1e-4);
  });

  it('the sea never changes level', () => {
    const net = new Network(puzzle([street('q', 0, 1000, 5), sea(1)], [gate('g', 'q', 'sea', 0, true)]));
    const end = net.settle(net.initialState());
    expect(net.level(end, 1)).toBe(1);
  });
});

describe('settling', () => {
  const net = new Network(
    puzzle(
      [street('a', 4, 6, 5.2), street('b', 3, 5, 3.6), storage('leat', 1, 3, 2), street('c', 2, 4, 2.4), sea(1)],
      [gate('ab', 'a', 'b', 4, true), gate('bc', 'b', 'c', 3, true), weir('bl', 'b', 'leat', 3.3), weir('ls', 'leat', 'sea', 2), gate('cs', 'c', 'sea', 2, true)],
    ),
  );

  it('settles to a steady state', () => {
    const end = net.settle(net.initialState());
    expect(net.isSteady(end)).toBe(true);
  });

  it('is idempotent', () => {
    const once = net.settle(net.initialState());
    const twice = net.settle(once);
    expect(twice.volumes).toEqual(once.volumes);
  });

  it('is deterministic', () => {
    const a = net.simulate(net.initialState(), { record: true });
    const b = net.simulate(net.initialState(), { record: true });
    expect(a.final.volumes).toEqual(b.final.volumes);
    expect(a.steps).toBe(b.steps);
  });

  it('recorded frames start at the start state and end at the settled state', () => {
    const start = net.initialState();
    const r = net.simulate(start, { record: true });
    expect(r.frames.length).toBe(r.steps + 2);
    const first = r.frames[0].levels;
    const last = r.frames[r.frames.length - 1].levels;
    net.levels(start).forEach((h, i) => close(first[i], h, 1e-5));
    net.levels(r.final).forEach((h, i) => close(last[i], h, 1e-5));
  });

  it('streets clear completely and finish in a reasonable time', () => {
    const r = net.simulate(net.initialState());
    for (const id of ['a', 'b', 'c']) expect(net.isClear(r.final, net.basin(id))).toBe(true);
    expect(r.steps).toBeLessThan(30 * 60); // under a minute of simulated time
    expect(net.level(r.final, net.basin('leat'))).toBeCloseTo(2, 4); // held at its weir
  });

  it('pour rate depends on the height difference', () => {
    const tall = new Network(puzzle([street('a', 0, 10, 4), storage('b', -5, 10, -5)], [gate('g', 'a', 'b', 0, true)]));
    const short = new Network(puzzle([street('a', 0, 10, 1), storage('b', -5, 10, -5)], [gate('g', 'a', 'b', 0, true)]));
    const ft = tall.simulate(tall.initialState(), { record: true }).frames[1].flows[0];
    const fs = short.simulate(short.initialState(), { record: true }).frames[1].flows[0];
    expect(ft).toBeGreaterThan(fs * 2);
  });

  it('the clear epsilon is small enough to matter', () => {
    expect(CLEAR_EPS).toBeLessThan(0.05);
  });
});
