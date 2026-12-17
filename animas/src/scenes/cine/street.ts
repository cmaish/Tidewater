import * as THREE from 'three';
import { Batch, DEPTH_GLSL, LAYER_FX, M, catenary, lathe, tubeAlong, type SharedUniforms } from '../../common';
import { box, type Kit } from './kit';
import { BACK_DOOR, BACK_Z, CORNER_X, FACADE_Z, FRONT_KERB, HALF, KIOSK, LAMP, PHONE, STREET_Y, WALK_Y } from './layout';
import { R, atlasPlane } from './paint';

/** A round bar from a to b. */
export function rod(b: Batch, a: THREE.Vector3, c: THREE.Vector3, r: number, color: THREE.ColorRepresentation = 0xffffff, seg = 6): void {
  const len = a.distanceTo(c);
  if (len < 1e-4) return;
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), c.clone().sub(a).normalize());
  b.add(new THREE.CylinderGeometry(r, r, len, seg), new THREE.Matrix4().compose(a.clone().add(c).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1)), { color });
}

export interface Street {
  /** Where the kiosk's seller stands, the customer browsing, the caller in the telephone box. */
  seller: THREE.Vector3;
  browser: THREE.Vector3;
  caller: THREE.Vector3;
  /** Drip lines: the downpipe into the barrel, the barrel brimming over, the kiosk's roof. */
  drips: { a: THREE.Vector3; b: THREE.Vector3; n: number; floor: number; period?: [number, number] }[];
}

const GREEN = 0x1c3a28;
const WOOD = 0x5a3a20;

