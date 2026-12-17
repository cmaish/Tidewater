/**
 * Everything a scene builds with, in one place: geometry helpers, materials and painted textures, the light rig,
 * sky, plinth, water, the townsfolk, candles and flowers, and the air (fog, halos, smoke, drifting things).
 */
export * as THREE from 'three';
export { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
export { M, Batch, boxUp, tubeAlong, catenary, noise2, fbm2, noise3, rockGeometry, lathe, clamp, smooth, projectUV, type AddOpts } from '../kit';
export { Materials, makeTranslucent } from '../materials';
export { LAYER_FX, DEPTH_GLSL, type SharedUniforms, type LookParams } from '../pipeline';
export {
  rng,
  softSprite,
  papelPicadoTexture,
  posterTexture,
  neonTexture,
  neonBackTexture,
  bladeLetters,
  bulbLetters,
  frondTexture,
  tileTexture,
  checkerTexture,
  roomWallTexture,
  blindsTexture,
  barWallTexture,
  type Surface,
} from '../textures';
export { createRig, flame, neonStutter, type Rig, type FxLights } from '../world/lights';
export { buildWater, FX_LIGHTS_GLSL, type Water, type WaterRegion } from '../world/water';
export { buildSky, buildEnvironment, type SkyParams } from '../world/sky';
export { makeFigure, sitThighs, reach, hangOn, B, type Style, type Figure, type HatKind } from '../world/people';
export { sailor, pirateCaptain, shipwright, soldier, tavernFolk, fisher, marketWoman, smuggler, harbourChild, mixedCrowd, LOOKS, SKIN, HAIR, type LookKind } from './figure/crowd';
export type { HairStyle, BeardStyle } from './figure/human';
export * as pose from './figure/poses';
export { Flames, Marigolds, PAPEL_COLORS, papelPicado, festoon } from '../world/fiesta';
export { lampPost } from '../world/harbour';
export { buildPlinth, cutFaces, type PlinthOptions } from './plinth';
export { fogSheets, Halos, Smoke, Drifters, Sprites, NOISE_GLSL, fogMaterial, haloMaterial, smokeMaterial, type SmokeSource, type DrifterOptions } from './atmo';
export { townsfolk, type Townsfolk } from './folk';
export type { SceneBuild, SceneContext, SceneView, Updatable } from '../scene';
