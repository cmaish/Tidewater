import * as THREE from 'three';
import { B, Batch, M, sitThighs, townsfolk, type Figure, type Style } from '../../common';
import type { CafeInside } from './cafe';
import { CINE_MID, FACADE_Z, WALK_Y, groundY } from './layout';
import type { Street } from './street';
import { R, atlasPlane } from './paint';

export interface Folk {
  group: THREE.Group;
  pickables: THREE.Object3D[];
  /** Figures indoors (the café, the kiosk, the telephone box): they cast no shadows and stay out of the mirror. */
  indoor: THREE.Object3D[];
  update(t: number, dt: number): void;
}

const v3 = (x: number, z: number) => new THREE.Vector3(x, groundY(x, z), z);

const UPPER = 0.28;
const FORE = 0.2;
const _d = new THREE.Vector3();
const _p = new THREE.Vector3();
const _e = new THREE.Vector3();
const _w = new THREE.Vector3();
const _q = new THREE.Quaternion();
const Y_UP = new THREE.Vector3(0, 1, 0);

/** The (x, 0, z) turn that swings a bone's rest direction (straight down) onto `dir`, given in its parent's space. */
function swing(bone: THREE.Object3D, dir: THREE.Vector3) {
  const c = Math.asin(THREE.MathUtils.clamp(dir.x, -1, 1));
  bone.rotation.set(Math.atan2(-dir.z, -dir.y), 0, c);
}

/**
 * Two-bone reach: turns an upper arm and forearm so the wrist lands on `w` (in the chest's own space, where the
 * shoulders sit at (±0.19, 0.06, 0)), the elbow bending out toward `pole`. Optionally turns the hand to point at `aim`.
 */
function reach(b: THREE.Bone[], side: 'L' | 'R', w: THREE.Vector3, pole: THREE.Vector3, aim?: THREE.Vector3) {
  const arm = b[side === 'L' ? B.armL : B.armR];
  const fore = b[side === 'L' ? B.foreL : B.foreR];
  const hand = b[side === 'L' ? B.handL : B.handR];
  const s = _p.set(side === 'L' ? 0.19 : -0.19, 0.06, 0);
  _d.copy(w).sub(s);
  const raw = _d.length();
  if (raw < 1e-4) return;
  _d.divideScalar(raw);
  const len = THREE.MathUtils.clamp(raw, 0.12, UPPER + FORE - 0.002);
  const a = (UPPER * UPPER - FORE * FORE + len * len) / (2 * len);
  const h = Math.sqrt(Math.max(UPPER * UPPER - a * a, 0));
  // The elbow: along the reach, pushed out toward the pole.
  _e.copy(pole).addScaledVector(_d, -pole.dot(_d));
  if (_e.lengthSq() < 1e-8) _e.set(side === 'L' ? 1 : -1, 0, 0);
  _e.normalize().multiplyScalar(h).addScaledVector(_d, a).add(s);
  _w.copy(s).addScaledVector(_d, len);
  const u = _e.clone().sub(s).normalize();
  swing(arm, u);
  const f = _w.sub(_e).normalize().applyQuaternion(_q.setFromEuler(arm.rotation).invert());
  swing(fore, f);
  if (aim && hand) {
    // Aim the hand from the wrist at a point, in the forearm's space.
    const q = new THREE.Quaternion().setFromEuler(arm.rotation).multiply(_q.setFromEuler(fore.rotation));
    const g = aim.clone().sub(s.clone().addScaledVector(_d, len));
    if (g.lengthSq() > 1e-8) swing(hand, g.normalize().applyQuaternion(q.invert()));
  }
}

/** An open umbrella: eight gores on ribs, the shaft, a crook handle. Its origin is the hand. */
function umbrellaGeometry(color: THREE.ColorRepresentation): THREE.BufferGeometry {
  const b = new Batch();
  const can = new THREE.ConeGeometry(0.6, 0.26, 8, 3, true);
  // Sag each gore between its ribs, so it reads as cloth on a frame rather than a cone.
  const p = can.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const z = p.getZ(i);
    const a = Math.atan2(x, z);
    const r = Math.hypot(x, z);
    const sag = Math.abs(Math.sin(a * 4)) * 0.05 * (r / 0.6);
    p.setY(i, p.getY(i) - sag);
  }
  can.computeVertexNormals();
  b.add(can, M(0, 0.98, 0), { color });
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    b.add(new THREE.SphereGeometry(0.012, 5, 4), M(Math.sin(a) * 0.6, 0.85, Math.cos(a) * 0.6), { color: 0x9a9a9a });
  }
  b.add(new THREE.CylinderGeometry(0.009, 0.009, 1.08, 5), M(0, 0.54, 0), { color: 0x222222 });
  b.add(new THREE.CylinderGeometry(0.008, 0.002, 0.12, 5), M(0, 1.16, 0), { color: 0xb0b0b0 });
  b.add(new THREE.TorusGeometry(0.04, 0.011, 5, 10, Math.PI), M(0.04, 0.0, 0, 0, 0, Math.PI), { color: 0x3a2414 });
  return b.geometry();
}

