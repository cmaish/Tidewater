import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { Batch, M, boxUp, catenary, lathe, smooth, tubeAlong } from '../kit';
import type { Materials } from '../materials';
import { rng } from '../textures';
import { atlasUV, type SignAtlas } from '../scenes/puerto/art';
import { weathered } from '../scenes/puerto/weather';
import { wetShade } from './ground';
import { HALF, PIER, QUAY_Y, QUAY_Z, SEA_Y, SIDEWALK_Y, seabed } from './layout';
import { LAMP, flame, type Lights } from './lights';
import type { Water } from './water';

export interface Harbour {
  group: THREE.Group;
  pickables: THREE.Object3D[];
  spots: Record<string, THREE.Vector3>;
  update(t: number, dt: number): void;
}

/** Old timber: grey and silvered on top, dark and green at the waterline. */
function timberShade(p: THREE.Vector3, n: THREE.Vector3, c: THREE.Color): void {
  wetShade(p, n, c);
  if (n.y > 0.7) c.multiplyScalar(1.12);
}

/** A cast-iron deco street lamp with a frosted globe; the globe's centre is at `globe`. */
export function lampPost(iron: Batch, glow: Batch, base: THREE.Vector3, height: number): void {
  const prof: [number, number][] = [
    [0.0, 0],
    [0.17, 0],
    [0.17, 0.07],
    [0.13, 0.11],
    [0.11, 0.3],
    [0.085, 0.36],
    [0.075, 0.5],
    [0.0, 0.5],
  ];
  iron.add(lathe(prof, 16), M(base.x, base.y, base.z));
  // Fluted shaft.
  iron.add(new THREE.CylinderGeometry(0.045, 0.06, height - 0.8, 10), M(base.x, base.y + 0.5 + (height - 0.8) / 2, base.z));
  for (const y of [0.55, height - 0.32]) iron.add(new THREE.TorusGeometry(0.06, 0.018, 6, 14).rotateX(Math.PI / 2), M(base.x, base.y + y, base.z));
  const cup: [number, number][] = [
    [0.0, 0],
    [0.05, 0],
    [0.1, 0.08],
    [0.13, 0.15],
    [0.12, 0.17],
    [0.0, 0.17],
  ];
  iron.add(lathe(cup, 14), M(base.x, base.y + height - 0.3, base.z));
  glow.add(new THREE.SphereGeometry(0.19, 20, 14), M(base.x, base.y + height, base.z));
  const cap: [number, number][] = [
    [0.0, 0.0],
    [0.09, 0.0],
    [0.07, 0.05],
    [0.03, 0.1],
    [0.025, 0.18],
    [0.0, 0.2],
  ];
  iron.add(lathe(cap, 12), M(base.x, base.y + height + 0.17, base.z));
}

