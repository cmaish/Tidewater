import { KIND_BLOOM, KIND_DRY, KIND_ROOF, mulberry, type GeoBuilder } from '../../render/geometry';
import { P, pick } from '../../render/palette';
import type { Move, TableDef } from '../table';
import { bench, tree } from './props';

/** Stir the table round in circles: `laps` turns of radius `r`, `period` seconds a turn, anticlockwise on screen. */
export function stir(laps: number, period: number, r: number, start = 0, dir: 1 | -1 = 1): Move[] {
  const moves: Move[] = [];
  const n = 12;
  for (let k = 0; k < laps * n; k++) {
    const a = start + (dir * (k * 2 * Math.PI)) / n;
    moves.push([period / n, Math.round(Math.cos(a) * r * 100) / 100, Math.round(Math.sin(a) * r * 100) / 100]);
  }
  return moves;
}

/** A topiary snail clipped from box, its shell towards -x. */
function snail(g: GeoBuilder, x: number, y: number, z: number, rand: () => number): void {
  g.kind = KIND_BLOOM;
  g.ground = y;
  const leaf = () => pick(['#5a8a40', '#628f46', '#557f3c'], rand());
  g.puff(x + 0.05, y + 0.1, z, 0.16, leaf(), 2.6, 0.12, 3, 1);
  g.puff(x + 0.42, y + 0.2, z, 0.13, leaf(), 1.1, 0.12, 4, 1);
  g.puff(x - 0.12, y + 0.42, z, 0.3, leaf(), 1.0, 0.14, 5, 1);
  g.puff(x - 0.1, y + 0.45, z + 0.04, 0.16, leaf(), 1.0, 0.1, 6, 1);
  g.kind = KIND_DRY;
  for (const dz of [-0.05, 0.05]) {
    g.box(x + 0.47, y + 0.28, z + dz - 0.012, x + 0.49, y + 0.48, z + dz + 0.012, P.woodDark);
    g.puff(x + 0.48, y + 0.5, z + dz, 0.03, '#3a3330', 1, 0.05, 2, 1);
  }
}

/** An open garden pavilion: six posts and a pointed roof. */
function pavilion(g: GeoBuilder, x: number, y: number, z: number, r: number): void {
  g.kind = KIND_DRY;
  g.ground = y;
  g.cylinder(x, y, z, r * 1.05, 0.06, P.paving, 12);
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    g.cylinder(x + Math.cos(a) * r * 0.9, y + 0.06, z + Math.sin(a) * r * 0.9, 0.035, 0.6, '#f4efe6', 6);
  }
  g.kind = KIND_ROOF;
  g.cylinder(x, y + 0.66, z, r * 1.12, 0.42, P.seaGlass[1], 6, P.seaGlass[0], 0.03);
  g.kind = KIND_DRY;
  g.cylinder(x, y + 0.06, z, 0.2, 0.25, P.woodDark, 10, '#f4efe6');
}

/**
 * Table 5, "Snail Garden". A rill runs all the way round the garden, shallow water in a loop, with three wheels set
 * in it. Stir the table round in circles and the water chases itself round the loop through every wheel. Stir in
 * time with it: too slow and it pools in a corner and climbs onto the tea; too fast and it can't keep up.
 */
