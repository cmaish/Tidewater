import { THREE, B, pose, reach, smooth, soldier, fisher, marketWoman, harbourChild, sailor, aimAlong, propOar, buildShip, type Figure, type Ship, type SceneContext, type Townsfolk } from '../../common';
import type { Fort } from './fort';
import type { Town } from './town';
import { gunPhase } from './gun';
import { TOP, h } from './terrain';

/**
 * The fort's people and the cove's: two soldiers bringing the flag down the staff at sunset (one on the halyard,
 * one saluting, both gathering the flag when it comes down), the sentry at the salient with his musket grounded,
 * a soldier asleep against the magazine wall who jerks awake at the gun; and below, two fishing canoes paddling
 * home side by side (and out again later), a fisher hauling a canoe up the slipway, a woman at her door, a child
 * on the jetty, an old man fishing off its head.
 */

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** A musket: stock, barrel and ramrod, along +y from the butt (origin), 1.45 long. */
export function propMusket(): THREE.Group {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0x5a3a22, roughness: 0.6 });
  const iron = new THREE.MeshStandardMaterial({ color: 0x2a2a2c, roughness: 0.4, metalness: 0.8 });
  const brass = new THREE.MeshStandardMaterial({ color: 0xb89040, roughness: 0.35, metalness: 0.9 });
  const butt = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.32, 0.11).translate(0, 0.16, 0.0), wood);
  const stock = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.026, 0.95, 6).translate(0, 0.32 + 0.475, 0.025), wood);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.013, 1.12, 7).translate(0, 0.33 + 0.56, 0.045), iron);
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.02, 0.12).translate(0, 0.005, 0), brass);
  const lock = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.08, 0.03).translate(0, 0.38, 0.03), iron);
  for (const m of [butt, stock, barrel, plate, lock]) {
    m.castShadow = true;
    g.add(m);
  }
  return g;
}

export interface Folk {
  canoes: Ship[];
  update(t: number, dt: number): void;
}

