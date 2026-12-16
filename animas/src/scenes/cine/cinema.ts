import * as THREE from 'three';
import { M } from '../../common';
import { arc, box, LETTERS, tube, type Kit } from './kit';
import { BACK_Z, CINE_MID, CINE_X0, CINE_X1, FACADE_Z, MARQUEE, WALK_Y } from './layout';
import { R, atlasPlane } from './paint';

export const NEON = {
  red: new THREE.Color(16, 1.5, 3.4),
  cyan: new THREE.Color(0.5, 6.5, 10),
  gold: new THREE.Color(13, 8.5, 3.2),
  teal: new THREE.Color(0.5, 8.5, 6.5),
  white: new THREE.Color(9, 8.6, 7.6),
  warm: new THREE.Color(9, 6.2, 3.0),
};

const CREAM = 0xd8c6a0;
const CREAM_DARK = 0xb8a580;
const MAROON = 0x4c0a10;
const RED = 0x6a0f16;

/** Glowing atlas picture: a plane w × h, turned by ry, at (x, y, z), brightness k. */
function pic(kit: Kit, w: number, h: number, r: [number, number, number, number], x: number, y: number, z: number, ry: number, k: number | [number, number, number]): void {
  const c = Array.isArray(k) ? new THREE.Color(k[0], k[1], k[2]) : new THREE.Color(k, k, k);
  kit.atlas.add(atlasPlane(w, h, r), M(x, y, z, ry), { color: c });
}

/** A rounded rectangle as points (for neon borders), in a plane given by two axes. */
function roundedRect(w: number, h: number, r: number): [number, number][] {
  const pts: [number, number][] = [];
  const corners: [number, number, number][] = [
    [w / 2 - r, h / 2 - r, 0],
    [-w / 2 + r, h / 2 - r, Math.PI / 2],
    [-w / 2 + r, -h / 2 + r, Math.PI],
    [w / 2 - r, -h / 2 + r, Math.PI * 1.5],
  ];
  for (const [cx, cy, a0] of corners) pts.push(...arc(cx, cy, r, r, a0, a0 + Math.PI / 2, 4));
  return pts;
}

/** Fluted pilaster: a flat pier with three half-round flutes, rising from y0 to y1 on a face at z (facing +z). */
function pilaster(kit: Kit, x: number, y0: number, y1: number, z: number, w = 0.5, color = CREAM): void {
  box(kit.plaster, x - w / 2, y0, z - 0.02, x + w / 2, y1, z + 0.18, color, 1);
  const flute = new THREE.CylinderGeometry(0.05, 0.05, y1 - y0 - 0.3, 8, 1, false, -Math.PI / 2, Math.PI);
  for (const dx of [-w * 0.28, 0, w * 0.28]) kit.plaster.add(flute, M(x + dx, (y0 + y1) / 2, z + 0.18), { color });
  // Stepped cap.
  box(kit.plaster, x - w / 2 - 0.05, y1, z - 0.02, x + w / 2 + 0.05, y1 + 0.12, z + 0.24, CREAM_DARK, 1);
  box(kit.plaster, x - w / 2 + 0.08, y1 + 0.12, z - 0.02, x + w / 2 - 0.08, y1 + 0.36, z + 0.16, color, 1);
}

/** A tall window of glass blocks, lit dimly from inside, with a chrome frame. Faces +z at z. */
function blockWindow(kit: Kit, x: number, y0: number, y1: number, z: number, w: number, k: number): void {
  const n = Math.max(1, Math.round((y1 - y0) / (w * 2.1)));
  const h = (y1 - y0) / n;
  for (let i = 0; i < n; i++) pic(kit, w, h, R.glassBlock, x, y0 + h * (i + 0.5), z + 0.012, 0, [k, k * 0.92, k * 0.8]);
  box(kit.chrome, x - w / 2 - 0.05, y0 - 0.05, z, x + w / 2 + 0.05, y0, z + 0.06);
  box(kit.chrome, x - w / 2 - 0.05, y1, z, x + w / 2 + 0.05, y1 + 0.05, z + 0.06);
  box(kit.chrome, x - w / 2 - 0.05, y0, z, x - w / 2, y1, z + 0.06);
  box(kit.chrome, x + w / 2, y0, z, x + w / 2 + 0.05, y1, z + 0.06);
}

