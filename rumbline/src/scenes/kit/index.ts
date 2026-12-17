import {
  THREE,
  Chickens,
  Crabs,
  Greenery,
  Gulls,
  Halos,
  Props,
  buildCoral,
  buildGround,
  buildPlinth,
  buildRocks,
  buildSea,
  buildShip,
  fbm2,
  goat,
  lightScene,
  parrot,
  smooth,
  type SceneBuild,
  type SceneContext,
  type Ship,
  type TimeOfDay,
  type Updatable,
} from '../../common';

/**
 * The Chandlery (#kit): the islands' kit laid out on one block, to check it by. A beach of props and creatures, a
 * garden of plants behind, and in the water the fleet as builder's models at half scale (or one ship at full scale).
 *   ?sky=sunrise|morning|noon|golden|sunset|night   the light (default golden)
 *   ?ship=sloop|brig|galleon|wreck|yard             one ship at full size in place of the fleet
 */
export async function build(ctx: SceneContext): Promise<SceneBuild> {
  const { scene, mats, shared } = ctx;
  const q = new URLSearchParams(location.search);
  const time = (q.get('sky') as TimeOfDay) || 'golden';
  const only = q.get('ship');
  const night = time === 'night' || time === 'sunset';
  const L = lightScene(ctx, time, { target: new THREE.Vector3(0, 0.5, 0), extent: 15 });
  const parts: Updatable[] = [{ update: (t) => L.rig.update(t) }];
  const pickables: THREE.Object3D[] = [];

  // --- the ground: a beach along the middle, a garden behind, a rocky knoll, a reef in the water --------------------
  const h = (x: number, z: number) => {
    const zs = -1.2 + Math.sin(x * 0.35) * 0.6;
    const d = z - zs;
    let y = d >= 0 ? 0.25 - d * 0.28 - smooth(2, 7, d) * 1.0 : 0.25 - d * 0.12 + smooth(-2, -6, d) * 0.9;
    y = Math.max(y, -2.3);
    // (each feature only raises the ground where it is, so take the max only inside it)
    const kn = Math.hypot(x + 7.6, z + 7.4);
    if (kn < 3.4) y = Math.max(y, 3.6 * (1 - smooth(0, 3.4, kn)) + fbm2(x * 0.9, z * 0.9, 3, 4) * 0.5 * (1 - smooth(2, 3.4, kn)));
    const rf = Math.hypot(x - 6.6, z - 6.4);
    if (rf < 2.6) y = Math.max(y, -2.3 + 2.0 * (1 - smooth(0.3, 2.6, rf)) + fbm2(x * 1.5, z * 1.5, 3, 8) * 0.25);
    return y + fbm2(x * 0.45, z * 0.45, 3, 2) * 0.14;
  };
  const ground = buildGround({ h, seaY: 0, grassFrom: 0.7, seagrass: 0.5 });
  scene.add(ground);
  pickables.push(ground);
  const sea = buildSea(shared, L.rig.fx, { y: 0, bed: h });
  scene.add(sea.group);
  const plinth = buildPlinth(mats, { title: 'THE CHANDLERY', sub: 'the islands kit · all original · scale 1:60', edge: h });
  scene.add(plinth.group);
  pickables.push(...plinth.pickables);

  // rocks: volcanic on the knoll, coral rock at the tide line, granite boulders; coral on the reef
  const rocks = buildRocks(
    [
      { x: -7.6, y: h(-7.6, -7.4) - 0.6, z: -7.4, r: 1.3, sy: 0.9, kind: 'volcanic' },
      { x: -6.2, y: h(-6.2, -8.2) - 0.3, z: -8.2, r: 0.9, kind: 'volcanic' },
      { x: -8.7, y: h(-8.7, -5.8) - 0.2, z: -5.8, r: 0.7, kind: 'volcanic' },
      { x: -9.2, y: -0.3, z: 0.4, r: 0.8, sy: 0.6, kind: 'coral' },
      { x: -8.1, y: -0.35, z: 1.1, r: 0.5, sy: 0.5, kind: 'coral' },
      { x: 9.1, y: h(9.1, -1.3) - 0.2, z: -1.3, r: 0.6, kind: 'granite' },
      { x: 8.6, y: h(8.6, -0.2) - 0.25, z: -0.2, r: 0.45, kind: 'granite' },
      { x: 5.9, y: -0.55, z: 5.9, r: 0.5, sy: 0.5, kind: 'coral' },
    ],
    0,
  );
  scene.add(rocks);
  pickables.push(rocks);
  const coralList: Parameters<typeof buildCoral>[0] = [];
  const kinds = ['brain', 'branch', 'fan', 'table', 'tube'] as const;
  for (let i = 0; i < 26; i++) {
    const a = i * 2.4;
    const rr = 0.6 + (i % 7) * 0.3;
    const x = 6.6 + Math.cos(a) * rr;
    const z = 6.4 + Math.sin(a) * rr;
    coralList.push({ x, y: h(x, z) - 0.03, z, kind: kinds[i % 5], s: 0.8 + (i % 3) * 0.3 });
  }
  const coral = buildCoral(coralList);
  coral.name = 'coral';
  scene.add(coral);

  // --- the garden: palms, bananas, sea-grape, shrubs, grass, a vine up a post -----------------------------------------
  const green = new Greenery(shared, [0.8, 0.5]);
  green.palm(-3, h(-3, -6.2), -6.2, { height: 6.5, lean: [1.0, 0.9] });
  green.palm(1.2, h(1.2, -7.8), -7.8, { height: 7.8, lean: [-0.6, 0.4] });
  green.palm(5.4, h(5.4, -5.6), -5.6, { height: 5.4, lean: [0.9, 1.4], dead: 4 });
  green.palm(8.6, h(8.6, -8.4), -8.4, { height: 6.8 });
  green.banana(-5.2, h(-5.2, -4.6), -4.6, { fruit: true });
  green.banana(7.6, h(7.6, -6.6), -6.6, { height: 2.7 });
  green.banana(-1.2, h(-1.2, -8.6), -8.6, { height: 2.0 });
  green.seaGrape(2.9, h(2.9, -3.9), -3.9, { size: 1.1 });
  green.seaGrape(-1.6, h(-1.6, -4.3), -4.3, { size: 0.9 });
  green.shrub(8.4, h(8.4, -4.0), -4.0, { size: 1.1, flowers: 0xd8203a });
  green.shrub(-8.6, h(-8.6, -3.2), -3.2, { size: 0.9, flowers: 0xf0c040, color: 0x3a6a22 });
  green.shrub(3.6, h(3.6, -8.8), -8.8, { size: 1.3, color: 0x4a6a1a });
  green.grassField({ x0: -10, x1: 10, z0: -10, z1: -2.6 }, 160, h, (x, z) => smooth(0.45, 0.8, h(x, z)) * (Math.hypot(x + 7.6, z + 7.4) > 2.6 ? 1 : 0.2));
  const post = new THREE.Vector3(-0.4, h(-0.4, -1.9), -1.9);
  green.vine([post.clone().add(new THREE.Vector3(0.1, 0, 0.05)), post.clone().add(new THREE.Vector3(0.06, 0.5, -0.05)), post.clone().add(new THREE.Vector3(-0.05, 1.0, 0.05)), post.clone().add(new THREE.Vector3(0.04, 1.4, 0.0))], { flowers: 0xe86aa0 });
  const greenery = green.build();
  scene.add(greenery);
  pickables.push(...green.pickables);

  // --- the beach: every prop -----------------------------------------------------------------------------------------
  const P = new Props(ctx);
  const at = (x: number, z: number) => h(x, z);
  const zA = -1.9;
  const zB = -3.3;
  P.torch(-9.0, at(-9.0, zA), zA, { lit: true });
  P.tarPot(-8.1, at(-8.1, zA), zA, { fire: true });
  P.cannon(-6.9, at(-6.9, zA), zA, { ry: 0.3 });
  P.shot(-5.7, at(-5.7, zA), zA + 0.2);
  P.cannon(-5.6, at(-5.6, zB), zB, { carriage: false, ry: 1.2 });
  P.anchor(-4.7, at(-4.7, zA), zA);
  P.anchor(-3.6, at(-3.6, zA + 0.2), zA + 0.2, { lying: true, ry: 0.4 });
  P.chest(-2.3, at(-2.3, zA), zA, { open: true, coins: true, ry: 0.15 });
  P.chest(-1.3, at(-1.3, zA - 0.5), zA - 0.5, { ry: -0.3, color: 0x3a4a5a });
  // a perch for the parrot, the vine's post
  P.spar(post.x, post.y - 0.1, post.z, { len: 1.6, r: 0.06, rz: Math.PI / 2 });
  P.spar(post.x - 0.25, post.y + 1.45, post.z, { len: 0.5, r: 0.025 });
  P.crate(0.6, at(0.6, zA), zA);
  P.lantern(0.6, at(0.6, zA) + 0.5, zA, { lit: true });
  P.barrel(1.6, at(1.6, zA), zA);
  P.barrel(2.2, at(2.2, zA - 0.3), zA - 0.3, { color: 0x6a4a30 });
  P.barrel(2.9, at(2.9, zA + 0.2), zA + 0.2, { lying: true, ry: 0.3 });
  P.keg(3.8, at(3.8, zA), zA);
  P.keg(4.2, at(4.2, zA + 0.15), zA + 0.15, { lying: true, ry: 1.2 });
  P.crate(5.0, at(5.0, zA), zA, { w: 0.8, h: 0.6, d: 0.6, ry: 0.1 });
  P.crate(5.0, at(5.0, zA) + 0.6, zA, { w: 0.6, h: 0.45, d: 0.5, ry: 0.4 });
  P.sack(6.0, at(6.0, zA), zA);
  P.sack(6.4, at(6.4, zA + 0.2), zA + 0.2, { ry: 1, color: 0xa08a62 });
  P.coil(7.2, at(7.2, zA), zA);
  P.bucket(8.0, at(8.0, zA), zA);
  P.bottle(8.4, at(8.4, zA + 0.1), zA + 0.1);
  P.bottle(8.55, at(8.55, zA - 0.1), zA - 0.1, { lying: true, ry: 0.7 });
  P.jug(8.4, at(8.4, zA - 0.35), zA - 0.35);
  P.torch(9.2, at(9.2, zA), zA, { lit: true });
  // row B: timber, oars, nets
  P.plank(-4.0, at(-4.0, zB), zB, { ry: 0.2 });
  P.plank(-4.0, at(-4.0, zB) + 0.05, zB + 0.3, { ry: 0.25, len: 2.0 });
  P.spar(-2.4, at(-2.4, zB), zB - 0.3, { len: 3.5, r: 0.12, ry: -0.15 });
  P.oar(-1.0, at(-1.0, zB) + 0.03, zB, { ry: 0.1 });
  P.oar(-1.0, at(-1.0, zB) + 0.06, zB + 0.25, { ry: -0.05 });
  const nA = new THREE.Vector3(2.3, at(2.3, zB) + 1.6, zB - 0.2);
  const nB = new THREE.Vector3(4.8, at(4.8, zB) + 1.6, zB - 0.4);
  P.spar(nA.x, nA.y - 1.7, nA.z, { len: 1.8, r: 0.05, rz: Math.PI / 2 });
  P.spar(nB.x, nB.y - 1.7, nB.z, { len: 1.8, r: 0.05, rz: Math.PI / 2 });
  P.hangNet(nA, nB, 1.2, 0.3);
  P.netPile(6.3, at(6.3, zB), zB);
  P.spar(7.8, at(7.8, zB) - 0.1, zB, { len: 2.2, r: 0.05, rz: Math.PI / 2 });
  P.spar(7.8, at(7.8, zB) + 2.0, zB, { len: 0.6, r: 0.03 });
  P.lantern(8.3, at(7.8, zB) + 1.55, zB, { lit: true, hang: true });
  P.ropeLine([new THREE.Vector3(-9.6, at(-9.6, -0.4) + 0.1, -0.4), new THREE.Vector3(-7.4, at(-7.4, -0.6) + 0.05, -0.6), new THREE.Vector3(-6.8, -0.3, 0.6)], { r: 0.03 });
  const propGroup = P.build();
  scene.add(propGroup);
  pickables.push(...P.pickables);

  // --- creatures -------------------------------------------------------------------------------------------------------
  const pq = parrot({ colours: 'scarlet' });
  pq.group.position.set(post.x - 0.35, post.y + 1.5, post.z);
  pq.group.rotation.y = 0.6;
  scene.add(pq.group);
  const gt = goat({});
  gt.group.position.set(4.4, h(4.4, -5.0), -5.0);
  gt.group.rotation.y = 2.2;
  scene.add(gt.group);
  const hens = new Chickens(5, { x: -6.0, z: -4.6, r: 1.4 }, h);
  scene.add(hens.group);
  const crabSpots = [-6, -3.5, 0.5, 2.5, 5.5, 7.5].map((x, i) => ({ x, z: -1.2 + Math.sin(x * 0.35) * 0.6 + 0.3 + (i % 2) * 0.3 }));
  const crabs = new Crabs(crabSpots, h);
  scene.add(crabs.mesh);
  const gulls = new Gulls(6, { center: new THREE.Vector3(0, 0, 2), radius: 7, height: 7 });
  gulls.perch(new THREE.Vector3(7.8, at(7.8, zB) + 2.05, zB), 1.2);
  gulls.perch(new THREE.Vector3(-7.6, h(-7.6, -7.4) + 0.62, -7.4), -0.5);
  parts.push(pq, gt, hens, crabs, gulls);

  // --- ships -----------------------------------------------------------------------------------------------------------
  const ships: Ship[] = [];
  const place = (s: Ship, x: number, y: number, z: number, ry: number, scale = 1) => {
    s.group.position.set(x, y, z);
    s.group.rotation.y = ry;
    s.group.scale.setScalar(scale);
    scene.add(s.group);
    ships.push(s);
    pickables.push(...s.pickables);
  };
  const lit = night;
  if (!only) {
    place(buildShip(ctx, { kind: 'galleon', name: 'Saint Ortolan', lit, ensign: 'house', pennant: true }), -3.6, 0, 8.3, 0.08, 0.42);
    place(buildShip(ctx, { kind: 'brig', name: 'Merry Quandary', sails: 'set', pennant: true, lit }), -2.6, 0, 5.2, -0.05, 0.45);
    const wreck = buildShip(ctx, { kind: 'brig', name: 'Gilded Gull', wreck: true, heel: 0.42, flag: 'pirate' });
    place(wreck, 6.6, -0.95 * 0.45, 6.6, -0.7, 0.45);
    wreck.body.rotation.z = 0.06;
    place(buildShip(ctx, { kind: 'sloop', name: 'Sixpenny', hull: 0x2a4a5a, stripe: 0xd8c070, lit }), 3.2, 0, 2.6, 0.12, 0.55);
    ships[1].group.updateMatrixWorld(true);
    gulls.perch(ships[1].body.localToWorld(ships[1].mastheads[0].clone().add(new THREE.Vector3(0, 0.25, 0))), 0.3);
  } else {
    const k = only === 'wreck' ? 'brig' : only === 'yard' ? 'sloop' : (only as 'sloop' | 'brig' | 'galleon');
    const s = buildShip(ctx, { kind: k, name: 'Merry Quandary', sails: only === 'brig' ? 'set' : 'furled', wreck: only === 'wreck', planked: only === 'yard' ? 0.6 : 1, lit, pennant: true, ensign: 'house', heel: only === 'wreck' ? 0.35 : 0 });
    place(s, 0, only === 'wreck' ? -0.6 : 0, 5.2, 0.05, only === 'galleon' ? 0.85 : 1);
  }
  // boats at true scale: the jolly boat afloat at the water's edge, a canoe drawn up on the sand
  const jb = buildShip(ctx, { kind: 'jolly', oars: 'shipped' });
  place(jb, -1.2, 0, 0.9, 0.35);
  const cn = buildShip(ctx, { kind: 'canoe' });
  place(cn, 6.2, h(6.2, -0.7) + 0.2, -0.7, -0.2);
  for (const s of ships) parts.push(s);
  scene.add(gulls.build());
  // names, for the cost table (window.__animas.scene.children)
  ground.name = 'ground';
  sea.group.name = 'sea';
  plinth.group.name = 'plinth';
  rocks.name = 'rocks';
  greenery.name = 'greenery';
  propGroup.name = 'props';
  pq.group.name = 'parrot';
  gt.group.name = 'goat';
  hens.group.name = 'chickens';
  crabs.mesh.name = 'crabs';
  gulls.group.name = 'gulls';
  ships.forEach((s, i) => (s.group.name = `ship:${s.kind}${i}`));

  // --- the lights ------------------------------------------------------------------------------------------------------
  const halos = new Halos(shared, 24);
  scene.add(halos.mesh);
  P.light(L.rig, halos, { shadows: night ? 2 : 0 });
  if (lit) for (const s of ships) if (s.kind !== 'jolly' && s.kind !== 'canoe') s.light(L.rig, halos, { intensity: 0.5 });
  parts.push({ update: (t) => halos.update(t) });

  return {
    parts,
    pickables,
    view: { target: new THREE.Vector3(0, 0.6, 0.5), azimuth: 0.35, polar: 0.98, distance: 40 },
    look: L.look,
    reflectionY: 0,
    hideInReflection: [sea.surface],
  };
}
