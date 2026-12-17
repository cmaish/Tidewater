import { THREE, Batch, M, Props, RoundedBoxGeometry, fbm2, lathe, noise2, rod, smooth } from '../../common';
import { BLUFF_TOP, CAVE, h } from './terrain';

/**
 * The smugglers' cave: the overhanging limestone brow over the alcove cut in the bluff (a heightfield can't make an
 * overhang, so the roof is its own mesh, sunk into the bluff at its sides and back), and what's stored inside:
 * kegs, crates and bales, a ledger table and a steelyard, lit by two lanterns.
 */

const X0 = -5.8;
const X1 = -0.6;
const Z0 = -8.4;

/** How far inside the alcove (0 outside its walls … 1 well in), across and from the back. */
const across = (x: number) => smooth(CAVE.x0 - 0.15, CAVE.x0 + 0.55, x) * smooth(CAVE.x1 + 0.15, CAVE.x1 - 0.55, x);
const deep = (z: number) => smooth(CAVE.z0 - 0.25, CAVE.z0 + 0.55, z);

/** The brow's front edge: it juts out over the mouth and runs back into the cliff at either side. */
const front = (x: number) => -4.45 + (0.95 + fbm2(x * 1.7, 2.2, 2, 31) * 0.15) * smooth(0, 0.75, across(x));

/** Underside of the roof: a low vault, a hanging lip at the front, buried in the rock outside the alcove. */
export function roofUnder(x: number, z: number): number {
  const k = across(x) * deep(z);
  const vault = 3.05 + 0.3 * k + fbm2(x * 1.4, z * 1.4, 3, 32) * 0.16;
  const lip = 2.82 + fbm2(x * 3.1, 7.7, 2, 33) * 0.14 + (1 - across(x)) * 0.4;
  const toLip = smooth(front(x) - 0.55, front(x) - 0.05, z);
  return THREE.MathUtils.lerp(1.4, THREE.MathUtils.lerp(vault, lip, toLip), smooth(0.02, 0.35, k));
}

/** Top of the roof: under the bluff's turf at its edges, a little proud of it over the cave, rounding over the brow. */
export function roofTop(x: number, z: number): number {
  const k = across(x) * deep(z);
  const brow = smooth(front(x) - 1.0, front(x), z);
  return THREE.MathUtils.lerp(BLUFF_TOP - 0.35, BLUFF_TOP + 0.12 + fbm2(x * 0.9, z * 0.9, 3, 34) * 0.3, smooth(0.0, 0.4, k)) - brow * 0.45;
}

function buildRoof(): THREE.Mesh {
  const nu = 40;
  const nv = 34;
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const stone = new THREE.Color(0xb6ad98);
  const soot = new THREE.Color(0x5a5248);
  const moss = new THREE.Color(0x46552e);
  const c = new THREE.Color();
  const P = (u: number, v: number) => {
    const x = X0 + u * (X1 - X0);
    return [x, Z0 + v * (front(x) - Z0)];
  };
  // two sheets (top, then underside), then a skirt round the edge joining them
  for (const sheet of [0, 1])
    for (let j = 0; j <= nv; j++)
      for (let i = 0; i <= nu; i++) {
        const [x, z] = P(i / nu, j / nv);
        const y = sheet === 0 ? roofTop(x, z) : roofUnder(x, z);
        pos.push(x, y, z);
        const n = noise2(x * 2.3, z * 2.3 + sheet * 5, 35);
        c.copy(stone).multiplyScalar(0.72 + n * 0.45);
        if (sheet === 0) {
          // turf and moss over the top, the stone showing through in patches and over the brow
          const brow = smooth(front(x) - 0.9, front(x) - 0.2, z);
          const bare = smooth(0.08, 0.2, fbm2(x * 0.9, z * 0.9, 2, 36)) * 0.6 + brow * 0.7;
          c.copy(moss).multiplyScalar(0.7 + n * 0.5).lerp(stone.clone().multiplyScalar(0.55 + n * 0.3), Math.min(1, bare));
        }
        if (sheet === 1) c.lerp(soot, 0.35 + 0.4 * across(x) * deep(z));
        col.push(c.r, c.g, c.b);
      }
  const W = nu + 1;
  const sheetN = W * (nv + 1);
  for (let j = 0; j < nv; j++)
    for (let i = 0; i < nu; i++) {
      const a = j * W + i;
      const b = a + W;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
      idx.push(sheetN + a, sheetN + a + 1, sheetN + b, sheetN + b, sheetN + a + 1, sheetN + b + 1);
    }
  // the front skirt (the brow's face), with a few rows so it can bulge
  const rows = 8;
  const skirt0 = pos.length / 3;
  for (let r = 0; r <= rows; r++)
    for (let i = 0; i <= nu; i++) {
      const [x, z] = P(i / nu, 1);
      const t = r / rows;
      const yT = roofTop(x, z);
      const yB = roofUnder(x, z);
      const bulge = Math.sin(t * Math.PI) * (0.12 + noise2(x * 4, t * 3, 37) * 0.22 + fbm2(x * 2.2, t, 2, 39) * 0.25);
      pos.push(x, yT + (yB - yT) * t, z + bulge);
      const n = noise2(x * 3, t * 2, 38);
      // weathered limestone: dark streaks running down from the turf, pale where it's dry
      const streak = Math.pow(Math.abs(Math.sin(x * 9.0 + noise2(x * 2, 1, 40) * 3)), 6);
      c.copy(stone).multiplyScalar((0.5 + n * 0.45 - t * 0.12) * (1 - streak * 0.45));
      col.push(c.r, c.g, c.b);
    }
  for (let r = 0; r < rows; r++)
    for (let i = 0; i < nu; i++) {
      const a = skirt0 + r * W + i;
      const b = a + W;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.93, side: THREE.DoubleSide }));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.name = 'cave-roof';
  return mesh;
}