/** Follows a route back and forth (or round), with pauses at its stops; reports where, which way, and whether moving. */
class Route {
  private leg = 0;
  private u = 0;
  private wait: number;
  private dirn = 1;
  readonly pos: THREE.Vector3;
  heading: number;
  moving = false;
  constructor(
    private pts: THREE.Vector3[],
    private speed: number,
    private pauses: number[],
    private loop = false,
    start = 0,
  ) {
    this.pos = pts[0].clone();
    this.wait = start;
    this.heading = Math.atan2(pts[1].x - pts[0].x, pts[1].z - pts[0].z);
  }
  /** Index of the stop it is waiting at (or -1 while walking). */
  stop = 0;
  step(dt: number): void {
    const n = this.pts.length;
    this.moving = false;
    if (this.wait > 0) {
      this.wait -= dt;
      return;
    }
    const ia = this.leg;
    const ib = this.loop ? (this.leg + 1) % n : this.leg + this.dirn;
    const a = this.pts[ia];
    const b = this.pts[ib];
    this.u += (dt * this.speed) / Math.max(0.01, a.distanceTo(b));
    this.stop = -1;
    if (this.u >= 1) {
      this.u = 0;
      this.leg = ib;
      if (!this.loop && (ib === n - 1 || ib === 0)) this.dirn = -this.dirn;
      this.wait = this.pauses[ib] ?? 0;
      this.stop = ib;
    }
    this.pos.copy(a).lerp(b, Math.min(1, this.u));
    this.pos.y = groundY(this.pos.x, this.pos.z);
    const want = Math.atan2(b.x - a.x, b.z - a.z);
    let d = want - this.heading;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    this.heading += d * Math.min(1, dt * 7);
    this.moving = true;
  }
}

/**
 * The calacas out in the rain: walkers under umbrellas on both pavements and across the boulevard, a couple sharing
 * one at the booth, the cashier under her lamp, the usher at the doors, the newspaper seller under the café's
 * awning, someone dashing across with a paper over their head, and a cat sheltering under the car.
 */
