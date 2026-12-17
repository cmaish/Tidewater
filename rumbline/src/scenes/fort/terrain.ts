import { THREE, fbm2, smooth } from '../../common';

/**
 * Fort Saltpetre's ground: a rocky headland filling the west and north, its plateau carrying the fort and falling
 * in short cliffs to the sea on the south and east; a crescent bay biting into the north-east with a beach and the
 * little harbour behind it; open water across the front.
 */

export const SEA = 0;
/** The headland's plateau, under the fort. */
export const PLATEAU = 2.55;
/** The fort's gun platform (the terreplein), and the foot of its walls (below the rock, out of sight). */
export const TOP = 3.75;
export const FOOT = -0.9;

const HC = new THREE.Vector2(-3.4, -3.3);
const HA = 0.38;

/** How far out from the headland's middle a point is (1 = its cliff edge), with a ragged rim. */
export function headR(x: number, z: number): number {
  const dx = x - HC.x;
  const dz = z - HC.y;
  const u = dx * Math.cos(HA) + dz * Math.sin(HA);
  const v = -dx * Math.sin(HA) + dz * Math.cos(HA);
  return Math.hypot(u / 7.6, v / 6.9) + fbm2(x * 0.32, z * 0.32, 3, 11) * 0.11;
}

/** The bay's shoreline: land lies north of it (z less than this). */
export function shoreZ(x: number): number {
  const t = Math.min(1, Math.max(0, (x - 1.5) / 9.5));
  return -1.6 - 4.6 * Math.sin(Math.PI * t) + Math.sin(x * 1.3) * 0.12;
}

export function h(x: number, z: number): number {
  // the open sea bed, shoaling a little toward the shores
  let y = -2.3 + fbm2(x * 0.25, z * 0.25, 3, 3) * 0.35;
  // the headland: a plateau with a rough top, dropping in cliffs, with a skirt of rock at the foot
  const r = headR(x, z);
  const top = PLATEAU + fbm2(x * 0.55, z * 0.55, 3, 5) * 0.32 - smooth(0.55, 0.8, r) * 0.45;
  const head = THREE.MathUtils.lerp(top, -2.0, smooth(0.8, 1.04, r)) + (1 - smooth(0.9, 1.25, r)) * smooth(0.86, 1.0, r) * 0.55;
  y = Math.max(y, head);
  // the bay shore: low ground north of the crescent, a beach falling into the bay
  if (x > 0.5) {
    const d = shoreZ(x) - z; // > 0 on land
    // the beach shelves quickly at the water's edge (a narrow wash of foam), then more gently out into the bay
    const land = d > 0 ? 0.18 + Math.min(1.25, d * 0.2) + fbm2(x * 0.6, z * 0.6, 2, 9) * 0.12 : d > -1 ? 0.18 + d * 0.75 : -0.57 + (d + 1) * 0.34;
    y = Math.max(y, Math.max(land, -2.3));
  }
  return y;
}

/** The path down from the fort's gate to the harbour (earth, not grass): 0 off it … 1 on it. */
export function onPath(x: number, z: number): number {
  // a gentle S from the gorge gate (-3.4, -7.4) round to the bay at (3.2, -6.6)
  const t = Math.min(1, Math.max(0, (x + 3.4) / 6.6));
  const pz = -7.4 - Math.sin(t * Math.PI) * 1.1 + t * 0.8;
  const inX = x > -3.8 && x < 3.6 ? 1 : 0;
  return inX * (1 - smooth(0.25, 0.6, Math.abs(z - pz)));
}
