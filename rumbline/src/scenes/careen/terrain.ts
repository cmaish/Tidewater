import { THREE, fbm2, smooth } from '../../common';

/**
 * Careen Cove's ground: a horseshoe of white sand opening south (toward +z) onto a reef, deep enough in the middle
 * to float a brig at high water and shoal enough at the back to lay her over at low; a broad beach on the east for
 * the camp, a wooded berm behind with the palms the tackles are made fast to, and a rocky point at the south-east
 * with a lookout on it.
 */

/** The cove's centre and radii (the waterline is the ellipse at e = 1). */
export const COVE = { x: -3.2, z: 5.6, rx: 7.4, rz: 6.6 };
/** The rocky point. */
export const POINT = { x: 7.4, z: 6.4, r: 2.7, top: 2.5 };
/** Sea level. */
export const SEA_Y = 0;

const e = (x: number, z: number) => Math.hypot((x - COVE.x) / COVE.rx, (z - COVE.z) / COVE.rz);

export function h(x: number, z: number): number {
  const k = e(x, z) + fbm2(x * 0.32, z * 0.32, 3, 21) * 0.06;
  let y: number;
  if (k < 1) {
    // the cove's floor shoaling to the beach (the back, where the brig lies, is shallowest)
    y = -1.05 + 1.05 * smooth(0.45, 1.0, k) ** 1.2;
    // a bar of rippled sand along her bottom, knee-deep, where the crew wade and the staging stands
    const bar = -0.3 + fbm2(x * 0.6, z * 0.6, 2, 31) * 0.08 + 0.025 * Math.sin(x * 4.1 + z * 1.3);
    y = Math.max(y, y + (bar - y) * smooth(3.85, 4.6, z) * smooth(6.9, 5.6, z) * smooth(-10.5, -8.5, x));
  } else {
    // beach, berm and the wooded rise behind
    y = 0.42 * smooth(1.0, 1.22, k) + 0.55 * smooth(1.22, 1.5, k) + 0.6 * smooth(1.5, 2.2, k);
  }
  // the reef across the mouth: a crest just awash, with gaps, dropping to the deep outside
  if (z > 7.6) {
    const crest = -0.14 + 0.18 * (fbm2(x * 0.7, 3.1, 3, 5) - 0.1);
    const ridge = crest - ((z - 8.9) / 0.85) ** 2 * 0.8;
    const gap = smooth(1.2, 0.4, Math.abs(x + 1.4));
    y = Math.max(y, ridge - gap * 0.6);
    if (z > 9.4) y = Math.min(y, -0.9 - (z - 9.4) * 0.5);
  }
  // the rocky point
  const dp = Math.hypot(x - POINT.x, z - POINT.z);
  if (dp < POINT.r) y = Math.max(y, POINT.top * (1 - smooth(0.2, POINT.r, dp)) ** 0.8 + fbm2(x * 1.1, z * 1.1, 3, 9) * 0.35 * (1 - smooth(1.6, POINT.r, dp)));
  return y + fbm2(x * 0.9, z * 0.9, 3, 4) * 0.04;
}

/** Where the dry sand is (for scattering things on it): above the tide line, below the berm. */
export function onBeach(x: number, z: number): boolean {
  const k = e(x, z);
  return k > 1.04 && k < 1.42;
}

/** A point on the ground. */
export const at = (x: number, z: number, lift = 0) => new THREE.Vector3(x, h(x, z) + lift, z);