/** The newspaper kiosk: green boards, a zinc roof with an overhang, the hatch lit by a bulb, magazines pegged all over. */
function kiosk(kit: Kit): void {
  const { x, z } = KIOSK;
  const Y = WALK_Y;
  const hw = 0.75;
  const hd = 0.475;
  box(kit.paint, x - hw - 0.04, Y, z - hd - 0.04, x + hw + 0.04, Y + 0.12, z + hd + 0.04, 0x101a14);
  box(kit.paint, x - hw, Y + 0.12, z - hd, x + hw, Y + 2.2, z - hd + 0.05, GREEN);
  for (const s of [-1, 1]) box(kit.paint, x + s * hw - (s > 0 ? 0.05 : 0), Y + 0.12, z - hd, x + s * hw + (s < 0 ? 0.05 : 0), Y + 2.2, z + hd, GREEN);
  box(kit.paint, x - hw, Y + 0.12, z + hd - 0.05, x + hw, Y + 0.95, z + hd, GREEN);
  for (const s of [-1, 1]) box(kit.paint, x + s * hw - (s > 0 ? 0.13 : 0), Y + 0.95, z + hd - 0.05, x + s * hw + (s < 0 ? 0.13 : 0), Y + 1.86, z + hd, GREEN);
  box(kit.paint, x - hw, Y + 1.86, z + hd - 0.05, x + hw, Y + 2.2, z + hd, GREEN);
  // Panel mouldings on the boards.
  for (const s of [-1, 1]) box(kit.paint, x + s * (hw + 0.005) - 0.005, Y + 0.3, z - 0.35, x + s * (hw + 0.005) + 0.005, Y + 0.85, z + 0.35, 0x2a4a34);
  // The counter, its shelf out over the pavement, a rolled shutter above.
  box(kit.paint, x - hw + 0.08, Y + 0.95, z + 0.28, x + hw - 0.08, Y + 0.99, z + hd + 0.16, WOOD);
  kit.paint.add(new THREE.CylinderGeometry(0.07, 0.07, hw * 2 - 0.2, 10).rotateZ(Math.PI / 2), M(x, Y + 1.93, z + hd + 0.04), { color: 0x6a6a60 });
  // Inside: the lit back wall of shelves, a ceiling.
  kit.atlas.add(atlasPlane(hw * 2 - 0.1, 1.0, R.kioskBack), M(x, Y + 1.45, z - hd + 0.06), { color: new THREE.Color(1.5, 1.4, 1.2) });
  box(kit.paint, x - hw, Y + 2.12, z - hd, x + hw, Y + 2.15, z + hd, 0x3a2a1a);
  box(kit.paint, x - hw, Y + 0.12, z - hd, x + hw, Y + 0.16, z + hd, 0x2a1a10);
  // The roof: zinc, cambered, overhanging the hatch; the sign on its brow.
  const roof = new THREE.CylinderGeometry(1.6, 1.6, hw * 2 + 0.32, 24, 1, false, -0.33, 0.66).rotateZ(Math.PI / 2);
  kit.chrome.add(roof, M(x, Y + 2.2 - 1.6 + 0.2, z + 0.12, 0, 0, 0, 1, 1, 0.75), { color: 0x6a6e70 });
  box(kit.paint, x - hw - 0.12, Y + 2.2, z + hd + 0.28, x + hw + 0.12, Y + 2.28, z + hd + 0.34, GREEN);
  kit.atlas.add(atlasPlane(1.36, 0.23, R.kioskSign), M(x, Y + 2.48, z + hd + 0.06), { color: new THREE.Color(1.6, 1.5, 1.3) });
  box(kit.paint, x - 0.72, Y + 2.34, z + hd + 0.02, x + 0.72, Y + 2.62, z + hd + 0.05, GREEN);
  kit.iron.add(new THREE.SphereGeometry(0.05, 8, 6), M(x, Y + 2.66, z + hd + 0.04));
  // The bulb under the brow, in a little enamel shade.
  const bulb = LAMP.kiosk;
  kit.neon.add(new THREE.SphereGeometry(0.045, 10, 8), M(bulb.x, bulb.y, bulb.z), { color: new THREE.Color(9, 6.5, 3.4) });
  kit.paint.add(new THREE.ConeGeometry(0.1, 0.07, 14, 1, true), M(bulb.x, bulb.y + 0.05, bulb.z), { color: 0xe8e4d8 });
  // Magazines: pegged on the front below the counter, racked on the sides, papers stacked on the counter.
  for (let i = 0; i < 5; i++) kit.print.add(atlasPlane(0.22, 0.3, R.mags[i]), M(x - 0.56 + i * 0.28, Y + 0.6, z + hd + 0.008, 0, 0, (i - 2) * 0.02));
  for (const s of [-1, 1])
    for (let r = 0; r < 2; r++)
      for (let i = 0; i < 3; i++) {
        const k = (i + r * 3 + (s > 0 ? 2 : 5)) % 8;
        kit.print.add(atlasPlane(0.22, 0.3, R.mags[k]), M(x + s * (hw + 0.012), Y + 0.52 + r * 0.72, z - 0.3 + i * 0.3, (s * Math.PI) / 2, -0.08));
      }
  for (const s of [-1, 1])
    for (let r = 0; r < 2; r++) kit.iron.add(new THREE.CylinderGeometry(0.006, 0.006, 0.95, 4).rotateX(Math.PI / 2), M(x + s * (hw + 0.03), Y + 0.68 + r * 0.72, z));
  for (let i = 0; i < 3; i++) {
    const px = x - 0.45 + i * 0.42;
    const h = 0.06 + i * 0.02;
    box(kit.paint, px - 0.17, Y + 0.99, z + hd - 0.08, px + 0.17, Y + 0.99 + h, z + hd + 0.12, 0xe0d8c4);
    kit.print.add(atlasPlane(0.34, 0.2, R.paper).rotateX(-Math.PI / 2), M(px, Y + 0.995 + h, z + hd + 0.02, (i - 1) * 0.08));
  }
}

/**
 * The telephone booth: streamlined, in cream enamel with teal corners rounded like a radio cabinet's, chrome speed
 * lines low down, one tall pane of glass to each side, its name glowing in the band under a stepped cap.
 */
