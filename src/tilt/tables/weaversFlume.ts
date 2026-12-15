import { KIND_BLOOM, KIND_DRY, KIND_ROOF, mulberry, type GeoBuilder } from '../../render/geometry';
import { P, pick } from '../../render/palette';
import { DYES, type TableDef } from '../table';

/**
 * Table 2, "Weavers' Flume". The water starts in the head race down the right of the table. Tip it over the sill
 * into the middle run, drive it north past the fulling wheel and squeeze it through the one-cell gap at the top
 * into the last run, then pour it through the dye-house wheel into the pool. Every corner has a low wall with
 * cloth drying just behind it: tilt straight into a corner and the water goes over the wall instead of round it.
 */
export const WEAVERS_FLUME: TableDef = {
  id: 'weavers-flume',
  name: "Weavers' Flume",
  caption: 'Ease the water round every corner of the flume. Keep the cloth dry.',
  goods: 'cloth',
  map: [
    '####################',
    '#hhhhhh=ggg=xxx=AAA#',
    '#hhhhhh=ggg=xxx=AAA#',
    '#hhhhhh=====mmm=AAA#',
    '#hhhhhh=ccckbbb=AAA#',
    '#hhhhhh=ccc=bbb=AAA#',
    '#hhhhhh=ccc=bbb=AAA#',
    '#hhhhhh=ccc=bbb=AAA#',
    '#hhhhhh=ccc=bbb=AAA#',
    '#hhhhhh=ccc=bbb=AAA#',
    '#hhhhhh=ccc=bbb=AAA#',
    '#hhhhhh=ccc=bbb=AAA#',
    '#hhhhhh=ccc=222=AAA#',
    '#hhhhhh=ccc=222=AAA#',
    '#vvvvvv=ccc=bbb=AAA#',
    '#vvvvvv=ccc=bbb=AAA#',
    '#vvvvvv=ccc=bbb=AAA#',
    '#vvvvvv=ccc=bbb=AAA#',
    '#vvvvvv=ccc=bbb=AAA#',
    '#vvvvvv3ccc=bbb1AAA#',
    '#vvvvvv3ccc=bbb1AAA#',
    '#vvvvvv=ccc=bbb1AAA#',
    '#vvvvvv=nnn=====lll#',
    '#vvvvvv=zzz=fff=yyy#',
    '#qqqvvv=zzz=fff=yyy#',
    '#qqqvvv=zzz=fff=yyy#',
    '#qqqvvv=zzz=fff=yyy#',
    '####################',
  ],
  legend: {
    '#': { height: 1.7, surface: 'rim' },
    '=': { height: 1.3, surface: 'wall' },
    h: { height: 1.05, surface: 'yard' },
    g: { height: 1.05, surface: 'garden' },
    f: { height: 0.5, surface: 'garden' },
    // The flume: the head race, then two runs, each lower than the last.
    A: { height: 0.7, surface: 'flume' },
    b: { height: 0.45, surface: 'flume' },
    c: { height: 0.2, surface: 'flume' },
    '1': { height: 0.95, surface: 'sill' },
    '2': { height: 0.45, surface: 'sill' },
    k: { height: 0.6, surface: 'sill' },
    '3': { height: 0.35, surface: 'sill' },
    v: { height: -0.3, surface: 'harbour' },
    q: { height: 0.3, surface: 'quay' },
    // Low walls at the corners, and the drying yards behind them.
    l: { height: 1.15, surface: 'low' },
    m: { height: 0.9, surface: 'low' },
    n: { height: 0.65, surface: 'low' },
    y: { height: 0.7, surface: 'quay' },
    x: { height: 0.45, surface: 'quay' },
    z: { height: 0.2, surface: 'quay' },
  },
  wheels: [
    { char: '1', axis: 'x', target: 1.8, name: 'Head-race wheel' },
    { char: '2', axis: 'z', target: 2.2, name: 'Fulling wheel' },
    { char: '3', axis: 'x', target: 1.6, name: 'Dye-house wheel' },
  ],
  stores: [
    { c0: 16, r0: 24, c1: 18, r1: 26 },
    { c0: 12, r0: 1, c1: 14, r1: 2 },
    { c0: 8, r0: 24, c1: 10, r1: 26 },
  ],
  fills: [
    { c0: 16, r0: 1, c1: 18, r1: 21, level: 0.9 },
    { c0: 1, r0: 14, c1: 6, r1: 26, level: -0.15 },
  ],
  lamps: [
    [7.75, 9.25, 0, 1.3], [7.75, 11.25, 0, 1.3],
    [5.75, 5.6, 1, 1.3], [7.75, 7.4, 1, 1.3],
    [3.75, 9.25, 2, 1.3], [3.75, 10.75, 2, 1.3],
  ],
  debris: [
    { x0: 8.15, z0: 0.7, x1: 9.35, z1: 10.3, n: 10 },
    { x0: 0.8, z0: 7.4, x1: 3.2, z1: 11.6, n: 7 },
  ],
  // Straight into the first corner instead of round it.
  blunder: [[6, -0.5, 0.4], [3, 0, -0.9], [3, 0, 0]],
  decorate(g, wg) {
    const rand = mulberry(23);
    // The weaving shed: two storeys, its long upper windows facing the flume.
    g.kind = 0;
    g.ground = 1.05;
    g.box(0.85, 1.05, 0.8, 2.55, 2.4, 4.1, P.wash[0]);
    g.kind = KIND_ROOF;
    g.gable(0.85, 0.8, 2.55, 4.1, 2.4, 0.55, 'z', P.slate[1], P.wash[0], 0.1);
    g.kind = 0;
    g.box(2.55, 1.05, 3.1, 2.59, 1.62, 3.45, P.door[0]);
    g.box(1.1, 2.55, 1.1, 1.38, 3.25, 1.38, P.plaster[3]);
    for (const z of [1.0, 1.6, 2.2, 2.8, 3.4]) wg.box(2.55, 1.92, z, 2.58, 2.24, z + 0.42, '#ffffff');
    for (const z of [1.15, 2.15]) wg.box(2.55, 1.3, z, 2.58, 1.6, z + 0.34, '#ffffff');
    wg.box(1.45, 1.4, 4.1, 1.95, 1.72, 4.13, '#ffffff');
    // A cottage by the pool.
    g.box(0.75, 1.05, 4.9, 2.5, 2.25, 6.7, P.plaster[2]);
    g.kind = KIND_ROOF;
    g.gable(0.75, 4.9, 2.5, 6.7, 2.25, 0.6, 'x', P.terracotta[2], P.plaster[2], 0.1);
    g.kind = 0;
    g.box(1.45, 1.05, 6.7, 1.75, 1.62, 6.74, P.door[3]);
    g.box(2.05, 2.3, 5.1, 2.3, 3.0, 5.35, P.plaster[3]);
    wg.box(0.95, 1.72, 6.7, 1.3, 1.98, 6.73, '#ffffff');
    wg.box(1.95, 1.72, 6.7, 2.3, 1.98, 6.73, '#ffffff');
    wg.box(2.5, 1.35, 5.55, 2.53, 1.62, 5.9, '#ffffff');
    // Trees on the high ground and in the front garden.
    g.kind = KIND_BLOOM;
    for (const [x, y, z, s] of [[3.1, 1.05, 1.1, 0.3], [3.15, 1.05, 4.6, 0.25], [4.8, 1.05, 1.15, 0.36], [6.5, 0.5, 12.1, 0.32], [7.15, 0.5, 13.0, 0.24]] as const) {
      g.ground = y;
      g.cylinder(x, y, z, 0.045, s * 1.05, P.wood, 6);
      g.puff(x, y + s * 2.2, z, s, pick(P.tree, rand()), 0.9, 0.16, Math.floor(rand() * 99), 1);
    }
    // Dye vats on the quay.
    g.kind = KIND_DRY;
    g.ground = 0.3;
    for (const [x, z, dye] of [[0.85, 12.45, 0], [1.6, 12.4, 1], [0.9, 13.15, 2], [1.62, 13.12, 5]] as const) {
      g.cylinder(x, 0.3, z, 0.23, 0.36, P.woodDark, 12, DYES[dye]);
      g.cylinder(x, 0.3 + 0.08, z, 0.24, 0.035, P.iron, 12);
      g.cylinder(x, 0.3 + 0.27, z, 0.24, 0.035, P.iron, 12);
    }
    // Drying frames at the back of the two front yards, hung with lengths of cloth.
    frame(g, 8.12, 9.38, 11.72, 0.7, rand);
    frame(g, 4.12, 5.38, 11.72, 0.2, rand);
    frame(g, 6.12, 7.38, 0.56, 0.45, rand);
  },
  // Each corner taken at an angle towards its way out.
  solution: [[6, -0.5, 0.4], [3, -0.3, 0], [8, -0.3, -0.35], [3, -0.2, 0], [8, -0.4, 0.3], [4, -0.5, 0.2]],
  sky: [0.35, 0.8],
  endTitle: 'The looms are running',
  endText: 'All three wheels are turning, and the weavers have light to work by.',
};

/** A drying frame across x at depth z, standing on ground y: two posts, a rail and three hanging lengths of cloth. */
function frame(g: GeoBuilder, x0: number, x1: number, z: number, y: number, rand: () => number): void {
  g.kind = KIND_DRY;
  g.ground = y;
  const top = y + 0.95;
  for (const x of [x0, x1]) g.box(x - 0.03, y, z - 0.03, x + 0.03, top, z + 0.03, P.woodDark);
  g.box(x0 - 0.05, top - 0.04, z - 0.025, x1 + 0.05, top, z + 0.025, P.wood);
  const n = 3;
  const w = (x1 - x0 - 0.12) / n;
  for (let k = 0; k < n; k++) {
    const a = x0 + 0.06 + k * w + 0.02;
    const drop = 0.42 + rand() * 0.18;
    g.box(a, top - 0.04 - drop, z - 0.012, a + w - 0.04, top - 0.04, z + 0.012, pick(DYES, rand()));
  }
}
