import type { DistrictDef } from './types';
import { harbourSteps } from './districts/harbour-steps';
import { millRow } from './districts/mill-row';

/**
 * The town of Saltmere: every district, in play order, and where each sits on the table.
 * Offsets are in world units from Harbour Steps' north-west corner.
 */
export interface TownEntry {
  def: DistrictDef;
  offset: [number, number];
}

export const town: TownEntry[] = [
  { def: harbourSteps, offset: [0, 0] },
  // Up the valley to the north-west, still flooded.
  { def: millRow, offset: [-14.5, -8] },
];

export const playableDistricts = (): DistrictDef[] => town.map((t) => t.def).filter((d) => !d.preview);
