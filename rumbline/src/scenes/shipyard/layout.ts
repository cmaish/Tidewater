import { THREE, fbm2, smooth } from '../../common';

/**
 * Tallow Point's plan. x runs east, z south (toward the front of the plinth); sea level is y = 0.
 *
 *   north bank: palms, bananas, the workshop shed (west) with the smithy lean-to, the steam box
 *   middle:     the slipway running east down into the cove, the half-built sloop on it, scaffolding both sides
 *   east:       the cove (turquoise water), a jetty with the finished sloop moored alongside
 *   south:      the timber yard (west), the sawing stage, the carver and his dolphin, a rocky point (south-east)
 */

/** The yard's sand, a little above the sea. */
export const LAND = 0.55;

/** Where the beach meets the water, as x along each z. */
export function shoreX(z: number): number {
  return 3.4 + 0.35 * Math.sin(z * 0.5) + 2.6 * smooth(4.5, 9.5, z);
}

/** The slipway: along x at SLIP_Z, its top falling from the head (west) into the water (east). */
export const SLIP_Z = 0.6;
export const SLIP_X0 = -6.8;
export const SLIP_X1 = 6.2;
const SLIP_TOP = 1.35;
export const SLIP_FALL = 0.116;
export const slipY = (x: number): number => SLIP_TOP - SLIP_FALL * (x - SLIP_X0);
export const SLIP_PITCH = Math.atan(SLIP_FALL);

/** The hull on the slip: amidships here, stern toward the water. Keel blocks raise it off the ways. */
export const HULL_X = -0.8;
export const BLOCKS = 0.34;

/** The finished sloop, moored along the jetty's end, bow toward the front. */
export const MOOR = new THREE.Vector3(8.35, 0, -4.4);
export const JETTY = { x0: 2.2, x1: 6.75, z: -4.4, w: 1.3, deck: 0.82 };

/** The workshop shed (open to the south), and the smithy lean-to against its east wall. */
export const SHED = { x: -6.6, z: -6.6, w: 5.0, d: 3.2, wall: 2.5 };
export const SMITHY = { x0: -4.1, x1: -2.2, z0: -8.2, z1: -5.0 };

/** The steam box, on legs along x, its boiler and fire at the east end. */
export const STEAM = { x0: -2.2, x1: 1.4, z: -3.7, y: 0.95 };

/** The sawing stage (a log on tall trestles), the carver's trestles, the adzer's plank. */
export const SAW = { x0: -4.9, x1: -1.5, z: 5.6, top: 2.5, cut: -2.55 };
export const CARVE = { x: 1.7, z: 4.75 };
export const ADZE = { x: -0.9, z: 3.95 };

/** The timber yard (south-west) and the capstan at the head of the slip. */
export const CAPSTAN = new THREE.Vector3(-8.5, 0, SLIP_Z);

/** The plank carriers' round: a racetrack between the timber stacks and the scaffold (straights along x). */
export const ROUND = { x0: -7.1, x1: -5.5, z: 3.7, r: 0.8 };

/** Where the tar pot boils, behind the hull (north), between the scaffold and the steam box. */
export const TAR = { x: -0.2, z: -2.6 };

/** Ground height (land and sea bed) at x, z. */
export function h(x: number, z: number): number {
  const d = x - shoreX(z);
  // the sand, rising a little to the north bank and toward the west
  let land = LAND + fbm2(x * 0.35, z * 0.35, 3, 11) * 0.08;
  land += smooth(-7.4, -10, z) * 0.95 * (1 - smooth(1.5, 5, x));
  land += smooth(-6, -10, x) * 0.12;
  // the beach: down to the water's edge over a few metres, then the cove's bed
  let y = d < -2.4 ? land : land + (0 - land) * smooth(-2.4, 0, d) - Math.max(0, d) * 0.44;
  y = Math.max(y, -2.1);
  // the slipway's strip is dug a little lower than the sand round it, so the ways sit in it
  const sz = Math.abs(z - SLIP_Z);
  if (sz < 1.6 && x > -7 && x < 2.6) y -= 0.08 * (1 - smooth(1.1, 1.6, sz)) * (1 - smooth(1.6, 2.6, x));
  // the rocky point (south-east) rises from the water
  const rp = Math.hypot(x - 8.2, z - 8.3);
  if (rp < 2.4) y = Math.max(y, 0.5 * (1 - smooth(0.4, 2.4, rp)) + fbm2(x * 1.3, z * 1.3, 3, 5) * 0.15 - 0.15);
  return y;
}
