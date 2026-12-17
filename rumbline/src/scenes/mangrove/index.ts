import {
  THREE,
  Greenery,
  Halos,
  Props,
  buildGround,
  buildPlinth,
  buildRocks,
  buildSea,
  buildShip,
  fogSheets,
  lightScene,
  smooth,
  type SceneBuild,
  type SceneContext,
  type Updatable,
} from '../../common';
import { buildCave, roofTop } from './cave';
import { buildFolk, chainLayout, lightSignal } from './folk';
import { buildLanding, buildPlatform } from './landing';
import { fireflies, heron } from './life';
import { buildMangroves, type MangroveSpec } from './mangroves';
import { BLUFF_TOP, CAVE, h } from './terrain';

/**
 * Lantern Creek (#mangrove): smugglers in the mangroves by moonlight. A dark creek winds from a moonlit lagoon,
 * where a dark-sailed sloop rides with its stern window lit, through the mangroves to a hidden landing under a
 * limestone bluff. A jolly boat is unloaded hand to hand up into the cave, where lanterns burn over the stacked
 * kegs, the bales and the tally-man's ledger; a lookout in a tree signals the sloop with a shuttered lantern.
 */

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** The nearest point to (x, z) whose ground is at about `depth` (searching out to `r`). */
function snap(x: number, z: number, depth: number, r = 1.4, tol = 0.12): THREE.Vector3 {
  let best = v(x, h(x, z), z);
  let bd = Infinity;
  for (let dx = -r; dx <= r; dx += 0.1)
    for (let dz = -r; dz <= r; dz += 0.1) {
      const y = h(x + dx, z + dz);
      const miss = Math.abs(y - depth);
      const d = Math.hypot(dx, dz) + (miss > tol ? 10 + miss * 10 : miss * 2);
      if (d < bd) {
        bd = d;
        best = v(x + dx, y, z + dz);
      }
    }
  return best;
}

