import {
  THREE,
  B,
  Batch,
  buildShip,
  harbourChild,
  marketWoman,
  pirateCaptain,
  pose,
  propOar,
  aimAlong,
  reach,
  rng,
  sailor,
  smooth,
  townsfolk,
  tubeAlong,
  catenary,
  type SceneContext,
  type Sea,
  type Ship,
  type Style,
} from '../../common';
import { ANCHORAGE, BELL, DECK, FLOOR, LADDER } from './layout';
import { awningTexture } from './paint';
import { flatten } from './merge';

/**
 * On the water round the Barnacle & Bell: the sloop at anchor behind, the jolly boat tied up at the front ladder,
 * a market raft alongside by the bell with a fruit-seller under a striped awning, a jolly boat rowing a passenger
 * in from the reef and back, and two children paddling a dugout round the west shallows. Each boat bobs and rings
 * the water round it.
 */

type V3 = THREE.Vector3;
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

export interface Boats {
  group: THREE.Group;
  pickables: THREE.Object3D[];
  sloop: Ship;
  update(t: number, dt: number): void;
}

/** The first seed from `start` whose style passes the test. */
export function find(make: (seed: number) => Style, test: (s: Style) => boolean, start = 1): Style {
  for (let s = start; s < start + 5000; s++) {
    const st = make(s);
    if (test(st)) return st;
  }
  return make(start);
}

/** A paddle: a shaft up +y from the blade's tip (the origin) — 1.2 long, a leaf blade at the bottom. */
function paddle(): THREE.Group {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0x8a6a44, roughness: 0.7 });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.85, 6).translate(0, 0.42 + 0.35, 0), wood);
  const blade = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 6).scale(0.55, 1.9, 0.12).translate(0, 0.19, 0), wood);
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.1, 6).rotateZ(Math.PI / 2).translate(0, 1.2, 0), wood);
  g.add(shaft, blade, grip);
  g.traverse((o) => ((o as THREE.Mesh).isMesh ? ((o as THREE.Mesh).castShadow = true) : 0));
  return g;
}

