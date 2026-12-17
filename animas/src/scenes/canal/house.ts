import { THREE, Batch, M, Flames, Marigolds, catenary, papelPicado, rng, tubeAlong, flame, type Halos, type Materials, type Rig, type SharedUniforms } from '../../common';
import { HOUSE, LAND, LANDING, LAYER_LANDING, WY, ground, nearLamp } from './layout';

/**
 * The gardener's house on the north island: lime-washed adobe with a red footing band, a pantile roof and a
 * lean-to porch where the family's ofrenda stands, a lit window, and the timber landing at the water.
 */
export interface House {
  group: THREE.Group;
  pickables: THREE.Object3D[];
  /** Where the grandmother sits, where the mooring lines tie, where a figure waits on the landing. */
  spots: { chair: THREE.Vector3; chairRy: number; cleats: THREE.Vector3[]; waiting: THREE.Vector3 };
}

export function buildHouse(mats: Materials, shared: SharedUniforms, rig: Rig, flames: Flames, halos: Halos): House {
  const group = new THREE.Group();
  const pickables: THREE.Object3D[] = [];
  const r = rng(515);
  const walls = new Batch();
  const roof = new Batch();
  const wood = new Batch();
  const paint = new Batch();
  const cloth = new Batch();
  const clay = new Batch();
  const wax = new Batch();
  const glow = new Batch();
  const ironB = new Batch();
  const wire = new Batch();

  const { x: hx, z: hz, w, d, h } = HOUSE;
  const x0 = hx - w / 2;
  const x1 = hx + w / 2;
  const zN = hz - d / 2;
  const zS = hz + d / 2;
  const y0 = LAND + 0.1;
  const T = 0.26;
  const WALL = 0xd2a07c;
  const BAND = 0x8e2c24;

  // Footing: a slab that meets the uneven ground.
  walls.add(new THREE.BoxGeometry(w + 0.2, 0.5, d + 0.2), M(hx, y0 - 0.25, hz), { color: 0x8a7a66, uv: 1.2 });
  // Walls: the south one built round the door and the window.
  const doorX = hx + 0.2;
  const winX = hx + 1.2;
  const seg = (ax: number, bx: number, ya: number, yb: number, z: number, depth = T) => {
    if (bx - ax < 0.01 || yb - ya < 0.01) return;
    walls.add(new THREE.BoxGeometry(bx - ax, yb - ya, depth), M((ax + bx) / 2, y0 + (ya + yb) / 2, z), { color: WALL, uv: 1.1, uvOffset: r() });
  };
  seg(x0, doorX - 0.45, 0, h, zS - T / 2);
  seg(doorX - 0.45, doorX + 0.45, 1.98, h, zS - T / 2);
  seg(doorX + 0.45, winX - 0.38, 0, h, zS - T / 2);
  seg(winX - 0.38, winX + 0.38, 0, 0.95, zS - T / 2);
  seg(winX - 0.38, winX + 0.38, 1.68, h, zS - T / 2);
  seg(winX + 0.38, x1, 0, h, zS - T / 2);
  seg(x0, x1, 0, h, zN + T / 2);
  walls.add(new THREE.BoxGeometry(T, h, d - 2 * T), M(x0 + T / 2, y0 + h / 2, hz), { color: WALL, uv: 1.1 });
  walls.add(new THREE.BoxGeometry(T, h, d - 2 * T), M(x1 - T / 2, y0 + h / 2, hz), { color: WALL, uv: 1.1 });
  // Gables.
  const ridge = 0.95;
  for (const gx of [x0 + T / 2, x1 - T / 2]) {
    const s = new THREE.Shape();
    s.moveTo(-d / 2, 0);
    s.lineTo(d / 2, 0);
    s.lineTo(0, ridge);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: T, bevelEnabled: false }).translate(0, 0, -T / 2).rotateY(Math.PI / 2);
    walls.add(g, M(gx, y0 + h, hz), { color: WALL, uv: 1.1 });
  }
  // The red footing band, proud of the wall (not across the door).
  const band = (ax: number, bx: number, z: number) => paint.add(new THREE.BoxGeometry(bx - ax, 0.45, 0.02), M((ax + bx) / 2, y0 + 0.225, z), { color: BAND });
  band(x0 - 0.01, doorX - 0.45, zS + 0.01);
  band(doorX + 0.45, x1 + 0.01, zS + 0.01);
  band(x0 - 0.01, x1 + 0.01, zN - 0.01);
  for (const [bx, sgn] of [
    [x0, -1],
    [x1, 1],
  ] as const)
    paint.add(new THREE.BoxGeometry(0.02, 0.45, d + 0.02), M(bx + sgn * 0.01, y0 + 0.225, hz), { color: BAND });
  // Window and door: deep reveals, a timber lintel, open shutters, the curtain lit from inside.
  wood.add(new THREE.BoxGeometry(1.0, 0.1, T + 0.06), M(winX, y0 + 1.73, zS - T / 2), { color: 0x4a3626, uv: 3 });
  wood.add(new THREE.BoxGeometry(1.1, 0.1, T + 0.06), M(doorX, y0 + 2.03, zS - T / 2), { color: 0x4a3626, uv: 3 });
  wood.add(new THREE.BoxGeometry(0.86, 0.05, 0.12), M(winX, y0 + 0.95, zS + 0.04), { color: 0x6a5240 });
  glow.add(new THREE.PlaneGeometry(0.76, 0.73), M(winX, y0 + 1.315, zS - T + 0.04), { color: 0xffb070 });
  paint.add(new THREE.BoxGeometry(0.03, 0.73, 0.03), M(winX, y0 + 1.315, zS - T + 0.06), { color: 0x2a4a4a });
  paint.add(new THREE.BoxGeometry(0.76, 0.03, 0.03), M(winX, y0 + 1.33, zS - T + 0.06), { color: 0x2a4a4a });
  for (const s of [-1, 1]) {
    const sh = new THREE.BoxGeometry(0.38, 0.72, 0.03).translate(s * 0.19, 0, 0);
    paint.add(sh, M(winX + s * 0.39, y0 + 1.315, zS + 0.02, s * -1.9), { color: 0x2f7a78 });
  }
  // The door, shut, with plank lines and an iron latch.
  for (let k = 0; k < 5; k++) paint.add(new THREE.BoxGeometry(0.17, 1.95, 0.05), M(doorX - 0.36 + k * 0.18, y0 + 0.975, zS - 0.1), { color: k % 2 ? 0x2f6f74 : 0x2a666a });
  ironB.add(new THREE.BoxGeometry(0.14, 0.03, 0.03), M(doorX + 0.25, y0 + 1.0, zS - 0.06));
  // Roof: two pantile slopes on a ridge, eaves well over the walls; the porch's lean-to below the south eave.
  const over = 0.38;
  const run = d / 2 + over;
  const ang = Math.atan2(ridge, d / 2);
  const len = run / Math.cos(ang);
  for (const s of [1, -1]) {
    roof.add(new THREE.BoxGeometry(w + 0.55, 0.07, len), M(hx, y0 + h + ridge - (run / 2) * Math.tan(ang) + 0.06, hz + (s * run) / 2, 0, s * ang), { uv: 1.6, uvOffset: s });
  }
  roof.add(new THREE.CylinderGeometry(0.09, 0.09, w + 0.6, 10, 1).rotateZ(Math.PI / 2), M(hx, y0 + h + ridge + 0.07, hz), { color: 0xb05a3a });
  // Porch.
  const pz0 = zS - 0.05;
  const pz1 = zS + 1.55;
  const py0 = y0 + h - 0.32;
  const py1 = y0 + 1.98;
  const pAng = Math.atan2(py0 - py1, pz1 - pz0);
  const pLen = (pz1 - pz0 + 0.3) / Math.cos(pAng);
  roof.add(new THREE.BoxGeometry(w + 0.45, 0.06, pLen), M(hx, (py0 + py1) / 2 + 0.07, (pz0 + pz1 + 0.3) / 2, 0, pAng), { uv: 1.6, uvOffset: 0.3 });
  wood.add(new THREE.BoxGeometry(w + 0.4, 0.14, 0.14), M(hx, py1 - 0.05, pz1), { color: 0x4a3626, uv: 3 });
  const posts = [x0 + 0.15, hx - 0.45, doorX + 0.75, x1 - 0.15];
  for (const px of posts) {
    wood.add(new THREE.BoxGeometry(0.13, py1 - y0, 0.13), M(px, (y0 + py1) / 2 - 0.04, pz1), { color: 0x5a4430, uv: 3 });
    wood.add(new THREE.BoxGeometry(0.5, 0.1, 0.12), M(px, py1 - 0.17, pz1), { color: 0x4a3626, uv: 3 });
    clay.add(new THREE.CylinderGeometry(0.12, 0.1, 0.06, 10), M(px, y0 + 0.03, pz1), { color: 0x8a8070 });
  }
  walls.add(new THREE.BoxGeometry(w + 0.2, 0.1, pz1 - zS + 0.25), M(hx, y0 - 0.05, (zS + pz1) / 2 + 0.1), { color: 0x9a8a76, uv: 1.4 });
  // Paper flags along the porch.
  const flags = papelPicado(
    [
      [new THREE.Vector3(x0 + 0.15, py1 - 0.12, pz1 + 0.08), new THREE.Vector3(hx - 0.45, py1 - 0.12, pz1 + 0.08), 0.12],
      [new THREE.Vector3(hx - 0.45, py1 - 0.12, pz1 + 0.08), new THREE.Vector3(doorX + 0.75, py1 - 0.12, pz1 + 0.08), 0.1],
      [new THREE.Vector3(doorX + 0.75, py1 - 0.12, pz1 + 0.08), new THREE.Vector3(x1 - 0.15, py1 - 0.12, pz1 + 0.08), 0.12],
    ],
    shared,
    wire,
    rng(31),
  );
  group.add(flags);

  // --- The ofrenda: two cloth-draped tiers against the wall, an arch of marigolds, candles, photographs. ------
  const ox = hx - 1.05;
  const oz = zS + 0.38;
  const marigolds = new Marigolds();
  {
    const tw = 1.15;
    const td = 0.55;
    const ty = y0 + 0.72;
    wood.add(new THREE.BoxGeometry(tw, 0.05, td), M(ox, ty, oz), { color: 0x6a4a30 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) wood.add(new THREE.BoxGeometry(0.05, 0.72, 0.05), M(ox + sx * (tw / 2 - 0.05), y0 + 0.36, oz + sz * (td / 2 - 0.05)), { color: 0x5a3a24 });
    // Cloth: white with a hot-pink hem, hanging down the front.
    cloth.add(new THREE.BoxGeometry(tw + 0.04, 0.012, td + 0.04), M(ox, ty + 0.03, oz), { color: 0xf2ece0 });
    cloth.add(new THREE.BoxGeometry(tw + 0.04, 0.32, 0.01), M(ox, ty - 0.13, oz + td / 2 + 0.02), { color: 0xf2ece0 });
    cloth.add(new THREE.BoxGeometry(tw + 0.04, 0.06, 0.012), M(ox, ty - 0.3, oz + td / 2 + 0.025), { color: 0xe0287a });
    // Upper tier.
    cloth.add(new THREE.BoxGeometry(tw * 0.8, 0.28, 0.24), M(ox, ty + 0.17, oz - 0.13), { color: 0xe8287a });
    cloth.add(new THREE.BoxGeometry(tw * 0.55, 0.2, 0.16), M(ox, ty + 0.41, oz - 0.17), { color: 0x7a2aa0 });
    // Photographs in small frames.
    for (const [px, py, pzz, pw] of [
      [-0.28, ty + 0.4, oz - 0.03, 0.15],
      [0.0, ty + 0.58, oz - 0.1, 0.16],
      [0.28, ty + 0.4, oz - 0.03, 0.14],
    ] as const) {
      paint.add(new THREE.BoxGeometry(pw, pw * 1.3, 0.02), M(ox + px, py, pzz, 0, -0.15), { color: 0x2a1a10 });
      paint.add(new THREE.PlaneGeometry(pw * 0.72, pw * 1.0), M(ox + px, py, pzz + 0.012, 0, -0.15), { color: r() < 0.5 ? 0x8a7a60 : 0x6a5a48 });
    }
    // Bread, sugar skulls, a jug and a glass of water, fruit.
    for (const px of [-0.42, 0.42]) {
      clay.add(new THREE.SphereGeometry(0.07, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.75, 1), M(ox + px, ty + 0.035, oz + 0.12), { color: 0xa86a30 });
    }
    for (const px of [-0.18, 0.0, 0.18]) {
      cloth.add(new THREE.SphereGeometry(0.045, 12, 10).scale(1, 0.9, 1.05), M(ox + px, ty + 0.075, oz + 0.16), { color: 0xf6f0e6 });
      for (const sx of [-1, 1]) paint.add(new THREE.SphereGeometry(0.012, 6, 4), M(ox + px + sx * 0.016, ty + 0.085, oz + 0.2), { color: sx < 0 ? 0x1aa0c8 : 0xe0287a });
    }
    clay.add(new THREE.LatheGeometry([new THREE.Vector2(0, 0), new THREE.Vector2(0.05, 0.01), new THREE.Vector2(0.07, 0.07), new THREE.Vector2(0.04, 0.15), new THREE.Vector2(0.045, 0.18), new THREE.Vector2(0, 0.18)], 12), M(ox + 0.5, ty + 0.03, oz - 0.12), { color: 0x9a4a2a });
    for (const [px, pz, c] of [
      [0.32, 0.2, 0xff8a00],
      [0.38, 0.12, 0xffd200],
      [-0.33, 0.21, 0xd0302a],
    ] as const)
      clay.add(new THREE.SphereGeometry(0.03, 8, 6), M(ox + px, ty + 0.06, oz + pz), { color: c });
    // Candles: tall and short, on the table front and the tiers.
    const candles: [number, number, number, number][] = [
      [-0.5, ty + 0.03, oz + 0.2, 0.2],
      [-0.3, ty + 0.03, oz + 0.22, 0.13],
      [0.27, ty + 0.03, oz + 0.22, 0.16],
      [0.5, ty + 0.03, oz + 0.18, 0.22],
      [-0.38, ty + 0.31, oz - 0.06, 0.12],
      [0.36, ty + 0.31, oz - 0.06, 0.12],
      [0.0, ty + 0.51, oz - 0.12, 0.1],
    ];
    for (const [px, py, pzz, ch] of candles) {
      wax.add(new THREE.CylinderGeometry(0.022, 0.024, ch, 10).translate(0, ch / 2, 0), M(ox + px, py, pzz), { color: 0xf0e2c0 });
      flames.add(new THREE.Vector3(ox + px, py + ch + 0.005, pzz), 0.85);
    }
    // An arch of marigolds over the altar.
    for (let k = 0; k <= 22; k++) {
      const a = (k / 22) * Math.PI;
      const ax = ox + Math.cos(a) * (tw / 2 + 0.02);
      const ay = ty + 0.05 + Math.sin(a) * 0.95;
      marigolds.add(new THREE.Vector3(ax, ay, oz + 0.02), 0.8);
      if (k % 2) marigolds.add(new THREE.Vector3(ax + (r() - 0.5) * 0.05, ay + 0.04, oz + 0.07), 0.6);
    }
    wire.add(tubeAlong(Array.from({ length: 17 }, (_, k) => new THREE.Vector3(ox + Math.cos((k / 16) * Math.PI) * (tw / 2 + 0.02), ty + 0.05 + Math.sin((k / 16) * Math.PI) * 0.95, oz + 0.02)), 0.012, 4));
    // Pots of marigolds on the floor either side, and a path of petals toward the water.
    for (const sx of [-1, 1]) {
      clay.add(new THREE.CylinderGeometry(0.13, 0.09, 0.22, 12).translate(0, 0.11, 0), M(ox + sx * 0.75, y0, oz + 0.1), { color: 0x9a4a2a });
      for (let k = 0; k < 7; k++) marigolds.add(new THREE.Vector3(ox + sx * 0.75 + (r() - 0.5) * 0.18, y0 + 0.26 + r() * 0.1, oz + 0.1 + (r() - 0.5) * 0.18), 0.9);
    }
    rig.point('ofrenda', new THREE.Vector3(ox, ty + 0.45, oz + 0.35), 0xff9038, 3.2, 1.2, { flicker: flame(1.7), distance: 7 });
    halos.add(new THREE.Vector3(ox, ty + 0.3, oz + 0.2), [1.0, 0.55, 0.22], 0.35, 1.3, flame(1.7));
  }
  // The window's light spills onto the porch.
  rig.point('window', new THREE.Vector3(winX, y0 + 1.3, zS + 0.35), 0xffa860, 2.4, 1.0, { distance: 6 });
  halos.add(new THREE.Vector3(winX, y0 + 1.3, zS + 0.05), [1.0, 0.62, 0.32], 0.22, 1.2);

  // The grandmother's chair, by the altar.
  const chair = new THREE.Vector3(hx - 2.0, y0, zS + 0.95);
  const chairRy = 0.85;
  {
    const cw = 0.42;
    const m = (lx: number, ly: number, lz: number) => {
      const v = new THREE.Vector3(lx, ly, lz).applyAxisAngle(new THREE.Vector3(0, 1, 0), chairRy);
      return v.add(chair);
    };
    const seat = m(0, 0.44, 0);
    paint.add(new THREE.BoxGeometry(cw, 0.04, cw), M(seat.x, seat.y, seat.z, chairRy), { color: 0x2a6a9a });
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        const p = m(sx * (cw / 2 - 0.03), 0.22, sz * (cw / 2 - 0.03));
        paint.add(new THREE.BoxGeometry(0.035, 0.44, 0.035), M(p.x, p.y, p.z, chairRy), { color: 0x2a6a9a });
      }
    for (const sx of [-1, 1]) {
      const p = m(sx * (cw / 2 - 0.03), 0.72, -cw / 2 + 0.02);
      paint.add(new THREE.BoxGeometry(0.035, 0.56, 0.035), M(p.x, p.y, p.z, chairRy), { color: 0x2a6a9a });
    }
    for (const yy of [0.68, 0.86]) {
      const p = m(0, yy, -cw / 2 + 0.02);
      paint.add(new THREE.BoxGeometry(cw, 0.07, 0.025), M(p.x, p.y, p.z, chairRy), { color: 0xe0b020 });
    }
  }

  // Firewood and pots along the west wall.
  for (let k = 0; k < 18; k++) {
    const row = Math.floor(k / 6);
    wood.add(new THREE.CylinderGeometry(0.05, 0.05, 0.7, 6).rotateX(Math.PI / 2), M(x0 - 0.25, y0 + 0.05 + row * 0.095, hz - 0.6 + (k % 6) * 0.11 + (row % 2) * 0.05, (r() - 0.5) * 0.1), { color: r() < 0.5 ? 0x6a5038 : 0x7a6044 });
  }
  for (let k = 0; k < 3; k++) clay.add(new THREE.LatheGeometry([new THREE.Vector2(0, 0), new THREE.Vector2(0.12, 0.02), new THREE.Vector2(0.17, 0.18), new THREE.Vector2(0.1, 0.36), new THREE.Vector2(0.12, 0.4), new THREE.Vector2(0, 0.4)], 12), M(x0 - 0.3, y0 - 0.05, hz + 0.5 + k * 0.38), { color: 0x9a5030 });

  // Stepping stones from the porch to the landing.
  for (let k = 0; k < 4; k++) {
    const z = pz1 + 0.25 + k * 0.22;
    const x = doorX + (r() - 0.5) * 0.15;
    walls.add(new THREE.CylinderGeometry(0.17, 0.19, 0.06, 9), M(x, ground(x, z) + 0.01, z, r() * 3), { color: 0x8a8278, uv: 2 });
  }

  // --- The landing: a plank deck on posts, a step down to the boats, bollards, and a lantern. --------------------
  const { x0: lx0, x1: lx1, zLand, zOut, y: ly } = LANDING;
  for (let x = lx0 + 0.11; x < lx1; x += 0.2) wood.add(new THREE.BoxGeometry(0.19, 0.05, zOut - zLand), M(x, ly, (zLand + zOut) / 2, 0, 0, (r() - 0.5) * 0.02), { color: r() < 0.5 ? 0x8a7458 : 0x7a6650, uv: 2.5, uvOffset: r() });
  for (const z of [zLand + 0.1, (zLand + zOut) / 2, zOut - 0.08]) wood.add(new THREE.BoxGeometry(lx1 - lx0 + 0.1, 0.12, 0.1), M((lx0 + lx1) / 2, ly - 0.09, z), { color: 0x4a3a2a, uv: 3 });
  for (const x of [lx0 + 0.05, (lx0 + lx1) / 2, lx1 - 0.05])
    for (const z of [zOut - 0.05, (zLand + zOut) / 2 + 0.2]) {
      const bot = -0.75;
      wood.add(new THREE.CylinderGeometry(0.07, 0.075, ly - bot, 8), M(x, (ly + bot) / 2, z), { color: 0x3a2e22, uv: 3 });
    }
  // A lower step along the water edge.
  wood.add(new THREE.BoxGeometry(1.7, 0.05, 0.32), M((lx0 + lx1) / 2 - 0.2, ly - 0.24, zOut + 0.12), { color: 0x7a6650, uv: 2.5 });
  for (const x of [(lx0 + lx1) / 2 - 0.95, (lx0 + lx1) / 2 + 0.55]) wood.add(new THREE.BoxGeometry(0.06, 0.24, 0.3), M(x, ly - 0.14, zOut + 0.12), { color: 0x4a3a2a });
  const cleats = [new THREE.Vector3(lx0 + 0.35, ly + 0.2, zOut - 0.06), new THREE.Vector3(lx1 - 0.55, ly + 0.2, zOut - 0.06)];
  for (const c of cleats) wood.add(new THREE.CylinderGeometry(0.06, 0.07, 0.42, 8), M(c.x, ly + 0.05, c.z), { color: 0x3a2e22 });
  // The lantern on its post at the end of the landing.
  const lp = new THREE.Vector3(lx1 - 0.12, ly, zOut + 0.08);
  wood.add(new THREE.BoxGeometry(0.1, 2.0, 0.1), M(lp.x, ly + 1.0, lp.z), { color: 0x3a2e22, uv: 3 });
  wood.add(new THREE.BoxGeometry(0.06, 0.06, 0.55), M(lp.x, ly + 1.92, lp.z + 0.22), { color: 0x3a2e22 });
  const lantern = new THREE.Vector3(lp.x, ly + 1.66, lp.z + 0.42);
  ironB.add(new THREE.ConeGeometry(0.11, 0.1, 4).rotateY(Math.PI / 4), M(lantern.x, lantern.y + 0.17, lantern.z));
  ironB.add(new THREE.BoxGeometry(0.14, 0.02, 0.14), M(lantern.x, lantern.y - 0.11, lantern.z));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) ironB.add(new THREE.BoxGeometry(0.012, 0.22, 0.012), M(lantern.x + sx * 0.065, lantern.y, lantern.z + sz * 0.065));
  ironB.add(new THREE.CylinderGeometry(0.006, 0.006, 0.18, 4), M(lantern.x, lantern.y + 0.3, lantern.z));
  glow.add(new THREE.CylinderGeometry(0.04, 0.045, 0.12, 8), M(lantern.x, lantern.y - 0.02, lantern.z), { color: 0xffc080 });
  const glass = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.2, 0.125), new THREE.MeshPhysicalMaterial({ color: 0xffe0b0, roughness: 0.1, transmission: 0, transparent: true, opacity: 0.25, emissive: 0xffa050, emissiveIntensity: 1.6 }));
  glass.position.copy(lantern);
  group.add(glass);
  const landingLight = rig.point('landing', lantern.clone().add(new THREE.Vector3(0, -0.03, 0)), 0xffa858, 6.5, 1.1, { shadow: true, mapSize: 512, flicker: flame(2.9) });
  landingLight.shadow.camera.layers.set(LAYER_LANDING);
  landingLight.shadow.camera.far = 9;
  halos.add(lantern.clone(), [1.0, 0.62, 0.3], 0.5, 1.6, flame(2.9));
  // A small upturned canoe on the bank, and a bundle of poles.
  wood.add(new THREE.CylinderGeometry(0.03, 0.03, 3.2, 6).rotateZ(Math.PI / 2 - 0.05), M(lx0 - 0.9, ground(lx0 - 0.9, zLand + 0.2) + 0.08, zLand + 0.2, 0.2), { color: 0x8a7a5a });
  wood.add(new THREE.CylinderGeometry(0.03, 0.03, 3.0, 6).rotateZ(Math.PI / 2 - 0.04), M(lx0 - 0.85, ground(lx0 - 0.85, zLand + 0.3) + 0.14, zLand + 0.28, 0.24), { color: 0x7a6a4a });

  // --- Meshes. ---------------------------------------------------------------------------------------------------------
  const list: [Batch, THREE.Material, boolean][] = [
    [walls, mats.surface('plaster', 0xffffff, { roughness: 0.95 }), true],
    [roof, mats.surface('pantiles', 0xb4644a, { roughness: 0.8 }), true],
    [wood, mats.surface('planks', 0xffffff, { roughness: 0.85 }), true],
    [paint, mats.plain(0xffffff, 0.6), true],
    [cloth, mats.plain(0xffffff, 0.85), true],
    [clay, mats.plain(0xffffff, 0.75), true],
    [wax, mats.plain(0xffffff, 0.45, 0, { emissive: 0xff9a40, emissiveIntensity: 0.12 }), false],
    [ironB, mats.iron, true],
    [wire, mats.plain(0x2a2a2a, 0.6), false],
  ];
  for (const [b, m, cast] of list) {
    if (b.empty) continue;
    const mesh = b.mesh(m, cast, true);
    group.add(mesh);
    pickables.push(mesh);
  }
  group.add(glow.mesh(mats.glow(0xffb070, 3.2), false, false));
  group.add(marigolds.build());
  nearLamp(group, LAYER_LANDING);
  void WY;
  void catenary;
  return { group, pickables, spots: { chair, chairRy, cleats, waiting: new THREE.Vector3(lx0 + 0.6, ly + 0.025, (zLand + zOut) / 2 - 0.1) } };
}
