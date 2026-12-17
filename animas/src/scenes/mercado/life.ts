import { B, Batch, M, THREE, rng, sitThighs, townsfolk } from '../../common';
import { SEATS } from './clutter';
import { shade } from './fx';
import { FLOOR, GROUND, HALL, SPOT } from './layout';
import { STALL_SPOTS } from './stalls';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** Standing height at a point: the hall's floor is a step up from the plaza. */
export const groundAt = (x: number, z: number) => (x > HALL.x0 - 0.15 && x < HALL.x1 + 0.15 && z > HALL.z0 - 0.15 && z < HALL.z1 + 0.38 ? FLOOR : GROUND);

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Walks a loop of waypoints, pausing at some; eases its heading round corners. */
class Walker {
  pos: THREE.Vector3;
  heading: number;
  phase = 0;
  leg = 0;
  u = 0;
  wait: number;
  moving = false;
  constructor(
    readonly pts: THREE.Vector3[],
    readonly pauses: number[],
    readonly speed: number,
    readonly face: (number | null)[] = [],
  ) {
    this.pos = pts[0].clone();
    this.heading = Math.atan2(pts[1].x - pts[0].x, pts[1].z - pts[0].z);
    this.wait = pauses[0] ?? 0;
  }
  step(dt: number): void {
    this.moving = false;
    if (this.wait > 0) {
      this.wait -= dt;
      const f = this.face[this.leg];
      if (f !== null && f !== undefined) this.heading += wrap(f - this.heading) * Math.min(1, dt * 3);
      return;
    }
    const a = this.pts[this.leg];
    const b = this.pts[(this.leg + 1) % this.pts.length];
    const len = a.distanceTo(b);
    this.u += (dt * this.speed) / Math.max(0.01, len);
    if (this.u >= 1) {
      this.u = 0;
      this.leg = (this.leg + 1) % this.pts.length;
      this.wait = this.pauses[this.leg] ?? 0;
    }
    this.pos.copy(a).lerp(b, Math.min(1, this.u));
    this.pos.y = groundAt(this.pos.x, this.pos.z);
    this.heading += wrap(Math.atan2(b.x - a.x, b.z - a.z) - this.heading) * Math.min(1, dt * 6);
    this.moving = true;
    this.phase += dt * this.speed * 8.5;
  }
}

/** Legs and a little sway for walking (arms are left to the caller). */
function walkLegs(b: THREE.Bone[], phase: number, k: number): void {
  const sw = Math.sin(phase);
  b[B.thighL].rotation.x = sw * 0.42 * k;
  b[B.thighR].rotation.x = -sw * 0.42 * k;
  b[B.shinL].rotation.x = Math.max(0, -Math.sin(phase - 0.6)) * 0.65 * k;
  b[B.shinR].rotation.x = Math.max(0, Math.sin(phase - 0.6)) * 0.65 * k;
  b[B.hips].rotation.y = sw * 0.06 * k;
}

/** A small merged prop with its own patched material. */
function prop(build: (b: Batch) => void, roughness = 0.8, translucent = 0): THREE.Mesh {
  const b = new Batch();
  build(b);
  const m = b.mesh(shade(new THREE.MeshStandardMaterial({ vertexColors: true, roughness }), { translucent, key: `prop${translucent}` }));
  return m;
}

const marigold = (r: () => number) => new THREE.Color().setHSL(0.07 + r() * 0.04, 0.98, 0.45 + r() * 0.08);

export interface Life {
  group: THREE.Group;
  pickables: THREE.Object3D[];
  update(t: number, dt: number): void;
}

