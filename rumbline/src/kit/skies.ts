import * as THREE from 'three';
import type { LookParams } from '../../../animas/src/pipeline';
import type { SceneContext } from '../../../animas/src/scene';
import { createRig, type Rig } from '../../../animas/src/world/lights';
import { buildEnvironment, buildSky, type SkyParams } from '../../../animas/src/world/sky';

/**
 * The islands' times of day: a sky for the backdrop and the reflections, the sun's (or moon's) colour and
 * strength, the sky's fill, and a grade and exposure to go with them. `lightScene` puts one up in a scene.
 */

export type TimeOfDay = 'sunrise' | 'morning' | 'noon' | 'golden' | 'sunset' | 'night';
type RGB = [number, number, number];

export interface DayLight {
  sky: SkyParams;
  /** The key light (sun or moon): colour and intensity. */
  key: THREE.Color;
  intensity: number;
  /** Sky fill from above and bounce from below. */
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  /**
   * How the effects (water, fog, smoke) see the key and the sky: on the engine's scale, about 0.7 × the key's
   * colour × intensity, and the sky fill.
   */
  keyFx: RGB;
  ambientFx: RGB;
  envIntensity: number;
  /** Exposure and grade that suit the light. */
  look: Partial<LookParams>;
}

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).normalize();

/** Low in the east, the sea still pink and the sky lavender over it. */
const SUNRISE: SkyParams = {
  keyDir: v(0.95, 0.12, 0.28),
  zenith: [0.07, 0.11, 0.3],
  mid: [0.42, 0.36, 0.56],
  horizon: [1.25, 0.72, 0.52],
  below: [0.15, 0.12, 0.14],
  disc: [80, 52, 26],
  discRadius: 0.022,
  maria: 0,
  glowA: [2.0, 1.05, 0.55],
  glowAk: 14,
  glowB: [0.5, 0.3, 0.25],
  glowBk: 2.5,
  horizonGlow: [1.2, 0.58, 0.38],
  horizonFocus: 2.2,
  stars: 0.08,
  envBoost: 1.1,
  envGround: [0.35, 0.26, 0.2],
  envBlobs: [{ color: 0xff9a6a, intensity: 8, dir: v(0.95, 0.12, 0.28), size: 4 }],
};

/** Mid-morning: the sun well up in the east, a clean blue dome, a pale hazy horizon. */
const MORNING: SkyParams = {
  keyDir: v(0.62, 0.48, 0.62),
  zenith: [0.1, 0.27, 0.74],
  mid: [0.36, 0.58, 0.95],
  horizon: [0.84, 0.9, 0.96],
  below: [0.2, 0.2, 0.22],
  disc: [60, 54, 42],
  discRadius: 0.02,
  maria: 0,
  glowA: [1.5, 1.32, 1.0],
  glowAk: 24,
  glowB: [0.35, 0.33, 0.3],
  glowBk: 4,
  horizonGlow: [0.4, 0.42, 0.44],
  horizonFocus: 1.5,
  stars: 0,
  envBoost: 1,
  envGround: [0.56, 0.48, 0.36],
  envBlobs: [],
};

/** Noon: the sun nearly overhead, the deepest blue, short hard shadows. */
const NOON: SkyParams = {
  keyDir: v(0.3, 0.88, 0.36),
  zenith: [0.07, 0.23, 0.7],
  mid: [0.28, 0.52, 0.94],
  horizon: [0.76, 0.87, 0.97],
  below: [0.18, 0.2, 0.22],
  disc: [60, 58, 50],
  discRadius: 0.02,
  maria: 0,
  glowA: [1.2, 1.15, 1.0],
  glowAk: 30,
  glowB: [0.3, 0.3, 0.27],
  glowBk: 4,
  horizonGlow: [0.4, 0.46, 0.52],
  horizonFocus: 1,
  stars: 0,
  envBoost: 1,
  envGround: [0.6, 0.52, 0.38],
  envBlobs: [],
};

/** Late afternoon: a low gold sun in the west, a warm horizon, long shadows. */
const GOLDEN: SkyParams = {
  keyDir: v(-0.8, 0.3, 0.52),
  zenith: [0.1, 0.22, 0.6],
  mid: [0.48, 0.55, 0.78],
  horizon: [1.12, 0.86, 0.6],
  below: [0.18, 0.15, 0.14],
  disc: [70, 50, 30],
  discRadius: 0.021,
  maria: 0,
  glowA: [1.8, 1.2, 0.62],
  glowAk: 18,
  glowB: [0.4, 0.3, 0.2],
  glowBk: 3,
  horizonGlow: [0.8, 0.5, 0.26],
  horizonFocus: 2,
  stars: 0,
  envBoost: 1.05,
  envGround: [0.5, 0.38, 0.26],
  envBlobs: [{ color: 0xffb070, intensity: 6, dir: v(-0.8, 0.3, 0.52), size: 4 }],
};

