import { KIND_DRY, mulberry } from '../../render/geometry';
import { P } from '../../render/palette';
import type { Move, TableDef } from '../table';
import { fence, house, sheep, tree, willow } from './props';

/** Rock the table back and forth along one axis: `n` swings of `period` seconds each way and back, tilt `a`. */
export function rock(n: number, period: number, a: number, axis: 'x' | 'z', first: 1 | -1 = 1): Move[] {
  const moves: Move[] = [];
  for (let k = 0; k < n; k++) {
    for (const s of [first, -first]) moves.push(axis === 'x' ? [period / 2, s * a, 0] : [period / 2, 0, s * a]);
  }
  return moves;
}

/**
 * Table 6, "Rocking Weir". A deep mill pond walled in by three high weirs that no steady tilt can top. Rock the
 * table in time with the pond's own slosh and each swing climbs higher, until it spills over a weir and turns the
 * wheel behind it. Rock too hard and the race behind the weir slops up onto the wool.
 */
export const ROCKING_WEIR: TableDef = {
  id: 'rocking-weir',
  name: 'Rocking Weir',
  caption: 'No tilt is steep enough to top the weirs. Rock the table in time with the water.',
  goods: 'wool',
  map: [
    '####################',
    '#hhhhhhhhhhhhhhhhhh#',
    '#hhhhhhhhhhhhhhhhhh#',
    '#wwwnnnnnnnnnnnnwww#',
    '#wwwnnnnnnnnnnnnwww#',
    '#nnnnnnnnnnnnnnnnnn#',
    '#nnnnnnnnnnnnnnnnnn#',
    '#======11111111====#',
    '#pppppppppppppp=eee#',
    '#pppppppppppppp=eee#',
    '#pppppppppppppp3eee#',
    '#pppppppppppppp3eee#',
    '#pppppppppppppp3eee#',
    '#pppppppppppppp3eee#',
    '#pppppppppppppp3eee#',
    '#pppppppppppppp3eee#',
    '#pppppppppppppp3eee#',
    '#pppppppppppppp3eee#',
    '#pppppppppppppp=eee#',
    '#pppppppppppppp=eee#',
    '#======22222222====#',
    '#ssssssssssssssssss#',
    '#ssssssssssssssssss#',
    '#sssssssssssssswwww#',
    '#sssssssssssssswwww#',
    '#hhhhhhhhhhhhhhhhhh#',
    '#hhhhhhhhhhhhhhhhhh#',
    '####################',
  ],
  legend: {
    '#': { height: 1.8, surface: 'rim' },
    '=': { height: 1.5, surface: 'wall' },
    p: { height: 0.0, surface: 'pond' },
    n: { height: 0.3, surface: 'flume' },
    s: { height: 0.3, surface: 'flume' },
    e: { height: 0.3, surface: 'flume' },
    w: { height: 0.75, surface: 'yard' },
    h: { height: 1.5, surface: 'meadow' },
    '1': { height: 1.2, surface: 'sill' },
    '2': { height: 1.2, surface: 'sill' },
    '3': { height: 1.2, surface: 'sill' },
  },
  wheels: [
    { char: '1', axis: 'z', target: 0.9, name: 'North weir wheel' },
    { char: '2', axis: 'z', target: 0.9, name: 'South weir wheel' },
    { char: '3', axis: 'x', target: 2.8, name: 'East weir wheel' },
  ],
  stores: [
    { c0: 1, r0: 3, c1: 3, r1: 4 },
    { c0: 16, r0: 3, c1: 18, r1: 4 },
    { c0: 15, r0: 23, c1: 18, r1: 24 },
  ],
  fills: [{ c0: 1, r0: 8, c1: 14, r1: 19, level: 0.45 }],
  lamps: [
    [3.25, 3.75, 0, 1.5], [7.75, 3.75, 0, 1.5],
    [3.25, 10.25, 1, 1.5], [7.75, 10.25, 1, 1.5],
    [7.75, 4.75, 2, 1.5], [7.75, 9.25, 2, 1.5],
  ],
  debris: [
    { x0: 0.8, z0: 4.3, x1: 7.2, z1: 9.7, n: 10, kinds: ['duck', 'lily', 'duck', 'plank'] },
    { x0: 2, z0: 2.6, x1: 7.6, z1: 3.3, n: 3, kinds: ['plank', 'barrel'] },
    { x0: 0.8, z0: 10.7, x1: 6.8, z1: 11.4, n: 3, kinds: ['barrel', 'plank'] },
  ],
  sky: [0.5, 0.85],
  // Rock east and west in time with the pond, three slow swings, then north and south four quicker ones: the pond
  // is shorter that way, so it sloshes faster. Half tilt is plenty.
  solution: [...rock(3, 3.5, 0.5, 'x'), ...rock(4, 3, 0.5, 'z'), [3, 0, 0]],
  // Rocking too hard throws the races up onto the wool.
  blunder: [...rock(3, 3.5, 0.8, 'x'), ...rock(4, 3, 0.8, 'z'), [3, 0, 0]],
  decorate(g, wg) {
    const rand = mulberry(61);
    // The woollen mill along the north bank, and a dyer's cottage.
    house(g, wg, { x0: 2.0, z0: 0.6, x1: 6.2, z1: 1.45, y: 1.5, h: 0.85, ridge: 'x', wall: P.plaster[3], roof: P.slate[0], windows: 5 });
    house(g, wg, { x0: 7.3, z0: 0.6, x1: 8.6, z1: 1.45, y: 1.5, h: 0.7, ridge: 'x', wall: P.wash[1], roof: P.terracotta[2], windows: 1 });
    tree(g, 1.0, 1.5, 1.0, 0.26, rand);
    tree(g, 9.1, 1.5, 0.95, 0.24, rand);
    // Sheep in the south paddock, behind a fence.
    fence(g, 0.6, 12.55, 9.4, 12.55, 1.5);
    for (const [x, z, f] of [[1.5, 13.0, 1], [2.6, 13.2, -1], [3.4, 12.9, 1], [5.2, 13.15, -1], [6.3, 12.95, 1], [8.1, 13.1, -1]] as const) sheep(g, x, 1.5, z, f, rand);
    willow(g, 4.4, 1.5, 13.05, 0.34, rand);
    tree(g, 9.0, 1.5, 13.05, 0.26, rand);
    // Bales of fleece waiting on the north bank.
    g.kind = KIND_DRY;
    g.ground = 1.5;
    for (const x of [6.5, 6.85]) g.box(x, 1.5, 1.05, x + 0.3, 1.72, 1.4, '#efe8da', { top: '#f6f1e6' });
  },
  endTitle: 'The weirs are singing',
  endText: 'Rocked in time, the pond tops every weir.',
};