export function buildHarbour(mats: Materials, lights: Lights, water: Water, signs?: SignAtlas): Harbour {
  const group = new THREE.Group();
  const pickables: THREE.Object3D[] = [];
  const spots: Record<string, THREE.Vector3> = {};
  const r = rng(55);
  const timber = new Batch();
  const deck = new Batch();
  const iron = new Batch();
  const glow = new Batch();
  const rope = new Batch();
  const crates = new Batch();
  const paint = new Batch();
  const { x0, x1, z1, headX0, headX1, headZ1, deckY } = PIER;

  // --- The pier --------------------------------------------------------------------------------------------------
  // Deck boards across the pier, each slightly different: tint, height, a little twist; gaps between.
  const board = 0.19;
  for (let z = QUAY_Z + 0.05; z < z1 - 0.01; z += board + 0.025) {
    const len = x1 - x0 + 0.1;
    deck.add(new RoundedBoxGeometry(len, 0.07, board, 1, 0.015), M((x0 + x1) / 2 + (r() - 0.5) * 0.04, deckY - 0.035 + (r() - 0.5) * 0.012, z + board / 2, (r() - 0.5) * 0.012, 0, (r() - 0.5) * 0.01), {
      uv: 1.4,
      swapTop: true,
      uvOffset: r() * 10,
      color: new THREE.Color().setHSL(0.08, 0.08 + r() * 0.1, 0.44 + r() * 0.2),
    });
  }
  // The T-head, boards in two staggered runs.
  for (let z = z1; z < headZ1 - 0.01; z += board + 0.025) {
    const split = (headX0 + headX1) / 2 + (r() - 0.5) * 1.6;
    for (const [a, b] of [
      [headX0, split],
      [split, headX1],
    ]) {
      deck.add(new RoundedBoxGeometry(b - a - 0.02, 0.07, board, 1, 0.015), M((a + b) / 2, deckY - 0.035 + (r() - 0.5) * 0.012, z + board / 2, (r() - 0.5) * 0.01), {
        uv: 1.4,
        swapTop: true,
        uvOffset: r() * 10,
        color: new THREE.Color().setHSL(0.08, 0.08 + r() * 0.1, 0.44 + r() * 0.2),
      });
    }
  }
  // Joists along the pier and across the head.
  for (const x of [x0 + 0.12, (x0 + x1) / 2, x1 - 0.12]) timber.add(new THREE.BoxGeometry(0.12, 0.16, z1 - QUAY_Z), M(x, deckY - 0.15, (QUAY_Z + z1) / 2), { uv: 1.2, shade: timberShade });
  for (const z of [z1 + 0.1, (z1 + headZ1) / 2, headZ1 - 0.1]) timber.add(new THREE.BoxGeometry(headX1 - headX0, 0.16, 0.12), M((headX0 + headX1) / 2, deckY - 0.15, z), { uv: 1.2, shade: timberShade });
  // Piles, caps and bracing.
  const piles: [number, number][] = [];
  for (let z = QUAY_Z + 1.4; z < z1; z += 1.55) piles.push([x0 + 0.05, z], [x1 - 0.05, z]);
  for (const x of [headX0 + 0.1, x0 + 0.05, x1 - 0.05, headX1 - 0.1]) piles.push([x, z1 + 0.15], [x, headZ1 - 0.1]);
  for (const [x, z] of piles) {
    const bottom = seabed(x, z) - 0.3;
    const poke = (x === headX0 + 0.1 || x === headX1 - 0.1) && z > z1 ? 0.55 : 0;
    const top = deckY - 0.08 + poke;
    const g = new THREE.CylinderGeometry(0.1 + r() * 0.02, 0.12, top - bottom, 9);
    timber.add(g, M(x, (top + bottom) / 2, z, r() * 6, (r() - 0.5) * 0.03, (r() - 0.5) * 0.03), { uv: 1.1, shade: timberShade, uvOffset: r() * 5 });
    if (poke) timber.add(new THREE.CylinderGeometry(0.115, 0.12, 0.04, 9), M(x, top + 0.02, z), { color: 0x555555 });
  }
  for (let z = QUAY_Z + 1.4; z < z1; z += 1.55) {
    timber.add(new THREE.BoxGeometry(x1 - x0 + 0.3, 0.14, 0.14), M((x0 + x1) / 2, deckY - 0.3, z), { uv: 1.2, shade: timberShade });
    // X-bracing between the pair, under the deck.
    const span = x1 - x0 - 0.1;
    const drop = 1.1;
    const len = Math.hypot(span, drop);
    const ang = Math.atan2(drop, span);
    for (const s of [-1, 1]) timber.add(new THREE.BoxGeometry(len, 0.1, 0.05), M((x0 + x1) / 2, deckY - 0.35 - drop / 2, z + 0.1 * s, 0, 0, s * ang), { uv: 1.2, shade: timberShade });
  }
  // Rope rail on the head posts, a ladder down to the water, fenders.
  const rail = (a: THREE.Vector3, b: THREE.Vector3, sag: number) => rope.add(tubeAlong(catenary(a, b, sag, 14), 0.018, 5));
  rail(new THREE.Vector3(headX0 + 0.1, deckY + 0.4, headZ1 - 0.1), new THREE.Vector3(x0 + 0.05, deckY + 0.0, headZ1 - 0.1), 0.15);
  rail(new THREE.Vector3(x1 - 0.05, deckY + 0.0, headZ1 - 0.1), new THREE.Vector3(headX1 - 0.1, deckY + 0.4, headZ1 - 0.1), 0.15);
  for (let y = -0.5; y < deckY; y += 0.26) iron.add(new THREE.CylinderGeometry(0.014, 0.014, 0.36, 5).rotateZ(Math.PI / 2), M(headX0 + 0.45, y, z1 - 0.05));
  for (const x of [headX0 + 0.27, headX0 + 0.63]) iron.add(new THREE.CylinderGeometry(0.018, 0.018, deckY + 1.1, 5), M(x, (deckY - 0.7) / 2 + 0.35, z1 - 0.05));
  for (const z of [3.2, 5.0]) {
    // Rope fenders hanging on the boat side.
    rope.add(new THREE.CapsuleGeometry(0.1, 0.32, 4, 8), M(x0 - 0.1, 0.35, z), { color: 0x8a7a5a });
    rope.add(new THREE.CylinderGeometry(0.008, 0.008, 0.5, 3), M(x0 - 0.08, 0.75, z));
  }
  // Bollards on the head and along the quay.
  const bollard = (x: number, y: number, z: number, s = 1) => {
    const prof: [number, number][] = [
      [0, 0],
      [0.14 * s, 0],
      [0.11 * s, 0.05 * s],
      [0.09 * s, 0.22 * s],
      [0.13 * s, 0.3 * s],
      [0.12 * s, 0.34 * s],
      [0, 0.36 * s],
    ];
    iron.add(lathe(prof, 14), M(x, y, z));
  };
  bollard(0.2, deckY, headZ1 - 0.25, 0.8);
  bollard(3.9, deckY, z1 + 0.25, 0.8);
  for (const x of [-8.6, -6.2, -1.4, 4.9, 8.2]) bollard(x, QUAY_Y + 0.06, QUAY_Z - 0.4, 1.3);
  spots.boatBollard = new THREE.Vector3(x0 - 0.05, deckY, 2.3);
  bollard(x0 + 0.2, deckY, 2.3, 0.7);
  bollard(x0 + 0.2, deckY, 6.2, 0.7);

  // Pier lamp, life ring, lobster pots, rope coils.
  lampPost(iron, glow, new THREE.Vector3(LAMP.pier.x, deckY, LAMP.pier.z), LAMP.pier.y - deckY);
  paint.add(new THREE.TorusGeometry(0.24, 0.055, 8, 24), M(x1 - 0.06, deckY + 0.55, z1 - 0.6, Math.PI / 2), {
    shade: (p, _n, c) => {
      const a = Math.atan2(p.y - (deckY + 0.55), p.z - (z1 - 0.6));
      c.set(Math.floor(((a + Math.PI) / (Math.PI * 2)) * 8) % 2 ? 0xd8d0c0 : 0xb5262b);
    },
  });
  timber.add(new THREE.BoxGeometry(0.08, 1.0, 0.08), M(x1 - 0.02, deckY + 0.5, z1 - 0.6), { uv: 1.2 });
  const pot = (x: number, y: number, z: number, ry: number) => {
    const g = new THREE.CylinderGeometry(0.22, 0.22, 0.5, 10, 1, false, 0, Math.PI);
    g.rotateZ(Math.PI / 2);
    crates.add(g, M(x, y + 0.01, z, ry), { color: 0x6a5a40 });
    crates.add(boxUp(0.5, 0.02, 0.44), M(x, y, z, ry), { color: 0x5a4a30 });
    for (let k = -2; k <= 2; k++) rope.add(new THREE.TorusGeometry(0.22, 0.008, 3, 12, Math.PI), M(x + Math.cos(ry) * k * 0.1, y + 0.01, z - Math.sin(ry) * k * 0.1, ry + Math.PI / 2), { color: 0x9a8a6a });
  };
  pot(3.6, deckY, 8.0, 0.2);
  pot(3.3, deckY + 0.25, 7.9, -0.3);
  pot(3.85, deckY, 7.55, 1.4);
  const coil = (x: number, y: number, z: number, n = 5) => {
    for (let k = 0; k < n; k++) rope.add(new THREE.TorusGeometry(0.18 - k * 0.012, 0.022, 5, 18).rotateX(Math.PI / 2), M(x, y + 0.022 + k * 0.035, z), { color: 0xa08c66 });
  };
  coil(-0.1, deckY, 8.0);
  coil(-7.4, QUAY_Y, -0.2, 6);

  // Crates and barrels by the hotel corner, a cart of fish boxes.
  const crate = (x: number, y: number, z: number, ry: number, s = 0.5) => {
    crates.add(new RoundedBoxGeometry(s, s * 0.8, s * 0.7, 1, 0.01), M(x, y + s * 0.4, z, ry), { uv: 2.0, color: new THREE.Color().setHSL(0.08, 0.3, 0.38 + r() * 0.15) });
    for (const dy of [-0.2, 0.2]) crates.add(new THREE.BoxGeometry(s + 0.01, 0.04, s * 0.7 + 0.01), M(x, y + s * 0.4 + dy * s, z, ry), { color: 0x4a3a28 });
  };
  crate(-9.3, QUAY_Y, -2.4, 0.1);
  crate(-9.25, QUAY_Y + 0.4, -2.35, -0.15);
  crate(-8.7, QUAY_Y, -2.6, 0.5);
  crate(3.2, deckY, 8.2, 0.3, 0.42);
  const barrel = (x: number, y: number, z: number, lying = false) => {
    const prof: [number, number][] = [];
    for (let i = 0; i <= 8; i++) {
      const t = i / 8;
      prof.push([0.24 + Math.sin(t * Math.PI) * 0.05, t * 0.72]);
    }
    const g = lathe([[0, 0], ...prof, [0, 0.72]], 16);
    if (lying) g.rotateZ(Math.PI / 2).translate(0.36, 0.26, 0);
    crates.add(g, M(x, y, z, r() * 6), { uv: 2, color: 0x6a4a30 });
    for (const h of [0.12, 0.6]) {
      const hoop = new THREE.TorusGeometry(0.265, 0.012, 4, 18).rotateX(Math.PI / 2).translate(0, h, 0);
      if (lying) hoop.rotateZ(Math.PI / 2).translate(0.36, 0.26, 0);
      iron.add(hoop, M(x, y, z));
    }
  };
  barrel(-8.0, QUAY_Y, -2.1);
  barrel(-7.45, QUAY_Y, -2.4);
  barrel(-8.2, QUAY_Y, -1.4, true);
  spots.catBarrel = new THREE.Vector3(-7.45, QUAY_Y + 0.72, -2.4);

  // Street lamps on the quay and in the plaza.
  lampPost(iron, glow, new THREE.Vector3(LAMP.quay.x, QUAY_Y, LAMP.quay.z), LAMP.quay.y - QUAY_Y);
  lampPost(iron, glow, new THREE.Vector3(LAMP.plaza.x, SIDEWALK_Y, LAMP.plaza.z), LAMP.plaza.y - SIDEWALK_Y);
  spots.smoker = new THREE.Vector3(LAMP.quay.x + 0.27, QUAY_Y, LAMP.quay.z + 0.05);
  spots.fisher = new THREE.Vector3(headX0 + 0.05, deckY, (z1 + headZ1) / 2);

  // --- The boat ----------------------------------------------------------------------------------------------------
  const boat = new THREE.Group();
  const hull = boatHull();
  // The hull's triangles face inward, so the painted outside is drawn from their backs and the planked inside
  // from their fronts.
  const outside = new THREE.Mesh(
    hull,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, map: null, envMapIntensity: 1.1, side: THREE.BackSide }),
  );
  outside.castShadow = true;
  outside.receiveShadow = true;
  const inside = new THREE.Mesh(hull, mats.surface('planks', 0x6e5a44, { roughness: 0.8, side: THREE.FrontSide }));
  inside.receiveShadow = true;
  boat.add(outside, inside);
  const fit = new Batch();
  const BL = 4.0;
  fit.add(new THREE.BoxGeometry(1.05, 0.05, BL * 0.7), M(0, -0.22, -0.1), { uv: 2.2, swapTop: true, color: 0x7a6650 });
  for (const s of [-0.75, -0.05, 0.65]) fit.add(new THREE.BoxGeometry(1.25 - Math.abs(s) * 0.25, 0.05, 0.22), M(0, 0.12, s), { uv: 2, color: 0x8a7258 });
  // Gunwale rubbing strake.
  const strake: THREE.Vector3[][] = [[], []];
  for (let i = 0; i <= 20; i++) {
    const s = i / 20;
    const [hw, top] = hullAt(s);
    strake[0].push(new THREE.Vector3(-hw - 0.02, top + 0.01, (s - 0.5) * BL));
    strake[1].push(new THREE.Vector3(hw + 0.02, top + 0.01, (s - 0.5) * BL));
  }
  for (const s of strake) fit.add(tubeAlong(s, 0.035, 5), null, { color: 0x3a2a1c });
  // Oars resting across the thwarts.
  for (const sx of [-0.2, 0.25]) {
    fit.add(new THREE.CylinderGeometry(0.025, 0.025, 2.4, 6).rotateX(Math.PI / 2), M(sx, 0.2, -0.1, sx * 0.3), { color: 0x9a8060 });
    fit.add(new THREE.BoxGeometry(0.16, 0.02, 0.55), M(sx + sx * 0.36, 0.2, 1.1, sx * 0.3), { color: 0x9a8060 });
  }
  // Net heap, fish basket.
  fit.add(new THREE.SphereGeometry(0.35, 10, 8).scale(1.2, 0.45, 1), M(0.05, -0.12, -1.25), { color: 0x2a3a3a });
  fit.add(new THREE.CylinderGeometry(0.2, 0.16, 0.3, 12), M(-0.25, -0.05, 0.3), { color: 0x9a7a4a });
  // Lantern on a pole at the stern.
  fit.add(new THREE.CylinderGeometry(0.02, 0.02, 1.2, 6), M(0.35, 0.65, -1.6), { color: 0x3a2a1c });
  fit.add(new THREE.BoxGeometry(0.2, 0.02, 0.02), M(0.35, 1.22, -1.52, 0, 0, 0), { color: 0x2a2a2a });
  const boatFit = fit.mesh(mats.surface('planks', 0xffffff, { roughness: 0.8 }), true, true);
  boat.add(boatFit);
  const lantern = new Batch();
  lantern.add(new THREE.CylinderGeometry(0.065, 0.075, 0.16, 8), M(0.35, 1.1, -1.42));
  const lanternMesh = lantern.mesh(mats.glow(0xffa858, 7), false, false);
  boat.add(lanternMesh);
  const lanternFrame = new Batch();
  lanternFrame.add(new THREE.ConeGeometry(0.09, 0.08, 8), M(0.35, 1.22, -1.42));
  lanternFrame.add(new THREE.CylinderGeometry(0.08, 0.08, 0.02, 8), M(0.35, 1.02, -1.42));
  boat.add(lanternFrame.mesh(mats.iron, true, false));
  const boatLight = new THREE.PointLight(0xffa452, 2.2, 0, 2);
  boatLight.position.set(0.35, 1.1, -1.42);
  boat.add(boatLight);
  lights.add(boatLight, 1.2, flame(4.2));
  // Her name, painted on both bows.
  if (signs) {
    const nameB = new Batch();
    const [hwN, topN] = hullAt(0.8);
    for (const sx of [-1, 1]) {
      const g = atlasUV(new THREE.PlaneGeometry(0.9, 0.11), signs.regions.boat);
      nameB.add(g, M(sx * (hwN + 0.012), topN - 0.12, 0.3 * BL, (sx * Math.PI) / 2 - sx * 0.22));
    }
    const nameMesh = nameB.mesh(new THREE.MeshStandardMaterial({ map: signs.texture, transparent: true, alphaTest: 0.4, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2 }), false, true);
    boat.add(nameMesh);
  }
  const boatPos = new THREE.Vector3(x0 - 0.88, SEA_Y, 3.9);
  boat.position.copy(boatPos);
  boat.rotation.y = 0.04;
  group.add(boat);
  pickables.push(outside);
  // Mooring lines from bow and stern to the pier.
  rope.add(tubeAlong(catenary(new THREE.Vector3(x0 - 0.5, 0.45, 5.75), new THREE.Vector3(x0 + 0.15, deckY + 0.25, 6.2), 0.25, 10), 0.016, 4), null, { color: 0x9a8a6a });
  rope.add(tubeAlong(catenary(new THREE.Vector3(x0 - 0.5, 0.42, 2.05), new THREE.Vector3(x0 + 0.15, deckY + 0.25, 2.3), 0.22, 10), 0.016, 4), null, { color: 0x9a8a6a });

  // --- A second skiff, older and smaller, tied up at the foot of the harbour steps --------------------------------
  // Blue above a tarred bottom, the paint gone chalky; a tarpaulin bundled in the bow, oars along a thwart, a bailer.
  const skiff = new THREE.Group();
  const skiffHull = boatHull({ below: 0x2c2a26, body: 0x2f4f78, top: 0xcdb98e, transom: 0x2a4668 });
  const skOut = new THREE.Mesh(skiffHull, outside.material);
  skOut.castShadow = true;
  skOut.receiveShadow = true;
  const skIn = new THREE.Mesh(skiffHull, inside.material);
  skIn.receiveShadow = true;
  skiff.add(skOut, skIn);
  {
    const sf = new Batch();
    sf.add(new THREE.BoxGeometry(1.0, 0.05, BL * 0.66), M(0, -0.22, -0.1), { uv: 2.2, swapTop: true, color: 0x6a5844 });
    for (const sz of [-0.85, 0.45]) sf.add(new THREE.BoxGeometry(1.25 - Math.abs(sz) * 0.25, 0.05, 0.2), M(0, 0.12, sz), { uv: 2, color: 0x7a6650 });
    const st: THREE.Vector3[][] = [[], []];
    for (let i = 0; i <= 20; i++) {
      const u = i / 20;
      const [hw, top] = hullAt(u);
      st[0].push(new THREE.Vector3(-hw - 0.02, top + 0.01, (u - 0.5) * BL));
      st[1].push(new THREE.Vector3(hw + 0.02, top + 0.01, (u - 0.5) * BL));
    }
    for (const line of st) sf.add(tubeAlong(line, 0.035, 5), null, { color: 0x2a2018 });
    // the tarpaulin, bundled and lashed in the bow
    // (tiny uv scale: the planks texture reads as a flat sample, so the canvas isn't grained like wood)
    sf.add(new THREE.SphereGeometry(0.34, 12, 8).scale(1.25, 0.45, 1.4), M(0.02, 0.02, 1.15, 0.3), { uv: 0.02, color: 0x6f6a52 });
    for (const dz of [0.98, 1.32]) sf.add(new THREE.TorusGeometry(0.33, 0.012, 4, 16).scale(1.25, 0.5, 1), M(0.02, 0.03, dz), { uv: 0.02, color: 0x4a3e2c });
    // oars laid along the starboard thwart ends, blades aft
    for (const dx of [0.36, 0.44]) {
      sf.add(new THREE.CylinderGeometry(0.022, 0.022, 2.3, 6).rotateX(Math.PI / 2), M(dx, 0.2, -0.2, 0.02), { color: 0x8a7454 });
      sf.add(new THREE.BoxGeometry(0.14, 0.018, 0.5), M(dx + 0.03, 0.2, -1.35, 0.02), { color: 0x8a7454 });
    }
    // a bailer and a coil of line in the bottom
    sf.add(new THREE.CylinderGeometry(0.1, 0.08, 0.14, 10), M(-0.3, -0.13, -0.5), { color: 0x6a6a64 });
    for (let k = 0; k < 4; k++) sf.add(new THREE.TorusGeometry(0.14 - k * 0.01, 0.016, 4, 14).rotateX(Math.PI / 2), M(-0.25, -0.18 + k * 0.025, 0.1), { color: 0x9a8a6a });
    // a ring bolt in the stem for the painter
    sf.add(new THREE.TorusGeometry(0.04, 0.01, 4, 10), M(0, 0.5, 1.88, Math.PI / 2), { color: 0x2a2420 });
    skiff.add(sf.mesh(boatFit.material as THREE.Material, true, true));
  }
  const skiffPos = new THREE.Vector3(-6.55, SEA_Y, 2.72);
  const skiffYaw = Math.PI / 2 + 0.05;
  skiff.position.copy(skiffPos);
  skiff.rotation.y = skiffYaw;
  skiff.scale.setScalar(0.85);
  group.add(skiff);
  pickables.push(skOut);
  // Her painter up to the bollard at the head of the steps; a stern line to a ring on the landing.
  rope.add(tubeAlong(catenary(new THREE.Vector3(-4.95, 0.47, 2.64), new THREE.Vector3(-6.2, QUAY_Y + 0.45, 0.62), 0.22, 12), 0.014, 4), null, { color: 0x9a8a6a });
  rope.add(tubeAlong(catenary(new THREE.Vector3(-8.2, 0.34, 2.8), new THREE.Vector3(-8.3, 0.17, 1.95), 0.08, 8), 0.014, 4), null, { color: 0x9a8a6a });
  iron.add(new THREE.TorusGeometry(0.05, 0.012, 4, 10), M(-8.3, 0.135, 1.95, 0, Math.PI / 2, 0));

  // --- Meshes ------------------------------------------------------------------------------------------------------
  const meshes: [Batch, THREE.Material, boolean][] = [
    [deck, weathered(mats.surface('planks', 0x9a8670, { roughness: 1, envMapIntensity: 1.2 }), 'timber', { amount: 0.8 }), true],
    [timber, weathered(mats.surface('planks', 0x6e604e, { roughness: 0.9 }), 'timber'), true],
    [iron, weathered(mats.iron, 'iron'), true],
    [rope, mats.plain(0x9a8a6a, 0.9), true],
    [crates, mats.surface('planks', 0xffffff, { roughness: 0.85 }), true],
    [paint, mats.plain(0xffffff, 0.5), true],
  ];
  for (const [b, m, cast] of meshes) {
    if (b.empty) continue;
    const mesh = b.mesh(m, cast, true);
    group.add(mesh);
    pickables.push(mesh);
  }
  const glowMesh = glow.mesh(mats.glow(0xffc27a, 14), false, false);
  group.add(glowMesh);

  water.ripples[1].set(boatPos.x, boatPos.z + 1.6, 0, 0.25);
  water.ripples[2].set(x0 + 0.05, 3.0, 2, 0.15);
  water.ripples[3].set(skiffPos.x + 1.75, skiffPos.z - 0.05, 1, 0.14);
  void HALF;
  void smooth;
  return {
    group,
    pickables,
    spots,
    update(t: number) {
      // The boat breathes on the swell, tugging a little at its lines.
      boat.position.y = boatPos.y + Math.sin(t * 0.9) * 0.035 + Math.sin(t * 1.7 + 1) * 0.012;
      boat.rotation.z = Math.sin(t * 0.8 + 0.6) * 0.035;
      boat.rotation.x = Math.sin(t * 0.63) * 0.018;
      boat.rotation.y = 0.04 + Math.sin(t * 0.21) * 0.02;
      skiff.position.y = skiffPos.y + Math.sin(t * 1.05 + 2.1) * 0.03 + Math.sin(t * 1.9) * 0.01;
      skiff.rotation.x = Math.sin(t * 0.9 + 1.3) * 0.03;
      skiff.rotation.z = Math.sin(t * 0.7) * 0.015;
      skiff.rotation.y = skiffYaw + Math.sin(t * 0.18 + 0.7) * 0.025;
      const f = lights.level.boat ?? 1;
      void f;
    },
  };
}

