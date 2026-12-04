import type { PuzzleSpec } from '../sim/types';
import type { DistrictDef, LandSurface, Side } from './types';

/** Per-cell facts derived from a district's map, shared by the renderer and validation. */
export interface DistrictGrid {
  w: number;
  d: number;
  /** Basin index per cell (PuzzleSpec order), or -1 for land. */
  basin: Int16Array;
  /** Ground height per cell: basin floor or land height. */
  ground: Float32Array;
  /** Slab height for covered storage cells, else NaN. */
  cover: Float32Array;
  land: (LandSurface | null)[];
  /** Cell count per basin. */
  cells: number[];
}

export interface CompiledDistrict {
  def: DistrictDef;
  puzzle: PuzzleSpec;
  grid: DistrictGrid;
}

export const SIDE_DELTA: Record<Side, [number, number]> = { n: [0, -1], e: [1, 0], s: [0, 1], w: [-1, 0] };

export function compileDistrict(def: DistrictDef): CompiledDistrict {
  const errors: string[] = [];
  const d = def.map.length;
  const w = def.map[0]?.length ?? 0;
  def.map.forEach((row, z) => {
    if (row.length !== w) errors.push(`map row ${z} has ${row.length} cells, expected ${w}`);
  });
  const basinIndex = new Map(def.basins.map((b, i) => [b.id, i]));
  const grid: DistrictGrid = {
    w,
    d,
    basin: new Int16Array(w * d).fill(-1),
    ground: new Float32Array(w * d),
    cover: new Float32Array(w * d).fill(NaN),
    land: new Array(w * d).fill(null),
    cells: def.basins.map(() => 0),
  };
  for (let z = 0; z < d; z++) {
    for (let x = 0; x < w; x++) {
      const ch = def.map[z][x] ?? ' ';
      const entry = def.legend[ch];
      const i = z * w + x;
      if (!entry) {
        errors.push(`map cell (${x}, ${z}) uses "${ch}", which is not in the legend`);
        continue;
      }
      if ('basin' in entry) {
        const b = basinIndex.get(entry.basin);
        if (b === undefined) {
          errors.push(`legend "${ch}" refers to unknown basin "${entry.basin}"`);
          continue;
        }
        grid.basin[i] = b;
        grid.ground[i] = def.basins[b].floor;
        grid.cells[b]++;
        if (entry.cover !== undefined) grid.cover[i] = entry.cover;
      } else {
        grid.ground[i] = entry.land;
        grid.land[i] = entry.surface ?? 'paving';
      }
    }
  }
  const at = (x: number, z: number) => (x >= 0 && z >= 0 && x < w && z < d ? grid.basin[z * w + x] : -2);
  def.basins.forEach((b, i) => {
    if (b.kind !== 'sea' && grid.cells[i] === 0 && b.area === undefined) errors.push(`basin ${b.id} has no cells on the map`);
    if (b.level < b.floor) errors.push(`basin ${b.id} starts below its floor`);
  });
  for (const c of def.connections) {
    const a = basinIndex.get(c.a);
    const b = basinIndex.get(c.b);
    if (a === undefined || b === undefined) {
      errors.push(`connection ${c.id} joins unknown basins`);
      continue;
    }
    const [x, z] = c.at;
    const [dx, dz] = SIDE_DELTA[c.side];
    const here = at(x, z);
    const there = at(x + dx, z + dz);
    const ok = (here === a && there === b) || (here === b && there === a);
    if (!ok) {
      errors.push(
        `connection ${c.id}: cell (${x}, ${z}) side ${c.side} should sit between ${c.a} and ${c.b}, ` +
          `but it is between ${here >= 0 ? def.basins[here].id : 'land/edge'} and ${there >= 0 ? def.basins[there].id : 'land/edge'}`,
      );
    }
  }
  for (const beat of def.beats) {
    for (const id of beat.streets) {
      const b = def.basins.find((x) => x.id === id);
      if (!b) errors.push(`beat ${beat.id} lists unknown street ${id}`);
      else if (b.kind !== 'street') errors.push(`beat ${beat.id} lists ${id}, which is not a street`);
    }
    for (const id of beat.gates) {
      const c = def.connections.find((x) => x.id === id);
      if (!c) errors.push(`beat ${beat.id} lists unknown gate ${id}`);
      else if (c.kind !== 'gate') errors.push(`beat ${beat.id} lists ${id}, which is a weir`);
    }
  }
  const owned = new Map<string, string>();
  for (const beat of def.beats) {
    for (const id of beat.gates) {
      if (owned.has(id)) errors.push(`gate ${id} belongs to both ${owned.get(id)} and ${beat.id}`);
      owned.set(id, beat.id);
    }
  }
  // Story and life: names must line up.
  for (const [name, [x, z]] of Object.entries(def.waypoints)) {
    if (!(x >= 0 && z >= 0 && x < w && z < d)) errors.push(`waypoint ${name} is off the map`);
  }
  for (const v of def.villagers) {
    for (const at of [v.enter, ...v.routine.map((r) => r.at)]) {
      if (!def.waypoints[at]) errors.push(`villager ${v.id} uses unknown waypoint ${at}`);
    }
  }
  const houseIds = new Set(def.houses.map((h) => h.id));
  const villagerIds = new Set(def.villagers.map((v) => v.id));
  for (const e of def.finale) {
    if ((e.type === 'shutters' || e.type === 'lanterns') && Array.isArray(e.houses)) {
      for (const id of e.houses) if (!houseIds.has(id)) errors.push(`finale ${e.type} names unknown house ${id}`);
    }
    if (e.type === 'villagers' && Array.isArray(e.ids)) {
      for (const id of e.ids) if (!villagerIds.has(id)) errors.push(`finale names unknown villager ${id}`);
    }
    if (e.type === 'colour' && e.beat !== 'all' && !def.beats[e.beat]) errors.push(`finale colours unknown beat ${e.beat}`);
  }
  if (errors.length) throw new Error(`District "${def.id}" is invalid:\n  - ${errors.join('\n  - ')}`);

  const puzzle: PuzzleSpec = {
    id: def.id,
    basins: def.basins.map((b, i) => ({
      id: b.id,
      kind: b.kind,
      floor: b.floor,
      area: b.kind === 'sea' ? Infinity : (b.area ?? grid.cells[i]),
      initialLevel: b.kind === 'sea' ? def.seaLevel : b.level,
      rim: b.rim,
    })),
    connections: def.connections.map((c) => ({
      id: c.id,
      a: c.a,
      b: c.b,
      sill: c.sill,
      kind: c.kind,
      open: c.open,
      rate: c.rate,
    })),
    beats: def.beats.map((b) => ({ id: b.id, streets: b.streets, gates: b.gates, tutorial: b.tutorial })),
  };
  return { def, puzzle, grid };
}
