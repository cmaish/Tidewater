import * as THREE from 'three';
import type { SkyParams } from '../../../animas/src/world/sky';

/** A clear tropical day: a high sun, a deep blue dome paling to a hazy horizon. */
export const TROPIC_DAY: SkyParams = {
  keyDir: new THREE.Vector3(0.45, 0.72, 0.52).normalize(),
  zenith: [0.1, 0.26, 0.72],
  mid: [0.3, 0.52, 0.92],
  horizon: [0.72, 0.84, 0.96],
  below: [0.18, 0.2, 0.22],
  disc: [60, 55, 45],
  discRadius: 0.02,
  maria: 0,
  glowA: [1.2, 1.1, 0.9],
  glowAk: 30,
  glowB: [0.3, 0.3, 0.26],
  glowBk: 4,
  horizonGlow: [0.4, 0.46, 0.52],
  horizonFocus: 1,
  stars: 0,
  envBoost: 1,
  envGround: [0.55, 0.48, 0.36],
  envBlobs: [],
};
