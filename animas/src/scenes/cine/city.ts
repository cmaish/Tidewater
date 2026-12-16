import * as THREE from 'three';
import { Batch, M, lathe } from '../../common';
import { NEON } from './cinema';
import { arc, box, tube, type Kit } from './kit';
import { AWNING, BACK_KERB, BACK_Z, CAFE_ROOM, CAFE_X0, CINE_X1, CORNER_X, FACADE_Z, FRONT_KERB, HALF, LAMP, SIDE_KERB, STREET_Y, WALK_Y } from './layout';
import { R, atlasPlane } from './paint';
import { DRAIN } from './wet';

const BRICK_DARK = 0x5e2e22;
const SHOP_GREEN = 0x173a2c;

export interface Ground {
  asphalt: Batch;
  setts: Batch;
  flags: Batch;
}

/** The roadway (asphalt, a band of setts with the tram rails), the pavements, kerbs, a manhole and a drain. */
export function buildGround(kit: Kit): Ground & { manhole: THREE.Vector3 } {
  const asphalt = new Batch();
  const setts = new Batch();
  const flags = new Batch();
  const B = STREET_Y - 0.3;
  const TRAM0 = 2.85;
  const TRAM1 = 4.95;
  box(asphalt, -HALF, B, BACK_KERB, HALF, STREET_Y, TRAM0, 0xffffff, 0.35);
  box(asphalt, -HALF, B, TRAM1, HALF, STREET_Y, FRONT_KERB, 0xffffff, 0.35);
  box(asphalt, SIDE_KERB, B, -HALF, HALF, STREET_Y, BACK_KERB, 0xffffff, 0.35);
  box(setts, -HALF, B, TRAM0, HALF, STREET_Y, TRAM1, 0xffffff, 0.9);
  // Pavements (flags) and kerbstones.
  const K = 0.22;
  box(flags, -HALF, B, -HALF, SIDE_KERB - K, WALK_Y, BACK_KERB - K, 0xffffff, 0.55);
  box(flags, -HALF, B, FRONT_KERB + K, HALF, WALK_Y, HALF, 0xffffff, 0.55);
  box(kit.stone, -HALF, B, BACK_KERB - K, SIDE_KERB, WALK_Y, BACK_KERB, 0x9a968e, 1.2);
  box(kit.stone, SIDE_KERB - K, B, -HALF, SIDE_KERB, WALK_Y, BACK_KERB - K, 0x9a968e, 1.2);
  box(kit.stone, -HALF, B, FRONT_KERB, HALF, WALK_Y, FRONT_KERB + K, 0x9a968e, 1.2);
  // Tram rails, polished by the wheels, and the grooves beside them.
  for (const z of [3.18, 4.62]) {
    box(kit.chrome, -HALF, STREET_Y - 0.03, z - 0.035, HALF, STREET_Y + 0.012, z + 0.035, 0x8c8a86);
    box(kit.paint, -HALF, STREET_Y - 0.03, z + 0.035, HALF, STREET_Y + 0.003, z + 0.07, 0x0a0a0a);
  }
  // A manhole cover.
  const manhole = new THREE.Vector3(-2.3, STREET_Y, 5.9);
  kit.iron.add(new THREE.CylinderGeometry(0.4, 0.4, 0.03, 28), M(manhole.x, STREET_Y + 0.004, manhole.z));
  for (const r of [0.18, 0.3]) kit.iron.add(new THREE.TorusGeometry(r, 0.012, 4, 28).rotateX(Math.PI / 2), M(manhole.x, STREET_Y + 0.02, manhole.z));
  for (let i = 0; i < 4; i++) kit.iron.add(new THREE.BoxGeometry(0.7, 0.012, 0.025), M(manhole.x, STREET_Y + 0.02, manhole.z, (i * Math.PI) / 4));
  // The drain grate in the gutter, and the slot in the kerb above it.
  kit.iron.add(new THREE.BoxGeometry(0.62, 0.02, 0.32), M(DRAIN.x, STREET_Y + 0.004, DRAIN.z));
  for (let i = 0; i < 7; i++) kit.paint.add(new THREE.BoxGeometry(0.05, 0.01, 0.26), M(DRAIN.x - 0.24 + i * 0.08, STREET_Y + 0.012, DRAIN.z), { color: 0x000000 });
  box(kit.paint, DRAIN.x - 0.32, STREET_Y + 0.01, BACK_KERB - 0.01, DRAIN.x + 0.32, STREET_Y + 0.1, BACK_KERB + 0.004, 0x000000);
  return { asphalt, setts, flags, manhole };
}

