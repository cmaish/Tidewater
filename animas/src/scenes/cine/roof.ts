import * as THREE from 'three';
import { Batch, M, lathe } from '../../common';
import { box, type Kit } from './kit';
import { CAFE_X0, CORNER_X, FACADE_Z, WALK_Y } from './layout';
import { rod } from './street';

/** A pigeon hunched against the rain, facing +z, its feet at the origin. */
function pigeon(seed: number): THREE.BufferGeometry {
  const b = new Batch();
  const grey = new THREE.Color(0x5e636e).multiplyScalar(0.85 + (seed % 0.3));
  const dark = new THREE.Color(0x33373e);
  b.add(new THREE.SphereGeometry(1, 10, 8), M(0, 0.075, 0, 0, -0.25, 0, 0.075, 0.068, 0.13), { color: grey });
  b.add(new THREE.SphereGeometry(1, 8, 6), M(0, 0.12, 0.07, 0, 0.3, 0, 0.05, 0.05, 0.05), { color: 0x3c4a48 });
  b.add(new THREE.SphereGeometry(0.034, 8, 6), M(0, 0.155, 0.1), { color: grey });
  b.add(new THREE.ConeGeometry(0.008, 0.03, 4).rotateX(Math.PI / 2), M(0, 0.15, 0.14), { color: 0x2a2420 });
  b.add(new THREE.BoxGeometry(0.06, 0.012, 0.1), M(0, 0.06, -0.15, 0, 0.35, 0), { color: dark });
  for (const s of [-1, 1]) {
    b.add(new THREE.SphereGeometry(1, 8, 6), M(s * 0.05, 0.085, -0.02, 0, -0.3, 0, 0.03, 0.045, 0.1), { color: grey.clone().multiplyScalar(0.8) });
    b.add(new THREE.BoxGeometry(0.035, 0.006, 0.012), M(s * 0.055, 0.1, -0.04, 0, -0.3, 0), { color: dark });
    b.add(new THREE.CylinderGeometry(0.004, 0.004, 0.03, 3), M(s * 0.02, 0.012, 0.0), { color: 0x9a3a3a });
  }
  return b.geometry();
}

/**
 * The roofs: chimney pots, aerials, a stair hut and a skylight on the corner block, a duct and a hut on the
 * cinema's, a ladder up the tower's back; and pigeons sheltering on the cornice, the fire escape and the sills.
 */
