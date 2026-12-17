import { Batch, Flames, M, Marigolds, THREE, boxUp, catenary, fbm2, lathe, noise2, rng, rockGeometry, tubeAlong, type Rig } from '../../common';
import { rod, scaleUV, type Kit } from './kit';
import { foamTexture, photoTexture, thatchTexture } from './paint';
import { FLOOR, SITE, h } from './terrain';

/**
 * The palenque: an open shed of forked posts under a deep palm-thatch roof. Along the back a brick hearth with
 * three fireboxes, two clay pot stills and a copper one with its condenser; at the east end the fermenting vats;
 * a table, the firewood, strings of dried chiles, a lantern, and a little offering on a post.
 */

const FY = FLOOR;
export const EAVE = FY + 3.0;
export const RIDGE = FY + 5.25;
const S = SITE.shed;
const R = { cx: S.cx, cz: S.cz, ax0: 5.15, az0: 2.7, axR: 3.0, azR: 0.1, p: 3.2 };
const POSTS_X = [-3.0, 0.0, 3.0, 6.0];
const POSTS_Z = [-7.6, -3.6];
const BEAM_Y = EAVE + 0.6;

/** The hearth: a still over each firebox (x positions), the back and front of the brick bench. */
export const HEARTH = { x0: -2.45, x1: 2.75, z0: -7.45, z1: -6.4, top: FY + 0.8, mouthW: 0.42, mouthH: 0.4 };
export const STILLS = [
  { x: -1.6, kind: 'clay' as const },
  { x: 0.05, kind: 'clay' as const },
  { x: 1.9, kind: 'copper' as const },
];
export const CONDENSER = new THREE.Vector3(3.15, FY, -6.9);
export const VATS = [
  new THREE.Vector3(4.45, FY, -6.95),
  new THREE.Vector3(5.6, FY, -6.95),
  new THREE.Vector3(4.45, FY, -5.75),
  new THREE.Vector3(5.6, FY, -5.75),
];
export const TABLE = new THREE.Vector3(0.95, FY, -4.25);
export const BENCH = new THREE.Vector3(-1.45, 0, -2.35);
export const SHELF = new THREE.Vector3(-2.7, FY + 1.32, -7.44);
export const LANTERN = new THREE.Vector3(3.0, EAVE - 0.45, -5.25);

const sp = (a: number) => Math.sign(a) * Math.pow(Math.abs(a), 2 / R.p);

/** A loop round the roof at height fraction s (0 eave … 1 ridge; below 0 runs on past the eave), pushed off
 * the roof's surface by `off` (outward +). */
function roofLoop(s: number, off: number, n: number): THREE.Vector3[] {
  const ax = R.ax0 + (R.axR - R.ax0) * s;
  const az = Math.max(0.04, R.az0 + (R.azR - R.az0) * s);
  const y = EAVE + (RIDGE - EAVE) * s + 0.16 * Math.sin(Math.PI * Math.min(1, Math.max(0, s)));
  const out: THREE.Vector3[] = [];
  for (let i = 0; i <= n; i++) {
    const phi = (i / n) * Math.PI * 2;
    const c = Math.cos(phi);
    const sn = Math.sin(phi);
    const x = ax * sp(c);
    const z = az * sp(sn);
    // outward normal of the superellipse, tipped up by the roof's pitch
    const gx = (Math.sign(x) * Math.pow(Math.abs(x / ax), R.p - 1)) / ax;
    const gz = (Math.sign(z) * Math.pow(Math.abs(z / az), R.p - 1)) / az;
    const gl = Math.hypot(gx, gz) || 1;
    const nrm = new THREE.Vector3((gx / gl) * 0.62, 0.78, (gz / gl) * 0.62);
    out.push(new THREE.Vector3(R.cx + x, y, R.cz + z).addScaledVector(nrm, off));
  }
  return out;
}