/** A bale of contraband cloth or tobacco, wrapped in sacking and roped twice round. */
export function bale(cloth: Batch, rope: Batch, m: THREE.Matrix4, color: THREE.ColorRepresentation = 0x9a8460, w = 0.62, hh = 0.36, d = 0.42): void {
  cloth.add(new RoundedBoxGeometry(w, hh, d, 2, 0.09).translate(0, hh / 2, 0), m, { color });
  for (const s of [-0.28, 0.28]) rope.add(new RoundedBoxGeometry(0.04, hh + 0.02, d + 0.02, 1, 0.015).translate(s * w, hh / 2, 0), m, { color: 0x6a5a40 });
}

export interface Cave {
  roof: THREE.Mesh;
  /** Where the chain's kegs end up (top of the stack, lying along x), and where they're picked from in the boat. */
  stackTop: THREE.Vector3;
  /** The ledger table's top (centre) and the stool the quartermaster sits on. */
  table: THREE.Vector3;
  stool: THREE.Vector3;
  /** Where the carried bale is taken from (the top of the pile on the landing) and put down (on the pile inside): the base of a bale lying along x. */
  baleFrom: THREE.Vector3;
  baleTo: THREE.Vector3;
}

export function buildCave(P: Props): Cave {
  const roof = buildRoof();
  const F = CAVE.y;
  const at = (x: number, z: number) => Math.max(F, h(x, z));

  // a few drips of stone along the lip
  for (let i = 0; i < 9; i++) {
    const x = CAVE.x0 + 0.5 + i * 0.36 + Math.sin(i * 7.1) * 0.08;
    const z = front(x) - 0.08;
    const y = roofUnder(x, z - 0.05);
    const len = 0.12 + Math.abs(Math.sin(i * 3.3)) * 0.22;
    P.paint.add(new THREE.ConeGeometry(0.05, len, 6).rotateX(Math.PI).translate(0, -len / 2 + 0.04, 0), M(x, y, z), { color: 0x8a8272 });
  }

  // --- the keg stack, left of the mouth: two tiers lying along x, more behind
  const kx = -4.15;
  const kz = -4.9;
  for (let i = 0; i < 3; i++) P.keg(kx, at(kx, kz + i * 0.4 - 0.4), kz - 0.4 + i * 0.4, { lying: true, ry: (i - 1) * 0.04, color: 0x8a6a44 });
  for (let i = 0; i < 2; i++) P.keg(kx + 0.02, F + 0.36, kz - 0.2 + i * 0.4, { lying: true, ry: 0.03 });
  const stackTop = new THREE.Vector3(kx + 0.03, F + 0.72 + 0.19, kz);
  P.keg(stackTop.x, stackTop.y - 0.19, stackTop.z, { lying: true });
  for (let i = 0; i < 4; i++) P.keg(-4.55 + (i % 2) * 0.42, F, -6.2 - Math.floor(i / 2) * 0.45, { ry: i });
  P.keg(-4.35, F + 0.5, -6.4, { ry: 2 });
  P.barrel(-3.7, F, -6.9, { ry: 0.5 });
  P.barrel(-4.4, F, -7.0, { ry: 1.2, color: 0x6a4a30 });

  // --- crates at the back, two high
  P.crate(-3.0, F, -7.05, { ry: 0.05 });
  P.crate(-2.35, F, -7.0, { ry: -0.08, w: 0.7 });
  P.crate(-2.7, F + 0.5, -7.05, { ry: 0.12, w: 0.55, h: 0.4 });
  P.crate(-3.25, F, -6.45, { ry: 0.3, w: 0.5, h: 0.4, d: 0.4 });
  P.chest(-3.0, F + 0.5, -7.05, { ry: 0.1, color: 0x3a2a1e });

  // --- bales: a pile at the back right, and a few left on the landing for the carrier
  const baleTo = new THREE.Vector3(-2.35, F + 0.36, -6.2);
  const baleFrom = new THREE.Vector3(-2.2, 0.72 + 0.36, -2.6);
  const bales: [number, number, number, number, number][] = [
    [-2.35, F, -6.2, 0, 1],
    [baleTo.x, baleTo.y, baleTo.z, 0, 2],
    [-1.95, F, -6.7, 0.1, 0],
    [-1.92, F, -5.95, 0.4, 0],
    [-2.0, F + 0.36, -6.6, 0.2, 2],
    [baleFrom.x, 0.72, baleFrom.z, 0, 0],
    [baleFrom.x, baleFrom.y, baleFrom.z, 0, 1],
    [baleFrom.x + 0.1, 0.72, baleFrom.z - 0.5, 0.3, 2],
  ];
  const baleCols = [0x6e5e44, 0x5e5038, 0x7a6848];
  for (const [x, y, z, ry, c] of bales) bale(P.cloth, P.rope, M(x, y, z, ry), baleCols[c]);

  // --- the ledger table: a trestle table with the open book, an inkpot and a quill; a keg for a stool
  const table = new THREE.Vector3(-1.95, F + 0.76, -4.55);
  const tm = M(table.x, F, table.z, 0.06);
  P.wood.add(new THREE.BoxGeometry(0.62, 0.05, 0.92).translate(0, 0.74, 0), tm, { color: 0x6a5038, uv: 2 });
  for (const sz of [-0.36, 0.36]) {
    P.wood.add(new THREE.BoxGeometry(0.05, 0.72, 0.06).rotateZ(0.32).translate(-0.12, 0.36, sz), tm, { color: 0x5a4430, uv: 2 });
    P.wood.add(new THREE.BoxGeometry(0.05, 0.72, 0.06).rotateZ(-0.32).translate(0.12, 0.36, sz), tm, { color: 0x5a4430, uv: 2 });
  }
  P.wood.add(new THREE.BoxGeometry(0.05, 0.05, 0.8).translate(0, 0.2, 0), tm, { color: 0x5a4430, uv: 2 });
  // the book, open, spine along z
  const bm = M(table.x - 0.04, table.y, table.z + 0.05, -0.12);
  P.paint.add(new THREE.BoxGeometry(0.34, 0.012, 0.25).translate(0, 0.006, 0), bm, { color: 0x4a2418 });
  for (const s of [-1, 1]) P.paint.add(new THREE.BoxGeometry(0.155, 0.02, 0.23).rotateZ(s * 0.06).translate(s * 0.08, 0.022, 0), bm, { color: 0xe8dcc0 });
  P.paint.add(new THREE.BoxGeometry(0.2, 0.004, 0.006).translate(0.08, 0.034, 0.03), bm, { color: 0x3a3028 });
  P.paint.add(new THREE.BoxGeometry(0.18, 0.004, 0.006).translate(-0.08, 0.034, -0.02), bm, { color: 0x3a3028 });
  P.glass.add(new THREE.CylinderGeometry(0.03, 0.035, 0.05, 10).translate(0, 0.025, 0), M(table.x + 0.15, table.y, table.z - 0.28), { color: 0x2a3a40 });
  P.paint.add(new THREE.ConeGeometry(0.012, 0.24, 5).rotateZ(0.5).translate(0.04, 0.11, 0), M(table.x + 0.15, table.y + 0.04, table.z - 0.28), { color: 0xf0ece0 });
  // coins counted out in stacks, and a little purse
  for (let i = 0; i < 4; i++) P.gold.add(new THREE.CylinderGeometry(0.022, 0.022, 0.012 * (2 + (i % 3)), 10).translate(0, 0.006 * (2 + (i % 3)), 0), M(table.x + 0.18 - i * 0.05, table.y, table.z + 0.3 + (i % 2) * 0.04), { color: 0xffd890 });
  P.cloth.add(new THREE.SphereGeometry(0.05, 8, 6).scale(1, 0.8, 1).translate(0, 0.04, 0), M(table.x - 0.18, table.y, table.z + 0.33), { color: 0x5a3a26 });
  const stool = new THREE.Vector3(-2.38, F, -4.6);
  P.keg(stool.x, F, stool.z, { ry: 0.3 });

  // --- a steelyard on a post, a sack on its hook, by the bales
  const sy = new THREE.Vector3(-1.85, F, -5.2);
  P.wood.add(new THREE.CylinderGeometry(0.05, 0.06, 1.75, 7).translate(0, 0.875, 0), M(sy.x, sy.y, sy.z), { color: 0x5a4430, uv: 2 });
  P.wood.add(new THREE.BoxGeometry(0.35, 0.3, 0.35).translate(0, 0.15, 0), M(sy.x, sy.y, sy.z, 0.4), { color: 0x4a3828, uv: 2 });
  P.wood.add(new THREE.BoxGeometry(0.08, 0.06, 0.5).translate(0, 1.72, 0.2), M(sy.x, sy.y, sy.z), { color: 0x5a4430, uv: 2 });
  const piv = new THREE.Vector3(sy.x, sy.y + 1.62, sy.z + 0.42);
  P.iron.add(rod(piv.clone().add(new THREE.Vector3(0, 0.1, 0)), piv, 0.008), null, { color: 0x2a2826 });
  P.iron.add(rod(piv.clone().add(new THREE.Vector3(0.18, 0.02, 0)), piv.clone().add(new THREE.Vector3(-0.62, -0.05, 0)), 0.012, 0.009), null, { color: 0x3a3632 });
  P.iron.add(new THREE.SphereGeometry(0.045, 8, 6), M(piv.x - 0.45, piv.y - 0.15, piv.z), { color: 0x2a2826 });
  P.iron.add(rod(new THREE.Vector3(piv.x - 0.45, piv.y - 0.04, piv.z), new THREE.Vector3(piv.x - 0.45, piv.y - 0.11, piv.z), 0.004), null, { color: 0x2a2826 });
  P.iron.add(rod(new THREE.Vector3(piv.x + 0.12, piv.y - 0.02, piv.z), new THREE.Vector3(piv.x + 0.12, piv.y - 0.55, piv.z), 0.005), null, { color: 0x2a2826 });
  P.sack(piv.x + 0.12, piv.y - 0.98, piv.z, { s: 0.75, color: 0xa08a62 });

  // --- the lanterns: one hung from the roof over the table (it casts the shadows), one on the kegs at the back
  const hookX = -2.3;
  const hookZ = -4.85;
  const hook = new THREE.Vector3(hookX, roofUnder(hookX, hookZ), hookZ);
  P.rope.add(rod(hook, new THREE.Vector3(hookX, 2.42, hookZ), 0.007), null, { color: 0x2a2622 });
  P.lantern(hookX, 1.82, hookZ, { lit: true, hang: true, shadow: true, intensity: 4.5 });
  P.lantern(-4.35, F + 1.0, -6.4, { lit: true, intensity: 2.8 });
  P.coil(-3.6, F, -5.9, { r: 0.28 });
  P.bucket(-2.9, F, -5.95);
  P.jug(-2.75, F, -6.15);
  P.bottle(-1.8, table.y, table.z - 0.38);

  return { roof, stackTop, table, stool, baleFrom, baleTo };
}

/** A keg on its own (one mesh, wood and hoops in vertex colour), lying along its local x, centred: for the chain. */
export function looseKeg(): THREE.Mesh {
  const b = new Batch();
  const m = M(0, 0, 0, 0, 0, Math.PI / 2).multiply(M(0, -0.25, 0));
  b.add(lathe([[0, 0], [0.15, 0], [0.18, 0.12], [0.19, 0.25], [0.18, 0.38], [0.15, 0.5], [0, 0.5]], 14), m, { color: 0x8a6a44, shade: (p, _n, c) => c.multiplyScalar(0.85 + 0.25 * Math.abs(Math.sin(Math.atan2(p.z, p.y) * 7))) });
  for (const hy of [0.05, 0.45]) b.add(new THREE.CylinderGeometry(0.163, 0.163, 0.03, 14, 1, true).translate(0, hy, 0), m, { color: 0x4a3a26 });
  const mesh = b.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72 }), true, true);
  mesh.name = 'keg';
  return mesh;
}