export function buildLife(o: { truckTail: THREE.Vector3; loaderStand: THREE.Vector3; truckRy: number; perches: THREE.Vector3[] }): Life {
  const folk = townsfolk();
  shade(folk.mat, { key: 'folk' });
  const group = folk.group;
  const pickables = folk.pickables;
  const r = rng(321);

  // --- The porter, with a tower of marigolds on his back ------------------------------------------------------------
  {
    const f = folk.figure({ jacket: 0x6e5a44, trousers: 0x3a3a40, shirt: 0xd8cfbc, hat: 'straw', hatColor: 0xc8b078, rolled: true }, 0, GROUND, 0, 0);
    const stack = prop((b) => {
      for (const s of [-1, 1]) b.add(new THREE.BoxGeometry(0.035, 1.25, 0.035), M(s * 0.17, 0.1, -0.2), { color: 0x6a4a30 });
      for (const y of [-0.42, 0.1, 0.62]) b.add(new THREE.BoxGeometry(0.38, 0.03, 0.03), M(0, y, -0.2), { color: 0x6a4a30 });
      b.add(new THREE.CylinderGeometry(0.2, 0.2, 1.1, 8), M(0, 0.1, -0.4), { color: 0x3a5a22 });
      for (let k = 0; k < 90; k++) {
        const a = r() * Math.PI * 2;
        const y = -0.42 + r() * 1.12;
        const rad = 0.17 + r() * 0.12 - Math.max(0, y - 0.55) * 0.5;
        b.add(new THREE.IcosahedronGeometry(0.07, 1), M(Math.cos(a) * rad, y, -0.4 + Math.sin(a) * rad * 0.8, r() * 6, r(), r()), { color: marigold(r) });
      }
      for (let k = 0; k < 14; k++) {
        const a = r() * Math.PI * 2;
        b.add(new THREE.IcosahedronGeometry(0.075, 1), M(Math.cos(a) * 0.12, 0.7 + r() * 0.08, -0.4 + Math.sin(a) * 0.1), { color: marigold(r) });
      }
      // the strap across his shoulders
      b.add(new THREE.TorusGeometry(0.16, 0.018, 4, 14, Math.PI).rotateX(Math.PI / 2).rotateY(Math.PI), M(0, 0.12, -0.05), { color: 0x5a3a22 });
    }, 0.85, 0.08);
    folk.attach(f.bones[B.chest], stack);
    const tail = o.truckTail.clone().add(V(0.1, 0, -0.35));
    const drop = STALL_SPOTS.porterDrop.clone();
    const w = new Walker([tail, V(-5.6, GROUND, 0.25), drop, V(-5.0, GROUND, 0.45), V(-6.3, GROUND, 0.95)], [3.5, 0, 2.2, 0, 0], 0.95, [Math.PI + o.truckRy + Math.PI, null, Math.PI, null, null]);
    w.face[0] = o.truckRy;
    folk.animate((t, dt) => {
      w.step(dt);
      const b = f.bones;
      f.rest();
      stack.visible = (w.leg === 0 && (w.moving || w.wait < 1.6)) || w.leg === 1 || (w.leg === 2 && !w.moving && w.wait > 1.2);
      const load = stack.visible ? 1 : 0;
      f.mesh.position.copy(w.pos);
      f.mesh.position.y += w.moving ? Math.abs(Math.cos(w.phase)) * 0.02 : 0;
      f.mesh.rotation.y = w.heading;
      walkLegs(b, w.phase, w.moving ? 0.85 : 0);
      b[B.spine].rotation.x = 0.18 * load + (w.moving ? 0.04 : 0);
      b[B.chest].rotation.x = 0.1 * load;
      b[B.head].rotation.x = -0.15 * load;
      // hands up at the straps when loaded, swinging when not
      if (load) {
        b[B.armL].rotation.set(-0.5, 0, 0.35);
        b[B.foreL].rotation.set(-2.0, 0, 0);
        b[B.armR].rotation.set(-0.5, 0, -0.35);
        b[B.foreR].rotation.set(-2.0, 0, 0);
      } else {
        const sw = w.moving ? Math.sin(w.phase) : 0;
        b[B.armL].rotation.set(-sw * 0.35, 0, 0.08);
        b[B.armR].rotation.set(sw * 0.35, 0, -0.08);
        b[B.foreL].rotation.x = -0.25;
        b[B.foreR].rotation.x = -0.25;
      }
      if (!w.moving && w.leg === 2) {
        // easing the load down onto the heap
        const k = Math.min(1, (2.2 - w.wait) / 1.0);
        b[B.spine].rotation.x = 0.18 + 0.45 * Math.sin(k * Math.PI);
        b[B.thighL].rotation.x = -0.3 * Math.sin(k * Math.PI);
        b[B.thighR].rotation.x = -0.3 * Math.sin(k * Math.PI);
        b[B.shinL].rotation.x = 0.55 * Math.sin(k * Math.PI);
        b[B.shinR].rotation.x = 0.55 * Math.sin(k * Math.PI);
      }
      void t;
    });
  }

  // --- On the truck bed, handing down bunches ----------------------------------------------------------------------
  {
    const s = o.loaderStand;
    const f = folk.figure({ jacket: 0x2f5274, trousers: 0x4a3a2a, shirt: 0xd8d0c0, hat: 'sombrero', hatColor: 0xa08860, band: 0x5a2a1a, rolled: true }, s.x, s.y, s.z, o.truckRy + Math.PI);
    const bunch = prop((b) => {
      b.add(new THREE.CylinderGeometry(0.05, 0.04, 0.4, 6), M(0, 0.0, 0), { color: 0x3a5a22 });
      for (let k = 0; k < 12; k++) {
        const a = r() * Math.PI * 2;
        b.add(new THREE.IcosahedronGeometry(0.07, 1), M(Math.cos(a) * 0.09, 0.22 + r() * 0.06, Math.sin(a) * 0.09), { color: marigold(r) });
      }
    }, 0.85, 0.08);
    bunch.position.set(0, -0.3, 0.05);
    bunch.rotation.x = -1.2;
    folk.attach(f.bones[B.foreR], bunch);
    folk.animate((t) => {
      const b = f.bones;
      f.rest();
      const c = t % 6.3;
      // bend and gather (0–2.2), straighten and turn (2.2–3.4), hold out (3.4–5), back (5–6.3)
      const bend = c < 2.2 ? Math.sin((c / 2.2) * Math.PI) : 0;
      const hold = c > 3.0 && c < 5.4 ? Math.sin(((c - 3.0) / 2.4) * Math.PI) : 0;
      bunch.visible = c > 1.4 && c < 5.0;
      b[B.spine].rotation.x = 0.7 * bend + 0.1;
      b[B.chest].rotation.x = 0.3 * bend;
      b[B.thighL].rotation.x = -0.6 * bend;
      b[B.thighR].rotation.x = -0.6 * bend;
      b[B.shinL].rotation.x = 1.0 * bend;
      b[B.shinR].rotation.x = 1.0 * bend;
      b[B.armR].rotation.set(-0.9 * bend - 1.1 * hold, 0, -0.15);
      b[B.foreR].rotation.set(-0.3 - 0.4 * hold, 0, 0);
      b[B.armL].rotation.set(-0.8 * bend - 0.5 * hold, 0, 0.2);
      b[B.foreL].rotation.set(-0.5, 0, 0);
      b[B.hips].rotation.y = 0.35 * Math.sin(Math.min(1, Math.max(0, (c - 2.2) / 1.2)) * Math.PI * 0.5) * (c < 5.4 ? 1 : 0);
      b[B.head].rotation.set(0.25 * bend - 0.05, 0.2 * Math.sin(t * 0.4), 0);
    });
  }

  // --- Sweeping the pavement before the hall --------------------------------------------------------------------
  {
    const f = folk.figure({ jacket: 0x7a3a5a, trousers: 0x2a2a2a, dress: 0x4a6a8a, ruffle: 0x3a5a7a, hat: 'rebozo', hatColor: 0x8a3a4a }, 0, GROUND, 0, 0);
    const broom = prop((b) => {
      b.add(new THREE.CylinderGeometry(0.014, 0.014, 1.25, 6), M(0, -0.35, 0), { color: 0x8a6a40 });
      b.add(new THREE.ConeGeometry(0.11, 0.42, 9, 1, true).rotateX(Math.PI), M(0, -1.08, 0, 0, 0, 0, 1, 1, 0.55), { color: 0xb09a60 });
    }, 0.9);
    broom.position.set(0.02, -0.26, 0.05);
    broom.rotation.set(0.75, 0, 0.15);
    folk.attach(f.bones[B.foreR], broom);
    let x = -1.4;
    let dir = 1;
    let heading = Math.PI / 2;
    folk.animate((t, dt) => {
      const b = f.bones;
      f.rest();
      const stroke = Math.sin(t * 2.6);
      x += dir * dt * 0.12;
      if (x > 0.3) dir = -1;
      if (x < -2.4) dir = 1;
      heading += wrap((dir > 0 ? Math.PI / 2 : -Math.PI / 2) + 0.5 * dir - heading) * Math.min(1, dt * 2);
      f.mesh.position.set(x, GROUND, 1.45 + Math.sin(t * 0.21) * 0.15);
      f.mesh.rotation.y = heading;
      b[B.spine].rotation.x = 0.32;
      b[B.chest].rotation.set(0.1, stroke * 0.2, 0);
      b[B.armR].rotation.set(-0.45 + stroke * 0.12, 0, -0.1 - stroke * 0.2);
      b[B.foreR].rotation.set(-0.35, 0, 0);
      b[B.armL].rotation.set(-0.75 + stroke * 0.1, 0, -0.35);
      b[B.foreL].rotation.set(-0.9, 0, 0.3);
      b[B.head].rotation.set(0.15, -stroke * 0.1, 0);
      const step = Math.sin(t * 1.3);
      b[B.thighL].rotation.x = step * 0.1;
      b[B.thighR].rotation.x = -step * 0.1;
      broom.rotation.z = 0.15 + stroke * 0.25;
    });
  }

  // --- A child running rings round the fountain ---------------------------------------------------------------------
  const child = folk.figure({ jacket: 0xc8462a, trousers: 0x2a3a5a, shirt: 0xf0e8d8, hat: 'none', scale: 0.62 }, 0, GROUND, 0, 0);
  {
    const f = child;
    const c = SPOT.fountain;
    let a = 0.4;
    let phase = 0;
    folk.animate((t, dt) => {
      const b = f.bones;
      f.rest();
      // runs, and now and then stops to look at the water
      const cyc = t % 22;
      const run = cyc < 16 ? 1 : cyc < 17 ? 1 - (cyc - 16) : cyc > 21 ? cyc - 21 : 0;
      a -= dt * 1.15 * run;
      phase += dt * 13 * run;
      const R = 2.35;
      f.mesh.position.set(c.x + Math.cos(a) * R, GROUND + Math.abs(Math.sin(phase)) * 0.05 * run, c.z + Math.sin(a) * R);
      f.mesh.rotation.y = run > 0.1 ? Math.atan2(Math.sin(a), -Math.cos(a)) : Math.atan2(-Math.cos(a), -Math.sin(a));
      const sw = Math.sin(phase);
      walkLegs(b, phase, 1.4 * run);
      b[B.spine].rotation.x = 0.18 * run;
      b[B.armL].rotation.set(-sw * 0.8 * run, 0, 0.1);
      b[B.armR].rotation.set(sw * 0.8 * run, 0, -0.1);
      b[B.foreL].rotation.x = -1.3 * run - 0.2;
      b[B.foreR].rotation.x = -1.3 * run - 0.2;
      b[B.head].rotation.x = run < 0.5 ? 0.3 : 0;
    });
  }

  // --- A shopper with her basket: across the plaza, past the atole, into the hall and back --------------------------
  {
    const f = folk.figure({ jacket: 0x3a5a3a, trousers: 0x2a2a2a, dress: 0xc89a3a, ruffle: 0xa8742a, hat: 'flowers', hatColor: 0x2a2020 }, 0, GROUND, 0, 0);
    const basket = prop((b) => {
      const prof: [number, number][] = [
        [0, 0],
        [0.11, 0],
        [0.14, 0.1],
        [0.15, 0.13],
        [0.13, 0.13],
        [0.12, 0.03],
        [0, 0.03],
      ];
      b.add(new THREE.LatheGeometry(prof.map(([x, y]) => new THREE.Vector2(x, y)), 12), M(0, -0.18, 0), { color: 0xb88a50 });
      b.add(new THREE.TorusGeometry(0.13, 0.01, 4, 12, Math.PI), M(0, -0.05, 0), { color: 0x9a7040 });
      for (let k = 0; k < 7; k++) b.add(new THREE.IcosahedronGeometry(0.06, 1), M((r() - 0.5) * 0.14, -0.06 + r() * 0.05, (r() - 0.5) * 0.14), { color: k % 3 ? marigold(r) : new THREE.Color(0.95, 0.95, 0.92) });
    }, 0.85, 0.05);
    basket.position.set(0.04, -0.2, 0.04);
    folk.attach(f.bones[B.foreL], basket);
    const pts = [V(8.4, GROUND, -3.2), V(5.4, GROUND, 0.2), V(2.6, GROUND, 2.0), V(0.6, GROUND, 1.9), V(-1.15, GROUND, -0.1), V(-1.5, FLOOR, -2.0), V(-1.15, GROUND, -0.1), V(0.6, GROUND, 1.9), V(2.6, GROUND, 2.0), V(5.4, GROUND, 0.2)];
    const w = new Walker(pts, [4, 0, 2.5, 0, 0, 4.5, 0, 0, 1.5, 0], 0.8, [null, null, 3.0, null, null, Math.PI / 2 + 0.3, null, null, 3.0, null]);
    folk.animate((t, dt) => {
      w.step(dt);
      const b = f.bones;
      f.rest();
      f.mesh.position.copy(w.pos);
      f.mesh.position.y += w.moving ? Math.abs(Math.cos(w.phase)) * 0.018 : 0;
      f.mesh.rotation.y = w.heading;
      walkLegs(b, w.phase, w.moving ? 0.8 : 0);
      const sw = w.moving ? Math.sin(w.phase) : 0;
      b[B.armL].rotation.set(-0.15, 0, 0.25);
      b[B.foreL].rotation.set(-1.45, 0, -0.2);
      b[B.armR].rotation.set(sw * 0.3 + (w.moving ? 0 : -0.25 * Math.max(0, Math.sin(t * 0.9))), 0, -0.08);
      b[B.foreR].rotation.x = -0.25 - (w.moving ? 0 : 0.6 * Math.max(0, Math.sin(t * 0.9)));
      b[B.head].rotation.set(w.moving ? 0 : 0.2, w.moving ? 0 : Math.sin(t * 0.5) * 0.45, 0);
    });
  }

  // --- The atole seller stirring, and a customer sipping -------------------------------------------------------
  {
    const T = new THREE.Matrix4().makeRotationY(-0.25).setPosition(SPOT.atole);
    const P = (x: number, z: number) => V(x, 0, z).applyMatrix4(T);
    const sp = P(0.1, -0.68);
    const f = folk.figure({ jacket: 0x2a6a5a, trousers: 0x222222, dress: 0x2a5a6a, ruffle: 0x1a4a5a, hat: 'rebozo', hatColor: 0x6a2a3a }, sp.x, GROUND, sp.z, -0.25);
    const ladle = prop((b) => {
      b.add(new THREE.CylinderGeometry(0.01, 0.01, 0.5, 5), M(0, -0.05, 0), { color: 0x6a4a30 });
    }, 0.8);
    ladle.position.set(0, -0.3, 0.08);
    ladle.rotation.x = 1.0;
    folk.attach(f.bones[B.foreR], ladle);
    folk.animate((t) => {
      const b = f.bones;
      f.rest();
      const a = t * 2.2;
      b[B.spine].rotation.x = 0.16;
      b[B.armR].rotation.set(-0.75 + Math.sin(a) * 0.12, 0, -0.1 + Math.cos(a) * 0.12);
      b[B.foreR].rotation.set(-0.85, 0, 0.25 + Math.sin(a) * 0.12);
      b[B.armL].rotation.set(-0.35, 0, 0.12);
      b[B.foreL].rotation.set(-1.2, 0, -0.3);
      b[B.head].rotation.set(0.32, Math.sin(t * 0.3) * 0.35, Math.sin(t * 0.21) * 0.06);
    });
    const cp = P(-0.3, 1.05);
    const g = folk.figure({ jacket: 0x5a4a6a, trousers: 0x3a3030, shirt: 0xe0d8c8, tie: 0x6a1a1a, hat: 'fedora', hatColor: 0x3a3028 }, cp.x, GROUND, cp.z, Math.PI - 0.25 + 0.2);
    const cup = prop((b) => b.add(new THREE.CylinderGeometry(0.035, 0.028, 0.08, 10), M(0, 0, 0), { color: 0xf4f0e6 }), 0.5);
    cup.position.set(0, -0.3, 0.03);
    folk.attach(g.bones[B.foreR], cup);
    folk.animate((t) => {
      const b = g.bones;
      g.rest();
      const c = t % 7.5;
      const sip = c > 4.5 && c < 6.8 ? Math.sin(((c - 4.5) / 2.3) * Math.PI) : 0;
      b[B.armR].rotation.set(-0.5 - sip * 0.9, 0, -0.15 + sip * 0.25);
      b[B.foreR].rotation.set(-1.1 - sip * 0.7, 0, 0.3);
      b[B.armL].rotation.set(0.05, 0, 0.12);
      b[B.foreL].rotation.set(-0.1, 0, 0);
      b[B.head].rotation.set(-sip * 0.35 + 0.08, Math.sin(t * 0.27) * 0.3 * (1 - sip), 0);
      b[B.hips].rotation.y = 0.1;
      b[B.thighL].rotation.y = 0.15;
    });
  }

  // --- Inside: a seller setting out her buckets, another tying bunches, a shopper looking ---------------------------
  {
    const s = STALL_SPOTS.vendorA;
    const f = folk.figure({ jacket: 0xb04a3a, trousers: 0x2a2a2a, dress: 0x3a5aa0, ruffle: 0x2a4a90, hat: 'flowers', hatColor: 0x1a1a1a }, s.x, s.y, s.z, Math.PI / 2);
    folk.animate((t) => {
      const b = f.bones;
      f.rest();
      const c = t % 9;
      const reach = c < 3 ? Math.sin((c / 3) * Math.PI) : c > 5 && c < 7.5 ? Math.sin(((c - 5) / 2.5) * Math.PI) * 0.6 : 0;
      b[B.spine].rotation.x = 0.15 + reach * 0.55;
      b[B.chest].rotation.x = reach * 0.15;
      b[B.armR].rotation.set(-0.6 - reach * 0.6, 0, -0.1);
      b[B.foreR].rotation.set(-0.7 + reach * 0.3 + Math.sin(t * 4) * 0.1 * reach, 0, 0.2);
      b[B.armL].rotation.set(-0.5 - reach * 0.4, 0, 0.15);
      b[B.foreL].rotation.set(-0.9, 0, -0.2);
      b[B.thighL].rotation.x = -reach * 0.25;
      b[B.shinL].rotation.x = reach * 0.4;
      b[B.head].rotation.set(0.2 + reach * 0.15, Math.sin(t * 0.35) * 0.25, 0);
    });
  }
  {
    const s = STALL_SPOTS.vendorB;
    const f = folk.figure({ jacket: 0xe0d8c8, trousers: 0x2a3a4a, shirt: 0xe8e0d0, hat: 'straw', hatColor: 0xd0b880, rolled: true }, s.x, s.y, s.z, Math.PI / 2);
    const bunch = prop((b) => {
      b.add(new THREE.CylinderGeometry(0.04, 0.035, 0.32, 6), M(0, 0, 0), { color: 0x3a5a22 });
      for (let k = 0; k < 9; k++) {
        const a = r() * Math.PI * 2;
        b.add(new THREE.IcosahedronGeometry(0.065, 1), M(Math.cos(a) * 0.07, 0.17 + r() * 0.05, Math.sin(a) * 0.07), { color: marigold(r) });
      }
    }, 0.85, 0.08);
    bunch.position.set(0, -0.3, 0.05);
    bunch.rotation.x = -1.4;
    folk.attach(f.bones[B.foreL], bunch);
    folk.animate((t) => {
      const b = f.bones;
      f.rest();
      const tw = Math.sin(t * 3.1);
      b[B.spine].rotation.x = 0.12;
      b[B.armL].rotation.set(-0.7, 0, 0.3);
      b[B.foreL].rotation.set(-1.1, 0, -0.4);
      b[B.armR].rotation.set(-0.65 + tw * 0.05, 0, -0.3);
      b[B.foreR].rotation.set(-1.15, 0, 0.45 + tw * 0.25);
      b[B.head].rotation.set(0.42, Math.sin(t * 0.2) * 0.12, 0);
      bunch.rotation.y = Math.sin(t * 0.8) * 0.4;
    });
  }
  {
    const s = STALL_SPOTS.shopper;
    const f = folk.figure({ jacket: 0x8a5a7a, trousers: 0x2a2a2a, dress: 0x6a2a4a, ruffle: 0x5a1a3a, hat: 'rebozo', hatColor: 0x3a4a6a }, s.x, s.y, s.z, -Math.PI / 2);
    const basket = prop((b) => {
      b.add(new THREE.LatheGeometry([new THREE.Vector2(0, 0), new THREE.Vector2(0.12, 0), new THREE.Vector2(0.15, 0.12), new THREE.Vector2(0.13, 0.12), new THREE.Vector2(0.11, 0.03), new THREE.Vector2(0, 0.03)], 12), M(0, -0.18, 0), { color: 0xa87a48 });
      b.add(new THREE.TorusGeometry(0.14, 0.01, 4, 12, Math.PI), M(0, -0.06, 0), { color: 0x8a6038 });
      for (let k = 0; k < 4; k++) b.add(new THREE.IcosahedronGeometry(0.08, 1), M((r() - 0.5) * 0.12, -0.05, (r() - 0.5) * 0.12), { color: new THREE.Color(0.95, 0.95, 0.93) });
    }, 0.85, 0.05);
    basket.position.set(0.04, -0.2, 0.04);
    folk.attach(f.bones[B.foreL], basket);
    folk.animate((t) => {
      const b = f.bones;
      f.rest();
      const c = t % 11;
      const point = c > 6 && c < 8.5 ? Math.sin(((c - 6) / 2.5) * Math.PI) : 0;
      b[B.armL].rotation.set(-0.15, 0, 0.25);
      b[B.foreL].rotation.set(-1.45, 0, -0.2);
      b[B.armR].rotation.set(-1.1 * point, 0, -0.1 - 0.2 * point);
      b[B.foreR].rotation.set(-0.2 - 0.3 * point, 0, 0);
      b[B.head].rotation.set(0.1 + 0.15 * (1 - point), Math.sin(t * 0.33) * 0.5 * (1 - point) + 0.2 * point, 0);
      b[B.spine].rotation.x = 0.05;
      b[B.hips].rotation.y = Math.sin(t * 0.15) * 0.1;
    });
  }

  // --- An old man on the bench under the tree, reading the morning paper ------------------------------------------
  {
    const c = SEATS.bench;
    const f = folk.figure({ jacket: 0x5a4c3c, trousers: 0x3c3a38, shirt: 0xd8d0c0, tie: 0x2a3a5a, hat: 'fedora', hatColor: 0x4a3c2c }, c.x - 0.06, c.y + 0.08 - 0.92, c.z + 0.32, Math.PI / 2);
    // two leaves of newsprint folded open, columns of grey type
    const paper = prop((b) => {
      for (const s of [-1, 1]) {
        b.add(new THREE.PlaneGeometry(0.24, 0.32).translate(s * 0.12, 0, 0).rotateY(-s * 0.22), M(0, 0, 0), { color: 0xd8d4c8 });
        for (let k = 0; k < 7; k++) b.add(new THREE.PlaneGeometry(0.06, 0.012 + r() * 0.01).translate(s * (0.06 + (k % 3) * 0.07), 0.12 - Math.floor(k / 3) * 0.1, 0.002).rotateY(-s * 0.22), M(0, 0, 0), { color: 0x6a6660 });
        for (let k = 0; k < 4; k++) b.add(new THREE.PlaneGeometry(0.2, 0.004).translate(s * 0.12, 0.05 - k * 0.04, -0.002).rotateY(-s * 0.22), M(0, 0, 0), { color: 0x9a968e });
      }
    }, 0.9, 0.15);
    (paper.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
    paper.position.set(0, -0.1, 0.4);
    paper.rotation.set(-0.5, 0, 0);
    folk.attach(f.bones[B.chest], paper);
    folk.animate((t) => {
      const b = f.bones;
      f.rest();
      sitThighs(b);
      b[B.thighL].rotation.y = 0.12;
      b[B.thighR].rotation.y = -0.1;
      // now and then he lowers the paper and looks out over the plaza
      const cyc = t % 17;
      const look = cyc > 11 && cyc < 15 ? Math.sin(((cyc - 11) / 4) * Math.PI) : 0;
      b[B.spine].rotation.x = -0.06;
      b[B.chest].rotation.x = 0.04;
      b[B.armL].rotation.set(-0.75 + look * 0.35, 0, 0.32);
      b[B.foreL].rotation.set(-1.25 + look * 0.3, 0, -0.35);
      b[B.armR].rotation.set(-0.75 + look * 0.35, 0, -0.32);
      b[B.foreR].rotation.set(-1.25 + look * 0.3, 0, 0.35);
      paper.position.set(0, -0.1 - look * 0.12, 0.4 - look * 0.05);
      paper.rotation.set(-0.5 - look * 0.5, 0, 0);
      b[B.head].rotation.set(0.38 * (1 - look) - 0.05, look * 0.55, 0);
    });
  }

  // --- The seller on her stool out in the plaza, offering a bunch to whoever passes ---------------------------------
  {
    const s = SEATS.stool;
    const ry = Math.atan2(SEATS.mat.x - s.x, SEATS.mat.z - s.z);
    const f = folk.figure({ jacket: 0xb0583a, trousers: 0x2a2a2a, dress: 0x2a4a6a, ruffle: 0x7a2a3a, hat: 'rebozo', hatColor: 0x5a2a5a }, s.x - Math.sin(ry) * 0.04, s.y + 0.08 - 0.92, s.z - Math.cos(ry) * 0.04, ry);
    const bunch = prop((b) => {
      b.add(new THREE.CylinderGeometry(0.035, 0.03, 0.3, 6), M(0, 0, 0), { color: 0x3a5a22 });
      for (let k = 0; k < 9; k++) {
        const a = r() * Math.PI * 2;
        b.add(new THREE.IcosahedronGeometry(0.06, 1), M(Math.cos(a) * 0.06, 0.16 + r() * 0.05, Math.sin(a) * 0.06), { color: marigold(r) });
      }
    }, 0.85, 0.08);
    // held by the stems, heads up and out
    bunch.position.set(0, -0.3, 0.0);
    bunch.rotation.x = Math.PI - 0.4;
    folk.attach(f.bones[B.foreR], bunch);
    folk.animate((t) => {
      const b = f.bones;
      f.rest();
      // knees up on the low stool
      b[B.thighL].rotation.set(-1.85, 0.18, 0);
      b[B.thighR].rotation.set(-1.85, -0.18, 0);
      b[B.shinL].rotation.x = 1.75;
      b[B.shinR].rotation.x = 1.75;
      const cyc = t % 9.5;
      const offer = cyc > 5 && cyc < 8.5 ? Math.sin(((cyc - 5) / 3.5) * Math.PI) : 0;
      const tidy = Math.sin(t * 1.7) * (1 - offer);
      b[B.spine].rotation.x = 0.32 - offer * 0.15;
      b[B.chest].rotation.x = 0.1;
      // left forearm along her knee, right hand working the bunch, then holding it out
      b[B.armL].rotation.set(-0.95, 0, 0.18);
      b[B.foreL].rotation.set(-0.85, 0, -0.25);
      b[B.armR].rotation.set(-1.05 - offer * 0.55 + tidy * 0.06, 0, -0.16);
      b[B.foreR].rotation.set(-0.9 + offer * 0.45, 0, 0.2);
      b[B.head].rotation.set(0.3 - offer * 0.3, offer * -0.4 + Math.sin(t * 0.3) * 0.15, 0);
    });
  }

  // --- Pigeons ------------------------------------------------------------------------------------------------
  const pigeons = buildPigeons(o.perches, () => child.mesh.position);
  group.add(pigeons.group);

  // --- A dog asleep in the sun by the fountain ----------------------------------------------------------------------
  const dog = buildDog(SPOT.dog);
  group.add(dog.group);

  return {
    group,
    pickables,
    update(t, dt) {
      folk.update(t, dt);
      pigeons.update(t, dt);
      dog.update(t);
    },
  };
}

// ------------------------------------------------------------------------------------------------------------------

function pigeonBody(): THREE.BufferGeometry {
  const b = new Batch();
  const grey = 0x8b93a2;
  b.add(new THREE.SphereGeometry(0.07, 12, 8), M(0, 0.1, 0, 0, -0.2, 0, 0.78, 0.74, 1.3), {
    shade: (p, _n, c) => {
      c.set(grey);
      if (p.z > 0.02 && p.y > 0.1) c.lerp(new THREE.Color(0x5a7a6a), 0.6);
      if (p.y > 0.12 && Math.abs(p.z + 0.03) < 0.012) c.multiplyScalar(0.35);
      if (p.y > 0.12 && Math.abs(p.z + 0.06) < 0.01) c.multiplyScalar(0.35);
      if (p.y < 0.07) c.multiplyScalar(0.9);
    },
  });
  b.add(new THREE.SphereGeometry(0.036, 10, 8), M(0, 0.175, 0.085), { color: 0x6c7484 });
  b.add(new THREE.SphereGeometry(0.03, 8, 6), M(0, 0.15, 0.075), { color: 0x6a5a8a });
  b.add(new THREE.ConeGeometry(0.009, 0.035, 5).rotateX(Math.PI / 2), M(0, 0.17, 0.125), { color: 0x2a2626 });
  for (const s of [-1, 1]) b.add(new THREE.SphereGeometry(0.007, 5, 4), M(s * 0.026, 0.184, 0.1), { color: 0xd87a20 });
  b.add(new THREE.BoxGeometry(0.06, 0.012, 0.11), M(0, 0.09, -0.12, 0, 0.25, 0), { color: 0x4a505a });
  for (const s of [-1, 1]) b.add(new THREE.CylinderGeometry(0.006, 0.006, 0.06, 4), M(s * 0.02, 0.03, 0.0), { color: 0xc04a4a });
  return b.geometry();
}

function pigeonWing(): THREE.BufferGeometry {
  const sh = new THREE.Shape();
  sh.moveTo(0, -0.04);
  sh.quadraticCurveTo(0.12, -0.05, 0.2, -0.02);
  sh.quadraticCurveTo(0.14, 0.03, 0, 0.04);
  const g = new THREE.ShapeGeometry(sh, 4).rotateX(-Math.PI / 2);
  const b = new Batch();
  b.add(g, null, { shade: (p, _n, c) => c.set(p.x > 0.13 ? 0x3a3e48 : 0x8b93a2) });
  return b.geometry();
}

function buildPigeons(perches: THREE.Vector3[], scare: () => THREE.Vector3): { group: THREE.Group; update(t: number, dt: number): void } {
  const N = 14;
  const r = rng(88);
  const mat = shade(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 }), { key: 'pigeon' });
  const wmat = shade(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide }), { key: 'pigeonw' });
  const bodies = new THREE.InstancedMesh(pigeonBody(), mat, N);
  const wings = new THREE.InstancedMesh(pigeonWing(), wmat, N * 2);
  bodies.castShadow = wings.castShadow = true;
  bodies.receiveShadow = wings.receiveShadow = true;
  bodies.frustumCulled = wings.frustumCulled = false;
  bodies.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  wings.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const f = SPOT.fountain;
  const groundSpot = () => {
    for (;;) {
      const p = V(-2.6 + r() * 7.2, GROUND, 1.7 + r() * 5.2);
      if (p.distanceTo(V(f.x, GROUND, f.z)) > 1.75 && p.distanceTo(V(SPOT.cart.x, GROUND, SPOT.cart.z)) > 1.3 && p.distanceTo(V(SPOT.atole.x, GROUND, SPOT.atole.z)) > 1.2) return p;
    }
  };
  type Bird = { p: THREE.Vector3; h: number; state: 'ground' | 'fly' | 'perch'; from: THREE.Vector3; to: THREE.Vector3; ctl: THREE.Vector3; u: number; dur: number; next: number; target: THREE.Vector3; peck: number; seed: number };
  const birds: Bird[] = Array.from({ length: N }, (_, i) => {
    const p = i < 11 ? groundSpot() : perches[i % perches.length].clone();
    return { p, h: r() * 6.28, state: i < 11 ? 'ground' : 'perch', from: p.clone(), to: p.clone(), ctl: p.clone(), u: 0, dur: 1, next: 4 + r() * 14, target: p.clone(), peck: r() * 2, seed: r() * 10 };
  });
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const one = new THREE.Vector3(1, 1, 1);
  const zero = new THREE.Vector3(0, 0, 0);
  const tmp = new THREE.Vector3();
  const takeOff = (bd: Bird, toPerch: boolean) => {
    bd.from.copy(bd.p);
    bd.to.copy(toPerch ? perches[Math.floor(r() * perches.length)] : groundSpot());
    const mid = bd.from.clone().lerp(bd.to, 0.5);
    mid.y = Math.max(bd.from.y, bd.to.y) + 1.2 + r() * 1.2;
    bd.ctl.copy(mid);
    bd.dur = 1.2 + bd.from.distanceTo(bd.to) * 0.22;
    bd.u = 0;
    bd.state = 'fly';
  };
  return {
    group: (() => {
      const g = new THREE.Group();
      g.add(bodies, wings);
      return g;
    })(),
    update(t, dt) {
      const kid = scare();
      birds.forEach((bd, i) => {
        let pitch = 0;
        let flap = -1;
        if (bd.state === 'ground') {
          bd.next -= dt;
          const near = tmp.set(kid.x - bd.p.x, 0, kid.z - bd.p.z).length() < 1.1;
          if (near || bd.next < 0) {
            takeOff(bd, near ? r() < 0.6 : r() < 0.35);
            bd.next = 6 + r() * 18;
          } else {
            // wander and peck
            const d = tmp.set(bd.target.x - bd.p.x, 0, bd.target.z - bd.p.z);
            if (d.length() < 0.05) {
              bd.peck -= dt;
              if (bd.peck < 0) {
                bd.target.set(bd.p.x + (r() - 0.5) * 0.8, GROUND, bd.p.z + (r() - 0.5) * 0.8);
                if (bd.target.distanceTo(V(f.x, GROUND, f.z)) < 1.7) bd.target.copy(bd.p);
                bd.peck = 1 + r() * 2.5;
              }
              pitch = Math.max(0, Math.sin(t * 9 + bd.seed)) ** 4 * 0.7;
            } else {
              d.normalize();
              bd.p.addScaledVector(d, dt * 0.28);
              bd.h += wrap(Math.atan2(d.x, d.z) - bd.h) * Math.min(1, dt * 8);
              pitch = Math.abs(Math.sin(t * 14 + bd.seed)) * 0.15;
            }
          }
        } else if (bd.state === 'fly') {
          bd.u += dt / bd.dur;
          const u = Math.min(1, bd.u);
          const a = bd.from.clone().lerp(bd.ctl, u);
          const b = bd.ctl.clone().lerp(bd.to, u);
          const np = a.lerp(b, u);
          const vel = np.clone().sub(bd.p);
          if (vel.lengthSq() > 1e-8) bd.h = Math.atan2(vel.x, vel.z);
          pitch = -Math.atan2(vel.y, Math.hypot(vel.x, vel.z) + 1e-5) * 0.6;
          bd.p.copy(np);
          flap = Math.sin(t * 34 + bd.seed) * (u > 0.85 ? 0.5 : 1);
          if (bd.u >= 1) {
            bd.state = bd.to.y > GROUND + 0.1 ? 'perch' : 'ground';
            bd.target.copy(bd.p);
            bd.next = 5 + r() * 16;
          }
        } else {
          bd.next -= dt;
          pitch = Math.sin(t * 0.7 + bd.seed) * 0.05;
          if (bd.next < 0) {
            takeOff(bd, false);
            bd.next = 8 + r() * 12;
          }
        }
        e.set(pitch, bd.h, 0, 'YXZ');
        q.setFromEuler(e);
        m4.compose(bd.p, q, one);
        bodies.setMatrixAt(i, m4);
        for (const s of [-1, 1]) {
          if (flap < -0.99) {
            m4.compose(bd.p, q, zero);
          } else {
            e.set(pitch, bd.h, s * flap * 0.9, 'YXZ');
            q.setFromEuler(e);
            const at = tmp.set(s * 0.03, 0.13, 0.01).applyEuler(new THREE.Euler(pitch, bd.h, 0, 'YXZ')).add(bd.p);
            m4.compose(at, q, new THREE.Vector3(s, 1, 1));
          }
          wings.setMatrixAt(i * 2 + (s > 0 ? 1 : 0), m4);
        }
      });
      bodies.instanceMatrix.needsUpdate = true;
      wings.instanceMatrix.needsUpdate = true;
    },
  };
}

