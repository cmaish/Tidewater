import { KIND_BLOOM, mulberry } from '../../render/geometry';
import { P, pick } from '../../render/palette';
import type { TableDef } from '../table';

/**
 * Table 1, "Mill Steps". Water starts in the mill pond at the top. Tilt the table to slosh it over the pond's sill
 * through the first wheel, steer it across the terrace to the second, then rock it back and forth over the low sill
 * in the harbour to keep the third turning. Three stacks of flour sacks stand on quays along the way.
 */
export const MILL_STEPS: TableDef = {
  id: 'mill-steps',
  name: 'Mill Steps',
  caption: 'Slosh the water through all three mill wheels. Keep the flour dry.',
  goods: 'flour',
  map: [
    '####################',
    '#pppppppppppp=hhhhh#',
    '#pppppppppppp=hhhhh#',
    '#pppppppppppp=hhhhh#',
    '#pppppppppppp=hhhhh#',
    '#pppppppppppp=hhhhh#',
    '#pppppppppppp=hhhhh#',
    '#pppppppppppp=hhhhh#',
    '#========111==hhhhh#',
    '#qqqccccccccccccccc#',
    '#qqqcccccccccqqqqqc#',
    '#ccccccccccccqqqqqc#',
    '#ccccccccccccqqqqqc#',
    '#cccccccccccccccccc#',
    '#cccccccccccccccccc#',
    '#cccccccccccccccccc#',
    '#cccccccccccccccccc#',
    '#222===============#',
    '#aaaaaaaaaaa=aaaaaa#',
    '#aaaaaaaaaaa=aaaaaa#',
    '#aaaaaaaaaaa=aaaaaa#',
    '#aaaaaaaaaaa=aaaaaa#',
    '#aaaaaaaaaaa3aaaaaa#',
    '#aaaaaaaaaaa3aaaaaa#',
    '#aaakkkkaaaa=aaaaaa#',
    '#aaakkkkaaaa=aaaaaa#',
    '#aaakkkkaaaa=aaaaaa#',
    '####################',
  ],
  legend: {
    '#': { height: 1.7, surface: 'rim' },
    '=': { height: 1.45, surface: 'wall' },
    p: { height: 0.25, surface: 'pond' },
    h: { height: 1.05, surface: 'yard' },
    c: { height: 0.3, surface: 'setts' },
    q: { height: 0.68, surface: 'quay' },
    a: { height: 0.0, surface: 'harbour' },
    k: { height: 0.6, surface: 'quay' },
    '1': { height: 0.62, surface: 'sill' },
    '2': { height: 0.3, surface: 'sill' },
    '3': { height: 0.08, surface: 'sill' },
  },
  wheels: [
    { char: '1', axis: 'z', target: 3, name: 'Pond wheel' },
    { char: '2', axis: 'z', target: 3, name: 'Lane wheel' },
    { char: '3', axis: 'x', target: 4.5, name: 'Harbour wheel' },
  ],
  stores: [
    { c0: 14, r0: 10, c1: 16, r1: 12 },
    { c0: 1, r0: 9, c1: 3, r1: 10 },
    { c0: 4, r0: 24, c1: 7, r1: 26 },
  ],
  fills: [{ c0: 1, r0: 1, c1: 12, r1: 7, level: 0.6 }],
  lamps: [
    [3.9, 4.3, 0, 1.45], [6.6, 4.3, 0, 1.45],
    [1.75, 8.7, 1, 1.45], [0.25, 7.5, 1, 1.7],
    [6.25, 9.8, 2, 1.45], [6.25, 12.7, 2, 1.45],
  ],
  debris: [
    { x0: 1, z0: 0.8, x1: 6, z1: 3.6, n: 11 },
    { x0: 1, z0: 5, x1: 9, z1: 12.5, n: 7 },
  ],
  // Tip the whole harbour south at once: the wave climbs the quay.
  blunder: [[8, 0, 1], [3, 0, 0]],
  decorate(g, wg) {
    // Mill house on the yard, with trees.
    g.kind = 0;
    g.ground = 1.05;
    g.box(7.35, 1.05, 0.9, 9.25, 2.45, 3.1, P.plaster[1]);
    g.kind = 5;
    g.gable(7.35, 0.9, 9.25, 3.1, 2.45, 0.75, 'x', P.terracotta[0], P.plaster[1], 0.1);
    g.kind = 0;
    g.box(8.15, 1.05, 3.1, 8.45, 1.6, 3.14, P.door[1]);
    g.box(8.0, 2.45 + 0.3, 1.7, 8.25, 3.45, 1.95, P.plaster[3]);
    const rand = mulberry(11);
    g.kind = KIND_BLOOM;
    for (const [x, z, s] of [[7.6, 3.6, 0.34], [9.0, 3.75, 0.28], [7.4, 0.55, 0.22]] as const) {
      g.ground = 1.05;
      g.cylinder(x, 1.05, z, 0.045, 0.35 * s * 3, P.wood, 6);
      g.puff(x, 1.05 + s * 2.2, z, s, pick(P.tree, rand()), 0.9, 0.16, Math.floor(rand() * 99), 1);
    }
    for (const x of [7.7, 8.9]) {
      wg.box(x - 0.17, 1.95, 3.1, x + 0.17, 2.25, 3.13, '#ffffff');
      wg.box(x - 0.17, 1.35, 3.1, x + 0.17, 1.62, 3.13, '#ffffff');
    }
    wg.box(9.25, 1.9, 1.6, 9.28, 2.2, 2.1, '#ffffff');
  },
  // Pour straight south, angle west to the lane, then rock the harbour east and west, leaning north to keep the
  // swell off the quay.
  solution: [[8, 0.1, 0.7], [8, -0.6, 0.4], [3, 0, 0], [1.8, 0.8, -0.3], [1.8, -0.6, -0.3], [1.8, 0.8, -0.3], [1.8, -0.6, -0.3], [1.8, 0.8, -0.3], [1.8, -0.6, -0.3]],
  sky: [0.2, 0.9],
  endTitle: 'The wheels are turning',
  endText: 'The mill has water again, and the lamps are lit.',
};