/** A band of surface between two loops, u along the loop (repeating every `tile` units), v 0 at the bottom. */
function band(top: THREE.Vector3[], bot: THREE.Vector3[], tile: number, uOff: number, v0 = 0, v1 = 1): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  let acc = 0;
  for (let i = 0; i < bot.length; i++) {
    if (i > 0) acc += bot[i].distanceTo(bot[i - 1]);
    const u = acc / tile + uOff;
    pos.push(top[i].x, top[i].y, top[i].z, bot[i].x, bot[i].y, bot[i].z);
    uv.push(u, v1, u, v0);
  }
  for (let i = 0; i < bot.length - 1; i++) {
    const a = i * 2;
    idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** A crooked pole: a tube through jittered points. */
function crooked(a: THREE.Vector3, b: THREE.Vector3, rad: number, wob: number, seed: number, radial = 7): THREE.BufferGeometry {
  const r = rng(seed);
  const pts: THREE.Vector3[] = [];
  const n = 5;
  for (let i = 0; i <= n; i++) {
    const p = a.clone().lerp(b, i / n);
    if (i > 0 && i < n) p.add(new THREE.Vector3((r() - 0.5) * wob, (r() - 0.5) * wob * 0.3, (r() - 0.5) * wob));
    pts.push(p);
  }
  return tubeAlong(pts, rad, radial);
}

export interface Distillery {
  group: THREE.Group;
  pickables: THREE.Object3D[];
  /** Where smoke leaves the fireboxes, the pots and the thatch. */
  smokes: { at: THREE.Vector3; kind: 'mouth' | 'pot' | 'roof' }[];
  /** Lights to add straight to the scene (so their shadows take turns). */
  lights: THREE.Object3D[];
  update(t: number, dt: number): void;
}

export function buildDistillery(kit: Kit, rig: Rig, flames: Flames): Distillery {
  const group = new THREE.Group();
  const pickables: THREE.Object3D[] = [];
  const r = rng(1201);
  const smokes: Distillery['smokes'] = [];
  const lights: THREE.Object3D[] = [];

  // --- The roof: courses of palm thatch, each lapping over the one below, round a rounded hip.
  const thatch = new Batch();
  const K = 14;
  const ds = 1.08 / K;
  for (let k = 0; k < K; k++) {
    const s0 = -0.075 + k * ds;
    const s1 = Math.min(1.0, s0 + ds * 1.8);
    const top = roofLoop(s1, 0.01 + k * 0.004, 120);
    const bot = roofLoop(s0, 0.1, 120);
    const ragged = roofLoop(s0 - 0.075, 0.15, 120);
    bot.forEach((p, i) => p.lerp(ragged[i], Math.pow(noise2(i * 0.47, k * 3.7, 17), 1.6) * 1.15));
    // laid in bundles: each run along the course a little older or newer than its neighbours
    let i0 = 0;
    while (i0 < 120) {
      const i1 = Math.min(120, i0 + 9 + Math.floor(r() * 18));
      const g = band(top.slice(i0, i1 + 1), bot.slice(i0, i1 + 1), 1.15, r() * 10);
      const age = r();
      thatch.add(g, null, {
        color: new THREE.Color().setHSL(0.085 + age * 0.04, 0.12 + age * 0.1, 0.64 + r() * 0.2 - age * 0.06),
        // weathering: the lowest courses greyed by sun and rain, soot breathing out along the ridge over the fires
        shade: (p, _n, c) => {
          const low = Math.max(0, 1 - (p.y - EAVE) / 1.2);
          const n = noise2(p.x * 0.9, p.z * 0.9 + p.y, 19);
          c.lerp(new THREE.Color(0.52, 0.5, 0.47), low * 0.35 * (0.5 + n));
          const soot = Math.max(0, (p.y - (RIDGE - 1.1)) / 1.1) * Math.max(0, 1 - Math.abs(p.x - 0.6) / 3.2);
          c.multiplyScalar(1 - soot * 0.45 * (0.6 + n * 0.8));
        },
      });
      i0 = i1;
    }
  }
  // the ridge: a thick rolled bundle, bound at intervals
  const ridgeLen = R.axR * 2 + 0.6;
  const cap = scaleUV(new THREE.CylinderGeometry(0.21, 0.21, ridgeLen, 14, 1, true), 3, 0.55, 0, 0.42);
  cap.rotateZ(Math.PI / 2);
  thatch.add(cap, M(R.cx, RIDGE + 0.1, R.cz), { color: 0xb8a888 });
  const thatchMat = new THREE.MeshStandardMaterial({ map: thatchTexture(), alphaTest: 0.5, side: THREE.DoubleSide, vertexColors: true, roughness: 0.95, color: 0xffffff });
  const thatchMesh = thatch.mesh(thatchMat, true, true);
  group.add(thatchMesh);
  pickables.push(thatchMesh);
  // the solid underside (so the roof is opaque to sun and sky between the courses)
  for (let i = 0; i < 9; i++) {
    const a = roofLoop(i / 9, -0.04, 72);
    const b = roofLoop((i + 1) / 9, -0.04, 72);
    kit.matte.add(band(b, a, 1, 0), null, { color: 0x3a2c20 });
  }
  for (let i = 0; i < 2; i++) {
    const x = R.cx + (i ? 1 : -1) * (R.axR + 0.32);
    kit.matte.add(new THREE.SphereGeometry(0.22, 10, 8), M(x, RIDGE + 0.1, R.cz), { color: 0x8a7a5a });
    // a small clay pot upturned on each end of the ridge
    kit.clay.add(lathe([[0, 0], [0.12, 0.02], [0.16, 0.12], [0.12, 0.24], [0.07, 0.27], [0.08, 0.3]], 14), M(x, RIDGE + 0.26, R.cz), { color: 0xa0573a });
  }
  for (let i = -6; i <= 6; i++) kit.matte.add(new THREE.TorusGeometry(0.215, 0.018, 4, 16), M(R.cx + i * 0.46, RIDGE + 0.1, R.cz, Math.PI / 2), { color: 0x5a4a32 });

  // --- The frame: forked posts, the plates on them, tie beams, king posts, ridge pole, rafters and battens.
  const wood = kit.wood;
  const post = 0x5a4434;
  const pole = 0x7a6248;
  POSTS_X.forEach((x, i) =>
    POSTS_Z.forEach((z, j) => {
      const seed = i * 7 + j * 3 + 5;
      wood.add(crooked(new THREE.Vector3(x, FY - 0.2, z), new THREE.Vector3(x + (r() - 0.5) * 0.08, BEAM_Y - 0.08, z + (r() - 0.5) * 0.08), 0.12 + r() * 0.025, 0.08, seed), null, { color: post, uv: 1.2, uvOffset: seed });
      // the fork that cradles the plate
      for (const s of [-1, 1]) wood.add(rod(new THREE.Vector3(x, BEAM_Y - 0.25, z), new THREE.Vector3(x + s * 0.03, BEAM_Y + 0.12, z + s * 0.16), 0.065, 0.045, 6), null, { color: post, uv: 1.2 });
    }),
  );
  for (const z of POSTS_Z) wood.add(crooked(new THREE.Vector3(-3.55, BEAM_Y, z), new THREE.Vector3(6.55, BEAM_Y, z), 0.11, 0.06, Math.round(z * 10)), null, { color: pole, uv: 1.2 });
  for (const x of POSTS_X) {
    wood.add(crooked(new THREE.Vector3(x, BEAM_Y + 0.17, -7.95), new THREE.Vector3(x, BEAM_Y + 0.17, -3.25), 0.085, 0.05, Math.round(x * 13)), null, { color: pole, uv: 1.2 });
    if (x > -1 && x < 4) wood.add(rod(new THREE.Vector3(x, BEAM_Y + 0.17, R.cz), new THREE.Vector3(x, RIDGE - 0.12, R.cz), 0.07, 0.06, 7), null, { color: pole, uv: 1.2 });
  }
  wood.add(crooked(new THREE.Vector3(R.cx - R.axR - 0.1, RIDGE - 0.12, R.cz), new THREE.Vector3(R.cx + R.axR + 0.1, RIDGE - 0.12, R.cz), 0.09, 0.03, 77), null, { color: pole, uv: 1.2 });
  const RAFTERS = 26;
  const eaveL = roofLoop(-0.02, -0.12, RAFTERS);
  const ridgeL = roofLoop(1, -0.14, RAFTERS);
  for (let i = 0; i < RAFTERS; i++) wood.add(rod(eaveL[i], ridgeL[i], 0.045, 0.035, 6), null, { color: 0x6a5440, uv: 1.2 });
  for (const s of [0.12, 0.38, 0.64]) {
    const loop = roofLoop(s, -0.09, 64);
    wood.add(tubeAlong(loop, 0.028, 4), null, { color: 0x7a6a50, uv: 1.2 });
  }

  // --- The hearth: a brick bench along the back with three fireboxes, their arched mouths facing the yard.
  const H = HEARTH;
  const brick = kit.brick;
  const hh = H.top - FY;
  let x = H.x0;
  const mouths = STILLS.map((s) => s.x);
  const segs: [number, number][] = [];
  for (const mx of mouths) {
    segs.push([x, mx - H.mouthW / 2]);
    x = mx + H.mouthW / 2;
  }
  segs.push([x, H.x1]);
  const dep = H.z1 - H.z0;
  for (const [a, b] of segs) brick.add(boxUp(b - a, hh, dep), M((a + b) / 2, FY - 0.05, (H.z0 + H.z1) / 2), { uv: 1, color: 0xd8c0b0 });
  for (const mx of mouths) {
    brick.add(boxUp(H.mouthW, 0.07, dep), M(mx, FY - 0.05, (H.z0 + H.z1) / 2), { uv: 1, color: 0x6a5a50 });
    brick.add(boxUp(H.mouthW, hh - H.mouthH, dep), M(mx, FY + H.mouthH, (H.z0 + H.z1) / 2), { uv: 1, color: 0xb8a090 });
    brick.add(boxUp(H.mouthW, H.mouthH, 0.14), M(mx, FY, H.z0 + 0.07), { uv: 1, color: 0x3a3028 });
    // an arch of brick on edge over each mouth
    for (let k = 0; k <= 6; k++) {
      const a = Math.PI * (k / 6);
      const rr = H.mouthW / 2 + 0.06;
      brick.add(new THREE.BoxGeometry(0.06, 0.13, 0.05), M(mx + Math.cos(a) * rr, FY + H.mouthH - 0.04 + Math.sin(a) * rr * 0.55, H.z1 + 0.02, 0, 0, a - Math.PI / 2), { uv: 1, color: 0xe0b8a0 });
    }
    // the fire: a bed of coals, logs pushed in, flames and their light
    for (let k = 0; k < 9; k++) {
      const p = new THREE.Vector3(mx + (r() - 0.5) * 0.3, FY + 0.06, H.z0 + 0.25 + r() * 0.7);
      const hot = 0.5 + r() * 1.2;
      kit.glow.add(rockGeometry(0.05 + r() * 0.04, k + mx * 10, 1, 0.5), M(p.x, p.y, p.z, r() * 6), { color: new THREE.Color(9 * hot, 2.6 * hot, 0.5 * hot) });
    }
    for (let k = 0; k < 2; k++) {
      const z0 = H.z0 + 0.35;
      const z1 = H.z1 + 0.35 + r() * 0.25;
      const dx = (k - 0.5) * 0.14;
      wood.add(rod(new THREE.Vector3(mx + dx * 0.6, FY + 0.1, z0), new THREE.Vector3(mx + dx * 1.6, FY + 0.06, z1), 0.05, 0.05, 7), null, { color: 0x3a2c24, uv: 1.5 });
      kit.glow.add(new THREE.CircleGeometry(0.045, 8), M(mx + dx * 0.6, FY + 0.1, z0 - 0.001, Math.PI), { color: new THREE.Color(12, 3.5, 0.6) });
    }
    flames.add(new THREE.Vector3(mx - 0.06, FY + 0.08, H.z0 + 0.6), 2.4);
    flames.add(new THREE.Vector3(mx + 0.07, FY + 0.08, H.z0 + 0.5), 2.0);
    flames.add(new THREE.Vector3(mx, FY + 0.08, H.z0 + 0.75), 1.6);
    smokes.push({ at: new THREE.Vector3(mx, FY + H.mouthH + 0.05, H.z1 + 0.05), kind: 'mouth' });
  }
  // firelight: the west and copper fireboxes shine out of their mouths; one throws shadows
  const fl = (seed: number) => (t: number) => 0.78 + 0.12 * Math.sin(t * 7.3 + seed) + 0.07 * Math.sin(t * 13.1 + seed * 2) + 0.05 * Math.sin(t * 23.7 + seed * 3);
  const spot = (name: string, p: THREE.Vector3, aim: THREE.Vector3, color: number, intensity: number, fx: number, angle: number, flicker: (t: number) => number) => {
    const l = new THREE.SpotLight(color, intensity, 9, angle, 0.85, 2);
    l.name = name;
    l.position.copy(p);
    l.target.position.copy(aim);
    l.castShadow = true;
    l.shadow.mapSize.set(512, 512);
    l.shadow.bias = -0.0015;
    l.shadow.normalBias = 0.02;
    l.shadow.radius = 4;
    l.shadow.camera.near = 0.1;
    l.shadow.camera.far = 9;
    rig.add(l, fx, flicker);
    lights.push(l, l.target);
    return l;
  };
  spot('fire0', new THREE.Vector3(STILLS[0].x, FY + 0.32, H.z1 + 0.12), new THREE.Vector3(STILLS[0].x, FY - 0.6, H.z1 + 3), 0xff6a24, 7, 1.4, 1.35, fl(1));
  rig.point('fire1', new THREE.Vector3(STILLS[1].x, FY + 0.3, H.z1 + 0.18), 0xff6a24, 4.5, 1.2, { flicker: fl(4) });
  rig.point('fire2', new THREE.Vector3(STILLS[2].x, FY + 0.3, H.z1 + 0.18), 0xff6a24, 5.0, 1.3, { flicker: fl(9) });

  // --- The stills.
  const cz = (H.z0 + H.z1) / 2;
  const sootCol = (y0: number, y1: number, a: number, b: number) => (p: THREE.Vector3, _n: THREE.Vector3, c: THREE.Color) => {
    const k = Math.min(1, Math.max(0, (p.y - y0) / (y1 - y0)));
    c.multiplyScalar(a + (b - a) * k);
  };
  for (const s of STILLS) {
    if (s.kind === 'clay') {
      const base = H.top - 0.12;
      // the pot, its upper chamber, the copper basin of cold water on top
      kit.clay.add(lathe([[0, 0], [0.24, 0.0], [0.38, 0.12], [0.44, 0.3], [0.41, 0.48], [0.31, 0.6], [0.29, 0.63]], 22), M(s.x, base, cz), { color: 0x9a5236, shade: sootCol(base, base + 0.5, 0.35, 1) });
      kit.clay.add(lathe([[0.3, 0], [0.33, 0.06], [0.33, 0.28], [0.3, 0.33], [0.32, 0.36]], 22), M(s.x, base + 0.6, cz), { color: 0xa65e40, shade: sootCol(base + 0.6, base + 0.9, 0.7, 1) });
      kit.copper.add(lathe([[0.0, 0.0], [0.22, 0.01], [0.34, 0.08], [0.39, 0.19], [0.41, 0.2]], 22), M(s.x, base + 0.95, cz), { color: 0xb8623a });
      kit.glossy.add(new THREE.CircleGeometry(0.37, 20).rotateX(-Math.PI / 2), M(s.x, base + 1.11, cz), { color: 0x1a2a2a });
      // clay seal round the joints
      kit.clay.add(new THREE.TorusGeometry(0.31, 0.035, 5, 22), M(s.x, base + 0.62, cz, 0, Math.PI / 2), { color: 0x7a5a48 });
      kit.clay.add(new THREE.TorusGeometry(0.34, 0.03, 5, 22), M(s.x, base + 0.96, cz, 0, Math.PI / 2), { color: 0x7a5a48 });
      // the cane spout carrying the spirit down to its jug
      const a = new THREE.Vector3(s.x + 0.28, base + 0.8, cz + 0.12);
      const b = new THREE.Vector3(s.x + 0.6, FY + 0.48, H.z1 + 0.42);
      kit.matte.add(rod(a, b, 0.022, 0.02, 6), null, { color: 0xb8a060 });
      jug(kit, new THREE.Vector3(b.x + 0.02, FY, b.z + 0.04), 0.34, 0x8a4a2e, r);
      smokes.push({ at: new THREE.Vector3(s.x - 0.3, H.top + 0.1, cz + 0.25), kind: 'pot' });
    } else {
      const base = H.top - 0.2;
      kit.copper.add(lathe([[0, 0], [0.3, 0.0], [0.46, 0.12], [0.5, 0.32], [0.46, 0.52], [0.3, 0.62], [0.12, 0.66]], 26), M(s.x, base, cz), { color: 0xb86a40, shade: sootCol(base + 0.1, base + 0.5, 0.25, 1) });
      // the helmet and its swan neck over to the condenser barrel
      kit.copper.add(lathe([[0.12, 0], [0.2, 0.05], [0.24, 0.16], [0.2, 0.3], [0.1, 0.38], [0.05, 0.42]], 22), M(s.x, base + 0.66, cz), { color: 0xc8784a });
      const neck = [
        new THREE.Vector3(s.x, base + 1.06, cz),
        new THREE.Vector3(s.x + 0.12, base + 1.2, cz),
        new THREE.Vector3(s.x + 0.45, base + 1.22, cz + 0.02),
        new THREE.Vector3(CONDENSER.x - 0.25, FY + 1.42, cz + 0.03),
        new THREE.Vector3(CONDENSER.x - 0.05, FY + 1.3, cz + 0.02),
      ];
      kit.copper.add(tubeAlong(neck, 0.045, 8), null, { color: 0xc07448 });
      smokes.push({ at: new THREE.Vector3(s.x + 0.35, H.top + 0.05, cz + 0.3), kind: 'pot' });
    }
  }
  // the condenser: a barrel of water with the coil inside, its outlet running into a jug
  barrel(kit, CONDENSER, 0.42, 1.28, r, true);
  kit.glossy.add(new THREE.CircleGeometry(0.38, 20).rotateX(-Math.PI / 2), M(CONDENSER.x, FY + 1.2, CONDENSER.z), { color: 0x142020 });
  const outlet = new THREE.Vector3(CONDENSER.x - 0.05, FY + 0.5, CONDENSER.z + 0.58);
  kit.copper.add(rod(new THREE.Vector3(CONDENSER.x - 0.05, FY + 0.5, CONDENSER.z + 0.3), outlet, 0.022, 0.02, 6), null, { color: 0xb86a40 });
  jug(kit, new THREE.Vector3(outlet.x, FY, outlet.z + 0.06), 0.33, 0x8a4a2e, r);
  // a hose from a bucket keeps the barrel cold
  kit.matte.add(tubeAlong([new THREE.Vector3(CONDENSER.x + 0.3, FY + 1.27, CONDENSER.z - 0.1), new THREE.Vector3(CONDENSER.x + 0.6, FY + 1.0, CONDENSER.z - 0.45), new THREE.Vector3(CONDENSER.x + 0.75, FY + 0.35, CONDENSER.z - 0.5)], 0.02, 5), null, { color: 0x2a2a28 });

  // a spare coil hung on the front post, green with patina where the water stood in it
  {
    const pts: THREE.Vector3[] = [];
    const cx = 3.0;
    const cy = FY + 1.15;
    const czc = -3.6 + 0.25;
    for (let i = 0; i <= 64; i++) {
      const a = (i / 64) * Math.PI * 2 * 5;
      pts.push(new THREE.Vector3(cx + Math.cos(a) * 0.17, cy + (i / 64) * 0.42, czc + Math.sin(a) * 0.17));
    }
    pts.push(new THREE.Vector3(cx + 0.17, cy + 0.6, czc + 0.05));
    kit.copper.add(tubeAlong(pts, 0.016, 6), null, { color: 0xc07448 });
    kit.iron.add(rod(new THREE.Vector3(cx, cy + 0.5, -3.5), new THREE.Vector3(cx, cy + 0.52, czc), 0.008, 0.008, 4), null, { color: 0x2a2624 });
  }

  // the drip of new spirit from the condenser's outlet
  const dropMat = new THREE.MeshStandardMaterial({ color: 0xffe8b0, roughness: 0.05, metalness: 0, emissive: 0x402810, emissiveIntensity: 0.5 });
  const drop = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 4).scale(1, 1.4, 1), dropMat);
  group.add(drop);

  // --- The vats: wooden tubs of fermenting must, foaming and bubbling.
  const foam = foamTexture();
  const foamMat = new THREE.MeshStandardMaterial({ map: foam, roughness: 0.55, color: 0xffffff });
  const foams: THREE.Mesh[] = [];
  for (const v of VATS) {
    const prof: [number, number][] = [
      [0.0, 0.04],
      [0.4, 0.04],
      [0.42, 0.0],
      [0.5, 1.02],
      [0.53, 1.06],
      [0.47, 1.05],
      [0.44, 0.3],
      [0.0, 0.3],
    ];
    const g = scaleUV(lathe(prof, 28), 7, 1.0);
    kit.wood.add(g, M(v.x, v.y, v.z, r() * 6), { color: 0x8a6448 });
    for (const y of [0.14, 0.55, 0.92]) kit.iron.add(new THREE.TorusGeometry(0.43 + y * 0.075 + 0.008, 0.014, 4, 32), M(v.x, v.y + y, v.z, 0, Math.PI / 2), { color: 0x2a2624 });
    const f = new THREE.Mesh(new THREE.CircleGeometry(0.47, 28).rotateX(-Math.PI / 2), foamMat);
    f.position.set(v.x, v.y + 0.9, v.z);
    f.rotation.y = r() * 6;
    f.receiveShadow = true;
    group.add(f);
    foams.push(f);
  }
  // bubbles rising through the foam, swelling and bursting
  const BUB = 44;
  const bubbles = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xc8a878, roughness: 0.15, metalness: 0 }), BUB);
  bubbles.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  group.add(bubbles);
  const bstate = Array.from({ length: BUB }, (_, i) => ({ v: i % VATS.length, x: 0, z: 0, t: r() * 3, life: 1.5 + r() * 2.5, size: 0.012 + r() * 0.03 }));
  const respawn = (b: (typeof bstate)[number]) => {
    const a = r() * 6.28;
    const d = Math.sqrt(r()) * 0.4;
    b.x = Math.cos(a) * d;
    b.z = Math.sin(a) * d;
    b.t = 0;
    b.life = 1.5 + r() * 2.5;
    b.size = 0.012 + r() * 0.03;
  };
  bstate.forEach(respawn);
  bstate.forEach((b) => (b.t = r() * b.life));

  // --- The table: bottles, gourd cups, a clay cup.
  const T = TABLE;
  wood.add(boxUp(1.35, 0.05, 0.6), M(T.x, T.y + 0.74, T.z), { color: 0x9a7a58, uv: 1.5 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) wood.add(boxUp(0.06, 0.74, 0.06), M(T.x + sx * 0.6, T.y, T.z + sz * 0.24, 0, (r() - 0.5) * 0.05), { color: 0x7a5a40, uv: 1.5 });
  const top = T.y + 0.79;
  const bottle = lathe([[0, 0], [0.05, 0], [0.055, 0.02], [0.055, 0.2], [0.04, 0.25], [0.018, 0.29], [0.018, 0.34], [0.021, 0.35], [0, 0.355]], 14);
  kit.glossy.add(bottle, M(T.x - 0.42, top, T.z - 0.12), { color: 0x2a4630 });
  kit.glossy.add(bottle, M(T.x - 0.28, top, T.z + 0.05, 0, 0, 0, 0.9), { color: 0xa8b8a0 });
  kit.matte.add(new THREE.CylinderGeometry(0.022, 0.022, 0.03, 8), M(T.x - 0.28, top + 0.32, T.z + 0.05), { color: 0x7a5a3a });
  for (let i = 0; i < 3; i++) {
    const g = new THREE.SphereGeometry(0.075, 14, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
    kit.glossy.add(g, M(T.x + 0.05 + i * 0.18, top + 0.07, T.z + (r() - 0.5) * 0.2), { color: 0x6a1a14 });
    kit.glossy.add(new THREE.TorusGeometry(0.073, 0.006, 4, 16), M(T.x + 0.05 + i * 0.18, top + 0.07, T.z, 0, Math.PI / 2), { color: 0xd8a830 });
  }
  kit.clay.add(lathe([[0, 0], [0.04, 0], [0.05, 0.06], [0.045, 0.08]], 12), M(T.x + 0.5, top, T.z - 0.15), { color: 0x9a5a3a });
  // a few spare jícaras hung on the post
  kit.matte.add(new THREE.SphereGeometry(0.11, 12, 8).scale(1, 1.2, 1), M(0.12, FY + 1.6, -3.48), { color: 0x9a8040 });

  // --- Barrels and jugs about the floor.
  barrel(kit, new THREE.Vector3(5.75, FY, -4.05), 0.3, 0.78, r, true);
  barrel(kit, new THREE.Vector3(5.05, FY, -3.95), 0.28, 0.72, r, true);
  barrel(kit, new THREE.Vector3(5.42, FY + 0.27, -4.42), 0.26, 0.6, r, true, true);
  const jugs: [number, number, number, number][] = [
    [3.85, -4.2, 0.48, 0x9a5a38],
    [4.05, -3.95, 0.4, 0x7a4a30],
    [-2.55, -4.0, 0.52, 0x9a5a38],
    [-2.25, -3.85, 0.36, 0x2e4a38],
    [2.55, -3.9, 0.42, 0x8a5032],
    [0.25, -6.0, 0.3, 0x9a5a38],
  ];
  for (const [jx, jz, s, c] of jugs) jug(kit, new THREE.Vector3(jx, FY, jz), s, c, r);

  // --- Firewood: a long stack under the north eave, and an armful by the west firebox.
  for (let layer = 0; layer < 5; layer++) {
    const n = 18 - layer * 2;
    for (let i = 0; i < n; i++) {
      const lx = -2.35 + layer * 0.08 + i * 0.165 + (r() - 0.5) * 0.03;
      const ly = FY + 0.075 + layer * 0.135;
      const rr = 0.065 + r() * 0.015;
      const len = 0.75 + r() * 0.15;
      const zc = -8.2 + (r() - 0.5) * 0.1;
      wood.add(new THREE.CylinderGeometry(rr, rr, len, 7).rotateX(Math.PI / 2), M(lx, ly, zc, (r() - 0.5) * 0.08), { color: r() < 0.5 ? 0x5a4434 : 0x6a5040, uv: 2 });
      kit.matte.add(new THREE.CircleGeometry(rr * 0.92, 7), M(lx, ly, zc + len / 2 + 0.002), { color: 0xc8a070 });
    }
  }
  for (let i = 0; i < 8; i++) {
    const a = new THREE.Vector3(-2.8 + r() * 0.5, FY + 0.06 + (i > 4 ? 0.12 : 0), -5.6 + r() * 0.5);
    const d = new THREE.Vector3(r() - 0.5, 0, r() - 0.5).normalize().multiplyScalar(0.8);
    wood.add(rod(a, a.clone().add(d), 0.06, 0.055, 7), null, { color: 0x5a4434, uv: 2 });
  }
  // an axe leaning by the wood
  kit.wood.add(rod(new THREE.Vector3(-2.6, FY, -7.85), new THREE.Vector3(-2.5, FY + 0.75, -7.95), 0.02, 0.018, 6), null, { color: 0xa88a60 });
  kit.iron.add(new THREE.BoxGeometry(0.03, 0.12, 0.16), M(-2.5, FY + 0.74, -7.88, 0.3), { color: 0x4a4644 });

  // --- Strings of dried chiles hanging from the front plate.
  for (const hx of [-1.4, 0.55, 4.25]) {
    const len = 0.9 + r() * 0.25;
    const topY = BEAM_Y - 0.1;
    kit.matte.add(rod(new THREE.Vector3(hx, topY, -3.6), new THREE.Vector3(hx, topY - len, -3.6), 0.006, 0.006, 4), null, { color: 0x8a7a5a });
    for (let k = 0; k < 46; k++) {
      const t = k / 46;
      const a = k * 2.4;
      const y = topY - 0.05 - t * len;
      const g = new THREE.ConeGeometry(0.026, 0.15, 6).translate(0, -0.06, 0);
      const c = new THREE.Color().setHSL(0.0 + r() * 0.02, 0.75, 0.16 + r() * 0.08);
      kit.glossy.add(g, M(hx + Math.cos(a) * 0.05, y, -3.6 + Math.sin(a) * 0.05, a, 0.6 * Math.cos(a), 0.6 * Math.sin(a)), { color: c });
    }
  }

  // --- The lantern, hanging from the tie beam over the copper still.
  const L = LANTERN;
  kit.iron.add(rod(new THREE.Vector3(L.x, BEAM_Y + 0.12, L.z), new THREE.Vector3(L.x, L.y + 0.2, L.z), 0.006, 0.006, 4), null, { color: 0x222222 });
  kit.iron.add(new THREE.ConeGeometry(0.1, 0.08, 8), M(L.x, L.y + 0.16, L.z), { color: 0x2a2826 });
  kit.iron.add(new THREE.CylinderGeometry(0.08, 0.08, 0.02, 8), M(L.x, L.y - 0.12, L.z), { color: 0x2a2826 });
  for (let k = 0; k < 4; k++) kit.iron.add(new THREE.BoxGeometry(0.008, 0.24, 0.008), M(L.x + Math.cos(k * 1.57 + 0.78) * 0.075, L.y, L.z + Math.sin(k * 1.57 + 0.78) * 0.075), { color: 0x2a2826 });
  kit.glow.add(new THREE.CylinderGeometry(0.066, 0.066, 0.22, 10), M(L.x, L.y, L.z), { color: new THREE.Color(3.2, 1.7, 0.6) });
  flames.add(new THREE.Vector3(L.x, L.y - 0.07, L.z), 0.9);
  spot('lantern', new THREE.Vector3(L.x, L.y - 0.06, L.z), new THREE.Vector3(L.x - 0.3, FY, L.z + 0.4), 0xffa058, 3.2, 1.0, 1.3, (t) => 0.92 + 0.05 * Math.sin(t * 11.0) + 0.03 * Math.sin(t * 17.3));
  rig.point('lanternUp', new THREE.Vector3(L.x, L.y + 0.25, L.z), 0xffa058, 0.6, 0.0, {});

  // --- The offering on the north-west post: a shelf with a photograph, a candle, marigolds, a glass of mezcal.
  const O = SHELF;
  wood.add(boxUp(0.62, 0.035, 0.3), M(O.x, O.y - 0.035, O.z), { color: 0x8a6a4a, uv: 2 });
  for (const s of [-1, 1]) wood.add(new THREE.BoxGeometry(0.03, 0.18, 0.03), M(O.x + s * 0.25, O.y - 0.12, O.z - 0.1, 0, 0.7), { color: 0x6a5038 });
  const photo = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.16), new THREE.MeshStandardMaterial({ map: photoTexture(), roughness: 0.6 }));
  photo.position.set(O.x - 0.12, O.y + 0.1, O.z - 0.1);
  photo.rotation.set(-0.15, 0.25, 0);
  group.add(photo);
  kit.wood.add(new THREE.BoxGeometry(0.14, 0.18, 0.015), M(O.x - 0.12, O.y + 0.1, O.z - 0.11, 0.25, -0.15), { color: 0x3a2418 });
  kit.matte.add(new THREE.CylinderGeometry(0.022, 0.024, 0.13, 10), M(O.x + 0.08, O.y + 0.065, O.z + 0.02), { color: 0xf0e8d8 });
  flames.add(new THREE.Vector3(O.x + 0.08, O.y + 0.135, O.z + 0.02), 0.75);
  rig.point('candle', new THREE.Vector3(O.x + 0.08, O.y + 0.2, O.z + 0.06), 0xffa050, 0.35, 0.6, { flicker: (t) => 0.85 + 0.1 * Math.sin(t * 9.1) + 0.06 * Math.sin(t * 14.3) });
  kit.glossy.add(new THREE.CylinderGeometry(0.025, 0.02, 0.06, 10), M(O.x + 0.2, O.y + 0.03, O.z + 0.06), { color: 0xc89040 });
  kit.matte.add(new THREE.SphereGeometry(0.04, 12, 8).scale(1, 0.85, 1.05), M(O.x - 0.22, O.y + 0.035, O.z + 0.06), { color: 0xf4eee0 });
  kit.glossy.add(new THREE.SphereGeometry(0.008, 6, 4), M(O.x - 0.235, O.y + 0.045, O.z + 0.1), { color: 0xd02060 });
  kit.glossy.add(new THREE.SphereGeometry(0.008, 6, 4), M(O.x - 0.205, O.y + 0.045, O.z + 0.1), { color: 0x2090d0 });
  kit.clay.add(lathe([[0, 0], [0.04, 0], [0.05, 0.05], [0.035, 0.1], [0.04, 0.12]], 12), M(O.x + 0.02, O.y, O.z - 0.08), { color: 0x9a5a38 });
  const mg = new Marigolds();
  for (let k = 0; k < 9; k++) mg.add(new THREE.Vector3(O.x + 0.02 + (r() - 0.5) * 0.12, O.y + 0.13 + r() * 0.08, O.z - 0.08 + (r() - 0.5) * 0.1), 0.7 + r() * 0.4);
  for (let k = 0; k < 7; k++) mg.add(new THREE.Vector3(O.x - 0.25 + r() * 0.5, O.y + 0.012, O.z + (r() - 0.5) * 0.2), 0.45);
  // marigolds strewn at the foot of the post
  for (let k = 0; k < 8; k++) mg.add(new THREE.Vector3(-2.9 + r() * 0.5, FY + 0.03, -7.35 + r() * 0.35), 0.5 + r() * 0.3);
  const mgMesh = mg.build();
  group.add(mgMesh);

  // --- The old man's bench, outside the west end in the last of the sun.
  // (on the ground where it stands, the same height the old man sits down from)
  const Bc = new THREE.Vector3(BENCH.x, h(BENCH.x, BENCH.z), BENCH.z);
  wood.add(boxUp(1.7, 0.05, 0.32), M(Bc.x, Bc.y + 0.42, Bc.z), { color: 0x8a6a4a, uv: 1.5 });
  for (const s of [-1, 1]) wood.add(boxUp(0.06, 0.46, 0.26), M(Bc.x + s * 0.7, Bc.y - 0.04, Bc.z), { color: 0x6a5038, uv: 1.5 });
  // his cane against the end
  wood.add(rod(new THREE.Vector3(Bc.x + 0.98, Bc.y, Bc.z + 0.05), new THREE.Vector3(Bc.x + 0.86, Bc.y + 0.82, Bc.z + 0.12), 0.014, 0.014, 6), null, { color: 0x4a3424 });

  // ropes hung on the posts, a sack or two
  kit.matte.add(new THREE.TorusGeometry(0.14, 0.02, 5, 18), M(-3.0 + 0.14, FY + 1.75, -3.6, Math.PI / 2, 0.2), { color: 0x9a8a62 });
  kit.matte.add(new THREE.TorusGeometry(0.12, 0.02, 5, 18), M(-3.0 + 0.13, FY + 1.6, -3.6, Math.PI / 2, -0.2), { color: 0x9a8a62 });
  for (let i = 0; i < 3; i++) kit.matte.add(rockGeometry(0.28, 50 + i, 2, 0.4).scale(1, 0.75, 0.8), M(-2.4 + i * 0.42, FY + 0.18, -3.7 + (i % 2) * 0.1, r()), { color: 0xb8a078 });

  // smoke seeping out through the thatch along the ridge
  for (const sx of [-0.8, 1.2, 3.2]) smokes.push({ at: new THREE.Vector3(sx, RIDGE + 0.15, R.cz + (r() - 0.5) * 0.3), kind: 'roof' });

  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const vS = new THREE.Vector3();
  const vP = new THREE.Vector3();
  return {
    group,
    pickables,
    smokes,
    lights,
    update(t, dt) {
      foams.forEach((f, i) => (f.rotation.y += dt * (0.012 + i * 0.004) * (i % 2 ? 1 : -1)));
      bstate.forEach((b, i) => {
        b.t += dt;
        if (b.t > b.life) respawn(b);
        const u = b.t / b.life;
        const s = b.size * Math.min(1, u * 1.4) * (u > 0.94 ? 0 : 1);
        const v = VATS[b.v];
        vP.set(v.x + b.x, v.y + 0.9, v.z + b.z);
        vS.set(s, s * 0.8, s);
        m4.compose(vP, q, vS);
        bubbles.setMatrixAt(i, m4);
      });
      bubbles.instanceMatrix.needsUpdate = true;
      // a drop forms on the outlet, swells, falls
      const u = (t * 1.25) % 1;
      if (u < 0.6) {
        drop.position.set(outlet.x, outlet.y - 0.012, outlet.z + 0.01);
        drop.scale.setScalar(0.4 + u);
      } else {
        const f = (u - 0.6) / 0.4;
        drop.position.set(outlet.x, outlet.y - 0.012 - f * f * 0.2, outlet.z + 0.01);
        drop.scale.setScalar(1);
      }
    },
  };
}

