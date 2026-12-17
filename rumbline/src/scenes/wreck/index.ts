import {
  THREE,
  B,
  Batch,
  Crabs,
  Greenery,
  Gulls,
  Halos,
  M,
  Props,
  Smoke,
  aimAlong,
  buildCoral,
  buildGround,
  buildPlinth,
  buildRocks,
  buildSea,
  buildShip,
  fbm2,
  fisher,
  fogSheets,
  keepUpright,
  lightScene,
  parrot,
  pirateCaptain,
  pose,
  reach,
  smooth,
  tavernFolk,
  townsfolk,
  type CoralSpec,
  type RockSpec,
  type SceneBuild,
  type SceneContext,
  type Ship,
  type Style,
  type Updatable,
} from '../../common';
import { buildCamp } from './camp';
import { gildedGull } from './figurehead';
import { buildFlat, buildSurf, flatTop } from './flat';
import { buildSalvage } from './salvage';
import { CAY, FLAT, POOLS, SEA_Y, h, reefZ } from './terrain';

/**
 * The Gilded Gull (#wreck): salvage on the reef at sunrise. A small galleon lies broken on the coral, listing into
 * the lagoon at low tide with her holed side to us, her gilded gull still spreading its wings under the stump of
 * the bowsprit. The salvagers have rigged a yard as a derrick and are swinging a chest up out of the clear water
 * into their boat; on the sandbar cay behind, their camp: a lean-to of old sailcloth, the fire and the coffee pot,
 * and what the reef has given back laid out on a tarpaulin. Tide pools with crabs, coral and seagrass under the
 * shallows, the surf breaking white along the outer reef, gulls, and the mist not yet burned off the water.
 */

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);

function find(make: (seed: number) => Style, test: (s: Style) => boolean, start = 1): Style {
  for (let s = start; s < start + 5000; s++) {
    const st = make(s);
    if (test(st)) return st;
  }
  return make(start);
}

/** A small seeded random. */
function rnd(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 100000) / 100000;
  };
}

/**
 * Her back is broken: bend everything aboard her by lift(x) (in her own units), so her ends stand up from the
 * break and her sheer runs in a V; and teach her deck, beam and mastheads the same.
 */
function breakHerBack(ship: Ship, lift: (x: number) => number): void {
  ship.body.updateMatrixWorld(true);
  const inv = ship.body.matrixWorld.clone().invert();
  const done = new Set<THREE.BufferGeometry>();
  const p = V();
  ship.body.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !m.geometry || done.has(m.geometry)) return;
    done.add(m.geometry);
    const toBody = inv.clone().multiply(m.matrixWorld);
    const back = toBody.clone().invert();
    const pos = m.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i).applyMatrix4(toBody);
      p.y += lift(p.x);
      p.applyMatrix4(back);
      pos.setXYZ(i, p.x, p.y, p.z);
    }
    pos.needsUpdate = true;
    m.geometry.computeBoundingBox();
    m.geometry.computeBoundingSphere();
  });
  const deckY = ship.deckY;
  const halfBeam = ship.halfBeam;
  ship.deckY = (x) => deckY(x) + lift(x);
  ship.halfBeam = (x, y) => halfBeam(x, y - lift(x));
  for (const q of [...ship.mastheads, ...ship.lanterns]) q.y += lift(q.x);
}