export async function build(ctx: SceneContext): Promise<SceneBuild> {
  const { scene, mats, shared } = ctx;
  // the moon stands low behind the lagoon, so its path runs across the water toward the viewer
  const L = lightScene(ctx, 'night', { dir: v(-0.17, 0.62, -0.77), target: v(-1, 1, -3), extent: 13, intensity: 1.35 });
  const parts: Updatable[] = [{ update: (t) => L.rig.update(t) }];
  const pickables: THREE.Object3D[] = [];

  // --- ground, water, plinth -------------------------------------------------------------------------------------------
  const ground = buildGround({ h, seaY: 0, seg: 160, sand: 0x4e443a, grass: 0x3c4a28, soil: 0x4a3c2c, rock: 0xaea690, grassFrom: 1.4, rockSlope: 0.85, seagrass: 0 });
  ground.name = 'ground';
  // mud, not sand: the kit paints its wet shine with a rippled-sand normal map; keep it duller and flatter here
  {
    const gm = ground.material as THREE.MeshStandardMaterial;
    gm.normalScale.set(0.22, 0.22);
    const wet = ground.geometry.getAttribute('aWet') as THREE.BufferAttribute;
    for (let i = 0; i < wet.count; i++) wet.setX(i, wet.getX(i) * 0.55);
    wet.needsUpdate = true;
  }
  scene.add(ground);
  pickables.push(ground);
  const sea = buildSea(shared, L.rig.fx, {
    y: 0,
    bed: h,
    shallow: [0.05, 0.1, 0.08],
    deep: [0.012, 0.03, 0.04],
    deepAt: 1.1,
    absorb: [1.5, 1.05, 0.95],
    surf: 0,
    caustics: 0,
    swell: 0.004,
    chop: 1.25,
  });
  sea.group.name = 'sea';
  scene.add(sea.group);
  const plinth = buildPlinth(mats, { title: 'LANTERN CREEK', sub: 'smugglers in the mangroves by moonlight · scale 1:60', edge: h });
  plinth.group.name = 'plinth';
  scene.add(plinth.group);
  pickables.push(...plinth.pickables);

  // --- rocks: limestone along the cliff foot and flanking the cave mouth --------------------------------------------
  const rocks = buildRocks(
    [
      { x: -5.6, y: h(-5.6, -3.9) - 0.1, z: -3.9, r: 0.75, sy: 0.8, kind: 'coral', seed: 3 },
      { x: -0.9, y: h(-0.9, -3.8) - 0.15, z: -3.8, r: 0.65, sy: 0.85, kind: 'coral', seed: 5 },
      { x: -0.4, y: h(-0.4, -3.2) - 0.25, z: -3.2, r: 0.45, sy: 0.7, kind: 'coral', seed: 7 },
      { x: -6.6, y: h(-6.6, -3.5) - 0.2, z: -3.5, r: 0.55, sy: 0.7, kind: 'coral', seed: 9 },
      { x: -8.4, y: h(-8.4, -4.1) - 0.1, z: -4.1, r: 0.9, sy: 0.9, kind: 'coral', seed: 11 },
      { x: 0.4, y: h(0.4, -6.4) - 0.2, z: -6.4, r: 0.7, sy: 0.7, kind: 'coral', seed: 13 },
      { x: -5.35, y: 3.1, z: -4.2, r: 0.75, sy: 0.85, kind: 'coral', seed: 15 },
      { x: -1.05, y: 3.0, z: -4.1, r: 0.7, sy: 0.9, kind: 'coral', seed: 17 },
    ],
    0,
  );
  rocks.name = 'rocks';
  scene.add(rocks);
  pickables.push(rocks);

  // --- the mangroves -------------------------------------------------------------------------------------------------
  const LOOKOUT_TREE = snap(1.8, -5.4, -0.05, 0.8);
  const spots: [number, number, number?][] = [
    [-6.5, -2.3, 3.6],
    [-8.4, -1.4, 4.0],
    [-9.1, 1.4],
    [-6.1, 1.5],
    [-6.6, 4.3],
    [-7.3, 7.5, 4.2],
    [-5.0, 6.7],
    [-3.6, 3.6],
    [-8.6, 9.1],
    [1.3, 0.8],
    [3.6, -0.7, 3.6],
    [4.5, 1.6],
    [6.8, 0.2],
    [8.5, -1.7, 4.2],
    [8.6, 4.6],
    [2.6, 4.6, 2.4],
    [5.4, 7.6],
    [0.2, 8.6, 2.6],
    [8.8, 9.0],
    [0.4, -7.7, 3.4],
    [2.6, -8.9],
    [5.9, -3.2, 3.8],
    [9.0, -3.7],
    [0.2, -2.9, 3.0],
  ];
  // the lookout's tree keeps its sloop side clear for his platform
  const lookRy = Math.atan2(7.1 - LOOKOUT_TREE.x, -7.9 - LOOKOUT_TREE.z);
  const clear = Math.atan2(Math.cos(lookRy), Math.sin(lookRy));
  const trees: MangroveSpec[] = [{ x: LOOKOUT_TREE.x, z: LOOKOUT_TREE.z, height: 5.6, crown: 1.5, spread: 1.7, lean: [0.2, -0.15], seed: 900, clear, clearBelow: 5.4 }];
  spots.forEach(([x, z, ht], i) => {
    const p = snap(x, z, -0.04, 1.3, 0.16);
    trees.push({ x: p.x, z: p.z, height: ht ?? 2.8 + ((i * 0.37) % 1.2), seed: 300 + i * 13 });
  });
  const mg = buildMangroves(shared, trees, h, 0);
  mg.group.name = 'mangroves';
  scene.add(mg.group);
  pickables.push(...mg.pickables);

  // --- bluff-top greenery: scrub, a couple of palms, grass, creepers hanging over the brow -------------------------
  const green = new Greenery(shared, [0.4, 0.3], 0.5);
  green.palm(-7.4, h(-7.4, -7.6), -7.6, { height: 6.2, lean: [0.7, 0.9] });
  green.palm(-1.4, h(-1.4, -8.8), -8.8, { height: 5.4, lean: [-0.5, 0.6] });
  for (const [x, z, s] of [
    [-6.6, -5.4, 1.2],
    [-8.8, -6.0, 1.0],
    [-5.6, -8.8, 1.3],
    [-3.6, -8.6, 1.0],
    [-0.6, -5.4, 1.1],
    [-9.0, -8.9, 1.2],
    [-2.2, -8.3, 0.9],
    [-6.0, -4.5, 0.8],
  ] as const)
    green.shrub(x, h(x, z), z, { size: s, color: 0x2a4420 });
  for (const [x, z, s] of [
    [-4.6, -6.2, 0.9],
    [-2.2, -6.8, 1.1],
    [-3.4, -5.2, 0.7],
    [-1.4, -5.0, 0.8],
  ] as const)
    green.shrub(x, roofTop(x, z) - 0.05, z, { size: s, color: 0x2e4a22 });
  for (let i = 0; i < 16; i++) {
    const x = -5.0 + ((i * 0.618) % 1) * 3.8;
    const z = -7.4 + ((i * 0.381) % 1) * 2.6;
    green.grassClump(x, roofTop(x, z) - 0.03, z, { size: 0.45, color: 0x4a5a30 });
  }
  green.seaGrape(-4.6, h(-4.6, -8.4), -8.4, { size: 1.1 });
  green.seaGrape(-0.3, h(-0.3, -7.6), -7.6, { size: 0.9 });
  green.grassField({ x0: -10, x1: 1, z0: -10, z1: -4.2 }, 140, h, (x, z) => smooth(BLUFF_TOP - 0.6, BLUFF_TOP - 0.1, h(x, z)) * (x > CAVE.x0 - 0.3 && x < CAVE.x1 + 0.3 && z > CAVE.z0 ? 0.35 : 1), { color: 0x4a5a30 });
  for (const x of [-4.4, -3.1, -2.0]) {
    const z = -3.6 + Math.sin(x * 3) * 0.1;
    green.vine([v(x, 3.5, z - 0.25), v(x + 0.05, 3.1, z + 0.05), v(x - 0.04, 2.7, z + 0.08), v(x + 0.02, 2.3 + Math.sin(x) * 0.15, z + 0.06)], { leaves: 26 });
  }
  const greenery = green.build();
  greenery.name = 'greenery';
  scene.add(greenery);
  pickables.push(...green.pickables);

  // --- the boats -----------------------------------------------------------------------------------------------------
  const jolly = buildShip(ctx, { kind: 'jolly', oars: 'none', float: false, hull: 0x3a3832, stripe: 0x24221e, seed: 3 });
  const JB = v(-2.95, 0, -1.5);
  jolly.group.position.copy(JB);
  jolly.group.rotation.y = Math.PI + 0.06;
  jolly.group.name = 'jolly';
  scene.add(jolly.group);
  pickables.push(...jolly.pickables);
  const boatFloor = jolly.deckY(0);
  const sloop = buildShip(ctx, {
    kind: 'sloop',
    name: 'Velvet Hush',
    hull: 0x1c2024,
    stripe: 0x2e2a24,
    bottom: 0x26261e,
    trim: 0x3a3428,
    sails: 'set',
    sailColor: 0x34323a,
    flag: null,
    ensign: null,
    lit: true,
    seed: 7,
  });
  sloop.group.position.set(7.1, 0, -7.9);
  sloop.group.rotation.y = Math.PI - 0.35;
  sloop.group.scale.setScalar(0.6);
  // no colours shown at night: buildShip reads flag: null as "the default flag", so take it down here
  sloop.body.traverse((m) => {
    const mat = (m as THREE.Mesh).material as THREE.Material | undefined;
    if ((m as THREE.Mesh).isMesh && mat && mat.customProgramCacheKey().includes('flag-')) m.visible = false;
  });
  sloop.group.name = 'sloop';
  scene.add(sloop.group);
  pickables.push(...sloop.pickables);
  parts.push(sloop, jolly);

  // --- props: the cave, the landing, the lookout's platform, the kegs in the boat ---------------------------------
  const P = new Props(ctx, 5);
  const cave = buildCave(P);
  scene.add(cave.roof);
  pickables.push(cave.roof);
  buildLanding(P);
  const chain = chainLayout(boatFloor);
  // the kegs still in the boat, and the one on the stack's front the chain's kegs end on
  const kp = chain.meet[0];
  P.keg(kp.x, kp.y - 0.19, kp.z, { lying: true, ry: chain.pileYaw });
  for (const [dx, dz] of [
    [0.05, 0.22],
    [0.0, -0.2],
    [0.48, 0.18],
    [0.5, -0.2],
  ])
    P.keg(kp.x + dx, boatFloor, kp.z + dz, { lying: true, ry: chain.pileYaw + 0.05 });
  const st = chain.meet[4];
  P.keg(st.x, st.y - 0.19, st.z, { lying: true, ry: chain.stackYaw });
  // the lookout's platform, among the branches of the tall tree on the far bank
  const fork = mg.forks[0];
  const DECK_Y = 3.05;
  const trunkAt = v(LOOKOUT_TREE.x, 0, LOOKOUT_TREE.z).lerp(fork, Math.min(1, DECK_Y / fork.y));
  const deck = v(trunkAt.x + Math.sin(lookRy) * 0.78, DECK_Y, trunkAt.z + Math.cos(lookRy) * 0.78);
  buildPlatform(P, deck, lookRy, trunkAt.setY(DECK_Y + 0.6));
  const propGroup = P.build();
  propGroup.name = 'props';
  scene.add(propGroup);
  pickables.push(...P.pickables);

  // --- the people ----------------------------------------------------------------------------------------------------
  const folk = buildFolk(scene, {
    boatFloor,
    stool: cave.stool,
    table: cave.table,
    baleFrom: cave.baleFrom,
    baleTo: cave.baleTo,
    lookout: deck.clone().add(new THREE.Vector3(0.1, 0, 0.15).applyAxisAngle(v(0, 1, 0), lookRy)),
    lookoutRy: lookRy,
  });
  folk.group.name = 'folk';
  scene.add(folk.group);
  pickables.push(...folk.pickables);
  parts.push({ update: (t, dt) => folk.update(t, dt) });

  // --- creatures: a heron in the shallows by the boat's bow, fireflies over the water -----------------------------
  const ha = snap(-6.9, -0.5, -0.1, 0.8, 0.06);
  const hb = snap(-6.0, -1.35, -0.1, 0.8, 0.06);
  const bird = heron(ha, hb, h);
  bird.group.name = 'heron';
  scene.add(bird.group);
  parts.push(bird);
  const flies = fireflies(shared, [
    { c: v(-5.9, 0.9, -1.9), r: 1.1, n: 7 },
    { c: v(-0.5, 1.0, -2.2), r: 1.2, n: 7 },
    { c: v(1.8, 1.3, -4.0), r: 1.5, n: 7 },
    { c: v(-7.4, 0.9, 2.4), r: 1.5, n: 6 },
    { c: v(2.2, 0.8, 1.2), r: 1.6, n: 7 },
  ]);
  scene.add(flies.mesh);
  parts.push(flies);

  // --- mist low on the water -----------------------------------------------------------------------------------------
  const mist = fogSheets(shared, L.rig.fx, [
    { x: -4.6, y: 0.16, z: -0.2, w: 6, d: 2.2, density: 0.07 },
    { x: 4.6, y: 0.24, z: -5.2, w: 8, d: 3.6, density: 0.08 },
    { x: -8.4, y: 0.14, z: 5.0, w: 2.6, d: 8, density: 0.08 },
  ]);
  mist.name = 'mist';
  scene.add(mist);

  // --- lights --------------------------------------------------------------------------------------------------------
  const halos = new Halos(shared, 16);
  halos.mesh.name = 'halos';
  scene.add(halos.mesh);
  const lamps = P.light(L.rig, halos, { shadows: 0 });
  const CAVE_SHADOW = 6;
  for (const l of lamps)
    if (l.castShadow) {
      l.shadow.camera.layers.set(CAVE_SHADOW);
      l.shadow.camera.far = 7;
    }
  for (const o of [cave.roof, propGroup, folk.group, ...folk.kegs]) o.traverse((m) => m.layers.enable(CAVE_SHADOW));
  sloop.light(L.rig, halos, { intensity: 0.35 });
  lightSignal(L.rig, halos, folk);
  parts.push({ update: (t) => halos.update(t) });

  // --- ripples: from the jolly boat as she's worked, and from the heron's feet --------------------------------------
  const rBoat = sea.ripples[0];
  const rBird = sea.ripples[1];
  parts.push({
    update: (t) => {
      const w = folk.boatWork(t);
      rBoat.set(JB.x + 0.3, JB.z + 0.2, t * 0.6, 0.25 + 0.75 * w);
      jolly.group.position.y = -0.012 * w;
      jolly.group.rotation.x = 0.012 * w;
      rBird.set(bird.group.position.x, bird.group.position.z, t * 0.4, 0.35);
    },
  });

  return {
    parts,
    pickables,
    view: { target: v(-1.2, 1.0, -2.2), azimuth: 0.4, polar: 0.74, distance: 30, minDistance: 3 },
    look: { ...L.look, exposure: 2.35, aperture: 0.055 },
    reflectionY: sea.y,
    hideInReflection: [sea.surface],
  };
}
