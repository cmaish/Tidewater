import { KIND_DRY, KIND_ROOF, mulberry, type GeoBuilder } from '../../render/geometry';
import { P } from '../../render/palette';
import type { TableDef } from '../table';
import { clutter, house, tree } from './props';

/** A malt kiln: a square brick base under a steep pyramid roof and a white cowl. */
function kiln(g: GeoBuilder, x: number, y: number, z: number, w: number): void {
  g.kind = KIND_DRY;
  g.ground = y;
  g.box(x - w / 2, y, z - w / 2, x + w / 2, y + 0.75, z + w / 2, '#b7684a');
  g.kind = KIND_ROOF;
  g.cylinder(x, y + 0.75, z, w * 0.72, 0.75, P.slate[1], 4, P.slate[0], 0.06);
  g.kind = KIND_DRY;
  g.cylinder(x, y + 1.48, z, 0.09, 0.2, '#f4efe6', 6, '#ffffff', 0.04);
}

/**
 * Table 8, "Brewery Yards". Two yards, each with its own water, and one table to tip them both. The east water must
 * go north and the west water south: lean south first and the east tun slops over the malt. Lean north first, but
 * gently, or the west pond climbs onto the sacks at its far end.
 */
export const BREWERY_YARDS: TableDef = {
  id: 'brewery-yards',
  name: 'Brewery Yards',
  caption: 'Two yards, two waters, one table. Work out which to move first.',
  goods: 'malt',
  map: [
    '####################',
    '#mmaaaaaa##nnnnnnnn#',
    '#mmaaaaaa##nnnnnnnn#',
    '#aaaaaaaa##nnnnnnnn#',
    '#aaaaaaaa##nnnnnnnn#',
    '#aaaaaaaa##nnnnnnnn#',
    '#aaaaaaaa##nnnnnnmm#',
    '#aaaaaaaa##nnnnnnmm#',
    '#==1111==##==4444==#',
    '#cccccccc##cccccccc#',
    '#cccccccc##cccccccc#',
    '#cccccccc##cccccccc#',
    '#cccccccc##cccccccc#',
    '#cccccccc##cccccccc#',
    '#cccccccc##cccccccc#',
    '#cccccccc##cccccccc#',
    '#cccccccc##cccccccc#',
    '#cccccccc##cccccccc#',
    '#==3333==##==2222==#',
    '#tttttttt##bbbbbbbb#',
    '#tttttttt##bbbbbbbb#',
    '#tttttttt##bbbbbbbb#',
    '#tttttttt##bbbbbbbb#',
    '#tttttttt##bbbbbbbb#',
    '#tttttttt##bbbbbbbb#',
    '#tttttttt##bbbbbmmm#',
    '#tttttttt##bbbbbmmm#',
    '####################',
  ],
  legend: {
    '#': { height: 1.6, surface: 'rim' },
    '=': { height: 1.3, surface: 'wall' },
    a: { height: 0.25, surface: 'pond' },
    c: { height: 0.3, surface: 'flume' },
    t: { height: -0.3, surface: 'pond' },
    b: { height: 0.25, surface: 'pond' },
    n: { height: -0.4, surface: 'pond' },
    m: { height: 0.7, surface: 'yard' },
    '1': { height: 0.5, surface: 'sill' },
    '2': { height: 0.5, surface: 'sill' },
    '3': { height: 0.35, surface: 'sill' },
    '4': { height: 0.35, surface: 'sill' },
  },
  wheels: [
    { char: '1', axis: 'z', target: 1.1, name: 'Malt-house wheel' },
    { char: '2', axis: 'z', target: 1, name: 'Mash wheel' },
    { char: '3', axis: 'z', target: 0.6, name: 'Cooper\'s wheel' },
  ],
  stores: [
    { c0: 17, r0: 6, c1: 18, r1: 7 },
    { c0: 16, r0: 25, c1: 18, r1: 26 },
    { c0: 1, r0: 1, c1: 2, r1: 2 },
  ],
  fills: [
    { c0: 1, r0: 1, c1: 8, r1: 7, level: 0.48 },
    { c0: 11, r0: 19, c1: 18, r1: 26, level: 0.48 },
  ],
  lamps: [
    [1.25, 4.25, 0, 1.3], [3.75, 4.25, 0, 1.3],
    [6.25, 9.25, 1, 1.3], [8.75, 9.25, 1, 1.3],
    [1.25, 9.25, 2, 1.3], [3.75, 9.25, 2, 1.3],
  ],
  debris: [
    { x0: 1.6, z0: 1.6, x1: 4.2, z1: 3.6, n: 5, kinds: ['barrel', 'plank', 'duck'] },
    { x0: 5.8, z0: 9.8, x1: 8.2, z1: 12.4, n: 5, kinds: ['barrel', 'duck', 'plank'] },
  ],
  sky: [0.65, 0.95],
  // North first, gently, to send the east water up through the mash wheel; then south, to run the west water
  // down past the malt-house and cooper's wheels while the east water stays trapped in its tun.
  solution: [[6, 0, -0.4], [4, 0, 0], [8, 0, 0.5], [4, 0, 0]],
  // South first: the east tun slops over its malt.
  blunder: [[8, 0, 0.5], [4, 0, 0], [6, 0, -0.4], [4, 0, 0]],
  decorate(g, wg) {
    const rand = mulberry(83);
    // The brewhouse runs along the spine between the yards: a tall tower, two kilns and a long malting floor.
    house(g, wg, { x0: 4.55, z0: 0.6, x1: 5.45, z1: 2.4, y: 1.6, h: 1.5, ridge: 'z', wall: P.plaster[3], roof: P.slate[1], windows: 1 });
    kiln(g, 5.0, 1.6, 3.2, 0.8);
    house(g, wg, { x0: 4.55, z0: 4.0, x1: 5.45, z1: 9.0, y: 1.6, h: 0.8, ridge: 'z', wall: '#c98a62', roof: P.terracotta[1], windows: 1, door: '+x' });
    kiln(g, 5.0, 1.6, 9.9, 0.8);
    house(g, wg, { x0: 4.55, z0: 10.8, x1: 5.45, z1: 13.4, y: 1.6, h: 1.0, ridge: 'z', wall: P.plaster[1], roof: P.slate[2], windows: 1, door: '-x' });
    // Barrels stacked at the ends of the yards.
    g.kind = KIND_DRY;
    for (const [x, z] of [[0.25, 13.6], [9.75, 0.35]] as const) clutter(g, x - 0.1, 1.6, z - 0.15, rand);
    tree(g, 9.7, 1.6, 13.7, 0.2, rand);
    tree(g, 0.3, 1.6, 0.3, 0.2, rand);
  },
  endTitle: 'The coppers are boiling',
  endText: 'Two yards, two waters, three wheels: the brew is on.',
};