function phoneBox(kit: Kit): void {
  const { x, z } = PHONE;
  const Y = WALK_Y;
  const h = 0.42;
  const CREAM = 0xd8cbb0;
  const TEAL = 0x1f5a58;
  box(kit.lacquer, x - h - 0.05, Y, z - h - 0.05, x + h + 0.05, Y + 0.1, z + h + 0.05, 0x0e0d0c);
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) kit.paint.add(new THREE.CylinderGeometry(0.06, 0.06, 2.1, 12), M(x + sx * (h - 0.01), Y + 1.15, z + sz * (h - 0.01)), { color: TEAL });
  for (const ry of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    const m = M(x, Y, z, ry);
    const at = (lx: number, ly: number, lz: number) => m.clone().multiply(M(lx, ly, lz));
    kit.paint.add(new THREE.BoxGeometry(h * 2 - 0.06, 0.5, 0.04), at(0, 0.36, h - 0.02), { color: CREAM });
    for (let k = 0; k < 3; k++) kit.chrome.add(new THREE.BoxGeometry(h * 2 - 0.16, 0.014, 0.012), at(0, 0.2 + k * 0.05, h + 0.005));
    kit.glass.add(new THREE.PlaneGeometry(h * 2 - 0.1, 1.32), at(0, 1.29, h - 0.01));
    kit.chrome.add(new THREE.BoxGeometry(h * 2 - 0.08, 0.025, 0.03), at(0, 0.62, h - 0.01));
    kit.chrome.add(new THREE.BoxGeometry(h * 2 - 0.08, 0.025, 0.03), at(0, 1.96, h - 0.01));
    kit.paint.add(new THREE.BoxGeometry(h * 2 - 0.04, 0.24, 0.05), at(0, 2.09, h - 0.02), { color: TEAL });
    kit.atlas.add(atlasPlane(0.64, 0.094, R.phoneSign), at(0, 2.09, h + 0.008), { color: new THREE.Color(2.0, 2.0, 1.9) });
  }
  // The door's handle on the front.
  kit.chrome.add(new THREE.CylinderGeometry(0.012, 0.012, 0.3, 6), M(x + 0.3, Y + 1.15, z + h + 0.03));
  // A stepped cap, and a little lamp globe on top.
  box(kit.paint, x - h - 0.07, Y + 2.21, z - h - 0.07, x + h + 0.07, Y + 2.27, z + h + 0.07, TEAL);
  box(kit.paint, x - h + 0.04, Y + 2.27, z - h + 0.04, x + h - 0.04, Y + 2.33, z + h - 0.04, CREAM);
  box(kit.chrome, x - h + 0.12, Y + 2.33, z - h + 0.12, x + h - 0.12, Y + 2.37, z + h - 0.12);
  kit.neon.add(new THREE.SphereGeometry(0.07, 14, 10), M(x, Y + 2.44, z), { color: new THREE.Color(3.2, 3.0, 2.6) });
  // Inside: the telephone and its shelf on the back wall (-z), the directory, the lamp.
  const bz = z - h + 0.06;
  box(kit.paint, x - 0.18, Y + 1.25, bz - 0.02, x + 0.18, Y + 1.27, bz + 0.18, 0x2a1a10);
  box(kit.lacquer, x - 0.09, Y + 1.32, bz, x + 0.09, Y + 1.6, bz + 0.1, 0x0c0c0c);
  kit.print.add(atlasPlane(0.08, 0.12, R.phoneDial), M(x, Y + 1.46, bz + 0.102));
  box(kit.paint, x - 0.14, Y + 1.27, bz + 0.02, x + 0.02, Y + 1.31, bz + 0.16, 0x7a6a3a);
  kit.paint.add(new THREE.BoxGeometry(0.8, 0.02, 0.8), M(x, Y + 2.2, z), { color: 0xe8e0d0 });
  kit.neon.add(new THREE.SphereGeometry(0.06, 10, 8), M(LAMP.phone.x, LAMP.phone.y - 0.08, LAMP.phone.z), { color: new THREE.Color(7, 6.2, 4.6) });
}

