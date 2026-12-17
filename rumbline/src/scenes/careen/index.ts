import {
  THREE,
  Crabs,
  Gulls,
  Halos,
  buildCoral,
  buildGround,
  buildPlinth,
  buildRocks,
  buildSea,
  lightScene,
  type SceneBuild,
  type SceneContext,
  type Updatable,
} from '../../common';
import { buildBrig } from './brig';
import { buildCamp } from './camp';
import { SCRAPERS, buildCrew } from './crew';
import { buildFouling } from './fouling';
import { buildGreen } from './green';
import { COVE, POINT, SEA_Y, h } from './terrain';

/**
 * Careen Cove (#careen): a brig hauled down on her side in a horseshoe cove inside the reef, on a clear morning,
 * her weedy bottom turned to the sun while the crew scrape and tar it. Heaving tackles run from her mastheads to
 * the palms on the berm; her guns, stores and the cook's fire are set up on the beach under a sail-cloth awning;
 * a lookout keeps watch from the rocky point.
 */
export async function build(ctx: SceneContext): Promise<SceneBuild> {
  const { scene, mats, shared } = ctx;
  const L = lightScene(ctx, 'morning', { target: new THREE.Vector3(-0.5, 1.5, -0.5), extent: 15 });
  const parts: Updatable[] = [{ update: (t) => L.rig.update(t) }];
  const pickables: THREE.Object3D[] = [];

  // --- ground, sea and the block ------------------------------------------------------------------------------------
  const ground = buildGround({ h, seaY: SEA_Y, grassFrom: 0.85, seagrass: 0.35, rockSlope: 1.0 });
  scene.add(ground);
  pickables.push(ground);
  const sea = buildSea(shared, L.rig.fx, { y: SEA_Y, bed: h, surf: 0.85, shallow: [0.12, 0.7, 0.64], deepAt: 2.2 });
  scene.add(sea.group);
  const plinth = buildPlinth(mats, { title: 'CAREEN COVE', sub: 'a brig hauled over to scrape her hull', edge: h });
  scene.add(plinth.group);
  pickables.push(...plinth.pickables);

  // the rocky point, boulders at the ends of the beach, coral rock on the reef
  const rocks = buildRocks(
    [
      { x: POINT.x, y: h(POINT.x, POINT.z) - 0.9, z: POINT.z, r: 1.6, sy: 0.85, kind: 'volcanic', seed: 3 },
      { x: POINT.x - 1.3, y: h(POINT.x - 1.3, POINT.z + 0.6) - 0.4, z: POINT.z + 0.6, r: 0.9, kind: 'volcanic', seed: 4 },
      { x: POINT.x + 1.2, y: h(POINT.x + 1.2, POINT.z - 1.0) - 0.3, z: POINT.z - 1.0, r: 0.8, kind: 'volcanic', seed: 5 },
      { x: POINT.x - 0.6, y: -0.25, z: POINT.z + 2.0, r: 0.7, sy: 0.6, kind: 'volcanic', seed: 6 },
      { x: POINT.x - 2.2, y: -0.3, z: POINT.z + 1.2, r: 0.5, sy: 0.6, kind: 'coral', seed: 7 },
      { x: -9.0, y: h(-9.0, 6.0) - 0.3, z: 6.0, r: 0.8, kind: 'granite', seed: 8 },
      { x: -8.6, y: h(-8.6, 7.3) - 0.3, z: 7.3, r: 0.55, kind: 'granite', seed: 9 },
      { x: 1.6, y: -0.32, z: 9.0, r: 0.55, sy: 0.5, kind: 'coral', seed: 10 },
      { x: -5.6, y: -0.3, z: 8.8, r: 0.6, sy: 0.5, kind: 'coral', seed: 11 },
      { x: 4.2, y: -0.32, z: 8.7, r: 0.45, sy: 0.5, kind: 'coral', seed: 12 },
    ],
    SEA_Y,
  );
  scene.add(rocks);
  pickables.push(rocks);
  const coral: Parameters<typeof buildCoral>[0] = [];
  const kinds = ['brain', 'branch', 'fan', 'table', 'tube'] as const;
  const MUTED = [0xc0987a, 0xa87468, 0x8a946a, 0xd0c09a, 0x9a6a5e, 0xb8a070];
  for (let i = 0; i < 34; i++) {
    const x = -8 + ((i * 7.31) % 16);
    const z = 8.2 + ((i * 3.7) % 1.5);
    if (Math.abs(x + 1.4) < 0.7) continue;
    coral.push({ x, y: h(x, z) - 0.04, z, kind: kinds[i % 5], s: 0.7 + (i % 4) * 0.2, ry: i, color: MUTED[i % MUTED.length] });
  }
  const reef = buildCoral(coral, 17);
  scene.add(reef);

  // --- the brig, hauled down, and her tackles to the shore ------------------------------------------------------------
  const brig = buildBrig(ctx, L.rig);
  scene.add(brig.group);
  pickables.push(...brig.pickables);
  parts.push(brig);
  // --- palms and green on the berm --------------------------------------------------------------------------------------
  const green = buildGreen(shared, brig.anchors);
  scene.add(green.group);
  pickables.push(...green.pickables);

  // --- the camp on the beach -------------------------------------------------------------------------------------------
  const halos = new Halos(shared, 16);
  scene.add(halos.mesh);
  const camp = buildCamp(ctx, L.rig, halos, brig);
  scene.add(camp.group);
  pickables.push(...camp.pickables);
  parts.push(camp);
  // her bottom: foul aft, scraped forward, wet tar where the tarrers work (and patches cleared round each scraper)
  const pot = camp.spots.tarPot;
  scene.add(
    buildFouling(brig, {
      foulTo: -0.7,
      tar: [
        { x: pot.x - 2.1, y: 0.9, r: 0.95 },
        { x: pot.x - 1.5, y: 1.2, r: 0.7 },
      ],
      clean: SCRAPERS.map((s) => ({ x: s.x + 0.4, y: (s.lo + s.hi) / 2, r: 0.85 })),
    }),
  );

  // --- the crew ----------------------------------------------------------------------------------------------------------
  const crew = buildCrew(ctx, brig, camp);
  scene.add(crew.group);
  pickables.push(...crew.pickables);
  parts.push(crew);

  // --- creatures: crabs on the wet sand, gulls wheeling and on the mastheads --------------------------------------------
  const crabSpots: { x: number; z: number }[] = [];
  for (let i = 0; i < 9; i++) {
    const a = 0.35 + i * 0.27;
    const k = 1.03 + (i % 3) * 0.03;
    crabSpots.push({ x: COVE.x + Math.cos(a) * COVE.rx * k, z: COVE.z - Math.sin(a) * COVE.rz * k });
  }
  const crabs = new Crabs(crabSpots.filter((p) => p.x > 0.5), h, { seed: 5 });
  scene.add(crabs.mesh);
  const gulls = new Gulls(5, { center: new THREE.Vector3(-1, 0, 1), radius: 8, height: 12, seed: 3 });
  for (const p of brig.perches) gulls.perch(p, 1.2);
  gulls.perch(new THREE.Vector3(POINT.x + 0.9, h(POINT.x + 0.9, POINT.z + 0.4) + 0.05, POINT.z + 0.4), -0.8);
  scene.add(gulls.build());
  parts.push(crabs, gulls, { update: (t) => halos.update(t) });

  return {
    parts,
    pickables,
    view: { target: new THREE.Vector3(-1.0, 1.4, 2.2), azimuth: 0.36, polar: 0.98, distance: 42 },
    look: { ...L.look, exposure: (L.look.exposure ?? 0.72) * 1.2 },
    reflectionY: sea.y,
    hideInReflection: [sea.surface],
  };
}