export function buildFolk(ctx: SceneContext, folk: Townsfolk, fort: Fort, town: Town, scene: THREE.Object3D): Folk {
  const parts: ((t: number, dt: number) => void)[] = [];
  const ropeMat = new THREE.MeshStandardMaterial({ color: 0xd8ccb0, roughness: 0.9 });
  const line = () => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 1, 4).translate(0, 0.5, 0), ropeMat);
    scene.add(m);
    return (a: THREE.Vector3, b: THREE.Vector3) => {
      m.position.copy(a);
      const d = b.clone().sub(a);
      m.scale.set(1, Math.max(0.001, d.length()), 1);
      m.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize());
    };
  };
  const toFig = (f: Figure, p: THREE.Vector3) => f.mesh.worldToLocal(p.clone());
  const toW = (f: Figure, p: THREE.Vector3) => f.mesh.localToWorld(p.clone());
  const face = (from: THREE.Vector3, to: THREE.Vector3) => Math.atan2(to.x - from.x, to.z - from.z);

  // --- The flag party ------------------------------------------------------------------------------------------------------
  {
    const { foot, top, flag } = fort.staff;
    const FH = 1.05;
    const low = TOP + 1.95;
    // a 64-second round: at the top, slowly down, gathered at the foot, back up briskly, at the top again
    const flagY = (u: number) => (u < 6 ? top : u < 30 ? THREE.MathUtils.lerp(top, low, smooth(6, 30, u)) : u < 38 ? low : u < 48 ? THREE.MathUtils.lerp(low, top, smooth(38, 48, u)) : top);
    const cyc = (t: number) => (((t + 4) % 64) + 64) % 64;
    const truck = V(foot.x + 0.06, top + 0.12, foot.z);
    const ropeAt = (y: number) => V(foot.x + 0.08, y, foot.z + 0.07);
    const hp = V(foot.x + 0.5, TOP, foot.z + 0.34);
    const sp = V(foot.x - 0.42, TOP, foot.z + 0.7);
    const hauler = folk.figure(soldier(41), hp.x, hp.y, hp.z, face(hp, ropeAt(0)));
    const saluter = folk.figure(soldier(42), sp.x, sp.y, sp.z, face(sp, V(foot.x + 0.3, 0, foot.z)));
    const upLine = line();
    const fall = line();
    const down = line();
    parts.push((t) => {
      const u = cyc(t);
      const y = flagY(u);
      flag.position.y = y;
      // a flag coming down hangs more than it flies
      const moving = (u > 6 && u < 30) || (u > 38 && u < 48);
      flag.scale.set(1, 1, 1);
      flag.rotation.z = u > 29 && u < 39 ? -0.9 * smooth(29, 31, u) * (1 - smooth(37, 39, u)) : 0;
      upLine(truck, V(foot.x + 0.06, y, foot.z));
      down(V(foot.x + 0.06, y - FH, foot.z), fort.staff.cleat);
      // the hauler works the halyard hand over hand while it moves, holds it still otherwise
      {
        const f = hauler;
        f.rest();
        pose.idle(f, t, 5);
        f.mesh.updateMatrixWorld(true);
        const b = f.bones;
        const k = moving ? 1 : 0.25;
        const s = Math.sin(t * 2.4);
        const ya = 1.42 + 0.22 * k * s;
        const yb = 1.42 - 0.22 * k * s;
        const r = toFig(f, ropeAt(TOP));
        b[B.spine].rotation.x = -0.06;
        b[B.head].rotation.x = -0.35;
        reach(f, 'L', V(r.x + 0.03, ya, r.z - 0.03), { elbow: V(0.8, -0.5, -0.2), roll: 0.3 });
        reach(f, 'R', V(r.x - 0.03, yb, r.z - 0.03), { elbow: V(-0.8, -0.5, -0.2), roll: -0.3 });
        f.hold('L');
        f.hold('R');
        fall(truck, toW(f, V(r.x, Math.min(ya, yb) - 0.05, r.z - 0.03)));
      }
      // the other salutes while the flag moves, and gathers it in at the foot
      {
        const f = saluter;
        f.rest();
        pose.idle(f, t, 6);
        const b = f.bones;
        const gather = smooth(29, 31, u) * (1 - smooth(37, 39, u));
        const salute = moving ? smooth(6, 7, u) * (1 - smooth(29, 30, u)) + smooth(38, 39, u) * (1 - smooth(47, 48, u)) : 0;
        b[B.head].rotation.y *= 1 - salute;
        b[B.head].rotation.x = -0.25 * salute + 0.05;
        if (salute > 0.01) {
          reach(f, 'R', V(-0.2, 1.3, 0.15).lerp(V(-0.09, 1.69, 0.12), salute), { elbow: V(-1, 0.2, -0.1), roll: -1.2 * salute });
          b[B.armL].rotation.z = 0.05;
        } else if (gather > 0.01) {
          f.mesh.updateMatrixWorld(true);
          const c = toFig(f, V(foot.x + 0.55, low - FH * 0.5, foot.z + 0.15));
          b[B.spine].rotation.x = 0.25 * gather;
          reach(f, 'L', c.clone().add(V(0.12, 0.05, 0)), { elbow: V(0.9, -0.4, -0.2), roll: 0.5 });
          reach(f, 'R', c.clone().add(V(-0.12, -0.1, 0)), { elbow: V(-0.9, -0.4, -0.2), roll: -0.5 });
          f.hold('L');
          f.hold('R');
        }
      }
    });
  }

  // --- The sentry at the salient, musket grounded at his side -----------------------------------------------------------------
  {
    const P0 = fort.garita;
    const n = V(P0.x, 0, P0.z).normalize();
    void n;
    const inward = V(-0.64, 0, -0.77);
    const p = V(P0.x, TOP, P0.z).addScaledVector(inward, 2.05);
    const f = folk.figure(soldier(44), p.x, p.y, p.z, Math.atan2(-inward.x, -inward.z) - 0.35);
    const musket = propMusket();
    scene.add(musket);
    parts.push((t) => {
      f.rest();
      pose.idle(f, t, 7);
      const b = f.bones;
      // now and then he looks along the wall toward the gun when it fires
      const g = gunPhase(t);
      const look = g < 3 ? smooth(0.1, 0.5, g) * (1 - smooth(2.2, 3, g)) : 0;
      b[B.head].rotation.y = b[B.head].rotation.y * (1 - look) + 0.9 * look;
      f.mesh.updateMatrixWorld(true);
      const grip = V(-0.2, 1.12, 0.08);
      reach(f, 'R', grip, { elbow: V(-0.9, -0.5, -0.2), roll: -0.1 });
      f.hold('R');
      b[B.armL].rotation.z = 0.06;
      aimAlong(musket, toW(f, V(-0.24, 0.0, 0.1)), toW(f, V(-0.2, 1.45, 0.06)), 'y');
    });
  }

  // --- The soldier asleep against the magazine wall -------------------------------------------------------------------------
  {
    const door = fort.magazineDoor;
    const yaw = fort.magazineYaw;
    const along = V(Math.cos(yaw), 0, -Math.sin(yaw));
    const out = V(Math.sin(yaw), 0, Math.cos(yaw));
    // his back to the wall, west of the door, legs out on the flags
    const wall = door.clone().addScaledVector(out, -0.6);
    const p = wall.clone().addScaledVector(along, -0.92).addScaledVector(out, 0.3);
    const f = folk.figure(soldier(45), p.x, TOP - pose.SEAT + 0.02, p.z, yaw);
    const musket = propMusket();
    scene.add(musket);
    aimAlong(musket, wall.clone().addScaledVector(along, -1.42).addScaledVector(out, 0.28).setY(TOP), wall.clone().addScaledVector(along, -1.5).addScaledVector(out, 0.03).setY(TOP + 1.42), 'y');
    parts.push((t) => {
      f.rest();
      pose.sit(f, { knee: 0.22, splay: 0.16, lean: -0.32 });
      const b = f.bones;
      // one knee drawn up
      b[B.thighL].rotation.x = -Math.PI / 2 + 0.55;
      b[B.shinL].rotation.x = 1.2;
      // asleep: head on his chest, slow breathing; the gun wakes him, and he settles again
      const g = gunPhase(t);
      const awake = g < 6 ? smooth(0.05, 0.25, g) * (1 - smooth(2.5, 6, g)) : 0;
      b[B.chest].rotation.x = 0.16 * (1 - awake) + 0.03 * Math.sin(t * 0.9);
      b[B.head].rotation.x = THREE.MathUtils.lerp(0.95 + 0.04 * Math.sin(t * 0.9 + 0.5), -0.1, awake);
      b[B.head].rotation.y = 0.35 * awake * Math.sin(t * 3);
      b[B.head].rotation.z = 0.15 * (1 - awake);
      f.mesh.updateMatrixWorld(true);
      // hands folded on his belly
      reach(f, 'L', V(-0.02, 1.0, 0.2), { elbow: V(1, -0.3, 0.2), roll: 0.6 });
      reach(f, 'R', V(0.03, 0.98, 0.22), { elbow: V(-1, -0.3, 0.2), roll: -0.6 });
      f.hold('L', 0.4);
      f.hold('R', 0.4);
    });
  }

  // --- Two fishing canoes, paddling home side by side, resting on the beach, then out again ----------------------------------
  const canoes: Ship[] = [];
  {
    const routes = [
      [V(5.0, 0, -3.56), V(4.9, 0, -1.0), V(4.3, 0, 2.3), V(2.6, 0, 5.1), V(0.8, 0, 6.5)],
      [V(7.0, 0, -3.66), V(6.2, 0, -1.2), V(4.6, 0, 1.4), V(2.0, 0, 3.8), V(-0.8, 0, 5.4)],
    ];
    // the round: in (60 s), resting on the sand (14), backing off (6), turning (6), out (54), turning at sea (6)
    const T = 146;
    routes.forEach((pts, ci) => {
      const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
      // (rides on the water rather than in it: the sea paints surf over anything just under its surface, see the report)
      const ship = buildShip(ctx, { kind: 'canoe', oars: 'none', seed: 300 + ci, hull: ci ? 0x5a3a24 : 0x6a4a2e, float: false });
      const S = 0.82;
      ship.group.scale.setScalar(S);
      scene.add(ship.group);
      canoes.push(ship);
      const heading = (s: number) => {
        const d = curve.getTangentAt(Math.min(0.999, Math.max(0.001, s)));
        return Math.atan2(-d.z, d.x);
      };
      const crew = [fisher(60 + ci * 2), fisher(61 + ci * 2)];
      const seats = [0.62, -0.62];
      const figs = crew.map((st) => folk.figure(st, 0, 0, 0, 0));
      const paddles = figs.map(() => {
        const p = propOar(1.3);
        scene.add(p);
        return p;
      });
      const offset = ci * 4;
      const lerpA = (a: number, b: number, k: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
      parts.push((t) => {
        const c = (((t + 20 + offset) % T) + T) % T;
        let s: number;
        let ry: number;
        let paddling = 1;
        if (c < 60) {
          s = 1 - smooth(0, 60, c) * 0.98 - (c / 60) * 0.02;
          s = 1 - (c / 60) ** 0.9;
          ry = heading(s) + Math.PI;
          paddling = 1 - smooth(56, 60, c);
        } else if (c < 74) {
          s = 0;
          ry = heading(0) + Math.PI;
          paddling = 0;
        } else if (c < 80) {
          s = 0.06 * smooth(74, 80, c);
          ry = heading(0) + Math.PI;
          paddling = 0.6;
        } else if (c < 86) {
          s = 0.06 + 0.02 * smooth(80, 86, c);
          ry = lerpA(heading(0.06) + Math.PI, heading(0.08), smooth(80, 86, c));
        } else if (c < 140) {
          s = 0.08 + 0.92 * ((c - 86) / 54);
          ry = heading(s);
        } else {
          s = 1;
          ry = lerpA(heading(1), heading(1) + Math.PI, smooth(140, 146, c));
        }
        const p = curve.getPointAt(Math.min(1, Math.max(0, s)));
        ship.group.position.set(p.x, ship.draft * S + 0.035, p.z);
        ship.group.rotation.y = ry;
        ship.body.rotation.x = Math.sin(t * 0.9 + ci) * 0.025;
        ship.body.rotation.z = Math.sin(t * 0.6 + ci * 2) * 0.012;
        ship.group.updateMatrixWorld(true);
        figs.forEach((f, k) => {
          const seat = ship.body.localToWorld(V(seats[k] * 1.05, 0.14, 0));
          f.mesh.position.set(seat.x, seat.y + 0.02 - pose.SEAT, seat.z);
          f.mesh.rotation.y = ry + Math.PI / 2;
          f.rest();
          pose.sit(f, { knee: 0.9, splay: 0.28, lean: 0.12 });
          f.mesh.updateMatrixWorld(true);
          const side = (k === 0) !== (ci === 1) ? 1 : -1;
          const ph = t * 3.6 + k * 0.4 + ci * 1.3;
          const q = (ph / (Math.PI * 2)) % 1;
          // the blade: in the water from forward to back, then out and forward again
          const pull = q < 0.6 ? q / 0.6 : 1 - (q - 0.6) / 0.4;
          const inWater = q < 0.6 ? 1 : 0;
          const bz = THREE.MathUtils.lerp(0.55, -0.35, pull) * paddling + (1 - paddling) * 0.1;
          const by = paddling > 0.05 ? THREE.MathUtils.lerp(1.08, 0.58, inWater * paddling) : 1.0;
          const blade = V(side * (0.42 + 0.1 * paddling), by, bz);
          const topP = V(-side * 0.04, paddling > 0.05 ? 1.48 : 1.02, bz + 0.12 * paddling);
          const b = f.bones;
          b[B.chest].rotation.y = side * (0.25 - 0.4 * pull) * paddling;
          b[B.spine].rotation.x = 0.12 + 0.12 * pull * paddling;
          const dir = blade.clone().sub(topP).normalize();
          const lower = topP.clone().addScaledVector(dir, 0.5);
          reach(f, side > 0 ? 'R' : 'L', topP.clone().addScaledVector(dir, 0.04), { elbow: V(-side * 0.8, -0.3, -0.3), roll: 0 });
          reach(f, side > 0 ? 'L' : 'R', lower, { elbow: V(side * 0.9, -0.5, -0.2), roll: 0 });
          f.hold('L');
          f.hold('R');
          aimAlong(paddles[k], toW(f, topP), toW(f, blade.clone().addScaledVector(dir, 0.2)), 'z');
        });
      });
    });
  }

  // --- On the slipway: a canoe half hauled up, a fisher heaving on its painter ---------------------------------------------------
  {
    const c = buildShip(ctx, { kind: 'canoe', oars: 'shipped', seed: 310, float: false, hull: 0x7a5434 });
    c.group.scale.setScalar(0.7);
    const sx = town.slipway.x;
    c.group.position.set(sx, town.slipwayY(-4.9) + 0.12, -4.9);
    c.group.rotation.y = Math.PI / 2;
    c.group.rotation.z = 0;
    // its bow up the slope (bow +x → −z)
    c.group.rotation.set(0, Math.PI / 2, 0);
    c.group.rotateZ(Math.atan2(town.slipwayY(-6.2) - town.slipwayY(-3.6), 2.6));
    scene.add(c.group);
    canoes.push(c);
    c.group.updateMatrixWorld(true);
    const bow = c.body.localToWorld(V(2.25, 0.2, 0));
    const hp = V(sx + 0.75, 0, -7.0);
    const f = folk.figure(fisher(70), hp.x, h(hp.x, hp.z) + 0.01, hp.z, Math.atan2(bow.x - hp.x, bow.z - hp.z));
    const painter = line();
    const tail = line();
    parts.push((t) => {
      f.rest();
      f.mesh.updateMatrixWorld(true);
      // the rope comes up from the bow to the hands at the waist, and trails behind on the stones
      pose.haul(f, t, V(0, 0.9, 1.2), V(0, 0.85, -1.0));
      f.mesh.updateMatrixWorld(true);
      const hands = toW(f, V(0, 0.9, 0.34));
      painter(bow, hands);
      tail(hands, toW(f, V(0.08, 0.04, -0.9)));
    });
  }

  // --- The cove: a woman at her door, a child on the jetty edge, an old man fishing off the head ----------------------------
  {
    const d = town.doors[2];
    const f = folk.figure(marketWoman(80), d.p.x, d.p.y, d.p.z, d.ry + 0.4);
    parts.push((t) => {
      f.rest();
      pose.idle(f, t, 8);
      // hand on the door frame, looking out at the bay
      reach(f, 'R', V(-0.3, 1.15, 0.0), { elbow: V(-1, 0, -0.2), roll: -0.3 });
      f.hold('R', 0.5);
      f.bones[B.armL].rotation.z = 0.15;
      f.bones[B.foreL].rotation.x = -0.9;
    });
  }
  {
    const { a, b, y } = town.jetty;
    const dir = b.clone().sub(a).normalize();
    const side = V(dir.z, 0, -dir.x);
    const p = a.clone().lerp(b, 0.55).addScaledVector(side, -0.42);
    const f = folk.figure(harbourChild(81), p.x, y + 0.03 - pose.SEAT * 0.82, p.z, Math.atan2(-side.x, -side.z));
    f.mesh.scale.setScalar(f.mesh.scale.x);
    parts.push((t) => {
      f.rest();
      pose.sit(f, { knee: 1.45, lean: 0.08 });
      const b = f.bones;
      // feet swinging over the water
      b[B.shinL].rotation.x = 1.35 + 0.35 * Math.sin(t * 2.1);
      b[B.shinR].rotation.x = 1.35 + 0.35 * Math.sin(t * 2.1 + 2.2);
      b[B.armL].rotation.z = 0.35;
      b[B.armR].rotation.z = -0.35;
      b[B.head].rotation.y = 0.3 * Math.sin(t * 0.3);
    });
    // the old man at the head, a pole over the water
    const q = b.clone().addScaledVector(dir, -0.35).addScaledVector(side, 0.12);
    const g = folk.figure(sailor(83), q.x, y + 0.03, q.z, Math.atan2(dir.x, dir.z) + 0.25);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.016, 2.4, 5).translate(0, 1.2, 0), new THREE.MeshStandardMaterial({ color: 0x8a7048, roughness: 0.7 }));
    pole.castShadow = true;
    scene.add(pole);
    const fishLine = line();
    parts.push((t) => {
      g.rest();
      pose.idle(g, t, 9);
      g.bones[B.spine].rotation.x = 0.08;
      g.mesh.updateMatrixWorld(true);
      const jig = 0.04 * Math.max(0, Math.sin(t * 0.7)) ** 8;
      const butt = V(-0.08, 0.95, 0.12);
      const tip = V(0.15, 2.05 + jig * 4, 2.2);
      const d2 = tip.clone().sub(butt).normalize();
      reach(g, 'R', butt.clone().addScaledVector(d2, 0.12), { elbow: V(-1, -0.5, 0), roll: -0.4 });
      reach(g, 'L', butt.clone().addScaledVector(d2, 0.45), { elbow: V(1, -0.6, 0), roll: 0.4 });
      g.hold('L');
      g.hold('R');
      const bw = toW(g, butt);
      const tw = toW(g, tip);
      aimAlong(pole, bw, tw, 'y');
      fishLine(tw, V(tw.x, -0.05, tw.z));
    });
  }

  return {
    canoes,
    update(t, dt) {
      for (const p of parts) p(t, dt);
    },
  };
}
