import {
  THREE,
  Crabs,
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
  goat,
  lightScene,
  parrot,
  smooth,
  type SceneBuild,
  type SceneContext,
  type Updatable,
} from '../../common';
import { buildBoats } from './boats';
import { buildFolk } from './folk';
import { BELL, DECK, FLOOR, HUT_A, HUT_B, ISLET, REEF, h } from './layout';
import { buildTavern } from './tavern';

/**
 * The Barnacle & Bell (#stilts): a tavern on stilts over a turquoise lagoon in the golden late afternoon. Drinkers at
 * the tables on the front deck, a fiddler by the bell, the landlady sweeping, a man fishing off the side, a child
 * jumping off the net-maker's hut and climbing back up, the cook at the cookshack hearth, a market raft alongside,
 * a jolly boat rowing in, children paddling a canoe, a sloop at anchor behind, and a palm islet to the west.
 */
export async function build(ctx: SceneContext): Promise<SceneBuild> {
  const { scene, mats, shared } = ctx;
  const L = lightScene(ctx, 'golden', { target: new THREE.Vector3(0.5, 1.2, -1.2), extent: 13.5 });
  const parts: Updatable[] = [{ update: (t) => L.rig.update(t) }];
  const pickables: THREE.Object3D[] = [];

  // --- the lagoon, the islet, the plinth --------------------------------------------------------------------------------
  const ground = buildGround({ h, seaY: 0, grassFrom: 0.62, seagrass: 0.6 });
  scene.add(ground);
  pickables.push(ground);
  const sea = buildSea(shared, L.rig.fx, {
    y: 0,
    bed: h,
    shallow: [0.16, 0.47, 0.42],
    deep: [0.02, 0.17, 0.3],
    deepAt: 1.6,
    absorb: [0.4, 0.13, 0.1],
    surf: 0.2,
    caustics: 0.9,
    swell: 0.05,
    chop: 1.2,
  });
  scene.add(sea.group);
  const plinth = buildPlinth(mats, { title: 'THE BARNACLE & BELL', sub: 'a tavern on stilts over the lagoon · late afternoon', edge: h });
  scene.add(plinth.group);
  pickables.push(...plinth.pickables);

  // --- the tavern --------------------------------------------------------------------------------------------------------
  const tavern = buildTavern(ctx);
  scene.add(tavern.group);
  pickables.push(...tavern.pickables);
  parts.push(tavern);

  // --- rocks and coral ---------------------------------------------------------------------------------------------------
  const rk = (x: number, z: number, r: number, kind: 'volcanic' | 'coral' | 'granite', sy = 0.7, sink = 0.35) => ({ x, y: h(x, z) - r * sink, z, r, sy, kind, ry: x * 1.7 + z });
  const rocks = buildRocks(
    [
      rk(-9.3, -7.6, 0.9, 'volcanic'),
      rk(-8.6, -8.7, 0.6, 'volcanic', 0.8),
      rk(-4.6, -8.3, 0.55, 'coral', 0.5),
      rk(-5.2, -4.4, 0.45, 'coral', 0.5),
      rk(-9.5, -4.6, 0.5, 'coral', 0.6),
      rk(REEF.x - 1.3, REEF.z + 0.4, 0.55, 'coral', 0.5, 0.45),
      rk(REEF.x + 1.1, REEF.z - 0.6, 0.45, 'coral', 0.5, 0.45),
      rk(REEF.x + 0.4, REEF.z + 1.4, 0.4, 'coral', 0.5, 0.45),
      rk(9.2, -8.8, 0.7, 'granite', 0.6, 0.5),
    ],
    0,
  );
  scene.add(rocks);
  pickables.push(rocks);
  const coralList: Parameters<typeof buildCoral>[0] = [];
  const kinds = ['brain', 'branch', 'fan', 'table', 'tube'] as const;
  for (let i = 0; i < 34; i++) {
    const a = i * 2.39996;
    const rr = 0.35 + Math.sqrt(i / 34) * 2.3;
    const x = REEF.x + Math.cos(a) * rr;
    const z = REEF.z + Math.sin(a) * rr * 0.85;
    if (h(x, z) > -0.12) continue;
    coralList.push({ x, y: h(x, z) - 0.03, z, kind: kinds[(i * 3) % 5], s: 0.7 + (i % 4) * 0.22, ry: i });
  }
  const coral = buildCoral(coralList);
  scene.add(coral);

  // --- the islet: palms, sea-grape, scrub, grass ------------------------------------------------------------------------
  const green = new Greenery(shared, [0.9, 0.45]);
  const at = (x: number, z: number) => h(x, z);
  green.palm(ISLET.x + 0.6, at(ISLET.x + 0.6, ISLET.z + 0.4), ISLET.z + 0.4, { height: 7.2, lean: [1.1, 0.8], seed: 3 });
  green.palm(ISLET.x - 1.2, at(ISLET.x - 1.2, ISLET.z - 0.5), ISLET.z - 0.5, { height: 6.0, lean: [-0.6, 0.9], seed: 5 });
  green.palm(ISLET.x + 2.1, at(ISLET.x + 2.1, ISLET.z - 1.3), ISLET.z - 1.3, { height: 5.2, lean: [1.4, -0.3], seed: 8, coconuts: true });
  green.palm(ISLET.x - 0.2, at(ISLET.x - 0.2, ISLET.z - 1.9), ISLET.z - 1.9, { height: 8.0, lean: [0.3, -0.6], seed: 11, dead: 3 });
  green.palm(-9.1, at(-9.1, -2.9), -2.9, { height: 4.6, lean: [1.6, 0.7], seed: 13 });
  green.banana(ISLET.x - 1.9, at(ISLET.x - 1.9, ISLET.z + 0.6), ISLET.z + 0.6, { height: 2.4, fruit: true });
  green.seaGrape(ISLET.x + 1.3, at(ISLET.x + 1.3, ISLET.z + 1.0), ISLET.z + 1.0, { size: 1.0 });
  green.seaGrape(ISLET.x - 2.6, at(ISLET.x - 2.6, ISLET.z - 1.0), ISLET.z - 1.0, { size: 0.8 });
  green.shrub(ISLET.x + 0.2, at(ISLET.x + 0.2, ISLET.z - 0.6), ISLET.z - 0.6, { size: 1.0, flowers: 0xe0503a });
  green.shrub(ISLET.x - 1.0, at(ISLET.x - 1.0, ISLET.z + 1.4), ISLET.z + 1.4, { size: 0.7, color: 0x4a6a22 });
  green.grassField({ x0: -10, x1: -3.6, z0: -10, z1: -3.4 }, 120, h, (x, z) => smooth(0.5, 0.72, h(x, z)));
  const greenery = green.build();
  scene.add(greenery);
  pickables.push(...green.pickables);

  // --- props: barrels and crates on the back deck, nets and pots at the net-maker's, a canoe drawn up on the islet -------
  const P = new Props(ctx, 5);
  const F = FLOOR;
  // the back deck: the tavern's stores
  P.barrel(-0.6, F, -4.95, { s: 0.72 })
    .barrel(-0.05, F, -4.95, { s: 0.72, color: 0x6a4a30 })
    .barrel(0.5, F, -4.92, { s: 0.72 })
    .barrel(-0.3, F + 0.66, -4.95, { s: 0.72, lying: true, ry: 0.05 })
    .crate(1.4, F, -4.9, { w: 0.7, h: 0.5, d: 0.5 })
    .crate(1.45, F + 0.5, -4.9, { w: 0.5, h: 0.4, d: 0.42, ry: 0.3 })
    .keg(2.2, F, -4.95)
    .keg(2.55, F, -4.9, { ry: 1 })
    .sack(3.2, F, -4.85)
    .sack(3.55, F, -4.95, { ry: 1.2, color: 0xa08a62 })
    .coil(4.6, F, -4.6);
  // the west deck: a cask on its end and a coil
  P.barrel(-3.0, F, -4.7, { s: 0.7 }).coil(-2.9, F, -1.6, { r: 0.2 });
  // the front deck: a lantern on the long table, bottles and a jug on the tables, a bucket by the ladder
  P.lantern(3.2, F + 0.78, 0.35, { lit: true, s: 0.7, intensity: 1.2 })
    .bottle(-2.25, F + 0.78, -0.2)
    .bottle(-2.45, F + 0.78, 0.0, { color: 0x3a5a2a })
    .jug(-0.3, F + 0.78, 0.15)
    .bottle(4.1, F + 0.78, 0.4, { color: 0x6a3a14 })
    .bucket(2.5, F, 1.35)
    .barrel(5.1, F, -0.75, { s: 0.75 })
    .barrel(5.15, F, -0.15, { s: 0.75, color: 0x6a4a30 });
  // the net-maker's: nets drying between poles, a net pile, pots, floats
  const nA = new THREE.Vector3(HUT_A.x0 + 0.15, F + 1.9, HUT_A.z0 + 0.1);
  const nB = new THREE.Vector3(HUT_A.x1 - 0.1, F + 1.9, HUT_A.z0 + 0.1);
  P.spar(nA.x, F - 0.05, nA.z, { len: 2.05, r: 0.045, rz: Math.PI / 2 });
  P.spar(nB.x, F - 0.05, nB.z, { len: 2.05, r: 0.045, rz: Math.PI / 2 });
  P.hangNet(nA, nB, 1.3, 0.35);
  P.netPile(7.6, F, -1.5, { s: 0.9 }).netPile(9.15, F, -3.2, { s: 0.7, color: 0x8a6a4a });
  P.bucket(8.0, F, -1.3, { s: 0.8 });
  // the cookshack: a sack of meal, a coil, fish on a line
  P.sack(-7.2, F, 2.85, { color: 0xb09a72 }).bucket(-5.7, F, 2.75);
  // the islet: a dugout canoe drawn up, a lobster pot, an oar
  P.oar(ISLET.x + 2.2, at(ISLET.x + 2.2, ISLET.z + 2.2) + 0.03, ISLET.z + 2.2, { ry: 0.6 });
  const propGroup = P.build();
  scene.add(propGroup);
  pickables.push(...P.pickables);

  // --- boats, folk ----------------------------------------------------------------------------------------------------------
  const boats = buildBoats(ctx, sea, tavern.spots);
  scene.add(boats.group);
  pickables.push(...boats.pickables);
  parts.push(boats);
  const folk = buildFolk(ctx, tavern.spots, sea);
  scene.add(folk.group);
  pickables.push(...folk.pickables);
  parts.push(folk);

  // --- creatures: the bell parrot, gulls on the pilings and wheeling over, crabs on the islet, a goat --------------------------
  const pq = parrot({ colours: 'green' });
  pq.group.position.copy(tavern.spots.bellPerch);
  pq.group.rotation.y = 0.5;
  scene.add(pq.group);
  const gulls = new Gulls(5, { center: new THREE.Vector3(0.5, 0, -1), radius: 7.5, height: 8.5, seed: 4 });
  gulls.perch(new THREE.Vector3(DECK.x1 - 0.05, F + 0.99, DECK.z0 + 0.02), 2.2);
  gulls.perch(new THREE.Vector3(HUT_A.x1, F + 0.99, HUT_A.z0 + 0.02), -0.4);
  gulls.perch(new THREE.Vector3(HUT_B.x0, F + 0.99, HUT_B.z0 + 0.02), 1.2);
  gulls.perch(new THREE.Vector3(BELL.x - 0.72, F + 2.26, BELL.z), 0.2);
  scene.add(gulls.build());
  const crabs = new Crabs(
    [
      { x: ISLET.x + 2.6, z: ISLET.z + 1.6 },
      { x: ISLET.x + 1.6, z: ISLET.z + 2.3 },
      { x: ISLET.x - 2.9, z: ISLET.z + 1.4 },
      { x: -9.3, z: -1.6 },
    ],
    h,
  );
  scene.add(crabs.mesh);
  const gt = goat({});
  gt.group.position.set(ISLET.x - 0.9, at(ISLET.x - 0.9, ISLET.z + 0.2), ISLET.z + 0.2);
  gt.group.rotation.y = 0.9;
  scene.add(gt.group);
  parts.push(pq, gulls, crabs, gt);

  // --- smoke from the cookshack, lights ----------------------------------------------------------------------------------
  const smoke = new Smoke(shared, L.rig.fx, 60, new THREE.Vector3(0.22, 0, 0.12));
  smoke.add({ at: tavern.chimney, rate: 2.2, size: 0.16, life: 6, alpha: 0.3, rise: 0.4 });
  smoke.add({ at: tavern.hearth, rate: 1.6, size: 0.12, life: 4, alpha: 0.22, rise: 0.35, color: [0.95, 0.95, 0.98] });
  smoke.add({ at: () => folk.pipe(), rate: 0.6, size: 0.03, life: 3, alpha: 0.22, rise: 0.18, color: [0.9, 0.92, 0.96] });
  // spray where the child goes in
  smoke.add({ at: () => folk.splash(), rate: 40, size: 0.09, life: 0.7, alpha: 0.45, rise: 1.1, grow: 1.6, color: [1, 1, 1] });
  scene.add(smoke.mesh);
  parts.push({ update: (t, dt) => smoke.update(t, dt) });
  const halos = new Halos(shared, 24);
  scene.add(halos.mesh);
  tavern.light(L.rig, halos);
  P.light(L.rig, halos, { shadows: 0, intensity: 0.6 });
  parts.push({ update: (t) => halos.update(t) });

  // names, for the cost table
  ground.name = 'ground';
  sea.group.name = 'sea';
  plinth.group.name = 'plinth';
  tavern.group.name = 'tavern';
  rocks.name = 'rocks';
  coral.name = 'coral';
  greenery.name = 'greenery';
  propGroup.name = 'props';
  boats.group.name = 'boats';
  folk.group.name = 'folk';

  return {
    parts,
    pickables,
    view: { target: new THREE.Vector3(0.4, 1.5, -0.4), azimuth: 0.38, polar: 1.02, distance: 35 },
    // a warmer, later light than the kit's golden hour: honeyed highlights over a deepening lagoon
    look: { ...L.look, exposure: (L.look.exposure ?? 1) * 1.26, highlightTint: [1.1, 0.98, 0.84], highlightAmount: 0.5, saturation: 1.2 },
    reflectionY: 0,
    hideInReflection: [sea.surface, boats.sloop.group],
  };
}
