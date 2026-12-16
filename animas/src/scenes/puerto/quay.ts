import * as THREE from 'three';
import { Batch, M, boxUp, catenary, lathe, tubeAlong } from '../../kit';
import type { Materials } from '../../materials';
import { rng } from '../../textures';
import { CANTINA, HOTEL } from '../../world/buildings';
import { boatHull } from '../../world/harbour';
import { CURB_Z, FACADE_Z, LIGHTHOUSE, PIER, QUAY_Y, QUAY_Z, SIDEWALK_Y, seabed } from '../../world/layout';
import { atlasUV, netTexture, type SignAtlas } from './art';

/**
 * The working harbour's clutter: nets drying on a rack, fish boxes and a hand cart, an upturned dinghy on
 * trestles, floats and pots, ropes to the bollards, barnacles and weed on the piles, painted signs, and gulls.
 * Everything here is static except the gulls; it is merged by material so it costs a handful of draw calls.
 */
export interface QuayDressing {
  group: THREE.Group;
  pickables: THREE.Object3D[];
  /** The signs and pictures sheet: other parts of the scene add their boards to it. */
  signs: Batch;
  /** Turn the signs sheet into its mesh, once everyone has added their boards. */
  finish(): void;
  update(t: number, dt: number): void;
}

export function buildQuayDressing(mats: Materials, atlas: SignAtlas): QuayDressing {
  const group = new THREE.Group();
  const pickables: THREE.Object3D[] = [];
  const r = rng(909);
  const wood = new Batch();
  const paint = new Batch();
  const net = new Batch();
  const silver = new Batch();
  const signs = new Batch();
  const sign = (name: string, w: number, h: number, m: THREE.Matrix4, both = false) => {
    signs.add(atlasUV(new THREE.PlaneGeometry(w, h), atlas.regions[name]), m);
    if (both) signs.add(atlasUV(new THREE.PlaneGeometry(w, h), atlas.regions[name]), m.clone().multiply(M(0, 0, -0.012, Math.PI)));
  };
  const plankCol = () => new THREE.Color().setHSL(0.08, 0.18 + r() * 0.12, 0.34 + r() * 0.16);
  const ropeCol = 0xa08c66;

  // Fish boxes: slatted, open, stacked a little askew; the top one full of fish on ice.
  const fishBox = (x: number, y: number, z: number, ry: number, full = false) => {
    const w = 0.62;
    const d = 0.42;
    const h = 0.2;
    const m = M(x, y, z, ry);
    const c = plankCol();
    wood.add(boxUp(w, 0.025, d), m, { uv: 2.2, color: c });
    for (const sz of [-1, 1]) wood.add(boxUp(w, h, 0.025).translate(0, 0, (sz * (d - 0.025)) / 2), m, { uv: 2.2, color: c });
    for (const sx of [-1, 1]) wood.add(boxUp(0.025, h + 0.02, d).translate((sx * (w - 0.025)) / 2, 0, 0), m, { uv: 2.2, color: c.clone().multiplyScalar(0.85) });
    // hand holes
    for (const sx of [-1, 1]) paint.add(new THREE.BoxGeometry(0.03, 0.04, 0.1), m.clone().multiply(M((sx * w) / 2, h - 0.06, 0)), { color: 0x1a120c });
    if (full) {
      // crushed ice and a layer of fish, heads all one way
      paint.add(boxUp(w - 0.06, 0.08, d - 0.06), m.clone().multiply(M(0, 0.03, 0)), { color: 0xd8e4ea });
      for (let i = 0; i < 7; i++) {
        const fx = -w / 2 + 0.1 + (i / 6) * (w - 0.2);
        const fz = (r() - 0.5) * 0.1;
        const fm = m.clone().multiply(M(fx, 0.13 + r() * 0.03, fz, Math.PI / 2 + (r() - 0.5) * 0.4, 0, Math.PI / 2 + (r() - 0.5) * 0.3));
        silver.add(new THREE.SphereGeometry(0.035, 8, 6).scale(1, 1, 4.2), fm, { color: new THREE.Color().setHSL(0.56, 0.15, 0.55 + r() * 0.15) });
        silver.add(new THREE.ConeGeometry(0.04, 0.07, 4).rotateX(-Math.PI / 2).scale(0.3, 1, 1), fm.clone().multiply(M(0, 0, -0.17)), { color: 0x5a6a74 });
      }
    }
  };

  // --- East quay: the fish trade -----------------------------------------------------------------------------------
  const EQ = { x: 6.4, z: -1.9 };
  fishBox(EQ.x, QUAY_Y, EQ.z, 0.1);
  fishBox(EQ.x + 0.02, QUAY_Y + 0.22, EQ.z - 0.02, 0.16);
  fishBox(EQ.x + 0.04, QUAY_Y + 0.44, EQ.z + 0.01, 0.06, true);
  fishBox(EQ.x + 0.72, QUAY_Y, EQ.z + 0.05, -0.12);
  fishBox(EQ.x + 0.7, QUAY_Y + 0.22, EQ.z + 0.06, -0.05, true);
  fishBox(EQ.x - 0.2, QUAY_Y, EQ.z + 0.62, 0.7);
  // The board leaning on the stack.
  sign('pesca', 0.62, 0.31, M(EQ.x + 0.35, QUAY_Y + 0.3, EQ.z + 0.32, 0.05, -0.32));
  wood.add(new THREE.BoxGeometry(0.66, 0.35, 0.02), M(EQ.x + 0.35, QUAY_Y + 0.3, EQ.z + 0.305, 0.05, -0.32).multiply(M(0, 0, -0.012)), { color: 0x4a3626 });
  // Scales glint on the setts where the fish were sorted.
  for (let i = 0; i < 160; i++) {
    const a = r() * Math.PI * 2;
    const d = Math.sqrt(r()) * 1.2;
    silver.add(new THREE.CircleGeometry(0.012, 5), M(EQ.x + 0.3 + Math.cos(a) * d * 1.3, QUAY_Y + 0.004, EQ.z + 0.5 + Math.sin(a) * d * 0.8, r() * 6, -Math.PI / 2 + (r() - 0.5) * 0.5, (r() - 0.5) * 0.5));
  }
  // A dropped fish nobody has claimed (yet).
  {
    const fm = M(EQ.x + 1.1, QUAY_Y + 0.03, EQ.z + 0.8, 0.9, 0, Math.PI / 2);
    silver.add(new THREE.SphereGeometry(0.035, 8, 6).scale(1, 1, 4.2), fm, { color: 0x8a9aa4 });
    silver.add(new THREE.ConeGeometry(0.04, 0.07, 4).rotateX(-Math.PI / 2).scale(0.3, 1, 1), fm.clone().multiply(M(0, 0, -0.17)), { color: 0x5a6a74 });
  }

  // The hand cart, resting on its legs, a couple of boxes aboard.
  {
    const cx = 8.75;
    const cz = -1.15;
    const tilt = 0.12;
    const cart = M(cx, QUAY_Y + 0.42, cz, -0.5, tilt);
    const blue = 0x2c5a7a;
    wood.add(boxUp(0.9, 0.04, 1.3), cart, { uv: 2, color: 0x8a7860 });
    for (const sx of [-1, 1]) {
      wood.add(boxUp(0.04, 0.22, 1.3).translate((sx * 0.45) / 1, 0, 0), cart, { uv: 2, color: blue });
      // handles running on past the bed
      wood.add(new THREE.BoxGeometry(0.05, 0.05, 0.75).translate(sx * 0.42, 0.02, -1.0), cart, { color: blue });
    }
    wood.add(boxUp(0.9, 0.3, 0.04).translate(0, 0, 0.63), cart, { uv: 2, color: blue });
    for (const sx of [-1, 1]) {
      const hub = cart.clone().multiply(M(sx * 0.52, -0.02, 0.2));
      wood.add(new THREE.CylinderGeometry(0.4, 0.4, 0.05, 18).rotateZ(Math.PI / 2), hub, { color: 0x6a5238 });
      paint.add(new THREE.TorusGeometry(0.4, 0.022, 4, 24).rotateY(Math.PI / 2), hub, { color: 0x2a2420 });
      for (let k = 0; k < 6; k++) paint.add(new THREE.BoxGeometry(0.02, 0.74, 0.03).rotateX((k * Math.PI) / 6), hub.clone().multiply(M(sx * 0.03, 0, 0)), { color: 0x4a3828 });
    }
    // legs at the handle end
    for (const sx of [-1, 1]) wood.add(new THREE.BoxGeometry(0.05, 0.42, 0.05), cart.clone().multiply(M(sx * 0.4, -0.2, -0.55)), { color: blue });
    fishBox(cx + 0.05, QUAY_Y + 0.47, cz + 0.08, -0.45);
    paint.add(new THREE.CylinderGeometry(0.17, 0.14, 0.3, 14), M(cx - 0.18, QUAY_Y + 0.62, cz + 0.3), { color: 0x7a8a8e });
  }

  // An upturned dinghy on trestles, its bottom freshly red.
  {
    const bx = 7.6;
    const bz = -0.35;
    const base = QUAY_Y + 0.6;
    for (const dx of [-0.75, 0.75]) {
      const tm = M(bx + dx, QUAY_Y, bz, 0);
      wood.add(new THREE.BoxGeometry(0.08, 0.06, 1.0).translate(0, 0.57, 0), tm, { color: 0x5a4632 });
      for (const sz of [-1, 1]) for (const lean of [-0.25, 0.25]) wood.add(new THREE.BoxGeometry(0.05, 0.62, 0.05).translate(0, 0.29, 0), tm.clone().multiply(M(lean * 0.4, 0, sz * 0.38, 0, 0, lean)), { color: 0x5a4632 });
    }
    // (the skiff's hull is wound with its front faces inward; mirrored, its painted outside faces out)
    const hull = boatHull();
    hull.scale(-0.6, 0.6, 0.6);
    hull.rotateZ(Math.PI);
    hull.rotateY(Math.PI / 2);
    hull.computeVertexNormals();
    const top = base + 0.25;
    paint.add(hull, M(bx, top, bz), {
      shade: (p, _n, c) => {
        const h = top - p.y;
        if (h < 0.15) c.set(0x8a2a22);
        else if (h > 0.31) c.set(0xd8cfb8);
        else c.set(0x2f6c70);
        // lapped strakes: alternate bands a shade apart, darker at each lap's lower edge
        const band = h * 24;
        c.multiplyScalar(0.84 + 0.1 * (Math.floor(band) % 2) + 0.06 * (band - Math.floor(band)));
      },
    });
  }

  // Lobster pots and floats in a heap by the bollard.
  const pot = (x: number, y: number, z: number, ry: number) => {
    const g = new THREE.CylinderGeometry(0.22, 0.22, 0.5, 10, 1, true, 0, Math.PI);
    g.rotateZ(Math.PI / 2);
    paint.add(g, M(x, y + 0.01, z, ry), { color: 0x5a4a30 });
    wood.add(boxUp(0.5, 0.025, 0.44), M(x, y, z, ry), { color: 0x5a4a30 });
    for (let k = -2; k <= 2; k++) paint.add(new THREE.TorusGeometry(0.22, 0.009, 3, 12, Math.PI), M(x + Math.cos(ry) * k * 0.1, y + 0.01, z - Math.sin(ry) * k * 0.1, ry + Math.PI / 2), { color: 0x9a8a6a });
  };
  pot(5.65, QUAY_Y, -0.55, 0.3);
  pot(5.75, QUAY_Y + 0.23, -0.5, 1.2);
  pot(6.15, QUAY_Y, -0.1, -0.4);
  const float = (x: number, y: number, z: number, col: number, s = 1) => {
    paint.add(new THREE.SphereGeometry(0.11 * s, 12, 8), M(x, y + 0.1 * s, z), { color: col });
    paint.add(new THREE.CylinderGeometry(0.012, 0.012, 0.06, 5), M(x, y + 0.22 * s, z), { color: 0x3a3a3a });
  };
  float(6.55, QUAY_Y, 0.2, 0xe04a1a);
  float(6.75, QUAY_Y, 0.05, 0xf0e6d0);
  float(6.62, QUAY_Y + 0.16, 0.1, 0xe04a1a, 0.9);
  float(5.3, QUAY_Y, 0.25, 0x2a8a5a, 0.8);

  // --- West quay: the net rack, oars, and a rope coil ------------------------------------------------------------
  {
    const nx = -9.45;
    const za = -1.15;
    const zb = 0.45;
    const barY = QUAY_Y + 1.95;
    for (const z of [za, zb]) {
      wood.add(new THREE.CylinderGeometry(0.045, 0.055, barY - QUAY_Y + 0.12, 7), M(nx, (barY + QUAY_Y) / 2 + 0.06, z), { uv: 2, color: 0x6a5a44 });
      for (const s of [-1, 1]) wood.add(new THREE.BoxGeometry(0.05, 0.5, 0.05), M(nx + s * 0.18, QUAY_Y + 0.2, z, 0, 0, s * 0.5), { color: 0x5a4a38 });
    }
    wood.add(new THREE.CylinderGeometry(0.035, 0.035, zb - za + 0.3, 7).rotateX(Math.PI / 2), M(nx, barY, (za + zb) / 2), { color: 0x6a5a44 });
    // The net, hung double over the bar: each side drapes in loose folds to just above the ground.
    // Two nets, each bunched where it hangs over the bar and spreading below into deep folds, the hems uneven.
    for (const [side, z0, z1, drop, col] of [
      [1, za + 0.05, za + 0.95, 1.5, 0x34503f],
      [-1, za + 0.75, zb - 0.02, 1.2, 0x5a4632],
    ] as const) {
      const len = z1 - z0;
      const g = new THREE.PlaneGeometry(len, drop, 22, 14);
      const p = g.attributes.position as THREE.BufferAttribute;
      const uv = g.attributes.uv as THREE.BufferAttribute;
      const hem: number[] = [];
      for (let i = 0; i < p.count; i++) {
        const u = p.getX(i) / len + 0.5;
        const v = 0.5 - p.getY(i) / drop; // 0 at the bar, 1 at the hem
        // gathered at the bar (narrower), spreading toward the hem
        const spread = 0.55 + 0.45 * v;
        const fold = Math.sin(u * Math.PI * 9 + side) * 0.07 * (0.25 + v) + Math.sin(u * Math.PI * 3.1 + 1.3) * 0.05 * v;
        const hang = drop * (0.82 + 0.18 * Math.sin(u * Math.PI * 2.6 + side * 2));
        p.setXYZ(i, side * (0.03 + v * 0.1 + fold), -v * hang, (u - 0.5) * len * spread);
        uv.setXY(i, u * len * 4.2, v * drop * 4.2);
        if (v > 0.999) hem.push(i);
      }
      g.computeVertexNormals();
      net.add(g, M(nx, barY - 0.03, (z0 + z1) / 2), { color: col });
      // cork floats along the hem
      const tmpV = new THREE.Vector3();
      for (let k = 0; k < hem.length; k += 3) {
        tmpV.fromBufferAttribute(p, hem[k]);
        paint.add(new THREE.CylinderGeometry(0.03, 0.03, 0.06, 8).rotateX(Math.PI / 2), M(nx + tmpV.x, barY - 0.03 + tmpV.y + 0.02, (z0 + z1) / 2 + tmpV.z), { color: 0xc89a5a });
      }
    }
    // A heap of net on the ground below.
    net.add(new THREE.SphereGeometry(0.35, 12, 8).scale(1.4, 0.32, 1.1), M(nx + 0.55, QUAY_Y + 0.02, -0.05), { color: 0x3a4a3e });
  }
  // Oars leaning on the hotel wall.
  for (const [x, lean] of [
    [-9.55, 0.1],
    [-9.3, 0.16],
  ] as const) {
    const m = M(x, SIDEWALK_Y + 1.05, HOTEL.z + 0.14, 0.1, -0.12, lean);
    wood.add(new THREE.CylinderGeometry(0.022, 0.022, 2.1, 6), m, { color: 0x9a8060 });
    wood.add(new THREE.BoxGeometry(0.13, 0.55, 0.018), m.clone().multiply(M(0, -0.95, 0)), { color: 0xb84a2a });
  }
  // Rope coils by bollards.
  const coil = (x: number, y: number, z: number, n = 5, s = 1) => {
    for (let k = 0; k < n; k++) paint.add(new THREE.TorusGeometry((0.17 - k * 0.012) * s, 0.02 * s, 5, 16).rotateX(Math.PI / 2), M(x + (r() - 0.5) * 0.02, y + 0.02 + k * 0.032 * s, z), { color: ropeCol });
  };
  coil(4.55, QUAY_Y, 0.25, 4);
  coil(-6.6, QUAY_Y, 0.3, 5, 0.9);

  // Mooring lines: from the bollards down into the water, slack, to moorings out of sight.
  const line = (a: THREE.Vector3, b: THREE.Vector3, sag: number) => paint.add(tubeAlong(catenary(a, b, sag, 18), 0.014, 4), null, { color: ropeCol });
  line(new THREE.Vector3(-1.4, QUAY_Y + 0.45, 0.62), new THREE.Vector3(-0.9, -0.05, 3.6), 0.3);
  line(new THREE.Vector3(8.2, QUAY_Y + 0.45, 0.62), new THREE.Vector3(8.75, 0.02, 2.75), 0.25);
  // ... and a mooring buoy riding at the end of that one.
  paint.add(new THREE.SphereGeometry(0.2, 14, 10), M(8.8, 0.02, 2.85, 0, 0, 0, 1, 0.8, 1), { color: 0xc8361e });
  paint.add(new THREE.TorusGeometry(0.05, 0.012, 4, 10), M(8.8, 0.18, 2.85, 0, 0, Math.PI / 2), { color: 0x2a2420 });

  // --- The pier: its sign, a bucket by the fisherman, barnacles and weed at the waterline -------------------------
  {
    const px = PIER.x1 + 0.08;
    const pz = QUAY_Z + 0.25;
    wood.add(new THREE.BoxGeometry(0.08, 1.25, 0.08), M(px, PIER.deckY + 0.62, pz), { color: 0x5a4a38 });
    wood.add(new THREE.BoxGeometry(0.66, 0.27, 0.03), M(px - 0.2, PIER.deckY + 1.05, pz), { color: 0x2a2420 });
    sign('muelle', 0.62, 0.23, M(px - 0.2, PIER.deckY + 1.05, pz + 0.017), true);
  }
  {
    const bx = PIER.headX0 + 0.75;
    const bz = 7.55;
    paint.add(lathe([[0, 0], [0.11, 0], [0.14, 0.24], [0.15, 0.25], [0.0, 0.25]], 14), M(bx, PIER.deckY, bz), { color: 0x6a7a84 });
    paint.add(new THREE.TorusGeometry(0.13, 0.006, 3, 14, Math.PI), M(bx, PIER.deckY + 0.25, bz, 0.4), { color: 0x333333 });
    // its catch so far: one small fish
    silver.add(new THREE.SphereGeometry(0.03, 8, 6).scale(1, 1, 4), M(bx + 0.02, PIER.deckY + 0.2, bz, 0.6, 0.3, 1.2), { color: 0x9aa6ae });
  }
  // Barnacles crust each pile in a band round the tide line; weed hangs below it.
  {
    const piles: [number, number][] = [];
    for (let z = QUAY_Z + 1.4; z < PIER.z1; z += 1.55) piles.push([PIER.x0 + 0.05, z], [PIER.x1 - 0.05, z]);
    for (const x of [PIER.headX0 + 0.1, PIER.x0 + 0.05, PIER.x1 - 0.05, PIER.headX1 - 0.1]) piles.push([x, PIER.z1 + 0.15], [x, PIER.headZ1 - 0.1]);
    const barnacle = new THREE.ConeGeometry(0.022, 0.022, 6).rotateX(Math.PI / 2);
    for (const [x, z] of piles) {
      for (let i = 0; i < 26; i++) {
        const a = r() * Math.PI * 2;
        const y = -0.32 + r() * 0.48;
        const s = 0.6 + r() * 0.9;
        paint.add(barnacle, M(x + Math.cos(a) * 0.115, y, z + Math.sin(a) * 0.115, Math.PI / 2 - a, 0, 0, s, s, s * 0.7), { color: new THREE.Color().setHSL(0.1, 0.08, 0.52 + r() * 0.2) });
      }
      for (let i = 0; i < 7; i++) {
        const a = r() * Math.PI * 2;
        const h = 0.25 + r() * 0.35;
        const g = new THREE.PlaneGeometry(0.05, h, 1, 3).translate(0, -h / 2, 0);
        paint.add(g, M(x + Math.cos(a) * 0.125, -0.05 + r() * 0.1, z + Math.sin(a) * 0.125, Math.PI / 2 - a, 0, (r() - 0.5) * 0.3), { color: new THREE.Color().setHSL(0.2 + r() * 0.06, 0.45, 0.1 + r() * 0.06) });
      }
      // green slime on the seabed round the foot
      void seabed;
    }
  }

  // --- Signs on the buildings (all invented) ----------------------------------------------------------------------
  // The menu board at the cantina door: an A-frame with a chalkboard each side.
  {
    const ax = CANTINA.x0 + 7.75;
    const az = CURB_Z - 0.55;
    const ry = -0.35;
    for (const s of [1, -1]) {
      const m = M(ax, SIDEWALK_Y + 0.46, az, ry + (s < 0 ? Math.PI : 0), -0.2);
      wood.add(new THREE.BoxGeometry(0.5, 0.92, 0.025), m.clone().multiply(M(0, 0, -0.016)), { color: 0x5a3a22 });
      sign('menu', 0.47, 0.6, m.clone().multiply(M(0, 0.06, 0)));
    }
  }
  // "Rooms" on the hotel's west wall, between the ground-floor windows.
  sign('cuartos', 0.8, 0.3, M(HOTEL.x0 - 0.012, SIDEWALK_Y + 1.6, -7.4, -Math.PI / 2));
  // A ghost advertisement on the hotel's east wall, high above the cantina roof.
  sign('ghost', 3.9, 0.76, M(HOTEL.x1 + 0.012, 10.32, -7.35, Math.PI / 2));
  // The hotel's old painted name, across the top of its west wall.
  sign('hotelWest', 4.3, 0.5, M(HOTEL.x0 - 0.012, 10.3, -7.35, -Math.PI / 2));

  // --- Meshes -------------------------------------------------------------------------------------------------------
  const netTex = netTexture();
  netTex.repeat.set(1, 1);
  const netMat = new THREE.MeshStandardMaterial({ alphaMap: netTex, alphaTest: 0.45, color: 0xffffff, vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });
  const signMat = new THREE.MeshStandardMaterial({ map: atlas.texture, transparent: false, alphaTest: 0.4, roughness: 0.72, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const list: [Batch, THREE.Material, boolean][] = [
    [wood, mats.surface('planks', 0xffffff, { roughness: 0.85 }), true],
    [paint, mats.plain(0xffffff, 0.6), true],
    [net, netMat, true],
    [silver, mats.plain(0xffffff, 0.18, 0.85, { envMapIntensity: 2.0 }), false],
  ];
  for (const [b, m, cast] of list) {
    if (b.empty) continue;
    const mesh = b.mesh(m, cast, true);
    group.add(mesh);
    pickables.push(mesh);
  }

  const gulls = buildGulls(mats);
  group.add(gulls.group);

  return {
    group,
    pickables,
    signs,
    finish() {
      if (signs.empty) return;
      const m = signs.mesh(signMat, false, true);
      group.add(m);
      pickables.push(m);
    },
    update(t: number, dt: number) {
      gulls.update(t, dt);
    },
  };
}

// =====================================================================================================================
// Gulls: perched on posts and roofs, turning their heads in little jerks; two wheel round the lighthouse.

interface Gull {
  pos: THREE.Vector3;
  yaw: number;
  seed: number;
  flying?: { r: number; y: number; speed: number; phase: number };
}

function gullGeometries(): { body: THREE.BufferGeometry; head: THREE.BufferGeometry; wing: THREE.BufferGeometry; legs: THREE.BufferGeometry } {
  const white = 0xf2f0ea;
  const grey = 0x9aa2aa;
  const body = new Batch();
  body.add(new THREE.SphereGeometry(0.1, 12, 8).scale(0.78, 0.74, 1.65), M(0, 0.2, 0.01, 0, -0.12), { color: white });
  body.add(new THREE.SphereGeometry(0.045, 8, 6), M(0, 0.26, 0.15), { color: white });
  // tail: a short wedge, dark-tipped
  body.add(new THREE.BoxGeometry(0.12, 0.025, 0.14), M(0, 0.22, -0.2, 0, -0.25), { color: grey });
  body.add(new THREE.BoxGeometry(0.1, 0.02, 0.04), M(0, 0.2, -0.27, 0, -0.25), { color: 0x1a1a1c });
  const legs = new Batch();
  for (const sx of [-1, 1]) {
    legs.add(new THREE.CylinderGeometry(0.007, 0.007, 0.13, 4), M(sx * 0.035, 0.065, 0.01), { color: 0xd8a088 });
    legs.add(new THREE.ConeGeometry(0.03, 0.05, 3).rotateX(Math.PI / 2).scale(1, 0.2, 1), M(sx * 0.035, 0.004, 0.035), { color: 0xd8a088 });
  }
  const head = new Batch();
  head.add(new THREE.SphereGeometry(0.055, 10, 8), M(0, 0, 0), { color: white });
  head.add(new THREE.ConeGeometry(0.016, 0.075, 5).rotateX(Math.PI / 2), M(0, -0.012, 0.075), { color: 0xe8c030 });
  head.add(new THREE.SphereGeometry(0.006, 4, 3), M(0, -0.02, 0.1), { color: 0xc02a1a });
  for (const sx of [-1, 1]) head.add(new THREE.SphereGeometry(0.009, 5, 4), M(sx * 0.04, 0.012, 0.03), { color: 0x101010 });
  // a folded wing is the same piece as an open one, tucked along the body: built pointing out along +x from its root
  const wing = new Batch();
  const wg = new THREE.PlaneGeometry(0.34, 0.13, 4, 1).translate(0.17, 0, 0);
  const wp = wg.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < wp.count; i++) {
    const x = wp.getX(i);
    // taper toward the tip and sweep back
    wp.setY(i, wp.getY(i) * (1 - x * 1.5) - x * x * 0.5);
  }
  wg.rotateX(-Math.PI / 2);
  wing.add(wg, null, {
    shade: (p, _n, c) => c.set(p.x > 0.27 ? 0x1a1a1c : grey),
  });
  wing.add(new THREE.BoxGeometry(0.3, 0.012, 0.035).translate(0.15, 0.004, 0.045), null, { color: grey });
  return { body: body.geometry(), head: head.geometry(), wing: wing.geometry(), legs: legs.geometry() };
}

function buildGulls(mats: Materials): { group: THREE.Group; update(t: number, dt: number): void } {
  const group = new THREE.Group();
  const r = rng(1313);
  const L = LIGHTHOUSE;
  const perched: Gull[] = [
    { pos: new THREE.Vector3(PIER.headX0 + 0.1, PIER.deckY - 0.08 + 0.59, PIER.headZ1 - 0.1), yaw: 0.8, seed: 1 },
    { pos: new THREE.Vector3(PIER.headX1 - 0.1, PIER.deckY - 0.08 + 0.59, PIER.z1 + 0.15), yaw: -2.2, seed: 2 },
    { pos: new THREE.Vector3(CANTINA.x0 + 4.6, CANTINA.yTop + 1.43, FACADE_Z - 0.12), yaw: 0.3, seed: 3 },
    { pos: new THREE.Vector3(CANTINA.x0 + 3.6, CANTINA.yTop + 1.43, FACADE_Z - 0.14), yaw: -0.4, seed: 7 },
    { pos: new THREE.Vector3(8.2, QUAY_Y + 0.06 + 0.47, 0.6), yaw: 2.6, seed: 4 },
    { pos: new THREE.Vector3(7.75, QUAY_Y + 0.96, -0.35), yaw: 1.4, seed: 5 },
    { pos: new THREE.Vector3(-6.2, HOTEL.top + 0.12, HOTEL.z + 0.2), yaw: 0.1, seed: 6 },
    { pos: new THREE.Vector3(L.x + 0.95, 1.05 + 6.6 + 0.08, L.z - 0.55), yaw: 2.0, seed: 8 },
  ];
  const flying: Gull[] = [
    { pos: new THREE.Vector3(), yaw: 0, seed: 11, flying: { r: 3.4, y: 10.2, speed: 0.33, phase: 0 } },
    { pos: new THREE.Vector3(), yaw: 0, seed: 12, flying: { r: 4.6, y: 9.1, speed: 0.27, phase: 2.4 } },
  ];
  const all = [...perched, ...flying];
  const geo = gullGeometries();
  const mat = mats.plain(0xffffff, 0.6, 0, { side: THREE.DoubleSide });
  const bodyIM = new THREE.InstancedMesh(geo.body, mat, all.length);
  const legIM = new THREE.InstancedMesh(geo.legs, mat, perched.length);
  const headIM = new THREE.InstancedMesh(geo.head, mat, all.length);
  const wingIM = new THREE.InstancedMesh(geo.wing, mat, all.length * 2);
  for (const im of [bodyIM, headIM, wingIM, legIM]) {
    im.castShadow = im !== legIM;
    im.receiveShadow = true;
    im.frustumCulled = false;
    group.add(im);
  }
  for (const im of [bodyIM, headIM, wingIM]) im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const base = new THREE.Matrix4();
  const tmp = new THREE.Matrix4();
  const rot = new THREE.Matrix4();
  const rot2 = new THREE.Matrix4();
  const mirror = new THREE.Matrix4().makeScale(-1, 1, 1);
  const place = (g: Gull, i: number, t: number) => {
    let bob = 0;
    let flap = 0;
    let bank = 0;
    if (g.flying) {
      const f = g.flying;
      const a = t * f.speed + f.phase;
      g.pos.set(L.x + Math.cos(a) * f.r, f.y + Math.sin(t * 0.7 + f.phase) * 0.4, L.z + Math.sin(a) * f.r * 0.8);
      g.yaw = Math.atan2(-Math.sin(a), Math.cos(a) * 0.8) + Math.PI / 2;
      // flap in bursts, glide between
      const burst = Math.max(0, Math.sin(t * 0.6 + f.phase * 3));
      flap = Math.sin(t * 9 + f.phase) * 0.7 * burst + 0.12;
      bank = 0.35;
    } else {
      // little hops of the head; now and then the whole bird shuffles round
      bob = Math.max(0, Math.sin(t * 0.9 + g.seed * 2)) > 0.995 ? 0.01 : 0;
    }
    base.compose(g.pos.clone().setY(g.pos.y + bob), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, g.yaw, g.flying ? bank : 0, 'YXZ')), new THREE.Vector3(1, 1, 1));
    if (g.flying) base.multiply(tmp.makeTranslation(0, -0.2, 0));
    bodyIM.setMatrixAt(i, base);
    // head: a jerky look about (perched), or steady (flying)
    let look = 0;
    if (!g.flying) {
      const step = Math.floor(t * 0.7 + g.seed * 3.1);
      const h = Math.sin(step * 12.9898 + g.seed * 78.233) * 43758.5453;
      look = ((h - Math.floor(h)) - 0.5) * 2.2;
    }
    headIM.setMatrixAt(i, base.clone().multiply(tmp.compose(new THREE.Vector3(0, 0.3, 0.2), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.1, look, 0)), new THREE.Vector3(1, 1, 1))));
    for (const s of [-1, 1]) {
      // the wing is built pointing out along +x; the left one is its mirror image
      const w = base.clone().multiply(g.flying ? tmp.makeTranslation(s * 0.06, 0.25, 0.07) : tmp.makeTranslation(s * 0.072, 0.235, 0.08));
      if (s < 0) w.multiply(mirror);
      // flying: the wing beats about the body's long axis; perched: folded flat against the flank, tip over the tail
      if (g.flying) w.multiply(rot.makeRotationZ(flap));
      else w.multiply(rot.makeRotationY(Math.PI / 2 - 0.03)).multiply(rot2.makeRotationX(1.42));
      wingIM.setMatrixAt(i * 2 + (s > 0 ? 1 : 0), w);
    }
  };
  all.forEach((g, i) => place(g, i, r() * 10));
  perched.forEach((g, i) => {
    base.compose(g.pos, new THREE.Quaternion().setFromEuler(new THREE.Euler(0, g.yaw, 0)), new THREE.Vector3(1, 1, 1));
    legIM.setMatrixAt(i, base);
  });
  return {
    group,
    update(t: number) {
      all.forEach((g, i) => place(g, i, t));
      bodyIM.instanceMatrix.needsUpdate = true;
      headIM.instanceMatrix.needsUpdate = true;
      wingIM.instanceMatrix.needsUpdate = true;
    },
  };
}

