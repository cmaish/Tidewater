import { KIND_DRY, KIND_ROOF, mulberry } from '../../render/geometry';
import { P } from '../../render/palette';
import type { TableDef } from '../table';
import { haystack, house, sheep, tree, willow } from './props';

/**
 * Table 3, "Hay Meadow". A flooded water meadow: one wide shallow lake with three mill races off its edges, each
 * over a sill a hand's breadth above the water. Haystacks stand on hummocks out in the lake. Pile the water up
 * against an edge and it pours over the sill; pile it up in the wrong place and it swamps a hummock.
 */
export const HAY_MEADOW: TableDef = {
  id: 'hay-meadow',
  name: 'Hay Meadow',
  caption: 'Slosh the meadow lake over its three sills. Keep the haystacks dry.',
  goods: 'hay',
  map: [
    '####################',
    '#mmmmmnnnnnnnnmmmmm#',
    '#mmmmmnnnnnnnnmmmmm#',
    '#mmmmmnnnnnnnnmmmmm#',
    '#mmmmm===11===mmmmm#',
    '#mmmmmmllllllmmmmmm#',
    '#mmmmmlllllHHmmmmmm#',
    '#mmmmllllllHHllmmmm#',
    '#mmmmllllllllllmmmm#',
    '#mmmmllllllllllmmmm#',
    '#www=llllllllllmmmm#',
    '#www2llllllllllmmmm#',
    '#www2llllllllllmmmm#',
    '#www2llllllllllmmmm#',
    '#www=HHllllllllmmmm#',
    '#www=HHllllllHHmmmm#',
    '#www=llllllllHH=eee#',
    '#mmmmllllllllll=eee#',
    '#mmmmllllllllll3eee#',
    '#mmmmllllllllll3eee#',
    '#mmmmllllllllll3eee#',
    '#mmmmllllllllll=eee#',
    '#mmmmmllllllllm=eee#',
    '#mmmmmmllllllmmmmmm#',
    '#mmmmmmmmmmmmmmmmmm#',
    '#mmmmmmmmmmmmmmmmmm#',
    '#mmmmmmmmmmmmmmmmmm#',
    '####################',
  ],
  legend: {
    '#': { height: 1.2, surface: 'rim' },
    '=': { height: 0.7, surface: 'wall' },
    m: { height: 0.55, surface: 'meadow' },
    l: { height: 0.0, surface: 'pond' },
    H: { height: 0.48, surface: 'meadow' },
    n: { height: 0.05, surface: 'pond' },
    w: { height: 0.24, surface: 'pond' },
    e: { height: 0.24, surface: 'pond' },
    '1': { height: 0.3, surface: 'sill' },
    '2': { height: 0.29, surface: 'sill' },
    '3': { height: 0.29, surface: 'sill' },
  },
  wheels: [
    { char: '1', axis: 'z', target: 3, name: 'Top race wheel' },
    { char: '2', axis: 'x', target: 2.5, name: 'West race wheel' },
    { char: '3', axis: 'x', target: 2.5, name: 'East race wheel' },
  ],
  stores: [
    { c0: 11, r0: 6, c1: 12, r1: 7 },
    { c0: 5, r0: 14, c1: 6, r1: 15 },
    { c0: 13, r0: 15, c1: 14, r1: 16 },
  ],
  fills: [{ c0: 5, r0: 5, c1: 14, r1: 23, level: 0.2 }],
  lamps: [
    [4.0, 2.25, 0, 0.7], [6.0, 2.25, 0, 0.7],
    [2.25, 5.25, 1, 0.7], [2.25, 7.25, 1, 0.7],
    [7.75, 8.75, 2, 0.7], [7.75, 10.75, 2, 0.7],
  ],
  debris: [
    { x0: 3, z0: 3.2, x1: 7, z1: 7, n: 9, kinds: ['duck', 'lily', 'lily'] },
    { x0: 3, z0: 8, x1: 7, z1: 11.4, n: 9, kinds: ['lily', 'duck', 'lily', 'plank'] },
  ],
  sky: [0.0, 0.45],
  // Ease each pour on and off, so the lake doesn't rebound onto the hummocks: north-west for the top race, then
  // west and east, leaning away from the haystack beside each sill.
  solution: [
    [6, -0.3, -0.45], [2, -0.1, -0.15], [4, 0, 0],
    [5, -0.55, -0.25], [2, -0.2, -0.1], [3, 0, 0],
    [5, 0.55, 0.25], [2, 0.2, 0.1], [3, 0, 0],
    [5, -0.55, -0.25], [2, -0.2, -0.1], [3, 0, 0],
  ],
  // The same pours, let go of at once: each rebound swamps a hummock.
  blunder: [[6, -0.3, -0.45], [4, 0, 0], [5, -0.55, -0.25], [0.3, 0, 0], [5, 0.55, 0.25], [0.3, 0, 0], [5, -0.55, -0.25], [3, 0, 0]],
  decorate(g, wg) {
    const rand = mulberry(31);
    house(g, wg, { x0: 0.75, z0: 0.8, x1: 2.6, z1: 2.5, y: 0.55, h: 0.95, ridge: 'x', wall: P.wash[1], roof: P.terracotta[1], windows: 3 });
    // An open hay barn: posts, a slate roof, bales stacked under it.
    g.kind = KIND_DRY;
    g.ground = 0.55;
    for (const x of [7.6, 9.3]) for (const z of [1.0, 2.0, 3.0]) g.box(x - 0.05, 0.55, z - 0.05, x + 0.05, 1.55, z + 0.05, P.woodDark);
    g.kind = KIND_ROOF;
    g.gable(7.5, 0.9, 9.4, 3.1, 1.55, 0.55, 'z', P.slate[0], P.woodDark, 0.12);
    g.kind = KIND_DRY;
    for (let a = 0; a < 3; a++) for (let b = 0; b < 4; b++) for (let l = 0; l < 2 + ((a + b) % 2); l++) {
      const x = 7.75 + a * 0.5, z = 1.15 + b * 0.48, y = 0.55 + l * 0.2;
      g.box(x, y, z, x + 0.44, y + 0.19, z + 0.42, ['#d8b65e', '#cfad55', '#e0c06c'][(a + b + l) % 3], { top: '#e6c975' });
    }
    willow(g, 1.4, 0.55, 4.2, 0.42, rand);
    willow(g, 8.5, 0.55, 6.8, 0.45, rand);
    willow(g, 1.6, 0.55, 10.6, 0.4, rand);
    tree(g, 8.9, 0.55, 4.6, 0.32, rand);
    tree(g, 2.1, 0.55, 11.6, 0.28, rand);
    tree(g, 8.8, 0.55, 11.5, 0.3, rand);
    haystack(g, 1.3, 0.55, 12.85, 0.32, rand);
    haystack(g, 8.7, 0.55, 12.95, 0.28, rand);
    sheep(g, 3.4, 0.55, 12.7, 1, rand);
    sheep(g, 4.5, 0.55, 13.05, -1, rand);
    sheep(g, 6.1, 0.55, 12.6, 1, rand);
    sheep(g, 7.1, 0.55, 13.1, -1, rand);
  },
  endTitle: 'The races are running',
  endText: 'Three wheels turning, and the meadow drains.',
};