export function buildFolk(atlas: THREE.Texture, extra: { cafe: CafeInside; street: Street }): Folk {
  const tf = townsfolk();
  const umbrellaMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 1.4 });
  const propMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 });
  const paperMat = new THREE.MeshStandardMaterial({ map: atlas, roughness: 0.8, side: THREE.DoubleSide });
  const tmp = new THREE.Vector3();
  const black = umbrellaGeometry(0x0b0b0d);

  /** Where a figure's fist is: in the hand, just below the knuckles. */
  const fist = (f: Figure, side: 'L' | 'R', out: THREE.Vector3) => {
    const hand = f.bones[side === 'R' ? B.handR : B.handL];
    if (hand) return hand.localToWorld(out.set(0, -0.05, 0.012));
    return f.bones[side === 'R' ? B.foreR : B.foreL].localToWorld(out.set(0, -0.25, 0));
  };
  /** An umbrella held in a figure's right hand, kept upright (tilted a little into the rain): the fist round its shaft. */
  const umbrella = (f: Figure, geo = black) => {
    const u = new THREE.Mesh(geo, umbrellaMat);
    u.castShadow = true;
    tf.group.add(u);
    f.hold?.('R', 1);
    const up = new THREE.Vector3();
    return (tilt = 0.08, heading = 0) => {
      f.mesh.updateMatrixWorld(true);
      fist(f, 'R', tmp);
      u.rotation.set(Math.cos(heading) * tilt, 0, -Math.sin(heading) * tilt);
      // The grip is a hand's breadth up the shaft from the crook.
      up.set(0, 0.11, 0).applyEuler(u.rotation);
      u.position.copy(tmp).sub(up);
    };
  };

  const walkPose = (f: Figure, phase: number, moving: boolean, k = 1) => {
    const b = f.bones;
    const sw = moving ? Math.sin(phase) : 0;
    b[B.thighL].rotation.x = sw * 0.42 * k;
    b[B.thighR].rotation.x = -sw * 0.42 * k;
    b[B.shinL].rotation.x = moving ? Math.max(0, -Math.sin(phase - 0.6)) * 0.65 * k : 0;
    b[B.shinR].rotation.x = moving ? Math.max(0, Math.sin(phase - 0.6)) * 0.65 * k : 0;
    b[B.armL].rotation.x = -sw * 0.3;
  };
  const holdUmbrella = (f: Figure, t: number, inward = 0.18) => {
    const b = f.bones;
    b[B.armR].rotation.set(-0.42, 0, inward);
    b[B.foreR].rotation.set(-1.25 + Math.sin(t * 1.3) * 0.03, 0, 0);
  };

  // --- Walkers under umbrellas. ---
  const walkers: { style: Style; pts: THREE.Vector3[]; speed: number; pauses: number[]; geo?: THREE.BufferGeometry; start: number }[] = [
    { style: { jacket: 0x1c2028, trousers: 0x14161a, hat: 'fedora', hatColor: 0x1a1a1c, scale: 1.0 }, pts: [v3(-1.5, 9.2), v3(9.2, 9.2)], speed: 1.05, pauses: [2.5, 2], start: 0 },
    { style: { jacket: 0x4a3c2a, trousers: 0x2a2420, hat: 'fedora', hatColor: 0x3a3026, band: 0x1a1410, scale: 0.98 }, pts: [v3(6.3, -0.15), v3(-9.2, -0.15)], speed: 0.95, pauses: [1.5, 2.5], start: 3 },
    {
      style: { jacket: 0x3a1420, trousers: 0x1a1012, dress: 0x3a1420, ruffle: 0x1a0a0e, hat: 'rebozo', hatColor: 0x2a1418, scale: 0.94, sugar: 0xc8304a },
      pts: [v3(-9.3, 8.75), v3(-8.4, 7.55), v3(-7.0, 0.7), v3(-6.9, -1.5)],
      speed: 0.9,
      pauses: [3, 0, 0, 4],
      geo: umbrellaGeometry(0x5a0c16),
      start: 6,
    },
    { style: { jacket: 0x2a2622, trousers: 0x1a1816, hat: 'fedora', hatColor: 0x222020, scale: 1.03 }, pts: [v3(8.35, -9.2), v3(8.35, 6.6), v3(9.1, 9.2)], speed: 1.1, pauses: [2, 0, 2], start: 1 },
  ];
  for (const w of walkers) {
    const f = tf.figure(w.style, w.pts[0].x, w.pts[0].y, w.pts[0].z, 0);
    const route = new Route(w.pts, w.speed, w.pauses, false, w.start);
    const hold = umbrella(f, w.geo);
    let phase = Math.random() * 6;
    tf.animate((t, dt) => {
      f.rest();
      route.step(dt);
      phase += dt * (route.moving ? 7.2 * w.speed : 0);
      f.mesh.position.set(route.pos.x, route.pos.y + (route.moving ? Math.abs(Math.cos(phase)) * 0.02 : 0), route.pos.z);
      f.mesh.rotation.y = route.heading;
      walkPose(f, phase, route.moving);
      holdUmbrella(f, t);
      f.bones[B.head].rotation.y = route.moving ? Math.sin(t * 0.4 + w.speed * 9) * 0.2 : Math.sin(t * 0.8) * 0.5;
      hold(0.1, route.heading);
    });
  }

  // --- The couple at the booth, under one umbrella. ---
  const by = WALK_Y;
  const man = tf.figure({ jacket: 0x22262e, trousers: 0x181a1e, hat: 'fedora', hatColor: 0x2a2620, tie: 0x6a1018 }, CINE_MID + 0.22, by, -1.2, Math.PI);
  const woman = tf.figure({ jacket: 0x4a2a4a, trousers: 0x2a1a2a, dress: 0x4a2a4a, ruffle: 0x2a1424, hat: 'flowers', hatColor: 0x8a2a3a, scale: 0.93, sugar: 0x3a8ac8 }, CINE_MID - 0.3, by, -1.22, Math.PI - 0.15);
  const coupleUmb = umbrella(man);
  tf.animate((t) => {
    man.rest();
    woman.rest();
    const mb = man.bones;
    holdUmbrella(man, t, -0.35);
    // He reaches into his coat for the money, now and then.
    const pay = Math.max(0, Math.sin(t * 0.45)) ** 3;
    mb[B.armL].rotation.set(-0.5 * pay - 0.1, 0, -0.35 * pay);
    mb[B.foreL].rotation.set(-1.4 * pay, 0, 0);
    mb[B.head].rotation.set(0.15 * pay, Math.sin(t * 0.3) * 0.2, 0);
    const wb = woman.bones;
    wb[B.armR].rotation.set(-0.3, 0, -0.45);
    wb[B.foreR].rotation.set(-1.2, 0, 0);
    wb[B.armL].rotation.set(-0.15, 0, -0.1);
    wb[B.head].rotation.y = Math.sin(t * 0.37 + 1) * 0.55 - 0.2;
    wb[B.spine].rotation.z = Math.sin(t * 0.5) * 0.03;
    coupleUmb(0.02, Math.PI);
  });

  // --- The cashier in the booth, under her lamp. ---
  const cashier = tf.figure({ jacket: 0x1f4a3a, trousers: 0x1a1a1a, shirt: 0xe8dcc0, hat: 'none', scale: 0.92, sugar: 0xe0a020 }, CINE_MID, WALK_Y + 0.3, -2.62, 0);
  const visor = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.012, 16, 1, false, -Math.PI / 2, Math.PI), new THREE.MeshStandardMaterial({ color: 0x1a8a5a, roughness: 0.4, transparent: true, opacity: 0.85 }));
  visor.position.set(0, 0.26, 0.04);
  visor.rotation.x = 0.25;
  tf.attach(cashier.bones[B.head], visor);
  tf.animate((t) => {
    cashier.rest();
    const b = cashier.bones;
    sitThighs(b, Math.PI / 2);
    const slide = Math.max(0, Math.sin(t * 0.6 + 2)) ** 4;
    b[B.armR].rotation.set(-0.9 - 0.5 * slide, 0, 0.15);
    b[B.foreR].rotation.set(-0.9 + 0.5 * slide, 0, 0);
    b[B.armL].rotation.set(-0.8, 0, -0.1);
    b[B.foreL].rotation.set(-1.1, 0, 0.2);
    b[B.head].rotation.set(0.1 + Math.sin(t * 0.9) * 0.04, Math.sin(t * 0.25) * 0.35, 0);
    b[B.spine].rotation.x = 0.12;
  });

  // --- The usher at the doors: pillbox cap, braid, a sweep of the arm. ---
  const usher = tf.figure({ jacket: 0x5a0e16, trousers: 0x101014, shirt: 0xf0e8d8, bowtie: true, hat: 'none', scale: 1.0 }, -2.35, WALK_Y, -4.55, 0.15);
  const cap = new THREE.Group();
  const capBody = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.105, 0.09, 18), new THREE.MeshStandardMaterial({ color: 0x5a0e16, roughness: 0.5 }));
  const capBand = new THREE.Mesh(new THREE.TorusGeometry(0.104, 0.012, 6, 20).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xc8a040, roughness: 0.3, metalness: 1 }));
  capBand.position.y = -0.02;
  cap.add(capBody, capBand);
  cap.position.set(0.02, 0.33, 0.0);
  cap.rotation.z = -0.15;
  tf.attach(usher.bones[B.head], cap);
  const braid = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.01, 5, 14, Math.PI * 1.2), capBand.material);
  braid.position.set(0.17, -0.02, 0.05);
  braid.rotation.set(0.3, 1.4, 0);
  tf.attach(usher.bones[B.chest], braid);
  tf.animate((t) => {
    usher.rest();
    const b = usher.bones;
    const c = (t % 9) / 9;
    const g = Math.sin(Math.min(1, Math.max(0, (c - 0.6) / 0.35)) * Math.PI);
    b[B.armL].rotation.set(-0.15 - 0.9 * g, 0, 0.1 + 0.7 * g);
    b[B.foreL].rotation.set(-0.3 * g, 0, 0);
    b[B.armR].rotation.set(0.05, 0, 0.08);
    b[B.head].rotation.y = g * 0.6 + Math.sin(t * 0.3) * 0.15;
    b[B.spine].rotation.x = -0.03;
    b[B.hips].position.y += Math.sin(t * 0.7) * 0.004;
  });

  // --- The newspaper seller under the café's awning, a paper held up. ---
  const seller = tf.figure({ jacket: 0x3a3428, trousers: 0x2a2620, shirt: 0xd8d0bc, hat: 'none', scale: 0.96 }, 2.75, WALK_Y, -2.8, -0.25);
  const flatCap = new THREE.Group();
  const cg = new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.45, 1.1), new THREE.MeshStandardMaterial({ color: 0x4a4436, roughness: 0.9 }));
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.01, 12, 1, false, -Math.PI / 2, Math.PI).scale(1, 1, 0.8), cg.material);
  brim.position.set(0, 0.005, 0.08);
  flatCap.add(cg, brim);
  flatCap.position.set(0, 0.27, 0.0);
  flatCap.rotation.x = 0.1;
  tf.attach(seller.bones[B.head], flatCap);
  const held = new THREE.Mesh(atlasPlane(0.34, 0.22, R.paper), paperMat);
  held.position.set(0, -0.3, 0.06);
  held.rotation.set(Math.PI / 2, Math.PI, 0);
  tf.attach(seller.bones[B.foreR], held);
  const stack = new THREE.Group();
  const crate = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.42, 0.4), propMat);
  const cc = new Float32Array(crate.geometry.attributes.position.count * 3).fill(0.32);
  crate.geometry.setAttribute('color', new THREE.BufferAttribute(cc, 3));
  crate.position.y = 0.21;
  const pile = new THREE.Mesh(atlasPlane(0.44, 0.3, R.paper), paperMat);
  pile.rotation.x = -Math.PI / 2;
  pile.position.y = 0.5;
  const pileSide = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.08, 0.3), new THREE.MeshStandardMaterial({ color: 0xd8d0bc, roughness: 0.9 }));
  pileSide.position.y = 0.46;
  stack.add(crate, pileSide, pile);
  stack.position.set(2.2, WALK_Y, -2.95);
  stack.rotation.y = 0.2;
  stack.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) o.castShadow = o.receiveShadow = true;
  });
  tf.group.add(stack);
  tf.animate((t) => {
    seller.rest();
    const b = seller.bones;
    const c = (t % 7) / 7;
    const shout = Math.sin(Math.min(1, Math.max(0, (c - 0.15) / 0.5)) * Math.PI);
    b[B.armR].rotation.set(-0.5 - 2.0 * shout + Math.sin(t * 6) * 0.12 * shout, 0, -0.1);
    b[B.foreR].rotation.set(-1.2 + 0.9 * shout, 0, 0);
    b[B.armL].rotation.set(-0.35, 0, -0.15);
    b[B.foreL].rotation.set(-1.3, 0, 0);
    b[B.head].rotation.set(-0.15 * shout, Math.sin(t * 0.5) * 0.4, 0);
    b[B.spine].rotation.x = -0.06 * shout;
  });

  // --- Someone dashing across with a newspaper over their head. ---
  const dasher = tf.figure({ jacket: 0x6a5a3c, trousers: 0x2a2a30, shirt: 0xe8e0d0, tie: 0x1a3a6a, hat: 'none', scale: 0.98 }, 8.8, WALK_Y, 9.0, Math.PI);
  const sheet = new THREE.Mesh(atlasPlane(0.5, 0.36, R.paper).rotateX(-Math.PI / 2), paperMat);
  const sheetGeo = sheet.geometry as THREE.BufferGeometry;
  const sp = sheetGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < sp.count; i++) sp.setY(i, -Math.abs(sp.getX(i)) * 0.25);
  sheetGeo.computeVertexNormals();
  sheet.position.set(0, 0.38, 0.06);
  sheet.rotation.x = 0.15;
  tf.attach(dasher.bones[B.head], sheet);
  const dash = new Route([v3(8.8, 9.0), v3(8.4, 7.4), v3(0.7, 3.3), v3(0.35, 0.15), v3(-0.6, -1.45)], 3.1, [5, 0, 0, 0, 4.5], false, 4);
  let dphase = 0;
  tf.animate((t, dt) => {
    dasher.rest();
    dash.step(dt);
    const b = dasher.bones;
    dphase += dt * (dash.moving ? 11 : 0);
    const run = dash.moving ? 1 : 0;
    dasher.mesh.position.set(dash.pos.x, dash.pos.y + Math.abs(Math.sin(dphase)) * 0.06 * run, dash.pos.z);
    dasher.mesh.rotation.y = dash.heading;
    walkPose(dasher, dphase, dash.moving, 1.7);
    if (dash.moving) {
      b[B.shinL].rotation.x *= 1.6;
      b[B.shinR].rotation.x *= 1.6;
    }
    b[B.spine].rotation.x = 0.22 * run;
    b[B.armL].rotation.set(-2.75, 0, -0.25);
    b[B.armR].rotation.set(-2.75, 0, 0.25);
    b[B.foreL].rotation.set(0.55, 0, 0);
    b[B.foreR].rotation.set(0.55, 0, 0);
    b[B.head].rotation.set(-0.1 * run, dash.moving ? 0 : Math.sin(t * 2) * 0.3, 0);
  });

  // --- At the kiosk: the seller leaning on his counter, a customer under the brow leafing through a magazine. ---
  const { street, cafe } = extra;
  const kseller = tf.figure({ jacket: 0x2a3a2a, trousers: 0x1a1a18, shirt: 0xd8d0bc, vest: true, hat: 'none', scale: 0.95 }, street.seller.x, street.seller.y, street.seller.z, 0);
  const kcap = flatCap.clone();
  tf.attach(kseller.bones[B.head], kcap);
  // His palms rest on the papers on the counter (world points, turned into his chest's space each frame); now and
  // then the right one lifts a paper out to a customer.
  const KS = { w: new THREE.Vector3(), aim: new THREE.Vector3() };
  const ksPole = { L: new THREE.Vector3(1, -0.4, -0.6), R: new THREE.Vector3(-1, -0.4, -0.6) };
  tf.animate((t) => {
    kseller.rest();
    const b = kseller.bones;
    const c = (t % 11) / 11;
    const hand = Math.sin(Math.min(1, Math.max(0, (c - 0.55) / 0.3)) * Math.PI);
    b[B.spine].rotation.x = 0.2;
    b[B.head].rotation.set(-0.05, Math.sin(t * 0.4) * 0.35, 0);
    if (b[B.jaw]) b[B.jaw].rotation.x = hand * Math.max(0, Math.sin(t * 9)) * 0.25;
    kseller.mesh.updateMatrixWorld(true);
    const chest = b[B.chest];
    for (const side of ['L', 'R'] as const) {
      const lift = side === 'R' ? hand : 0;
      const x = street.seller.x + (side === 'L' ? 0.21 : -0.23);
      chest.worldToLocal(KS.w.set(x, WALK_Y + 1.13 + lift * 0.18, street.seller.z + 0.38 + lift * 0.2));
      chest.worldToLocal(KS.aim.set(x, WALK_Y + 1.05 + lift * 0.2, street.seller.z + 0.6 + lift * 0.2));
      reach(b, side, KS.w, ksPole[side], KS.aim);
    }
  });
  const browser = tf.figure({ jacket: 0x3a2a3a, trousers: 0x2a2228, dress: 0x3a2a3a, ruffle: 0x221624, hat: 'flowers', hatColor: 0x5a1a2a, scale: 0.94, sugar: 0xd8a030 }, street.browser.x, street.browser.y, street.browser.z, -Math.PI / 2 - 0.2);
  const mag = new THREE.Mesh(atlasPlane(0.22, 0.3, R.mags[3]), paperMat);
  mag.position.set(-0.02, -0.07, 0.07);
  mag.rotation.set(-0.9, Math.PI, 0.2);
  tf.attach(browser.bones[B.handL] ?? browser.bones[B.foreL], mag);
  const browserUmb = umbrella(browser, umbrellaGeometry(0x1e3a5a));
  tf.animate((t) => {
    browser.rest();
    const b = browser.bones;
    b[B.armL].rotation.set(-0.7, 0, -0.15);
    b[B.foreL].rotation.set(-1.25 + Math.sin(t * 0.7) * 0.05, 0, 0.3);
    holdUmbrella(browser, t, 0.05);
    b[B.head].rotation.set(0.42, -0.15 + Math.sin(t * 0.21) * 0.1, 0);
    b[B.spine].rotation.x = 0.06;
    b[B.hips].position.x += Math.sin(t * 0.3) * 0.01;
    browserUmb(0.22, browser.mesh.rotation.y + Math.PI);
  });

  // --- In the telephone box: someone talking, handset to the skull, the other hand on the shelf. ---
  const caller = tf.figure({ jacket: 0x5a4a32, trousers: 0x2a241c, shirt: 0xe0d8c4, tie: 0x6a1a14, hat: 'fedora', hatColor: 0x4a3c2a, band: 0x1a1410, scale: 0.97 }, street.caller.x, street.caller.y, street.caller.z, Math.PI);
  const handset = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.15, 3, 8), new THREE.MeshStandardMaterial({ color: 0x0c0c0c, roughness: 0.3 }));
  tf.group.add(handset);
  caller.hold?.('R', 1);
  // Head-space points: the earpiece against the right temple, the mouthpiece by the jaw; the fist round the middle.
  const EAR = new THREE.Vector3(-0.122, 0.15, -0.01);
  const MOUTH = new THREE.Vector3(-0.062, 0.062, 0.105);
  const GRIP = EAR.clone().add(MOUTH).multiplyScalar(0.5).add(new THREE.Vector3(-0.03, 0, 0.0));
  const AIM = GRIP.clone().add(new THREE.Vector3(0.02, 0.09, -0.06));
  const cw = { grip: new THREE.Vector3(), aim: new THREE.Vector3(), ear: new THREE.Vector3(), mouth: new THREE.Vector3(), wrist: new THREE.Vector3() };
  const POLE_R = new THREE.Vector3(-1, -0.45, 0.55);
  tf.animate((t) => {
    caller.rest();
    const b = caller.bones;
    b[B.head].rotation.set(0.1, -0.12 + Math.sin(t * 0.5) * 0.06, 0.1);
    b[B.spine].rotation.z = Math.sin(t * 0.33) * 0.03;
    b[B.armL].rotation.set(-0.55 - Math.max(0, Math.sin(t * 0.8)) * 0.25, 0, 0.1);
    b[B.foreL].rotation.set(-1.1, 0, 0);
    if (b[B.jaw]) b[B.jaw].rotation.x = Math.max(0, Math.sin(t * 7.0) * Math.sin(t * 1.3)) * 0.3;
    caller.mesh.updateMatrixWorld(true);
    const head = b[B.head];
    const chest = b[B.chest];
    // The handset follows the skull; the arm reaches for it.
    head.localToWorld(cw.ear.copy(EAR));
    head.localToWorld(cw.mouth.copy(MOUTH));
    head.localToWorld(cw.grip.copy(GRIP));
    head.localToWorld(cw.aim.copy(AIM));
    handset.position.copy(cw.ear).add(cw.mouth).multiplyScalar(0.5);
    handset.quaternion.setFromUnitVectors(Y_UP, cw.ear.sub(cw.mouth).normalize());
    chest.worldToLocal(cw.grip);
    chest.worldToLocal(cw.aim);
    // The fist sits a hand's breadth past the wrist, along the hand.
    cw.wrist.copy(cw.aim).sub(cw.grip).normalize().multiplyScalar(-0.05).add(cw.grip);
    reach(b, 'R', cw.wrist, POLE_R, cw.aim);
  });

  // --- In the café: a couple at the front table, a reader at the next, the waiter behind the counter. ---
  const sitAt = (f: Figure, seat: { p: THREE.Vector3; ry: number }) => {
    const sc = f.mesh.scale.y;
    const back = new THREE.Vector3(Math.sin(seat.ry), 0, Math.cos(seat.ry)).multiplyScalar(-0.06);
    f.mesh.position.set(seat.p.x + back.x, seat.p.y + 0.07 - 0.9 * sc, seat.p.z + back.z);
    f.mesh.rotation.y = seat.ry;
  };
  const sitters: Style[] = [
    { jacket: 0x2a3a5a, trousers: 0x1a1e28, shirt: 0xe8e0d0, tie: 0x8a2a1a, hat: 'none', scale: 0.98 },
    { jacket: 0x6a2a3a, trousers: 0x2a1a20, dress: 0x6a2a3a, ruffle: 0x3a1018, hat: 'none', scale: 0.93, sugar: 0x3ab0a0 },
    { jacket: 0x3a3a34, trousers: 0x22221e, shirt: 0xd8d0c0, hat: 'fedora', hatColor: 0x2a2a26, scale: 1.0 },
  ];
  const seatIdx = [0, 1, 3];
  const seated = sitters.map((st, i) => {
    const f = tf.figure(st, 0, 0, 0, 0);
    sitAt(f, cafe.seats[seatIdx[i]]);
    return f;
  });
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.026, 0.06, 10), new THREE.MeshStandardMaterial({ color: 0xf2ece0, roughness: 0.3 }));
  cup.position.set(0, -0.06, 0.03);
  tf.attach(seated[0].bones[B.handR] ?? seated[0].bones[B.foreR], cup);
  const paper = new THREE.Mesh(atlasPlane(0.44, 0.3, R.paper), paperMat);
  paper.position.set(-0.17, -0.06, 0.06);
  paper.rotation.set(-1.3, 0, 0);
  tf.attach(seated[2].bones[B.handL] ?? seated[2].bones[B.foreL], paper);
  tf.animate((t) => {
    for (const f of seated) {
      f.rest();
      sitThighs(f.bones, Math.PI / 2 - 0.08);
    }
    // He sips, now and then; she talks with her hands.
    const [a, w, r] = seated.map((f) => f.bones);
    const sip = Math.max(0, Math.sin(t * 0.35)) ** 6;
    a[B.spine].rotation.x = 0.12;
    a[B.armR].rotation.set(-0.55 - 0.5 * sip, 0, 0.12 + 0.1 * sip);
    a[B.foreR].rotation.set(-1.2 - 0.9 * sip, 0, 0.1);
    a[B.armL].rotation.set(-0.5, 0, -0.08);
    a[B.foreL].rotation.set(-1.0, 0, 0.2);
    a[B.head].rotation.set(0.05 - 0.2 * sip, Math.sin(t * 0.3) * 0.15, 0);
    const talk = Math.sin(t * 1.7) * 0.5 + 0.5;
    w[B.spine].rotation.x = 0.08;
    w[B.armL].rotation.set(-0.6 - 0.25 * talk, 0, 0.15);
    w[B.foreL].rotation.set(-1.3 + 0.3 * Math.sin(t * 2.3), 0.3 * talk, 0);
    w[B.armR].rotation.set(-0.5, 0, -0.1);
    w[B.foreR].rotation.set(-1.1, 0, -0.2);
    w[B.head].rotation.set(0.0, Math.sin(t * 0.6) * 0.2, Math.sin(t * 0.9) * 0.08);
    if (w[B.jaw]) w[B.jaw].rotation.x = Math.max(0, Math.sin(t * 8.0)) * talk * 0.28;
    r[B.spine].rotation.x = 0.05;
    r[B.armL].rotation.set(-0.85, 0, -0.25);
    r[B.foreL].rotation.set(-1.0, 0, 0.45);
    r[B.armR].rotation.set(-0.85, 0, 0.25);
    r[B.foreR].rotation.set(-1.0, 0, -0.45);
    r[B.head].rotation.set(0.35, Math.sin(t * 0.15) * 0.1, 0);
  });
  const waiter = tf.figure({ jacket: 0x1a1a1a, trousers: 0x141414, shirt: 0xf0ece0, bowtie: true, vest: true, apron: 0xece6d8, hat: 'none', scale: 1.0 }, cafe.counter.x, cafe.counter.y, cafe.counter.z, 0);
  const glassMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.025, 0.1, 10), new THREE.MeshStandardMaterial({ color: 0xc8d8d8, roughness: 0.05, transparent: true, opacity: 0.6 }));
  glassMesh.position.set(0, -0.07, 0.03);
  tf.attach(waiter.bones[B.handL] ?? waiter.bones[B.foreL], glassMesh);
  const POLISH = {
    wl: new THREE.Vector3(0.04, -0.17, 0.25), pl: new THREE.Vector3(1, -0.6, 0), al: new THREE.Vector3(0.03, 0.2, 0.3),
    wr: new THREE.Vector3(), pr: new THREE.Vector3(-1, -0.6, 0), ar: new THREE.Vector3(0.06, -0.08, 0.27),
  };
  let wpos = 0;
  tf.animate((t, dt) => {
    waiter.rest();
    const b = waiter.bones;
    // Polishing a glass, drifting along the counter now and then.
    const target = Math.sin(t * 0.13) > 0.3 ? 0.9 : Math.sin(t * 0.13) < -0.5 ? -0.8 : 0;
    const dx = target - wpos;
    wpos += Math.sign(dx) * Math.min(Math.abs(dx), dt * 0.6);
    const walking = Math.abs(dx) > 0.02;
    waiter.mesh.position.x = cafe.counter.x + wpos;
    walkPose(waiter, t * 7, walking, 0.6);
    // The glass upright in the left hand, the right hand working a cloth round it.
    reach(b, 'L', POLISH.wl, POLISH.pl, POLISH.al);
    POLISH.wr.set(-0.035 + Math.cos(t * 6) * 0.025, -0.075 + Math.sin(t * 6) * 0.02, 0.25);
    reach(b, 'R', POLISH.wr, POLISH.pr, POLISH.ar);
    b[B.head].rotation.set(0.25, Math.sin(t * 0.27) * 0.4, 0);
  });

  // --- Two more in the queue for the late show, under the marquee. ---
  const FOLD = {
    wl: new THREE.Vector3(-0.04, -0.15, 0.18), pl: new THREE.Vector3(1, -0.4, 0.5), al: new THREE.Vector3(-0.16, -0.13, 0.15),
    wr: new THREE.Vector3(0.04, -0.1, 0.2), pr: new THREE.Vector3(-1, -0.4, 0.5), ar: new THREE.Vector3(0.16, -0.08, 0.16),
  };
  const queue: [Style, number, number][] = [
    [{ jacket: 0x2a2a3a, trousers: 0x18181e, shirt: 0xe0d8c8, tie: 0x2a4a6a, hat: 'fedora', hatColor: 0x1e1e26, scale: 1.02 }, CINE_MID + 1.15, -1.32],
    [{ jacket: 0x5a3a2a, trousers: 0x2a1e18, dress: 0x5a3a2a, ruffle: 0x2a1810, hat: 'rebozo', hatColor: 0x3a2418, scale: 0.92, sugar: 0xe06a2a }, CINE_MID + 1.8, -1.5],
  ];
  const queueFigs: Figure[] = [];
  queue.forEach(([st, x, z], i) => {
    const f = tf.figure(st, x, WALK_Y, z, -Math.PI / 2 + (i ? 0.25 : 0.05));
    queueFigs.push(f);
    if (i === 0) {
      const cane = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.008, 0.88, 8).translate(0, -0.4, 0), umbrellaMat);
      const cg = cane.geometry as THREE.BufferGeometry;
      cg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(cg.attributes.position.count * 3).fill(0.05), 3));
      cane.rotation.set(0.2, 0, 0.1);
      tf.attach(f.bones[B.handR] ?? f.bones[B.foreR], cane);
    }
    tf.animate((t) => {
      f.rest();
      const b = f.bones;
      if (i === 0) {
        b[B.armR].rotation.set(-0.12, 0, 0.02);
        b[B.foreR].rotation.set(-0.35, 0, 0);
        b[B.armL].rotation.set(-0.1, 0, 0.12);
        b[B.head].rotation.set(-0.15 + Math.sin(t * 0.2) * 0.1, Math.sin(t * 0.33) * 0.3, 0);
      } else {
        // Arms folded against the damp: forearms across the waist, the right over the left.
        reach(b, 'L', FOLD.wl, FOLD.pl, FOLD.al);
        reach(b, 'R', FOLD.wr, FOLD.pr, FOLD.ar);
        b[B.head].rotation.set(0.05, Math.sin(t * 0.25 + 2) * 0.4 - 0.2, 0);
        b[B.hips].position.x += Math.sin(t * 0.4) * 0.012;
      }
    });
  });

  // --- The cat on the café's doorstep. ---
  const cat = buildCat();
  cat.group.position.set(6.12, WALK_Y + 0.005, FACADE_Z + 0.32);
  cat.group.rotation.y = 0.35;
  tf.group.add(cat.group);
  tf.animate((t) => {
    cat.tail.rotation.y = Math.sin(t * 1.3) * 0.5 + Math.sin(t * 3.1) * 0.12;
    const look = Math.sin(t * 0.21) > 0.6 ? 0.7 : Math.sin(t * 0.33) > 0.5 ? -0.5 : 0;
    cat.head.rotation.y += (look - cat.head.rotation.y) * 0.06;
    cat.head.rotation.z = Math.sin(t * 0.5) * 0.05;
  });

  const indoor = [kseller, caller, waiter, cashier, ...seated].map((f) => f.mesh);
  for (const m of indoor) m.traverse((o) => (o.castShadow = false));
  // Those standing on the dry terrazzo under the marquee are hidden from the wet street's mirror by the canopy.
  indoor.push(man.mesh, woman.mesh, usher.mesh, ...queueFigs.map((f) => f.mesh));
  return { group: tf.group, pickables: [...tf.pickables, cat.group], indoor, update: (t, dt) => tf.update(t, dt) };
}