/** A poster case: chrome frame, the poster lit from behind, glass, and a ring of bulbs. Faces along ry. */
function posterCase(kit: Kit, x: number, y: number, z: number, ry: number, poster: number, bulbs: boolean, seqBase: number): void {
  const W = 1.04;
  const H = 1.5;
  const m = M(x, y, z, ry);
  const add = (g: THREE.BufferGeometry, lx: number, ly: number, lz: number) => kit.chrome.add(g, m.clone().multiply(M(lx, ly, lz)));
  add(new THREE.BoxGeometry(W + 0.12, 0.08, 0.12), 0, H / 2 + 0.02, 0.06);
  add(new THREE.BoxGeometry(W + 0.12, 0.08, 0.12), 0, -H / 2 - 0.02, 0.06);
  add(new THREE.BoxGeometry(0.08, H + 0.12, 0.12), -W / 2 - 0.02, 0, 0.06);
  add(new THREE.BoxGeometry(0.08, H + 0.12, 0.12), W / 2 + 0.02, 0, 0.06);
  kit.paint.add(new THREE.BoxGeometry(W, H, 0.04), m.clone().multiply(M(0, 0, 0.02)), { color: 0x1a0a08 });
  kit.atlas.add(atlasPlane(W - 0.1, H - 0.1, R.posters[poster]), m.clone().multiply(M(0, 0, 0.045)), { color: new THREE.Color(1.6, 1.52, 1.4) });
  kit.glass.add(new THREE.PlaneGeometry(W, H), m.clone().multiply(M(0, 0, 0.1)));
  if (bulbs) {
    const v = new THREE.Vector3();
    let s = seqBase;
    const ring: [number, number][] = [];
    for (let i = 0; i <= 4; i++) ring.push([-W / 2 + (W * i) / 4, H / 2 + 0.1]);
    for (let i = 1; i <= 5; i++) ring.push([W / 2 + 0.1, H / 2 - (H * i) / 6]);
    for (let i = 4; i >= 0; i--) ring.push([-W / 2 + (W * i) / 4, -H / 2 - 0.1]);
    for (let i = 5; i >= 1; i--) ring.push([-W / 2 - 0.1, H / 2 - (H * i) / 6]);
    for (const [bx, by] of ring) {
      v.set(bx, by, 0.12).applyMatrix4(m);
      kit.bulbs.push({ p: v.clone(), seq: s++, group: 3 });
    }
  }
}

export interface Cinema {
  /** Drip lines: the marquee's front and side edges. */
  drips: { a: THREE.Vector3; b: THREE.Vector3; n: number; floor: number }[];
  /** The terrazzo floor's rectangle (x0, z0, x1, z1). */
  terrazzo: [number, number, number, number];
  /** Where the booth's cashier sits, and the lamp over the counter. */
  booth: THREE.Vector3;
  boothLamp: THREE.Vector3;
}

/**
 * Cine Lucero: a stepped art-deco front in cream render, a ziggurat tower with fluted pilasters and glass-block
 * slits, the blade sign with LUCERO in neon down both faces and a star on top, the marquee (letter boards,
 * chasing bulbs, a coffered soffit of bulbs, a stepped crest), poster cases, doors into the glowing lobby, and
 * the glass ticket booth on the terrazzo.
 */