export function buildRoofs(kit: Kit): { smoke: THREE.Vector3 } {
  const Y = WALK_Y;
  const TOP = Y + 11.0;
  const ROOF = Y + 7.6;
  // Chimney pots, three to a stack, in terracotta.
  const pot = lathe([[0, 0], [0.11, 0], [0.12, 0.05], [0.09, 0.12], [0.085, 0.36], [0.11, 0.4], [0.1, 0.44], [0.07, 0.44], [0.0, 0.43]], 10);
  for (const x of [2.4, 3.6])
    for (const dx of [-0.17, 0, 0.17]) kit.paint.add(pot, M(x + dx, TOP + 1.3, -9.2 + (dx === 0 ? 0.05 : -0.04), 0, 0, 0, 1, 0.85 + Math.abs(dx) * 1.5, 1), { color: 0x8a4a2a });
  // The stair hut, with its door and a dim bulb.
  box(kit.plaster, 2.4, TOP, -6.9, 3.7, TOP + 2.1, -5.6, 0x7a4a3a, 0.5);
  box(kit.paint, 2.35, TOP + 2.1, -6.95, 3.75, TOP + 2.18, -5.55, 0x2a2826);
  box(kit.paint, 2.75, TOP, -5.62, 3.35, TOP + 1.85, -5.58, 0x2a3a30);
  kit.neon.add(new THREE.SphereGeometry(0.035, 8, 6), M(3.05, TOP + 1.98, -5.52), { color: new THREE.Color(3, 2.3, 1.2) });
  // A skylight: a hipped frame of glass.
  const sk = new THREE.Vector3(4.3, TOP, -8.8);
  box(kit.paint, sk.x - 0.55, sk.y, sk.z - 0.45, sk.x + 0.55, sk.y + 0.25, sk.z + 0.45, 0x2a2826);
  const glassRoof = new THREE.ConeGeometry(0.72, 0.4, 4, 1, true).rotateY(Math.PI / 4);
  kit.glass.add(glassRoof, M(sk.x, sk.y + 0.45, sk.z, 0, 0, 0, 1, 1, 0.82));
  kit.lacquer.add(glassRoof, M(sk.x, sk.y + 0.448, sk.z, 0, 0, 0, 0.99, 1, 0.81), { color: 0x101214 });
  // Aerials: a mast with three crossbars, guyed to the parapet.
  const aerial = (base: THREE.Vector3, h: number, ry: number) => {
    rod(kit.iron, base, base.clone().add(new THREE.Vector3(0, h, 0)), 0.018);
    for (let i = 0; i < 3; i++) {
      const y = base.y + h - 0.1 - i * 0.32;
      const w = 0.9 - i * 0.2;
      kit.iron.add(new THREE.CylinderGeometry(0.008, 0.008, w, 4).rotateZ(Math.PI / 2), M(base.x, y, base.z, ry));
      for (const s of [-1, 1]) kit.iron.add(new THREE.CylinderGeometry(0.006, 0.006, 0.18, 3), M(base.x + Math.cos(ry) * s * w * 0.45, y + 0.06, base.z - Math.sin(ry) * s * w * 0.45));
    }
    for (const a of [0.6, 2.7, 4.6]) rod(kit.iron, base.clone().add(new THREE.Vector3(0, h * 0.6, 0)), base.clone().add(new THREE.Vector3(Math.cos(a) * 1.0, 0.02, Math.sin(a) * 1.0)), 0.004, 0xffffff, 3);
  };
  aerial(new THREE.Vector3(6.2, TOP, -5.0), 2.4, 0.3);
  aerial(new THREE.Vector3(-8.0, ROOF + 1.16, -8.6), 1.9, -0.4);
  // The cinema's roof: an exit hut and a galvanised duct from the projection house.
  box(kit.plaster, -0.6, ROOF, -8.2, 0.7, ROOF + 1.9, -6.9, 0xc8b690, 0.5);
  box(kit.paint, -0.65, ROOF + 1.9, -8.25, 0.75, ROOF + 1.97, -6.85, 0x2a2826);
  box(kit.paint, -0.25, ROOF, -6.92, 0.35, ROOF + 1.7, -6.88, 0x3a2a22);
  box(kit.chrome, -6.9, ROOF + 0.5, -8.7, -2.0, ROOF + 0.85, -8.35, 0x8a8a86);
  box(kit.chrome, -6.9, ROOF + 0.03, -8.7, -6.55, ROOF + 0.85, -8.35, 0x8a8a86);
  for (let x = -6.3; x < -2.0; x += 1.1) box(kit.iron, x, ROOF, -8.6, x + 0.05, ROOF + 0.5, -8.45);
  // A ladder up the back of the tower.
  for (const dx of [-0.22, 0.22]) box(kit.iron, -4.1 + dx - 0.02, ROOF, -8.53, -4.1 + dx + 0.02, Y + 9.6, -8.49);
  for (let y = ROOF + 0.3; y < Y + 9.5; y += 0.3) box(kit.iron, -4.32, y, -8.53, -3.88, y + 0.025, -8.5);
  // Potted geraniums and a tin bucket on the fire escape's landings.
  for (const [f, z] of [
    [0, -6.3],
    [0, -6.0],
    [1, -8.2],
    [2, -4.6],
  ]) {
    const ly = Y + 3.6 + f * 2.75 + 0.6;
    kit.paint.add(lathe([[0, 0], [0.07, 0], [0.09, 0.14], [0, 0.14]], 8), M(CORNER_X + 0.3, ly, z), { color: 0x9a4a2a });
    kit.paint.add(new THREE.IcosahedronGeometry(0.1, 0), M(CORNER_X + 0.3, ly + 0.2, z), { color: 0x2a4a1a });
    kit.neon.add(new THREE.IcosahedronGeometry(0.03, 0), M(CORNER_X + 0.32, ly + 0.28, z + 0.04), { color: new THREE.Color(0.35, 0.02, 0.03) });
  }

  // Pigeons, out of the rain.
  const perches: [number, number, number, number][] = [
    [2.3, TOP - 0.2, FACADE_Z + 0.07, 0.1],
    [2.52, TOP - 0.2, FACADE_Z + 0.08, -0.4],
    [4.95, TOP - 0.2, FACADE_Z + 0.06, 0.3],
    [6.65, TOP - 0.2, FACADE_Z + 0.07, 1.2],
    [CORNER_X + 0.08, TOP - 0.2, -6.1, Math.PI / 2],
    [CORNER_X + 0.4, Y + 4.2, -5.2, 2.6],
    [CORNER_X + 0.55, Y + 4.2, -5.45, -2.2],
    [CORNER_X + 0.35, Y + 6.95, -7.9, 0.8],
    [3.85, Y + 3.6 + 2.75 + 1.5 - 0.725 - 0.04, FACADE_Z + 0.08, 0.0],
    [5.2, TOP + 1.32, -6.7, 0.4],
    [5.85, TOP + 1.32, -6.7, -0.6],
    [CAFE_X0 + 0.25, TOP + 0.45, FACADE_Z - 0.1, 0.2],
    [-8.3, Y + 7.6 + 0.35, FACADE_Z - 0.06, 0.5],
    [-0.9, Y + 7.6 + 0.35, FACADE_Z - 0.07, -0.2],
  ];
  perches.forEach(([x, y, z, ry], i) => kit.fine.add(pigeon(i * 0.137), M(x, y, z, ry, 0, 0, 0.9 + ((i * 0.31) % 0.25))));
  return { smoke: new THREE.Vector3(2.4, TOP + 1.3 + 0.44, -9.2 + 0.05) };
}
