/** The islands' own kit (sea and shore, sand and rock, palms and jungle, ships, rigging, pirate props, creatures). */
export { TROPIC_DAY, TIMES, skyFor, lightScene, type TimeOfDay, type DayLight, type LightOptions, type Lighting } from './skies';
export { placeholderScene } from './placeholder';
export { buildSea, type Sea, type SeaOptions } from './sea';
export { islandHeight, buildGround, buildRocks, buildCoral, mergeAll, type Isle, type GroundOptions, type RockKind, type RockSpec, type CoralKind, type CoralSpec } from './shore';
export { Greenery, type PalmOptions, type BananaOptions, type BushOptions, type GrassOptions } from './plants';
export { buildShip, type Ship, type ShipKind, type ShipOptions, type SailState } from './ships';
export { Props, lamp, lanternParts, cannonParts, anchorParts, type LampOptions, type PropOpts } from './props';
export { Gulls, Crabs, Chickens, parrot, goat, type GullOptions, type ParrotColours } from './animals';
export { Merge, waving, rod, rand, type WaveOpts } from './util';
export { canvas, toTexture, normalFromHeight, sandTexture, plankTexture, sailTexture, ragTexture, flagTexture, sternTexture, netTexture, leafTexture, type FlagKind } from './paint';
export { propTankard, propBroom, propOar, propBarrel, propCrate, propRope, propCoil, propRatlines, aimAlong, keepUpright } from './crew';