export function buildCinema(kit: Kit): Cinema {
  const Y = WALK_Y;
  const { x0: mx0, x1: mx1, z0: mz0, z1: mz1, y0: my0, y1: my1 } = MARQUEE;
  const DOOR_X0 = -6.4;
  const DOOR_X1 = -1.8;
  const DOOR_Z = -5.0;
  const ROOF = Y + 7.6;

  // --- Masses. ---
  box(kit.plaster, CINE_X0, Y - 0.05, BACK_Z, CINE_X1, ROOF, DOOR_Z, CREAM, 0.5);
  box(kit.plaster, CINE_X0, my0 + 0.04, DOOR_Z, CINE_X1, ROOF, FACADE_Z, CREAM, 0.5);
  box(kit.plaster, CINE_X0, Y - 0.05, DOOR_Z, DOOR_X0, my0 + 0.04, FACADE_Z, CREAM, 0.5);
  box(kit.plaster, DOOR_X1, Y - 0.05, DOOR_Z, CINE_X1, my0 + 0.04, FACADE_Z, CREAM, 0.5);
  // Black granite base course on the piers.
  for (const [a, b] of [
    [CINE_X0, DOOR_X0],
    [DOOR_X1, CINE_X1],
  ])
    box(kit.lacquer, a, Y - 0.02, FACADE_Z - 0.1, b, Y + 0.55, FACADE_Z + 0.05, 0x0c0b0a);
  // The tower and its ziggurat crown.
  box(kit.plaster, -6.3, my1, FACADE_Z - 0.1, -1.9, Y + 9.35, FACADE_Z + 0.2, CREAM, 0.5);
  box(kit.plaster, -6.3, ROOF - 0.5, -8.5, -1.9, Y + 9.35, FACADE_Z, CREAM, 0.5);
  const steps: [number, number, number, number, number][] = [
    [-5.75, -2.45, Y + 9.35, Y + 10.2, FACADE_Z + 0.1],
    [-5.2, -3.0, Y + 10.2, Y + 10.95, FACADE_Z],
    [-4.65, -3.55, Y + 10.95, Y + 11.5, FACADE_Z - 0.1],
  ];
  steps.forEach(([a, b, y0, y1, zf], i) => {
    box(kit.plaster, a, y0, -7.8 + i * 0.4, b, y1, zf, i % 2 ? CREAM_DARK : CREAM, 0.5);
    box(kit.plaster, a - 0.06, y1 - 0.08, -7.8 + i * 0.4, b + 0.06, y1, zf + 0.06, CREAM_DARK, 0.5);
  });
  // Deco star emblems on the first step.
  for (const x of [-5.1, -3.1]) pic(kit, 0.5, 0.5, R.starPanel, x, Y + 9.78, FACADE_Z + 0.112, 0, 2.6);
  // Fluted pilasters: the tower's edges, the wings' outer corners.
  pilaster(kit, -6.05, my1, Y + 9.6, FACADE_Z + 0.2);
  pilaster(kit, -2.15, my1, Y + 9.6, FACADE_Z + 0.2);
  pilaster(kit, CINE_X0 + 0.25, Y + 0.55, ROOF + 0.2, FACADE_Z);
  pilaster(kit, CINE_X1 - 0.25, Y + 0.55, ROOF + 0.2, FACADE_Z);
  // Stepped parapets climbing to the tower.
  for (const s of [-1, 1]) {
    const x = s < 0 ? -6.3 : -1.9;
    box(kit.plaster, Math.min(x, x + s * 0.9), ROOF, FACADE_Z - 0.6, Math.max(x, x + s * 0.9), ROOF + 0.75, FACADE_Z + 0.02, CREAM, 0.5);
    box(kit.plaster, Math.min(x + s * 0.9, x + s * 1.8), ROOF, FACADE_Z - 0.6, Math.max(x + s * 0.9, x + s * 1.8), ROOF + 0.4, FACADE_Z + 0.02, CREAM_DARK, 0.5);
  }
  // Cornice and speed lines along the wings.
  box(kit.plaster, CINE_X0, ROOF - 0.16, FACADE_Z - 0.02, CINE_X1, ROOF, FACADE_Z + 0.12, CREAM_DARK, 0.5);
  for (const y of [ROOF - 0.75, ROOF - 0.95, ROOF - 1.15]) {
    box(kit.plaster, CINE_X0 + 0.5, y, FACADE_Z - 0.02, -6.3, y + 0.06, FACADE_Z + 0.04, CREAM_DARK, 0.5);
    box(kit.plaster, -1.9, y, FACADE_Z - 0.02, CINE_X1 - 0.5, y + 0.06, FACADE_Z + 0.04, CREAM_DARK, 0.5);
  }
  // The roof: tar, a parapet, the projection house and vents.
  box(kit.paint, CINE_X0 + 0.15, ROOF, BACK_Z + 0.15, CINE_X1 - 0.15, ROOF + 0.03, FACADE_Z - 0.15, 0x2a2826);
  box(kit.plaster, CINE_X0, ROOF, BACK_Z, CINE_X0 + 0.15, ROOF + 0.35, FACADE_Z, CREAM_DARK, 0.5);
  box(kit.plaster, CINE_X1 - 0.15, ROOF, BACK_Z, CINE_X1, ROOF + 0.35, FACADE_Z, CREAM_DARK, 0.5);
  box(kit.plaster, CINE_X0, ROOF, BACK_Z, CINE_X1, ROOF + 0.35, BACK_Z + 0.15, CREAM_DARK, 0.5);
  box(kit.plaster, -9.2, ROOF, -9.4, -6.9, ROOF + 1.1, -7.6, CREAM, 0.5);
  box(kit.paint, -9.25, ROOF + 1.1, -9.45, -6.85, ROOF + 1.16, -7.55, 0x2a2826);
  for (const [x, z] of [
    [-0.4, -8.6],
    [0.6, -7.2],
    [-8.4, -5.4],
  ]) {
    kit.iron.add(new THREE.CylinderGeometry(0.18, 0.2, 0.7, 12), M(x, ROOF + 0.35, z));
    kit.iron.add(new THREE.ConeGeometry(0.3, 0.25, 12), M(x, ROOF + 0.82, z));
  }
  // Tops of the tower steps in tar.
  box(kit.paint, -6.25, Y + 9.35, -8.45, -1.95, Y + 9.37, FACADE_Z - 0.15, 0x2a2826);

  // --- Windows of glass block. ---
  for (const x of [-8.6, -7.3, -0.6, 0.7]) blockWindow(kit, x, my1 + 0.4, ROOF - 1.4, FACADE_Z, 0.5, 0.55);
  for (const x of [-5.35, -2.85]) blockWindow(kit, x, my1 + 0.55, Y + 8.9, FACADE_Z + 0.2, 0.36, 1.1);

  // --- Ground floor: the doors into the lobby, the recess, the poster cases. ---
  pic(kit, DOOR_X1 - DOOR_X0, 2.4, R.lobby, CINE_MID, Y + 1.2, DOOR_Z + 0.012, 0, [1.7, 1.55, 1.4]);
  for (let i = 0; i <= 5; i++) {
    const x = DOOR_X0 + (i * (DOOR_X1 - DOOR_X0)) / 5;
    box(kit.chrome, x - 0.05, Y, DOOR_Z, x + 0.05, Y + 2.45, DOOR_Z + 0.12);
  }
  box(kit.chrome, DOOR_X0, Y + 2.38, DOOR_Z, DOOR_X1, Y + 2.48, DOOR_Z + 0.12);
  for (let i = 0; i < 5; i++) {
    const x = DOOR_X0 + ((i + 0.5) * (DOOR_X1 - DOOR_X0)) / 5;
    kit.chrome.add(new THREE.CylinderGeometry(0.022, 0.022, 0.6, 8), M(x, Y + 1.05, DOOR_Z + 0.16, 0, 0, Math.PI / 2));
    kit.chrome.add(new THREE.TorusGeometry(0.16, 0.025, 6, 20), M(x, Y + 1.75, DOOR_Z + 0.07));
  }
  kit.glass.add(new THREE.PlaneGeometry(DOOR_X1 - DOOR_X0, 2.4), M(CINE_MID, Y + 1.2, DOOR_Z + 0.09));
  // Transom of glass block over the doors.
  for (let i = 0; i < 15; i++) {
    const x = DOOR_X0 + ((i + 0.5) * (DOOR_X1 - DOOR_X0)) / 15;
    pic(kit, (DOOR_X1 - DOOR_X0) / 15 - 0.02, 0.5, R.glassBlock, x, Y + 2.8, DOOR_Z + 0.012, 0, 1.2);
  }
  box(kit.chrome, DOOR_X0, Y + 2.48, DOOR_Z, DOOR_X1, Y + 2.53, DOOR_Z + 0.08);
  posterCase(kit, DOOR_X0 + 0.01, Y + 1.55, -4.25, Math.PI / 2, 1, false, 0);
  posterCase(kit, DOOR_X1 - 0.01, Y + 1.55, -4.25, -Math.PI / 2, 3, false, 0);
  posterCase(kit, -8.75, Y + 1.55, FACADE_Z, 0, 2, true, 0);
  posterCase(kit, -7.35, Y + 1.55, FACADE_Z, 0, 0, true, 20);
  posterCase(kit, -0.85, Y + 1.55, FACADE_Z, 0, 5, true, 40);
  posterCase(kit, 0.55, Y + 1.55, FACADE_Z, 0, 4, true, 60);

  // --- The marquee. ---
  box(kit.paint, mx0, my0, mz0, mx1, my1, mz1, RED);
  box(kit.paint, mx0 + 0.06, my1, mz0, mx1 - 0.06, my1 + 0.03, mz1 - 0.06, 0x1c1a18);
  for (const [y0, y1] of [
    [my0 - 0.03, my0 + 0.07],
    [my1 - 0.07, my1 + 0.03],
  ]) {
    box(kit.chrome, mx0 - 0.03, y0, mz0, mx1 + 0.03, y1, mz1 + 0.03);
  }
  for (const y of [my0 + 0.29, my1 - 0.29]) {
    box(kit.chrome, mx0 - 0.015, y - 0.015, mz0, mx1 + 0.015, y + 0.015, mz1 + 0.015);
  }
  const midY = (my0 + my1) / 2;
  const boardH = my1 - my0 - 0.62;
  pic(kit, 6.3, boardH, R.boardFront, CINE_MID, midY, mz1 + 0.018, 0, [2.5, 2.4, 2.15]);
  pic(kit, 2.0, boardH, R.boardWest, mx0 - 0.018, midY, (mz0 + mz1) / 2 + 0.15, -Math.PI / 2, [2.5, 2.4, 2.15]);
  pic(kit, 2.0, boardH, R.boardEast, mx1 + 0.018, midY, (mz0 + mz1) / 2 + 0.15, Math.PI / 2, [2.5, 2.4, 2.15]);
  // Chevrons in chrome on the panels at the board's ends.
  for (const cx of [mx0 + 0.42, mx1 - 0.42]) {
    for (let k = 0; k < 3; k++) {
      const y = midY - 0.18 + k * 0.18;
      kit.chrome.add(new THREE.BoxGeometry(0.34, 0.035, 0.03), M(cx - 0.12, y, mz1 + 0.02, 0, 0, 0.5));
      kit.chrome.add(new THREE.BoxGeometry(0.34, 0.035, 0.03), M(cx + 0.12, y, mz1 + 0.02, 0, 0, -0.5));
    }
  }
  // The stepped crest on top, outlined in gold neon.
  const crest: [number, number, number][] = [
    [-5.9, -2.3, 0.3],
    [-5.2, -3.0, 0.55],
    [-4.6, -3.6, 0.75],
  ];
  crest.forEach(([a, b, h], i) => {
    box(kit.paint, a, my1, mz1 + 0.02 - 0.42 + i * 0.03, b, my1 + h, mz1 - 0.02 + i * 0.0, i === 2 ? MAROON : RED);
  });
  pic(kit, 0.4, 0.4, R.starPanel, CINE_MID, my1 + 0.4, mz1 + 0.0, 0, 3.0);
  const cz = mz1 + 0.04;
  const crestPath: [number, number][] = [
    [-5.9, my1 + 0.3],
    [-5.2, my1 + 0.3],
    [-5.2, my1 + 0.55],
    [-4.6, my1 + 0.55],
    [-4.6, my1 + 0.75],
    [-3.6, my1 + 0.75],
    [-3.6, my1 + 0.55],
    [-3.0, my1 + 0.55],
    [-3.0, my1 + 0.3],
    [-2.3, my1 + 0.3],
  ];
  tube(
    kit.neon,
    crestPath.map(([x, y]) => new THREE.Vector3(x, y - 0.04, cz)),
    0.025,
    NEON.gold,
  );
  // Bulbs: a row above and below the boards, running round the corners, and a grid in the soffit.
  const nFront = 46;
  for (const y of [my0 + 0.17, my1 - 0.17]) {
    for (let i = 0; i < nFront; i++) {
      const x = mx0 + 0.12 + ((mx1 - mx0 - 0.24) * i) / (nFront - 1);
      kit.bulbs.push({ p: new THREE.Vector3(x, y, mz1 + 0.05), seq: i, group: 0 });
    }
    const nSide = 15;
    for (let k = 0; k < nSide; k++) {
      const z = mz1 - 0.12 - ((mz1 - mz0 - 0.3) * k) / (nSide - 1);
      kit.bulbs.push({ p: new THREE.Vector3(mx0 - 0.05, y, z), seq: -1 - k, group: 0 });
      kit.bulbs.push({ p: new THREE.Vector3(mx1 + 0.05, y, z), seq: nFront + k, group: 0 });
    }
  }
  for (let i = 0; i < 12; i++)
    for (let j = 0; j < 3; j++) {
      kit.bulbs.push({ p: new THREE.Vector3(mx0 + 0.45 + (i * (mx1 - mx0 - 0.9)) / 11, my0 - 0.03, mz0 + 0.55 + j * 0.85), seq: i + j * 5, group: 1 });
    }
  // Coffers in the soffit.
  for (let i = 0; i < 4; i++) box(kit.paint, mx0, my0 - 0.06, mz0 + 0.12 + i * 0.85, mx1, my0, mz0 + 0.18 + i * 0.85, MAROON);
  // Tie rods up to the facade.
  for (const x of [mx0 + 0.4, mx1 - 0.4]) {
    const a = new THREE.Vector3(x, my1 + 0.02, mz1 + 0.12);
    const b = new THREE.Vector3(x, my1 + 2.2, FACADE_Z);
    const g = new THREE.CylinderGeometry(0.03, 0.03, a.distanceTo(b), 6);
    const mid = a.clone().add(b).multiplyScalar(0.5);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    kit.chrome.add(g, new THREE.Matrix4().compose(mid, q, new THREE.Vector3(1, 1, 1)));
  }

  // --- The blade sign. ---
  const bx0 = CINE_MID - 0.18;
  const bx1 = CINE_MID + 0.18;
  const bz0 = FACADE_Z + 0.2;
  const bz1 = -2.0;
  const by0 = Y + 5.25;
  const by1 = Y + 11.6;
  box(kit.paint, bx0, by0, bz0, bx1, by1, bz1, MAROON);
  for (const x of [bx0 - 0.02, bx1 + 0.02]) for (const z of [bz1, bz0 + 0.02]) box(kit.chrome, x - 0.025, by0, z - 0.025, x + 0.025, by1, z + 0.025);
  box(kit.chrome, bx0 - 0.05, by1, bz0, bx1 + 0.05, by1 + 0.1, bz1 + 0.05);
  box(kit.paint, bx0 + 0.04, by1 + 0.1, bz0, bx1 - 0.04, by1 + 0.24, bz1 - 0.1, RED);
  box(kit.paint, bx0 + 0.04, by0 - 0.2, bz0, bx1 - 0.04, by0, bz1 - 0.15, RED);
  box(kit.paint, bx0 + 0.08, by0 - 0.36, bz0, bx1 - 0.08, by0 - 0.2, bz1 - 0.38, MAROON);
  const zc = (bz0 + bz1) / 2;
  const word = 'LUCERO';
  const lh = 0.82;
  const lw = 0.72;
  const pitch = (by1 - by0 - 0.3) / word.length;
  for (const side of [-1, 1]) {
    const fx = side > 0 ? bx1 + 0.065 : bx0 - 0.065;
    // Reading left to right from either side: on the +x face that runs toward -z.
    const zOf = (u: number) => zc + (side > 0 ? 0.5 - u : u - 0.5) * lw;
    [...word].forEach((ch, i) => {
      const yc = by1 - 0.15 - pitch * (i + 0.5);
      for (const stroke of LETTERS[ch]) {
        const pts = stroke.map(([u, v]) => new THREE.Vector3(fx, yc + (v - 0.5) * lh, zOf(u)));
        tube(kit.blade, pts, 0.034, NEON.red, ch === 'O' && stroke.length > 20);
      }
    });
    const rr = roundedRect(bz1 - bz0 - 0.16, by1 - by0 - 0.14, 0.12);
    tube(
      kit.neon,
      rr.map(([u, v]) => new THREE.Vector3(fx, (by0 + by1) / 2 + v, zc + u)),
      0.022,
      NEON.cyan,
      true,
    );
  }
  for (let i = 0; i < 34; i++) {
    const y = by0 + 0.15 + ((by1 - by0 - 0.3) * i) / 33;
    for (const dx of [-0.09, 0.09]) kit.bulbs.push({ p: new THREE.Vector3(CINE_MID + dx, y, bz1 + 0.04), seq: i, group: 2 });
  }
  // The star on top: two crossed eight-pointed outlines in gold and a white-hot heart.
  const sy = by1 + 0.62;
  for (const plane of [0, 1]) {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + Math.PI / 2;
      const r = i % 2 ? 0.13 : i % 4 ? 0.26 : 0.4;
      const u = Math.cos(a) * r;
      pts.push(plane ? new THREE.Vector3(CINE_MID + u, sy + Math.sin(a) * r, zc) : new THREE.Vector3(CINE_MID, sy + Math.sin(a) * r, zc + u));
    }
    tube(kit.neon, pts, 0.022, NEON.gold, true);
  }
  kit.neon.add(new THREE.SphereGeometry(0.075, 12, 8), M(CINE_MID, sy, zc), { color: NEON.white });
  kit.chrome.add(new THREE.CylinderGeometry(0.025, 0.03, 0.4, 8), M(CINE_MID, by1 + 0.36, zc));

  // --- The ticket booth. ---
  const bz = -2.45;
  const oct = (r0: number, r1: number, h: number, open = false) => new THREE.CylinderGeometry(r0, r1, h, 8, 1, open).rotateY(Math.PI / 8);
  kit.lacquer.add(oct(0.62, 0.68, 1.0), M(CINE_MID, Y + 0.5, bz), { color: 0x0a0909 });
  for (const y of [0.3, 0.38, 0.46]) kit.chrome.add(oct(0.685 - y * 0.06, 0.685 - y * 0.06, 0.025), M(CINE_MID, Y + y, bz));
  kit.chrome.add(oct(0.64, 0.64, 0.04), M(CINE_MID, Y + 1.0, bz));
  kit.paint.add(oct(0.58, 0.58, 0.05), M(CINE_MID, Y + 1.03, bz), { color: 0x5a3018 });
  kit.glass.add(oct(0.6, 0.6, 1.05, true), M(CINE_MID, Y + 1.53, bz));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    kit.chrome.add(new THREE.CylinderGeometry(0.014, 0.014, 1.05, 6), M(CINE_MID + Math.sin(a) * 0.6, Y + 1.53, bz + Math.cos(a) * 0.6));
  }
  kit.lacquer.add(oct(0.72, 0.68, 0.2), M(CINE_MID, Y + 2.15, bz), { color: 0x0a0909 });
  kit.chrome.add(oct(0.6, 0.73, 0.06), M(CINE_MID, Y + 2.28, bz));
  kit.lacquer.add(oct(0.44, 0.58, 0.16), M(CINE_MID, Y + 2.39, bz), { color: 0x0a0909 });
  kit.chrome.add(oct(0.24, 0.42, 0.14), M(CINE_MID, Y + 2.54, bz));
  kit.chrome.add(new THREE.SphereGeometry(0.07, 12, 8), M(CINE_MID, Y + 2.66, bz));
  kit.chrome.add(new THREE.CylinderGeometry(0.008, 0.02, 0.3, 6), M(CINE_MID, Y + 2.85, bz));
  const face = 0.7 * Math.cos(Math.PI / 8);
  pic(kit, 0.5, 0.15, R.taquilla, CINE_MID, Y + 2.15, bz + face + 0.012, 0, 1.6);
  kit.chrome.add(new THREE.CylinderGeometry(0.075, 0.075, 0.012, 16).rotateX(Math.PI / 2), M(CINE_MID, Y + 1.45, bz + 0.6 * Math.cos(Math.PI / 8) + 0.01));
  kit.chrome.add(new THREE.BoxGeometry(0.3, 0.03, 0.12), M(CINE_MID, Y + 1.06, bz + 0.58));
  pic(kit, 0.24, 0.14, R.price, CINE_MID - 0.3, Y + 1.15, bz + 0.5, 0, 0.9);
  const lamp = new THREE.Vector3(CINE_MID + 0.18, Y + 1.86, bz - 0.2);
  kit.neon.add(new THREE.SphereGeometry(0.045, 10, 8), M(lamp.x, lamp.y, lamp.z), { color: NEON.warm });
  kit.paint.add(new THREE.ConeGeometry(0.11, 0.1, 12, 1, true), M(lamp.x, lamp.y + 0.05, lamp.z), { color: 0x1c4a2a });
  kit.iron.add(new THREE.CylinderGeometry(0.008, 0.008, 0.2, 4), M(lamp.x, lamp.y + 0.18, lamp.z));

  const drips = [
    { a: new THREE.Vector3(mx0 + 0.05, my0 - 0.03, mz1 + 0.04), b: new THREE.Vector3(mx1 - 0.05, my0 - 0.03, mz1 + 0.04), n: 34, floor: Y },
    { a: new THREE.Vector3(mx0 - 0.04, my0 - 0.03, mz1), b: new THREE.Vector3(mx0 - 0.04, my0 - 0.03, mz0 + 0.3), n: 9, floor: Y },
    { a: new THREE.Vector3(mx1 + 0.04, my0 - 0.03, mz1), b: new THREE.Vector3(mx1 + 0.04, my0 - 0.03, mz0 + 0.3), n: 9, floor: Y },
  ];
  return {
    drips,
    terrazzo: [mx0, DOOR_Z, mx1, mz1 - 0.05],
    booth: new THREE.Vector3(CINE_MID, Y, bz - 0.12),
    boothLamp: lamp,
  };
}
