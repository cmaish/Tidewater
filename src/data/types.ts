import type { BasinKind } from '../sim/types';

/**
 * A district is pure data. Everything the game needs to build, simulate, check, animate and narrate it lives
 * here, so new districts can be added without code changes (see README: "Adding a district").
 *
 * Coordinates: the map is a grid of 1×1 cells. x grows east (along each row string), z grows south (down the
 * list of rows). Row 0 is the back of the diorama (uphill); the last row is the front (seaward).
 * Heights are world units (y up). One unit is roughly four metres in the fiction.
 */
export interface DistrictDef {
  id: string;
  name: string;
  /** Short line shown under the name. */
  subtitle: string;
  /** Height of the sea surface. */
  seaLevel: number;
  /** Bottom of the diorama block (the earth layers run from here up to the surface). */
  base: number;
  /** One string per row, north (uphill) first. Every row must be the same length. */
  map: string[];
  /** What each map character is. */
  legend: Record<string, LegendEntry>;
  basins: BasinDef[];
  connections: ConnectionDef[];
  /** The sub-puzzles, in play order (top of the steps first). */
  beats: BeatDef[];
  houses: HouseDef[];
  props: PropDef[];
  /** Villagers who come home in the finale, plus the wandering lock-keeper. */
  villagers: VillagerDef[];
  /** Named points villagers walk between. y is taken from the terrain. */
  waypoints: Record<string, [number, number]>;
  /** The life-returns sequence after the last beat. Times are seconds from the end of the final pour. */
  finale: ChoreoEvent[];
  /** The story object recovered when the district is restored. */
  foundObject?: { letter: string; at: [number, number]; label: string };
  camera: { start: CameraFocus; overview: CameraFocus };
  /** Not yet playable: shown still flooded beside the restored districts. */
  preview?: boolean;
}

export type LegendEntry =
  | {
      /** This cell belongs to a basin. */
      basin: string;
      /** For covered storage (cisterns, undercrofts): height of the slab over the cell. */
      cover?: number;
    }
  | {
      /** Dry land at this height. */
      land: number;
      surface?: LandSurface;
    };

export type LandSurface = 'grass' | 'paving' | 'garden' | 'rock' | 'sand' | 'steps';
export type FloorSurface = 'cobbles' | 'flags' | 'stone' | 'planks' | 'sand' | 'seabed' | 'channel';

export interface BasinDef {
  id: string;
  /** Shown in the debug overlay and the solver report. */
  name: string;
  kind: BasinKind;
  floor: number;
  /** Starting water surface height. For the sea, use seaLevel. */
  level: number;
  /** Top of the walls around this basin. */
  rim: number;
  surface?: FloorSurface;
  /** Override the area (default: number of map cells). Use for storage that runs under other cells. */
  area?: number;
}

export type Side = 'n' | 'e' | 's' | 'w';

export interface ConnectionDef {
  id: string;
  /** Player-facing name, e.g. "Bell Lane sluice". */
  name: string;
  a: string;
  b: string;
  sill: number;
  kind: 'gate' | 'weir';
  open?: boolean;
  rate?: number;
  /** A cell of basin `a` (or of `b`) and the side of that cell where the gate sits in the wall. */
  at: [number, number];
  side: Side;
  /** Opening width in cells (default 0.7 for gates, 1 for weirs). */
  width?: number;
}

export interface CameraFocus {
  x: number;
  z: number;
  /** Visible world height at zoom 1 is CAMERA_VIEW_HEIGHT; larger zoom shows less. */
  zoom: number;
  /** Quarter turns from the default view. */
  turn?: number;
}

export interface BeatDef {
  id: string;
  name: string;
  /** A short, gentle line shown when the beat begins. */
  caption: string;
  streets: string[];
  gates: string[];
  tutorial?: boolean;
  focus: CameraFocus;
  /** Small reward when this beat is solved (before the next beat's gates wake). */
  reveal?: ChoreoEvent[];
}

export type RoofKind = 'gable' | 'hip' | 'flat' | 'lean';

export interface HouseDef {
  id: string;
  /** North-west cell of the footprint. */
  at: [number, number];
  /** Footprint in cells [w (x), d (z)]. Fractions allowed. */
  size: [number, number];
  /** Wall height above the ground. */
  height: number;
  roof: RoofKind;
  /** Ridge runs along x ('x') or along z ('z'). */
  ridge?: 'x' | 'z';
  wall: string;
  roofColour: string;
  shutters: string;
  /** Which face has the door and the windows that matter. */
  front: Side;
  /** Lit window at dusk. */
  lit?: boolean;
  chimney?: boolean;
  /** Window boxes (flowers come back when the beat is solved). */
  flowers?: boolean;
  /** Name for the debug overlay and story ("bakery", "harbour master's office"). */
  name?: string;
  /** Raise the ground floor (e.g. on a stone plinth). */
  plinth?: number;
}

export type PropKind =
  | 'crate' | 'barrel' | 'lamp' | 'bollard' | 'bench' | 'tree' | 'bush' | 'boat' | 'dinghy' | 'nets' | 'well'
  | 'fountain' | 'desk' | 'chapel' | 'bell' | 'flowerbed' | 'cart' | 'ropecoil' | 'steps' | 'buoy' | 'noticeboard'
  | 'laundry' | 'pier' | 'grate' | 'rowboat' | 'anchor' | 'lobsterpots' | 'mast' | 'fence' | 'waterwheel' | 'sign';

export interface PropDef {
  kind: PropKind;
  /** Cell coordinates; fractions place it within a cell. */
  at: [number, number];
  /** Rotation in quarter turns, or radians if `angle` is set. */
  turn?: number;
  angle?: number;
  colour?: string;
  scale?: number;
  id?: string;
  /** For steps: how high they climb and which way they rise. For laundry: the far end. */
  to?: [number, number];
  height?: number;
  /** Only appears in the finale (laundry, boats that come home). */
  finale?: boolean;
  /** Explicit base height instead of the terrain height. */
  y?: number;
}

export interface VillagerDef {
  id: string;
  name: string;
  coat: string;
  hat?: string;
  /** The lock-keeper wanders from the start; villagers arrive in the finale. */
  role: 'keeper' | 'villager';
  /** Where they walk in from. */
  enter: string;
  /** A loop of waypoint names with what they do at each. */
  routine: { at: string; action: 'idle' | 'sweep' | 'fish' | 'chat' | 'sit' | 'laundry' | 'look'; seconds: number }[];
}

export type ChoreoEvent =
  | { t: number; type: 'pour' }
  | { t: number; type: 'dryWave'; from: [number, number]; seconds: number }
  | { t: number; type: 'colour'; beat: number | 'all' }
  | { t: number; type: 'shutters'; houses: string[] | 'all' }
  | { t: number; type: 'lanterns'; houses?: string[] | 'all' }
  | { t: number; type: 'villagers'; ids: string[] | 'all' }
  | { t: number; type: 'laundry' }
  | { t: number; type: 'boats' }
  | { t: number; type: 'gulls'; count: number }
  | { t: number; type: 'music'; level: number }
  | { t: number; type: 'timeOfDay'; value: number }
  | { t: number; type: 'camera'; focus: CameraFocus | 'overview' | 'town' }
  | { t: number; type: 'chime' }
  | { t: number; type: 'letter' };