export async function build(ctx: SceneContext): Promise<SceneBuild> {
  const { scene, mats, shared } = ctx;
  const L = lightScene(ctx, 'sunrise', { target: V(-0.5, 0.4, 0.5), extent: 14, dir: V(0.8, 0.3, 0.52).normalize(), intensity: 1.1 });
  const parts: Updatable[] = [{ update: (t) => L.rig.update(t) }];
  const pickables: THREE.Object3D[] = [];
  const r = rnd(1717);

  // --- the ground, the sea, the plinth --------------------------------------------------------------------------------
  const cayMask = (x: number, z: number) => smooth(0.38, 0.5, h(x, z));
  const ground = buildGround({ h, seaY: SEA_Y, grassFrom: 0.58, seagrass: 0.85, rockSlope: 1.6, grassMask: (x, z) => cayMask(x, z) * 0.6 });
  ground.name = 'ground';
  scene.add(ground);
  pickables.push(ground);
  const sea = buildSea(shared, L.rig.fx, { y: SEA_Y, bed: h, surf: 1.0, caustics: 1.15, swell: 0.03, chop: 1.15, deepAt: 2.3, absorb: [0.8, 0.2, 0.13], shallow: [0.08, 0.55, 0.55], deep: [0.015, 0.12, 0.36] });
  sea.group.name = 'sea';
  {
    // Work around the kit's shore foam: its wash edge can dip below zero where the swell's phase and the noise both run
    // low, and smoothstep(0.4·edge, edge, depth) with edge < 0 turns the whole surface white there (scattered "flakes"
    // of foam drifting over deep water). Keep the edge positive.
    const m = sea.surface.material as THREE.ShaderMaterial;
    const bad = 'float edge = 0.02 + 0.03 * n2 + 0.025 * sin(uTime * 0.7 + n1 * 4.0);';
    if (m.fragmentShader.includes(bad)) m.fragmentShader = m.fragmentShader.replace(bad, bad.replace('float edge = ', 'float edge = max(0.006, ').replace(';', ');'));
  }
  scene.add(sea.group);
  const plinth = buildPlinth(mats, { title: 'THE GILDED GULL', sub: 'salvage on the reef at sunrise', edge: h });
  plinth.group.name = 'plinth';
  scene.add(plinth.group);
  pickables.push(...plinth.pickables);

  // --- rock: coral heads breaking the surface along the crest, the reef flat's slabs, rims round the pools -----------
  const rockList: RockSpec[] = [];
  for (let x = -9.5; x < 9.6; x += 0.9 + r() * 0.8) {
    const z = reefZ(x) + (r() - 0.5) * 0.9;
    const big = r() < 0.3;
    rockList.push({ x, y: -0.12 - r() * 0.08, z, r: big ? 0.32 + r() * 0.12 : 0.16 + r() * 0.12, sy: 0.38, ry: r() * 6, kind: r() < 0.5 ? 'granite' : 'coral', seed: 100 + rockList.length });
  }
  // the reef flat: a shelf of old coral with tide pools in it, a few loose boulders on it
  const shelf = buildFlat();
  scene.add(shelf);
  pickables.push(shelf);
  for (let i = 0; i < 7; i++) {
    const a = i * 2.39 + 0.4;
    const rr = 0.35 + (i % 4) * 0.42;
    const x = FLAT.x + Math.cos(a) * rr * 1.6;
    const z = FLAT.z + Math.sin(a) * rr * 0.95;
    if (POOLS.some((p) => Math.hypot(x - p.x, z - p.z) < p.r + 0.2)) continue;
    const rad = 0.14 + r() * 0.16;
    rockList.push({ x, y: flatTop(x, z) + rad * 0.1, z, r: rad, sy: 0.6, ry: r() * 6, kind: i % 3 ? 'coral' : 'granite', seed: 300 + i });
  }
  /** The ground or the shelf, whichever is higher, at x, z: the crabs climb over it. */
  const onRock = (x: number, z: number) => Math.max(h(x, z), flatTop(x, z));
  // ballast stones spilled from her hold, on the lagoon floor
  for (let i = 0; i < 10; i++) {
    const x = -4.6 + r() * 3.2;
    const z = 0.2 + r() * 1.9;
    rockList.push({ x, y: h(x, z) - 0.02, z, r: 0.09 + r() * 0.07, sy: 0.7, ry: r() * 6, kind: 'volcanic', seed: 400 + i });
  }
  // a few dark stones on the cay's beach and a lump of the old reef showing through the sand
  rockList.push({ x: 1.6, y: h(1.6, 3.1) - 0.05, z: 3.1, r: 0.3, sy: 0.5, kind: 'coral', seed: 201 });
  rockList.push({ x: 8.1, y: h(8.1, 3.6) - 0.08, z: 3.6, r: 0.36, sy: 0.5, kind: 'granite', seed: 202 });
  const rocks = buildRocks(rockList, SEA_Y);
  rocks.name = 'rocks';
  scene.add(rocks);
  pickables.push(rocks);

  // --- coral: heads along the inside of the reef, round the wreck, in the pools ---------------------------------------
  const kinds = ['brain', 'branch', 'brain', 'tube', 'branch', 'fan', 'brain', 'table'] as const;
  // muted, as they look through a foot of water at dawn
  const hues = [0xb87868, 0x8a7090, 0xb89060, 0xa8a070, 0x7a9068, 0xc0907a, 0x9a8a9a];
  const coralList: CoralSpec[] = [];
  const wreckAt = V(-2.1, 0, -3.5);
  for (let i = 0; i < 34; i++) {
    const x = -9.3 + r() * 18.6;
    const z = reefZ(x) + 0.7 + r() * 2.6;
    // keep clear of the hull's footprint (a long ellipse along her)
    const dx = x - wreckAt.x;
    const dz = z - wreckAt.z;
    const along = dx * 0.955 - dz * 0.296;
    const across = dx * 0.296 + dz * 0.955;
    if (Math.abs(along) < 6.4 && Math.abs(across) < 2.4) continue;
    coralList.push({ x, y: h(x, z) - 0.04, z, kind: kinds[i % kinds.length], s: 0.5 + r() * 0.5, ry: r() * 6, color: hues[i % hues.length] });
  }
  for (let i = 0; i < 10; i++) {
    // heads grown up against her starboard bilge and under the bow
    const along = -5 + i * 1.15;
    const x = wreckAt.x + along * 0.955 + 0.296 * -2.3;
    const z = wreckAt.z - along * 0.296 + 0.955 * -2.3;
    coralList.push({ x, y: h(x, z) - 0.05, z, kind: kinds[(i + 3) % kinds.length], s: 0.45 + r() * 0.4, ry: r() * 6, color: hues[(i + 3) % hues.length] });
  }
  for (const p of POOLS) {
    coralList.push({ x: p.x + 0.1, y: flatTop(p.x + 0.1, p.z - 0.05), z: p.z - 0.05, kind: 'tube', s: 0.3, ry: r() * 6 });
    coralList.push({ x: p.x - 0.15, y: flatTop(p.x - 0.15, p.z + 0.1), z: p.z + 0.1, kind: 'brain', s: 0.26, ry: r() * 6 });
  }
  const coral = buildCoral(coralList, 31);
  coral.name = 'coral';
  scene.add(coral);
  pickables.push(coral);

  // --- the wreck --------------------------------------------------------------------------------------------------------
  const wreck = buildShip(ctx, { kind: 'galleon', name: 'Gilded Gull', wreck: true, flag: 'house', hull: 0x3a2e26, stripe: 0x6a4a1e, trim: 0xa8843a, seed: 5 });
  wreck.group.position.copy(wreckAt).setY(0.08);
  wreck.group.rotation.y = -0.3;
  wreck.group.scale.setScalar(0.72);
  // over on her port side toward the lagoon (and us), bow lifted onto the coral
  wreck.body.rotation.set(0.3, 0, 0.06);
  breakHerBack(wreck, (x) => 0.085 * Math.abs(x - 0.6));
  wreck.group.name = 'wreck';
  scene.add(wreck.group);
  pickables.push(...wreck.pickables);
  // her figurehead, under the stump of the bowsprit
  const gull = gildedGull();
  gull.position.set(9.35, 2.75 + 0.085 * 8.75, 0);
  gull.rotation.z = 0.32;
  gull.scale.setScalar(1.55);
  wreck.body.add(gull);
  pickables.push(gull);
  wreck.group.updateMatrixWorld(true);
  // her hold is flooded: dark water inside her, at the sea's level (the sea itself would show clear and bright
  // through the holes in her side)
  {
    const yW = 0.05;
    const inner = (x: number, side: number): THREE.Vector3 => {
      let lo = -2.2;
      let hi = 3.2;
      const at = (y: number) => wreck.body.localToWorld(V(x, y, side * Math.max(0, wreck.halfBeam(x, y) - 0.17)));
      for (let i = 0; i < 24; i++) {
        const mid = (lo + hi) / 2;
        if (at(mid).y > yW) hi = mid;
        else lo = mid;
      }
      return at((lo + hi) / 2);
    };
    const pos: number[] = [];
    const N = 40;
    let prev: [THREE.Vector3, THREE.Vector3] | null = null;
    for (let i = 0; i <= N; i++) {
      const x = -7.4 + (i / N) * 15.8;
      const a = inner(x, 1);
      const b = inner(x, -1);
      a.y = b.y = yW;
      if (prev) for (const q of [prev[0], prev[1], a, a, prev[1], b]) pos.push(q.x, q.y, q.z);
      prev = [a, b];
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    const hold = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x0b1513, roughness: 0.12, side: THREE.DoubleSide }));
    hold.receiveShadow = true;
    hold.name = 'hold';
    scene.add(hold);
  }

  // --- the salvage, the boat and the hands -------------------------------------------------------------------------------
  const folk = townsfolk();
  folk.group.name = 'folk';
  const salvage = buildSalvage(ctx, wreck, sea, folk, h);
  parts.push(...salvage.parts);
  pickables.push(...salvage.pickables);

  // things washed out of her, afloat and bobbing: two casks, a hatch cover, some planks
  const flotsam: { o: THREE.Object3D; ph: number; base: THREE.Vector3; ry: number }[] = [];
  {
    const bp = salvage.boat.group.position;
    const along = V(Math.cos(-0.3), 0, -Math.sin(-0.3));
    const out = V(Math.sin(-0.3), 0, Math.cos(-0.3));
    const at = (a: number, o: number) => bp.clone().addScaledVector(along, a).addScaledVector(out, o);
    const list: [THREE.Vector3, number][] = [
      [at(-3.6, 0.5), 0.2],
      [at(-4.3, 1.7), 0.9],
      [V(3.3, 0, 0.7), 0.3],
      [at(-2.6, 2.6), 2.6],
      [V(1.6, 0, -0.2), 0.9],
    ];
    list.forEach(([q, ry], i) => {
      const x = q.x;
      const z = q.z;
      const g = new THREE.Group();
      g.position.set(x, 0, z);
      g.rotation.y = ry;
      const p = new Props(ctx, 80 + i);
      if (i < 2) p.barrel(0, -0.3, 0, { lying: true, color: 0x6a5238 });
      else if (i === 2) p.plank(-0.6, -0.02, -0.4, { len: 1.3, w: 0.7, color: 0x5a4a38 });
      else p.plank(-0.9, -0.02, 0, { len: 1.8, w: 0.22, color: 0x7a6650 });
      g.add(p.build());
      scene.add(g);
      flotsam.push({ o: g, ph: i * 1.7, base: g.position.clone(), ry });
    });
    parts.push({
      update: (t) => {
        for (const f of flotsam) {
          f.o.position.y = f.base.y + Math.sin(t * 0.9 + f.ph) * 0.03;
          f.o.position.x = f.base.x + Math.sin(t * 0.11 + f.ph) * 0.15;
          f.o.rotation.set(Math.sin(t * 0.8 + f.ph) * 0.06, f.ry + Math.sin(t * 0.07 + f.ph) * 0.2, Math.sin(t * 0.7 + f.ph * 2) * 0.05);
        }
      },
    });
  }


  // --- the cay: palms, sea-grape, beach grass; the camp ---------------------------------------------------------------
  const green = new Greenery(shared, [-0.7, 0.3], 0.8);
  green.palm(2.25, h(2.25, 3.45), 3.45, { height: 5.4, lean: [-1.9, -0.5], fronds: 12, dead: 3, seed: 4 });
  green.palm(4.67, h(4.67, 2.5), 2.5, { height: 6.6, lean: [0.4, -0.7], fronds: 13, dead: 4, seed: 9 });
  green.palm(3.3, h(3.3, 5.0), 5.0, { height: 3.2, lean: [0.3, 0.6], fronds: 10, dead: 1, coconuts: false, seed: 15 });
  green.seaGrape(7.6, h(7.6, 4.2), 4.2, { size: 0.9 });
  green.seaGrape(1.7, h(1.7, 4.3), 4.3, { size: 0.6 });
  for (const [x, z] of [
    [2.9, 2.6],
    [7.9, 3.4],
    [4.6, 5.55],
    [6.9, 5.05],
    [2.6, 4.6],
    [5.4, 2.4],
  ])
    green.grassClump(x, h(x, z), z, { seed: Math.round(x * 10 + z) });
  green.grassField({ x0: 1, x1: 9, z0: 1.5, z1: 6.5 }, 70, h, (x, z) => cayMask(x, z) * (Math.hypot(x - 5.9, z - 4.6) > 1.3 ? 1 : 0) * (Math.hypot(x - 3.7, z - 3.7) > 1.3 ? 1 : 0));
  const greenery = green.build();
  greenery.name = 'greenery';
  scene.add(greenery);
  pickables.push(...green.pickables);

  const P = new Props(ctx, 41);
  const camp = buildCamp(P);
  camp.group.name = 'camp';
  scene.add(camp.group);
  pickables.push(...camp.pickables);
  // drift on the beach, and a spare oar and a grapnel by the boat's landing place
  P.spar(1.2, h(1.2, 2.5) - 0.06, 2.5, { len: 2.2, r: 0.1, ry: 0.5, color: 0x9a8e7a });
  P.oar(2.5, h(2.5, 5.45) + 0.03, 5.45, { ry: 0.25 });
  P.anchor(1.95, h(1.95, 5.0), 5.0, { lying: true, ry: 2.2, s: 0.35 });
  // on the lagoon floor: a gun that went over the side, and a scatter of her shot
  P.cannon(-4.8, h(-4.8, 0.6) - 0.08, 0.6, { carriage: false, ry: 0.7 });
  P.shot(-4.2, h(-4.2, 1.2), 1.2, { count: 5 });
  const propGroup = P.build();
  propGroup.name = 'props';
  scene.add(propGroup);
  pickables.push(...P.pickables);

  // --- the cook by the fire, and the salvage master on the shore with his glass -------------------------------------------
  const seatX = camp.fire.x - 1.04;
  const seatZ = camp.fire.z - 0.06;
  const crate = new Props(ctx, 51).crate(seatX, h(seatX, seatZ) - 0.02, seatZ, { w: 0.46, h: 0.4, d: 0.38, ry: 0.2 });
  const crateG = crate.build();
  scene.add(crateG);
  const cook = folk.figure(find(tavernFolk, (s) => s.dress === undefined && s.apron !== undefined, 20), seatX, h(seatX, seatZ) + 0.38 - pose.SEAT, seatZ, Math.atan2(camp.fire.x - seatX, camp.fire.z - seatZ));
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.026, 0.07, 10).translate(0, 0.0, 0), new THREE.MeshStandardMaterial({ color: 0x9a9a96, roughness: 0.4, metalness: 0.7 }));
  cup.castShadow = true;
  const cupHolder = new THREE.Group();
  cupHolder.add(cup);
  folk.attach(cook.bones[B.handR], cupHolder);
  folk.animate((t) => {
    cook.rest();
    pose.sit(cook, { knee: 1.45, splay: 0.2, lean: 0.12 });
    pose.drink(cook, t + 2, 'R', { sitting: true, every: 7 });
    const u = ((t + 2) % 7) / 7;
    keepUpright(cupHolder, -1.2 * smooth(0.1, 0.18, u) * smooth(0.5, 0.4, u), 0);
    cook.bones[B.head].rotation.y = 0.25 * Math.sin(t * 0.21);
  });

  const masterAt = V(1.75, 0, 3.15);
  masterAt.y = h(masterAt.x, masterAt.z);
  const look = V(-2.4, 1.2, -3.2);
  const master = folk.figure(
    find(pirateCaptain, (s) => s.peg === undefined && s.hook === undefined && s.parrot === undefined, 11),
    masterAt.x,
    masterAt.y,
    masterAt.z,
    Math.atan2(look.x - masterAt.x, look.z - masterAt.z),
  );
  const glass = new THREE.Group();
  {
    const brass = new THREE.MeshStandardMaterial({ color: 0xc8a050, roughness: 0.3, metalness: 1 });
    const leather = new THREE.MeshStandardMaterial({ color: 0x3a2414, roughness: 0.7 });
    const a = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.22, 10).rotateX(Math.PI / 2).translate(0, 0, 0.11), leather);
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.16, 10).rotateX(Math.PI / 2).translate(0, 0, -0.06), brass);
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.03, 10).rotateX(Math.PI / 2).translate(0, 0, 0.22), brass);
    glass.add(a, b, c);
    for (const m of [a, b, c]) m.castShadow = true;
  }
  scene.add(glass);
  folk.animate((t) => {
    master.rest();
    // now the glass to his eye, now lowered to look with his own eyes
    const u = (t % 14) / 14;
    const up = smooth(0.05, 0.12, u) * smooth(0.62, 0.55, u);
    master.bones[B.head].rotation.x = -0.12 * up + 0.05;
    master.bones[B.spine].rotation.x = -0.04;
    const eye = V(-0.035, 1.62, 0.12);
    const rest = V(-0.2, 1.0, 0.16);
    const hand = rest.clone().lerp(eye.clone().add(V(0, -0.015, 0.1)), up);
    reach(master, 'R', hand, { elbow: V(-0.8, -0.8, 0.1), roll: -0.5 });
    reach(master, 'L', V(0.12, 1.02 + 0.5 * up, 0.16 + 0.2 * up).lerp(V(-0.01, 1.6, 0.36), up), { elbow: V(0.8, -0.9, 0), roll: 0.3 });
    master.hold('R');
    master.hold('L', 0.6 * up + 0.2);
    master.mesh.updateMatrixWorld(true);
    const hw = master.mesh.localToWorld(hand.clone());
    const fw = master.mesh.localToWorld(hand.clone().add(V(0.0, 0.0 + 0.25 * (1 - up) * -1, 1)));
    aimAlong(glass, hw, fw, 'z');
  });

  // --- the wader in the shallows with a boathook, feeling for what the sand has hidden ------------------------------------
  const wadeAt = V(0.35, 0, 1.15);
  wadeAt.y = h(wadeAt.x, wadeAt.z);
  const wader = folk.figure(find(fisher, (s) => s.dress === undefined && s.legs === 'rolled' && s.hat === 'straw', 40), wadeAt.x, wadeAt.y, wadeAt.z, -2.55);
  const pole = new THREE.Group();
  {
    const wood = new THREE.MeshStandardMaterial({ color: 0xa08460, roughness: 0.7 });
    const iron = new THREE.MeshStandardMaterial({ color: 0x2e2c2a, roughness: 0.5, metalness: 0.6 });
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 2.4, 6).translate(0, 1.2, 0), wood);
    const hk = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.011, 4, 8, Math.PI * 1.2).rotateY(Math.PI / 2).translate(0, 2.38, 0.05), iron);
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.14, 5).translate(0, 2.47, 0), iron);
    pole.add(shaft, hk, spike);
    for (const m of [shaft, hk, spike]) m.castShadow = true;
  }
  scene.add(pole);
  folk.animate((t) => {
    wader.rest();
    pose.idle(wader, t, 5);
    const u = (t % 5.5) / 5.5;
    // reach out, push the hook down into the sand, draw it back
    const out = smooth(0.0, 0.35, u) * smooth(1.0, 0.75, u);
    const press = smooth(0.35, 0.5, u) * smooth(0.8, 0.65, u);
    wader.bones[B.spine].rotation.x = 0.28 + 0.12 * out;
    wader.bones[B.thighL].rotation.x = -0.25;
    wader.bones[B.shinL].rotation.x = 0.25;
    wader.bones[B.thighR].rotation.x = 0.12;
    wader.bones[B.head].rotation.x = 0.4;
    wader.mesh.updateMatrixWorld(true);
    // the far end, under the water ahead of him; both hands on the one shaft in front of his belly
    const endL = V(0.2, 0.05 - 0.12 * press + 0.3 * (1 - out) * (1 - press), 1.5 + 0.7 * out);
    const grip = V(0, 1.22, 0.36);
    const d = endL.clone().sub(grip).normalize();
    const gR = grip.clone().addScaledVector(d, -0.16);
    const gL = grip.clone().addScaledVector(d, 0.16);
    reach(wader, 'L', gL, { elbow: V(0.7, -0.7, -0.3), roll: 0.3 });
    reach(wader, 'R', gR, { elbow: V(-0.7, -0.7, -0.3), roll: -0.3 });
    wader.hold('L');
    wader.hold('R');
    const butt = wader.mesh.localToWorld(gR.clone().addScaledVector(d, -0.12));
    const end = wader.mesh.localToWorld(endL.clone());
    aimAlong(pole, butt, end, 'y');
    pole.scale.set(1, butt.distanceTo(end) / 2.47, 1);
    sea.ripples[3].set(wadeAt.x, wadeAt.z, 0.7, 0.55);
  });
  scene.add(folk.group);
  pickables.push(...folk.pickables);
  parts.push(folk);

  // --- creatures: crabs in the pools and on the beach, gulls, the camp's parrot ---------------------------------------------
  const crabSpots = [
    ...POOLS.map((p) => ({ x: p.x + p.r + 0.12, z: p.z + 0.05 })),
    { x: POOLS[0].x - 0.1, z: POOLS[0].z - 0.1 },
    { x: FLAT.x + 1.2, z: FLAT.z - 0.5 },
    { x: FLAT.x - 0.6, z: FLAT.z + 0.9 },
    { x: 2.0, z: 5.35 },
    { x: 7.4, z: 5.0 },
    { x: 1.4, z: 2.7 },
  ];
  const crabs = new Crabs(crabSpots, onRock, { size: 1.1, seed: 7 });
  crabs.mesh.name = 'crabs';
  scene.add(crabs.mesh);
  parts.push(crabs);

  const gulls = new Gulls(6, { center: V(-1.5, 0, -1.5), radius: 6.5, height: 5.5, seed: 17, size: 0.9 });
  for (const [i, m] of wreck.mastheads.entries()) if (i !== 1) gulls.perch(wreck.body.localToWorld(m.clone()).add(V(0, 0.06, 0)), 0.8 + i);
  for (const p of salvage.perches) gulls.perch(p.p, p.ry);
  gulls.perch(V(3.0, h(3.0, 5.75) + 0.02, 5.75), 2.4);
  gulls.perch(V(-6.2, h(-6.2, 4.1) + 0.03, 4.1), -0.8);
  const gullGroup = gulls.build();
  gullGroup.name = 'gulls';
  scene.add(gullGroup);
  parts.push(gulls);

  const pq = parrot({ colours: 'green', seed: 3 });
  pq.group.position.copy(camp.perch);
  pq.group.rotation.y = 0.6;
  pq.group.name = 'parrot';
  scene.add(pq.group);
  parts.push(pq);

  // a shoal of small silver fish turning over the lagoon floor
  {
    const NF = 28;
    const b = new Batch();
    b.add(new THREE.SphereGeometry(0.03, 7, 4).scale(2.6, 0.85, 0.55), null, { color: 0xb8c8d0 });
    b.add(new THREE.ConeGeometry(0.022, 0.05, 4).rotateZ(Math.PI / 2).scale(1, 1, 0.3), M(-0.09, 0, 0), { color: 0x9ab0b8 });
    b.add(new THREE.BoxGeometry(0.1, 0.006, 0.03), M(0.01, 0.012, 0), { color: 0xd8c040 });
    const fish = new THREE.InstancedMesh(b.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.45 }), NF);
    fish.name = 'fish';
    fish.frustumCulled = false;
    scene.add(fish);
    const fm = new THREE.Matrix4();
    const fq = new THREE.Quaternion();
    const fp = V();
    const fs = V(1, 1, 1);
    const centre = V(-1.7, -0.52, 3.7);
    parts.push({
      update: (t) => {
        for (let i = 0; i < NF; i++) {
          const a = t * 0.32 + (i / NF) * 1.1 + Math.sin(t * 0.9 + i * 2.1) * 0.03;
          const rr = 1.05 + 0.22 * Math.sin(i * 1.7) + 0.15 * Math.sin(t * 0.21);
          fp.set(centre.x + Math.cos(a) * rr * 1.3, centre.y + 0.07 * Math.sin(i * 2.3 + t * 1.1), centre.z + Math.sin(a) * rr);
          fq.setFromAxisAngle(UP, -(a + Math.PI / 2) + Math.sin(t * 6 + i) * 0.12);
          fm.compose(fp, fq, fs);
          fish.setMatrixAt(i, fm);
        }
        fish.instanceMatrix.needsUpdate = true;
      },
    });
  }

  // --- the air: mist on the water, smoke and steam at the camp, spray off the reef -------------------------------------------
  const mist = fogSheets(shared, L.rig.fx, [
    { x: -3, y: 0.32, z: -7.2, w: 14, d: 5, density: 0.035 },
    { x: 4.5, y: 0.22, z: -7.8, w: 11, d: 4.5, density: 0.032 },
    { x: -6.0, y: 0.12, z: 1.5, w: 7.5, d: 5, density: 0.018 },
    { x: 6.5, y: 0.1, z: -1.5, w: 6, d: 5, density: 0.016 },
  ]);
  mist.name = 'mist';
  scene.add(mist);
  const smoke = new Smoke(shared, L.rig.fx, 170, V(-0.22, 0, 0.06));
  smoke.add({ at: camp.fire.clone().add(V(0, 0.3, 0)), rate: 3.2, size: 0.12, life: 8, alpha: 0.34, color: [1.25, 1.18, 1.12], rise: 0.32, grow: 4.4 });
  smoke.add({ at: camp.pot.clone().add(V(0.07, 0.2, 0)), rate: 1.6, size: 0.04, life: 2.4, alpha: 0.22, color: [1.8, 1.75, 1.7], rise: 0.22, grow: 3.0 });
  for (let i = 0; i < 7; i++) {
    const x = -8.5 + i * 2.75 + (r() - 0.5) * 0.8;
    smoke.add({ at: V(x, 0.15, reefZ(x) - 0.2), rate: 1.4, size: 0.28, life: 2.4, alpha: 0.13, color: [1.6, 1.62, 1.7], rise: 0.28, grow: 2.6 });
  }
  smoke.mesh.name = 'smoke';
  const surf = buildSurf(shared, reefZ, { x0: -9.9, x1: 9.9, offset: -0.6, width: 1.5 });
  scene.add(surf);
  scene.add(smoke.mesh);
  parts.push(smoke);

  // --- the lights ---------------------------------------------------------------------------------------------------------------
  const halos = new Halos(shared, 8);
  scene.add(halos.mesh);
  camp.light(L.rig, halos);
  P.light(L.rig, halos, { shadows: 0 });
  parts.push({ update: (t) => halos.update(t) });
  void fbm2;
  void CAY;
  // DEBUG-REMOVE: gap under each figure's soles (sole = ankle - 0.08), by a ray down onto whatever is below
  {
    const W = window as unknown as { __wreck?: Record<string, unknown> };
    W.__wreck = W.__wreck ?? {};
    W.__wreck.feet = () => {
      scene.updateMatrixWorld(true);
      const rc = new THREE.Raycaster();
      const targets: THREE.Object3D[] = [];
      scene.traverse((o) => {
        if ((o as THREE.Mesh).isMesh && !(o as THREE.SkinnedMesh).isSkinnedMesh && o.visible && o.layers.isEnabled(0)) {
          let p: THREE.Object3D | null = o;
          let fig = false;
          while (p) { if (p === folk.group) fig = true; p = p.parent; }
          if (!fig) targets.push(o);
        }
      });
      const out: string[] = [];
      scene.traverse((o) => {
        const sm = o as THREE.SkinnedMesh;
        if (!sm.isSkinnedMesh) return;
        const g = V();
        sm.getWorldPosition(g);
        const r: string[] = [g.x.toFixed(2) + ',' + g.z.toFixed(2)];
        for (const k of [B.footL, B.footR]) {
          const p = V();
          sm.skeleton.bones[k].getWorldPosition(p);
          rc.set(p.clone().add(V(0, 0.4, 0)), V(0, -1, 0));
          const hits = rc.intersectObjects(targets, false).slice(0, 3);
          r.push(hits.map((hit) => (p.y - 0.08 - hit.point.y).toFixed(3) + '@' + (hit.object.name || hit.object.parent?.name || 'm') + ':' + ((hit.object as THREE.Mesh).material as THREE.Material).type.slice(4, 12) + ':' + (hit.object as THREE.Mesh).geometry.attributes.position.count).join('|') || 'none');
        }
        out.push(r.join(' '));
      });
      return out;
    };
  }

  return {
    parts,
    pickables,
    view: { target: V(-0.5, 0.6, 0.0), azimuth: -0.36, polar: 0.94, distance: 43 },
    look: { ...L.look, exposure: 1.05, highlightTint: [1.1, 0.96, 0.86], highlightAmount: 0.42, saturation: 1.2 },
    reflectionY: sea.y,
    hideInReflection: [sea.surface, surf],
  };
}
