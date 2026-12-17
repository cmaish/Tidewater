import { THREE, Batch, M, canvas, flame, toTexture, type Halos, type Materials, type Rig } from '../../common';
import { WOOD, beam, pole, rng } from './bits';
import { SHED, SMITHY, h } from './layout';

export interface Shed {
  group: THREE.Group;
  pickables: THREE.Object3D[];
  /** The shed's plank floor (world y). */
  floor: number;
  /** The anvil's face, the coals, the bellows' handle (moves: updated each frame), the top of the sign. */
  anvil: THREE.Vector3;
  coals: THREE.Vector3;
  handle: THREE.Vector3;
  signTop: THREE.Vector3;
  /** The glowing bar on the anvil (the smith's tongs hold its end). */
  bar: THREE.Vector3;
  /** Points for smoke: the chimney's top. */
  chimney: THREE.Vector3;
  light(rig: Rig, halos: Halos): void;
  update(t: number): void;
}

/** The pump of the bellows, 0 (handle up) … 1 (down): shared with the one who works it. */
export const pump = (t: number) => 0.5 - 0.5 * Math.cos(t * 2.2);

/** The yard's name board, painted on a canvas: an invented yard. */
function signTexture(): THREE.CanvasTexture {
  const [c, g] = canvas(1024, 224);
  g.fillStyle = '#e8dcc0';
  g.fillRect(0, 0, 1024, 224);
  // weathering: streaks and a darker border
  for (let i = 0; i < 260; i++) {
    g.fillStyle = `rgba(120,96,64,${0.03 + Math.random() * 0.05})`;
    g.fillRect(Math.random() * 1024, Math.random() * 224, 2 + Math.random() * 60, 1 + Math.random() * 3);
  }
  g.strokeStyle = '#2a4a56';
  g.lineWidth = 12;
  g.strokeRect(14, 14, 996, 196);
  g.fillStyle = '#1e3c48';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = 'bold 92px Georgia, "Times New Roman", serif';
  g.fillText('TALLOW POINT YARD', 512, 92);
  g.fillStyle = '#8a2a1e';
  g.font = 'italic 48px Georgia, "Times New Roman", serif';
  g.fillText('hulls  ·  spars  ·  caulking', 512, 166);
  return toTexture(c, false);
}

/**
 * The workshop shed at the back of the yard: a plank floor on a stone footing, boarded walls on three sides, open to
 * the yard, a pantiled roof; a bench along the back with its vice and tools, saws and augers on the wall, spars
 * stowed across the tie-beams, the yard's sign over the front. Against its east wall the smithy lean-to: the forge
 * with its hood and chimney, glowing coals, the great bellows and their lever, the anvil on its stump, a quench tub.
 */