/** A street lamp of the boulevard: fluted shaft, a ringed collar, an acorn globe of frosted glass. */
function streetLamp(kit: Kit, base: THREE.Vector3, h: number, glow: THREE.Color): void {
  kit.iron.add(lathe([[0, 0], [0.2, 0], [0.2, 0.08], [0.15, 0.14], [0.13, 0.4], [0.09, 0.48], [0.08, 0.62], [0, 0.62]], 8), M(base.x, base.y, base.z));
  kit.iron.add(new THREE.CylinderGeometry(0.045, 0.065, h - 1.05, 8), M(base.x, base.y + 0.6 + (h - 1.05) / 2, base.z));
  for (const y of [0.7, h - 0.5]) kit.iron.add(new THREE.TorusGeometry(0.07, 0.02, 6, 12).rotateX(Math.PI / 2), M(base.x, base.y + y, base.z));
  kit.iron.add(lathe([[0, 0], [0.06, 0], [0.12, 0.1], [0.16, 0.16], [0.14, 0.2], [0, 0.2]], 12), M(base.x, base.y + h - 0.45, base.z));
  kit.neon.add(lathe([[0, 0], [0.12, 0], [0.17, 0.1], [0.18, 0.22], [0.14, 0.34], [0.07, 0.42], [0, 0.44]], 14), M(base.x, base.y + h - 0.25, base.z), { color: glow });
  kit.iron.add(lathe([[0, 0], [0.09, 0], [0.06, 0.05], [0.02, 0.12], [0, 0.18]], 10), M(base.x, base.y + h + 0.18, base.z));
}

/** A window of the apartments: the room behind it (interior-mapped), glass, a stone sill and lintel, dark reveals, and the grime the sill sheds. */
function flatWindow(kit: Kit, m: THREE.Matrix4, w: number, h: number, kind: number, seed: number, lum: number): void {
  const at = (x: number, y: number, z: number) => m.clone().multiply(M(x, y, z));
  kit.rooms.add(new THREE.PlaneGeometry(w, h), at(0, 0, 0.004), { color: new THREE.Color(kind, seed, lum) });
  kit.glass.add(new THREE.PlaneGeometry(w, h), at(0, 0, 0.03));
  kit.stone.add(new THREE.BoxGeometry(w + 0.22, 0.08, 0.2), at(0, -h / 2 - 0.04, 0.1), { color: 0xc8bea8 });
  kit.stone.add(new THREE.BoxGeometry(w + 0.18, 0.16, 0.08), at(0, h / 2 + 0.08, 0.04), { color: 0xc8bea8 });
  // Reveals: a frame standing proud of the wall, as if the window were set back in its thickness.
  for (const s of [-1, 1]) kit.paint.add(new THREE.BoxGeometry(0.05, h, 0.08), at(s * (w / 2 + 0.025), 0, 0.04), { color: 0x2a1610 });
  kit.paint.add(new THREE.BoxGeometry(w + 0.1, 0.05, 0.08), at(0, h / 2 + 0.025, 0.04), { color: 0x2a1610 });
  kit.paint.add(new THREE.BoxGeometry(w, 0.035, 0.03), at(0, 0, 0.018), { color: 0x2a1c14 });
  kit.paint.add(new THREE.BoxGeometry(0.03, h, 0.03), at(0, 0, 0.018), { color: 0x2a1c14 });
  kit.grime.add(new THREE.PlaneGeometry(w + 0.34, 1.05), at(0, -h / 2 - 0.62, 0.006));
}