export const SNAIL_GARDEN: TableDef = {
  id: 'snail-garden',
  name: 'Snail Garden',
  caption: 'Stir the table round and round to send the water chasing through the garden rill.',
  goods: 'tea',
  map: [
    '####################',
    '#oooooooo1ooooooooo#',
    '#oooooooo1ooooooooo#',
    '#oooooooo1ooooooooo#',
    '#oooHHHHHHHHHHttooo#',
    '#oooHggggggggHttooo#',
    '#oooHgHHHHHHgggHooo#',
    '#oooHgHggggHggggooo#',
    '#oooHgHgHHgHggggooo#',
    '#oooHgHgHggHggggooo#',
    '#oooHgHgHgHHggggooo#',
    '#oooHgHgHgggggggooo#',
    '#oooHgHgHHHHHgggooo#',
    '#oooHgHggggggggHooo#',
    '#333HgHHHHHHHHgH222#',
    '#oooHggggggggggHooo#',
    '#oooHggggggggggHooo#',
    '#oooHggggggggggHooo#',
    '#oooHggggggggggHoou#',
    '#oooHggggggggggHoou#',
    '#oooHggggggggggHoou#',
    '#oooHggggggggggHooo#',
    '#oootttHHHHHHHHHooo#',
    '#oootttHHHHHHHHHooo#',
    '#oooooooooooooooooo#',
    '#oooooooooooooooooo#',
    '#oooooooooooooooooo#',
    '####################',
  ],
  legend: {
    '#': { height: 1.4, surface: 'rim' },
    o: { height: 0.0, surface: 'pond' },
    '1': { height: 0.0, surface: 'pond' },
    '2': { height: 0.0, surface: 'pond' },
    '3': { height: 0.0, surface: 'pond' },
    g: { height: 0.9, surface: 'garden' },
    H: { height: 1.25, surface: 'hedge' },
    t: { height: 0.5, surface: 'setts' },
    u: { height: 0.6, surface: 'setts' },
  },
  wheels: [
    { char: '1', axis: 'x', target: 3.5, name: 'Arbour wheel' },
    { char: '2', axis: 'z', target: 4, name: 'Rose-walk wheel' },
    { char: '3', axis: 'z', target: 4, name: 'Fern wheel' },
  ],
  stores: [
    { c0: 14, r0: 4, c1: 15, r1: 5 },
    { c0: 4, r0: 22, c1: 6, r1: 23 },
    { c0: 18, r0: 18, c1: 18, r1: 20 },
  ],
  fills: [{ c0: 1, r0: 1, c1: 18, r1: 26, level: 0.12 }],
  lamps: [
    [3.9, 2.25, 0, 1.25], [5.6, 2.25, 0, 1.25],
    [7.75, 6.75, 1, 1.25], [7.75, 7.75, 1, 1.25],
    [2.25, 6.75, 2, 1.25], [2.25, 7.75, 2, 1.25],
  ],
  debris: [
    { x0: 0.7, z0: 0.7, x1: 9.3, z1: 1.8, n: 7, kinds: ['lily', 'duck', 'lily'] },
    { x0: 0.7, z0: 2.5, x1: 1.8, z1: 11.5, n: 5, kinds: ['lily', 'lily', 'duck'] },
    { x0: 8.2, z0: 2.5, x1: 9.3, z1: 8.8, n: 4, kinds: ['lily', 'duck'] },
    { x0: 0.7, z0: 12.2, x1: 9.3, z1: 13.3, n: 7, kinds: ['duck', 'lily', 'lily', 'plank'] },
  ],
  sky: [0.4, 0.8],
  // Four steady turns, six seconds a turn: slower and the water pools in a corner, faster and it can't keep up.
  solution: [...stir(4, 6, 0.4), [2, 0, 0]],
  // Stirring too slowly lets the water pool in a corner and climb the terraces.
  blunder: stir(4, 8, 0.45),
  decorate(g) {
    const rand = mulberry(53);
    pavilion(g, 5.0, 0.9, 9.0, 0.6);
    bench(g, 5.0, 0.9, 10.55);
    snail(g, 3.3, 0.9, 10.3, rand);
    for (const [x, z, s] of [[2.9, 7.95, 0.27], [7.1, 7.95, 0.3], [7.15, 10.6, 0.24]] as const) tree(g, x, 0.9, z, s, rand);
    // Beds of flowers along the lawn.
    g.kind = KIND_BLOOM;
    g.ground = 0.9;
    for (let k = 0; k < 14; k++) {
      const x = 2.8 + rand() * 4.4, z = 7.7 + rand() * 3.1;
      if (Math.hypot(x - 5, z - 9) < 0.85 || Math.hypot(x - 3.3, z - 10.3) < 0.5) continue;
      g.puff(x, 0.95, z, 0.07, pick(P.flowers, rand()), 1, 0.2, Math.floor(rand() * 99), 1);
    }
    // A tree in the heart of the spiral.
    tree(g, 4.75, 0.9, 4.75, 0.22, rand, ['#b9d87a', '#c7dc8a']);
  },
  endTitle: 'Tea in the garden',
  endText: 'Round and round the rill goes, and all three wheels turn.',
};
