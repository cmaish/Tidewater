import { KIND_DRY, mulberry } from '../../render/geometry';
import { P } from '../../render/palette';
import type { TableDef } from '../table';
import { boat, clutter, house, tree } from './props';

/**
 * Table 7, "Tide Mill". The sea comes and goes on its own clock. At high water a gentle lean north lifts it over
 * the three sills into the mill ponds; at low water a lean south pours the ponds back out through the same wheels.
 * Lean south while the tide is up and the sea runs over the salt pans; shove too hard and the rebound does the same.
 */
export const TIDE_MILL: TableDef = {
  id: 'tide-mill',
  name: 'Tide Mill',
  caption: 'Fill the mill pond at high water, empty it at low. Watch the salt pans.',
  goods: 'salt',
  map: [
    '####################',
    '#hhhhhhhhhhhhhhhhhh#',
    '#hhhhhhhhhhhhhhhhhh#',
    '#hhhhhhhhhhhhhhhhhh#',
    '#==================#',
    '#wwwww=mmmmmm=eeeee#',
    '#wwwww=mmmmmm=eeeee#',
    '#wwwww=mmmmmm=eeeee#',
    '#wwwww=mmmmmm=eeeee#',
    '#wwwww=mmmmmm=eeeee#',
    '#wwwww=mmmmmm=eeeee#',
    '#wwwww=mmmmmm=eeeee#',
    '#wwwww=mmmmmm=eeeee#',
    '#wwwww=mmmmmm=eeeee#',
    '#wwwww=mmmmmm=eeeee#',
    '#=111===2222===333=#',
    '#ssssssssssssssssss#',
    '#ssssssssssssssssss#',
    '#ssssssssssssssssss#',
    '#ssssssssssssssssss#',
    '#ssssssssssssssssss#',
    '#ssssssssssssssssss#',
    '#ssssssssssssssssss#',
    '#ssssssssssssssssss#',
    '#ssssssssssssssssss#',
    'RsttttssttttssttttsR',
    'RsttttssttttssttttsR',
    'RRRRRRRRRRRRRRRRRRRR',
  ],
  legend: {
    '#': { height: 1.4, surface: 'rim' },
    R: { height: 0.8, surface: 'rim' },
    '=': { height: 1.1, surface: 'wall' },
    h: { height: 1.1, surface: 'meadow' },
    w: { height: 0.3, surface: 'pond' },
    m: { height: 0.3, surface: 'pond' },
    e: { height: 0.3, surface: 'pond' },
    s: { height: -0.4, surface: 'harbour' },
    t: { height: 0.55, surface: 'sand' },
    '1': { height: 0.5, surface: 'sill' },
    '2': { height: 0.5, surface: 'sill' },
    '3': { height: 0.5, surface: 'sill' },
  },
  wheels: [
    { char: '1', axis: 'z', target: 4, name: 'West pond wheel' },
    { char: '2', axis: 'z', target: 5, name: 'Mill pond wheel' },
    { char: '3', axis: 'z', target: 4, name: 'East pond wheel' },
  ],
  stores: [
    { c0: 2, r0: 25, c1: 5, r1: 26 },
    { c0: 8, r0: 25, c1: 11, r1: 26 },
    { c0: 14, r0: 25, c1: 17, r1: 26 },
  ],
  fills: [
    { c0: 1, r0: 5, c1: 18, r1: 14, level: 0.4 },
  ],
  tide: { c0: 1, r0: 16, c1: 18, r1: 26, low: -0.2, high: 0.4, period: 30 },
  lamps: [
    [0.75, 7.75, 0, 1.1], [2.75, 7.75, 0, 1.1],
    [3.75, 7.75, 1, 1.1], [6.25, 7.75, 1, 1.1],
    [7.25, 7.75, 2, 1.1], [9.25, 7.75, 2, 1.1],
  ],
  debris: [
    { x0: 0.8, z0: 8.4, x1: 9.2, z1: 12.2, n: 10, kinds: ['barrel', 'duck', 'plank', 'duck'] },
  ],
  sky: [0.6, 0.9],
  // Wait for high water and lean north while it peaks; ease off as it turns. At low water, lean south to pour the
  // ponds back out to sea.
  solution: [[11, 0, 0], [8, 0, -0.4], [4, 0, 0], [3, 0, 0], [6, 0, 0.4], [3, 0, 0]],
  // Pour the ponds out while the tide is still up: the sea runs over the salt pans.
  blunder: [[11, 0, 0], [8, 0, -0.4], [4, 0, 0.4], [3, 0, 0]],
  decorate(g, wg) {
    const rand = mulberry(71);
    // The tide mill on the bank above the ponds, with its sluice-keeper's cottage and a salt store.
    house(g, wg, { x0: 3.6, z0: 0.6, x1: 6.4, z1: 1.9, y: 1.1, h: 1.15, ridge: 'x', wall: P.plaster[0], roof: P.slate[3], windows: 4 });
    house(g, wg, { x0: 0.7, z0: 0.65, x1: 2.2, z1: 1.85, y: 1.1, h: 0.75, ridge: 'x', wall: P.wash[3], roof: P.terracotta[0], windows: 2 });
    house(g, wg, { x0: 7.4, z0: 0.65, x1: 9.3, z1: 1.85, y: 1.1, h: 0.7, ridge: 'z', wall: P.plaster[2], roof: P.slate[2], windows: 1 });
    tree(g, 2.85, 1.1, 1.15, 0.27, rand);
    tree(g, 6.95, 1.1, 1.5, 0.22, rand);
    clutter(g, 2.7, 1.1, 1.75, rand);
    // Heaps of raked salt along the pans, and boats drawn up on the bank.
    g.kind = KIND_DRY;
    for (const [x, z] of [[0.75, 12.6], [3.4, 13.25], [9.25, 12.6], [6.55, 13.25]] as const) {
      g.ground = 0.55;
      g.puff(x, 0.58, z, 0.14, '#f4f1ea', 0.7, 0.18, Math.floor(rand() * 99), 1);
    }
    boat(g, 2.0, 1.1, 2.25, P.hull[0]);
    boat(g, 8.3, 1.1, 2.25, P.hull[4]);
  },
  endTitle: 'Turning with the tide',
  endText: 'In at high water, out at low: the mill grinds salt on the turn of the tide.',
};
