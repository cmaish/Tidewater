import { THREE, fbm2, islandHeight, smooth } from '../../common';

/**
 * Where everything stands at the Barnacle & Bell. The lagoon fills the block (sea level 0); the tavern stands on
 * pilings over a sandy shelf in the middle, its front deck facing +z (toward the usual view) and the low sun in
 * the west (−x) raking across it. A sandy islet with palms lies at the back left, a coral patch in the front right,
 * and a sloop rides at anchor behind the tavern.
 */

export const SEA = 0;
/** Top of the decks (the tavern, the verandas, the huts). */
export const FLOOR = 1.25;
/** Thickness of a deck, and the walkways' top (a step down from the decks). */
export const DECK_T = 0.12;
export const WALK = FLOOR - 0.12;

/** The tavern's ground floor (walls), its upper floor, and the deck round it. */
export const HOUSE = { x0: -1.2, x1: 4.2, z0: -4.6, z1: -1.0, wall: 2.5 };
export const UPPER = { x0: -0.5, x1: 3.5, z0: -4.25, z1: -1.65, y0: FLOOR + HOUSE.wall + 0.1, wall: 2.05 };
export const DECK = { x0: -3.4, x1: 5.6, z0: -5.2, z1: 1.6 };

/** The net-maker's hut (east) and the cookshack (west, toward the front): platform and cabin. */
export const HUT_A = { x0: 6.8, x1: 9.5, z0: -4.1, z1: -1.0, cx0: 7.35, cx1: 9.25, cz0: -3.85, cz1: -2.05 };
export const HUT_B = { x0: -7.7, x1: -4.7, z0: 0.3, z1: 3.1, cx0: -7.45, cx1: -5.6, cz0: 0.55, cz1: 2.25 };

/** The bell's gallows frame, by the front steps; the front ladder down to the jolly boat. */
export const BELL = new THREE.Vector3(-0.55, FLOOR, 1.25);
export const LADDER = new THREE.Vector3(1.9, FLOOR, DECK.z1);

/** The islet (back left), the coral patch (front right), the sloop's anchorage (behind the tavern). */
export const ISLET = { x: -7.3, z: -6.4 };
export const REEF = { x: 6.9, z: 6.4 };
export const ANCHORAGE = new THREE.Vector3(1.2, 0, -8.0);

const base = islandHeight({
  floor: -1.95,
  isles: [
    { x: ISLET.x, z: ISLET.z, rx: 3.5, rz: 2.7, rot: 0.35, h: 2.75, plateau: 0.55 },
    // the sandy shelf under the tavern: shallow, clear water over sand
    { x: 1.4, z: -2.2, rx: 6.8, rz: 4.6, rot: 0.1, h: 1.0, plateau: 0.35 },
    { x: REEF.x, z: REEF.z, rx: 2.4, rz: 2.0, h: 1.35, plateau: 0.2 },
    // a bar running out from the islet toward the west edge
    { x: -9.0, z: -2.6, rx: 1.4, rz: 2.6, rot: -0.2, h: 1.6, plateau: 0.3 },
  ],
  noise: 0.12,
  seed: 21,
});

/** The ground: lagoon bed and the islet. */
export function h(x: number, z: number): number {
  let y = base(x, z);
  // sand ripples on the shelf
  y += Math.sin(x * 3.1 + z * 1.3 + fbm2(x * 0.3, z * 0.3, 2, 5) * 4) * 0.018 * smooth(-0.2, -1.2, y);
  return y;
}
