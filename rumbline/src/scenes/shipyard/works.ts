import { THREE, Batch, M, noise2, type Materials, type Ship } from '../../common';
import { WOOD, beam, ladder, pole, rng, trestle } from './bits';
import { ADZE, BLOCKS, CAPSTAN, CARVE, HULL_X, JETTY, LAND, SAW, SLIP_X0, SLIP_X1, SLIP_Z, STEAM, h, slipY } from './layout';

/** Where the hull on the slip is, in the world: amidships keel point, local→world for a point on the hull. */
export interface HullFrame {
  /** Turn a point in the hull's body space into world space. */
  toWorld(p: THREE.Vector3): THREE.Vector3;
  /** Local x (bow +) of a world x along the slip. */
  localX(x: number): number;
  ship: Ship;
}

export interface Works {
  group: THREE.Group;
  pickables: THREE.Object3D[];
  /** The saw (moves up and down), its top and bottom handles in its own space. */
  saw: THREE.Group;
  sawTop: THREE.Vector3;
  sawBox: THREE.Vector3;
  /** Stage heights (world y of the planks' tops) on each side of the hull, and the stages' z (front, back). */
  stage1: number;
  stage2: number;
  stageZ: [number, number];
  /** Where the steam box leaks: points for puffs. */
  steamAt: THREE.Vector3[];
  /** The fire under the boiler, the tar pot's. */
  fireAt: THREE.Vector3;
  /** Top of the jetty deck, and the capstan's drum centre. */
  capstanTop: THREE.Vector3;
  /** The capstan's head (turns), with its bars. */
  capstan: THREE.Group;
  /** Where a plank carrier's plank lands at the scaffold (for the dropped pile). */
  update(t: number): void;
}

/**
 * The yard's timber works: the slipway with its ways, sleepers and piles, keel blocks and shores under the hull,
 * scaffolding with stages and ladders both sides, the sawing stage and its log, the adzer's and the carver's trestles,
 * the steam box with its boiler, the capstan, the timber yard (plank stacks, logs, crooked knees), shavings and
 * sawdust, and the jetty.
 */
