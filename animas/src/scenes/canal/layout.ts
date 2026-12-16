import { fbm2, smooth } from '../../common';

/** The block is 20 × 20; the canal runs east–west across it, between two low garden islands. */
export const HALF = 10;
/** Water level. */
export const WY = 0;
/** Top of the garden islands. */
export const LAND = 0.42;
/** The water's edge along each bank (a little wavy, as dug earth is). */
export const edgeN = (x: number) => -3.0 + fbm2(x * 0.32, 3.1, 3, 11) * 0.5;
export const edgeS = (x: number) => 3.4 + fbm2(x * 0.3, 8.7, 3, 12) * 0.5;
/** The water body's rectangle (wider than the canal: the banks hide its edges). */
export const WZ0 = -3.7;
export const WZ1 = 4.1;

/** Where the footbridge crosses, and the moored boat's landing. */
export const BRIDGE_X = -6.3;
export const LANDING = { x0: -2.3, x1: 1.0, zLand: -3.85, zOut: -2.42, y: 0.5 };
export const HOUSE = { x: -0.6, z: -7.6, w: 3.8, d: 2.8, h: 2.35 };

/** Layers that the two shadowed lamps' shadow cameras see: only what is near each lamp casts into its map. */
export const LAYER_LANDING = 5;
export const LAYER_BRIDGE = 6;
/** Mark everything under o as casting shadow from one of those lamps. */
export function nearLamp(o: { traverse: (f: (c: { layers: { enable: (n: number) => void } }) => void) => void }, layer: number): void {
  o.traverse((c) => c.layers.enable(layer));
}

/** Lanes the boats keep to. */
export const LANE_MOORED = -1.58;
export const LANE_MID = 0.28;
export const LANE_SOUTH = 2.12;

/** Signed distance into the water from the nearer bank (negative on land). */
export function intoWater(x: number, z: number): number {
  return Math.min(z - edgeN(x), edgeS(x) - z);
}

/** Height of the ground everywhere: the garden tops, the staked bank, the slope and the muddy bed. */
export function ground(x: number, z: number): number {
  const d = intoWater(x, z);
  const top = LAND + fbm2(x * 0.22, z * 0.22, 3, 5) * 0.14 + fbm2(x * 1.4, z * 1.4, 2, 9) * 0.025;
  const bank = smooth(-0.12, 0.1, d);
  const deep = smooth(0.05, 1.7, d);
  const bed = -0.24 - 0.72 * deep + fbm2(x * 0.6, z * 0.6, 3, 21) * 0.1;
  let y = top * (1 - bank) + bed * bank;
  // The path down the south island from the bridge is trodden a little lower.
  const path = Math.exp(-Math.pow((x - (BRIDGE_X + 0.1 * Math.sin(z * 0.8))) / 0.55, 2)) * smooth(edgeS(x) + 0.6, edgeS(x) + 1.4, z);
  y -= path * 0.05;
  return y;
}

/** The canal bed for the water's cut faces: never above the water. */
export const bed = (x: number, z: number) => Math.min(ground(x, z), WY - 0.002);
