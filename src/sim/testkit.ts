import type { BasinSpec, ConnectionSpec, PuzzleSpec } from './types';

/** Small helpers for writing puzzles in tests. */
export const street = (id: string, floor: number, area: number, level: number, rim = 99): BasinSpec => ({
  id, kind: 'street', floor, area, initialLevel: level, rim,
});
export const storage = (id: string, floor: number, area: number, level: number, rim = 99): BasinSpec => ({
  id, kind: 'storage', floor, area, initialLevel: level, rim,
});
export const sea = (level: number, id = 'sea'): BasinSpec => ({
  id, kind: 'sea', floor: level - 5, area: 1, initialLevel: level, rim: 99,
});
export const gate = (id: string, a: string, b: string, sill: number, open = false): ConnectionSpec => ({
  id, a, b, sill, kind: 'gate', open,
});
export const weir = (id: string, a: string, b: string, sill: number): ConnectionSpec => ({
  id, a, b, sill, kind: 'weir',
});
export const puzzle = (
  basins: BasinSpec[],
  connections: ConnectionSpec[],
  beats: PuzzleSpec['beats'] = [{ id: 'beat', streets: basins.filter((b) => b.kind === 'street').map((b) => b.id), gates: connections.filter((c) => c.kind === 'gate').map((c) => c.id) }],
): PuzzleSpec => ({ id: 'test', basins, connections, beats });