/** A bicycle with a basket, leaning on a lamp post. Front toward +x in its own frame. */
function bicycle(kit: Kit, m: THREE.Matrix4): void {
  const frame = new Batch();
  const P = (x: number, y: number, z = 0) => new THREE.Vector3(x, y, z);
  const rear = P(-0.525, 0.34);
  const front = P(0.525, 0.34);
  const bb = P(-0.05, 0.3);
  const seat = P(-0.2, 0.86);
  const head = P(0.38, 0.9);
  const headLow = P(0.42, 0.74);
  for (const s of [-1, 1]) {
    rod(frame, rear.clone().setZ(s * 0.05), bb.clone().setZ(s * 0.02), 0.012);
    rod(frame, rear.clone().setZ(s * 0.05), seat.clone().setZ(s * 0.015), 0.011);
    rod(frame, headLow.clone().setZ(s * 0.02), front.clone().setZ(s * 0.05), 0.013);
  }
  rod(frame, bb, seat, 0.017);
  rod(frame, seat, head, 0.016);
  rod(frame, bb, headLow, 0.019);
  rod(frame, headLow, head, 0.022);
  // Mudguards.
  for (const c of [rear, front]) frame.add(new THREE.TorusGeometry(0.37, 0.022, 4, 18, Math.PI * 0.75), M(c.x, c.y, 0, 0, 0, c === rear ? Math.PI * 0.2 : Math.PI * 0.05, 1, 1, 0.9));
  kit.lacquer.add(frame.geometry(), m, { color: 0x1e4a3a });
  // Wheels: tyre, rim, hub, spokes.
  for (const c of [rear, front]) {
    kit.paint.add(new THREE.TorusGeometry(0.33, 0.02, 6, 28), m.clone().multiply(M(c.x, c.y, 0)), { color: 0x101010 });
    kit.chrome.add(new THREE.TorusGeometry(0.305, 0.008, 4, 28), m.clone().multiply(M(c.x, c.y, 0)));
    kit.chrome.add(new THREE.CylinderGeometry(0.025, 0.025, 0.1, 8).rotateX(Math.PI / 2), m.clone().multiply(M(c.x, c.y, 0)));
    const sp = new Batch();
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const zz = i % 2 ? 0.035 : -0.035;
      rod(sp, P(c.x, c.y, zz), P(c.x + Math.cos(a) * 0.3, c.y + Math.sin(a) * 0.3, 0), 0.0025, 0xffffff, 3);
    }
    kit.fine.add(sp.geometry(), m, { color: 0xb8b8b8 });
  }
  // Saddle, bars, crank, basket.
  const sm = m.clone().multiply(M(-0.24, 0.99, 0));
  rod(kit.chrome, seat, P(-0.23, 0.97), 0.011);
  kit.paint.add(new THREE.SphereGeometry(1, 10, 6), sm.clone().multiply(M(0, 0, 0, 0, 0, 0, 0.13, 0.035, 0.08)), { color: 0x3a2010 });
  rod(kit.chrome, head, P(0.36, 1.03), 0.012);
  kit.chrome.add(new THREE.CylinderGeometry(0.011, 0.011, 0.5, 6).rotateX(Math.PI / 2), m.clone().multiply(M(0.33, 1.04, 0)));
  for (const s of [-1, 1]) kit.paint.add(new THREE.CylinderGeometry(0.017, 0.017, 0.1, 6).rotateX(Math.PI / 2), m.clone().multiply(M(0.31, 1.04, s * 0.22)), { color: 0x2a1a10 });
  kit.chrome.add(new THREE.TorusGeometry(0.09, 0.012, 4, 16), m.clone().multiply(M(bb.x, bb.y, 0.05)));
  rod(kit.chrome, P(bb.x, bb.y, 0.06), P(bb.x + 0.12, bb.y - 0.12, 0.06), 0.01);
  kit.paint.add(new THREE.BoxGeometry(0.09, 0.02, 0.05), m.clone().multiply(M(bb.x + 0.12, bb.y - 0.12, 0.1)), { color: 0x151515 });
  const bk = new Batch();
  const BW = 0.32;
  for (const [u, v] of [
    [0, 1],
    [0, -1],
    [1, 0],
    [-1, 0],
  ])
    bk.add(new THREE.BoxGeometry(u ? 0.012 : BW, 0.18, v ? 0.012 : 0.3), M(0.66 + u * (BW / 2), 0.88, v * 0.15));
  bk.add(new THREE.BoxGeometry(BW, 0.012, 0.3), M(0.66, 0.79, 0));
  kit.paint.add(bk.geometry(), m, { color: 0x8a6a3a });
  kit.print.add(atlasPlane(0.2, 0.28, R.mags[2]).rotateX(-0.3), m.clone().multiply(M(0.64, 0.92, 0.03, Math.PI / 2)));
}

