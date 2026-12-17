import { THREE, B, Batch, M, canvas, fisher, harbourChild, pose, reach, rod, sailor, shipwright, smooth, smuggler, toTexture, townsfolk, type Figure, type Materials, type Ship, type Style, type Townsfolk } from '../../common';
import { pump, type Shed } from './shed';
import { ADZE, CAPSTAN, CARVE, JETTY, ROUND, SAW, SLIP_Z, STEAM, TAR, h } from './layout';
import type { HullFrame, Works } from './works';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const UP = new THREE.Vector3(0, 1, 0);

/** The first seed from `start` whose style passes the test. */
function find(make: (seed: number) => Style, test: (s: Style) => boolean, start = 1): Style {
  for (let s = start; s < start + 4000; s++) {
    const st = make(s);
    if (test(st)) return st;
  }
  return make(start);
}

/** Point an object's +y from a toward b (both in its parent's space). */
function aim(o: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3): void {
  o.position.copy(a);
  const d = b.clone().sub(a);
  const len = d.length();
  if (len > 1e-6) o.quaternion.setFromUnitVectors(UP, d.divideScalar(len));
}

/** A world point in a figure's own space (its parents brought up to date first). */
function local(f: Figure, p: THREE.Vector3): THREE.Vector3 {
  f.mesh.updateWorldMatrix(true, false);
  return f.mesh.worldToLocal(p.clone());
}

/** Raise, strike, follow through: 1 raised … 0 at the blow. */
function blow(t: number, period: number, phase = 0): number {
  const u = (((t + phase) / period) % 1 + 1) % 1;
  if (u < 0.55) return smooth(0, 0.55, u);
  if (u < 0.68) return 1 - smooth(0.55, 0.68, u) ** 0.7;
  return 0;
}

/** A direction in the figure's y–z plane: 0 straight ahead, π/2 straight up. */
const dirAt = (th: number, x = 0) => V(x, Math.sin(th), Math.cos(th)).normalize();

export interface Crew {
  folk: Townsfolk;
  group: THREE.Group;
  pickables: THREE.Object3D[];
  update(t: number, dt: number): void;
}

/**
 * The yard's people, all at work: two sawyers at the pit saw, an adzer dressing a timber, the carver at the dolphin,
 * caulkers and a treenail driver on the stages, a hand at the capstan, the steam box's stoker, a tar boiler, the
 * smith and his striker at the bellows, two hands carrying planks, the master with his draught, a boy fishing off the
 * jetty, and on the finished sloop a painter in a bosun's chair with a hand tending his line.
 */