/** Sunset: the sun on the sea's rim in the west, the sky burning orange under a violet dome. */
const SUNSET: SkyParams = {
  keyDir: v(-0.95, 0.08, 0.3),
  zenith: [0.06, 0.08, 0.24],
  mid: [0.38, 0.22, 0.38],
  horizon: [1.3, 0.56, 0.26],
  below: [0.14, 0.09, 0.1],
  disc: [80, 36, 10],
  discRadius: 0.024,
  maria: 0,
  glowA: [2.4, 0.9, 0.3],
  glowAk: 12,
  glowB: [0.5, 0.22, 0.12],
  glowBk: 2.4,
  horizonGlow: [1.4, 0.5, 0.2],
  horizonFocus: 2.4,
  stars: 0.05,
  envBoost: 1.1,
  envGround: [0.26, 0.14, 0.09],
  envBlobs: [{ color: 0xff8a48, intensity: 10, dir: v(-0.95, 0.08, 0.3), size: 4 }],
};

/** A clear tropical night: a bright moon high in the south-west, deep blue, a sky full of stars. */
const NIGHT: SkyParams = {
  keyDir: v(-0.42, 0.62, -0.6),
  zenith: [0.006, 0.012, 0.034],
  mid: [0.02, 0.034, 0.072],
  horizon: [0.05, 0.072, 0.105],
  below: [0.01, 0.012, 0.016],
  disc: [2.6, 2.5, 2.25],
  discRadius: 0.04,
  maria: 1,
  glowA: [0.1, 0.12, 0.17],
  glowAk: 9,
  glowB: [0.04, 0.05, 0.08],
  glowBk: 2.2,
  horizonGlow: [0.03, 0.045, 0.07],
  horizonFocus: 1.5,
  stars: 1.2,
  envBoost: 2.4,
  envGround: [0.03, 0.03, 0.03],
  envBlobs: [],
};

export const TIMES: Record<TimeOfDay, DayLight> = {
  sunrise: {
    sky: SUNRISE,
    key: new THREE.Color(1.0, 0.64, 0.46),
    intensity: 6.5,
    hemiSky: 0x8ea0d8,
    hemiGround: 0x806050,
    hemiIntensity: 0.6,
    keyFx: [4.55, 2.9, 2.1],
    ambientFx: [0.28, 0.32, 0.6],
    envIntensity: 0.55,
    look: { exposure: 0.95, shadowTint: [0.9, 0.94, 1.1], shadowAmount: 0.45, highlightTint: [1.06, 0.98, 0.92], highlightAmount: 0.35, saturation: 1.15 },
  },
  morning: {
    sky: MORNING,
    key: new THREE.Color(1.0, 0.9, 0.76),
    intensity: 7,
    hemiSky: 0x9cc4ff,
    hemiGround: 0xcab890,
    hemiIntensity: 0.75,
    keyFx: [4.9, 4.4, 3.7],
    ambientFx: [0.38, 0.58, 0.95],
    envIntensity: 0.6,
    look: { exposure: 0.72, shadowTint: [0.92, 0.97, 1.08], shadowAmount: 0.4, highlightTint: [1.04, 1.0, 0.95], highlightAmount: 0.3, saturation: 1.15 },
  },
  noon: {
    sky: NOON,
    key: new THREE.Color(1.0, 0.97, 0.9),
    intensity: 7.5,
    hemiSky: 0xa4ccff,
    hemiGround: 0xd8c8a0,
    hemiIntensity: 0.85,
    keyFx: [5.25, 5.1, 4.7],
    ambientFx: [0.45, 0.65, 1.0],
    envIntensity: 0.65,
    look: { exposure: 0.62, shadowTint: [0.92, 0.98, 1.1], shadowAmount: 0.4, highlightTint: [1.03, 1.0, 0.96], highlightAmount: 0.25, saturation: 1.12 },
  },
  golden: {
    sky: GOLDEN,
    key: new THREE.Color(1.0, 0.76, 0.5),
    intensity: 8,
    hemiSky: 0x90aee8,
    hemiGround: 0xb08a60,
    hemiIntensity: 0.6,
    keyFx: [5.6, 4.25, 2.8],
    ambientFx: [0.3, 0.4, 0.7],
    envIntensity: 0.55,
    look: { exposure: 0.82, shadowTint: [0.88, 0.94, 1.12], shadowAmount: 0.5, highlightTint: [1.07, 0.99, 0.88], highlightAmount: 0.4, saturation: 1.16 },
  },
  sunset: {
    sky: SUNSET,
    key: new THREE.Color(1.0, 0.55, 0.28),
    intensity: 9,
    hemiSky: 0x7078c0,
    hemiGround: 0x8a5038,
    hemiIntensity: 0.5,
    keyFx: [6.3, 3.5, 1.76],
    ambientFx: [0.16, 0.16, 0.36],
    envIntensity: 0.5,
    look: { exposure: 0.95, shadowTint: [0.86, 0.92, 1.14], shadowAmount: 0.55, highlightTint: [1.08, 0.97, 0.86], highlightAmount: 0.4, saturation: 1.18 },
  },
  night: {
    sky: NIGHT,
    key: new THREE.Color(0.62, 0.72, 1.0),
    intensity: 1.0,
    hemiSky: 0x2a3a6a,
    hemiGround: 0x0a0806,
    hemiIntensity: 0.35,
    keyFx: [0.55, 0.66, 0.92],
    ambientFx: [0.05, 0.07, 0.11],
    envIntensity: 0.6,
    look: { exposure: 1.35, shadowTint: [0.86, 0.96, 1.14], shadowAmount: 0.55, highlightTint: [1.06, 1.0, 0.92], highlightAmount: 0.4, saturation: 1.18 },
  },
};

