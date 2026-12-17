import {
  THREE,
  Chickens,
  Flames,
  Greenery,
  Gulls,
  Halos,
  Props,
  Smoke,
  buildCoral,
  buildGround,
  buildPlinth,
  buildRocks,
  buildSea,
  buildShip,
  flame,
  lightScene,
  parrot,
  propRope,
  smooth,
  type SceneBuild,
  type SceneContext,
  type Updatable,
} from '../../common';
import { makeDog } from '../../../../animas/src/scenes/palenque/animals';
import { buildCrew } from './crew';
import { dolphinFigurehead } from './figurehead';
import { BLOCKS, CAPSTAN, CARVE, HULL_X, JETTY, MOOR, SHED, SLIP_PITCH, SLIP_Z, TAR, h, slipY } from './layout';
import { buildShed } from './shed';
import { buildWorks, type HullFrame } from './works';

/**
 * Tallow Point (#shipyard): a new sloop on the slipway at noon. A small yard on a sandy point: the hull half-planked on
 * its keel blocks with scaffolding both sides, the yard at work round it (pit saw, adze, carver, caulkers, an auger,
 * the capstan, the steam box, the tar pot), the workshop shed and the smithy at the back under the palms, the timber
 * yard to the west, and at the jetty in the cove the last sloop the yard built, being painted. Everything invented.
 */