/** A clay jug (cántaro): round belly, narrow neck, a lip; sometimes glazed. */
export function jug(kit: Kit, p: THREE.Vector3, s: number, color: number, r: () => number): void {
  const prof: [number, number][] = [
    [0, 0],
    [0.2, 0],
    [0.3, 0.12],
    [0.33, 0.3],
    [0.28, 0.5],
    [0.14, 0.62],
    [0.1, 0.72],
    [0.12, 0.78],
    [0.1, 0.79],
  ];
  const glazed = color === 0x2e4a38;
  (glazed ? kit.glossy : kit.clay).add(lathe(prof, 18), M(p.x, p.y, p.z, r() * 6, 0, 0, s, s, s), {
    color,
    shade: (q, _n, c) => {
      // dust and drips: paler toward the foot, a darker band at the shoulder
      const k = (q.y - p.y) / s;
      c.multiplyScalar(k < 0.2 ? 1.12 : k > 0.48 && k < 0.56 ? 0.8 : 1);
    },
  });
}

/** A barrel: bellied staves, iron hoops; lying on its side if `lying`. */
export function barrel(kit: Kit, p: THREE.Vector3, rad: number, height: number, r: () => number, hoops = true, lying = false): void {
  const prof: [number, number][] = [];
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    prof.push([rad * (0.86 + 0.14 * Math.sin(Math.PI * t)), t * height]);
  }
  prof.push([rad * 0.82, height], [0, height]);
  prof.unshift([0, 0]);
  const g = scaleUV(lathe(prof, 26), 6, 1);
  const rot = lying ? M(p.x, p.y, p.z, r() * 6, 0, Math.PI / 2) : M(p.x, p.y, p.z, r() * 6);
  if (lying) g.translate(0, -height / 2, 0);
  kit.wood.add(g, rot, { color: 0x7a5638 });
  if (!hoops) return;
  for (const t of [0.08, 0.3, 0.7, 0.92]) {
    const hr = rad * (0.86 + 0.14 * Math.sin(Math.PI * t)) + 0.006;
    const hg = new THREE.TorusGeometry(hr, 0.011, 4, 26).rotateX(Math.PI / 2).translate(0, t * height - (lying ? height / 2 : 0), 0);
    kit.iron.add(hg, rot, { color: 0x2a2624 });
  }
  void fbm2;
  void catenary;
}