/** Half-width and gunwale height of the skiff at s (0 stern … 1 bow). */
export function hullAt(s: number): [number, number] {
  const hw = s < 0.42 ? 0.5 + 0.2 * Math.sqrt(s / 0.42) : 0.7 * Math.pow(Math.max(0, 1 - Math.pow((s - 0.42) / 0.58, 2)), 0.62);
  const top = 0.36 + 0.24 * Math.pow(s, 3);
  return [hw, top];
}

/** A clinker-ish skiff: stations from stern transom to a sharp bow, painted by height. */
export function boatHull(paint: { below?: number; body?: number; top?: number; transom?: number } = {}): THREE.BufferGeometry {
  const BL = 4.0;
  const NS = 32;
  const NT = 10;
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const red = new THREE.Color(paint.below ?? 0x7a2420);
  const teal = new THREE.Color(paint.body ?? 0x2f6c70);
  const cream = new THREE.Color(paint.top ?? 0xd9cfb8);
  const tr = new THREE.Color(paint.transom ?? 0x336b70);
  for (let i = 0; i <= NS; i++) {
    const s = i / NS;
    const [hw, top] = hullAt(s);
    const depth = 0.6 - 0.1 * (1 - s) + 0.05 * s;
    const keel = top - depth - 0.12 * Math.pow(s, 4) * 0 - (s > 0.9 ? (s - 0.9) * 2.5 : 0) * 0;
    for (let j = 0; j <= NT * 2; j++) {
      // j from port gunwale (0) through the keel (NT) to starboard gunwale (2NT)
      const u = j / NT - 1; // -1 … 1
      const a = Math.abs(u);
      const x = Math.sign(u) * hw * Math.pow(Math.sin((a * Math.PI) / 2), 0.75);
      // Lapped strakes: a small step every band.
      const band = Math.floor(a * 5);
      const y = keel + (top - keel) * (1 - Math.cos((a * Math.PI) / 2)) + band * 0.004;
      const z = (s - 0.5) * BL;
      pos.push(x, y, z);
      const c = y < 0.02 ? red : y > top - 0.09 ? cream : teal;
      const k = 0.85 + ((band * 7) % 3) * 0.05;
      col.push(c.r * k, c.g * k, c.b * k);
    }
  }
  const row = NT * 2 + 1;
  for (let i = 0; i < NS; i++)
    for (let j = 0; j < NT * 2; j++) {
      const a = i * row + j;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  // Transom at the stern.
  const base = pos.length / 3;
  const [hw0, top0] = hullAt(0);
  pos.push(0, top0 - 0.1, -BL / 2);
  col.push(tr.r, tr.g, tr.b);
  for (let j = 0; j <= NT * 2; j++) {
    pos.push(pos[j * 3], pos[j * 3 + 1], pos[j * 3 + 2]);
    col.push(tr.r, tr.g, tr.b);
  }
  for (let j = 0; j < NT * 2; j++) idx.push(base, base + 2 + j, base + 1 + j);
  void hw0;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
