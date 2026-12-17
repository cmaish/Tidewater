import { THREE, B, Batch, RoundedBoxGeometry, pose, reach, smuggler, sailor, townsfolk, type Figure, type Halos, type Rig, type Style, type Townsfolk } from '../../common';
import { looseKeg } from './cave';
import { CAVE, LANDING } from './terrain';

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const sstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const yawTo = (from: THREE.Vector3, to: THREE.Vector3) => Math.atan2(to.x - from.x, to.z - from.z);

function find(make: (seed: number) => Style, test: (s: Style) => boolean, start = 1): Style {
  for (let s = start; s < start + 4000; s++) {
    const st = make(s);
    if (test(st)) return st;
  }
  return make(start);
}

/**
 * Bend to reach a point in the figure's own space (ty up, tz ahead): lean the back as it gets far or low, and
 * squat (thighs forward, knees bent, hips dropped so the feet stay put) when it's lower than the waist.
 */
function stoop(f: Figure, ty: number, tz: number): void {
  const b = f.bones;
  const lean = Math.min(1.0, Math.max(0, tz - 0.3) * 1.2 + Math.max(0, 1.05 - ty) * 0.75);
  b[B.spine].rotation.x += lean * 0.62;
  b[B.chest].rotation.x += lean * 0.28;
  b[B.head].rotation.x -= lean * 0.45;
  b[B.hips].position.z -= lean * 0.07;
  const a = Math.min(0.95, Math.max(0, (0.78 - ty) * 1.5));
  if (a > 0) {
    b[B.thighL].rotation.x -= a;
    b[B.thighR].rotation.x -= a;
    b[B.shinL].rotation.x += 2 * a;
    b[B.shinR].rotation.x += 2 * a;
    b[B.hips].position.y -= 0.82 * (1 - Math.cos(a));
  }
}

/** Both hands on a keg (lying across the figure, centre `k` in its own space): one on each end. */
function holdKeg(f: Figure, k: THREE.Vector3, empty = false): void {
  stoop(f, k.y, k.z);
  const w = empty ? 0.2 : 0.23;
  reach(f, 'L', k.clone().add(v(w, 0, -0.02)), { elbow: v(0.9, -0.6, -0.2), roll: 0.2 });
  reach(f, 'R', k.clone().add(v(-w, 0, -0.02)), { elbow: v(-0.9, -0.6, -0.2), roll: 0.2 });
  f.hold('L', empty ? 0.3 : 0.9);
  f.hold('R', empty ? 0.3 : 0.9);
}

/** The passing chain's stations (feet), handover points and both ends, worked out from the boat's floor. */
export function chainLayout(boatFloor: number) {
  const F = CAVE.y;
  const D = LANDING.y;
  const at = [v(-3.42, boatFloor, -1.86), v(-3.52, D, -2.8), v(-3.58, D, -3.56), v(-3.72, F, -4.32)];
  const pile = v(-3.05, boatFloor + 0.52, -1.5);
  const stack = v(-4.22, F + 0.55, -4.62);
  const side = v(0.12, 0, 0);
  const meet = [pile, v(-3.47, D + 0.19, LANDING.z1 - 0.1).add(side)];
  for (let i = 2; i < at.length; i++) meet.push(at[i - 1].clone().lerp(at[i], 0.5).setY((at[i - 1].y + at[i].y) / 2 + 1.0).add(side));
  meet.push(stack);
  return { at, meet, pileYaw: yawTo(at[0], pile), stackYaw: yawTo(at[3], stack) };
}

export interface FolkOptions {
  boatFloor: number;
  stool: THREE.Vector3;
  table: THREE.Vector3;
  baleFrom: THREE.Vector3;
  baleTo: THREE.Vector3;
  /** The lookout's platform deck (centre) and which way he looks. */
  lookout: THREE.Vector3;
  lookoutRy: number;
}