export function buildCrew(mats: Materials, w: Works, shed: Shed, hull: HullFrame, moored: Ship): Crew {
  const folk = townsfolk();
  const group = new THREE.Group();
  const pickables: THREE.Object3D[] = [];
  const toolMat = mats.plain(0xffffff, 0.55, 0.15);
  const tool = (build: (b: Batch) => void, cast = false): THREE.Mesh => {
    const b = new Batch();
    build(b);
    return b.mesh(toolMat, cast, false);
  };
  const WOODC = 0x8a6440;
  const IRONC = 0x3a3a3c;
  const STEELC = 0x8a8e92;
  // tools, each along its own +y from where the hand holds it
  const mallet = () =>
    tool((b) => {
      b.add(new THREE.CylinderGeometry(0.012, 0.014, 0.2, 6).translate(0, 0.1, 0), null, { color: WOODC });
      b.add(new THREE.CylinderGeometry(0.042, 0.048, 0.11, 10).translate(0, 0.255, 0), null, { color: 0x6a4a2c });
    });
  const chisel = (wide = false) =>
    tool((b) => {
      b.add(new THREE.CylinderGeometry(0.014, 0.016, 0.1, 6).translate(0, 0.05, 0), null, { color: WOODC });
      b.add(new THREE.BoxGeometry(wide ? 0.04 : 0.016, 0.12, 0.006).translate(0, 0.16, 0), null, { color: STEELC });
    });
  const longTool = (len: number, head: (b: Batch) => void, r = 0.016) =>
    tool((b) => {
      b.add(new THREE.CylinderGeometry(r, r * 1.15, len, 6).translate(0, len / 2, 0), null, { color: WOODC });
      head(b);
    }, true);

  // --- the pit saw: the top sawyer on the log, the pitman under it ---------------------------------------------------
  const logTop = SAW.top + 0.27 + 0.255;
  {
    const top = folk.figure(find(shipwright, (s) => s.hat === 'knit' && s.apron === undefined, 11), SAW.cut + 0.36, logTop - 0.012, SAW.z, -Math.PI / 2);
    const pit = folk.figure(find(sailor, (s) => s.hat === 'bandana' && s.legs === 'rolled', 21), SAW.cut - 0.36, h(SAW.cut - 0.36, SAW.z), SAW.z, Math.PI / 2);
    const hands = (f: Figure, p: THREE.Vector3, opts: { elbowOut: number; roll: number }) => {
      w.saw.updateWorldMatrix(true, false);
      const a = local(f, w.saw.localToWorld(p.clone().setZ(0.17)));
      const b = local(f, w.saw.localToWorld(p.clone().setZ(-0.17)));
      const [L, R] = a.x > b.x ? [a, b] : [b, a];
      reach(f, 'L', L, { elbow: V(opts.elbowOut, -0.5, -0.4), roll: opts.roll });
      reach(f, 'R', R, { elbow: V(-opts.elbowOut, -0.5, -0.4), roll: opts.roll });
      f.hold('L');
      f.hold('R');
    };
    folk.animate((t) => {
      const k = 0.5 + 0.5 * Math.sin(t * 2.3); // 1: the saw at the top of its stroke
      top.rest();
      const tb = top.bones;
      tb[B.spine].rotation.x = 0.28 + 0.3 * (1 - k);
      tb[B.chest].rotation.x = 0.1;
      tb[B.head].rotation.x = 0.35;
      tb[B.hips].position.y -= 0.05 * (1 - k);
      tb[B.thighL].rotation.set(-0.35 * (1 - k) - 0.1, 0, 0.12);
      tb[B.thighR].rotation.set(-0.35 * (1 - k) - 0.1, 0, -0.12);
      tb[B.shinL].rotation.x = tb[B.shinR].rotation.x = 0.6 * (1 - k) + 0.15;
      hands(top, w.sawTop, { elbowOut: 0.7, roll: 0.2 });
      pit.rest();
      const pb = pit.bones;
      pb[B.spine].rotation.x = -0.06 + 0.1 * (1 - k);
      pb[B.head].rotation.x = 0.25;
      pb[B.thighL].rotation.x = -0.18;
      pb[B.shinL].rotation.x = 0.18;
      pb[B.thighR].rotation.x = 0.12;
      hands(pit, w.sawBox, { elbowOut: 0.9, roll: -0.3 });
    });
  }

  // --- the adzer, bent over a timber on low trestles ---------------------------------------------------------------
  {
    const f = folk.figure(find(shipwright, (s) => s.apron !== undefined && s.hat === 'none', 31), ADZE.x - 0.3, h(ADZE.x - 0.3, ADZE.z - 0.5), ADZE.z - 0.5, 0);
    const adze = longTool(0.46, (b) => {
      b.add(new THREE.BoxGeometry(0.075, 0.014, 0.15), M(0, 0.46, 0.06, 0, 0.15), { color: STEELC });
      b.add(new THREE.BoxGeometry(0.03, 0.05, 0.04), M(0, 0.46, -0.005), { color: IRONC });
    });
    f.mesh.add(adze);
    const Hd = V(-0.04, 0.98, 0.36);
    const Hu = V(-0.04, 1.36, 0.22);
    folk.animate((t) => {
      f.rest();
      const s = blow(t, 1.7);
      const b = f.bones;
      b[B.spine].rotation.x = 0.5 + 0.2 * (1 - s);
      b[B.chest].rotation.x = 0.12;
      b[B.head].rotation.x = 0.4;
      b[B.hips].position.y -= 0.06;
      b[B.thighL].rotation.set(-0.45, 0, 0.18);
      b[B.shinL].rotation.x = 0.5;
      b[B.thighR].rotation.set(0.05, 0, -0.12);
      b[B.shinR].rotation.x = 0.25;
      const H = Hd.clone().lerp(Hu, s);
      const d = dirAt(-0.95 + 2.85 * s);
      aim(adze, H, H.clone().add(d));
      reach(f, 'R', H.clone().addScaledVector(d, 0.04), { elbow: V(-0.8, -0.4, -0.5), roll: 0.2 });
      reach(f, 'L', H.clone().addScaledVector(d, 0.15).add(V(0.02, 0, 0)), { elbow: V(0.8, -0.4, -0.5), roll: 0.2 });
      f.hold('L');
      f.hold('R');
    });
  }

  // --- mallet and chisel work: the carver, two caulkers --------------------------------------------------------------
  const tapWork = (f: Figure, work: () => THREE.Vector3, o: { rate: number; phase: number; bend: number; wide?: boolean }) => {
    const ch = chisel(o.wide);
    const ml = mallet();
    f.mesh.add(ch, ml);
    folk.animate((t) => {
      f.rest();
      const b = f.bones;
      b[B.spine].rotation.x = o.bend;
      b[B.head].rotation.x = 0.3 + o.bend * 0.3;
      b[B.thighR].rotation.x = 0.1;
      b[B.thighL].rotation.x = -0.12;
      const W = work();
      const d = V(-0.3, -0.35, 0.88).normalize();
      const base = W.clone().addScaledVector(d, -0.22);
      aim(ch, base, W);
      reach(f, 'L', base.clone().addScaledVector(d, 0.05), { elbow: V(0.8, -0.6, -0.3), roll: 0.3 });
      const lift = blow(t, 1 / o.rate, o.phase);
      const R = base.clone().add(V(-0.22, 0.04 + 0.08 * lift, -0.08 - 0.04 * lift));
      aim(ml, R, base.clone().add(V(0, 0.03 + 0.3 * lift, -0.02 - 0.1 * lift)));
      reach(f, 'R', R, { elbow: V(-0.8, -0.5, -0.4), roll: 0.1 });
      f.hold('L');
      f.hold('R');
    });
  };
  // the carver, at the dolphin's flank
  {
    const f = folk.figure(find(shipwright, (s) => s.hat === 'none' && s.hair !== 'bald' && s.apron !== undefined, 41), CARVE.x + 0.18, h(CARVE.x + 0.18, CARVE.z - 0.62), CARVE.z - 0.62, 0);
    const Wl = V(0.04, 0.98, 0.46);
    tapWork(f, () => Wl, { rate: 1.3, phase: 0, bend: 0.32 });
  }
  // a point on the hull's side (world) at world x, at a height, toward one side
  const hullSide = (x: number, y: number, side: number) => {
    const ship = hull.ship;
    ship.body.updateWorldMatrix(true, false);
    const l = ship.body.worldToLocal(V(x, y, SLIP_Z));
    const hb = ship.halfBeam(l.x, l.y);
    return ship.body.localToWorld(V(l.x, l.y, side * hb));
  };
  const onStage = (yy: number) => yy + 0.024;
  const stageZ = (side: number) => SLIP_Z + side * 1.78;
  {
    const x = -2.1;
    const f = folk.figure(find(sailor, (s) => s.hat === 'knit' && s.stripe !== undefined, 51), x, onStage(w.stage1), stageZ(1), Math.PI);
    const p = hullSide(x, w.stage1 + 0.95, 1);
    const Wl = local(f, p).add(V(0, 0, -0.01));
    tapWork(f, () => Wl, { rate: 1.6, phase: 0.3, bend: 0.2, wide: true });
  }
  {
    const x = 0.9;
    const f = folk.figure(find(sailor, (s) => s.hat === 'none' && s.beard !== 'none', 61), x, onStage(w.stage1), stageZ(-1), 0);
    const p = hullSide(x, w.stage1 + 1.0, -1);
    const Wl = local(f, p).add(V(0, 0, -0.01));
    tapWork(f, () => Wl, { rate: 1.45, phase: 0.6, bend: 0.18, wide: true });
  }

  // --- on the upper stage, a borer at the auger, boring the frames for treenails ------------------------------------
  {
    const x = 1.6;
    const f = folk.figure(find(shipwright, (s) => s.hat === 'bandana' || s.hat === 'knit', 71), x, onStage(w.stage2), stageZ(1) + 0.1, Math.PI);
    const W = local(f, hullSide(x, w.stage2 + 0.7, 1));
    const auger = tool((b) => {
      b.add(new THREE.CylinderGeometry(0.01, 0.01, 0.3, 5).translate(0, 0.15, 0), null, { color: STEELC });
      b.add(new THREE.CylinderGeometry(0.018, 0.018, 0.36, 6).rotateZ(Math.PI / 2), null, { color: WOODC });
    }, true);
    f.mesh.add(auger);
    const H = W.clone().add(V(0, 0.02, -0.29));
    folk.animate((t) => {
      f.rest();
      const b = f.bones;
      b[B.spine].rotation.x = 0.14;
      b[B.head].rotation.x = 0.25;
      b[B.thighL].rotation.x = -0.3;
      b[B.shinL].rotation.x = 0.25;
      b[B.thighR].rotation.x = 0.2;
      // the T-handle turned back and forth, the shaft creeping in
      const psi = 1.0 * Math.sin(t * 2.4);
      const P = H.clone().add(V(0, 0, 0.03 * ((t * 0.1) % 1)));
      aim(auger, P, W);
      auger.rotateY(psi);
      const e = V(0.18, 0, 0).applyQuaternion(auger.quaternion);
      const l = P.clone().add(e);
      const r = P.clone().sub(e);
      const [L, R] = l.x > r.x ? [l, r] : [r, l];
      reach(f, 'L', L, { elbow: V(0.9, -0.4, -0.2), roll: 0.2 });
      reach(f, 'R', R, { elbow: V(-0.9, -0.4, -0.2), roll: 0.2 });
      f.hold('L');
      f.hold('R');
    });
  }

  // --- the capstan: a hand walks it round a few steps at a time, leaning on a bar -----------------------------------
  {
    const f = folk.figure(find(sailor, (s) => s.hat === 'tricorn' || s.hat === 'bandana', 81), CAPSTAN.x, 0, CAPSTAN.z, 0);
    let prev = w.capstan.rotation.y;
    let dist = 0;
    folk.animate((t) => {
      const a = w.capstan.rotation.y;
      const moved = Math.abs(a - prev);
      prev = a;
      dist += moved * 1.25;
      const cy = w.capstan.position.y + 0.88;
      const back = a + Math.PI - 0.24;
      const px = CAPSTAN.x + Math.cos(back) * 1.22;
      const pz = CAPSTAN.z - Math.sin(back) * 1.22;
      f.mesh.position.set(px, h(px, pz), pz);
      // facing along the way the bar end goes
      const tx = -Math.sin(a + Math.PI);
      const tz = -Math.cos(a + Math.PI);
      f.mesh.rotation.y = Math.atan2(tx, tz);
      f.rest();
      if (moved > 1e-5) pose.walk(f, (dist / 0.9) * Math.PI * 2, { stride: 0.7 });
      else pose.idle(f, t, 3);
      const b = f.bones;
      b[B.spine].rotation.x += 0.42;
      b[B.head].rotation.x = -0.25;
      const e = (r: number) => V(CAPSTAN.x + Math.cos(a + Math.PI) * r, cy, CAPSTAN.z - Math.sin(a + Math.PI) * r);
      reach(f, 'L', local(f, e(1.02)), { elbow: V(0.7, -0.6, -0.3), roll: -0.3 });
      reach(f, 'R', local(f, e(1.2)), { elbow: V(-0.7, -0.6, -0.3), roll: -0.3 });
      f.hold('L');
      f.hold('R');
    });
  }

  // --- the steam box's stoker, poking the fire under the boiler now and then -----------------------------------------
  {
    const fire = w.fireAt;
    const sx = fire.x + 0.05;
    const sz = STEAM.z + 0.85;
    const f = folk.figure(find(smuggler, (s) => s.coat === undefined && s.hat !== 'tricorn', 91), sx, h(sx, sz), sz, Math.PI);
    const poker = longTool(1.1, (b) => b.add(new THREE.BoxGeometry(0.02, 0.06, 0.02), M(0, 1.12, 0), { color: IRONC }), 0.012);
    f.mesh.add(poker);
    const F = local(f, fire);
    folk.animate((t) => {
      f.rest();
      const u = (t % 8) / 8;
      const bend = smooth(0.5, 0.6, u) * (1 - smooth(0.92, 1.0, u));
      const jab = bend * (0.5 + 0.5 * Math.sin(t * 5));
      const b = f.bones;
      if (bend < 0.05) pose.idle(f, t, 5);
      b[B.spine].rotation.x += 0.62 * bend;
      b[B.head].rotation.x = 0.2 + 0.3 * bend;
      b[B.hips].position.y -= 0.16 * bend;
      b[B.thighL].rotation.x = -0.7 * bend;
      b[B.thighR].rotation.x = -0.5 * bend;
      b[B.shinL].rotation.x = 1.0 * bend;
      b[B.shinR].rotation.x = 0.85 * bend;
      const Rh = V(-0.2, 0.86, 0.2).lerp(V(-0.08, 0.72, 0.42 + 0.08 * jab), bend);
      // standing, the poker rests on the sand by his foot; bent, it goes in under the boiler among the brands
      const tip = V(-0.32, 0.02, 0.5).lerp(F.clone().add(V(0, 0.04, -0.12 * jab)), smooth(0.2, 0.8, bend));
      aim(poker, Rh, tip);
      reach(f, 'R', Rh, { elbow: V(-0.6, -0.6, -0.4), roll: 0.1 });
      reach(f, 'L', V(0.14, 0.95, 0.12).lerp(V(0.12, 0.6, 0.3), bend), { elbow: V(0.8, -0.4, -0.3) });
      f.hold('R');
    });
  }

  // --- the tar boiler, stirring ---------------------------------------------------------------------------------------
  {
    const px = TAR.x;
    const pz = TAR.z;
    const py = h(px, pz);
    const f = folk.figure(find(fisher, (s) => s.dress === undefined && s.hat === 'straw', 101), px + 0.62, h(px + 0.62, pz), pz, -Math.PI / 2);
    const paddle = longTool(1.05, (b) => b.add(new THREE.BoxGeometry(0.07, 0.2, 0.015), M(0, 1.1, 0), { color: 0x2a201a }), 0.014);
    f.mesh.add(paddle);
    const pot = local(f, V(px, py + 0.5, pz));
    folk.animate((t) => {
      f.rest();
      const a = t * 1.4;
      const b = f.bones;
      b[B.spine].rotation.x = 0.25;
      b[B.head].rotation.x = 0.35;
      b[B.thighL].rotation.x = -0.15;
      const tip = pot.clone().add(V(0.09 * Math.cos(a), -0.02, 0.09 * Math.sin(a)));
      const Rh = tip.clone().add(V(-0.06, 0.72, -0.38)).add(V(0.05 * Math.cos(a), 0, 0.05 * Math.sin(a)));
      const d = tip.clone().sub(Rh).normalize();
      aim(paddle, Rh, tip.clone().addScaledVector(d, 0.1));
      reach(f, 'R', Rh, { elbow: V(-0.7, -0.5, -0.4) });
      reach(f, 'L', Rh.clone().addScaledVector(d, 0.3).add(V(0.04, 0, 0)), { elbow: V(0.7, -0.6, -0.2) });
      f.hold('L');
      f.hold('R');
    });
  }

  // --- the smith at the anvil, the striker at the bellows ----------------------------------------------------------------
  {
    const ax = shed.anvil.x;
    const az = shed.anvil.z;
    const f = folk.figure(find(shipwright, (s) => s.apron !== undefined && s.hat === 'none' && s.beard !== 'none', 111), ax + 0.6, h(ax + 0.6, az), az, -Math.PI / 2);
    const hammer = tool((b) => {
      b.add(new THREE.CylinderGeometry(0.012, 0.014, 0.3, 6).translate(0, 0.15, 0), null, { color: WOODC });
      b.add(new THREE.BoxGeometry(0.045, 0.045, 0.15), M(0, 0.31, 0.02), { color: IRONC });
    }, true);
    const tongs = tool((b) => {
      for (const s of [-1, 1]) b.add(rod(V(s * 0.012, 0, 0), V(s * 0.004, 0.42, 0), 0.007, 0.006, 4), null, { color: IRONC });
    });
    f.mesh.add(hammer, tongs);
    const bar = local(f, shed.bar);
    const cold = local(f, shed.bar.clone().add(V(0.26, 0, 0)));
    const head = bar.clone().add(V(0, 0.05, 0));
    const thD = -0.1;
    const Hd = head.clone().addScaledVector(dirAt(thD), -0.31).add(V(-0.02, 0, 0));
    const Hu = V(-0.16, 1.62, 0.12);
    folk.animate((t) => {
      f.rest();
      const s = blow(t, 0.95);
      const b = f.bones;
      b[B.spine].rotation.x = 0.22 + 0.1 * (1 - s);
      b[B.head].rotation.x = 0.42;
      b[B.thighL].rotation.x = -0.2;
      b[B.shinL].rotation.x = 0.15;
      b[B.thighR].rotation.x = 0.16;
      const H = Hd.clone().lerp(Hu, s);
      const d = dirAt(thD + 2.0 * s, -0.05);
      aim(hammer, H, H.clone().add(d));
      reach(f, 'R', H, { elbow: V(-0.8, -0.4, -0.5), roll: 0.2 });
      const Lh = cold.clone().add(V(0.1, 0.12, -0.22));
      aim(tongs, Lh, cold);
      reach(f, 'L', Lh, { elbow: V(0.8, -0.5, -0.4), roll: 0.3 });
      f.hold('L');
      f.hold('R');
    });
  }
  {
    shed.update(0);
    const hx = shed.handle.x;
    const hz = shed.handle.z + 0.48;
    const f = folk.figure(find(sailor, (s) => s.hat === 'none' && s.stripe !== undefined, 121), hx, h(hx, hz), hz, Math.PI);
    folk.animate((t) => {
      f.rest();
      const k = pump(t);
      const b = f.bones;
      b[B.spine].rotation.x = 0.05 + 0.25 * k;
      b[B.hips].position.y -= 0.06 * k;
      b[B.thighL].rotation.x = -0.25 * k;
      b[B.shinL].rotation.x = 0.35 * k;
      b[B.head].rotation.x = 0.1;
      const L = local(f, shed.handle.clone().add(V(-0.08, 0, 0)));
      const R = local(f, shed.handle.clone().add(V(0.08, 0, 0)));
      const [l, r] = L.x > R.x ? [L, R] : [R, L];
      reach(f, 'L', l, { elbow: V(0.8, -0.6, -0.2), roll: -0.4 });
      reach(f, 'R', r, { elbow: V(-0.8, -0.6, -0.2), roll: -0.4 });
      f.hold('L');
      f.hold('R');
    });
  }

  // --- two hands carrying planks round from the stacks, a plank on the right shoulder each --------------------------
  {
    const { x0, x1, z, r } = ROUND;
    const straight = x1 - x0;
    const L = 2 * straight + 2 * Math.PI * r;
    const at = (s: number): [number, number] => {
      s = ((s % L) + L) % L;
      if (s < straight) return [x0 + s, z + r];
      s -= straight;
      if (s < Math.PI * r) {
        const p = s / r;
        return [x1 + r * Math.sin(p), z + r * Math.cos(p)];
      }
      s -= Math.PI * r;
      if (s < straight) return [x1 - s, z - r];
      s -= straight;
      const p = s / r;
      return [x0 - r * Math.sin(p), z - r * Math.cos(p)];
    };
    const plankMesh = () =>
      tool((b) => b.add(new THREE.BoxGeometry(0.2, 0.04, 2.6), null, { color: 0xc8a878 }), true);
    for (let i = 0; i < 2; i++) {
      const st = i ? find(sailor, (s) => s.hat === 'bandana' && s.stripe === undefined, 131) : find(shipwright, (s) => s.hat === 'knit', 141);
      const f = folk.figure(st, x0, LAND_Y(x0, z), z, 0);
      const plank = plankMesh();
      folk.attach(f.bones[B.chest], plank);
      const speed = 0.62;
      folk.animate((t) => {
        const s = t * speed + (i * L) / 2;
        const [px, pz] = at(s);
        const [qx, qz] = at(s + 0.05);
        f.mesh.position.set(px, LAND_Y(px, pz), pz);
        f.mesh.rotation.y = Math.atan2(qx - px, qz - pz);
        f.rest();
        pose.walk(f, (s / 0.92) * Math.PI * 2, { stride: 0.75 });
        const c = pose.shoulderLoad(f, 'R', 0.035, t);
        plank.position.copy(c).add(V(-0.07, -0.01, 0.35));
      });
    }
  }

  // --- the master shipwright with the draught, looking from it to the hull ---------------------------------------------
  {
    const mx = -6.3;
    const mz = -1.75;
    const f = folk.figure(find(smuggler, (s) => s.coat === 'frock' && s.hat === 'tricorn', 151), mx, h(mx, mz), mz, 0.95);
    const [c, g] = canvas(256, 176);
    g.fillStyle = '#ece2c6';
    g.fillRect(0, 0, 256, 176);
    g.strokeStyle = '#2a4a8a';
    g.lineWidth = 2;
    // a sheer plan: sheer, keel, stem and sternpost, waterlines, stations (an invented sloop)
    g.beginPath();
    g.moveTo(20, 50);
    g.quadraticCurveTo(128, 66, 236, 40);
    g.stroke();
    g.beginPath();
    g.moveTo(34, 120);
    g.lineTo(206, 124);
    g.quadraticCurveTo(232, 104, 236, 40);
    g.moveTo(34, 120);
    g.lineTo(20, 50);
    g.stroke();
    g.lineWidth = 1;
    for (let i = 0; i < 4; i++) {
      g.beginPath();
      g.moveTo(26 + i * 2, 70 + i * 13);
      g.quadraticCurveTo(128, 82 + i * 12, 226 - i * 6, 66 + i * 14);
      g.stroke();
    }
    for (let i = 1; i < 9; i++) {
      g.beginPath();
      g.moveTo(20 + i * 24, 46 + Math.sin(i * 0.4) * 4);
      g.lineTo(22 + i * 24, 124);
      g.stroke();
    }
    g.fillStyle = '#2a4a8a';
    g.font = 'italic 14px Georgia, serif';
    g.fillText('sloop, 30 ft · sheer draught', 40, 158);
    const plan = new Batch();
    plan.add(new THREE.PlaneGeometry(0.46, 0.32).rotateZ(Math.PI), null, { color: 0xffffff });
    const planMesh = plan.mesh(mats.plain(0xffffff, 0.9, 0, { map: toTexture(c, false), side: THREE.DoubleSide }), true, false);
    f.mesh.add(planMesh);
    folk.animate((t) => {
      f.rest();
      pose.idle(f, t, 7);
      const look = smooth(0.55, 0.65, (t % 11) / 11) * (1 - smooth(0.9, 1, (t % 11) / 11));
      const b = f.bones;
      b[B.head].rotation.x = 0.5 * (1 - look) - 0.05 * look;
      b[B.head].rotation.y = 0.35 * look;
      const tilt = Math.PI / 2 + 0.5 - 0.4 * look;
      planMesh.position.set(0, 1.1 + 0.08 * look, 0.36);
      planMesh.rotation.set(-tilt, 0, 0);
      const side = V(0.23, 0, 0);
      reach(f, 'L', planMesh.position.clone().add(side).add(V(0.01, -0.02, 0)), { elbow: V(0.8, -0.6, -0.3), roll: 0.5 });
      reach(f, 'R', planMesh.position.clone().sub(side).add(V(-0.01, -0.02, 0)), { elbow: V(-0.8, -0.6, -0.3), roll: 0.5 });
      f.hold('L', 0.6);
      f.hold('R', 0.6);
    });
  }

  // --- a boy fishing off the end of the jetty, legs over the side ---------------------------------------------------------
  {
    const deckTop = JETTY.deck + 0.025;
    const st = find(harbourChild, (s) => s.dress === undefined && s.hat === 'knit', 161);
    const sc = st.scale ?? 0.62;
    const bx = JETTY.x1 - 0.45;
    const bz = JETTY.z + JETTY.w / 2 - 0.16;
    const f = folk.figure(st, bx, deckTop - pose.SEAT * sc, bz, 0.25);
    const rodLen = 2.0 / sc;
    const rodM = tool((b) => b.add(new THREE.CylinderGeometry(0.006, 0.018, rodLen, 5).translate(0, rodLen / 2, 0), null, { color: 0x8a7a4a }), true);
    f.mesh.add(rodM);
    const line = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 1, 3).translate(0, 0.5, 0), new THREE.MeshBasicMaterial({ color: 0xd8d8d0 }));
    const bob = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), new THREE.MeshStandardMaterial({ color: 0xc8281e, roughness: 0.5 }));
    group.add(line, bob);
    const grip = V(0, 0.98, 0.3);
    folk.animate((t) => {
      f.rest();
      pose.sit(f, { knee: 1.25, lean: 0.08 });
      const b = f.bones;
      b[B.shinL].rotation.x = 1.25 + 0.3 * Math.sin(t * 1.7);
      b[B.shinR].rotation.x = 1.25 + 0.3 * Math.sin(t * 1.7 + 2.4);
      b[B.head].rotation.x = 0.25;
      const twitch = Math.max(0, Math.sin(t * 0.7) - 0.92) * 4;
      const d = dirAt(0.62 + 0.15 * twitch);
      aim(rodM, grip, grip.clone().add(d));
      reach(f, 'R', grip.clone().addScaledVector(d, 0.04).add(V(-0.03, 0, 0)), { elbow: V(-0.6, -0.8, -0.3), roll: 0.3 });
      reach(f, 'L', grip.clone().addScaledVector(d, 0.2).add(V(0.03, 0, 0)), { elbow: V(0.6, -0.8, -0.3), roll: 0.3 });
      f.hold('L');
      f.hold('R');
      const tipW = f.mesh.localToWorld(grip.clone().addScaledVector(d, rodLen));
      const water = V(tipW.x + 0.15, 0.02 + 0.015 * Math.sin(t * 1.3), tipW.z + 0.5);
      aim(line, tipW, water);
      line.scale.y = tipW.distanceTo(water);
      bob.position.copy(water);
    });
  }

  // --- on the moored sloop: the painter in a bosun's chair at the mast, a hand tending his line ------------------------
  {
    const mh = moored.mastheads[0].clone();
    const mx = mh.x;
    const deck = moored.deckY(mx);
    const seatY = deck + 2.3;
    const cx = mx + 0.52;
    const st = find(sailor, (s) => s.hat === 'straw' || s.hat === 'none', 171);
    const f = folk.figure(st, cx, seatY - pose.SEAT, 0, -Math.PI / 2);
    moored.body.add(f.mesh);
    // the chair, its bridle, the gantline to a block at the masthead and down to the deck, a pot of paint
    const rig = new Batch();
    const ring = V(cx, seatY + 0.95, 0);
    const block = V(mx + 0.16, mh.y - 0.25, 0);
    rig.add(new THREE.BoxGeometry(0.24, 0.03, 0.46), M(cx, seatY - 0.015, 0), { color: 0x9a7a52 });
    for (const [dx, dz] of [[-0.1, -0.2], [0.1, -0.2], [-0.1, 0.2], [0.1, 0.2]] as const) rig.add(rod(V(cx + dx, seatY, dz), ring, 0.008), null, { color: 0xb09a70 });
    rig.add(rod(ring, block, 0.01), null, { color: 0xb09a70 });
    rig.add(new THREE.SphereGeometry(0.06, 8, 6).scale(0.7, 1, 0.5), M(block.x, block.y, block.z), { color: 0x4a3420 });
    const belay = V(mx + 1.25, deck + 0.55, 0.42);
    rig.add(rod(block, belay, 0.01), null, { color: 0xb09a70 });
    const potP = V(cx + 0.02, seatY - 0.4, 0.2);
    rig.add(new THREE.CylinderGeometry(0.07, 0.065, 0.14, 10), M(potP.x, potP.y, potP.z), { color: 0x2a5a4a });
    rig.add(rod(potP.clone().add(V(0, 0.07, 0)), V(cx, seatY, 0.2), 0.005), null, { color: 0xb09a70 });
    const rigMesh = rig.mesh(mats.plain(0xffffff, 0.8), true, false);
    moored.body.add(rigMesh);
    pickables.push(rigMesh);
    const brush = tool((b) => {
      b.add(new THREE.CylinderGeometry(0.01, 0.012, 0.16, 5).translate(0, 0.08, 0), null, { color: WOODC });
      b.add(new THREE.BoxGeometry(0.05, 0.05, 0.016).translate(0, 0.18, 0), null, { color: 0x1f4d3a });
    });
    f.mesh.add(brush);
    folk.animate((t) => {
      f.rest();
      pose.sit(f, { knee: 1.45, splay: 0.5, lean: 0.1 });
      const b = f.bones;
      b[B.head].rotation.x = -0.1 + 0.15 * Math.sin(t * 0.9);
      const y = 1.18 + 0.14 * Math.sin(t * 1.6);
      const R = V(-0.05, y, 0.24);
      aim(brush, R, V(-0.04, y + 0.06, 0.6));
      reach(f, 'R', R, { elbow: V(-0.8, -0.5, -0.4), roll: 0.4 });
      reach(f, 'L', V(0.12, 1.55, 0.04), { elbow: V(0.8, -0.3, -0.2), roll: -0.3 });
      f.hold('L');
      f.hold('R');
    });
    // the hand at the mast foot, tending the line
    const hx = mx + 0.9;
    const g = folk.figure(find(sailor, (s) => s.hat === 'bandana' && s.legs !== 'trousers', 181), hx, moored.deckY(hx), 0.42, -Math.PI / 2);
    moored.body.add(g.mesh);
    folk.animate((t) => {
      g.rest();
      g.mesh.updateWorldMatrix(true, false);
      const from = g.mesh.worldToLocal(moored.body.localToWorld(block.clone()));
      const to = g.mesh.worldToLocal(moored.body.localToWorld(belay.clone()));
      pose.haul(g, t * 0.4, from, to);
    });
  }

  pickables.push(...folk.pickables);
  return {
    folk,
    group,
    pickables,
    update(t, dt) {
      folk.update(t, dt);
    },
  };
}

/** The sand's height for walkers (the plinth's terrain). */
function LAND_Y(x: number, z: number): number {
  return h(x, z);
}