export function buildBoats(ctx: SceneContext, sea: Sea, _spots: Record<string, V3>): Boats {
  const { mats } = ctx;
  const group = new THREE.Group();
  const pickables: THREE.Object3D[] = [];
  const ships: Ship[] = [];
  const folk = townsfolk();
  group.add(folk.group);
  const r = rng(123);

  const place = (s: Ship, x: number, z: number, ry: number) => {
    s.group.position.set(x, 0, z);
    s.group.rotation.y = ry;
    group.add(s.group);
    ships.push(s);
    pickables.push(...s.pickables);
    return s;
  };
  /** Put a figure in a boat's rocking body (body space). */
  const crew = (s: Ship, style: Style, x: number, y: number, z: number, ry: number) => {
    const f = folk.figure(style, 0, 0, 0, 0);
    s.body.add(f.mesh);
    f.mesh.position.set(x, y, z);
    f.mesh.rotation.y = ry;
    return f;
  };

  // --- the sloop at anchor, her cable out ahead ---------------------------------------------------------------------
  const sloop = place(buildShip(ctx, { kind: 'sloop', name: 'Kittiwake', hull: 0x2c4c58, stripe: 0xd8c070, trim: 0x8a2a22, sails: 'furled', pennant: true, seed: 4 }), ANCHORAGE.x, ANCHORAGE.z, 0.12);
  {
    const rope = new Batch();
    const a = v(4.3, 0.95, 0.05);
    const b = v(7.0, -0.25, 0.3);
    rope.add(tubeAlong(catenary(a, b, 0.25, 14), 0.03, 5), null, { color: 0x4a3a28 });
    const m = rope.mesh(mats.plain(0xffffff, 0.9), true, true);
    sloop.body.add(m);
  }
  // a hand on deck, leaning on the rail and looking toward the tavern
  {
    const st = find(sailor, (s) => s.hat === 'knit' && s.stripe !== undefined, 300);
    const f = crew(sloop, st, -1.0, sloop.deckY(-1.0), 0.75, 0.1);
    folk.animate((t) => {
      f.rest();
      pose.idle(f, t, 4);
      f.bones[B.spine].rotation.x = 0.35;
      reach(f, 'L', v(0.18, 1.05, 0.32), { roll: 0.3 });
      reach(f, 'R', v(-0.18, 1.05, 0.32), { roll: 0.3 });
    });
  }

  // --- the jolly boat tied up at the front ladder -------------------------------------------------------------------------
  place(buildShip(ctx, { kind: 'jolly', oars: 'shipped', hull: 0xd8cfb4, stripe: 0x2c6a7a, seed: 9 }), LADDER.x + 0.55, DECK.z1 + 0.95, Math.PI + 0.05);
  {
    const rope = new Batch();
    rope.add(tubeAlong(catenary(v(LADDER.x - 1.55, 0.42, DECK.z1 + 0.95), v(LADDER.x - 0.45, FLOOR - 0.05, DECK.z1 + 0.02), 0.25, 12), 0.012, 4), null, { color: 0xb8a27a });
    group.add(rope.mesh(mats.plain(0xffffff, 0.9), true, true));
  }

  // --- the market raft by the bell: bamboo, a striped awning, baskets of fruit, a seller on a stool ----------------------
  const raft = new THREE.Group();
  const raftBody = new THREE.Group();
  raft.add(raftBody);
  raft.position.set(BELL.x - 1.15, 0, DECK.z1 + 0.95);
  raft.rotation.y = 0.04;
  group.add(raft);
  {
    const bam = new Batch();
    const cloth = new Batch();
    const fruit = new Batch();
    const basket = new Batch();
    for (let k = 0; k < 9; k++) {
      const z = -0.72 + k * 0.18;
      bam.add(new THREE.CylinderGeometry(0.085, 0.085, 2.3 + (k % 2) * 0.1, 8).rotateZ(Math.PI / 2).translate(0, 0.02, z), null, { color: new THREE.Color(0xb8a060).multiplyScalar(0.8 + r() * 0.3) });
    }
    for (const x of [-0.95, 0, 0.95]) bam.add(new THREE.CylinderGeometry(0.05, 0.05, 1.6, 6).rotateX(Math.PI / 2).translate(x, 0.12, 0), null, { color: 0x8a7040 });
    // awning on four poles, sloping toward the deck
    const poles: [number, number, number][] = [
      [-0.95, 1.55, -0.65],
      [0.95, 1.55, -0.65],
      [-0.95, 1.25, 0.65],
      [0.95, 1.25, 0.65],
    ];
    for (const [x, hh, z] of poles) bam.add(new THREE.CylinderGeometry(0.03, 0.03, hh, 6).translate(x, 0.1 + hh / 2, z), null, { color: 0x6a5030 });
    const aw = new THREE.PlaneGeometry(2.1, 1.5, 8, 4);
    const ap = aw.attributes.position;
    for (let i = 0; i < ap.count; i++) {
      const x = ap.getX(i);
      const y = ap.getY(i);
      ap.setZ(i, -0.06 * Math.cos((x / 1.05) * Math.PI * 0.5) * Math.cos((y / 0.75) * Math.PI * 0.5));
    }
    aw.computeVertexNormals();
    const awm = new THREE.Mesh(aw.rotateX(-Math.PI / 2 + 0.2).translate(0, 1.55, 0), new THREE.MeshStandardMaterial({ map: awningTexture(), side: THREE.DoubleSide, roughness: 0.85 }));
    awm.castShadow = awm.receiveShadow = true;
    raftBody.add(awm);
    // a valance with points along the front
    for (let k = 0; k < 9; k++) cloth.add(new THREE.ConeGeometry(0.11, 0.16, 3).rotateZ(Math.PI).translate(-0.96 + k * 0.24, 1.22, 0.74), null, { color: k % 2 ? 0xe8dcc0 : 0xc8503a });
    // baskets of mangoes, limes, plantains, a hand of bananas
    const B3 = (x: number, z: number, col: number, n: number, s = 0.055) => {
      basket.add(new THREE.CylinderGeometry(0.2, 0.15, 0.17, 12, 1, true).translate(x, 0.2, z), null, { color: 0x9a7a44 });
      basket.add(new THREE.CylinderGeometry(0.15, 0.15, 0.02, 12).translate(x, 0.12, z), null, { color: 0x8a6a3a });
      for (let i = 0; i < n; i++) {
        const a = i * 2.4;
        const rr = 0.04 + (i % 4) * 0.035;
        fruit.add(new THREE.SphereGeometry(s, 8, 6).scale(1, 0.9, 1.15).translate(x + Math.cos(a) * rr, 0.27 + (i > 7 ? 0.05 : 0), z + Math.sin(a) * rr), null, { color: new THREE.Color(col).multiplyScalar(0.85 + r() * 0.3) });
      }
    };
    B3(-0.55, -0.4, 0xf0a030, 11);
    B3(-0.1, -0.5, 0x7ab040, 12, 0.042);
    B3(0.4, -0.35, 0xd8402a, 10, 0.05);
    B3(0.62, 0.25, 0xf0c838, 9, 0.06);
    // green coconuts in a heap, a hand of bananas on a crate
    for (let i = 0; i < 6; i++) fruit.add(new THREE.SphereGeometry(0.1, 10, 8).scale(1, 1.1, 1).translate(-0.75 + (i % 3) * 0.19, 0.19 + Math.floor(i / 3) * 0.15, 0.35 + (i % 2) * 0.08), null, { color: 0x6a8a2a });
    basket.add(new THREE.BoxGeometry(0.4, 0.3, 0.3).translate(0.1, 0.25, 0.42), null, { color: 0x8a6a44 });
    for (let i = 0; i < 6; i++) {
      const pts = [v(0, 0, 0), v(0.06, 0.05, 0), v(0.14, 0.07, 0)].map((p) => p.applyAxisAngle(v(0, 1, 0), -0.5 + i * 0.2).add(v(0.0, 0.42, 0.42)));
      fruit.add(tubeAlong(pts, 0.022, 5), null, { color: 0xf0d040 });
    }
    const meshes: [Batch, THREE.Material][] = [
      [bam, mats.plain(0xffffff, 0.6)],
      [cloth, mats.plain(0xffffff, 0.85)],
      [fruit, mats.plain(0xffffff, 0.45)],
      [basket, mats.plain(0xffffff, 0.85)],
    ];
    for (const [b, m] of meshes) {
      const mesh = b.mesh(m, true, true);
      raftBody.add(mesh);
      pickables.push(mesh);
    }
    // the fruit-seller: sitting on a low stool under the awning, facing the deck, waving a fan of palm
    const st = find(marketWoman, (s) => s.shawl !== undefined && s.hat === 'headscarf', 20);
    const f = folk.figure(st, 0, 0, 0, 0);
    raftBody.add(f.mesh);
    f.mesh.position.set(0.15, 0.32 - pose.SEAT, -0.05);
    f.mesh.rotation.y = Math.PI;
    basket.add(new THREE.CylinderGeometry(0.16, 0.14, 0.2, 10).translate(0.15, 0.22, -0.02), null, { color: 0x6a4a30 });
    folk.animate((t) => {
      f.rest();
      pose.sit(f, { knee: 1.75, splay: 0.35, lean: 0.12 });
      f.bones[B.head].rotation.y = 0.35 * Math.sin(t * 0.3);
      f.bones[B.head].rotation.x = 0.1;
      // one hand on the knee, the other holding up a mango to the drinkers above
      const lift = smooth(0.2, 0.4, (t % 9) / 9) * smooth(0.85, 0.65, (t % 9) / 9);
      reach(f, 'L', v(0.17, 0.95, 0.35), { roll: 0.2 });
      reach(f, 'R', v(-0.2, 1.0 + 0.45 * lift, 0.35 + 0.1 * lift), { elbow: v(-1, -0.6, -0.2), roll: -0.4 });
      f.hold('R', 0.7);
    });
    const mango = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6).scale(1, 0.9, 1.2), mats.plain(0xf0a030, 0.45));
    mango.position.set(0, -0.07, 0.03);
    folk.attach(f.bones[B.handR], mango);
  }

  // --- the jolly boat rowing a passenger in from the reef and back ----------------------------------------------------------
  const rowA = v(8.3, 0, 7.6);
  const rowB = v(5.2, 0, 3.75);
  const rower = place(buildShip(ctx, { kind: 'jolly', oars: 'none', hull: 0x8a3a2a, stripe: 0xd8c070, seed: 17 }), rowB.x, rowB.z, 0);
  const SEAT_X = -0.21;
  const SEAT_Y = 0.25;
  const fr = crew(rower, find(sailor, (s) => s.hat === 'bandana' && s.rolled === true, 400), SEAT_X, SEAT_Y - pose.SEAT, 0, -Math.PI / 2);
  const passenger = crew(rower, find(pirateCaptain, (s) => s.hat === 'tricorn' && !s.peg && !s.parrot, 410), -1.3, 0.24 - pose.SEAT, 0, Math.PI / 2);
  const oarMat = mats.plain(0xffffff, 0.6);
  const oars = [flatten(propOar(2.2), oarMat), flatten(propOar(2.2), oarMat)];
  group.add(...oars);
  const gun = 0.43;
  const hbw = rower.halfBeam(SEAT_X - 0.3, gun) || 0.62;
  const locks = [v(SEAT_X - 0.3, gun + 0.03, hbw + 0.02), v(SEAT_X - 0.3, gun + 0.03, -hbw - 0.02)];
  let rowT = 0;
  let along = 0;
  // the canoe of children, paddling round the west shallows
  const canoe = place(buildShip(ctx, { kind: 'canoe', oars: 'none', hull: 0x5a3a22, seed: 23 }), -4.5, 5.0, 0);
  const kids = [
    crew(canoe, find(harbourChild, (s) => s.dress === undefined && s.hat === 'none', 500), 0.69, 0.14 - pose.SEAT * 0.62, 0, Math.PI / 2),
    crew(canoe, find(harbourChild, (s) => s.dress !== undefined, 520), -0.69, 0.14 - pose.SEAT * 0.62, 0, Math.PI / 2),
  ];
  const paddles = [flatten(paddle(), oarMat), flatten(paddle(), oarMat)];
  group.add(...paddles);
  const rp = new THREE.Vector3();

  // the folk's meshes are in the boats now; their group only keeps the update
  for (const p of folk.pickables) pickables.push(p);

  return {
    group,
    pickables,
    sloop,
    update(t, dt) {
      for (const s of ships) s.update(t);
      // the raft bobs
      raftBody.position.y = 0.04 * Math.sin(t * 1.1) + 0.015 * Math.sin(t * 2.3);
      raftBody.rotation.x = 0.02 * Math.sin(t * 0.9 + 1);
      raftBody.rotation.z = 0.025 * Math.sin(t * 1.2);

      // --- the rowing boat: A → B, a rest, turn, B → A, a rest, turn --------------------------------------------------
      const T = 52;
      const u = t % T;
      let rowing = 0;
      let p: V3;
      let head: number;
      const dAB = rowB.clone().sub(rowA);
      const hAB = Math.atan2(-dAB.z, dAB.x);
      const path = (k: number) => {
        const q = rowA.clone().lerp(rowB, k);
        const side = v(-dAB.z, 0, dAB.x).normalize();
        return q.addScaledVector(side, Math.sin(k * Math.PI) * 0.7);
      };
      if (u < 18) {
        along = smooth(0, 1, u / 18) * 0.15 + (u / 18) * 0.85;
        p = path(along);
        const ahead = path(Math.min(1, along + 0.02));
        head = Math.atan2(-(ahead.z - p.z), ahead.x - p.x);
        rowing = 1;
      } else if (u < 23) {
        p = path(1);
        head = hAB;
      } else if (u < 26) {
        p = path(1);
        head = hAB + Math.PI * smooth(23, 26, u);
        rowing = 0.6;
      } else if (u < 44) {
        along = 1 - (smooth(0, 1, (u - 26) / 18) * 0.15 + ((u - 26) / 18) * 0.85);
        p = path(along);
        const ahead = path(Math.max(0, along - 0.02));
        head = Math.atan2(-(ahead.z - p.z), ahead.x - p.x);
        rowing = 1;
      } else if (u < 49) {
        p = path(0);
        head = hAB + Math.PI;
      } else {
        p = path(0);
        head = hAB + Math.PI + Math.PI * smooth(49, 52, u);
        rowing = 0.6;
      }
      rower.group.position.set(p.x, 0, p.z);
      rower.group.rotation.y = head;
      rowT += dt * (rowing > 0 ? 1 : 0.15);
      fr.rest();
      const hd = pose.row(fr, rowT, { rate: 2.0 });
      rower.group.updateMatrixWorld(true);
      const hl = fr.mesh.localToWorld(hd.L.clone());
      const hr = fr.mesh.localToWorld(hd.R.clone());
      const lw = locks.map((l) => rower.body.localToWorld(l.clone()));
      aimAlong(oars[0], hl, lw[0], 'z');
      aimAlong(oars[1], hr, lw[1], 'z');
      sea.ripples[0].set(p.x, p.z, 0, rowing ? 0.5 : 0.25);
      // the passenger sits with a hand on the gunwale, looking about
      passenger.rest();
      pose.sit(passenger, { knee: 1.4, lean: -0.05 });
      pose.idle(passenger, t, 3);
      reach(passenger, 'L', v(0.38, 0.95, 0.05), { roll: 0.4 });
      reach(passenger, 'R', v(-0.15, 0.95, 0.32), { roll: 0.2 });

      // --- the canoe: an easy loop round the west shallows -------------------------------------------------------------
      const w = t * 0.07;
      const cx = -4.4 + Math.cos(w) * 2.6;
      const cz = 6.1 + Math.sin(w) * 1.3;
      const tx = -Math.sin(w) * 2.6;
      const tz = Math.cos(w) * 1.3;
      canoe.group.position.set(cx, 0, cz);
      canoe.group.rotation.y = Math.atan2(-tz, tx);
      canoe.group.updateMatrixWorld(true);
      sea.ripples[1].set(cx, cz, 1.7, 0.4);
      kids.forEach((f, i) => {
        f.rest();
        pose.sit(f, { knee: 1.9, splay: 0.4, lean: 0.12 });
        // paddling on alternate sides, out of step with each other
        const ph = t * 1.9 + i * 1.6;
        const s = Math.floor(ph / (Math.PI * 2 * 3)) % 2 ? 1 : -1;
        const st = 0.5 + 0.5 * Math.sin(ph);
        // top hand across the body, lower hand out over the gunwale; the blade goes in forward and comes out aft
        const top = v(-s * 0.04, 1.5 - 0.08 * st, 0.18 + 0.12 * (1 - st));
        const low = v(s * 0.5, 1.12 - 0.04 * st, 0.55 - 0.7 * st);
        reach(f, s > 0 ? 'R' : 'L', top, { roll: 0.3 });
        reach(f, s > 0 ? 'L' : 'R', low, { roll: -0.3 });
        f.hold('L');
        f.hold('R');
        f.bones[B.spine].rotation.y = s * 0.2 * (st - 0.5);
        const a = f.mesh.localToWorld(top.clone());
        const b = f.mesh.localToWorld(low.clone());
        const d = b.clone().sub(a).normalize();
        rp.copy(b).addScaledVector(d, 0.62);
        aimAlong(paddles[i], rp, a, 'y');
      });
      folk.update(t, dt);
    },
  };
}