export function buildShed(mats: Materials): Shed {
  const group = new THREE.Group();
  const pickables: THREE.Object3D[] = [];
  const wood = new Batch();
  const tiles = new Batch();
  const stone = new Batch();
  const iron = new Batch();
  const plain = new Batch();
  const r = rng(5);
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const tint = (c: number, k = 0.14) => new THREE.Color(c).multiplyScalar(1 - k / 2 + r() * k);

  const x0 = SHED.x - SHED.w / 2;
  const x1 = SHED.x + SHED.w / 2;
  const z0 = SHED.z - SHED.d / 2;
  const z1 = SHED.z + SHED.d / 2;
  // the floor: level with the highest ground under it, on a stone footing that steps down to the yard
  let top = -Infinity;
  let low = Infinity;
  for (let x = x0; x <= x1; x += 0.25)
    for (let z = z0; z <= z1; z += 0.25) {
      top = Math.max(top, h(x, z));
      low = Math.min(low, h(x, z));
    }
  const floor = top + 0.06;
  stone.add(new THREE.BoxGeometry(SHED.w + 0.1, floor - low + 0.25, SHED.d + 0.1), M(SHED.x, (floor + low - 0.25) / 2 - 0.03, SHED.z), { color: 0x9a9284, uv: 1.4 });
  for (let x = x0 + 0.02; x < x1; x += 0.22) wood.add(new THREE.BoxGeometry(0.2, 0.04, SHED.d - 0.04), M(x + 0.1, floor - 0.02, SHED.z), { color: tint(0x8a7258, 0.25), uv: 2, uvOffset: r() });
  // a step up at the front, middle
  stone.add(new THREE.BoxGeometry(1.2, floor - h(SHED.x, z1 + 0.35) - 0.12, 0.4), M(SHED.x, (floor + h(SHED.x, z1 + 0.35)) / 2 - 0.12, z1 + 0.25), { color: 0x9a9284, uv: 1.4 });

  // the frame: posts at the corners and along the front, a wall plate round the top, tie-beams across
  const W = SHED.wall;
  const fronts = [x0 + 0.1, x0 + 1.75, x1 - 1.75, x1 - 0.1];
  for (const x of fronts) beam(wood, V(x, floor, z1 - 0.1), V(x, floor + W, z1 - 0.1), 0.16, 0.16, { color: 0x6a5440 });
  for (const x of [x0 + 0.1, x1 - 0.1]) beam(wood, V(x, floor, z0 + 0.1), V(x, floor + W, z0 + 0.1), 0.16, 0.16, { color: 0x6a5440 });
  beam(wood, V(x0, floor + W + 0.08, z1 - 0.1), V(x1, floor + W + 0.08, z1 - 0.1), 0.18, 0.16, { color: 0x5e4a36 }, Math.PI / 2);
  beam(wood, V(x0, floor + W + 0.08, z0 + 0.1), V(x1, floor + W + 0.08, z0 + 0.1), 0.18, 0.16, { color: 0x5e4a36 }, Math.PI / 2);
  for (const x of [x0 + 0.1, SHED.x - 0.85, SHED.x + 0.85, x1 - 0.1]) beam(wood, V(x, floor + W + 0.1, z0), V(x, floor + W + 0.1, z1), 0.12, 0.14, { color: 0x6a5440 });
  // knee braces at the front posts
  for (const x of fronts) for (const s of [-1, 1]) if (x + s * 0.5 > x0 && x + s * 0.5 < x1) beam(wood, V(x, floor + W - 0.6, z1 - 0.1), V(x + s * 0.55, floor + W - 0.02, z1 - 0.1), 0.08, 0.08, { color: 0x6a5440 });
  // boarded walls: back, west, east (vertical boards, battens over the joints), a window in the west wall
  const boards = (a: THREE.Vector3, b: THREE.Vector3, nrm: THREE.Vector3, skip?: (u: number, y: number) => boolean) => {
    const len = a.distanceTo(b);
    const dir = b.clone().sub(a).divideScalar(len);
    const ry = Math.atan2(-dir.z, dir.x);
    for (let u = 0.1; u < len - 0.05; u += 0.24) {
      const p = a.clone().addScaledVector(dir, u + 0.12);
      if (skip && skip(u, 0)) {
        // under and over a window: short boards
        wood.add(new THREE.BoxGeometry(0.23, 1.0, 0.035), M(p.x, floor + 0.5, p.z, ry), { color: tint(WOOD.grey, 0.3), uv: 2, uvOffset: r() });
        wood.add(new THREE.BoxGeometry(0.23, W - 1.95, 0.035), M(p.x, floor + 1.95 + (W - 1.95) / 2, p.z, ry), { color: tint(WOOD.grey, 0.3), uv: 2, uvOffset: r() });
      } else wood.add(new THREE.BoxGeometry(0.23, W, 0.035), M(p.x, floor + W / 2, p.z, ry), { color: tint(WOOD.grey, 0.3), uv: 2, uvOffset: r() });
      const q = a.clone().addScaledVector(dir, u).addScaledVector(nrm, 0.025);
      wood.add(new THREE.BoxGeometry(0.06, W, 0.025), M(q.x, floor + W / 2, q.z, ry), { color: tint(0x6a5a48, 0.2) });
    }
  };
  boards(V(x0, 0, z0), V(x1, 0, z0), V(0, 0, 1));
  boards(V(x0, 0, z1 - 0.2), V(x0, 0, z0), V(-1, 0, 0), (u) => u > 0.9 && u < 1.9);
  boards(V(x1, 0, z0), V(x1, 0, z1 - 0.2), V(1, 0, 0));
  // the west window: a frame and two shutters swung open
  wood.add(new THREE.BoxGeometry(0.08, 0.95, 1.1), M(x0 - 0.02, floor + 1.47, z1 - 0.2 - 1.42), { color: 0x3a5a5a });
  for (const s of [-1, 1]) wood.add(new THREE.BoxGeometry(0.5, 0.9, 0.04), M(x0 - 0.27, floor + 1.47, z1 - 0.2 - 1.42 + s * 0.78, s * 0.35), { color: 0x3e6a6a, uv: 2 });

  // the roof: two pantiled slopes on rafters, the ridge along x; boarded gables
  const rise = 1.05;
  const eaveOver = 0.38;
  const half = SHED.d / 2;
  const pitch = Math.atan(rise / half);
  const ridgeY = floor + W + 0.2 + rise;
  const slopeLen = (half + eaveOver) / Math.cos(pitch);
  for (const s of [-1, 1]) {
    // a slope: tiles on battens on rafters; the tile batch gets the roof's top surface (s = +1 is the south slope)
    const cz = SHED.z + (s * (half + eaveOver)) / 2;
    const cy = ridgeY - ((half + eaveOver) / 2) * Math.tan(pitch);
    tiles.add(new THREE.BoxGeometry(SHED.w + 0.7, 0.07, slopeLen), M(SHED.x, cy + 0.06, cz, 0, s * pitch), { color: 0xffffff, uv: 2.2 });
    wood.add(new THREE.BoxGeometry(SHED.w + 0.7, 0.04, slopeLen), M(SHED.x, cy - 0.0, cz, 0, s * pitch), { color: 0x5a4632, uv: 2 });
    for (let x = x0 - 0.3; x <= x1 + 0.31; x += 0.55) wood.add(new THREE.BoxGeometry(0.07, 0.1, slopeLen), M(x, cy - 0.07, cz, 0, s * pitch), { color: 0x5e4a36 });
  }
  tiles.add(new THREE.CylinderGeometry(0.09, 0.09, SHED.w + 0.75, 8).rotateZ(Math.PI / 2), M(SHED.x, ridgeY + 0.1, SHED.z), { color: 0x9a4e36, uv: 3 });
  for (const x of [x0, x1]) {
    const tri = new THREE.Shape();
    tri.moveTo(-half, 0);
    tri.lineTo(half, 0);
    tri.lineTo(0, rise);
    tri.lineTo(-half, 0);
    const g = new THREE.ExtrudeGeometry(tri, { depth: 0.05, bevelEnabled: false });
    g.translate(0, 0, -0.025);
    wood.add(g, M(x, floor + W + 0.17, SHED.z, Math.PI / 2), { color: tint(WOOD.grey, 0.2), uv: 2 });
  }

  // inside: a bench along the back with a vice, planes and a mallet on it, tools hung on the wall
  const bz = z0 + 0.45;
  wood.add(new THREE.BoxGeometry(3.2, 0.09, 0.62), M(SHED.x - 0.2, floor + 0.86, bz), { color: 0x9a7a56, uv: 2 });
  for (const x of [-1.65, -0.2, 1.25]) for (const s of [-1, 1]) wood.add(new THREE.BoxGeometry(0.09, 0.82, 0.09), M(SHED.x + x, floor + 0.41, bz + s * 0.24), { color: 0x6a5440 });
  wood.add(new THREE.BoxGeometry(3.0, 0.05, 0.5), M(SHED.x - 0.2, floor + 0.2, bz), { color: 0x7a6248, uv: 2 });
  iron.add(new THREE.BoxGeometry(0.14, 0.22, 0.08), M(SHED.x + 1.2, floor + 0.98, bz + 0.33), { color: 0x3a3a3a });
  iron.add(new THREE.CylinderGeometry(0.012, 0.012, 0.3, 5).rotateZ(Math.PI / 2), M(SHED.x + 1.2, floor + 0.96, bz + 0.4), { color: 0x2a2a2a });
  for (const [dx, ry] of [[-1.2, 0.2], [-0.8, -0.1], [0.3, 0.4]] as const) {
    wood.add(new THREE.BoxGeometry(0.34, 0.09, 0.08), M(SHED.x + dx, floor + 0.95, bz + 0.05, ry), { color: 0x8a5a36 });
    iron.add(new THREE.BoxGeometry(0.03, 0.04, 0.06), M(SHED.x + dx, floor + 1.0, bz + 0.05, ry, 0, 0.5), { color: 0x6a6a6a });
  }
  // saws (a frame saw, a handsaw), augers, a row of chisels on a rack, a coil of line on a peg
  const wallZ = z0 + 0.06;
  const handsaw = new THREE.Shape();
  handsaw.moveTo(0, 0);
  handsaw.lineTo(0.62, 0.04);
  handsaw.lineTo(0.62, 0.12);
  handsaw.lineTo(0, 0.18);
  handsaw.lineTo(0, 0);
  iron.add(new THREE.ShapeGeometry(handsaw), M(SHED.x - 1.6, floor + 1.45, wallZ + 0.005), { color: 0xa8acb0 });
  wood.add(new THREE.BoxGeometry(0.16, 0.2, 0.03), M(SHED.x - 1.68, floor + 1.54, wallZ + 0.01), { color: 0x7a4a2a });
  // the frame saw: two cheeks, a stretcher, the blade, a twisted cord
  for (const s of [-1, 1]) wood.add(new THREE.BoxGeometry(0.03, 0.6, 0.03), M(SHED.x - 0.5 + s * 0.4, floor + 1.6, wallZ + 0.02), { color: 0x8a6a46 });
  wood.add(new THREE.BoxGeometry(0.8, 0.03, 0.03), M(SHED.x - 0.5, floor + 1.6, wallZ + 0.02), { color: 0x8a6a46 });
  iron.add(new THREE.BoxGeometry(0.8, 0.03, 0.004), M(SHED.x - 0.5, floor + 1.33, wallZ + 0.02), { color: 0xa8acb0 });
  plain.add(new THREE.CylinderGeometry(0.006, 0.006, 0.8, 4).rotateZ(Math.PI / 2), M(SHED.x - 0.5, floor + 1.86, wallZ + 0.02), { color: 0xc8b48a });
  for (let i = 0; i < 4; i++) {
    const x = SHED.x + 0.3 + i * 0.16;
    iron.add(new THREE.CylinderGeometry(0.008, 0.004, 0.5 + i * 0.1, 5), M(x, floor + 1.55 - i * 0.05, wallZ + 0.04), { color: 0x6a6a6a });
    wood.add(new THREE.BoxGeometry(0.2, 0.025, 0.025), M(x, floor + 1.8 + i * 0.0, wallZ + 0.04), { color: 0x8a6a46 });
  }
  wood.add(new THREE.BoxGeometry(0.7, 0.05, 0.08), M(SHED.x + 1.3, floor + 1.4, wallZ + 0.04), { color: 0x6a5440 });
  for (let i = 0; i < 6; i++) {
    const x = SHED.x + 1.02 + i * 0.11;
    wood.add(new THREE.CylinderGeometry(0.014, 0.016, 0.12, 6), M(x, floor + 1.5, wallZ + 0.07), { color: 0x8a5a36 });
    iron.add(new THREE.BoxGeometry(0.02, 0.14, 0.006), M(x, floor + 1.37, wallZ + 0.07), { color: 0x7a7a7a });
  }
  plain.add(new THREE.TorusGeometry(0.16, 0.03, 5, 16), M(x1 - 0.25, floor + 1.7, wallZ + 0.06), { color: 0xb09a6a });
  plain.add(new THREE.TorusGeometry(0.13, 0.03, 5, 16), M(x1 - 0.25, floor + 1.66, wallZ + 0.09), { color: 0xa89062 });
  // spars stowed on the tie-beams, oars leaning in the corner, a grindstone by the door
  for (let i = 0; i < 4; i++) pole(wood, V(x0 + 0.2, floor + W + 0.25, SHED.z - 0.6 + i * 0.22), V(x1 - 0.2, floor + W + 0.25, SHED.z - 0.6 + i * 0.22 + 0.04), 0.05 + i * 0.008, 0.04, { color: tint(0xa88a62) }, 7);
  for (let i = 0; i < 4; i++) beam(wood, V(x0 + 0.25 + i * 0.12, floor, z0 + 0.3 + i * 0.05), V(x0 + 0.15 + i * 0.1, floor + 2.3, z0 + 0.12), 0.04, 0.12, { color: 0xb09068 });
  const gx = x1 + 0.6;
  const gz = z1 + 0.6;
  const gy = h(gx, gz);
  wood.add(new THREE.BoxGeometry(0.7, 0.08, 0.3), M(gx, gy + 0.45, gz), { color: 0x6a5440 });
  for (const s of [-1, 1]) for (const t of [-1, 1]) beam(wood, V(gx + s * 0.4, gy, gz + t * 0.2), V(gx + s * 0.3, gy + 0.45, gz + t * 0.12), 0.05, 0.05, { color: 0x6a5440 });
  stone.add(new THREE.CylinderGeometry(0.3, 0.3, 0.1, 18).rotateX(Math.PI / 2), M(gx, gy + 0.72, gz), { color: 0xa8a090 });
  iron.add(new THREE.CylinderGeometry(0.015, 0.015, 0.5, 5).rotateX(Math.PI / 2), M(gx, gy + 0.72, gz), { color: 0x2a2a2a });
  plain.add(new THREE.CylinderGeometry(0.16, 0.13, 0.14, 12), M(gx, gy + 0.53, gz), { color: 0x6a5a46 });

  // the sign over the front
  const sign = new Batch();
  const signW = 2.3;
  const signY = floor + W - 0.32;
  sign.add(new THREE.PlaneGeometry(signW, signW * (224 / 1024)), M(SHED.x, signY, z1 + 0.02), { color: 0xffffff });
  wood.add(new THREE.BoxGeometry(signW + 0.1, signW * (224 / 1024) + 0.1, 0.04), M(SHED.x, signY, z1 - 0.005), { color: 0x3a3026 });
  const signMesh = sign.mesh(mats.plain(0xffffff, 0.85, 0, { map: signTexture() }), false, true);
  group.add(signMesh);
  pickables.push(signMesh);

  // --- the smithy lean-to against the east wall --------------------------------------------------------------------
  const S = SMITHY;
  const lw = floor + W - 0.1;
  const le = h(S.x1, S.z1) + 2.05;
  for (const z of [S.z0 + 0.08, (S.z0 + S.z1) / 2, S.z1 - 0.08]) beam(wood, V(S.x1 - 0.08, h(S.x1 - 0.08, z) - 0.1, z), V(S.x1 - 0.08, le, z), 0.14, 0.14, { color: 0x5e4a36 });
  beam(wood, V(S.x1 - 0.08, le + 0.06, S.z0 - 0.3), V(S.x1 - 0.08, le + 0.06, S.z1 + 0.3), 0.14, 0.14, { color: 0x5e4a36 });
  const lpitch = Math.atan2(lw - le, S.x1 - S.x0);
  const llen = Math.hypot(S.x1 - S.x0 + 0.4, lw - le);
  tiles.add(new THREE.BoxGeometry(llen, 0.07, S.z1 - S.z0 + 0.6), M((S.x0 + S.x1) / 2 + 0.2, (lw + le) / 2 + 0.12, (S.z0 + S.z1) / 2, 0, 0, -lpitch), { color: 0xd8c8c0, uv: 2.2 });
  wood.add(new THREE.BoxGeometry(llen, 0.04, S.z1 - S.z0 + 0.6), M((S.x0 + S.x1) / 2 + 0.2, (lw + le) / 2 + 0.06, (S.z0 + S.z1) / 2, 0, 0, -lpitch), { color: 0x4a3a2a });
  // its back wall, boarded
  for (let x = S.x0 + 0.02; x < S.x1 - 0.05; x += 0.24) {
    const ht = lw + ((le - lw) * (x - S.x0)) / (S.x1 - S.x0) - h(x, S.z0);
    wood.add(new THREE.BoxGeometry(0.23, ht, 0.035), M(x + 0.12, h(x, S.z0) + ht / 2, S.z0 + 0.02), { color: tint(0x6a5e50, 0.3), uv: 2, uvOffset: r() });
  }
  // the forge: a stone hearth, the coals in its pan, a brick hood narrowing to the chimney
  const fx = -3.15;
  const fz = S.z0 + 0.55;
  const fg = h(fx, fz);
  stone.add(new THREE.BoxGeometry(1.0, 0.78, 0.8), M(fx, fg + 0.39, fz), { color: 0x8a8070, uv: 1.6 });
  stone.add(new THREE.BoxGeometry(1.08, 0.08, 0.88), M(fx, fg + 0.8, fz), { color: 0x7a7266, uv: 1.6 });
  iron.add(new THREE.CylinderGeometry(0.26, 0.22, 0.06, 14), M(fx, fg + 0.85, fz), { color: 0x1a1816 });
  const coals = V(fx, fg + 0.9, fz);
  const glow = new Batch();
  for (let i = 0; i < 16; i++) {
    const a = r() * Math.PI * 2;
    const d = r() * 0.17;
    glow.add(new THREE.DodecahedronGeometry(0.035 + r() * 0.025, 0), M(fx + Math.cos(a) * d, fg + 0.87 + r() * 0.03, fz + Math.sin(a) * d, r() * 3, r() * 3), { color: new THREE.Color(1, 0.35 + r() * 0.25, 0.08) });
  }
  const glowMesh = glow.mesh(mats.glow(0xff6a20, 5), false, false);
  group.add(glowMesh);
  // dull coal round the edge
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    plain.add(new THREE.DodecahedronGeometry(0.035, 0), M(fx + Math.cos(a) * 0.22, fg + 0.87, fz + Math.sin(a) * 0.22, a, a), { color: 0x1a1816 });
  }
  const hood = new THREE.CylinderGeometry(0.16, 0.6, 0.7, 4, 1).rotateY(Math.PI / 4);
  stone.add(hood, M(fx, fg + 1.75, fz - 0.05, 0, 0, 0, 1, 1, 0.8), { color: 0x9a5a46, uv: 2 });
  const chimTop = le + 1.4;
  stone.add(new THREE.BoxGeometry(0.34, chimTop - (fg + 2.1), 0.34), M(fx, (fg + 2.1 + chimTop) / 2, fz - 0.05), { color: 0x9a5a46, uv: 2 });
  stone.add(new THREE.BoxGeometry(0.42, 0.08, 0.42), M(fx, chimTop, fz - 0.05), { color: 0x7a6a5a });
  const chimney = V(fx, chimTop + 0.1, fz - 0.05);
  // the great bellows on the forge's west side, lying along z, the nozzle toward the hearth; a lever over them on a
  // post, chained to the top board, its handle out toward the yard
  const bxx = S.x0 + 0.4;
  const bz0 = fz + 0.42;
  const bg = h(bxx, bz0 + 0.5);
  const bottomY = bg + 0.55;
  const bellowsShape = new THREE.Shape();
  bellowsShape.moveTo(-0.17, 0);
  bellowsShape.lineTo(0.17, 0);
  bellowsShape.lineTo(0.27, 0.72);
  bellowsShape.quadraticCurveTo(0, 0.98, -0.27, 0.72);
  bellowsShape.lineTo(-0.17, 0);
  const boardG = new THREE.ExtrudeGeometry(bellowsShape, { depth: 0.04, bevelEnabled: false, curveSegments: 6 }).rotateX(Math.PI / 2);
  wood.add(boardG, M(bxx, bottomY, bz0), { color: 0x5a4430 });
  for (const [dx, dz] of [[-0.13, 0.08], [0.13, 0.08], [-0.2, 0.75], [0.2, 0.75]] as const) wood.add(new THREE.BoxGeometry(0.06, bottomY - 0.04 - bg + 0.05, 0.06), M(bxx + dx, (bottomY - 0.04 + bg - 0.05) / 2, bz0 + dz), { color: 0x6a5440 });
  pole(iron, V(bxx, bottomY - 0.01, bz0 + 0.02), V(fx - 0.48, fg + 0.55, fz + 0.1), 0.035, 0.03, { color: 0x2a2a2a }, 6);
  const top2 = new THREE.Group();
  const bel = new Batch();
  bel.add(boardG, null, { color: 0x5a4430 });
  const belMesh = bel.mesh(mats.surface('planks', 0xffffff, { roughness: 0.85 }));
  top2.add(belMesh);
  top2.position.set(bxx, bottomY + 0.3, bz0);
  group.add(top2);
  const leatherShape = new THREE.Shape(bellowsShape.getPoints(8).map((p) => new THREE.Vector2(p.x * 0.94, p.y * 0.97 + 0.01)));
  const leatherG = new THREE.ExtrudeGeometry(leatherShape, { depth: 1, bevelEnabled: false }).rotateX(Math.PI / 2).translate(0, 1, 0);
  const leather = new THREE.Mesh(leatherG, new THREE.MeshStandardMaterial({ color: 0x4a2e1e, roughness: 0.7 }));
  leather.castShadow = true;
  leather.position.set(bxx, bottomY, bz0);
  group.add(leather);
  const pivot = V(bxx, bottomY + 1.05, bz0 + 1.12);
  pole(wood, V(bxx, bg - 0.05, pivot.z), V(bxx, pivot.y + 0.05, pivot.z), 0.05, 0.045, { color: 0x6a5440 }, 6);
  const lever = new THREE.Group();
  const lv = new Batch();
  lv.add(new THREE.CylinderGeometry(0.025, 0.03, 1.35, 6).rotateX(Math.PI / 2), M(0, 0, 0.08), { color: 0x8a6a46 });
  lv.add(new THREE.CylinderGeometry(0.03, 0.03, 0.24, 6).rotateZ(Math.PI / 2), M(0, 0, 0.72), { color: 0x6a4a2e });
  const lvMesh = lv.mesh(mats.plain(0xffffff, 0.75));
  lever.add(lvMesh);
  lever.position.copy(pivot);
  group.add(lever);
  // a chain from the lever's back end down to the top board
  const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 1, 4).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: 0x2a2a2a, roughness: 0.5, metalness: 0.6 }));
  group.add(chain);
  const handle = new THREE.Vector3();

  // the anvil on its stump, the quench tub, tongs and hammers on a rack
  const ax = S.x0 + 1.15;
  const az = (S.z0 + S.z1) / 2 + 0.35;
  const ag = h(ax, az);
  wood.add(new THREE.CylinderGeometry(0.24, 0.27, 0.5, 12), M(ax, ag + 0.25, az), { color: 0x6a5038, uv: 0.5 });
  iron.add(new THREE.BoxGeometry(0.3, 0.16, 0.2), M(ax, ag + 0.58, az), { color: 0x2a2a2c });
  iron.add(new THREE.BoxGeometry(0.22, 0.06, 0.26), M(ax, ag + 0.53, az), { color: 0x2a2a2c });
  iron.add(new THREE.BoxGeometry(0.48, 0.09, 0.15), M(ax, ag + 0.705, az), { color: 0x34343a });
  iron.add(new THREE.ConeGeometry(0.07, 0.26, 8).rotateZ(Math.PI / 2), M(ax + 0.36, ag + 0.71, az), { color: 0x34343a });
  const anvil = V(ax, ag + 0.75, az);
  // the bar on the anvil: hot at the end
  const bar = V(ax - 0.02, ag + 0.765, az + 0.02);
  const hot = new Batch();
  hot.add(new THREE.BoxGeometry(0.16, 0.025, 0.03), M(bar.x - 0.02, bar.y, bar.z), { color: 0xffffff });
  const hotMesh = hot.mesh(mats.glow(0xff7a30, 4), false, false);
  group.add(hotMesh);
  iron.add(new THREE.BoxGeometry(0.22, 0.022, 0.025), M(bar.x + 0.17, bar.y, bar.z), { color: 0x3a2a24 });
  const tub = V(S.x1 - 0.55, h(S.x1 - 0.55, S.z1 - 0.45), S.z1 - 0.45);
  wood.add(new THREE.CylinderGeometry(0.3, 0.27, 0.45, 14, 1, true), M(tub.x, tub.y + 0.22, tub.z), { color: 0x5a4632, uv: 2 });
  plain.add(new THREE.CircleGeometry(0.29, 14).rotateX(-Math.PI / 2), M(tub.x, tub.y + 0.36, tub.z), { color: 0x1a2a2a });
  for (const y of [0.08, 0.36]) iron.add(new THREE.TorusGeometry(0.29, 0.012, 4, 18).rotateX(Math.PI / 2), M(tub.x, tub.y + y, tub.z), { color: 0x2a2a2a });
  wood.add(new THREE.BoxGeometry(0.06, 1.0, 1.1), M(S.x1 - 0.1, h(S.x1, S.z0 + 1.2) + 1.25, S.z0 + 1.2), { color: 0x5e4a36 });
  for (let i = 0; i < 5; i++) iron.add(new THREE.BoxGeometry(0.02, 0.5 - (i % 2) * 0.1, 0.02), M(S.x1 - 0.14, h(S.x1, S.z0 + 1.2) + 1.35, S.z0 + 0.8 + i * 0.18, 0, 0.1 * (i - 2), 0), { color: 0x2a2a2a });
  // a heap of charcoal sacks and scrap iron
  for (let i = 0; i < 3; i++) plain.add(new THREE.SphereGeometry(0.22, 8, 6).scale(1, 0.7, 0.8), M(S.x0 + 0.3 + i * 0.32, h(S.x0, S.z1 - 0.4) + 0.14, S.z1 - 0.35 - (i % 2) * 0.15, i), { color: 0x3e3832 });

  const woodMesh = wood.mesh(mats.surface('planks', 0xffffff, { roughness: 0.9, normalScale: 0.6 }));
  const tileMesh = tiles.mesh(mats.surface('pantiles', 0x9a5640, { roughness: 0.92 }));
  const stoneMesh = stone.mesh(mats.surface('ashlar', 0xffffff, { roughness: 0.95 }));
  const ironMesh = iron.mesh(mats.plain(0xffffff, 0.45, 0.6));
  const plainMesh = plain.mesh(mats.plain(0xffffff, 0.85));
  group.add(woodMesh, tileMesh, stoneMesh, ironMesh, plainMesh);
  pickables.push(woodMesh, tileMesh, stoneMesh, ironMesh, plainMesh, belMesh, lvMesh);

  const signTop = V(SHED.x + signW / 2 - 0.15, signY + signW * (112 / 1024) + 0.05, z1 + 0.02);
  const glowMat = glowMesh.material as THREE.MeshStandardMaterial;
  const f = flame(1.3);
  const tmpA = new THREE.Vector3();
  const tmpB = new THREE.Vector3();
  return {
    group,
    pickables,
    floor,
    anvil,
    coals,
    handle,
    signTop,
    bar,
    chimney,
    light(rig, halos) {
      rig.point('forge', coals.clone().add(V(0, 0.25, 0.2)), 0xff7a30, 2.4, 1, { flicker: flame(2.1), distance: 4.5 });
      halos.add(coals.clone().add(V(0, 0.05, 0)), [1, 0.45, 0.15], 0.32, 0.45, flame(2.1));
    },
    update(t) {
      const k = pump(t);
      // the handle comes down, the back end of the lever rises and lifts the top board by its chain (the board
      // then falls under its weight, blowing): drawn simply, board up as the handle goes down
      const a = -0.25 + 0.5 * k;
      lever.rotation.x = a;
      handle.set(0, 0, 0.72).applyEuler(lever.rotation).add(pivot);
      tmpA.set(0, 0, -0.58).applyEuler(lever.rotation).add(pivot);
      const gap = 0.12 + 0.24 * k;
      top2.position.y = bottomY + gap;
      leather.scale.y = gap - 0.04;
      tmpB.set(bxx, bottomY + gap + 0.01, bz0 + 0.55);
      chain.position.copy(tmpB);
      chain.scale.y = Math.max(0.01, tmpA.distanceTo(tmpB));
      chain.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tmpA.clone().sub(tmpB).normalize());
      glowMat.emissiveIntensity = 3.5 + 2.5 * k * f(t);
    },
  };
}
