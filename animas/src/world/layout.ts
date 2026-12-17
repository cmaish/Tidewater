import * as THREE from 'three';
import { clamp, fbm2 } from '../kit';

/**
 * The model's plan, in metres of the full-size harbour (the diorama is one of those cut-out blocks of a
 * town you see in a museum case). x runs east, z toward the sea (south, the default view), y up.
 */
export const HALF = 10;
export const QUAY_Y = 1.0;
export const SEA_Y = 0;
export const BOTTOM = -3.2;
export const PLINTH_BOTTOM = -4.05;
export const PLINTH_HALF = 10.55;
/** The face of the quay wall; the harbour water is everything south of it. */
export const QUAY_Z = 1.0;
/** Building line of the cantina; the hotel sits back a little further. */
export const FACADE_Z = -4.6;
export const HOTEL_Z = -5.0;
export const CURB_Z = -3.1;
export const SIDEWALK_Y = QUAY_Y + 0.12;
export const LIGHTHOUSE = new THREE.Vector3(6.7, 0, 6.5);
/** The pier: deck from the quay to a T-head. */
export const PIER = { x0: 1.0, x1: 3.0, z0: QUAY_Z, z1: 7.2, headX0: -0.6, headX1: 4.6, headZ1: 8.5, deckY: QUAY_Y + 0.02 };

/** The harbour floor under the water. */
export function seabed(x: number, z: number): number {
  const t = clamp((z - QUAY_Z) / (HALF - QUAY_Z), 0, 1);
  let y = -1.45 - t * 0.95 + fbm2(x * 0.32 + 4, z * 0.32, 4, 3) * 0.55 + fbm2(x * 1.7, z * 1.7, 2, 9) * 0.06;
  const d = Math.hypot(x - LIGHTHOUSE.x, z - LIGHTHOUSE.z);
  y += Math.pow(Math.max(0, 1 - d / 4.6), 1.6) * 1.6;
  // A little scour at the foot of the quay wall.
  y -= Math.max(0, 1 - (z - QUAY_Z) / 0.8) * 0.15;
  return y;
}

/** The height of the top of the model at a point on its edge (quay surface or harbour floor). */
export function edgeTop(x: number, z: number): number {
  return z <= QUAY_Z ? QUAY_Y : seabed(x, z);
}