function buildDog(at: THREE.Vector3): { group: THREE.Group; update(t: number): void } {
  const mat = shade(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 }), { key: 'dog' });
  const tan = 0xb48a58;
  const cream = 0xeadcc0;
  const body = new Batch();
  // curled: the body a bean, legs tucked, the tail round the front
  body.add(new THREE.SphereGeometry(0.2, 16, 12), M(0, 0.15, 0, 0, 0, 0, 1.0, 0.68, 1.45), {
    shade: (p, _n, c) => c.set(p.x > 0.1 && p.z > 0.05 ? cream : tan).multiplyScalar(p.y < 0.08 ? 0.85 : 1),
  });
  body.add(new THREE.SphereGeometry(0.13, 12, 10), M(0.05, 0.13, -0.24, 0, 0, 0, 1.1, 0.8, 1.0), { color: tan });
  for (const [x, z, ry] of [
    [0.18, 0.18, 0.6],
    [0.2, 0.06, 0.3],
    [0.16, -0.28, 0.9],
  ])
    body.add(new THREE.CapsuleGeometry(0.035, 0.2, 3, 6).rotateZ(Math.PI / 2), M(x, 0.04, z, ry), { color: cream });
  const tailPts = [V(-0.05, 0.08, -0.33), V(0.15, 0.06, -0.36), V(0.3, 0.05, -0.2), V(0.32, 0.05, 0.02)];
  for (let i = 0; i < tailPts.length - 1; i++) {
    const a = tailPts[i];
    const b = tailPts[i + 1];
    const len = a.distanceTo(b);
    const g = new THREE.CapsuleGeometry(0.03, len, 3, 6).rotateX(Math.PI / 2);
    const m = new THREE.Matrix4().lookAt(a, b, new THREE.Vector3(0, 1, 0)).setPosition(a.clone().add(b).multiplyScalar(0.5));
    body.add(g, m, { color: i === tailPts.length - 2 ? cream : tan });
  }
  const bodyMesh = body.mesh(mat);
  const head = new Batch();
  head.add(new THREE.SphereGeometry(0.1, 14, 10), M(0, 0, 0, 0, 0, 0, 1, 0.85, 1.05), { color: tan });
  head.add(new THREE.CapsuleGeometry(0.045, 0.08, 4, 8).rotateX(Math.PI / 2), M(0.0, -0.03, 0.1), { color: cream });
  head.add(new THREE.SphereGeometry(0.018, 6, 4), M(0, -0.02, 0.165), { color: 0x1a1414 });
  for (const s of [-1, 1]) head.add(new THREE.SphereGeometry(0.01, 5, 4).scale(1.4, 0.3, 1), M(s * 0.045, 0.025, 0.08), { color: 0x2a1a14 });
  head.add(new THREE.SphereGeometry(0.06, 8, 6).scale(0.35, 1, 0.8), M(-0.085, 0.0, -0.01, 0, 0, 0.5), { color: 0x8a6440 });
  const headMesh = head.mesh(mat);
  const ear = new Batch();
  ear.add(new THREE.SphereGeometry(0.06, 8, 6).scale(0.35, 1, 0.8).translate(0, -0.04, 0), M(0, 0, 0), { color: 0x8a6440 });
  const earMesh = ear.mesh(mat);
  earMesh.position.set(0.085, 0.04, -0.01);
  earMesh.rotation.z = -0.5;
  headMesh.add(earMesh);
  headMesh.position.set(0.14, 0.1, 0.24);
  headMesh.rotation.set(0.2, 0.5, -0.35);
  const group = new THREE.Group();
  group.add(bodyMesh, headMesh);
  group.position.copy(at);
  group.rotation.y = 2.4;
  group.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return {
    group,
    update(t: number) {
      const br = Math.sin(t * 1.7) * 0.5 + 0.5;
      bodyMesh.scale.set(1 + br * 0.03, 1 + br * 0.05, 1);
      const tw = t % 9;
      earMesh.rotation.z = -0.5 + (tw > 7.6 && tw < 8.0 ? Math.sin((tw - 7.6) * Math.PI * 5) * 0.4 : 0);
      headMesh.position.y = 0.1 + br * 0.006;
    },
  };
}
