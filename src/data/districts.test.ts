import { describe, expect, it } from 'vitest';
import { compileDistrict } from './compile';
import { town } from './town';
import { Network } from '../sim/water';
import { exploreBeat, hint, pathTo } from '../sim/solver';

/** Fast checks on every district's data. The full analysis lives in `npm run solve`. */
describe.each(town.map((t) => [t.def.id, t.def] as const))('district %s', (_id, def) => {
  const compiled = compileDistrict(def);
  const net = new Network(compiled.puzzle);

  it('compiles and starts steady', () => {
    expect(net.isSteady(net.initialState())).toBe(true);
  });

  it('every beat is solvable along the shortest path, and non-tutorial beats need 3+ moves', () => {
    let state = net.initialState();
    for (let b = 0; b < def.beats.length; b++) {
      const g = exploreBeat(net, b, state, { stopAtFirstSolution: true, maxStates: 50000 });
      const solved = g.nodes.findIndex((n) => n.solved);
      expect(solved, `beat ${def.beats[b].id} solvable`).toBeGreaterThanOrEqual(0);
      const depth = g.nodes[solved].depth;
      if (!def.beats[b].tutorial) expect(depth, `beat ${def.beats[b].id} min moves`).toBeGreaterThanOrEqual(3);
      // Follow the hint all the way, as a player would.
      let s = state;
      for (let i = 0; i < depth; i++) {
        const h = hint(net, b, s);
        expect(h.gate).toBeGreaterThanOrEqual(0);
        s = net.settle(net.withToggled(s, h.gate));
      }
      expect(net.beatSolved(s, b)).toBe(true);
      expect(pathTo(g, solved).length).toBe(depth);
      state = s;
    }
  });
});