/** The café's back door on the side street: a caged bulb, crates of empties, a barrel under the downpipe, bills on the wall. */
function backDoor(kit: Kit): Street['drips'] {
  const Y = WALK_Y;
  const X = CORNER_X;
  const z = BACK_DOOR.z;
  box(kit.stone, X, Y - 0.02, z - 0.55, X + 0.32, Y + 0.08, z + 0.55, 0x8a857c);
  box(kit.stone, X, Y + 0.08, z - 0.6, X + 0.08, Y + 2.25, z - 0.48, 0xb0a898);
  box(kit.stone, X, Y + 0.08, z + 0.48, X + 0.08, Y + 2.25, z + 0.6, 0xb0a898);
  box(kit.stone, X, Y + 2.25, z - 0.6, X + 0.1, Y + 2.4, z + 0.6, 0xb0a898);
  box(kit.paint, X - 0.02, Y + 0.08, z - 0.48, X + 0.03, Y + 2.25, z + 0.48, 0x2a3a30);
  for (const y of [0.5, 1.4]) box(kit.paint, X + 0.03, Y + y, z - 0.4, X + 0.045, Y + y + 0.6, z + 0.4, 0x324438);
  box(kit.chrome, X + 0.03, Y + 1.05, z + 0.34, X + 0.08, Y + 1.12, z + 0.4, 0xb89040);
  // The bulb in its cage on a bracket.
  const L = LAMP.door;
  kit.iron.add(new THREE.BoxGeometry(0.2, 0.025, 0.025), M(X + 0.1, L.y + 0.18, L.z));
  kit.paint.add(new THREE.ConeGeometry(0.12, 0.08, 14, 1, true), M(L.x, L.y + 0.12, L.z), { color: 0x2a3a30 });
  kit.neon.add(new THREE.SphereGeometry(0.045, 10, 8), M(L.x, L.y, L.z), { color: new THREE.Color(8, 6, 3.2) });
  for (let i = 0; i < 4; i++) kit.iron.add(new THREE.TorusGeometry(0.07, 0.005, 3, 10, Math.PI).rotateZ(-Math.PI / 2), M(L.x, L.y + 0.02, L.z, (i * Math.PI) / 4));
  kit.iron.add(new THREE.TorusGeometry(0.07, 0.005, 3, 12).rotateX(Math.PI / 2), M(L.x, L.y - 0.0, L.z));
  // Crates of empty bottles, stacked.
  const crate = (cx: number, cy: number, cz: number, ry: number) => {
    const m = M(cx, cy, cz, ry);
    const at = (lx: number, ly: number, lz: number) => m.clone().multiply(M(lx, ly, lz));
    for (const s of [-1, 1]) {
      kit.paint.add(new THREE.BoxGeometry(0.5, 0.24, 0.02), at(0, 0.12, s * 0.17), { color: WOOD });
      kit.paint.add(new THREE.BoxGeometry(0.02, 0.24, 0.34), at(s * 0.24, 0.12, 0), { color: WOOD });
    }
    kit.paint.add(new THREE.BoxGeometry(0.5, 0.02, 0.34), at(0, 0.01, 0), { color: 0x3a2412 });
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 3; j++)
        kit.lacquer.add(new THREE.CylinderGeometry(0.03, 0.035, 0.26, 8), at(-0.18 + i * 0.12, 0.15, -0.1 + j * 0.1), { color: (i + j) % 3 ? 0x2a4a1a : 0x5a3008 });
  };
  crate(X + 0.2, Y, -7.95, Math.PI / 2 + 0.05);
  crate(X + 0.2, Y + 0.25, -7.93, Math.PI / 2 - 0.08);
  crate(X + 0.2, Y, -8.48, Math.PI / 2 + 0.12);
  // A galvanised dustbin by the door, lid askew.
  const db = new THREE.Vector3(X + 0.2, Y, -6.48);
  kit.chrome.add(new THREE.CylinderGeometry(0.2, 0.18, 0.62, 16, 1, true), M(db.x, db.y + 0.31, db.z), { color: 0x7a7a74 });
  for (const y of [0.12, 0.5]) kit.chrome.add(new THREE.TorusGeometry(0.2, 0.012, 4, 16).rotateX(Math.PI / 2), M(db.x, db.y + y, db.z), { color: 0x6a6a64 });
  kit.chrome.add(new THREE.CylinderGeometry(0.21, 0.22, 0.04, 16), M(db.x, db.y + 0.66, db.z, 0, 0.15, 0.08), { color: 0x8a8a84 });
  kit.paint.add(new THREE.CylinderGeometry(0.18, 0.18, 0.02, 12), M(db.x, db.y + 0.02, db.z), { color: 0x1a1a1a });
  // The barrel under the downpipe, brimming.
  const bz = -9.45;
  const brl = new THREE.Vector3(X + 0.24, Y, bz);
  kit.paint.add(lathe([[0, 0], [0.22, 0], [0.26, 0.25], [0.27, 0.45], [0.26, 0.65], [0.23, 0.88], [0.205, 0.88], [0, 0.88]], 18), M(brl.x, brl.y, brl.z), { color: 0x4a2c14 });
  for (const y of [0.12, 0.45, 0.78]) kit.iron.add(new THREE.TorusGeometry(y === 0.45 ? 0.27 : 0.245, 0.012, 4, 20).rotateX(Math.PI / 2), M(brl.x, brl.y + y, brl.z));
  kit.lacquer.add(new THREE.CircleGeometry(0.215, 18).rotateX(-Math.PI / 2), M(brl.x, brl.y + 0.875, brl.z), { color: 0x0a0c0e });
  // The downpipe from the roof's gutter, bracketed to the wall, its shoe over the barrel.
  const TOP = WALK_Y + 11.0;
  kit.iron.add(new THREE.CylinderGeometry(0.05, 0.05, TOP - 0.3 - (Y + 1.2), 8), M(X + 0.07, (TOP - 0.3 + Y + 1.2) / 2, bz));
  for (let y = Y + 1.6; y < TOP - 0.5; y += 1.8) kit.iron.add(new THREE.BoxGeometry(0.08, 0.04, 0.14), M(X + 0.05, y, bz));
  kit.iron.add(new THREE.CylinderGeometry(0.05, 0.06, 0.22, 8).rotateZ(-0.6), M(X + 0.13, Y + 1.12, bz));
  kit.iron.add(new THREE.BoxGeometry(0.16, 0.1, 0.4), M(X + 0.06, TOP - 0.3, bz));
  // Bills pasted on the wall between the door and the barrel; older ones half torn beneath.
  const bills: [number, number, number, number][] = [
    [-8.55, 1.55, 0, 0],
    [-7.95, 1.62, 1, 0.03],
    [-8.3, 2.25, 2, -0.02],
    [-9.0, 1.5, 3, 0.01],
  ];
  bills.forEach(([bz2, by, i, rot]) => kit.print.add(atlasPlane(0.56, 0.81, R.bills[i]), M(X + 0.006 + i * 0.001, Y + by, bz2, Math.PI / 2, 0, rot)));
  kit.grime.add(new THREE.PlaneGeometry(0.9, 1.6), M(X + 0.003, Y + 0.8, bz + 0.1, Math.PI / 2));
  return [
    // The downpipe pouring into the barrel, and the barrel brimming over on the pavement side.
    { a: new THREE.Vector3(X + 0.2, Y + 1.06, bz), b: new THREE.Vector3(X + 0.2, Y + 1.06, bz), n: 18, floor: Y + 0.87, period: [0.18, 0.3] },
    { a: new THREE.Vector3(X + 0.48, Y + 0.86, bz - 0.12), b: new THREE.Vector3(X + 0.48, Y + 0.86, bz + 0.12), n: 9, floor: Y, period: [0.35, 0.9] },
  ];
}

