/**
 * The water model: a graph of basins joined by connections. No fluid physics.
 *
 * Every basin is a flat-floored prism, so its surface height is linear in its volume:
 *   level = floor + volume / area
 * The sea is a special basin with infinite area and a fixed level.
 */

export type BasinKind =
  /** Must be cleared (water at or below floor + epsilon) for its beat to be solved. */
  | 'street'
  /** Allowed to stay wet: canals, cisterns, cellars, the leat. */
  | 'storage'
  /** Infinite capacity at a fixed sea level. */
  | 'sea';

export interface BasinSpec {
  id: string;
  kind: BasinKind;
  /** Height of the flat floor (world units). */
  floor: number;
  /** Surface area of the prism. Ignored for the sea (treated as infinite). */
  area: number;
  /** Starting water surface height. For the sea, this is the sea level. */
  initialLevel: number;
  /** Top of the basin's walls. Water must never rise above this (the solver checks). */
  rim: number;
}

export type ConnectionKind =
  /** Always open. */
  | 'weir'
  /** The player toggles it open or closed. */
  | 'gate';

export interface ConnectionSpec {
  id: string;
  a: string;
  b: string;
  /** Water only flows while the higher surface is above the sill. */
  sill: number;
  kind: ConnectionKind;
  /** Initial state for gates. Weirs are always open. */
  open?: boolean;
  /** Flow coefficient (roughly: opening width). Default 1. */
  rate?: number;
}

export interface BeatSpec {
  id: string;
  /** Street basins that must be cleared for this beat to be solved. */
  streets: string[];
  /** Gates the player may toggle while this beat is active. */
  gates: string[];
  /** Tutorial beats are allowed to be solvable in fewer than 3 moves. */
  tutorial?: boolean;
}

/** Everything the simulation and the solver need to know about one district's water. */
export interface PuzzleSpec {
  id: string;
  basins: BasinSpec[];
  connections: ConnectionSpec[];
  beats: BeatSpec[];
}

/** A settled (or in-flight) water state. Indices follow PuzzleSpec order. */
export interface WaterState {
  /** Volume above the floor, per basin. The sea's entry is unused (kept at 0). */
  volumes: number[];
  /** Open flag per connection. Weirs are always true. */
  open: boolean[];
}