export interface Folk extends Townsfolk {
  kegs: THREE.Mesh[];
  /** The signal lantern's world position (for its light), and how open its shutter is (0 … 1) at t. */
  signalAt: THREE.Vector3;
  signal: (t: number) => number;
  /** How much the jolly boat is being worked at t (for its ripples). */
  boatWork: (t: number) => number;
}

/** The night's work: a chain passing kegs up from the jolly boat, a man with bales, the tally-man, the lookout. */
export function buildFolk(scene: THREE.Scene, o: FolkOptions): Folk {
  const folk = townsfolk() as Folk;
  const F = CAVE.y;
  const L = chainLayout(o.boatFloor);

  // --- the chain: four men passing kegs, a keg every 2T, each man swinging it on to the next
  const T = 1.55;
  const d0 = 0.14;
  const styles = [
    find(sailor, (s) => s.hat === 'knit' || s.hat === 'bandana', 31),
    find(smuggler, (s) => s.coat === undefined && s.hat === 'bandana', 41),
    find(smuggler, (s) => s.coat === undefined && s.hat !== 'tricorn', 61),
    find(smuggler, (s) => s.coat === undefined && s.hat === 'tricorn', 81),
  ];
  const men = L.at.map((p, i) => folk.figure(styles[i], p.x, p.y, p.z, 0));
  const arc = (i: number, A: THREE.Vector3, Bp: THREE.Vector3, u: number, out: THREE.Vector3, empty: boolean) => {
    const P = L.at[i];
    if (u <= d0) return out.copy(A);
    if (u >= 1 - d0) return out.copy(Bp);
    const s = sstep(d0, 1 - d0, u);
    const aA = yawTo(P, A);
    const aB = yawTo(P, Bp);
    const a = aA + wrap(aB - aA) * s;
    const rA = Math.hypot(A.x - P.x, A.z - P.z);
    const rB = Math.hypot(Bp.x - P.x, Bp.z - P.z);
    const r = Math.max(0.27, rA + (rB - rA) * s - Math.sin(s * Math.PI) * (empty ? 0.16 : 0.1));
    const y = A.y + (Bp.y - A.y) * s + Math.sin(s * Math.PI) * (empty ? -0.12 : 0.08);
    return out.set(P.x + Math.sin(a) * r, y, P.z + Math.cos(a) * r);
  };
  const kegPos = (seg: number, u: number, out: THREE.Vector3) => arc(seg, L.meet[seg], L.meet[seg + 1], u, out, false);
  const kegs = [looseKeg(), looseKeg()];
  for (const k of kegs) scene.add(k);
  folk.kegs = kegs;
  const tmp = v(0, 0, 0);
  const loc = v(0, 0, 0);
  folk.animate((t) => {
    men.forEach((f, i) => {
      f.rest();
      const sig = (((t - i * T) % (2 * T)) + 2 * T) % (2 * T) / T;
      const carrying = sig < 1;
      const u = carrying ? sig : sig - 1;
      if (carrying) kegPos(i, u, tmp);
      else arc(i, L.meet[i + 1], L.meet[i], u, tmp, true);
      const P = L.at[i];
      f.mesh.position.copy(P);
      f.mesh.rotation.y = yawTo(P, tmp);
      loc.set(0, tmp.y - P.y, Math.hypot(tmp.x - P.x, tmp.z - P.z));
      // the man in the boat leans out over the gunwale; the others plant their feet a little apart
      f.bones[B.thighL].rotation.z = 0.06;
      f.bones[B.thighR].rotation.z = -0.06;
      holdKeg(f, loc, !carrying && u > d0 && u < 1 - d0);
      if (!carrying && u > d0 && u < 1 - d0) f.bones[B.head].rotation.y = 0.3 * Math.sin(t * 0.7 + i);
    });
    kegs.forEach((k, j) => {
      const tau = (((t + j * 2 * T) % (4 * T)) + 4 * T) % (4 * T);
      const seg = Math.min(3, Math.floor(tau / T));
      const u = tau / T - seg;
      kegPos(seg, u, k.position);
      k.rotation.set(0, yawTo(L.at[seg], k.position), 0);
      // where it sits with the kegs in the boat or on the stack, the stacked one stands in for it
      k.visible = !((seg === 0 && u < 0.06) || (seg === 3 && u > 0.94));
    });
  });
  folk.boatWork = (t) => {
    const sig = (((t % (2 * T)) + 2 * T) % (2 * T)) / T;
    return sig < 1 ? Math.sin(sig * Math.PI) : 0;
  };

  // --- the bale carrier: from the pile on the landing, up the ramp, to the pile at the back, and back again
  {
    const st = find(smuggler, (s) => s.coat === undefined && s.hat === 'none' && s.hair !== 'bald', 101);
    const f = folk.figure(st, 0, 0, 0, 0);
    const baleMesh = (() => {
      const b = new Batch();
      b.add(new RoundedBoxGeometry(0.36, 0.32, 0.62, 2, 0.08), null, { color: 0x5e5038 });
      for (const s of [-0.28, 0.28]) b.add(new RoundedBoxGeometry(0.38, 0.34, 0.04, 1, 0.015).translate(0, 0, s * 0.62), null, { color: 0x5a4a34 });
      const m = b.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), true, true);
      m.name = 'bale';
      return m;
    })();
    scene.add(baleMesh);
    folk.kegs.push(baleMesh);
    // the carrier stands beside each pile facing it (+x), and walks a lane between them
    const A = v(o.baleFrom.x - 0.62, LANDING.y, o.baleFrom.z);
    const Bp = v(o.baleTo.x - 0.62, F, o.baleTo.z);
    const floor = (z: number) => (z > LANDING.z0 ? LANDING.y : z < CAVE.z1 ? F : LANDING.y + (F - LANDING.y) * sstep(LANDING.z0, CAVE.z1, z));
    const len = A.distanceTo(Bp);
    const speed = 0.62;
    const tw = len / speed;
    const tp = 2.2;
    const cycle = 2 * tw + 2 * tp;
    const walkYaw = yawTo(A, Bp);
    const baleQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 2, 0));
    const chestQ = new THREE.Quaternion();
    const qA = new THREE.Quaternion();
    const shoulder = v(0, 0, 0);
    const pileC = v(0, 0, 0);
    folk.animate((t) => {
      f.rest();
      const c = ((t % cycle) + cycle) % cycle;
      // 0: pick up at A · 1: walk loaded to B · 2: put down at B · 3: walk back
      const phase = c < tp ? 0 : c < tp + tw ? 1 : c < 2 * tp + tw ? 2 : 3;
      const at = phase === 0 ? 0 : phase === 1 ? (c - tp) / tw : phase === 2 ? 1 : 1 - (c - 2 * tp - tw) / tw;
      const p = A.clone().lerp(Bp, at);
      p.y = floor(p.z);
      f.mesh.position.copy(p);
      let loaded = phase === 1;
      let lift = 0; // 0 on the pile … 1 on the shoulder
      if (phase === 0 || phase === 2) {
        const u = (phase === 0 ? c : c - tp - tw) / tp;
        // turn to the pile, bend and take it (or set it down), turn back to the lane
        const y0 = phase === 0 ? walkYaw + Math.PI : walkYaw;
        const y1 = phase === 0 ? walkYaw : walkYaw + Math.PI;
        f.mesh.rotation.y = u < 0.5 ? y0 + wrap(Math.PI / 2 - y0) * sstep(0, 0.2, u) : Math.PI / 2 + wrap(y1 - Math.PI / 2) * sstep(0.8, 1, u);
        lift = phase === 0 ? sstep(0.3, 0.62, u) : 1 - sstep(0.38, 0.7, u);
        loaded = phase === 0 ? u > 0.62 : u < 0.38;
        const reaching = phase === 0 ? u > 0.18 && u <= 0.62 : u >= 0.38 && u < 0.82;
        if (reaching) {
          pileC.copy(phase === 0 ? o.baleFrom : o.baleTo).add(v(0, 0.16, 0));
          f.mesh.updateMatrixWorld(true);
          const lp = f.mesh.worldToLocal(pileC.clone());
          const sh = v(-0.24, 1.62, 0.02);
          const k = lp.clone().lerp(sh, lift);
          stoop(f, k.y, k.z);
          reach(f, 'L', k.clone().add(v(0.22, 0.02, -0.05)), { elbow: v(0.9, -0.5, -0.3) });
          reach(f, 'R', k.clone().add(v(-0.22, 0.02, -0.05)), { elbow: v(-0.9, -0.5, -0.3) });
          f.hold('L', 0.8);
          f.hold('R', 0.8);
          f.mesh.updateMatrixWorld(true);
          baleMesh.visible = lift > 0.02 && lift < 0.98;
          if (baleMesh.visible) {
            f.mesh.getWorldQuaternion(qA);
            baleMesh.position.copy(f.mesh.localToWorld(k.clone()));
            baleMesh.quaternion.copy(baleQ).slerp(qA, lift);
          }
          return;
        }
        pose.idle(f, t, 3);
      } else {
        f.mesh.rotation.y = phase === 1 ? walkYaw : walkYaw + Math.PI;
        pose.walk(f, (t - (phase === 1 ? tp : 2 * tp + tw)) * speed * ((2 * Math.PI) / (1.2 * 0.8)), { stride: 0.8 });
      }
      baleMesh.visible = loaded;
      if (loaded) {
        const sc = pose.shoulderLoad(f, 'R', 0.17, t);
        f.mesh.updateMatrixWorld(true);
        const chest = f.bones[B.chest];
        // out on the point of the shoulder, clear of the head
        shoulder.copy(sc).add(v(-0.16, -0.025, 0));
        chest.localToWorld(shoulder);
        chest.getWorldQuaternion(chestQ);
        baleMesh.position.copy(shoulder);
        baleMesh.quaternion.copy(chestQ);
        // the hand over the bale's outer top edge, steadying it
        baleMesh.updateMatrixWorld(true);
        const grip = f.mesh.worldToLocal(baleMesh.localToWorld(v(-0.2, 0.16, 0.06)));
        reach(f, 'R', grip, { elbow: v(-1, 0.2, 0.1), roll: 0.3 });
        f.hold('R', 0.5);
      }
    });
  }

  // --- the tally-man at the ledger, sitting on a keg, writing, glancing up at the chain
  {
    const st = find(smuggler, (s) => s.coat === 'frock' && s.hat === 'tricorn', 141);
    const f = folk.figure(st, o.stool.x, o.stool.y + 0.5 - pose.SEAT, o.stool.z, Math.PI / 2);
    const quillTip = v(0, 0, 0);
    folk.animate((t) => {
      f.rest();
      pose.sit(f, { knee: 1.45, lean: 0.16 });
      f.mesh.updateMatrixWorld(true);
      const book = f.mesh.worldToLocal(o.table.clone().add(v(0.0, 0.03, 0.06)));
      const look = Math.sin(t * 0.21) > 0.75 ? 1 : 0;
      const w = t * 3.1;
      quillTip.copy(book).add(v(-0.05 + 0.04 * Math.sin(w), 0.03 + 0.01 * Math.abs(Math.sin(w * 2.3)), 0.02 * Math.sin(t * 0.4)));
      reach(f, 'R', quillTip, { elbow: v(-1, -0.4, -0.3), roll: -0.3 });
      f.hold('R', 0.7);
      reach(f, 'L', book.clone().add(v(0.16, 0.0, -0.06)), { elbow: v(1, -0.5, -0.3), roll: 0.2 });
      f.bones[B.head].rotation.x = 0.42 - 0.4 * look;
      f.bones[B.head].rotation.y = -0.8 * look;
      f.bones[B.chest].rotation.x = 0.08;
    });
  }

  // --- the lookout on his platform, working a shuttered lantern at the sloop: long, short, long, then dark
  const blinks: [number, number][] = [
    [0.0, 0.9],
    [1.3, 1.6],
    [2.0, 2.9],
  ];
  const period = 7.5;
  const signal = (t: number) => {
    const u = ((t % period) + period) % period;
    let s = 0;
    for (const [a, b] of blinks) s = Math.max(s, sstep(a, a + 0.08, u) * sstep(b + 0.08, b, u));
    return s;
  };
  folk.signal = signal;
  const lamp = new THREE.Group();
  {
    const st = find(smuggler, (s) => s.coat === undefined && s.hat === 'bandana' && s.shirt !== 0xc8bca0, 171);
    const f = folk.figure(st, o.lookout.x, o.lookout.y, o.lookout.z, o.lookoutRy);
    // a dark lantern: an iron case, slit vents round its cap, a glass face at the front behind a hinged shutter
    const iron = new THREE.MeshStandardMaterial({ color: 0x1e1c1a, roughness: 0.5, metalness: 0.6 });
    const glow = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffb064, emissiveIntensity: 0 });
    const box = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.08, 0.2, 10), iron);
    const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.035, 12).rotateX(Math.PI / 2), glow);
    const vents = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.025, 10, 1, true), glow);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.07, 10), iron);
    const shutter = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.066, 0.012, 12).rotateX(Math.PI / 2).translate(0, 0.066, 0), iron);
    const bail = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.006, 4, 10, Math.PI), iron);
    box.position.y = -0.16;
    glass.position.set(0, -0.16, 0.07);
    vents.position.y = -0.045;
    cap.position.y = -0.02;
    shutter.position.set(0, -0.226, 0.092);
    bail.position.y = 0.0;
    box.castShadow = shutter.castShadow = cap.castShadow = true;
    lamp.add(box, glass, vents, cap);
    lamp.add(shutter, bail);
    scene.add(lamp);
    const hand = v(-0.2, 1.38, 0.42);
    folk.animate((t) => {
      f.rest();
      pose.idle(f, t, 5);
      const s = signal(t);
      reach(f, 'R', hand.clone().add(v(0, 0.01 * Math.sin(t * 0.8), 0)), { elbow: v(-1, -0.3, -0.4), roll: -0.2 });
      f.hold('R', 0.9);
      reach(f, 'L', hand.clone().add(v(0.11, -0.12 + 0.03 * s, 0.06)), { elbow: v(1, -0.6, -0.2), roll: 0.4 });
      f.hold('L', 0.4);
      f.bones[B.head].rotation.y = 0;
      f.bones[B.head].rotation.x = -0.05;
      f.mesh.updateMatrixWorld(true);
      lamp.position.copy(f.mesh.localToWorld(hand.clone().add(v(0, -0.02, 0))));
      lamp.rotation.y = f.mesh.rotation.y;
      shutter.rotation.x = s * 1.9;
      glow.emissiveIntensity = 0.2 + s * 9;
    });
  }
  // where the signal shows (fixed, for its light: the lookout barely moves)
  const lf = new THREE.Object3D();
  lf.position.copy(o.lookout);
  lf.rotation.y = o.lookoutRy;
  lf.updateMatrixWorld(true);
  folk.signalAt = lf.localToWorld(v(-0.2, 1.24, 0.58));
  return folk;
}

/** The signal's light and glow: on when the shutter's open. */
export function lightSignal(rig: Rig, halos: Halos, folk: Folk): void {
  rig.point('signal', folk.signalAt, 0xffb060, 4.5, 1.4, { flicker: (t) => 0.02 + folk.signal(t) });
  halos.add(folk.signalAt.clone(), [1, 0.72, 0.42], 0.7, 1.6, (t) => 0.03 + folk.signal(t));
}