/** Overhead wire for the trams: two span wires from poles on the front pavement to rosettes on the facades. */
function tramWires(kit: Kit): void {
  const Y = WALK_Y;
  const top = Y + 6.4;
  const wireY = STREET_Y + 5.55;
  const poles = [-5.6, 2.1];
  const pz = FRONT_KERB + 0.42;
  for (const x of poles) {
    kit.iron.add(lathe([[0, 0], [0.16, 0], [0.16, 0.1], [0.12, 0.18], [0.1, 0.5], [0.075, 0.6], [0, 0.6]], 10), M(x, Y, pz));
    kit.iron.add(new THREE.CylinderGeometry(0.05, 0.075, top - Y - 0.4, 8), M(x, Y + (top - Y - 0.4) / 2 + 0.4, pz));
    kit.iron.add(new THREE.SphereGeometry(0.075, 8, 6), M(x, top + 0.05, pz));
    for (const y of [1.0, top - Y - 0.4]) kit.iron.add(new THREE.TorusGeometry(0.075, 0.015, 4, 10).rotateX(Math.PI / 2), M(x, Y + y, pz));
    // The rosette on the far facade.
    kit.iron.add(new THREE.CylinderGeometry(0.1, 0.1, 0.05, 10).rotateX(Math.PI / 2), M(x, top - 0.05, FACADE_Z + (x < 1.5 ? 0.22 : 0.02)));
    const a = new THREE.Vector3(x, top - 0.1, pz);
    const b = new THREE.Vector3(x, top - 0.05, FACADE_Z + 0.25);
    kit.iron.add(tubeAlong(catenary(a, b, 0.25, 20), 0.008, 3));
    // A dropper and a hanger holding the contact wire.
    rod(kit.iron, new THREE.Vector3(x, top - 0.36, 3.9), new THREE.Vector3(x, wireY, 3.9), 0.008);
    kit.paint.add(new THREE.BoxGeometry(0.06, 0.08, 0.06), M(x, top - 0.34, 3.9), { color: 0x2a2826 });
  }
  // The contact wire runs the length of the boulevard, sagging a little between its hangers.
  const pts: THREE.Vector3[] = [];
  const xs = [-HALF, ...poles, HALF];
  for (let i = 0; i < xs.length - 1; i++) {
    const seg = catenary(new THREE.Vector3(xs[i], wireY + (i === 0 ? -0.05 : 0), 3.9), new THREE.Vector3(xs[i + 1], wireY + (i === xs.length - 2 ? -0.05 : 0), 3.9), 0.08, 16);
    pts.push(...(i === 0 ? seg : seg.slice(1)));
  }
  kit.chrome.add(tubeAlong(pts, 0.009, 4), null, { color: 0x6a5a40 });
  void BACK_Z;
}

