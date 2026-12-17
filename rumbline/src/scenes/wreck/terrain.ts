import { fbm2, smooth } from '../../common';

/**
 * The reef and the cay: a lagoon of pale sand and seagrass in front, a coral reef crest curving across the back
 * (the surf breaks on it), deep blue water beyond, a sandbar cay to the front right where the salvagers camp, and
 * a flat of reef rock to the front left with tide pools in it. Sea level is 0.
 */

export const SEA_Y = 0;

/** The reef crest's line (z of the crest at x). */
export const reefZ = (x: number) => -4.9 + 0.17 * x + Math.sin(x * 0.33 + 0.6) * 0.7;

/** The cay: an ellipse centred here, turned, with its flat top just above the tide. */
export const CAY = { x: 4.7, z: 3.9, rx: 4.3, rz: 2.5, rot: 0.32, top: 0.52 };
/** The reef flat with its tide pools. */
export const FLAT = { x: -6.6, z: 4.6, rx: 2.5, rz: 1.6, rot: -0.25 };
export const POOLS = [
  { x: -6.9, z: 4.5, r: 0.55 },
  { x: -5.9, z: 5.1, r: 0.38 },
  { x: -7.4, z: 3.9, r: 0.32 },
];

const ell = (x: number, z: number, e: { x: number; z: number; rx: number; rz: number; rot: number }) => {
  const c = Math.cos(e.rot);
  const s = Math.sin(e.rot);
  const dx = x - e.x;
  const dz = z - e.z;
  const u = (dx * c + dz * s) / e.rx;
  const v = (-dx * s + dz * c) / e.rz;
  return Math.sqrt(u * u + v * v);
};

/** Height of the bed (and of the land) at x, z. */
export function h(x: number, z: number): number {
  // the lagoon floor, rippled, shelving gently toward the reef
  let y = -0.95 + fbm2(x * 0.35, z * 0.35, 3, 5) * 0.28 + Math.sin(x * 2.1 + z * 0.6) * 0.02;
  const dz = z - reefZ(x);
  // outside the reef (north) the bottom drops steeply away to the deep blue
  y -= smooth(-0.35, -2.0, dz) * 2.7;
  // the crest: a ridge of coral just under the surface (the surf breaks on it), lumpy, never quite dry
  const crest = Math.exp(-(dz * dz) / (2 * 0.7 * 0.7));
  const crestY = Math.min(-0.04, -0.13 + fbm2(x * 0.9, z * 0.9, 3, 9) * 0.22);
  y = y + (crestY - y) * crest;
  // the cay: a flat top just above the tide with a beach shelving into the lagoon
  const dc = ell(x, z, CAY) + fbm2(x * 0.5, z * 0.5, 3, 4) * 0.18;
  if (dc < 1.3) y = Math.max(y, CAY.top + fbm2(x * 0.8, z * 0.8, 3, 6) * 0.12 - 1.5 * smooth(0.42, 1.18, dc));
  // the reef flat, with pools sunk into it
  const df = ell(x, z, FLAT) + fbm2(x * 0.9, z * 0.9, 3, 12) * 0.25;
  if (df < 1.2) {
    // just awash at low tide (the rock slabs on it stand clear), the pools sunk deeper between them
    let yf = -0.07 + fbm2(x * 2.2, z * 2.2, 3, 14) * 0.08 - 1.0 * smooth(0.5, 1.08, df);
    for (const p of POOLS) {
      const d = Math.hypot(x - p.x, z - p.z) / p.r;
      if (d < 1.2) yf -= 0.3 * (1 - smooth(0.35, 1.1, d));
    }
    y = Math.max(y, yf);
  }
  return y;
}
