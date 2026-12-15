import { KIND_DRY, mulberry, type GeoBuilder } from '../../render/geometry';
import { P } from '../../render/palette';
import type { TableDef } from '../table';
import { clutter, house, tree } from './props';

/** A striped lighthouse; its lamp room goes in the window layer, so it lights with the harbour. */
function lighthouse(g: GeoBuilder, wg: GeoBuilder, x: number, y: number, z: number): void {
  g.kind = KIND_DRY;
  g.ground = y;
  for (let k = 0; k < 4; k++) g.cylinder(x, y + k * 0.32, z, 0.24 - k * 0.02, 0.32, k % 2 ? '#c8694b' : '#f4efe6', 12);
  g.cylinder(x, y + 1.28, z, 0.22, 0.05, P.iron, 12);
  wg.cylinder(x, y + 1.33, z, 0.14, 0.22, '#ffffff', 10);
  g.cylinder(x, y + 1.55, z, 0.19, 0.16, P.iron, 10, P.iron, 0.02);
}

/**
 * Table 10, "Harbour Lights". Dusk, and every trick at once. Lean the evening tide in over the harbour sill while it
 * is high: the harbour wheel lifts the canal gate. Lean west to run the harbour through the canal and float the
 * lanterns; the canal wheel lifts the lantern gate. Then, with the tide out, lean south and the lanterns sail out to
 * sea. Shove the tide too hard and it floods the quays; lean south at high water and the sea runs over the mole.
 */
export const HARBOUR_LIGHTS: TableDef = {
  id: 'harbour-lights',
  name: 'Harbour Lights',
  caption: 'Bring the evening tide in, float the lanterns, and send them out to sea.',
  goods: 'cargo',
  map: [
    '####################',
    '#hhhhhhhhhhhhhhhhhh#',
    '#hhhhhhhhhhhhhhhhhh#',
    '#hhhhhhhhhhhhhhhhhh#',
    '#==================#',
    '#LLLLLLLL==iiiiiiqq#',
    '#LLLLLLLL==iiiiiiqq#',
    '#LLLLLLLL==iiiiiiqq#',
    '#LLLLLLLL2Aiiiiiiii#',
    '#LLLLLLLL2Aiiiiiiii#',
    '#LLLLLLLL==iiiiiiii#',
    '#LLLLLLLL==iiiiiiii#',
    '#LLLLLLLL==iiiiiiii#',
    '#==BBBB====1111====#',
    '#oooooooo#eeeeeeeqq#',
    '#oooooooo#eeeeeeeqq#',
    '#oooooooo#eeeeeeeqq#',
    '#oooooooo#eeeeeeeqq#',
    '#==3333==#eeeeeeeqq#',
    '#ssssssssssssssssss#',
    '#ssssssssssssssssss#',
    '#ssssssssssssssssss#',
    '#ssssssssssssssssss#',
    '#ssssssssssssssssss#',
    '#ssssssssssssssssss#',
    'RssssssQQQQQQssssssR',
    'RssssssQQQQQQssssssR',
    'RRRRRRRRRRRRRRRRRRRR',
  ],
  legend: {
    '#': { height: 1.5, surface: 'rim' },
    R: { height: 0.8, surface: 'rim' },
    '=': { height: 1.3, surface: 'wall' },
    h: { height: 1.3, surface: 'setts' },
    L: { height: 0.25, surface: 'pond' },
    i: { height: 0.1, surface: 'harbour' },
    o: { height: 0.25, surface: 'harbour' },
    e: { height: -0.4, surface: 'harbour' },
    s: { height: -0.4, surface: 'harbour' },
    q: { height: 0.9, surface: 'quay' },
    Q: { height: 0.55, surface: 'quay' },
    '1': { height: 0.55, surface: 'sill' },
    '2': { height: 0.3, surface: 'sill' },
    '3': { height: 0.5, surface: 'sill' },
    A: { height: 1.3, surface: 'sill' },
    B: { height: 1.3, surface: 'sill' },
  },
  wheels: [
    { char: '1', axis: 'z', target: 6, name: 'Harbour wheel' },
    { char: '2', axis: 'x', target: 7, name: 'Canal wheel' },
    { char: '3', axis: 'z', target: 4, name: 'Lantern wheel' },
  ],
  gates: [
    { char: 'A', open: 0.3, wheel: 0, axis: 'x' },
    { char: 'B', open: 0.25, wheel: 1, axis: 'z' },
  ],
  stores: [
    { c0: 17, r0: 5, c1: 18, r1: 7 },
    { c0: 7, r0: 25, c1: 12, r1: 26 },
    { c0: 17, r0: 14, c1: 18, r1: 16 },
  ],
  fills: [],
  tide: { c0: 1, r0: 19, c1: 18, r1: 26, low: -0.15, high: 0.45, period: 30 },
  lamps: [
    [5.25, 6.75, 0, 1.3], [7.75, 6.75, 0, 1.3],
    [4.75, 3.75, 1, 1.3], [4.75, 5.25, 1, 1.3],
    [1.25, 9.25, 2, 1.3], [3.75, 9.25, 2, 1.3],
  ],
  debris: [
    { x0: 0.8, z0: 2.8, x1: 4.2, z1: 6.2, n: 14, kinds: ['lantern'] },
    { x0: 0.8, z0: 10.2, x1: 9.2, z1: 12.2, n: 7, kinds: ['barrel', 'plank', 'duck', 'barrel'] },
  ],
  sky: [0.85, 1.0],
  // Lean gently north through high water; west as it ebbs, to run the harbour through the canal; then south at low
  // water, before the tide comes back, to send the lanterns out.
  solution: [[11, 0, 0], [8, 0, -0.3], [10, -0.45, 0], [4, 0, 0], [8, 0, 0.4], [4, 0, 0]],
  // Shove the tide in: it floods every quay.
  blunder: [[11, 0, 0], [8, 0, -0.6], [10, -0.45, 0], [4, 0, 0], [8, 0, 0.4], [4, 0, 0]],
  decorate(g, wg) {
    const rand = mulberry(101);
    // The harbour town along the top, every window ready to light.
    const walls = [P.wash[0], P.plaster[1], P.wash[3], P.wash[4], P.plaster[2], P.wash[1]];
    const roofs = [P.slate[1], P.terracotta[1], P.slate[0], P.terracotta[2], P.slate[2], P.terracotta[0]];
    for (let k = 0; k < 6; k++) {
      const x0 = 0.6 + k * 1.48;
      house(g, wg, { x0, z0: 0.6, x1: x0 + 1.32, z1: 1.95, y: 1.3, h: 0.75 + (k % 3) * 0.18, ridge: 'x', wall: walls[k], roof: roofs[k], windows: 2 });
    }
    lighthouse(g, wg, 9.0, 0.9, 8.95);
    clutter(g, 8.6, 0.9, 7.6, rand);
    tree(g, 0.3, 1.5, 9.2, 0.2, rand);
  },
  endTitle: 'Harbour lights',
  endText: 'The lanterns drift out on the ebb, and the whole harbour is lit.',
};