/**
 * Street furniture and life: the kiosk, the telephone box, a bicycle on the west lamp, bins, the tram's overhead
 * wire, the café's back door, litter in the gutter.
 */
export function buildStreet(kit: Kit): Street {
  kiosk(kit);
  phoneBox(kit);
  // The bicycle leans on the west lamp's post, its bars against the iron.
  const bm = new THREE.Matrix4().compose(new THREE.Vector3(LAMP.west.x - 1.0, WALK_Y, LAMP.west.z - 0.12), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.13, 0.05, 0, 'YXZ')), new THREE.Vector3(1, 1, 1));
  bicycle(kit, bm);
  const drips = backDoor(kit);
  tramWires(kit);
  // A second litter bin, by the east lamp.
  const bin = new THREE.Vector3(4.55, WALK_Y, 7.72);
  kit.iron.add(new THREE.CylinderGeometry(0.2, 0.17, 0.62, 14, 1, true), M(bin.x, bin.y + 0.31, bin.z));
  for (const y of [0.05, 0.3, 0.6]) kit.iron.add(new THREE.TorusGeometry(0.19, 0.015, 4, 16).rotateX(Math.PI / 2), M(bin.x, bin.y + y, bin.z));
  kit.paint.add(new THREE.CylinderGeometry(0.17, 0.17, 0.02, 12), M(bin.x, bin.y + 0.02, bin.z), { color: 0x1a1a1a });
  kit.print.add(atlasPlane(0.3, 0.2, R.paper), M(bin.x + 0.05, bin.y + 0.6, bin.z + 0.02, 0.4, -0.6, 0.3));
  // Litter: a soaked newspaper in the gutter, balls of paper, leaves.
  kit.print.add(atlasPlane(0.48, 0.32, R.paper).rotateX(-Math.PI / 2), M(-3.6, STREET_Y + 0.006, FRONT_KERB - 0.28, 0.4));
  kit.print.add(atlasPlane(0.34, 0.22, R.paper).rotateX(-Math.PI / 2), M(5.4, STREET_Y + 0.006, 0.55, -0.7));
  const crumple = new THREE.IcosahedronGeometry(0.05, 0);
  for (const [x, zz] of [
    [-1.2, 7.0],
    [-6.9, 6.98],
    [2.4, 0.5],
    [7.9, -2.2],
    [-8.4, 0.52],
  ])
    kit.fine.add(crumple, M(x, STREET_Y + 0.035, zz, x * 3, x, zz), { color: 0xd8d2c0 });
  for (let i = 0; i < 26; i++) {
    const k = Math.sin(i * 12.9898) * 43758.5453;
    const f = k - Math.floor(k);
    const x = -9 + ((i * 0.731) % 1) * 18;
    const onFront = i % 2 === 0;
    const zz = onFront ? FRONT_KERB - 0.1 - f * 0.4 : 0.4 + f * 0.3;
    kit.fine.add(new THREE.CircleGeometry(0.045, 5).rotateX(-Math.PI / 2), M(x, STREET_Y + 0.005, zz, f * 6), { color: f < 0.5 ? 0x6a3a12 : 0x8a5a1a });
  }
  return {
    seller: new THREE.Vector3(KIOSK.x + 0.1, WALK_Y + 0.16, KIOSK.z - 0.05),
    browser: new THREE.Vector3(KIOSK.x + 1.32, WALK_Y, KIOSK.z + 0.12),
    caller: new THREE.Vector3(PHONE.x + 0.04, WALK_Y + 0.1, PHONE.z + 0.06),
    drips: [...drips, { a: new THREE.Vector3(KIOSK.x - 0.85, WALK_Y + 2.32, KIOSK.z + 0.82), b: new THREE.Vector3(KIOSK.x + 0.85, WALK_Y + 2.32, KIOSK.z + 0.82), n: 10, floor: WALK_Y }],
  };
}