/** A clear tropical day (the noon sky), kept for the stand-in scenes. */
export const TROPIC_DAY = NOON;

/** A time's sky, with the sun or moon moved to `dir` if given (its glow in the reflections follows it). */
export function skyFor(time: TimeOfDay, dir?: THREE.Vector3): SkyParams {
  const base = TIMES[time].sky;
  if (!dir) return base;
  const d = dir.clone().normalize();
  return { ...base, keyDir: d, envBlobs: base.envBlobs.map((b) => ({ ...b, dir: b.dir.equals(base.keyDir) ? d : b.dir })) };
}

export interface LightOptions {
  /** Toward the sun or moon (defaults to the time's). */
  dir?: THREE.Vector3;
  /** What the shadows centre on, and half the size of the square they cover. */
  target?: THREE.Vector3;
  extent?: number;
  /** Scale the key light. */
  intensity?: number;
  /** Shadow map size (default 2048 with the high-quality tier, else 1024). */
  shadowMap?: number;
}

export interface Lighting {
  time: TimeOfDay;
  sky: SkyParams;
  key: THREE.DirectionalLight;
  hemi: THREE.HemisphereLight;
  /** The scene's light rig: add lanterns and torches with `rig.point(…)`; call `rig.update(t)` every frame. */
  rig: Rig;
  /** Exposure and grade for the time of day: spread it into the scene's `look`. */
  look: Partial<LookParams>;
}

/**
 * Light a scene for a time of day: the sky dome and its reflections, the key light with shadows over the model,
 * the sky fill, and the rig the effects read. Add the scene's own lamps to `rig`.
 */
export function lightScene(ctx: SceneContext, time: TimeOfDay, o: LightOptions = {}): Lighting {
  const { renderer, scene, quality } = ctx;
  const day = TIMES[time];
  const sky = skyFor(time, o.dir);
  scene.environment = buildEnvironment(renderer, sky);
  scene.environmentIntensity = day.envIntensity;
  scene.add(buildSky(sky));

  const target = o.target ?? new THREE.Vector3(0, 1, 0);
  const extent = o.extent ?? 14;
  const key = new THREE.DirectionalLight(day.key, day.intensity * (o.intensity ?? 1));
  key.position.copy(target).addScaledVector(sky.keyDir, 45);
  key.target.position.copy(target);
  key.castShadow = true;
  const sm = o.shadowMap ?? (quality.ao ? 2048 : 1024);
  key.shadow.mapSize.set(sm, sm);
  const sc = key.shadow.camera;
  sc.left = -extent;
  sc.right = extent;
  sc.top = extent;
  sc.bottom = -extent;
  sc.near = 45 - 30;
  sc.far = 45 + 30;
  sc.updateProjectionMatrix();
  key.shadow.bias = time === 'night' ? -0.0005 : -0.0008;
  key.shadow.normalBias = 0.035;
  key.shadow.radius = time === 'noon' ? 1.5 : 2.5;
  scene.add(key, key.target);

  const rig = createRig(scene, { keyDir: sky.keyDir, keyFx: new THREE.Vector3(...day.keyFx), ambientFx: new THREE.Vector3(...day.ambientFx) }, key);
  rig.add(key, 0);
  const hemi = new THREE.HemisphereLight(day.hemiSky, day.hemiGround, day.hemiIntensity);
  scene.add(hemi);
  rig.add(hemi, 0);
  return { time, sky, key, hemi, rig, look: { ...day.look } };
}