/** A ginger tabby with a white bib and socks, sitting tidily with its tail round it; head and tail move. Its eyes catch the light. */
function buildCat(): { group: THREE.Group; head: THREE.Object3D; tail: THREE.Object3D } {
  const fur = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 });
  const GINGER = 0xc4722e;
  const DARK = 0x8a4416;
  const WHITE = 0xece4d6;
  const group = new THREE.Group();
  const body = new Batch();
  body.add(new THREE.SphereGeometry(1, 16, 12), M(0, 0.12, -0.03, 0, -0.35, 0, 0.085, 0.13, 0.11), { color: GINGER });
  body.add(new THREE.SphereGeometry(1, 14, 10), M(0, 0.06, -0.07, 0, 0, 0, 0.1, 0.07, 0.12), { color: GINGER });
  body.add(new THREE.SphereGeometry(1, 12, 8), M(0, 0.14, 0.035, 0, -0.3, 0, 0.055, 0.08, 0.05), { color: WHITE });
  // Tabby stripes round the back and haunches.
  for (let i = 0; i < 5; i++) body.add(new THREE.TorusGeometry(1, 0.06, 4, 16, Math.PI), M(0, 0.07 + i * 0.035, -0.06 - i * 0.004, Math.PI / 2, -0.35 + i * 0.05, Math.PI / 2, 0.087 + (i < 2 ? 0.012 : 0), 0.087, 0.112), { color: DARK });
  for (const s of [-1, 1]) {
    body.add(new THREE.CapsuleGeometry(0.018, 0.13, 3, 6), M(s * 0.035, 0.08, 0.05, 0, 0.12), { color: GINGER });
    body.add(new THREE.SphereGeometry(0.022, 8, 6), M(s * 0.035, 0.012, 0.07, 0, 0, 0, 1, 0.6, 1.3), { color: WHITE });
    body.add(new THREE.SphereGeometry(0.03, 8, 6), M(s * 0.06, 0.02, -0.08, 0, 0, 0, 0.9, 0.55, 1.6), { color: WHITE });
  }
  const bm = new THREE.Mesh(body.geometry(), fur);
  group.add(bm);
  const head = new THREE.Group();
  head.position.set(0, 0.24, 0.03);
  const hb = new Batch();
  hb.add(new THREE.SphereGeometry(0.058, 16, 12), M(0, 0, 0, 0, 0, 0, 1.05, 0.92, 0.95), { color: GINGER });
  hb.add(new THREE.SphereGeometry(0.03, 10, 8), M(0, -0.018, 0.045, 0, 0, 0, 1.1, 0.8, 0.9), { color: WHITE });
  hb.add(new THREE.SphereGeometry(0.007, 6, 4), M(0, -0.006, 0.075), { color: 0xc86a6a });
  for (const s of [-1, 1]) {
    hb.add(new THREE.ConeGeometry(0.024, 0.05, 4), M(s * 0.034, 0.055, -0.005, 0, 0, -s * 0.25), { color: GINGER });
    hb.add(new THREE.ConeGeometry(0.014, 0.03, 4), M(s * 0.033, 0.05, 0.002, 0, 0, -s * 0.25), { color: 0xd89a8a });
    for (let k = 0; k < 3; k++) hb.add(new THREE.BoxGeometry(0.06, 0.0015, 0.0015), M(s * 0.05, -0.022 + k * 0.006, 0.055, s * 0.3, 0, s * (k - 1) * 0.15), { color: WHITE });
  }
  // The tabby 'M' on the brow, lying on the curve of the skull.
  for (let k = 0; k < 4; k++) hb.add(new THREE.BoxGeometry(0.005, 0.022, 0.003), M((k - 1.5) * 0.011, 0.038 - Math.abs(k - 1.5) * 0.004, 0.043, -0.72, 0, (k - 1.5) * 0.35), { color: 0xa0541e });
  const hm = new THREE.Mesh(hb.geometry(), fur);
  head.add(hm);
  const eyeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.9, 1.9, 0.5) });
  for (const s of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.01, 8, 6), eyeMat);
    e.position.set(s * 0.022, 0.008, 0.05);
    e.scale.set(1, 0.7, 1);
    head.add(e);
  }
  group.add(head);
  const tail = new THREE.Group();
  tail.position.set(0, 0.03, -0.14);
  const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.08, -0.01, -0.03), new THREE.Vector3(0.14, -0.015, 0.06), new THREE.Vector3(0.12, -0.015, 0.16)]);
  const tg = new THREE.TubeGeometry(curve, 16, 0.015, 6);
  const tc = new Float32Array(tg.attributes.position.count * 3);
  const g = new THREE.Color(GINGER);
  const d = new THREE.Color(DARK);
  const uv = tg.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < tg.attributes.position.count; i++) {
    const c = Math.sin(uv.getX(i) * 40) > 0.3 ? d : g;
    tc.set([c.r, c.g, c.b], i * 3);
  }
  tg.setAttribute('color', new THREE.BufferAttribute(tc, 3));
  tail.add(new THREE.Mesh(tg, fur));
  group.add(tail);
  group.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) o.castShadow = o.receiveShadow = true;
  });
  return { group, head, tail };
}