export async function build(ctx: SceneContext): Promise<SceneBuild> {
  const { scene, mats, shared } = ctx;
  const L = lightScene(ctx, 'noon', { target: new THREE.Vector3(-0.5, 1.0, 0.3), extent: 13 });
  const parts: Updatable[] = [{ update: (t) => L.rig.update(t) }];
  const pickables: THREE.Object3D[] = [];
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

  // --- the block: sand, the north bank, the cove ----------------------------------------------------------------------
  const ground = buildGround({
    h,
    seaY: 0,
    grassFrom: 0.95,
    seagrass: 0.35,
    // trodden sand round the works, grass only up on the bank and in the corners
    grassMask: (x, z) => smooth(-7.6, -8.6, z) + smooth(8.6, 9.6, z) * smooth(-6, -8, x),
  });
  ground.name = 'ground';
  scene.add(ground);
  pickables.push(ground);
  const sea = buildSea(shared, L.rig.fx, { y: 0, bed: h, surf: 0.3, swell: 0.6 });
  sea.group.name = 'sea';
  scene.add(sea.group);
  const plinth = buildPlinth(mats, { title: 'TALLOW POINT', sub: 'a new sloop on the slipway · the islands at noon', edge: h });
  plinth.group.name = 'plinth';
  scene.add(plinth.group);
  pickables.push(...plinth.pickables);

  // --- the hull on the slip: bare timber, planked half way up, bow toward the head of the slip ----------------------------
  const hull = buildShip(ctx, { kind: 'sloop', planked: 0.56, hull: 0xb89068, stripe: 0xb89068, bottom: 0xa88058, trim: 0x9a7650, flag: null, float: false, seed: 4 });
  hull.group.name = 'hull';
  const th = SLIP_PITCH;
  hull.group.rotation.set(0, Math.PI, th);
  hull.group.position.set(HULL_X + hull.draft * Math.sin(th), slipY(HULL_X) + BLOCKS + hull.draft * Math.cos(th), SLIP_Z);
  scene.add(hull.group);
  hull.group.updateMatrixWorld(true);
  pickables.push(...hull.pickables);
  parts.push(hull);
  const frame: HullFrame = {
    ship: hull,
    toWorld: (p) => {
      hull.body.updateWorldMatrix(true, false);
      return hull.body.localToWorld(p.clone());
    },
    localX: (x) => (hull.group.position.x - x) / Math.cos(th),
  };

  // --- the works, the shed and smithy, the figurehead -----------------------------------------------------------------
  const works = buildWorks(mats, frame);
  works.group.name = 'works';
  scene.add(works.group);
  pickables.push(...works.pickables);
  const shed = buildShed(mats);
  shed.group.name = 'shed';
  scene.add(shed.group);
  pickables.push(...shed.pickables);
  const dolphin = dolphinFigurehead(mats.plain(0xffffff, 0.55));
  dolphin.position.set(CARVE.x, h(CARVE.x, CARVE.z) + 0.8 - 0.035, CARVE.z);
  dolphin.name = 'figurehead';
  scene.add(dolphin);
  pickables.push(dolphin);
  // the capstan's hawser, down the slip to the hull's forefoot
  const drum = V(CAPSTAN.x + 0.24, works.capstan.position.y + 0.42, CAPSTAN.z);
  const forefoot = frame.toWorld(V(hull.length / 2 - 0.7, -hull.draft + 0.35, 0));
  const hawser = propRope([drum, drum.clone().lerp(forefoot, 0.5).add(V(0, -0.12, 0)), forefoot], 0.028);
  hawser.name = 'hawser';
  scene.add(hawser);

  // --- the finished sloop at the jetty ---------------------------------------------------------------------------------
  const moored = buildShip(ctx, { kind: 'sloop', name: 'Plover', hull: 0x1f4d3a, stripe: 0xe8d8a8, bottom: 0x8a4a2a, trim: 0xc8a050, sails: 'furled', flag: 'house', pennant: true, seed: 9 });
  moored.group.name = 'moored';
  moored.group.position.copy(MOOR);
  moored.group.rotation.y = -Math.PI / 2;
  scene.add(moored.group);
  moored.group.updateMatrixWorld(true);
  pickables.push(...moored.pickables);
  parts.push(moored);

  // --- props about the yard ------------------------------------------------------------------------------------------------
  const P = new Props(ctx, 23);
  const at = (x: number, z: number) => h(x, z);
  P.tarPot(TAR.x, at(TAR.x, TAR.z), TAR.z, { fire: true });
  P.bucket(TAR.x - 0.5, at(TAR.x - 0.5, TAR.z + 0.3), TAR.z + 0.3, { color: 0x3a2a1e });
  P.barrel(TAR.x - 0.9, at(TAR.x - 0.9, TAR.z - 0.2), TAR.z - 0.2, { color: 0x4a3a2a });
  P.barrel(TAR.x - 1.4, at(TAR.x - 1.4, TAR.z - 0.4), TAR.z - 0.4, { lying: true, ry: 0.3, color: 0x4a3a2a });
  // buckets of pitch and oakum on the stages
  P.bucket(-2.55, works.stage1 + 0.025, SLIP_Z + 1.92, { color: 0x4a3a2a });
  P.sack(-1.6, works.stage1 + 0.025, SLIP_Z + 1.95, { color: 0xb09a72, ry: 0.4, s: 0.55 });
  P.bucket(1.35, works.stage1 + 0.025, SLIP_Z - 1.92, { color: 0x4a3a2a });
  // the jetty: coils, a barrel or two, an anchor waiting for the new hull
  P.coil(JETTY.x0 + 1.2, JETTY.deck + 0.025, JETTY.z - 0.35);
  P.coil(JETTY.x1 - 0.5, JETTY.deck + 0.025, JETTY.z - 0.3, { r: 0.18 });
  P.barrel(JETTY.x0 + 2.2, JETTY.deck + 0.025, JETTY.z - 0.38);
  P.keg(JETTY.x0 + 2.6, JETTY.deck + 0.025, JETTY.z - 0.42);
  P.bucket(JETTY.x1 - 1.1, JETTY.deck + 0.025, JETTY.z + 0.4);
  P.anchor(1.6, at(1.6, -5.3), -5.3, { lying: true, ry: 0.5 });
  // by the shed: crates, a barrel, oars against the wall, coils of new rope
  P.crate(SHED.x + SHED.w / 2 - 0.5, at(-4.6, -4.6), -4.6, { ry: 0.2 });
  P.crate(SHED.x + SHED.w / 2 - 0.5, at(-4.6, -4.6) + 0.42, -4.6, { ry: 0.5, w: 0.4, h: 0.35, d: 0.36 });
  P.barrel(-9.3, at(-9.3, -4.6), -4.6);
  P.coil(-8.5, at(-8.5, -4.5), -4.5, { r: 0.26 });
  P.coil(-8.0, at(-8.0, -4.3), -4.3, { r: 0.2 });
  // the timber yard: spars waiting to be shaped, loose planks
  P.spar(-6.4, at(-6.4, 1.6) + 0.12, 1.65, { len: 5.2, r: 0.12, ry: 0.06 });
  P.spar(-6.2, at(-6.2, 1.95) + 0.1, 1.95, { len: 4.2, r: 0.1, ry: 0.02 });
  P.plank(-2.4, at(-2.4, 7.0), 7.0, { len: 2.4, ry: 0.15 });
  P.plank(-2.2, at(-2.2, 7.3) + 0.05, 7.3, { len: 2.2, ry: 0.08 });
  P.bucket(CARVE.x + 1.15, at(CARVE.x + 1.15, CARVE.z - 0.3), CARVE.z - 0.3, { color: 0x3a6a6a });
  P.bucket(-3.6, at(-3.6, 4.6), 4.6);
  const propGroup = P.build();
  propGroup.name = 'props';
  scene.add(propGroup);
  pickables.push(...P.pickables);

  // --- greenery: palms along the bank behind the shed and the steam box, a few in the corners, sea grape on the beach -------
  const green = new Greenery(shared, [0.9, 0.4]);
  green.palm(-8.0, at(-8.0, -9.3), -9.3, { height: 7.2, lean: [0.4, 0.5] });
  green.palm(-4.9, at(-4.9, -9.5), -9.5, { height: 6.2, lean: [-0.3, 0.6] });
  green.palm(-0.8, at(-0.8, -8.9), -8.9, { height: 7.6, lean: [0.9, 0.7] });
  green.palm(1.9, at(1.9, -8.3), -8.3, { height: 6.0, lean: [1.4, 0.8], dead: 4 });
  green.palm(3.7, at(3.7, -9.4), -9.4, { height: 5.6, lean: [1.2, 0.3] });
  green.palm(8.0, at(8.0, 8.5), 8.5, { height: 4.6, lean: [0.9, 0.6] });
  green.banana(-9.4, at(-9.4, -9.1), -9.1, { fruit: true });
  green.banana(0.6, at(0.6, -7.3), -7.3, { height: 2.4 });
  green.banana(-2.7, at(-2.7, -9.2), -9.2, { height: 2.6, fruit: true });
  green.seaGrape(3.1, at(3.1, -7.4), -7.4, { size: 1.0 });
  green.seaGrape(4.4, at(4.4, 8.1), 8.1, { size: 1.2 });
  green.seaGrape(-0.6, at(-0.6, 9.1), 9.1, { size: 0.9 });
  green.shrub(-9.2, at(-9.2, -2.2), -2.2, { size: 0.9, flowers: 0xe8406a });
  green.shrub(-3.6, at(-3.6, -9.5), -9.5, { size: 1.1, flowers: 0xf0b040 });
  green.shrub(6.7, at(6.7, 9.2), 9.2, { size: 0.8 });
  green.grassField({ x0: -10, x1: 4, z0: -10, z1: -7.6 }, 130, h, (x, z) => smooth(0.75, 1.1, h(x, z)) * (x > SHED.x - SHED.w / 2 - 0.3 && x < -2.0 && z > -8.6 ? 0 : 1));
  green.grassField({ x0: -10, x1: 1, z0: 8.8, z1: 10 }, 40, h, (x) => (x < -4.6 || x > -2.6 ? 1 : 0.3));
  for (const [x, z] of [[-9.6, 0.2], [-9.5, -1.4], [3.4, 6.8], [2.9, 8.9], [-4.4, -4.4], [-9.6, 9.6]] as const) green.grassClump(x, at(x, z), z, { size: 0.9 });
  const greenery = green.build();
  greenery.name = 'greenery';
  scene.add(greenery);
  pickables.push(...green.pickables);

  // --- the rocky point and a little coral off it ------------------------------------------------------------------------
  const rocks = buildRocks(
    [
      { x: 8.4, y: at(8.4, 8.0) - 0.25, z: 8.0, r: 0.9, kind: 'granite' },
      { x: 9.2, y: at(9.2, 8.9) - 0.2, z: 8.9, r: 0.7, kind: 'granite' },
      { x: 7.3, y: at(7.3, 9.3) - 0.2, z: 9.3, r: 0.55, kind: 'granite' },
      { x: 7.0, y: -0.25, z: 7.0, r: 0.5, sy: 0.6, kind: 'coral' },
      { x: 9.4, y: -0.3, z: 6.7, r: 0.45, sy: 0.5, kind: 'coral' },
      { x: 3.7, y: at(3.7, -6.8) - 0.15, z: -6.8, r: 0.35, kind: 'granite' },
    ],
    0,
  );
  rocks.name = 'rocks';
  scene.add(rocks);
  pickables.push(rocks);
  const coralList: Parameters<typeof buildCoral>[0] = [];
  const kinds = ['brain', 'branch', 'fan', 'table', 'tube'] as const;
  for (let i = 0; i < 14; i++) {
    const a = i * 2.2;
    const rr = 1.2 + (i % 5) * 0.35;
    const x = 7.6 + Math.cos(a) * rr * 0.8;
    const z = 6.4 + Math.sin(a) * rr * 0.6 - 1.2;
    if (h(x, z) > -0.35) continue;
    coralList.push({ x, y: h(x, z) - 0.03, z, kind: kinds[i % 5], s: 0.8 + (i % 3) * 0.25 });
  }
  if (coralList.length) {
    const coral = buildCoral(coralList);
    coral.name = 'coral';
    scene.add(coral);
  }

  // --- the people ------------------------------------------------------------------------------------------------------------
  const crew = buildCrew(mats, works, shed, frame, moored);
  crew.folk.group.name = 'folk';
  crew.group.name = 'tools';
  scene.add(crew.folk.group, crew.group);
  pickables.push(...crew.pickables);

  // --- animals: the yard dog asleep by the carver, hens by the steam box, gulls, the parrot on the sign ---------------------
  const dog = makeDog(mats.plain(0xffffff, 0.82));
  dog.root.position.set(CARVE.x - 1.05, at(CARVE.x - 1.05, CARVE.z + 0.55), CARVE.z + 0.55);
  dog.root.rotation.y = 2.4;
  dog.root.name = 'dog';
  scene.add(dog.root);
  const hens = new Chickens(5, { x: -0.6, z: -6.0, r: 1.3 }, h);
  hens.group.name = 'chickens';
  scene.add(hens.group);
  const gulls = new Gulls(4, { center: V(5, 0, 0), radius: 6.5, height: 7.5 });
  for (const k of [1, 3]) gulls.perch(V(JETTY.x0 + 0.2 + k * 1.12, JETTY.deck + 0.07, JETTY.z - (JETTY.w / 2 - 0.08)), 0.6 + k);
  gulls.perch(V(3.0, 0.55 + 2.95 + 0.02, SLIP_Z - 2.12), 2.2);
  gulls.perch(V(SHED.x + 1.4, shed.floor + SHED.wall + 0.2 + 1.05 + 0.19, SHED.z), -0.4);
  const gullGroup = gulls.build();
  gullGroup.name = 'gulls';
  scene.add(gullGroup);
  const pq = parrot({ colours: 'scarlet', seed: 3 });
  pq.group.position.copy(shed.signTop);
  pq.group.rotation.y = 0.5;
  pq.group.name = 'parrot';
  scene.add(pq.group);

  // --- fire, steam and smoke --------------------------------------------------------------------------------------------------
  const flames = new Flames(shared);
  flames.add(works.fireAt, 2.4);
  flames.add(works.fireAt.clone().add(V(0.08, -0.02, 0.05)), 1.8);
  const flameMesh = flames.build();
  flameMesh.name = 'flames';
  scene.add(flameMesh);
  const smoke = new Smoke(shared, L.rig.fx, 70, new THREE.Vector3(0.35, 0, 0.12));
  // steam from the box's seams and the boiler, white and quick to vanish
  works.steamAt.forEach((p, i) => smoke.add({ at: p, rate: i === 3 ? 1.6 : 0.9, size: 0.12, life: 2.2, alpha: 0.32, color: [1.15, 1.15, 1.2], rise: 0.45, grow: 3.5 }));
  smoke.add({ at: shed.chimney, rate: 1.2, size: 0.14, life: 4, alpha: 0.28, color: [0.55, 0.55, 0.58], rise: 0.4 });
  smoke.add({ at: V(TAR.x, at(TAR.x, TAR.z) + 0.6, TAR.z), rate: 0.9, size: 0.1, life: 3.2, alpha: 0.35, color: [0.32, 0.3, 0.3], rise: 0.35 });
  smoke.mesh.name = 'smoke';
  scene.add(smoke.mesh);
  const halos = new Halos(shared, 10);
  scene.add(halos.mesh);
  L.rig.point('boiler', works.fireAt.clone().add(V(0, 0.3, 0.25)), 0xff8a40, 2.2, 1, { flicker: flame(1.7), distance: 3.5 });
  halos.add(works.fireAt.clone().add(V(0, 0.1, 0)), [1, 0.5, 0.2], 0.28, 0.5, flame(1.7));
  shed.light(L.rig, halos);
  P.light(L.rig, halos, { shadows: 0 });

  parts.push(
    works,
    shed,
    { update: (t, dt) => crew.update(t, dt) },
    dog,
    hens,
    gulls,
    pq,
    smoke,
    { update: (t) => halos.update(t) },
  );

  return {
    parts,
    pickables,
    view: { target: V(-0.5, 1.5, 1.2), azimuth: -0.32, polar: 1.04, distance: 33 },
    // the sand is pale and the noon sun high: a touch more exposure than the kit's noon
    look: { ...L.look, exposure: (L.look.exposure ?? 0.62) * 1.28, aperture: 0.06, saturation: 1.22, shadowAmount: 0.32 },
    reflectionY: 0,
    hideInReflection: [sea.surface],
  };
}
