import { GeoBuilder, KIND_DRY, KIND_ROOF, mulberry } from '../../render/geometry';
import { P } from '../../render/palette';
import type { TableDef } from '../table';
import { clutter, house, tree } from './props';

/** A drying loft: an open slatted shed between x0 and x1, hung with rows of white sheets. */
function loft(g: GeoBuilder, x0: number, x1: number, z0: number, z1: number, y: number): void {
  g.kind = KIND_DRY;
  g.ground = y;
  for (const x of [x0, x1]) for (const z of [z0, z1]) g.box(x - 0.04, y, z - 0.04, x + 0.04, y + 0.85, z + 0.04, P.woodDark);
  g.kind = KIND_ROOF;
  g.gable(x0 - 0.08, z0 - 0.08, x1 + 0.08, z1 + 0.08, y + 0.85, 0.35, 'z', P.slate[2], P.woodDark, 0.08);
  g.kind = KIND_DRY;
  for (let k = 0; k < 3; k++) {
    const x = x0 + ((x1 - x0) * (k + 0.5)) / 3;
    g.box(x - 0.008, y + 0.74, z0, x + 0.008, y + 0.755, z1, P.rope);
    for (let z = z0 + 0.12; z < z1 - 0.1; z += 0.2) g.box(x - 0.006, y + 0.42 + (k % 2) * 0.04, z, x + 0.006, y + 0.74, z + 0.15, '#f7f3ea');
  }
}

/**
 * Table 4, "Paper Mill". The wheels work the mill's sluices. Pour the rag pond through the first wheel and it
 * lifts the gate on the high dam: the dam comes down the head race in a rush, right past the paper loft, so lean
 * the table away as it opens. Push the head race over its sill to wake the second wheel, which opens the rag
 * channel's gate, and the two waters meet in the vat yard for the last wheel.
 */
