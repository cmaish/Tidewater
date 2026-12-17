import { THREE, fbm2, smooth } from '../../common';

/**
 * Lantern Creek's ground: a low limestone bluff along the back-left with an alcove cut into its face (the cave
 * floor), a dark creek winding from a moonlit lagoon at the back-right corner, past a landing under the bluff, out
 * through the front-left edge; tidal mud and shallow pools among the mangroves everywhere else.
 */

/** The creek's centreline, lagoon to the front-left edge, and its half-width along it. */
export const CREEK: [number, number, number][] = [
  [11.5, -9.5, 2.6],
  [7.6, -5.8, 2.4],
  [4.2, -3.3, 1.7],
  [1.2, -1.7, 1.35],
  [-2.2, -1.25, 1.35],
  [-5.4, -0.2, 1.3],
  [-7.7, 2.4, 1.25],
  [-8.9, 5.8, 1.2],
  [-9.4, 11, 1.2],
];

/** A side channel winding off through the mangroves on the right, out of the front edge. */
export const INLET: [number, number, number][] = [
  [0.4, -1.0, 0.75],
  [2.6, 1.6, 0.65],
  [5.4, 2.6, 0.6],
  [7.4, 5.6, 0.55],
  [8.6, 8.4, 0.5],
  [9.0, 11, 0.5],
];

/** The cave's floor (an alcove in the bluff), the landing's deck, and the lagoon. */
export const CAVE = { x0: -5.1, x1: -1.3, z0: -7.6, z1: -3.9, y: 0.95, cx: -3.2 };
export const LANDING = { x0: -4.9, x1: -1.6, z0: -3.55, z1: -2.25, y: 0.72 };
export const BLUFF_TOP = 3.9;

const seg = (px: number, pz: number, a: [number, number, number], b: [number, number, number]) => {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const L2 = dx * dx + dz * dz || 1;
  const t = Math.min(1, Math.max(0, ((px - a[0]) * dx + (pz - a[1]) * dz) / L2));
  const x = a[0] + dx * t;
  const z = a[1] + dz * t;
  return { d: Math.hypot(px - x, pz - z), w: a[2] + (b[2] - a[2]) * t, t };
};

/** Distance from the creek's centreline, in half-widths (0 mid-channel, 1 at the banks). */
export function creekness(x: number, z: number): number {
  let best = 1e9;
  const wob = 1 + fbm2(x * 0.4, z * 0.4, 2, 17) * 0.35;
  for (const line of [CREEK, INLET])
    for (let i = 0; i < line.length - 1; i++) {
      const s = seg(x, z, line[i], line[i + 1]);
      best = Math.min(best, s.d / (s.w * wob) + (line === INLET ? 0.12 : 0));
    }
  return best;
}

/** The bluff's front face runs along here (z of the cliff foot at x); its east end falls away into the mangroves. */
function bluffFront(x: number): number {
  return -3.75 - 0.35 * Math.sin(x * 0.7 + 0.6) - fbm2(x * 0.8, 3.1, 2, 5) * 0.4;
}

/** Distance from the lagoon's heart: it lies along the back edge on the right, where the sloop rides. */
export function lagoon(x: number, z: number): number {
  return Math.hypot((x - 9.0) * 0.75, z + 10.5) + fbm2(x * 0.3, z * 0.3, 2, 18) * 1.2;
}

export function h(x: number, z: number): number {
  // tidal mud with pools: a little above or below the water, patchy
  const n = fbm2(x * 0.32, z * 0.32, 3, 11);
  let y = 0.0 + n * 0.9 + fbm2(x * 1.3, z * 1.3, 2, 12) * 0.06;
  // the creek and the lagoon
  const c = creekness(x, z);
  const channel = 1 - smooth(0.55, 1.25, c);
  y = y * (1 - channel) + (-0.85 + fbm2(x * 0.7, z * 0.7, 2, 13) * 0.12) * channel;
  y = Math.min(y, -1.9 + smooth(3.4, 7.2, lagoon(x, z)) * 2.4);
  // the bluff: a limestone shelf rising behind its cliff, falling away to the east
  const f = bluffFront(x);
  const east = smooth(0.8, -1.4, x);
  const rise = smooth(f + 0.15, f - 0.55, z) * east;
  if (rise > 0) {
    const top = BLUFF_TOP + fbm2(x * 0.5, z * 0.5, 3, 14) * 0.45 + smooth(-6, -10, z) * 0.4;
    y = Math.max(y, y + (top - y) * rise);
  }
  // a muddy foreshore under the cliff where the landing stands
  const fore = smooth(1.6, 0.4, Math.abs(z - (LANDING.z0 - 0.1))) * smooth(-6.6, -5.2, x) * smooth(0.4, -0.8, x);
  if (fore > 0 && y < 0.35) y = y + (0.3 - y) * fore * (1 - channel);
  // the cave: an alcove cut back into the cliff with a level floor
  const cx = smooth(CAVE.x0 - 0.15, CAVE.x0 + 0.45, x) * smooth(CAVE.x1 + 0.15, CAVE.x1 - 0.45, x);
  const cz = smooth(CAVE.z0 - 0.2, CAVE.z0 + 0.5, z) * smooth(CAVE.z1 + 0.6, CAVE.z1 - 0.1, z);
  const k = cx * cz;
  if (k > 0) y = y + (CAVE.y + fbm2(x * 2, z * 2, 2, 15) * 0.03 - y) * k;
  // a ramp from the landing up to the cave's lip
  const rx = smooth(-4.35, -3.95, x) * smooth(-1.75, -2.15, x);
  const rz = smooth(LANDING.z0 + 0.1, LANDING.z0 - 0.3, z) * smooth(CAVE.z1 - 0.35, CAVE.z1, z);
  if (rx * rz > 0) {
    const ramp = THREE.MathUtils.lerp(LANDING.y, CAVE.y, smooth(LANDING.z0, CAVE.z1, z));
    y = y + (ramp - y) * rx * rz;
  }
  return y;
}

/** Ground up out of the water at x, z (mud you could stand a mangrove in, not channel or lagoon). */
export function muddy(x: number, z: number): boolean {
  return creekness(x, z) > 1.15 && lagoon(x, z) > 6.8;
}
