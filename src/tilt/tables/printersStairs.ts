import { mulberry } from '../../render/geometry';
import { P } from '../../render/palette';
import type { TableDef } from '../table';
import { bench, clutter, house, tree } from './props';

/**
 * Table 9, "Printer's Stairs". The water starts at the foot of a stone stair and has to be carried all the way up to
 * the cistern by the printing house. Lean north and keep leaning, a little harder as it climbs: each landing traps
 * a little behind its lip. Shove hard and it arrives at the top in a rush that swamps the books on the far ledge.
 */
export const PRINTERS_STAIRS: TableDef = {
  id: 'printers-stairs',
  name: "Printer's Stairs",
  caption: 'Carry the water up the stairs, one landing at a time.',
  goods: 'books',
  map: [
    '####################',
    '#hhhhhhhhhhhhhhhhhh#',
    '#hhhhhhhhhhhhhhhhhh#',
    '#qqqqqqqqqqqqqqqqqq#',
    '#TTTTTTTTTTTTTTTTTT#',
    '#TTTTTTTTTTTTTTTTTT#',
    '#TTTTTTTTTTTTTTTTTT#',
    '#TTTTTTTTTTTTTTTTTT#',
    '#======333333======#',
    '#hhhhh=cccccc=hhhhh#',
    '#hhhhh=cccccc=hhhhh#',
    '#hhhhh=cccccc=hhhhh#',
    '#hhhhh=cccccc=hhhhh#',
    '#hhhhh=222222=hhhhh#',
    '#hhhhh=bbbbbb=hhhhh#',
    '#hhhhh=bbbbbb=hhhhh#',
    '#hhhhh=bbbbbb=hhhhh#',
    '#hhhhh=bbbbbb=hhhhh#',
    '#hhhhh=111111=hhhhh#',
    '#aaaaaaaaaaaaaaaaaa#',
    '#aaaaaaaaaaaaaaaaaa#',
    '#aaaaaaaaaaaaaaaaaa#',
    '#aaaaaaaaaaaaaaaaaa#',
    '#aaaaaaaaaaaaaaaaaa#',
    '#aaaaaaaaaaaaaaaaaa#',
    '#aaaaaaaaaaaaaaaaaa#',
    'RkkkkkkkkkkkkkkkkkkR',
    'RRRRRRRRRRRRRRRRRRRR',
  ],
  legend: {
    '#': { height: 1.9, surface: 'rim' },
    R: { height: 0.9, surface: 'rim' },
    '=': { height: 1.45, surface: 'wall' },
    h: { height: 1.6, surface: 'setts' },
    a: { height: 0.0, surface: 'pond' },
    b: { height: 0.25, surface: 'flume' },
    c: { height: 0.5, surface: 'flume' },
    T: { height: 0.74, surface: 'pond' },
    q: { height: 1.2, surface: 'setts' },
    k: { height: 0.55, surface: 'setts' },
    '1': { height: 0.38, surface: 'sill' },
    '2': { height: 0.62, surface: 'sill' },
    '3': { height: 0.86, surface: 'sill' },
  },
  wheels: [
    { char: '1', axis: 'z', target: 4, name: 'Press wheel' },
    { char: '2', axis: 'z', target: 3, name: 'Bindery wheel' },
    { char: '3', axis: 'z', target: 1.4, name: 'Type-foundry wheel' },
  ],
  stores: [
    { c0: 2, r0: 3, c1: 5, r1: 3 },
    { c0: 14, r0: 3, c1: 17, r1: 3 },
    { c0: 7, r0: 26, c1: 12, r1: 26 },
  ],
  fills: [{ c0: 1, r0: 19, c1: 18, r1: 25, level: 0.34 }],
  lamps: [
    [3.25, 10.25, 0, 1.45], [6.75, 10.25, 0, 1.45],
    [3.25, 7.25, 1, 1.6], [6.75, 7.25, 1, 1.6],
    [3.25, 4.25, 2, 1.45], [6.75, 4.25, 2, 1.45],
  ],
  debris: [
    { x0: 0.8, z0: 10.8, x1: 9.2, z1: 12.6, n: 9, kinds: ['duck', 'plank', 'barrel', 'duck', 'lily'] },
  ],
  sky: [0.7, 0.95],
  // Lean north at half tilt until the first two landings fill, then a little harder to lift it into the cistern.
  // Ease back slowly.
  solution: [[6, 0, -0.5], [6, 0, -0.7], [4, 0, -0.7], [3, 0, -0.4], [3, 0, -0.15], [3, 0, 0]],
  // One hard shove: the water reaches the top in a rush and over the books.
  blunder: [[4, 0, -0.9], [4, 0, -0.9], [3, 0, -0.4], [3, 0, -0.15], [3, 0, 0]],
  decorate(g, wg) {
    const rand = mulberry(97);
    // The printing house along the top, and the shops that crowd the stair.
    house(g, wg, { x0: 1.2, z0: 0.6, x1: 8.8, z1: 1.45, y: 1.6, h: 1.0, ridge: 'x', wall: P.plaster[0], roof: P.slate[1], windows: 7 });
    house(g, wg, { x0: 0.65, z0: 4.65, x1: 2.75, z1: 6.85, y: 1.6, h: 1.1, ridge: 'z', wall: P.wash[4], roof: P.terracotta[0], windows: 2, door: '+x' });
    house(g, wg, { x0: 0.65, z0: 7.35, x1: 2.75, z1: 9.75, y: 1.6, h: 0.85, ridge: 'x', wall: P.plaster[2], roof: P.slate[3], windows: 2, door: '+x' });
    house(g, wg, { x0: 7.25, z0: 4.65, x1: 9.35, z1: 7.4, y: 1.6, h: 0.9, ridge: 'x', wall: P.wash[2], roof: P.slate[0], windows: 2, door: '-x' });
    house(g, wg, { x0: 7.25, z0: 7.9, x1: 9.35, z1: 9.75, y: 1.6, h: 1.15, ridge: 'z', wall: P.wash[5], roof: P.terracotta[2], windows: 2, door: '-x' });
    tree(g, 0.35, 1.9, 0.35, 0.2, rand);
    tree(g, 9.65, 1.9, 0.35, 0.2, rand);
    clutter(g, 3.0, 1.6, 9.3, rand);
    bench(g, 7.0, 1.6, 9.95);
  },
  endTitle: 'Hot off the press',
  endText: 'Water at the top of the stairs, and every press is running.',
};