export const PAPER_MILL: TableDef = {
  id: 'paper-mill',
  name: 'Paper Mill',
  caption: 'Each wheel lifts a sluice gate. Lean away from the rush when the dam opens.',
  goods: 'paper',
  map: [
    '####################',
    '#ppppppphhhdddddddd#',
    '#ppppppphhhdddddddd#',
    '#ppppppphhhdddddddd#',
    '#ppppppphhhdddddddd#',
    '#ppppppphhhdddddddd#',
    '#ppppppphhhdddddddd#',
    '#ppppppphhhdddddddd#',
    '#=11====hhh==AAA===#',
    '#rrrrrrr=cccccccccc#',
    '#rrrrrrr=cccccccccc#',
    '#rrrrrrr=cccccccqqq#',
    '#rrrrrrr=cccccccqqq#',
    '#=BB======22=======#',
    '#ffffffffffff=hhhhh#',
    '#ffffffffffff=hhhhh#',
    '#ffffffffffff=hhhhh#',
    '#ffffffffffii=hhhhh#',
    '#ffffffffffii=hhhhh#',
    '#ffffffffffii=hhhhh#',
    '#ffffffffffff=hhhhh#',
    '#=====33333========#',
    'RvvvvvvvvvvvvvvvvvvR',
    'RvvvvvvvvvvvvvvvvvvR',
    'RkkkkvvvvvvvvvvvvvvR',
    'RkkkkvvvvvvvvvvvvvvR',
    'RkkkkvvvvvvvvvvvvvvR',
    'RRRRRRRRRRRRRRRRRRRR',
  ],
  legend: {
    '#': { height: 1.7, surface: 'rim' },
    R: { height: 0.85, surface: 'rim' },
    '=': { height: 1.45, surface: 'wall' },
    h: { height: 1.4, surface: 'yard' },
    p: { height: 0.45, surface: 'pond' },
    '1': { height: 0.66, surface: 'sill' },
    d: { height: 0.65, surface: 'pond' },
    A: { height: 1.45, surface: 'sill' },
    r: { height: 0.0, surface: 'pond' },
    c: { height: 0.35, surface: 'setts' },
    q: { height: 0.95, surface: 'quay' },
    B: { height: 1.0, surface: 'sill' },
    '2': { height: 0.82, surface: 'sill' },
    f: { height: 0.1, surface: 'flume' },
    i: { height: 0.5, surface: 'quay' },
    '3': { height: 0.3, surface: 'sill' },
    v: { height: -0.2, surface: 'harbour' },
    k: { height: 0.55, surface: 'quay' },
  },
  wheels: [
    { char: '1', axis: 'z', target: 1.5, name: 'Rag-pond wheel' },
    { char: '2', axis: 'z', target: 2.2, name: 'Beater wheel' },
    { char: '3', axis: 'z', target: 2.5, name: 'Vat-house wheel' },
  ],
  gates: [
    { char: 'A', open: 0.65, wheel: 0, axis: 'z' },
    { char: 'B', open: 0.0, wheel: 1, axis: 'z' },
  ],
  stores: [
    { c0: 16, r0: 11, c1: 18, r1: 12 },
    { c0: 11, r0: 17, c1: 12, r1: 19 },
    { c0: 1, r0: 24, c1: 4, r1: 26 },
  ],
  fills: [
    { c0: 1, r0: 1, c1: 7, r1: 7, level: 0.63 },
    { c0: 11, r0: 1, c1: 18, r1: 7, level: 1.0 },
    { c0: 1, r0: 22, c1: 18, r1: 26, level: -0.12 },
  ],
  lamps: [
    [0.75, 4.25, 0, 1.45], [2.75, 4.25, 0, 1.45],
    [4.25, 6.75, 1, 1.45], [6.75, 6.75, 1, 1.45],
    [2.25, 10.75, 2, 1.45], [5.75, 10.75, 2, 1.45],
  ],
  debris: [
    { x0: 0.8, z0: 0.8, x1: 3.3, z1: 3.4, n: 6, kinds: ['plank', 'duck', 'plank'] },
    { x0: 5.8, z0: 0.8, x1: 9.2, z1: 3.4, n: 7, kinds: ['duck', 'plank', 'barrel'] },
    { x0: 2.6, z0: 11.3, x1: 9.2, z1: 13.3, n: 8, kinds: ['barrel', 'plank', 'duck'] },
  ],
  sky: [0.3, 0.75],
  // Pour the rag pond west of south to open the dam, keep leaning west through the rush, then push the head race
  // south-west over the beater sill and hold it while the rag gate rises. Last, pour the vat yard south, a touch
  // east, so the outflow misses the river quay.
  solution: [
    [6, -0.45, 0.5], [5, -0.6, 0.1], [8, -0.6, 0.5], [3, -0.2, 0.2], [3, 0, 0],
    [6, 0.1, 0.6], [3, 0, 0.2], [3, 0, 0],
  ],
  // Lean into the dam's rush instead of away from it: it runs straight over the paper loft.
  blunder: [[6, -0.45, 0.5], [5, 0.3, 0.3], [3, 0, 0]],
  decorate(g, wg) {
    const rand = mulberry(41);
    // The mill on its causeway between the rag pond and the dam: tall and narrow, with a drying loft behind.
    house(g, wg, { x0: 4.1, z0: 0.65, x1: 5.4, z1: 2.75, y: 1.4, h: 1.35, ridge: 'z', wall: P.plaster[1], roof: P.slate[1], chimney: true, windows: 3, door: '+z' });
    loft(g, 4.2, 5.3, 3.0, 4.35, 1.4);
    // The vat house on the east yard, with its stack and yard clutter.
    house(g, wg, { x0: 7.2, z0: 7.25, x1: 9.35, z1: 8.95, y: 1.4, h: 0.95, ridge: 'x', wall: P.wash[0], roof: P.terracotta[1], windows: 2, door: '+z' });
    g.kind = KIND_DRY;
    g.ground = 1.4;
    g.cylinder(7.55, 1.4, 9.55, 0.18, 0.95, '#9a6a4e', 10, '#7d5a3c');
    clutter(g, 8.2, 1.4, 9.45, rand);
    tree(g, 9.15, 1.4, 10.05, 0.3, rand);
    tree(g, 7.25, 1.4, 10.2, 0.24, rand);
  },
  endTitle: 'The mill is beating',
  endText: 'Rags to pulp, pulp to paper: all three wheels at work.',
};
