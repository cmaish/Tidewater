import {
  THREE,
  Chickens,
  Props,
  Smoke,
  buildShip,
  goat,
  parrot,
  sailTexture,
  type Halos,
  type Rig,
  type SceneContext,
  type Ship,
} from '../../common';
import type { Brig } from './brig';
import { POINT, h } from './terrain';

/**
 * The camp on the east beach while the brig is down: her guns in a row on the sand with shot beside them, her stores
 * (barrels, kegs, crates, sacks, spare spars and planks) stacked above the tide line, the galley fire and kettle under
 * an awning of an old topsail on spars, the tar pot smoking at the water's edge, a staging of planks on two barrels
 * in the shallows for the scrapers, the jolly boat drawn up, hens in a crate-coop and the goat on a tether.
 */
export interface Camp {
  group: THREE.Group;
  pickables: THREE.Object3D[];
  /** Where the crew work from. */
  spots: {
    kettle: THREE.Vector3;
    tarPot: THREE.Vector3;
    stage: { x0: number; x1: number; z: number; y: number };
    /** The tackle fall's end on the beach (for the man hauling), and the palm it leads from. */
    fall: { from: THREE.Vector3; to: THREE.Vector3 };
    lookout: THREE.Vector3;
    stores: THREE.Vector3;
    boat: THREE.Vector3;
    sail: THREE.Vector3;
  };
  update(t: number, dt: number): void;
}

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

