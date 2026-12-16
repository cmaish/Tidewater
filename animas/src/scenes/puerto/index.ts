import * as THREE from 'three';
import type { SceneBuild, SceneContext } from '../../scene';
import { buildAtmosphere } from '../../world/atmosphere';
import { buildBuildings } from '../../world/buildings';
import { buildFiesta } from '../../world/fiesta';
import { buildGround } from '../../world/ground';
import { buildHarbour } from '../../world/harbour';
import { buildLighthouse } from '../../world/lighthouse';
import { buildLights } from '../../world/lights';
import { buildPeople } from '../../world/people';
import { NIGHT_HARBOUR, buildEnvironment, buildSky } from '../../world/sky';
import { buildWater } from '../../world/water';
import { signAtlas } from './art';
import { buildInterior } from './interior';
import { buildQuayDressing } from './quay';

const NEON_FONT = '700 200px Caveat, "Brush Script MT", cursive';

/** La Última Ola: the harbour at night, with the cantina, the lighthouse and the fog. */
export async function build(ctx: SceneContext): Promise<SceneBuild> {
  const { renderer, scene, camera, shared, mats, quality } = ctx;
  await Promise.all([document.fonts.load(NEON_FONT).catch(() => null), document.fonts.load('600 60px "Cormorant Garamond"').catch(() => null)]);
  scene.environment = buildEnvironment(renderer, NIGHT_HARBOUR);
  scene.environmentIntensity = 0.55;
  scene.add(buildSky(NIGHT_HARBOUR));

  const pickables: THREE.Object3D[] = [];
  const lights = buildLights(scene, { shadows: quality.ao ? 'high' : 'low', extras: quality.ao });
  const fx = lights.fx;

  const ground = buildGround(mats);
  scene.add(ground.group);
  pickables.push(...ground.pickables);

  const water = buildWater(shared, fx);
  scene.add(water.surface, water.sides);

  // Signs, boards and photographs share one painted sheet (and one draw call), gathered from every part below.
  const atlas = signAtlas();
  const dressing = buildQuayDressing(mats, atlas);
  scene.add(dressing.group);
  pickables.push(...dressing.pickables);

  const buildings = buildBuildings(mats, lights, NEON_FONT, shared);
  scene.add(buildings.group);
  pickables.push(...buildings.pickables);

  const harbour = buildHarbour(mats, lights, water, atlas);
  scene.add(harbour.group);
  pickables.push(...harbour.pickables);

  const lighthouse = buildLighthouse(mats, lights, shared);
  scene.add(lighthouse.group);
  pickables.push(...lighthouse.pickables);

  const interior = buildInterior(mats, shared, atlas, dressing.signs);
  scene.add(interior.group);

  const fiesta = buildFiesta(mats, lights, shared, { batch: dressing.signs, atlas });
  scene.add(fiesta.group);
  pickables.push(...fiesta.pickables);

  const people = buildPeople(mats, buildings.spots, harbour.spots, water);
  scene.add(people.group);
  pickables.push(...people.pickables);

  const atmosphere = buildAtmosphere(shared, fx, buildings.spots, fiesta.spots);
  scene.add(atmosphere.group);
  dressing.finish();
  for (const [g, name] of [
    [ground.group, 'ground'],
    [buildings.group, 'buildings'],
    [harbour.group, 'harbour'],
    [lighthouse.group, 'lighthouse'],
    [fiesta.group, 'fiesta'],
    [people.group, 'people'],
    [atmosphere.group, 'atmosphere'],
    [dressing.group, 'dressing'],
    [interior.group, 'interior'],
  ] as const)
    g.name = name;

  return {
    parts: [
      { update: (t) => lights.update(t) },
      { update: () => lighthouse.aim(camera) },
      { update: (t) => ground.update(t) },
      buildings,
      harbour,
      lighthouse,
      fiesta,
      people,
      atmosphere,
      dressing,
      interior,
    ],
    pickables,
    view: { target: new THREE.Vector3(0.6, 2.2, 0.2), azimuth: -0.58, polar: 1.0, distance: 50 },
    reflectionY: 0,
    hideInReflection: [water.surface, water.sides],
  };
}
