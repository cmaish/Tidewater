import { Batch, Flames, M, THREE, catenary, lathe, noise2, rng, rockGeometry, tubeAlong, type Rig } from '../../common';
import { EAVE, HEARTH, STILLS } from './distillery';
import { rod, scaleUV, type Kit } from './kit';
import { signTexture } from './paint';
import { WALL_Z } from './plants';
import { FLOOR, HARVEST, SITE, h } from './terrain';
import type { PinaPlacement } from './yard';

/**
 * The yard's furniture: the cart left by the gate with half its load still on, the gate and its painted board,
 * the field tools, a rick of oven wood, glass demijohns, two more lanterns under the eaves, a hammock slung
 * from the west post, a paddle in the must, and the drip of spirit from the clay stills' cane spouts.
 */

const FY = FLOOR;
const BEAM_Y = EAVE + 0.6;

export interface Props {
  group: THREE.Group;
  pickables: THREE.Object3D[];
  /** Hearts for the yard's instanced batch (the cart's load). */
  pinas: PinaPlacement[];
  /** Where the lanterns hang (for halos). */
  lanterns: THREE.Vector3[];
  /** The cart's frame and the seat on its tail (for the carter). */
  cart: { root: THREE.Matrix4; seat: THREE.Vector3; yaw: number };
  update(t: number, dt: number): void;
}