/** Pools of light thrown on the wet ground by lamps too small to light the scene themselves. */
export function lightPools(shared: SharedUniforms, pools: { p: THREE.Vector3; r: number; color: [number, number, number] }[]): THREE.Mesh {
  const b = new Batch();
  for (const pl of pools) b.add(new THREE.PlaneGeometry(pl.r * 2, pl.r * 2).rotateX(-Math.PI / 2), M(pl.p.x, pl.p.y + 0.009, pl.p.z), { color: new THREE.Color(...pl.color) });
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...shared },
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
varying vec2 vUv;
varying vec3 vCol;
varying vec3 vWorld;
void main() {
  vUv = uv;
  vCol = color;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`,
    fragmentShader: /* glsl */ `
uniform sampler2D tDepth;
uniform vec2 uResolution, uNearFar;
uniform float uInReflection;
varying vec2 vUv;
varying vec3 vCol;
varying vec3 vWorld;
${DEPTH_GLSL}
void main() {
  float r = length(vUv - 0.5) * 2.0;
  float k = (1.0 - smoothstep(0.0, 1.0, r)) / (1.0 + r * r * 6.0);
  float soft = 1.0;
  if (uInReflection < 0.5) {
    float scene = viewDist(texture2D(tDepth, gl_FragCoord.xy / max(uResolution, vec2(1.0))).r, uNearFar.x, uNearFar.y);
    float me = viewDist(gl_FragCoord.z, uNearFar.x, uNearFar.y);
    soft = clamp(1.0 - abs(scene - me) / 0.08, 0.0, 1.0);
  }
  gl_FragColor = vec4(vCol * k * soft, 1.0);
}`,
  });
  const m = new THREE.Mesh(b.geometry(), mat);
  m.layers.set(LAYER_FX);
  m.renderOrder = 1;
  m.frustumCulled = false;
  return m;
}
