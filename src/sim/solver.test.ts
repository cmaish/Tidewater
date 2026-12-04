import { describe, expect, it } from 'vitest';
import { Network } from './water';
import { analyseBeat, analyseDistrict, hint } from './solver';
import { gate, puzzle, sea, storage, street, weir } from './testkit';

/** The canonical storage puzzle: the quay sits below sea level, so the last of its water must go to a cistern. */
function quay() {
  return new Network(
    puzzle(
      [street('quay', 0.6, 10, 2), storage('cistern', -1, 2.5, -1), sea(1)],
      [gate('sea-gate', 'quay', 'sea', 0.6), gate('cistern-gate', 'quay', 'cistern', 0.6)],
    ),
  );
}

describe('solver', () => {
  it('finds the minimum: open to the sea, close it, then fill the cistern', () => {
    const net = quay();
    const a = analyseBeat(net, 0, net.initialState());
    expect(a.solvable).toBe(true);
    expect(a.minMoves).toBe(3);
    expect(a.example).toEqual(['open sea-gate', 'close sea-gate', 'open cistern-gate']);
    expect(a.shortestSolutions).toBe(1);
  });

  it('detects soft-locks (cistern opened first fills with the wrong water)', () => {
    const net = quay();
    const a = analyseBeat(net, 0, net.initialState());
    expect(a.softLockCount).toBeGreaterThan(0);
    expect(a.fatalMoves[0].moves).toEqual(['open cistern-gate']);
    expect(a.fatalFirstMoves).toBe(1);
  });

  it('reports unsolvable puzzles', () => {
    const net = new Network(puzzle([street('pit', 0, 4, 2), sea(1)], [gate('g', 'pit', 'sea', 0)]));
    const a = analyseBeat(net, 0, net.initialState());
    expect(a.solvable).toBe(false);
    expect(a.minMoves).toBe(Infinity);
  });

  it('counts distinct shortest solutions', () => {
    // Two independent streets, each with its own drain: open A then B, or B then A.
    const net = new Network(
      puzzle(
        [street('a', 2, 4, 3), street('b', 2, 4, 3), sea(1)],
        [gate('ga', 'a', 'sea', 2), gate('gb', 'b', 'sea', 2)],
      ),
    );
    const a = analyseBeat(net, 0, net.initialState());
    expect(a.minMoves).toBe(2);
    expect(a.shortestSolutions).toBe(2);
    expect(a.softLockCount).toBe(0);
  });

  it('treats solved states as terminal (the beat is banked)', () => {
    const net = new Network(puzzle([street('a', 2, 4, 3), sea(1)], [gate('g', 'a', 'sea', 2)]));
    const a = analyseBeat(net, 0, net.initialState());
    expect(a.statesExplored).toBe(2);
  });
});

describe('hint', () => {
  it('points at the one gate on the shortest solution', () => {
    const net = quay();
    let s = net.initialState();
    let h = hint(net, 0, s);
    expect(net.connections[h.gate].id).toBe('sea-gate');
    expect(h.movesLeft).toBe(3);
    s = net.settle(net.withToggled(s, h.gate));
    h = hint(net, 0, s);
    expect(net.connections[h.gate].id).toBe('sea-gate'); // now: close it
    expect(h.movesLeft).toBe(2);
  });

  it('says when only rewinding can help', () => {
    const net = quay();
    const s = net.settle(net.withToggled(net.initialState(), net.conn('cistern-gate')));
    const h = hint(net, 0, s);
    expect(h.stuck).toBe(true);
    expect(h.gate).toBe(-1);
  });
});

describe('district analysis', () => {
  const net = new Network({
    id: 'mini-district',
    basins: [
      street('top', 4, 6, 5, 5.5),
      storage('leat', 2, 2, 3, 6),
      street('quay', 0.6, 10, 2, 2.5),
      storage('cistern', -1, 2.5, -1, 2.5),
      sea(1),
    ],
    connections: [
      gate('top-leat', 'top', 'leat', 4),
      weir('leat-sea', 'leat', 'sea', 3),
      gate('sea-gate', 'quay', 'sea', 0.6),
      gate('cistern-gate', 'quay', 'cistern', 0.6),
    ],
    beats: [
      { id: 'one', streets: ['top'], gates: ['top-leat'], tutorial: true },
      { id: 'two', streets: ['quay'], gates: ['sea-gate', 'cistern-gate'] },
    ],
  });

  it('chains beats and reports each one', () => {
    const r = analyseDistrict(net);
    expect(r.beats.map((b) => b.minMoves[0])).toEqual([1, 3]);
    expect(r.beats[0].flags).toEqual([]);
    expect(r.beats[1].flags.some((f) => f.includes('SOFT-LOCKS'))).toBe(true);
    expect(r.flags.some((f) => f.includes('OVERFLOW'))).toBe(false);
  });

  it('flags trivial non-tutorial beats and overflow', () => {
    const trivial = new Network({
      id: 'bad',
      basins: [street('a', 2, 4, 3, 3.2), storage('b', 0, 1, 0, 1), sea(1)],
      connections: [gate('g', 'a', 'b', 2)],
      beats: [{ id: 'easy', streets: ['a'], gates: ['g'] }],
    });
    const r = analyseDistrict(trivial);
    expect(r.flags.some((f) => f.includes('UNSOLVABLE') || f.includes('TOO TRIVIAL'))).toBe(true);
    expect(r.flags.some((f) => f.includes('OVERFLOW: basin b'))).toBe(true);
  });
});