export function buildProps(kit: Kit, rig: Rig, flames: Flames): Props {
  const group = new THREE.Group();
  const pickables: THREE.Object3D[] = [];
  const pinas: PinaPlacement[] = [];
  const r = rng(3131);
  const lanterns: THREE.Vector3[] = [];

  // --- The cart: a two-wheeled carreta, unhitched, its shafts down on the ground, still half-loaded.
  const C = SITE.cart;
  const yaw = -2.35;
  const ground = h(C.x, C.z);
  const AX = 0.56;
  const tilt = 0.23;
  const root = new THREE.Matrix4().compose(new THREE.Vector3(C.x, ground, C.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(1, 1, 1));
  // the bed pivots forward about the axle
  const bed = root
    .clone()
    .multiply(new THREE.Matrix4().makeTranslation(0, AX, 0))
    .multiply(new THREE.Matrix4().makeRotationX(tilt))
    .multiply(new THREE.Matrix4().makeTranslation(0, -AX, 0));
  const at = (base: THREE.Matrix4, m: THREE.Matrix4) => base.clone().multiply(m);
  const cartWood = 0x8a6a4c;
  const BW = 1.0;
  const BL = 1.7;
  const BY = AX + 0.1;
  // floor planks
  for (let i = 0; i < 6; i++) kit.wood.add(new THREE.BoxGeometry(BW / 6 - 0.012, 0.04, BL), at(bed, M(-BW / 2 + (i + 0.5) * (BW / 6), BY, -0.1)), { color: new THREE.Color(cartWood).multiplyScalar(0.85 + r() * 0.3), uv: 2 });
  // side rails on stakes, the tail open
  for (const s of [-1, 1]) {
    for (let k = 0; k < 5; k++) {
      const z = -0.1 - BL / 2 + 0.08 + k * ((BL - 0.16) / 4);
      kit.wood.add(new THREE.BoxGeometry(0.05, 0.48, 0.05), at(bed, M(s * (BW / 2 + 0.02), BY + 0.22, z, 0, 0, s * 0.08)), { color: cartWood, uv: 2 });
    }
    for (const yy of [0.2, 0.42]) kit.wood.add(new THREE.BoxGeometry(0.04, 0.07, BL + 0.04), at(bed, M(s * (BW / 2 + 0.02 + yy * 0.08), BY + yy, -0.1)), { color: 0x9a7a58, uv: 2 });
  }
  // front board
  kit.wood.add(new THREE.BoxGeometry(BW + 0.06, 0.32, 0.04), at(bed, M(0, BY + 0.18, -0.1 + BL / 2)), { color: 0x7a5a40, uv: 2 });
  // the two shafts, long, running forward from under the bed and down to the ground
  for (const s of [-1, 1]) {
    const a = new THREE.Vector3(s * 0.38, BY - 0.06, -0.1 - BL / 2 + 0.1);
    const b = new THREE.Vector3(s * 0.32, BY - 0.06, 2.5);
    kit.wood.add(rod(a, b, 0.045, 0.035, 7).applyMatrix4(bed), null, { color: 0x7a5a3a, uv: 2 });
  }
  kit.wood.add(new THREE.BoxGeometry(0.72, 0.06, 0.06), at(bed, M(0, BY - 0.06, 2.0)), { color: 0x6a4a32, uv: 2 });
  // the axle, the wheels: twelve spokes, felloes, an iron tyre and hub
  kit.iron.add(new THREE.CylinderGeometry(0.035, 0.035, BW + 0.5, 8).rotateZ(Math.PI / 2), at(root, M(0, AX, 0)), { color: 0x2a2624 });
  for (const s of [-1, 1]) {
    const wm = at(root, M(s * (BW / 2 + 0.16), AX, 0, 0, s * 0.4, 0));
    const R = 0.52;
    const felloe = new THREE.TorusGeometry(R - 0.03, 0.045, 6, 28).rotateY(Math.PI / 2);
    felloe.scale(0.8, 1, 1);
    kit.wood.add(felloe, wm, { color: 0x6a5038 });
    kit.iron.add(new THREE.TorusGeometry(R + 0.012, 0.014, 4, 32).rotateY(Math.PI / 2), wm, { color: 0x3a3430 });
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      kit.wood.add(new THREE.CylinderGeometry(0.016, 0.022, R - 0.1, 5).translate(0, (R - 0.1) / 2 + 0.06, 0), at(wm, M(0, 0, 0, 0, a)), { color: 0x7a5c40 });
    }
    kit.wood.add(new THREE.CylinderGeometry(0.09, 0.1, 0.22, 10).rotateZ(Math.PI / 2), wm, { color: 0x5a4430 });
    kit.iron.add(new THREE.CylinderGeometry(0.05, 0.05, 0.25, 8).rotateZ(Math.PI / 2), wm, { color: 0x2a2624 });
  }
  // the load: raw hearts on the bed, a halved one fallen by the wheel
  const load = new THREE.Vector3();
  for (let i = 0; i < 9; i++) {
    const row = i < 6 ? 0 : 1;
    const k = row ? i - 6 : i;
    const lx = row ? (k - 1) * 0.3 : ((k % 3) - 1) * 0.3;
    const lz = row ? -0.25 : -0.55 + Math.floor(k / 3) * 0.5;
    const s = 0.17 + r() * 0.05;
    load.set(lx + (r() - 0.5) * 0.06, BY + 0.03 + s * 0.75 + row * 0.24, lz + (r() - 0.5) * 0.08).applyMatrix4(bed);
    pinas.push({ m: M(load.x, load.y, load.z, r() * 6, (r() - 0.5) * 0.8, (r() - 0.5) * 0.8, s) });
  }
  {
    const p = new THREE.Vector3(-0.9, 0, -0.4).applyMatrix4(root);
    pinas.push({ m: M(p.x, h(p.x, p.z) + 0.1, p.z, 1.2, 0.05, 0, 0.2), half: true });
  }
  // a shovel against the wheel, a coil of rope on the bed
  {
    const foot = new THREE.Vector3(0.95, 0.02, 0.5).applyMatrix4(root);
    const top = new THREE.Vector3(0.72, 1.05, 0.3).applyMatrix4(root);
    kit.wood.add(rod(foot.clone().add(new THREE.Vector3(0, 0.25, 0)), top, 0.017, 0.015, 6), null, { color: 0xa0825a });
    kit.iron.add(new THREE.BoxGeometry(0.2, 0.26, 0.014), M(foot.x, foot.y + 0.14, foot.z, yaw + 0.3, 0.25, 0), { color: 0x3e3a36 });
    kit.matte.add(new THREE.TorusGeometry(0.16, 0.025, 5, 16).rotateX(Math.PI / 2), at(bed, M(0.25, BY + 0.05, 0.55)), { color: 0xa89468 });
    kit.matte.add(new THREE.TorusGeometry(0.12, 0.025, 5, 16).rotateX(Math.PI / 2), at(bed, M(0.27, BY + 0.09, 0.53)), { color: 0x9a8660 });
  }
  const seat = new THREE.Vector3(0.12, BY + 0.03, -0.86).applyMatrix4(bed);

  // --- The gate: stone pillars either side of the gap, a rough lintel, the painted board, two leaves swung in.
  const G = SITE.gate;
  const PH = 1.95;
  for (const px of [3.33, 6.27]) {
    const py = h(px, G.z);
    for (let k = 0; k < 6; k++) {
      const w = 0.46 - k * 0.012;
      const yy = py - 0.05 + k * (PH / 6);
      kit.stone.add(new THREE.BoxGeometry(w, PH / 6 + 0.01, w, 2, 2, 2), M(px + (r() - 0.5) * 0.02, yy + PH / 12, G.z, (r() - 0.5) * 0.06), { color: new THREE.Color(0.5, 0.45, 0.4).multiplyScalar(0.85 + r() * 0.25), uv: 1.6 });
    }
    kit.stone.add(new THREE.BoxGeometry(0.56, 0.07, 0.56), M(px, py + PH, G.z), { color: 0x7a7066, uv: 1.6 });
    // stones set in the mortar's face
    for (let k = 0; k < 10; k++) {
      const yy = py + 0.1 + r() * (PH - 0.2);
      const side = Math.floor(r() * 4);
      const a = (side * Math.PI) / 2;
      const s = 0.06 + r() * 0.05;
      kit.stone.add(rockGeometry(s, 2000 + k, 0, 0.8), M(px + Math.sin(a) * 0.22, yy, G.z + Math.cos(a) * 0.22, r() * 6, 0, 0, 1, 0.7, 1), { color: new THREE.Color(0.36, 0.32, 0.28).multiplyScalar(0.8 + r() * 0.4) });
    }
  }
  const ly = h(4.8, G.z) + PH + 0.12;
  kit.wood.add(rod(new THREE.Vector3(3.0, ly, G.z), new THREE.Vector3(6.6, ly + 0.03, G.z), 0.085, 0.08, 8), null, { color: 0x5a4434, uv: 1.4 });
  // the board hangs from the lintel on two short chains
  const boardW = 2.0;
  const boardH = 0.5;
  const by = ly - 0.42;
  for (const s of [-1, 1]) kit.iron.add(rod(new THREE.Vector3(4.8 + s * 0.8, ly - 0.06, G.z + 0.02), new THREE.Vector3(4.8 + s * 0.8, by + boardH / 2, G.z + 0.02), 0.008, 0.008, 4), null, { color: 0x2a2624 });
  kit.wood.add(new THREE.BoxGeometry(boardW + 0.06, boardH + 0.06, 0.05), M(4.8, by, G.z), { color: 0x4a3626, uv: 2 });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(boardW, boardH), new THREE.MeshStandardMaterial({ map: signTexture(), roughness: 0.85, metalness: 0 }));
  sign.position.set(4.8, by, G.z + 0.027);
  sign.castShadow = true;
  sign.receiveShadow = true;
  group.add(sign);
  pickables.push(sign);
  // the leaves: poles in a frame with a diagonal brace, swung in on their hinges
  for (const [hx, dir, open] of [
    [3.56, 1, 1.25],
    [6.04, -1, -1.5],
  ] as const) {
    const gy = h(hx, G.z);
    const leaf = M(hx, gy, G.z - 0.05, (dir > 0 ? 0 : Math.PI) + open);
    const LW = 1.16;
    for (const yy of [0.25, 0.68, 1.1]) kit.wood.add(new THREE.BoxGeometry(LW, 0.07, 0.05), at(leaf, M(LW / 2, yy, 0)), { color: 0x8a7050, uv: 2 });
    for (const xx of [0.04, LW - 0.04]) kit.wood.add(new THREE.BoxGeometry(0.07, 1.15, 0.06), at(leaf, M(xx, 0.62, 0)), { color: 0x7a6044, uv: 2 });
    for (let k = 0; k < 6; k++) kit.wood.add(new THREE.BoxGeometry(0.035, 0.9, 0.03), at(leaf, M(0.18 + k * 0.17, 0.68, 0.035)), { color: new THREE.Color(0x9a7e5a).multiplyScalar(0.85 + r() * 0.3), uv: 2 });
    kit.wood.add(new THREE.BoxGeometry(1.3, 0.06, 0.04), at(leaf, M(LW / 2, 0.68, -0.04, 0, 0, 0.72)), { color: 0x7a6044, uv: 2 });
    for (const yy of [0.3, 1.05]) kit.iron.add(new THREE.BoxGeometry(0.22, 0.03, 0.065), at(leaf, M(0.1, yy, 0)), { color: 0x2a2624 });
  }

  // --- Field tools: coas (long-handled harvesting blades) and a long fork against the front wall inside the gate.
  const coa = (foot: THREE.Vector3, top: THREE.Vector3) => {
    kit.wood.add(rod(foot, top, 0.016, 0.015, 6), null, { color: 0xa88a5e });
    const d = top.clone().sub(foot).normalize();
    const blade = new THREE.CircleGeometry(0.1, 12, -Math.PI * 0.62, Math.PI * 1.24).scale(1, 0.85, 1);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().negate());
    const m = new THREE.Matrix4().compose(foot.clone().addScaledVector(d, -0.08), q, new THREE.Vector3(1, 1, 1));
    kit.iron.add(new THREE.BoxGeometry(0.15, 0.13, 0.006).translate(0, 0.04, 0), m, { color: 0x5a5652 });
    kit.iron.add(blade.rotateZ(Math.PI / 2).translate(0, 0.08, 0), m, { color: 0x8a8682 });
    kit.iron.add(new THREE.CylinderGeometry(0.02, 0.018, 0.1, 6), new THREE.Matrix4().compose(foot.clone().addScaledVector(d, 0.02), q, new THREE.Vector3(1, 1, 1)), { color: 0x2a2826 });
  };
  for (const [x, lean] of [
    [2.5, 0.12],
    [2.82, -0.08],
  ]) {
    const z = WALL_Z - 0.5;
    const y = h(x, z);
    coa(new THREE.Vector3(x, y + 0.16, z), new THREE.Vector3(x + lean, y + 1.25, WALL_Z + 0.5));
  }
  // baskets: woven, one of chiles, one of split hearts, one empty on its side
  const basket = (p: THREE.Vector3, s: number, lying = false) => {
    const g = scaleUV(lathe([[0, 0], [0.16, 0], [0.22, 0.04], [0.26, 0.2], [0.27, 0.26], [0.25, 0.27], [0.24, 0.22], [0.2, 0.05], [0, 0.05]], 20), 1, 1);
    const m = lying ? M(p.x, p.y + 0.24 * s, p.z, r() * 6, 0, Math.PI / 2 - 0.1, s) : M(p.x, p.y, p.z, r() * 6, 0, 0, s);
    kit.matte.add(g, m, {
      color: 0xb89a62,
      shade: (q, _n, c) => {
        const u = Math.atan2(q.z - p.z, q.x - p.x);
        c.multiplyScalar(0.72 + 0.3 * Math.abs(Math.sin(u * 22) * Math.sin((q.y - p.y) * 90 / s)));
      },
    });
    kit.matte.add(new THREE.TorusGeometry(0.265, 0.014, 4, 20).rotateX(Math.PI / 2).translate(0, 0.265, 0), m, { color: 0x8a6e44 });
  };
  const bk1 = new THREE.Vector3(-0.15, 0, 4.15);
  bk1.y = h(bk1.x, bk1.z);
  basket(bk1, 1.2);
  for (let i = 0; i < 5; i++) {
    const a = i * 1.3;
    pinas.push({ m: M(bk1.x + Math.cos(a) * 0.12, bk1.y + 0.28 + (i > 2 ? 0.07 : 0), bk1.z + Math.sin(a) * 0.12, r() * 6, 0.2, 0, 0.11), half: true });
  }
  const bk2 = new THREE.Vector3(0.55, 0, 3.75);
  bk2.y = h(bk2.x, bk2.z);
  basket(bk2, 1.0, true);
  const bk3 = new THREE.Vector3(-0.4, FY, -3.7);
  basket(bk3, 0.9);
  for (let k = 0; k < 26; k++) {
    const a = r() * 6.28;
    const d = Math.sqrt(r()) * 0.17;
    kit.glossy.add(new THREE.ConeGeometry(0.022, 0.12, 6).rotateX(Math.PI / 2), M(bk3.x + Math.cos(a) * d, bk3.y + 0.22 + r() * 0.04, bk3.z + Math.sin(a) * d, r() * 6, (r() - 0.5) * 0.5), {
      color: new THREE.Color().setHSL(0.0 + r() * 0.02, 0.75, 0.15 + r() * 0.08),
    });
  }

  // --- The agave the harvester is working on: its heart bared, the cut leaves lying round it.
  {
    const P = HARVEST;
    pinas.push({ m: M(P.x, P.y + 0.12, P.z, 0.3, 0.1, 0, 0.26) });
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + r() * 0.3;
      const len = 0.55 + r() * 0.3;
      const d = 0.3 + r() * 0.35;
      // a cut leaf: a long, channelled blade tapering to its spine, lying where it fell
      const leaf = new THREE.ConeGeometry(0.055, len, 4, 1).rotateX(Math.PI / 2).translate(0, 0, len / 2).scale(1, 0.28, 1);
      kit.matte.add(leaf, M(P.x + Math.cos(a) * d, P.y + 0.015 + (i % 3) * 0.012, P.z + Math.sin(a) * d, Math.PI / 2 - a + (r() - 0.5) * 0.8, 0, (r() - 0.5) * 0.3), {
        color: new THREE.Color(0.2, 0.3, 0.29).multiplyScalar(0.8 + r() * 0.35),
        shade: (q, _n, c) => {
          // the pale cut end, the dark spine at the tip
          const k = Math.hypot(q.x - P.x, q.z - P.z);
          if (k < d + 0.05) c.lerp(new THREE.Color(0.75, 0.7, 0.5), 0.6);
        },
      });
    }
    // a few stubs of the inner leaves still on top
    for (let i = 0; i < 5; i++) {
      const a = i * 1.25;
      kit.matte.add(new THREE.ConeGeometry(0.05, 0.35, 4).translate(0, 0.17, 0), M(P.x + Math.cos(a) * 0.05, P.y + 0.3, P.z + Math.sin(a) * 0.05, a, 0.4 * Math.sin(a), 0.4 * Math.cos(a)), {
        color: 0x7aa098,
      });
    }
  }

  // --- A rick of split oak for the next firing of the oven, end posts holding it, a chopping block, a machete.
  const RK = new THREE.Vector3(-2.85, 0, 2.05);
  for (let layer = 0; layer < 5; layer++) {
    const n = 6 - Math.floor(layer / 2);
    for (let i = 0; i < n; i++) {
      const x = RK.x - (n - 1) * 0.085 + i * 0.17 + (r() - 0.5) * 0.02;
      const z = RK.z + (r() - 0.5) * 0.1;
      const y = h(x, z) + 0.08 + layer * 0.14;
      const len = 1.25 + r() * 0.3;
      const rr = 0.07 + r() * 0.015;
      // split logs: a half-round in section, bark on the round, pale wood on the flats
      const g = new THREE.CylinderGeometry(rr, rr, len, 7, 1, false, 0, Math.PI * (r() < 0.5 ? 1 : 2)).rotateX(Math.PI / 2);
      kit.wood.add(g, M(x, y, z, (r() - 0.5) * 0.06, 0, r() * 6), { color: r() < 0.6 ? 0x5a4434 : 0x7a5e44, uv: 2 });
      kit.matte.add(new THREE.CircleGeometry(rr * 0.92, 7), M(x, y, z + len / 2 + 0.002), { color: 0xc8a070 });
    }
  }
  for (const s of [-1, 1]) {
    const x = RK.x + s * 0.62;
    kit.wood.add(rod(new THREE.Vector3(x, h(x, RK.z) - 0.1, RK.z), new THREE.Vector3(x + s * 0.06, h(x, RK.z) + 0.85, RK.z), 0.045, 0.04, 6), null, { color: 0x5a4434 });
  }
  const CB = new THREE.Vector3(-2.0, 0, 2.7);
  CB.y = h(CB.x, CB.z);
  kit.wood.add(new THREE.CylinderGeometry(0.24, 0.27, 0.42, 14), M(CB.x, CB.y + 0.2, CB.z), { color: 0x6a5038, uv: 1.5 });
  kit.matte.add(new THREE.CircleGeometry(0.235, 14).rotateX(-Math.PI / 2), M(CB.x, CB.y + 0.415, CB.z), {
    color: 0xb8956a,
    shade: (q, _n, c) => c.multiplyScalar(0.85 + 0.15 * Math.sin(Math.hypot(q.x - CB.x, q.z - CB.z) * 120)),
  });
  // machete bitten into the block
  kit.iron.add(new THREE.BoxGeometry(0.5, 0.06, 0.006).translate(0.25, 0, 0), M(CB.x - 0.05, CB.y + 0.47, CB.z + 0.02, 0.6, 0, 0.35), { color: 0x8a8682 });
  kit.wood.add(new THREE.BoxGeometry(0.15, 0.03, 0.025), M(CB.x + 0.38, CB.y + 0.62, CB.z - 0.23, 0.6, 0, 0.35), { color: 0x3a2418 });
  for (let i = 0; i < 6; i++) {
    const a = r() * 6.28;
    const d = 0.35 + r() * 0.3;
    kit.wood.add(new THREE.CylinderGeometry(0.05, 0.05, 0.4, 6, 1, false, 0, Math.PI).rotateX(Math.PI / 2), M(CB.x + Math.cos(a) * d, h(CB.x, CB.z) + 0.04, CB.z + Math.sin(a) * d, r() * 6, 0, Math.PI / 2), { color: 0x9a7a58 });
  }

  // --- Glass demijohns, some in woven jackets: by the condenser, by the table.
  const glass = new Batch();
  const liquid = (p: THREE.Vector3, s: number, fill: number, tint: number) => {
    const prof: [number, number][] = [
      [0, 0],
      [0.15, 0],
      [0.21, 0.06],
      [0.23, 0.2],
      [0.2, 0.34],
      [0.08, 0.44],
      [0.045, 0.5],
      [0.045, 0.58],
      [0.055, 0.6],
    ];
    glass.add(lathe(prof, 20), M(p.x, p.y, p.z, r() * 6, 0, 0, s), { color: tint });
    // the spirit inside, up to its level
    const lv = 0.02 + fill * 0.3;
    kit.glossy.add(lathe([[0, 0.01], [0.14, 0.01], [0.195, 0.06], [0.21, Math.min(0.2, lv)], [0.205, lv], [0, lv]], 16), M(p.x, p.y, p.z, 0, 0, 0, s), { color: 0xd8c8a0 });
    kit.matte.add(new THREE.CylinderGeometry(0.05, 0.045, 0.05, 8), M(p.x, p.y + 0.6 * s, p.z, 0, 0, 0, s), { color: 0x7a5a3a });
  };
  const jacket = (p: THREE.Vector3, s: number) =>
    kit.matte.add(lathe([[0.16, 0], [0.225, 0.06], [0.245, 0.2], [0.22, 0.3]], 20), M(p.x, p.y, p.z, r() * 6, 0, 0, s), {
      color: 0xa88a58,
      shade: (q, _n, c) => c.multiplyScalar(0.7 + 0.35 * Math.abs(Math.sin(Math.atan2(q.z - p.z, q.x - p.x) * 14 + (q.y - p.y) * 40))),
    });
  const DJ: [number, number, number, number, number, boolean][] = [
    [3.62, -5.95, 1.15, 0.8, 0x9ab8a0, true],
    [3.95, -5.6, 1.0, 0.5, 0xb8c8b0, false],
    [-0.25, -4.45, 1.1, 0.65, 0x8aa890, true],
    [-0.62, -4.2, 0.95, 0.3, 0xc8b890, false],
    [-0.1, -3.95, 0.7, 0.9, 0xa8c0a8, false],
  ];
  for (const [x, z, s, f, c, j] of DJ) {
    const p = new THREE.Vector3(x, FY, z);
    liquid(p, s, f, c);
    if (j) jacket(p, s);
  }
  const glassMat = new THREE.MeshStandardMaterial({ vertexColors: true, color: 0xffffff, roughness: 0.06, metalness: 0, transparent: true, opacity: 0.42, depthWrite: false, envMapIntensity: 1.6 });
  const glassMesh = glass.mesh(glassMat, false, false);
  glassMesh.renderOrder = 2;
  group.add(glassMesh);

  // --- Two more lanterns, lit for the evening: over the west firebox and over the vats.
  const lantern = (L: THREE.Vector3, beamY: number) => {
    kit.iron.add(rod(new THREE.Vector3(L.x, beamY, L.z), new THREE.Vector3(L.x, L.y + 0.2, L.z), 0.006, 0.006, 4), null, { color: 0x222222 });
    kit.iron.add(new THREE.ConeGeometry(0.1, 0.08, 8), M(L.x, L.y + 0.16, L.z), { color: 0x2a2826 });
    kit.iron.add(new THREE.TorusGeometry(0.03, 0.005, 4, 10), M(L.x, L.y + 0.22, L.z), { color: 0x2a2826 });
    kit.iron.add(new THREE.CylinderGeometry(0.08, 0.08, 0.02, 8), M(L.x, L.y - 0.12, L.z), { color: 0x2a2826 });
    for (let k = 0; k < 4; k++) kit.iron.add(new THREE.BoxGeometry(0.008, 0.24, 0.008), M(L.x + Math.cos(k * 1.57 + 0.78) * 0.075, L.y, L.z + Math.sin(k * 1.57 + 0.78) * 0.075), { color: 0x2a2826 });
    kit.glow.add(new THREE.CylinderGeometry(0.066, 0.066, 0.22, 10), M(L.x, L.y, L.z), { color: new THREE.Color(3.0, 1.55, 0.55) });
    flames.add(new THREE.Vector3(L.x, L.y - 0.07, L.z), 0.85);
    lanterns.push(L.clone());
  };
  lantern(new THREE.Vector3(0.0, EAVE - 0.35, -4.7), BEAM_Y + 0.12);
  const L2 = new THREE.Vector3(6.0, EAVE - 0.4, -5.1);
  lantern(L2, BEAM_Y + 0.12);
  rig.point('lanternVats', L2.clone().add(new THREE.Vector3(-0.15, -0.1, 0)), 0xffa058, 1.6, 0.8, { distance: 6, flicker: (t) => 0.93 + 0.04 * Math.sin(t * 10.3) + 0.03 * Math.sin(t * 15.7) });

  // --- A hammock slung from the front-west post to a forked pole in the sun, a blanket thrown over its edge.
  const hpA = new THREE.Vector3(-3.0, FY + 1.75, -3.6);
  const HP = new THREE.Vector3(-3.25, 0, -0.95);
  HP.y = h(HP.x, HP.z);
  kit.wood.add(rod(new THREE.Vector3(HP.x, HP.y - 0.15, HP.z), new THREE.Vector3(HP.x + 0.04, HP.y + 1.9, HP.z), 0.06, 0.05, 7), null, { color: 0x5a4434 });
  for (const s of [-1, 1]) kit.wood.add(rod(new THREE.Vector3(HP.x + 0.04, HP.y + 1.75, HP.z), new THREE.Vector3(HP.x + 0.04 + s * 0.12, HP.y + 2.05, HP.z + s * 0.05), 0.04, 0.03, 6), null, { color: 0x5a4434 });
  const hpB = new THREE.Vector3(HP.x + 0.03, HP.y + 1.7, HP.z);
  const span = hpB.clone().sub(hpA);
  const sideV = new THREE.Vector3(-span.z, 0, span.x).normalize();
  const ends = [hpA.clone().lerp(hpB, 0.2).setY(FY + 0.95), hpA.clone().lerp(hpB, 0.8).setY(HP.y + 0.98)];
  // the cords fanning from each hook to the bed's ends
  for (const [hook, end] of [
    [hpA, ends[0]],
    [hpB, ends[1]],
  ]) {
    for (let k = -3; k <= 3; k++) kit.matte.add(rod(hook, end.clone().addScaledVector(sideV, k * 0.075), 0.004, 0.004, 3), null, { color: 0xd8c8a8 });
  }
  // the bed: a sagging, cupped sheet of striped weave (a Batch of its own so both faces show)
  const cloth = new Batch();
  {
    const NI = 18;
    const NJ = 8;
    const pts: number[] = [];
    const uvs: number[] = [];
    const idx: number[] = [];
    for (let j = 0; j <= NJ; j++)
      for (let i = 0; i <= NI; i++) {
        const u = i / NI;
        const v = j / NJ - 0.5;
        const p = ends[0].clone().lerp(ends[1], u);
        p.y -= 4 * u * (1 - u) * 0.38;
        const wv = Math.sin(Math.PI * u);
        p.addScaledVector(sideV, v * (0.72 * wv + 0.08));
        p.y += Math.abs(v) * Math.abs(v) * 0.42 * wv;
        pts.push(p.x, p.y, p.z);
        uvs.push(u, v + 0.5);
      }
    for (let j = 0; j < NJ; j++)
      for (let i = 0; i < NI; i++) {
        const a = j * (NI + 1) + i;
        idx.push(a, a + NI + 1, a + 1, a + 1, a + NI + 1, a + NI + 2);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    const stripes = [0xc83a2a, 0xe8c050, 0x2a6a8a, 0xe8dcc0, 0x3a8a5a, 0xc83a2a];
    cloth.add(g, null, {
      shade: (q, _n, c) => {
        const u = q.clone().sub(ends[0]).dot(span) / span.lengthSq() / 0.6;
        const k = Math.floor(((u * 9) % 1 + 1) % 1 * stripes.length);
        c.set(stripes[k]).multiplyScalar(0.9);
      },
    });
  }
  // the blanket over the pole's fork, and a shirt pegged on the post
  const drape = (p: THREE.Vector3, w: number, len: number, ry: number, colors: number[]) => {
    const g = new THREE.PlaneGeometry(w, len, 6, 10);
    const gp = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < gp.count; i++) {
      const x = gp.getX(i);
      const y = gp.getY(i);
      const fold = Math.sin((x / w) * Math.PI * 3) * 0.025 * (0.5 - y / len);
      gp.setXYZ(i, x, y - len / 2, fold);
    }
    g.computeVertexNormals();
    cloth.add(g, M(p.x, p.y, p.z, ry), {
      shade: (q, _n, c) => {
        const k = Math.floor(((q.y - p.y + len) / len) * colors.length * 2.5) % colors.length;
        c.set(colors[Math.max(0, k)]);
      },
    });
  };
  drape(new THREE.Vector3(HP.x + 0.06, HP.y + 1.76, HP.z + 0.02), 0.55, 0.95, Math.atan2(sideV.x, sideV.z) + Math.PI / 2, [0x8a2a3a, 0xd8a840, 0x2a2a4a, 0xe8e0c8]);
  drape(new THREE.Vector3(-2.88, FY + 1.95, -3.48), 0.42, 0.5, 0.15, [0xe8e2d4]);
  const clothMat = new THREE.MeshStandardMaterial({ vertexColors: true, color: 0xffffff, roughness: 0.9, side: THREE.DoubleSide });
  clothMat.onBeforeCompile = (s) => {
    // light coming through the weave from behind
    s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * 0.06;');
  };
  clothMat.customProgramCacheKey = () => 'palenque-cloth';
  const clothMesh = cloth.mesh(clothMat, true, true);
  group.add(clothMesh);
  pickables.push(clothMesh);

  // --- At the vats: a paddle left in the must, a bucket, a short ladder against the back pair.
  {
    const v = new THREE.Vector3(4.45, FY, -5.75);
    const a = new THREE.Vector3(v.x + 0.15, FY + 0.7, v.z + 0.1);
    const b = new THREE.Vector3(v.x - 0.25, FY + 2.0, v.z + 0.55);
    kit.wood.add(rod(a, b, 0.02, 0.018, 6), null, { color: 0xa0825a });
    kit.wood.add(new THREE.BoxGeometry(0.13, 0.32, 0.025), M(a.x + 0.02, a.y - 0.08, a.z - 0.02, 0.4, -0.3, -0.3), { color: 0x7a5a3c });
    kit.wood.add(lathe([[0, 0], [0.14, 0], [0.165, 0.28], [0.175, 0.29], [0.15, 0.29], [0.13, 0.03], [0, 0.03]], 16), M(3.85, FY, -4.95), { color: 0x7a5a3a });
    kit.iron.add(new THREE.TorusGeometry(0.155, 0.007, 4, 16), M(3.85, FY + 0.22, -4.95, 0, Math.PI / 2), { color: 0x2a2624 });
    const la = new THREE.Vector3(5.05, FY, -7.55);
    for (const s of [-1, 1]) kit.wood.add(rod(la.clone().add(new THREE.Vector3(s * 0.2, 0, 0.35)), la.clone().add(new THREE.Vector3(s * 0.17, 1.35, -0.05)), 0.022, 0.02, 5), null, { color: 0x8a6a48 });
    for (let k = 0; k < 4; k++) {
      const t = (k + 0.6) / 4.5;
      kit.wood.add(new THREE.CylinderGeometry(0.014, 0.014, 0.38, 5).rotateZ(Math.PI / 2), M(la.x, FY + t * 1.35, la.z + 0.35 - t * 0.4), { color: 0x9a7a58 });
    }
  }

  // --- The spirit dripping from the clay stills' cane spouts into their jugs.
  const cz = (HEARTH.z0 + HEARTH.z1) / 2;
  const spouts = STILLS.filter((s) => s.kind === 'clay').map((s) => new THREE.Vector3(s.x + 0.6, FY + 0.48, HEARTH.z1 + 0.42));
  void cz;
  const drops = new THREE.InstancedMesh(new THREE.SphereGeometry(0.011, 6, 4).scale(1, 1.4, 1), new THREE.MeshStandardMaterial({ color: 0xffe8b0, roughness: 0.05, emissive: 0x402810, emissiveIntensity: 0.5 }), spouts.length);
  drops.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  group.add(drops);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const vp = new THREE.Vector3();
  const vs = new THREE.Vector3();

  void catenary;
  void tubeAlong;
  void noise2;
  return {
    group,
    pickables,
    pinas,
    lanterns,
    cart: { root, seat, yaw },
    update(t) {
      spouts.forEach((p, i) => {
        const u = (t * 0.9 + i * 0.43) % 1;
        if (u < 0.62) {
          vp.set(p.x, p.y - 0.012, p.z);
          vs.setScalar(0.4 + u);
        } else {
          const f = (u - 0.62) / 0.38;
          vp.set(p.x, p.y - 0.012 - f * f * 0.2, p.z);
          vs.setScalar(1);
        }
        m4.compose(vp, q, vs);
        drops.setMatrixAt(i, m4);
      });
      drops.instanceMatrix.needsUpdate = true;
    },
  };
}