export function buildWorks(mats: Materials, hull: HullFrame): Works {
  const group = new THREE.Group();
  const pickables: THREE.Object3D[] = [];
  const wood = new Batch();
  const plain = new Batch();
  const r = rng(17);
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const tint = (c: number, k = 0.12) => new THREE.Color(c).multiplyScalar(1 - k / 2 + r() * k);
  // a log with its bark on: an open tube (the ends are drawn as cut faces), furrows running along it
  const barkLog = (a: THREE.Vector3, c: THREE.Vector3, r0: number, r1: number, color: THREE.ColorRepresentation, seed: number) => {
    const len = a.distanceTo(c);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), c.clone().sub(a).divideScalar(len));
    const m = new THREE.Matrix4().compose(a.clone().lerp(c, 0.5), q, new THREE.Vector3(1, 1, 1));
    plain.add(new THREE.CylinderGeometry(r1, r0, len, 16, 12, true), m, {
      color,
      shade: (p, n, col) => {
        const k = noise2(Math.atan2(n.y, n.z) * 2.6 + seed, p.x * 1.4 + p.z * 1.4, seed);
        col.multiplyScalar(0.62 + 0.55 * k);
      },
    });
  };

  // --- the slipway: two ground ways on sleepers, propped on posts where it leaves the sand and runs into the water ---
  const wayY = (x: number) => slipY(x) - 0.11;
  for (const s of [-1, 1]) {
    const z = SLIP_Z + s * 0.72;
    beam(wood, V(SLIP_X0, wayY(SLIP_X0), z), V(SLIP_X1, wayY(SLIP_X1), z), 0.26, 0.22, { color: 0x6a5440, uv: 0.6 }, Math.PI / 2);
    // the sliding ways' greased tops
    beam(plain, V(SLIP_X0 + 0.1, slipY(SLIP_X0 + 0.1) + 0.003, z), V(SLIP_X1 - 0.1, slipY(SLIP_X1 - 0.1) + 0.003, z), 0.2, 0.012, { color: 0x4a3c24 }, Math.PI / 2);
  }
  for (let x = SLIP_X0 + 0.2; x < SLIP_X1; x += 1.05) {
    const y = wayY(x) - 0.19;
    beam(wood, V(x, y, SLIP_Z - 1.25), V(x, y, SLIP_Z + 1.25), 0.2, 0.16, { color: tint(0x5e4a36), uv: 0.6 });
    // posts down to the sand or the bed where the slip stands proud
    for (const s of [-1, 1]) {
      const z = SLIP_Z + s * 0.72;
      const g = h(x, z);
      if (y - 0.08 - g > 0.06) pole(wood, V(x, g - 0.3, z), V(x, y - 0.08, z), 0.11, 0.1, { color: x > 3.2 ? 0x3e3426 : 0x5a4836, uv: 0.6 }, 7);
    }
  }
  // cribbing at the head: crossed timbers under the top sleepers
  for (let x = SLIP_X0 + 0.2; x < -4.6; x += 1.05) {
    const top = wayY(x) - 0.27;
    for (let y = top - 0.16, k = 0; y > h(x, SLIP_Z) - 0.05; y -= 0.16, k++)
      if (k % 2) beam(wood, V(x - 0.4, y, SLIP_Z - 0.5), V(x - 0.4, y, SLIP_Z + 0.5), 0.15, 0.15, { color: 0x5e4a36, uv: 0.6 });
  }

  // --- keel blocks along the hull (three blocks each, crossed), and the shores either side ---------------------------
  for (let x = HULL_X - 3.6; x <= HULL_X + 3.5; x += 0.9) {
    const y0 = slipY(x);
    for (let k = 0; k < 3; k++) {
      const hb = BLOCKS / 3;
      const m = M(x, y0 + hb * (k + 0.5), SLIP_Z, k % 2 ? Math.PI / 2 : 0);
      wood.add(new THREE.BoxGeometry(0.62, hb - 0.006, 0.34), m, { color: tint(k === 2 ? 0x7a6046 : 0x5e4a36, 0.18), uv: 0.6 });
    }
  }
  const sh = hull.ship;
  for (const x of [HULL_X - 3.1, HULL_X - 1.6, HULL_X - 0.1, HULL_X + 1.4, HULL_X + 2.9]) {
    const xl = hull.localX(x);
    for (const s of [-1, 1]) {
      const yl = -sh.draft + 0.45;
      const hb = sh.halfBeam(xl, yl);
      if (!(hb > 0.2)) continue;
      const contact = hull.toWorld(V(xl, yl, s * (hb + 0.03)));
      const zg = SLIP_Z + s * 3.0;
      const foot = V(x - 0.05, h(x, zg) - 0.05, zg);
      pole(wood, foot, contact, 0.075, 0.065, { color: tint(0x8a7052), uv: 0.6 }, 6);
      // a wedge under its foot
      wood.add(new THREE.BoxGeometry(0.3, 0.08, 0.22), M(foot.x, foot.y + 0.06, foot.z), { color: 0x6a5440, uv: 0.6 });
    }
  }

  // --- scaffolding: poles, ledgers, putlogs and plank stages at two heights, both sides; ladders -------------------
  const stage1 = LAND + 0.75;
  const stage2 = LAND + 1.75;
  const zIn = 1.52;
  const zOut = 2.04;
  const poleXs = [-4.9, -2.9, -0.9, 1.1, 3.0];
  for (const s of [-1, 1]) {
    const zp = SLIP_Z + s * (zOut + 0.08);
    for (const x of poleXs) {
      const g = h(x, zp);
      pole(wood, V(x, g - 0.2, zp), V(x, LAND + 2.95, zp), 0.055, 0.045, { color: tint(0x9a8262, 0.2) }, 6);
    }
    // the lower stage runs the whole length; the upper only over half of it (aft on this side, forward on the other),
    // so there is headroom on the lower stage where the upper isn't
    const spans: [number, number, number][] = [[stage1, 0, poleXs.length - 1], s > 0 ? [stage2, 2, poleXs.length - 1] : [stage2, 0, 2]];
    for (const [yy, i0, i1] of spans) {
      // the ledger along the poles, putlogs across to the hull side, two planks on them
      beam(wood, V(poleXs[i0] - 0.15, yy - 0.09, zp), V(poleXs[i1] + 0.15, yy - 0.09, zp), 0.07, 0.07, { color: 0x8a7254 }, Math.PI / 2);
      for (let i = i0; i <= i1; i++) beam(wood, V(poleXs[i] + 0.06, yy - 0.05, SLIP_Z + s * (zIn - 0.1)), V(poleXs[i] + 0.06, yy - 0.05, zp + s * 0.1), 0.06, 0.06, { color: 0x7a6248 });
      for (const k of [0, 1]) {
        const zc = SLIP_Z + s * (zIn + 0.13 + k * 0.27);
        for (let i = i0; i < i1; i++) {
          const x0 = poleXs[i] - (i === i0 ? 0.2 : 0.02) + (k ? 0.12 : 0);
          const x1 = poleXs[i + 1] + (i + 1 === i1 ? 0.2 : 0.1) - (k && i + 1 === i1 ? 0.1 : 0);
          wood.add(new THREE.BoxGeometry(x1 - x0, 0.045, 0.25), M((x0 + x1) / 2, yy - 0.0, zc, 0, 0, (r() - 0.5) * 0.01), { color: tint(WOOD.seasoned, 0.22), uv: 0.8, uvOffset: r() });
        }
      }
      // a handrail on the outside of the upper stage
      if (yy === stage2) beam(wood, V(poleXs[i0], yy + 0.95, zp + s * 0.04), V(poleXs[i1], yy + 0.95, zp + s * 0.04), 0.045, 0.045, { color: 0x9a8262 }, Math.PI / 2);
    }
    // ladders: ground to the lower stage, lower to upper
    const lx = s > 0 ? 2.6 : -4.4;
    ladder(wood, V(lx, h(lx, zp + s * 0.55) + 0.02, zp + s * 0.55), V(lx, stage1 + 0.75, zp - s * 0.02), 0.4, { color: 0x9a8262 });
    const ux = s > 0 ? 0.2 : -2.0;
    ladder(wood, V(ux, stage1 + 0.03, SLIP_Z + s * (zIn + 0.45)), V(ux, stage2 + 0.8, SLIP_Z + s * (zIn + 0.12)), 0.36, { color: 0x9a8262 });
  }

  // --- the sawing stage: a log on two tall trestles, a pit saw through it, sawdust heaped below ---------------------
  const sawX = [SAW.x0 + 0.55, SAW.x1 - 0.55];
  for (const x of sawX) {
    const y = h(x, SAW.z) - 0.04;
    trestle(wood, x, y, SAW.z, SAW.top - y, 1.2, { color: 0x7a6248 });
  }
  const logR = 0.27;
  const logY = SAW.top + logR;
  barkLog(V(SAW.x0 - 0.2, logY, SAW.z), V(SAW.x1 + 0.2, logY, SAW.z), logR, logR * 0.92, 0x6a4e34, 3);
  // the kerf through the part already sawn (a dark slit showing top and bottom), the charcoal line ahead of the saw
  wood.add(new THREE.BoxGeometry(SAW.cut - SAW.x0 + 0.2, logR * 2 + 0.01, 0.014), M((SAW.x0 - 0.2 + SAW.cut) / 2, logY, SAW.z), { color: 0x1e1610 });
  plain.add(new THREE.BoxGeometry(SAW.x1 - SAW.cut + 0.2, 0.004, 0.008), M((SAW.cut + SAW.x1 + 0.2) / 2, logY + logR * 0.93 + 0.004, SAW.z), { color: 0x141210 });
  // ends: pale cut faces with rings
  for (const [x, s] of [[SAW.x0 - 0.2, -1], [SAW.x1 + 0.2, 1]] as const) {
    plain.add(new THREE.CircleGeometry(logR * (s > 0 ? 0.92 : 1) - 0.005, 14).rotateY((s * Math.PI) / 2), M(x + s * 0.002, logY, SAW.z), { color: 0xc8a070 });
    plain.add(new THREE.RingGeometry(0.06, 0.075, 12).rotateY((s * Math.PI) / 2), M(x + s * 0.004, logY, SAW.z), { color: 0x9a7448 });
  }
  // a first plank, sawn off, leaning against the trestle
  beam(wood, V(SAW.x1 + 0.3, h(SAW.x1, SAW.z + 0.6), SAW.z + 0.75), V(SAW.x1 - 0.4, SAW.top + 0.05, SAW.z + 0.62), 0.04, 0.32, { color: 0xd2b080, uv: 0.8 }, 0.2);
  plain.add(new THREE.SphereGeometry(0.4, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.18, 0.8), M(SAW.cut, h(SAW.cut, SAW.z) - 0.01, SAW.z + 0.05), { color: 0xb89a6c });
  for (let i = 0; i < 5; i++) {
    const a = i * 1.3;
    plain.add(new THREE.CircleGeometry(0.35 + 0.1 * (i % 3), 10).rotateX(-Math.PI / 2).scale(1, 1, 0.6), M(SAW.cut - 0.2 + Math.cos(a) * 0.45, h(SAW.cut, SAW.z) + 0.008 + i * 0.001, SAW.z + Math.sin(a) * 0.3, a), { color: 0xb49a70 });
  }
  // the saw: a long blade, a tiller handle across the top, a box handle at the foot
  const saw = new THREE.Group();
  const sb = new Batch();
  const sawLen = 1.95;
  sb.add(new THREE.BoxGeometry(0.16, sawLen, 0.008).translate(0, sawLen / 2, 0), null, { color: 0x9aa0a4 });
  sb.add(new THREE.BoxGeometry(0.03, 0.05, 0.55), M(0, sawLen + 0.04, 0), { color: 0x6a4a2e });
  sb.add(new THREE.CylinderGeometry(0.02, 0.02, 0.62, 6).rotateX(Math.PI / 2), M(0, sawLen + 0.1, 0), { color: 0x8a6a46 });
  sb.add(new THREE.BoxGeometry(0.05, 0.16, 0.24), M(0, -0.02, 0), { color: 0x6a4a2e });
  sb.add(new THREE.CylinderGeometry(0.018, 0.018, 0.34, 6).rotateX(Math.PI / 2), M(0, -0.1, 0), { color: 0x8a6a46 });
  const sawMesh = sb.mesh(mats.plain(0xffffff, 0.45, 0.2));
  saw.add(sawMesh);
  saw.position.set(SAW.cut, SAW.top - 0.25, SAW.z);
  group.add(saw);
  pickables.push(sawMesh);
  const sawTop = V(0, sawLen + 0.1, 0);
  const sawBox = V(0, -0.1, 0);

  // --- the adzer's timber on low trestles, curls of it about -------------------------------------------------------
  for (const dx of [-1.0, 1.0]) trestle(wood, ADZE.x + dx, h(ADZE.x + dx, ADZE.z), ADZE.z, 0.45, 0.6, { color: 0x7a6248 });
  wood.add(new THREE.BoxGeometry(3.0, 0.22, 0.3), M(ADZE.x + 0.2, h(ADZE.x, ADZE.z) + 0.45 + 0.11, ADZE.z), { color: 0xc49a68, uv: 0.45 });
  wood.add(new THREE.BoxGeometry(1.4, 0.006, 0.26), M(ADZE.x - 0.4, h(ADZE.x, ADZE.z) + 0.565, ADZE.z), { color: 0xe6cc9e });

  // --- the carver's trestles (the dolphin lies on them) ------------------------------------------------------------
  for (const dx of [-0.75, 0.8]) trestle(wood, CARVE.x + dx, h(CARVE.x + dx, CARVE.z), CARVE.z, 0.8, 0.7, { color: 0x7a6248 });

  // --- shavings: curls everywhere a blade has been, heaps by the adzer and the carver -------------------------------
  const curl = new THREE.TorusGeometry(0.045, 0.012, 3, 7, Math.PI * 1.4).scale(1, 1, 0.35);
  const heaps: [number, number, number][] = [
    [ADZE.x - 0.3, ADZE.z + 0.45, 0.42],
    [ADZE.x + 0.9, ADZE.z - 0.4, 0.3],
    [CARVE.x - 0.2, CARVE.z + 0.55, 0.34],
    [CARVE.x + 0.6, CARVE.z - 0.5, 0.26],
    [HULL_X - 1.0, SLIP_Z + 2.4, 0.3],
    [HULL_X + 1.8, SLIP_Z - 2.4, 0.26],
    [-6.8, -4.7, 0.32],
  ];
  for (const [x, z, rr] of heaps) {
    plain.add(new THREE.SphereGeometry(rr, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.3, 0.85), M(x, h(x, z) - 0.02, z, r() * 3), { color: 0xc4a474 });
    for (let i = 0; i < 26; i++) {
      const a = r() * Math.PI * 2;
      const d = rr * (0.6 + r() * 1.6);
      const px = x + Math.cos(a) * d;
      const pz = z + Math.sin(a) * d;
      plain.add(curl, M(px, h(px, pz) + 0.02, pz, r() * 6, r() * 1.2, r() * 3), { color: tint(0xd2b07c, 0.25) });
    }
  }

  // --- the steam box: a long plank box on legs, an iron boiler on a fire at the east end, a pipe between -----------
  const sy = STEAM.y;
  const len = STEAM.x1 - STEAM.x0;
  const cx = (STEAM.x0 + STEAM.x1) / 2;
  for (const x of [STEAM.x0 + 0.2, cx, STEAM.x1 - 0.2])
    for (const s of [-1, 1]) pole(wood, V(x, h(x, STEAM.z) - 0.1, STEAM.z + s * 0.24), V(x, sy, STEAM.z + s * 0.24), 0.05, 0.05, { color: 0x6a5440 }, 5);
  // planked sides with battens round them, lids
  wood.add(new THREE.BoxGeometry(len, 0.58, 0.6), M(cx, sy + 0.29, STEAM.z), { color: 0x9a7e5c, uv: 0.8 });
  for (let x = STEAM.x0 + 0.25; x < STEAM.x1; x += 0.55) wood.add(new THREE.BoxGeometry(0.06, 0.62, 0.64), M(x, sy + 0.29, STEAM.z), { color: 0x6a5440 });
  wood.add(new THREE.BoxGeometry(0.06, 0.5, 0.5), M(STEAM.x0 - 0.03, sy + 0.29, STEAM.z), { color: 0x5a4632 });
  const bx = STEAM.x1 + 0.6;
  const by = h(bx, STEAM.z);
  // the fire ring of stones, the boiler on three legs, its lid and the pipe into the box
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    plain.add(new THREE.DodecahedronGeometry(0.11, 0), M(bx + Math.cos(a) * 0.42, by + 0.05, STEAM.z + Math.sin(a) * 0.42, a, r(), r()), { color: tint(0x6a645c, 0.3) });
  }
  plain.add(new THREE.CircleGeometry(0.36, 12).rotateX(-Math.PI / 2), M(bx, by + 0.01, STEAM.z), { color: 0x1e1a16 });
  plain.add(new THREE.CylinderGeometry(0.3, 0.26, 0.55, 14), M(bx, by + 0.62, STEAM.z), { color: 0x2a2826 });
  plain.add(new THREE.CylinderGeometry(0.31, 0.31, 0.04, 14), M(bx, by + 0.91, STEAM.z), { color: 0x34302c });
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.3;
    pole(plain, V(bx + Math.cos(a) * 0.34, by, STEAM.z + Math.sin(a) * 0.34), V(bx + Math.cos(a) * 0.24, by + 0.4, STEAM.z + Math.sin(a) * 0.24), 0.02, 0.02, { color: 0x2a2826 }, 4);
  }
  pole(plain, V(bx - 0.12, by + 0.92, STEAM.z), V(bx - 0.12, sy + 0.75, STEAM.z), 0.045, 0.045, { color: 0x3a3632 }, 6);
  pole(plain, V(bx - 0.12, sy + 0.75, STEAM.z), V(STEAM.x1 - 0.05, sy + 0.42, STEAM.z), 0.045, 0.045, { color: 0x3a3632 }, 6);
  // split firewood stacked by it
  for (let i = 0; i < 7; i++) beam(wood, V(bx + 0.55, by + 0.07 + (i % 3) * 0.12, STEAM.z - 0.5 + i * 0.13), V(bx + 1.15, by + 0.07 + (i % 3) * 0.12, STEAM.z - 0.48 + i * 0.13), 0.1, 0.1, { color: tint(0x7a5a3c, 0.3) });
  const fireAt = V(bx, by + 0.12, STEAM.z);
  const steamAt = [V(STEAM.x0 + 0.1, sy + 0.62, STEAM.z), V(cx - 0.4, sy + 0.6, STEAM.z + 0.1), V(STEAM.x1 - 0.5, sy + 0.6, STEAM.z - 0.1), V(bx, by + 0.95, STEAM.z)];

  // --- the capstan at the head of the slip, its hawser to the hull's forefoot -------------------------------------
  const cg = h(CAPSTAN.x, CAPSTAN.z);
  plain.add(new THREE.CylinderGeometry(0.42, 0.48, 0.18, 16), M(CAPSTAN.x, cg + 0.09, CAPSTAN.z), { color: 0x5a4836 });
  const capstan = new THREE.Group();
  const cb = new Batch();
  cb.add(new THREE.CylinderGeometry(0.2, 0.26, 0.6, 12), M(0, 0.48, 0), { color: 0x7a5e42 });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    cb.add(new THREE.BoxGeometry(0.06, 0.58, 0.1), M(Math.cos(a) * 0.24, 0.47, Math.sin(a) * 0.24, -a), { color: 0x6a5038 });
  }
  cb.add(new THREE.CylinderGeometry(0.3, 0.27, 0.18, 12), M(0, 0.87, 0), { color: 0x6a5038 });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI;
    cb.add(new THREE.CylinderGeometry(0.03, 0.035, 2.4, 6).rotateZ(Math.PI / 2), M(0, 0.88, 0, a), { color: 0xa08460 });
  }
  const capMesh = cb.mesh(mats.surface('planks', 0xffffff, { roughness: 0.85 }));
  capstan.add(capMesh);
  capstan.position.set(CAPSTAN.x, cg + 0.12, CAPSTAN.z);
  group.add(capstan);
  pickables.push(capMesh);
  const capstanTop = V(CAPSTAN.x, cg + 0.6, CAPSTAN.z);

  // --- the timber yard: stacked planks on stickers, a log pile, crooked knees for the frames -----------------------
  const stack = (x: number, z: number, layers: number, n: number, L: number, ry: number) => {
    const g = h(x, z);
    const c = Math.cos(ry);
    const s = Math.sin(ry);
    const P = (dx: number, dy: number, dz: number) => V(x + dx * c + dz * s, g + dy, z - dx * s + dz * c);
    for (let k = 0; k < 3; k++) {
      const p = P(-L / 2 + 0.3 + (k * (L - 0.6)) / 2, 0.06, 0);
      wood.add(new THREE.BoxGeometry(0.14, 0.12, n * 0.27 + 0.1), M(p.x, p.y, p.z, ry), { color: 0x4a3a2a });
    }
    for (let l = 0; l < layers; l++) {
      const y = 0.12 + l * 0.095 + 0.03;
      for (let i = 0; i < n; i++) {
        const p = P((r() - 0.5) * 0.1, y, (i - (n - 1) / 2) * 0.27);
        wood.add(new THREE.BoxGeometry(L + (r() - 0.5) * 0.2, 0.055, 0.25), M(p.x, p.y, p.z, ry), { color: tint(l % 3 === 0 ? WOOD.grey : WOOD.seasoned, 0.25), uv: 0.8, uvOffset: r() });
      }
      if (l < layers - 1)
        for (let k = 0; k < 3; k++) {
          const p = P(-L / 2 + 0.3 + (k * (L - 0.6)) / 2, y + 0.045, 0);
          wood.add(new THREE.BoxGeometry(0.04, 0.035, n * 0.27), M(p.x, p.y, p.z, ry), { color: 0x5a4632 });
        }
    }
  };
  stack(-8.85, 3.75, 8, 5, 3.0, Math.PI / 2);
  stack(-8.85, 6.45, 6, 4, 2.4, Math.PI / 2 + 0.03);
  stack(-6.1, 6.0, 4, 5, 2.8, 0.04);
  // logs, bark on, in a pyramid with chocks
  const logs: [number, number, number][] = [
    [-0.28, 0.25, 0.26],
    [0.26, 0.24, 0.25],
    [0.0, 0.66, 0.24],
  ];
  const lx0 = -8.7;
  const lx1 = -5.6;
  for (const [dz, y, rr] of logs) {
    const z = 8.7 + dz;
    barkLog(V(lx0, h(lx0, z) + y - 0.04, z), V(lx1, h(lx1, z) + y - 0.04, z), rr, rr * 0.88, tint(0x5a4230, 0.2), 7 + dz * 10);
    for (const x of [lx0, lx1]) plain.add(new THREE.CircleGeometry(rr * (x === lx1 ? 0.88 : 1) - 0.01, 12).rotateY(x === lx1 ? Math.PI / 2 : -Math.PI / 2), M(x + (x === lx1 ? 0.003 : -0.003), h(x, z) + y - 0.04, z), { color: 0xc8a070 });
  }
  // crooked knees, grown curved for the frames, leaning on the logs and lying about
  const knee = (() => {
    const s = new THREE.Shape();
    s.moveTo(0, 0);
    s.lineTo(1.0, 0);
    s.quadraticCurveTo(0.32, 0.1, 0.24, 0.9);
    s.lineTo(0, 0.9);
    s.lineTo(0, 0);
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.16, bevelEnabled: false, curveSegments: 6 });
    g.translate(0, 0, -0.08);
    return g;
  })();
  const knees: [number, number, number, number, number][] = [
    [-7.4, 7.55, 0.3, 0.2, 0.15],
    [-6.7, 7.5, -0.2, 0.25, 0.1],
    [-5.7, 7.45, 0.5, 0.2, 0.0],
    [-4.3, 7.5, 1.2, Math.PI / 2, 0],
    [-3.9, 7.0, 2.3, Math.PI / 2, 0],
  ];
  for (const [x, z, ry, rx, rz] of knees) wood.add(knee, M(x, h(x, z) + (rx > 1 ? 0.08 : 0.02), z, ry, rx > 1 ? -Math.PI / 2 : -0.35 + rx, rz), { color: tint(0x8a6a48, 0.2), uv: 0.8 });

  // --- the jetty: piles, stringers, a plank deck, bollards, a ladder, fenders ---------------------------------------
  const J = JETTY;
  for (let x = J.x0 + 0.2; x <= J.x1; x += 1.12)
    for (const s of [-1, 1]) {
      const z = J.z + s * (J.w / 2 - 0.08);
      pole(wood, V(x, Math.min(h(x, z), 0) - 0.4, z), V(x, J.deck + 0.06, z), 0.1, 0.09, { color: 0x4e4234, uv: 0.6 }, 7);
      // weed and a tide line on the piles
      if (h(x, z) < 0) pole(plain, V(x, -0.25, z), V(x, 0.06, z), 0.108, 0.102, { color: 0x3a5a3a }, 7);
    }
  for (const s of [-1, 1]) beam(wood, V(J.x0, J.deck - 0.1, J.z + s * (J.w / 2 - 0.08)), V(J.x1 + 0.1, J.deck - 0.1, J.z + s * (J.w / 2 - 0.08)), 0.1, 0.16, { color: 0x5a4c3c }, Math.PI / 2);
  for (let x = J.x0; x < J.x1 + 0.1; x += 0.21) wood.add(new THREE.BoxGeometry(0.19, 0.05, J.w + (r() - 0.5) * 0.06), M(x, J.deck - 0.0, J.z + (r() - 0.5) * 0.03), { color: tint(0x9a8a72, 0.22), uv: 0.8, uvOffset: r() });
  for (const s of [-1, 1]) {
    const p = V(J.x1 - 0.25, J.deck + 0.02, J.z + s * (J.w / 2 - 0.2));
    pole(plain, p, p.clone().setY(p.y + 0.32), 0.07, 0.065, { color: 0x2e2a26 }, 8);
    plain.add(new THREE.CylinderGeometry(0.09, 0.07, 0.05, 8), M(p.x, p.y + 0.34, p.z), { color: 0x2e2a26 });
  }
  ladder(wood, V(J.x1 + 0.12, -0.6, J.z + 0.35), V(J.x1 + 0.12, J.deck + 0.1, J.z + 0.35), 0.34, { color: 0x4e4234 });
  // old tyres? No: rope fenders, hanging off the end
  for (const dz of [-0.4, 0.2]) plain.add(new THREE.CapsuleGeometry(0.1, 0.22, 3, 8), M(J.x1 + 0.12, J.deck - 0.45, J.z + dz), { color: 0x8a7650 });

  const woodMesh = wood.mesh(mats.surface('planks', 0xffffff, { roughness: 0.9, normalScale: 0.6 }));
  const plainMesh = plain.mesh(mats.plain(0xffffff, 0.85));
  group.add(woodMesh, plainMesh);
  pickables.push(woodMesh, plainMesh);

  const sawBase = saw.position.y;
  const capBase = 0;
  return {
    group,
    pickables,
    saw,
    sawTop,
    sawBox,
    stage1,
    stage2,
    stageZ: [SLIP_Z + (zIn + 0.27), SLIP_Z - (zIn + 0.27)],
    steamAt,
    fireAt,
    capstanTop,
    capstan,
    update(t) {
      // the pit saw rides up and down through the log; the capstan creeps round now and then
      const k = Math.sin(t * 2.3);
      saw.position.y = sawBase + k * 0.2;
      saw.position.x = SAW.cut + Math.max(0, k) * 0.03;
      capstan.rotation.y = capBase + Math.floor(t / 9) * 0.4 + Math.min(1, (t % 9) / 1.5) * 0.4;
    },
  };
}