export interface Block {
  awning: THREE.BufferGeometry;
  /** The café's windows, for the steamed glass: centre, size, which way they face, whether lettered. */
  panes: { c: THREE.Vector3; w: number; h: number; ry: number; letters: boolean }[];
  /** Drip line along the awning's front. */
  drips: { a: THREE.Vector3; b: THREE.Vector3; n: number; floor: number }[];
  /** Where the newspaper seller stands, sheltered. */
  seller: THREE.Vector3;
}

/**
 * The corner block: Café La Gota on the ground floor (steamed windows, a striped awning, its name in gilt on black
 * glass, a neon cup on the corner), three floors of flats above in brick-red render with a few lit windows, blinds,
 * an iron fire escape down the side street, and a water tank on the roof.
 */
export function buildBlock(kit: Kit): Block {
  const Y = WALK_Y;
  const X0 = CAFE_X0;
  const X1 = CORNER_X;
  const Z1 = FACADE_Z;
  const TOP = Y + 11.0;
  const RM = CAFE_ROOM;
  const brick = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, c: THREE.ColorRepresentation = 0xffffff) => box(kit.brick, x0, y0, z0, x1, y1, z1, c, 1);
  // The brick: the floors above, and round the café's room on the ground floor.
  brick(X0, Y + 2.35, BACK_Z, X1, TOP, Z1);
  brick(X0, Y - 0.05, BACK_Z, X1, Y + 2.35, RM.z0);
  brick(X0, Y - 0.05, RM.z0, RM.x0, Y + 2.35, Z1);
  brick(RM.x1, Y - 0.05, RM.z0, X1, Y + 2.35, -5.95);
  brick(RM.x1, Y - 0.05, -4.05, X1, Y + 2.35, Z1);
  brick(RM.x1, Y - 0.05, -5.95, X1, Y + 0.72, -4.05);
  // The gap between the cinema and the block: a party wall, set back, with a downpipe.
  brick(CINE_X1, Y - 0.05, BACK_Z, X0, Y + 8.4, Z1 - 0.12, 0x8a7a70);
  kit.iron.add(new THREE.CylinderGeometry(0.045, 0.045, 7.3, 8), M((CINE_X1 + X0) / 2, Y + 3.7, Z1 - 0.06));
  kit.iron.add(new THREE.CylinderGeometry(0.06, 0.045, 0.2, 8).rotateX(0.7), M((CINE_X1 + X0) / 2, Y + 0.1, Z1 + 0.02));

  // Ground floor shopfront in green enamel: risers, pilasters, the fascia; a gap for the door.
  const DX0 = 5.97;
  const DX1 = 6.73;
  box(kit.paint, X0, Y, Z1, DX0, Y + 0.7, Z1 + 0.1, SHOP_GREEN);
  box(kit.paint, DX1, Y, Z1, X1, Y + 0.7, Z1 + 0.1, SHOP_GREEN);
  box(kit.paint, X1 - 0.1, Y, -6.4, X1 + 0.1, Y + 0.7, Z1 + 0.1, SHOP_GREEN);
  box(kit.paint, X0, Y + 2.35, Z1, X1, Y + 3.15, Z1 + 0.12, SHOP_GREEN);
  box(kit.paint, X1, Y + 2.35, -6.4, X1 + 0.12, Y + 3.15, Z1, SHOP_GREEN);
  box(kit.paint, DX0, Y + 2.02, Z1, DX1, Y + 2.35, Z1 + 0.1, SHOP_GREEN);
  for (const x of [X0 + 0.15, 3.95, 5.85, X1 - 0.15]) box(kit.paint, x - 0.12, Y + 0.7, Z1, x + 0.12, Y + 2.35, Z1 + 0.14, SHOP_GREEN);
  box(kit.paint, X1, Y + 0.7, -6.3, X1 + 0.14, Y + 2.35, -5.95, SHOP_GREEN);
  box(kit.paint, X1, Y + 0.7, -4.05, X1 + 0.14, Y + 2.35, Z1, SHOP_GREEN);
  // Brass kick strip along the risers.
  box(kit.chrome, X0, Y + 0.02, Z1 + 0.1, DX0, Y + 0.1, Z1 + 0.115);
  box(kit.chrome, DX1, Y + 0.02, Z1 + 0.1, X1, Y + 0.1, Z1 + 0.115);
  const panes: Block['panes'] = [];
  const win = (x0: number, x1: number, letters: boolean) => {
    kit.glass.add(new THREE.PlaneGeometry(x1 - x0, 1.62), M((x0 + x1) / 2, Y + 1.53, Z1 + 0.08));
    box(kit.chrome, x0, Y + 0.7, Z1 + 0.04, x1, Y + 0.74, Z1 + 0.12);
    panes.push({ c: new THREE.Vector3((x0 + x1) / 2, Y + 1.53, Z1 + 0.065), w: x1 - x0, h: 1.62, ry: 0, letters });
  };
  win(X0 + 0.27, 3.83, true);
  win(4.07, 5.73, false);
  // The door: green, half glazed, a brass kick plate and handle.
  box(kit.paint, DX0 + 0.03, Y, Z1 - 0.02, DX1 - 0.03, Y + 2.0, Z1 + 0.03, SHOP_GREEN);
  kit.atlas.add(atlasPlane(0.5, 0.82, R.doorGlass), M((DX0 + DX1) / 2, Y + 1.42, Z1 + 0.035), { color: new THREE.Color(1.2, 1.1, 0.95) });
  kit.glass.add(new THREE.PlaneGeometry(0.5, 0.82), M((DX0 + DX1) / 2, Y + 1.42, Z1 + 0.05));
  box(kit.chrome, DX0 + 0.08, Y + 0.05, Z1 + 0.03, DX1 - 0.08, Y + 0.28, Z1 + 0.04);
  box(kit.chrome, DX1 - 0.13, Y + 0.95, Z1 + 0.03, DX1 - 0.1, Y + 1.15, Z1 + 0.1);
  box(kit.chrome, DX0 + 0.06, Y + 0.98, Z1 + 0.03, DX1 - 0.06, Y + 1.01, Z1 + 0.045);
  // Side window on the side street.
  kit.glass.add(new THREE.PlaneGeometry(1.9, 1.62), M(X1 + 0.08, Y + 1.53, -5.0, Math.PI / 2));
  box(kit.chrome, X1 + 0.04, Y + 0.7, -5.95, X1 + 0.12, Y + 0.74, -4.05);
  panes.push({ c: new THREE.Vector3(X1 + 0.065, Y + 1.53, -5.0), w: 1.9, h: 1.62, ry: Math.PI / 2, letters: false });
  // The name in gilt on black glass, above the awning.
  kit.atlas.add(atlasPlane(3.3, 0.96, R.cafeName), M(4.15, Y + 3.62, Z1 + 0.02), { color: new THREE.Color(1.25, 1.2, 1.1) });
  box(kit.chrome, 2.45, Y + 3.1, Z1, 5.85, Y + 3.14, Z1 + 0.06);
  box(kit.chrome, 2.45, Y + 4.1, Z1, 5.85, Y + 4.14, Z1 + 0.06);
  // Enamel street plates on the corner.
  kit.print.add(atlasPlane(0.78, 0.16, R.plateAv), M(X1 - 0.5, Y + 3.62, Z1 + 0.02));
  kit.print.add(atlasPlane(0.78, 0.16, R.plateCalle), M(X1 + 0.02, Y + 3.62, Z1 - 0.5, Math.PI / 2));

  // String course and cornice.
  box(kit.stone, X0, Y + 3.2, Z1 - 0.02, X1 + 0.08, Y + 3.3, Z1 + 0.08, 0xb8ae98);
  box(kit.stone, X1 - 0.02, Y + 3.2, BACK_Z, X1 + 0.08, Y + 3.3, Z1, 0xb8ae98);
  box(kit.stone, X0, TOP - 0.42, Z1 - 0.02, X1 + 0.16, TOP - 0.2, Z1 + 0.16, 0xb8ae98);
  box(kit.stone, X1 - 0.02, TOP - 0.42, BACK_Z, X1 + 0.16, TOP - 0.2, Z1, 0xb8ae98);
  box(kit.plaster, X0, TOP, Z1 - 0.18, X1, TOP + 0.45, Z1, BRICK_DARK, 0.5);
  box(kit.plaster, X1 - 0.18, TOP, BACK_Z, X1, TOP + 0.45, Z1, BRICK_DARK, 0.5);
  box(kit.plaster, X0, TOP, BACK_Z, X0 + 0.18, TOP + 0.45, Z1, BRICK_DARK, 0.5);
  box(kit.paint, X0 + 0.15, TOP, BACK_Z + 0.1, X1 - 0.15, TOP + 0.03, Z1 - 0.15, 0x2a2826);
  for (const [x, z] of [
    [2.4, -9.2],
    [3.6, -9.2],
  ]) {
    box(kit.brick, x - 0.3, TOP, z - 0.25, x + 0.3, TOP + 1.2, z + 0.25, 0xb0a098, 1);
    box(kit.stone, x - 0.36, TOP + 1.2, z - 0.31, x + 0.36, TOP + 1.3, z + 0.31, 0x8a8478);
  }

  // Flats: three floors of windows on both faces; a few lit.
  const kinds = [
    [2, 0, 5, 2, 1, 3, 2, 2],
    [3, 2, 1, 2, 5, 2, 4, 3],
    [2, 5, 2, 0, 2, 1, 3, 2],
  ];
  for (let f = 0; f < 3; f++) {
    const y = Y + 3.6 + f * 2.75 + 1.5;
    [2.6, 3.85, 5.1, 6.35].forEach((x, i) => {
      const kind = kinds[f][i];
      flatWindow(kit, M(x, y, Z1), 0.82, 1.45, kind, ((f * 8 + i) * 0.137) % 1, kind === 0 || kind === 1 ? 1.25 : 1);
    });
    [-4.35, -5.65, -6.95, -8.25].forEach((z, i) => {
      const kind = kinds[f][4 + i];
      flatWindow(kit, M(X1, y, z, Math.PI / 2), 0.82, 1.45, kind, ((f * 8 + i + 4) * 0.137 + 0.05) % 1, kind === 0 || kind === 1 ? 1.25 : 1);
    });
  }
  // Grime: under the cornice and the string course.
  kit.grime.add(new THREE.PlaneGeometry(X1 - X0, 1.6), M((X0 + X1) / 2, TOP - 1.25, Z1 + 0.004));
  kit.grime.add(new THREE.PlaneGeometry(Z1 - BACK_Z, 1.6), M(X1 + 0.004, TOP - 1.25, (BACK_Z + Z1) / 2, Math.PI / 2));
  kit.grime.add(new THREE.PlaneGeometry(X1 - X0, 0.9), M((X0 + X1) / 2, Y + 3.2 - 0.5, Z1 + 0.13));

  // The fire escape down the side street.
  const FX0 = X1 + 0.02;
  const FX1 = X1 + 0.85;
  const FZ0 = -8.9;
  const FZ1 = -3.95;
  const landings = [0, 1, 2].map((f) => Y + 3.6 + f * 2.75 + 0.6);
  landings.forEach((ly, li) => {
    for (let i = 0; i < 9; i++) box(kit.iron, FX0 + 0.05 + i * 0.095, ly - 0.03, FZ0, FX0 + 0.075 + i * 0.095, ly, FZ1);
    for (let z = FZ0; z <= FZ1 + 0.01; z += 0.83) box(kit.iron, FX0, ly - 0.07, z - 0.025, FX1, ly - 0.03, z + 0.025);
    box(kit.iron, FX1 - 0.03, ly - 0.07, FZ0, FX1, ly - 0.0, FZ1);
    for (const y of [ly + 0.5, ly + 0.95]) box(kit.iron, FX1 - 0.035, y - 0.02, FZ0, FX1, y + 0.02, FZ1);
    for (let z = FZ0; z <= FZ1 + 0.01; z += 0.11) box(kit.iron, FX1 - 0.025, ly, z - 0.008, FX1 - 0.01, ly + 0.95, z + 0.008);
    for (const z of [FZ0, FZ1]) {
      box(kit.iron, FX0, ly + 0.93, z - 0.02, FX1, ly + 0.97, z + 0.02);
      for (let x = FX0 + 0.1; x < FX1; x += 0.11) box(kit.iron, x - 0.008, ly, z - 0.008, x + 0.008, ly + 0.95, z + 0.008);
    }
    // Brackets under the landing.
    for (const z of [FZ0 + 0.3, FZ1 - 0.3]) {
      const a = new THREE.Vector3(FX0, ly - 0.8, z);
      const b = new THREE.Vector3(FX1 - 0.05, ly - 0.06, z);
      const mid = a.clone().add(b).multiplyScalar(0.5);
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
      kit.iron.add(new THREE.BoxGeometry(0.03, a.distanceTo(b), 0.03), new THREE.Matrix4().compose(mid, q, new THREE.Vector3(1, 1, 1)));
    }
    // A flight of stairs up to the next landing.
    if (li < 2) {
      const up = landings[li + 1] - ly;
      const za = li % 2 ? FZ1 - 0.35 : FZ0 + 0.35;
      const zb = li % 2 ? FZ0 + 2.0 : FZ1 - 2.0;
      const a = new THREE.Vector3(0, ly, za);
      const b = new THREE.Vector3(0, ly + up, zb);
      const len = a.distanceTo(b);
      const ang = Math.atan2(up, Math.abs(zb - za)) * Math.sign(zb - za);
      for (const x of [FX0 + 0.22, FX0 + 0.72]) kit.iron.add(new THREE.BoxGeometry(0.03, 0.12, len), M(x, ly + up / 2, (za + zb) / 2, 0, -ang));
      const n = 13;
      for (let s = 1; s < n; s++) {
        const t = s / n;
        kit.iron.add(new THREE.BoxGeometry(0.48, 0.02, 0.2), M(FX0 + 0.47, ly + up * t, za + (zb - za) * t));
      }
      kit.iron.add(new THREE.BoxGeometry(0.025, 0.025, len), M(FX0 + 0.72, ly + up / 2 + 0.85, (za + zb) / 2, 0, -ang));
    }
  });
  // The drop ladder, hauled up out of reach.
  const lx = FX1 - 0.25;
  const lz = FZ1 - 0.5;
  for (const dz of [-0.2, 0.2]) box(kit.iron, lx - 0.015, landings[0] - 2.2, lz + dz - 0.015, lx + 0.015, landings[0] + 0.95, lz + dz + 0.015);
  for (let y = landings[0] - 2.1; y < landings[0] + 0.9; y += 0.28) box(kit.iron, lx - 0.012, y - 0.012, lz - 0.2, lx + 0.012, y + 0.012, lz + 0.2);

  // The water tank on the roof.
  const tk = new THREE.Vector3(5.5, TOP, -7.4);
  for (const [dx, dz] of [
    [-0.55, -0.55],
    [0.55, -0.55],
    [-0.55, 0.55],
    [0.55, 0.55],
  ])
    kit.iron.add(new THREE.CylinderGeometry(0.05, 0.06, 1.3, 6), M(tk.x + dx, tk.y + 0.65, tk.z + dz));
  box(kit.iron, tk.x - 0.75, tk.y + 1.25, tk.z - 0.75, tk.x + 0.75, tk.y + 1.32, tk.z + 0.75);
  kit.paint.add(new THREE.CylinderGeometry(0.85, 0.88, 1.6, 20), M(tk.x, tk.y + 2.12, tk.z), { color: 0x4a3626 });
  for (const y of [1.55, 2.1, 2.65]) kit.iron.add(new THREE.TorusGeometry(0.885, 0.022, 4, 24).rotateX(Math.PI / 2), M(tk.x, tk.y + y, tk.z));
  kit.paint.add(new THREE.ConeGeometry(0.98, 0.55, 20), M(tk.x, tk.y + 3.19, tk.z), { color: 0x2c2420 });
  kit.iron.add(new THREE.SphereGeometry(0.06, 8, 6), M(tk.x, tk.y + 3.5, tk.z));

  // The awning: striped canvas on an iron frame, its valance hanging at the front.
  const ag = new Batch();
  const W = AWNING.x1 - AWNING.x0;
  const yb = AWNING.y + 0.38;
  const dz = AWNING.z1 - Z1;
  const slope = Math.hypot(dz, yb - AWNING.y);
  const ang = Math.atan2(yb - AWNING.y, dz);
  ag.add(new THREE.PlaneGeometry(W, slope), M((AWNING.x0 + AWNING.x1) / 2, (yb + AWNING.y) / 2, (Z1 + AWNING.z1) / 2, 0, -Math.PI / 2 + ang));
  ag.add(new THREE.PlaneGeometry(W, 0.26), M((AWNING.x0 + AWNING.x1) / 2, AWNING.y - 0.13, AWNING.z1));
  for (const x of [AWNING.x0, AWNING.x1]) {
    const tri = new THREE.BufferGeometry();
    tri.setAttribute('position', new THREE.Float32BufferAttribute([x, yb, Z1, x, AWNING.y, AWNING.z1, x, AWNING.y - 0.26, AWNING.z1, x, AWNING.y - 0.26, AWNING.z1, x, AWNING.y - 0.26, Z1 + 0.6, x, yb, Z1], 3));
    tri.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 1, 0.9, 1, 0.9, 0.2, 0.9, 0, 1], 2));
    tri.computeVertexNormals();
    ag.add(tri);
  }
  for (const x of [AWNING.x0 + 0.05, (AWNING.x0 + AWNING.x1) / 2, AWNING.x1 - 0.05]) {
    const a = new THREE.Vector3(x, yb - 0.55, Z1);
    const b = new THREE.Vector3(x, AWNING.y - 0.02, AWNING.z1 + 0.02);
    const mid = a.clone().add(b).multiplyScalar(0.5);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    kit.iron.add(new THREE.CylinderGeometry(0.015, 0.015, a.distanceTo(b), 5), new THREE.Matrix4().compose(mid, q, new THREE.Vector3(1, 1, 1)));
  }
  kit.iron.add(new THREE.CylinderGeometry(0.02, 0.02, W, 6).rotateZ(Math.PI / 2), M((AWNING.x0 + AWNING.x1) / 2, AWNING.y, AWNING.z1));

  // The neon cup on the corner, on a bracket over both streets.
  const cup = LAMP.cup;
  const cm = M(cup.x, cup.y, cup.z, Math.PI / 4);
  kit.iron.add(new THREE.BoxGeometry(0.05, 0.05, 0.95), M(X1 + 0.3, cup.y + 0.62, Z1 + 0.3, Math.PI / 4));
  kit.iron.add(new THREE.BoxGeometry(0.04, 0.04, 1.1), M(X1 + 0.3, cup.y + 0.2, Z1 + 0.3, Math.PI / 4, 0.5));
  for (const u of [-0.25, 0.25]) kit.iron.add(new THREE.BoxGeometry(0.015, 0.16, 0.015), cm.clone().multiply(M(u, 0.55, 0)));
  kit.lacquer.add(new THREE.CylinderGeometry(0.5, 0.5, 0.06, 28).rotateX(Math.PI / 2), cm, { color: 0x07090a });
  kit.chrome.add(new THREE.TorusGeometry(0.5, 0.02, 6, 32), cm);
  for (const side of [-1, 1]) {
    const at = (u: number, v: number) => new THREE.Vector3(u, v, side * 0.06).applyMatrix4(cm);
    tube(
      kit.neon,
      [[-0.22, 0.12], [-0.2, -0.08], ...arc(0, -0.08, 0.2, 0.14, Math.PI, Math.PI * 2, 8), [0.2, -0.08], [0.22, 0.12], [-0.22, 0.12]].map(([u, v]) => at(u * side, v)),
      0.016,
      NEON.teal,
    );
    tube(
      kit.neon,
      arc(0.24, -0.02, 0.08, 0.07, Math.PI / 2, -Math.PI / 2, 8).map(([u, v]) => at(u * side, v)),
      0.014,
      NEON.teal,
    );
    tube(
      kit.neon,
      [
        [-0.3, -0.27],
        [0.3, -0.27],
      ].map(([u, v]) => at(u * side, v)),
      0.014,
      NEON.teal,
    );
    for (const sx of [-0.1, 0, 0.1]) {
      const pts: [number, number][] = [];
      for (let i = 0; i <= 8; i++) pts.push([sx + Math.sin(i * 0.9 + sx * 20) * 0.03, 0.17 + i * 0.022]);
      tube(
        kit.neon,
        pts.map(([u, v]) => at(u * side, v)),
        0.011,
        NEON.white,
      );
    }
  }

  // Street furniture on the front pavement: lamps, a hydrant, a pillar box, a bin.
  streetLamp(kit, new THREE.Vector3(LAMP.west.x, WALK_Y, LAMP.west.z), LAMP.west.y - WALK_Y, new THREE.Color(7, 4.6, 2.2));
  streetLamp(kit, new THREE.Vector3(LAMP.east.x, WALK_Y, LAMP.east.z), LAMP.east.y - WALK_Y, new THREE.Color(7, 4.6, 2.2));
  streetLamp(kit, new THREE.Vector3(LAMP.corner.x, WALK_Y, LAMP.corner.z), LAMP.corner.y - WALK_Y, new THREE.Color(4.5, 6.5, 7));
  const hy = new THREE.Vector3(0.6, WALK_Y, 7.75);
  kit.paint.add(new THREE.CylinderGeometry(0.1, 0.12, 0.5, 12), M(hy.x, hy.y + 0.25, hy.z), { color: 0x8a1410 });
  kit.paint.add(new THREE.SphereGeometry(0.11, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), M(hy.x, hy.y + 0.5, hy.z), { color: 0x8a1410 });
  kit.paint.add(new THREE.CylinderGeometry(0.045, 0.045, 0.34, 8).rotateZ(Math.PI / 2), M(hy.x, hy.y + 0.36, hy.z), { color: 0x7a120e });
  kit.paint.add(new THREE.CylinderGeometry(0.14, 0.14, 0.04, 12), M(hy.x, hy.y + 0.02, hy.z), { color: 0x6a100c });
  const pb = new THREE.Vector3(-9.0, WALK_Y, 7.8);
  kit.paint.add(new THREE.CylinderGeometry(0.22, 0.24, 1.05, 18), M(pb.x, pb.y + 0.53, pb.z), { color: 0x7a1012 });
  kit.paint.add(new THREE.SphereGeometry(0.23, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2), M(pb.x, pb.y + 1.05, pb.z), { color: 0x7a1012 });
  kit.paint.add(new THREE.BoxGeometry(0.2, 0.03, 0.05), M(pb.x, pb.y + 0.85, pb.z + 0.21), { color: 0x050505 });
  kit.chrome.add(new THREE.CylinderGeometry(0.245, 0.245, 0.04, 18), M(pb.x, pb.y + 0.95, pb.z), { color: 0xb8902a });
  const bin = new THREE.Vector3(-2.6, WALK_Y, 7.72);
  kit.iron.add(new THREE.CylinderGeometry(0.2, 0.17, 0.62, 14, 1, true), M(bin.x, bin.y + 0.31, bin.z));
  for (const y of [0.05, 0.3, 0.6]) kit.iron.add(new THREE.TorusGeometry(0.19, 0.015, 4, 16).rotateX(Math.PI / 2), M(bin.x, bin.y + y, bin.z));
  kit.paint.add(new THREE.CylinderGeometry(0.17, 0.17, 0.02, 12), M(bin.x, bin.y + 0.02, bin.z), { color: 0x1a1a1a });

  return {
    awning: ag.geometry(),
    panes,
    drips: [{ a: new THREE.Vector3(AWNING.x0 + 0.05, AWNING.y - 0.26, AWNING.z1 + 0.02), b: new THREE.Vector3(AWNING.x1 - 0.05, AWNING.y - 0.26, AWNING.z1 + 0.02), n: 20, floor: WALK_Y }],
    seller: new THREE.Vector3(2.75, WALK_Y, -2.75),
  };
}