export function buildCamp(ctx: SceneContext, rig: Rig, halos: Halos, brig: Brig): Camp {
  const { shared } = ctx;
  const group = new THREE.Group();
  const pickables: THREE.Object3D[] = [];
  const P = new Props(ctx, 23);
  const y = (x: number, z: number) => h(x, z);

  // --- her guns, landed: a row along the top of the beach, muzzles to the sea, with shot -----------------------------
  const guns: [number, number][] = [
    [1.7, -2.1],
    [2.7, -2.3],
    [3.7, -2.45],
    [4.7, -2.5],
    [5.7, -2.45],
  ];
  guns.forEach(([x, z], i) => P.cannon(x, y(x, z), z, { ry: 0.25 + (i % 2) * 0.08 }));
  P.shot(2.2, y(2.2, -3.0), -3.0, { levels: 3 });
  P.shot(4.2, y(4.2, -3.1), -3.1, { levels: 3 });
  P.shot(6.3, y(6.3, -3.0), -3.0, { count: 6 });

  // --- the stores: casks and crates under the berm ---------------------------------------------------------------------
  const sx = 6.6;
  const sz = -4.1;
  P.barrel(sx, y(sx, sz), sz);
  P.barrel(sx + 0.62, y(sx + 0.62, sz + 0.1), sz + 0.1, { color: 0x6a4a30 });
  P.barrel(sx + 0.3, y(sx + 0.3, sz - 0.5), sz - 0.5);
  P.barrel(sx + 0.3, y(sx + 0.3, sz) + 0.9, sz - 0.2, { lying: true, ry: 0.2 });
  P.barrel(sx - 0.7, y(sx - 0.7, sz + 0.5), sz + 0.5, { lying: true, ry: 1.3 });
  P.keg(sx + 1.2, y(sx + 1.2, sz + 0.5), sz + 0.5);
  P.keg(sx + 1.4, y(sx + 1.4, sz + 0.1), sz + 0.1, { lying: true, ry: 0.6 });
  P.crate(sx + 1.6, y(sx + 1.6, sz - 0.6), sz - 0.6, { w: 0.8, h: 0.6, d: 0.6, ry: 0.15 });
  P.crate(sx + 1.6, y(sx + 1.6, sz - 0.6) + 0.6, sz - 0.6, { ry: -0.2 });
  P.crate(sx - 0.4, y(sx - 0.4, sz - 0.7), sz - 0.7, { w: 0.7, h: 0.5, d: 0.5, ry: 0.4 });
  P.sack(sx + 2.3, y(sx + 2.3, sz), sz);
  P.sack(sx + 2.4, y(sx + 2.4, sz + 0.4), sz + 0.4, { ry: 1, color: 0xa08a62 });
  P.sack(sx + 2.0, y(sx + 2.0, sz + 0.7), sz + 0.7, { ry: 2, color: 0xb8a070 });
  P.coil(5.2, y(5.2, -3.6), -3.6, { r: 0.4 });
  P.coil(5.9, y(5.9, -3.4), -3.4, { r: 0.3 });
  // spare spars and planks, a grindstone-less bench of a plank on two kegs
  P.spar(3.2, y(3.2, -4.4) + 0.1, -4.4, { len: 5.0, r: 0.13, ry: 0.12 });
  P.spar(3.0, y(3.0, -4.75) + 0.08, -4.75, { len: 4.2, r: 0.1, ry: 0.08 });
  P.plank(1.4, y(1.4, -3.6) + 0.03, -3.6, { len: 2.6, ry: 0.3 });
  P.plank(1.5, y(1.5, -3.6) + 0.07, -3.4, { len: 2.2, ry: 0.36 });
  // the unbent sails, folded on the sand
  const sailPile = V(8.3, y(8.3, -2.3), -2.3);

  // --- the galley: kettle on the fire under an awning of an old topsail ---------------------------------------------------
  const kx = 4.0;
  const kz = -5.4;
  const kettle = V(kx, y(kx, kz), kz);
  P.tarPot(kx, kettle.y, kz, { fire: true, color: 0x2a2826 });
  P.bucket(kx + 0.55, y(kx + 0.55, kz + 0.2), kz + 0.2);
  P.jug(kx - 0.5, y(kx - 0.5, kz + 0.3), kz + 0.3);
  P.crate(kx + 0.9, y(kx + 0.9, kz - 0.3), kz - 0.3, { w: 0.5, h: 0.4, d: 0.4, ry: 0.3 });
  P.bottle(kx + 0.9, y(kx + 0.9, kz - 0.3) + 0.4, kz - 0.3);
  // awning posts and ridge
  const posts = [V(kx - 1.6, 0, kz - 1.1), V(kx + 1.7, 0, kz - 1.0), V(kx - 1.5, 0, kz + 1.1), V(kx + 1.6, 0, kz + 1.2)];
  const postH = [2.5, 2.5, 1.9, 1.9];
  posts.forEach((p, i) => P.spar(p.x, y(p.x, p.z) - 0.15, p.z, { len: postH[i] + 0.15, r: 0.06, rz: Math.PI / 2 }));
  const corner = posts.map((p, i) => V(p.x, y(p.x, p.z) + postH[i], p.z));
  group.add(awning(corner));
  // guys from the front posts to pegs in the sand
  for (const i of [2, 3]) {
    const c = corner[i];
    const peg = V(c.x + (i === 2 ? -0.6 : 0.6), 0, c.z + 1.1);
    peg.y = y(peg.x, peg.z);
    P.ropeLine([c, peg], { r: 0.012, sag: 0.02 });
  }

  // --- the tar pot on the sand by her bow, at the water's edge --------------------------------------------------------------------
  const tx = 3.75;
  const tz = 2.25;
  const tarPot = V(tx, y(tx, tz), tz);
  P.tarPot(tx, tarPot.y, tz, { fire: true });
  P.bucket(tx + 0.5, y(tx + 0.5, tz + 0.1), tz + 0.1, { color: 0x2a2018 });
  P.keg(tx - 0.5, y(tx - 0.5, tz - 0.2), tz - 0.2, { lying: true, ry: 0.4 });

  // --- staging in the shallows along her bottom: planks on casks ---------------------------------------------------------
  const stage = { x0: -7.6, x1: -2.4, z: 5.0, y: 0.18 };
  const casks = [-7.2, -5.1, -2.9];
  casks.forEach((x, i) => P.barrel(x, y(x, stage.z) - 0.1, stage.z, { lying: true, ry: Math.PI / 2, color: i % 2 ? 0x5a4028 : undefined }));
  const stageTop = (x: number) => Math.max(y(x, stage.z) - 0.1 + 0.62, stage.y);
  stage.y = Math.max(...casks.map(stageTop));
  // (a plank runs from its x along +x)
  P.plank(-7.45, stage.y, stage.z - 0.06, { len: 2.8, w: 0.32 });
  P.plank(-5.35, stage.y + 0.03, stage.z + 0.06, { len: 2.8, w: 0.32, ry: 0.02 });
  P.bucket(-5.7, stage.y + 0.08, stage.z + 0.02, { color: 0x2a2018 });

  // --- the tackles: from each masthead, a doubled purchase down to its palm, the fall led along the beach -----------------
  brig.heads.forEach((head, i) => {
    const a = brig.anchors[i];
    const strop = a.clone().add(V(0, 1.1, 0));
    const blockUp = head.clone().lerp(strop, 0.08);
    const blockDown = head.clone().lerp(strop, 0.86);
    P.ropeLine([head, blockUp], { r: 0.03, color: 0x3a3028 });
    for (const o of [-0.045, 0.045]) P.ropeLine([blockUp.clone().add(V(o, 0, 0)), blockDown.clone().add(V(o, 0, 0))], { r: 0.022, color: 0x8a7656, sag: 0.05 });
    P.ropeLine([blockDown, strop], { r: 0.035, color: 0x3a3028 });
  });
  // the main tackle's fall comes down to the beach, where a man takes up the slack on it
  const mainBlock = brig.heads[1].clone().lerp(brig.anchors[1].clone().add(V(0, 1.1, 0)), 0.86);
  const fallEnd = V(-0.6, 0, -3.9);
  fallEnd.y = y(fallEnd.x, fallEnd.z);
  const handHold = V(-1.3, fallEnd.y + 1.0, -4.3);
  P.ropeLine([mainBlock, handHold], { r: 0.02, color: 0x8a7656, sag: 0.03 });
  P.ropeLine([handHold, V(-0.9, fallEnd.y + 0.6, -4.05), fallEnd.clone().add(V(0, 0.05, 0))], { r: 0.02, color: 0x8a7656, sag: 0.05 });
  P.coil(fallEnd.x + 0.3, fallEnd.y, fallEnd.z + 0.25, { r: 0.32 });

  // --- the lookout's perch on the point ------------------------------------------------------------------------------------
  const lookout = V(POINT.x - 0.2, 0, POINT.z - 0.1);
  lookout.y = y(lookout.x, lookout.z);
  P.keg(lookout.x + 0.5, lookout.y, lookout.z - 0.4, { lying: true, ry: 0.8 });
  P.bottle(lookout.x + 0.45, lookout.y, lookout.z + 0.25);

  // --- the hen coop (a crate with slats), the goat's stake, the parrot's barrel ------------------------------------------
  P.crate(8.4, y(8.4, -5.6), -5.6, { w: 0.9, h: 0.5, d: 0.6, ry: -0.2 });
  const stake = V(1.2, 0, -5.6);
  stake.y = y(stake.x, stake.z);
  P.spar(stake.x, stake.y - 0.1, stake.z, { len: 0.6, r: 0.03, rz: Math.PI / 2 });
  const perchBarrel = V(sx - 0.2, y(sx - 0.2, sz + 1.2), sz + 1.2);
  P.barrel(perchBarrel.x, perchBarrel.y, perchBarrel.z, { color: 0x7a5636 });

  // --- the jolly boat, drawn up on the beach, oars in her --------------------------------------------------------------------
  const boat = V(5.15, 0, 3.6);
  const props = P.build();
  group.add(props);
  pickables.push(...P.pickables);
  const jolly: Ship = buildShip(ctx, { kind: 'jolly', oars: 'shipped', float: false, hull: 0x4a6a6a, stripe: 0xd8c070, seed: 9 });
  boat.y = y(boat.x, boat.z) + 0.45;
  jolly.group.position.copy(boat);
  jolly.group.rotation.y = 0.3;
  jolly.body.rotation.x = -0.08;
  group.add(jolly.group);
  pickables.push(...jolly.pickables);

  // the sails, folded in a heap
  const heap = new THREE.Mesh(new THREE.SphereGeometry(0.6, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.6, 0.45, 0.9), new THREE.MeshStandardMaterial({ color: 0xe8dcc0, roughness: 0.9 }));
  heap.position.copy(sailPile);
  heap.rotation.y = 0.4;
  heap.castShadow = heap.receiveShadow = true;
  group.add(heap);

  // --- creatures ----------------------------------------------------------------------------------------------------------
  const hens = new Chickens(5, { x: 7.6, z: -6.6, r: 1.0 }, h, 13);
  group.add(hens.group);
  const billy = goat({ coat: 0xe8e0d0, patches: 0x4a3a2a, seed: 7 });
  billy.group.position.set(stake.x + 0.7, y(stake.x + 0.7, stake.z + 0.4), stake.z + 0.4);
  billy.group.rotation.y = -2.2;
  group.add(billy.group);
  P.ropeLine([V(stake.x, stake.y + 0.45, stake.z), billy.group.position.clone().add(V(-0.2, 0.55, 0.1))], { r: 0.01, sag: 0.12 });
  const polly = parrot({ colours: 'green', seed: 4 });
  polly.group.position.set(perchBarrel.x, perchBarrel.y + 0.9, perchBarrel.z);
  polly.group.rotation.y = 0.9;
  group.add(polly.group);

  // --- fires: light, halos, smoke -----------------------------------------------------------------------------------------
  P.light(rig, halos, { shadows: 0, intensity: 0.6 });
  const smoke = new Smoke(shared, rig.fx, 70, new THREE.Vector3(-0.32, 0, -0.18));
  smoke.add({ at: kettle.clone().add(V(0, 0.7, 0)), rate: 2, size: 0.14, life: 3.5, alpha: 0.16, rise: 0.25, grow: 2 });
  smoke.add({ at: tarPot.clone().add(V(0, 0.65, 0)), rate: 3, size: 0.12, life: 3.5, alpha: 0.22, rise: 0.25, grow: 2, color: [0.3, 0.28, 0.27] });
  group.add(smoke.mesh);

  return {
    group,
    pickables,
    spots: {
      kettle,
      tarPot,
      stage,
      fall: { from: mainBlock, to: handHold },
      lookout,
      stores: V(sx, y(sx, sz), sz),
      boat,
      sail: sailPile,
    },
    update(t, dt) {
      hens.update(t);
      billy.update(t);
      polly.update(t);
      smoke.update(t, dt);
      jolly.update(t);
    },
  };
}

/** An old topsail stretched over four corners, sagging between them and patched. */
function awning(c: THREE.Vector3[]): THREE.Mesh {
  const n = 12;
  const g = new THREE.PlaneGeometry(1, 1, n, n);
  const p = g.attributes.position as THREE.BufferAttribute;
  const q = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) + 0.5;
    const v = p.getY(i) + 0.5;
    // bilinear between the corners (0: back-left, 1: back-right, 2: front-left, 3: front-right)
    const a = c[0].clone().lerp(c[1], u);
    const b = c[2].clone().lerp(c[3], u);
    q.copy(a).lerp(b, v);
    q.y -= 0.32 * Math.sin(Math.PI * u) * Math.sin(Math.PI * v);
    p.setXYZ(i, q.x, q.y, q.z);
  }
  g.computeVertexNormals();
  const tex = sailTexture();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: tex, color: 0xf4ead8, roughness: 0.9, side: THREE.DoubleSide }));
  m.castShadow = m.receiveShadow = true;
  return m;
}
