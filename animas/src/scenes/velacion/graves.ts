import { THREE, M, boxUp, lathe } from '../../common';
import type { Props } from './props';
import { WALL_T, ground, wallZ } from './terrain';
import { plateGeometry } from './textures';

/** Kinds of grave marker. */
export type Kind = 'round' | 'gothic' | 'stonecross' | 'woodcross' | 'ironcross' | 'tomb' | 'slab' | 'obelisk' | 'urn';

export interface GraveSpec {
  /** Terrace and x of the grave's head; z of the head defaults to just in front of the wall behind. */
  t: number;
  x: number;
  kind: Kind;
  /** Epitaph cell. */
  ep: number;
  z?: number;
  yaw?: number;
  /** Paint of a box tomb or a wooden cross. */
  paint?: number;
  fence?: boolean;
  arch?: boolean;
  candles?: number;
  jars?: number;
  photo?: number;
  food?: boolean;
  bottles?: number;
  skulls?: number;
  cocks?: boolean;
  vases?: number;
  copal?: boolean;
  papel?: boolean;
  /** An old, untended grave: leaning, no petals. */
  old?: boolean;
  /** Tall church candles at the head. */
  cirios?: number;
  /** Pots of flowers. */
  pots?: number;
}

export interface Grave {
  spec: GraveSpec;
  /** Local (across, along) → world, on the ground. */
  at(lx: number, lz: number): THREE.Vector3;
  yaw: number;
  /** Where the candles gather (for a light and a halo). */
  glow: THREE.Vector3;
  /** Number of flames on it. */
  flames: number;
  /** Height of whatever the grave lays on the ground there (its mound), or the ground. */
  surface(x: number, z: number): number;
}

/** Ground clearance along a grave: head at local z 0, foot at about 1.9; +x is the grave's left as you face it. */
export function placeGrave(p: Props, s: GraveSpec): Grave {
  const r = p.r;
  const yaw = s.yaw ?? (r() - 0.5) * 0.1;
  const hz = s.z ?? wallZ(s.t, s.x) + WALL_T + 0.35;
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  // local x across (toward world -x when yaw = 0, as seen from the foot looking at the headstone the grave's
  // left is world -x... keep it simple: local x is world x, local z is world z, both turned by yaw)
  const at = (lx: number, lz: number) => {
    const x = s.x + lx * cos + lz * sin;
    const z = hz - lx * sin + lz * cos;
    return new THREE.Vector3(x, ground(x, z), z);
  };
  const W = (lx: number, ly: number, lz: number, ry = 0, rx = 0, rz = 0, sx = 1, sy = sx, sz = sx) => {
    const q = at(lx, lz);
    return M(q.x, q.y + ly, q.z, yaw + ry, rx, rz, sx, sy, sz);
  };
  const base = at(0, 0).y;
  const lean = s.old ? 0.12 : (r() - 0.5) * 0.04;
  const head0 = at(0, 0);
  const markerM = M(head0.x, head0.y, head0.z, yaw, -lean);
  /** In the marker's own frame, so its parts lean together. */
  const Wm = (lx: number, ly: number, lz: number, ry = 0, rx = 0, rz = 0) => markerM.clone().multiply(M(lx, ly, lz, ry, rx, rz));
  const glowPts: THREE.Vector3[] = [];
  const carvedTint = (c: number) => (q: THREE.Vector3, _n: THREE.Vector3, col: THREE.Color) => {
    col.set(c).multiplyScalar(0.9 + Math.sin(q.x * 13 + q.y * 7) * 0.04 + Math.sin(q.z * 17 + q.y * 3) * 0.04);
    // lichen and grime low down and on old stones
    const low = Math.max(0, 1 - (q.y - base) / 0.4);
    col.lerp(new THREE.Color(0x4a4a36), low * 0.35 + (s.old ? 0.25 : 0));
  };
  const stoneCol = [0xb4ada0, 0xa8a294, 0xc2bcae, 0x9c968a][Math.floor(r() * 4)];

  // --- The marker -------------------------------------------------------------------------------------------------
  const letters = (w: number, h: number, ly: number, lz: number, band: [number, number] = [0, 1], tilt = lean) => {
    const g = plateGeometry(w, h, p.atlasRect(s.ep), band);
    p.letters.add(g, tilt ? Wm(0, ly, lz) : W(0, ly, lz));
  };
  const headstone = (shape: 'round' | 'gothic', w: number, h: number, d: number) => {
    const sh = new THREE.Shape();
    sh.moveTo(-w / 2, 0);
    sh.lineTo(w / 2, 0);
    if (shape === 'round') {
      sh.lineTo(w / 2, h - w / 2);
      sh.absarc(0, h - w / 2, w / 2, 0, Math.PI, false);
    } else {
      sh.lineTo(w / 2, h - w * 0.55);
      sh.quadraticCurveTo(w / 2, h - w * 0.15, 0, h);
      sh.quadraticCurveTo(-w / 2, h - w * 0.15, -w / 2, h - w * 0.55);
    }
    sh.lineTo(-w / 2, 0);
    const g = new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 2, curveSegments: 14 });
    g.translate(0, -0.08, -d / 2);
    p.carved.add(g, Wm(0, 0, 0), { shade: carvedTint(stoneCol) });
    // a footing
    p.carved.add(boxUp(w + 0.14, 0.1, d + 0.14), W(0, -0.04, 0), { shade: carvedTint(stoneCol) });
    letters(w * 0.86, w * 0.86, (h - 0.08) * 0.45 + 0.02, d / 2 + 0.014, [0.02, 0.98]);
  };
  const head = s.kind;
  if (head === 'round') headstone('round', 0.62, 0.86, 0.11);
  else if (head === 'gothic') headstone('gothic', 0.6, 0.98, 0.12);
  else if (head === 'stonecross') {
    p.carved.add(boxUp(0.56, 0.3, 0.36), W(0, -0.05, 0), { shade: carvedTint(stoneCol) });
    p.carved.add(boxUp(0.46, 0.08, 0.28), W(0, 0.25, 0), { shade: carvedTint(stoneCol) });
    p.carved.add(boxUp(0.11, 0.95, 0.11), Wm(0, 0.33, 0), { shade: carvedTint(stoneCol) });
    p.carved.add(new THREE.BoxGeometry(0.5, 0.11, 0.11), Wm(0, 0.33 + 0.68, 0), { shade: carvedTint(stoneCol) });
    letters(0.5, 0.25, 0.1, 0.185, [0.22, 0.8], 0);
  } else if (head === 'woodcross') {
    const c = s.paint ?? 0xe8e4da;
    p.wood.add(boxUp(0.07, 1.25, 0.05), Wm(0, -0.2, 0), { color: c });
    p.wood.add(new THREE.BoxGeometry(0.52, 0.07, 0.05), Wm(0, 0.72, 0), { color: c });
    // the tin name plate nailed over the crossing
    p.iron.add(new THREE.BoxGeometry(0.22, 0.15, 0.006), Wm(0, 0.6, 0.03), { color: 0xd8d4c8 });
    letters(0.22, 0.15, 0.6, 0.0345, [0.2, 0.8]);
  } else if (head === 'ironcross') {
    p.carved.add(boxUp(0.36, 0.18, 0.26), W(0, -0.05, 0), { shade: carvedTint(stoneCol) });
    const ir = (g: THREE.BufferGeometry, ly: number, lz = 0, rz = 0) => p.iron.add(g, Wm(0, ly, lz, 0, 0, rz));
    ir(boxUp(0.03, 1.15, 0.03), 0.1);
    ir(new THREE.BoxGeometry(0.62, 0.03, 0.03), 0.92);
    ir(new THREE.TorusGeometry(0.15, 0.012, 6, 24), 0.92);
    for (const [lx, ly] of [
      [0, 1.27],
      [0.32, 0.92],
      [-0.32, 0.92],
    ]) {
      p.iron.add(new THREE.SphereGeometry(0.03, 8, 6), Wm(lx, ly, 0));
      p.iron.add(new THREE.ConeGeometry(0.025, 0.06, 6).rotateZ(lx === 0 ? 0 : (lx > 0 ? -1 : 1) * Math.PI / 2), Wm(lx * 1.12, lx === 0 ? ly + 0.05 : ly, 0));
    }
    // scrolls under the arms
    for (const sx of [-1, 1]) p.iron.add(new THREE.TorusGeometry(0.06, 0.008, 5, 14, Math.PI * 1.5), Wm(sx * 0.13, 0.78, 0, 0, 0, sx > 0 ? 0 : Math.PI));
    p.iron.add(new THREE.BoxGeometry(0.2, 0.14, 0.006), Wm(0, 0.58, 0.02), { color: 0xd8d4c8 });
    letters(0.2, 0.14, 0.58, 0.0245, [0.2, 0.8]);
  } else if (head === 'tomb') {
    const c = s.paint ?? 0x9ad0d0;
    const lo = new THREE.Color(c).multiplyScalar(0.82);
    p.paint.add(boxUp(0.9, 0.38, 1.95), W(0, -0.1, 1.0), { color: lo, uv: 1.4 });
    p.paint.add(boxUp(0.98, 0.06, 2.03), W(0, 0.28, 1.0), { color: 0xeeeae2, uv: 1.4 });
    // the tablet at the head, arched, with a cross on top
    const sh = new THREE.Shape();
    sh.moveTo(-0.38, 0);
    sh.lineTo(0.38, 0);
    sh.lineTo(0.38, 0.62);
    sh.absarc(0, 0.62, 0.38, 0, Math.PI, false);
    sh.lineTo(-0.38, 0);
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.16, bevelEnabled: false, curveSegments: 14 });
    g.translate(0, 0, -0.08);
    p.paint.add(g, W(0, 0.3, 0.12), { color: c, uv: 1.4 });
    p.paint.add(boxUp(0.06, 0.32, 0.06), W(0, 1.3, 0.12), { color: 0xf4f0e8 });
    p.paint.add(new THREE.BoxGeometry(0.22, 0.06, 0.06), W(0, 1.52, 0.12), { color: 0xf4f0e8 });
    // a white marble plaque on the tablet
    p.carved.add(new THREE.BoxGeometry(0.5, 0.5, 0.02), W(0, 0.72, 0.205), { color: 0xe8e4dc });
    letters(0.46, 0.46, 0.72, 0.2165, [0.02, 0.98], 0);
  } else if (head === 'slab') {
    p.carved.add(boxUp(0.86, 0.2, 1.85), W(0, -0.06, 1.05), { shade: carvedTint(stoneCol) });
    p.carved.add(boxUp(0.8, 0.04, 1.78), W(0, 0.14, 1.05), { shade: carvedTint(0xc8c2b4) });
    headstone('round', 0.66, 0.9, 0.12);
  }

  else if (head === 'obelisk') {
    // a stepped pedestal, a die with the inscription, a tall tapering needle with a pyramid point
    const tint = { shade: carvedTint(stoneCol) };
    p.carved.add(boxUp(0.62, 0.12, 0.62), W(0, -0.05, 0.1), tint);
    p.carved.add(boxUp(0.5, 0.1, 0.5), W(0, 0.07, 0.1), tint);
    p.carved.add(boxUp(0.4, 0.42, 0.4), W(0, 0.17, 0.1), tint);
    p.carved.add(boxUp(0.46, 0.06, 0.46), W(0, 0.59, 0.1), tint);
    p.carved.add(new THREE.CylinderGeometry(0.1, 0.15, 1.15, 4, 1).rotateY(Math.PI / 4).translate(0, 0.575, 0), Wm(0, 0.65, 0.1), tint);
    p.carved.add(new THREE.ConeGeometry(0.1, 0.14, 4).rotateY(Math.PI / 4).translate(0, 0.07, 0), Wm(0, 1.8, 0.1), tint);
    // a bronze wreath on the needle's face
    p.gold.add(new THREE.TorusGeometry(0.07, 0.012, 5, 16), Wm(0, 1.0, 0.1 + 0.115, 0, -0.04));
    letters(0.36, 0.36, 0.38, 0.1 + 0.205, [0.1, 0.95], 0);
  } else if (head === 'urn') {
    // a pedestal with a draped urn on top
    const tint = { shade: carvedTint(stoneCol) };
    p.carved.add(boxUp(0.46, 0.1, 0.46), W(0, -0.05, 0.1), tint);
    p.carved.add(boxUp(0.34, 0.55, 0.34), W(0, 0.05, 0.1), tint);
    p.carved.add(boxUp(0.4, 0.06, 0.4), W(0, 0.6, 0.1), tint);
    p.carved.add(lathe([[0, 0], [0.07, 0], [0.05, 0.04], [0.12, 0.14], [0.13, 0.22], [0.09, 0.3], [0.1, 0.32], [0.04, 0.34], [0.05, 0.38], [0, 0.39]], 14), W(0, 0.66, 0.1), tint);
    // the drape: a cloth of stone falling over one shoulder
    p.carved.add(new THREE.SphereGeometry(0.13, 10, 6, 0, Math.PI, 0, Math.PI * 0.6).scale(1.05, 0.9, 0.55), W(0.01, 0.94, 0.1, 0.4, 0.2, 0.3), tint);
    letters(0.3, 0.3, 0.32, 0.1 + 0.175, [0.1, 0.95], 0);
  }

  // --- The earth mound, outlined in petals, a cross of petals on it -------------------------------------------------
  const mound = head !== 'tomb' && head !== 'slab';
  const flat = !mound;
  const mh = 0.2;
  const ma = 0.36;
  const mb = 0.86;
  const mc = 1.05;
  const moundY = (lx: number, lz: number) => {
    const u = 1 - (lx / ma) ** 2 - ((lz - mc) / mb) ** 2;
    return u > 0 ? Math.sqrt(u) * mh : 0;
  };
  if (mound) {
    const g = new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2);
    const pos = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const n = Math.sin(pos.getX(i) * 9 + i) * 0.04;
      pos.setY(i, y * (1 + n));
    }
    g.computeVertexNormals();
    const c = at(0, mc);
    p.terrainSoil.add(g, M(c.x, c.y - 0.06, c.z, yaw, 0, 0, ma * 1.05, mh + 0.06, mb * 1.05), { uv: 1.2, color: s.old ? 0x7a6c56 : 0x5a4636 });
  }
  if (!s.old) {
    const ring = (fn: (a: number) => [number, number]) => {
      const n = 46;
      for (let i = 0; i < n; i++) {
        const [ax, az] = fn((i / n) * Math.PI * 2);
        const [bx, bz] = fn(((i + 1) / n) * Math.PI * 2);
        const A = at(ax, az);
        const B = at(bx, bz);
        p.petals.line(A, B, 0.08, 42, (x, z) => ground(x, z) + 0.005);
      }
    };
    if (mound) {
      ring((a) => [Math.cos(a) * (ma + 0.08), mc + Math.sin(a) * (mb + 0.08)]);
      // the cross on top
      const top = (lx: number, lz: number) => {
        const q = at(lx, lz);
        q.y += moundY(lx, lz) - 0.01;
        return q;
      };
      for (let i = 0; i < 30; i++) p.petals.add(top((r() - 0.5) * 0.06, mc - 0.6 + (i / 30) * 1.25), 0.6);
      for (let i = 0; i < 14; i++) p.petals.add(top(-0.22 + (i / 14) * 0.44, mc - 0.25 + (r() - 0.5) * 0.05), 0.6);
      // a few heads of marigold laid on the mound
      for (let i = 0; i < 6; i++) {
        const lx = (r() - 0.5) * 0.4;
        const lz = mc + (r() - 0.5) * 1.3;
        const q = top(lx, lz);
        if (moundY(lx, lz) > 0.05) p.flowers.add(q.setY(q.y + 0.02), 0.7);
      }
    } else {
      // round the tomb's foot
      const hw = 0.58;
      const corners = [at(-hw, 0.0), at(hw, 0.0), at(hw, 2.1), at(-hw, 2.1)];
      for (let i = 1; i < 4; i++) p.petals.line(corners[i - 1], corners[i], 0.09, 45, (x, z) => ground(x, z) + 0.005);
      // a white cloth with a lace edge laid over the top, and flowers on it
      const top = at(0, 1.0).y + 0.34;
      p.cloth.add(new THREE.PlaneGeometry(0.7, 1.2).rotateX(-Math.PI / 2), W(0, top - at(0, 0).y + 0.002 + (at(0, 0).y - at(0, 1.0).y), 1.0), { color: 0xf2eee4 });
      for (let i = 0; i < 5; i++) {
        const q = at((r() - 0.5) * 0.4, 0.6 + r() * 0.9);
        p.flowers.add(q.setY(top + 0.03), 0.75);
      }
    }
  }

  // --- Dressing -----------------------------------------------------------------------------------------------------
  const footZ = mound ? mc + mb + 0.2 : 2.25;
  const topY = (lx: number, lz: number) => {
    // on the tomb's top or the slab, else the ground (or the mound's skin)
    if (head === 'tomb' && Math.abs(lx) < 0.44 && lz > 0.1 && lz < 1.95) return at(0, 1.0).y + 0.34;
    if (head === 'slab' && Math.abs(lx) < 0.4 && lz > 0.2 && lz < 1.9) return at(0, 1.05).y + 0.18;
    return at(lx, lz).y + (mound ? moundY(lx, lz) : 0);
  };
  let flames = 0;
  if (s.candles) {
    // a row across the foot, the rest up both sides
    const n = s.candles;
    const across = Math.min(n, 5);
    for (let i = 0; i < across; i++) {
      const lx = across === 1 ? 0 : -0.42 + (i / (across - 1)) * 0.84;
      const q = at(lx + (r() - 0.5) * 0.04, footZ + (r() - 0.5) * 0.06);
      glowPts.push(p.candle(q.x, q.z, 0.12 + r() * 0.2, 0.024 + r() * 0.012));
    }
    for (let i = across; i < n; i++) {
      const side = i % 2 ? 1 : -1;
      const lz = footZ - 0.35 - Math.floor((i - across) / 2) * 0.32;
      const q = at(side * (head === 'tomb' || head === 'slab' ? 0.56 : 0.5), lz);
      glowPts.push(p.candle(q.x, q.z, 0.1 + r() * 0.22, 0.022 + r() * 0.012));
    }
    flames += n;
  }
  if (s.jars) {
    for (let i = 0; i < s.jars; i++) {
      const lx = (i % 2 ? 1 : -1) * (0.2 + Math.floor(i / 2) * 0.12);
      const lz = head === 'tomb' ? 0.35 : 0.3;
      const y = head === 'tomb' || head === 'slab' ? topY(lx, lz) : undefined;
      const q = at(lx, lz);
      glowPts.push(p.veladora(q.x, q.z, y));
    }
    flames += s.jars;
  }
  if (s.vases) for (let i = 0; i < s.vases; i++) {
    const lx = (i % 2 ? 1 : -1) * 0.38;
    const q = at(lx, 0.22);
    p.vase(q.x, q.z, head === 'tomb' || head === 'slab' ? topY(lx * 0.9, 0.22) : undefined);
  }
  if (s.cocks) {
    const q = at(-0.3, 0.32);
    p.cockscomb(q.x, q.z, head === 'tomb' || head === 'slab' ? topY(-0.3, 0.32) : undefined);
  }
  if (s.photo !== undefined) {
    const lz = head === 'tomb' ? 0.32 : head === 'stonecross' ? 0.24 : 0.2;
    const q = at(0.12, lz);
    p.photo(q.x, topY(0.12, lz), q.z, yaw, s.photo);
  }
  if (s.food) {
    const lz = mound ? footZ + 0.25 : 1.3;
    const q = at(0.1, lz);
    p.offering(q.x, mound ? q.y : topY(0.1, lz), q.z, yaw + (r() - 0.5));
  }
  if (s.bottles) for (let i = 0; i < s.bottles; i++) {
    const lx = 0.32 - i * 0.09;
    const lz = mound ? footZ + 0.18 : 0.45;
    const q = at(lx, lz);
    p.bottle(q.x, q.z, mound ? undefined : topY(lx, lz));
  }
  if (s.skulls) for (let i = 0; i < s.skulls; i++) {
    const lx = -0.25 + i * 0.12;
    const lz = mound ? footZ + 0.12 : 0.55;
    const q = at(lx, lz);
    p.skull(q.x, mound ? q.y : topY(lx, lz), q.z, yaw + (r() - 0.5) * 0.6, 0.9);
  }
  if (s.arch) {
    const q = at(0, mound ? 0.3 : 0.45);
    p.arch(q.x, q.y - 0.05, q.z, yaw, 1.05, head === 'tomb' ? 1.75 : 1.3);
  }
  if (s.copal) {
    const q = at(-0.42, footZ + 0.28);
    p.burner(q.x, q.z);
  }
  if (s.papel) p.canes(at(-0.62, footZ + 0.05), at(0.62, footZ + 0.05), 1.15, 0.1);
  if (s.cirios) for (let i = 0; i < s.cirios; i++) {
    const lx = (i % 2 ? 1 : -1) * (flat ? 0.38 : 0.44);
    const lz = flat ? 0.28 + Math.floor(i / 2) * 0.5 : 0.18 + Math.floor(i / 2) * 0.55;
    const q = at(lx, lz);
    glowPts.push(p.cirio(q.x, q.z, flat ? topY(lx, lz) : undefined));
    flames++;
  }
  if (s.pots) for (let i = 0; i < s.pots; i++) {
    const lx = (i % 2 ? -1 : 1) * (flat ? 0.6 : 0.52);
    const lz = 0.55 + i * 0.45;
    const q = at(lx, lz);
    p.pot(q.x, q.z);
  }
  // weeds and grass come up wherever the stone meets the earth; more on the old graves
  {
    const n = s.old ? 9 : 4;
    for (let i = 0; i < n; i++) {
      const side = i % 2 ? 1 : -1;
      const lx = side * (flat ? 0.55 : head === 'woodcross' || head === 'ironcross' ? 0.2 : 0.38) + (r() - 0.5) * 0.08;
      const lz = (flat ? -0.05 + r() * 2.2 : -0.08 + r() * 0.15) + (s.old ? r() * 1.5 : 0);
      const q = at(lx, lz);
      p.tuft(q.x, q.z, undefined, s.old ? 8 : 5, s.old ? 0.26 : 0.16, s.old ? 0.6 + r() * 0.4 : r());
    }
  }

  // --- A low iron railing round the plot --------------------------------------------------------------------------
  if (s.fence) {
    const hw = 0.68;
    const z0 = -0.25;
    const z1 = 2.3;
    const corners = [at(-hw, z0), at(hw, z0), at(hw, z1), at(-hw, z1)];
    for (let k = 0; k < 4; k++) {
      const a = corners[k];
      const b = corners[(k + 1) % 4];
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      const ang = Math.atan2(b.z - a.z, b.x - a.x);
      const front = k === 2;
      const n = Math.round(len / 0.085);
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        // a gap for the little gate in the front rail
        if (front && t > 0.36 && t < 0.64) continue;
        const x = a.x + (b.x - a.x) * t;
        const z = a.z + (b.z - a.z) * t;
        const y = ground(x, z);
        p.iron.add(boxUp(0.012, 0.52, 0.012), M(x, y - 0.04, z));
        if (i % 2 === 0) p.iron.add(new THREE.ConeGeometry(0.014, 0.05, 4), M(x, y + 0.5, z));
      }
      for (const h of [0.08, 0.42]) {
        const segs = front ? [[0, 0.36], [0.64, 1]] : [[0, 1]];
        for (const [t0, t1] of segs) {
          const ax = a.x + (b.x - a.x) * t0;
          const az = a.z + (b.z - a.z) * t0;
          const bx = a.x + (b.x - a.x) * t1;
          const bz = a.z + (b.z - a.z) * t1;
          const l = Math.hypot(bx - ax, bz - az);
          const mx = (ax + bx) / 2;
          const mz = (az + bz) / 2;
          p.iron.add(new THREE.BoxGeometry(l, 0.014, 0.016), M(mx, ground(mx, mz) + h, mz, -ang));
        }
      }
      // corner post with a knob
      const y = ground(a.x, a.z);
      p.iron.add(boxUp(0.035, 0.6, 0.035), M(a.x, y - 0.04, a.z));
      p.iron.add(new THREE.SphereGeometry(0.03, 8, 6), M(a.x, y + 0.58, a.z));
    }
  }

  const glow = new THREE.Vector3();
  if (glowPts.length) {
    for (const q of glowPts) glow.add(q);
    glow.divideScalar(glowPts.length);
  } else glow.copy(at(0, footZ)).setY(base + 0.2);
  const surface = (x: number, z: number) => {
    // world → the grave's own frame
    const dx = x - s.x;
    const dz = z - hz;
    const lx = dx * cos - dz * sin;
    const lz = dx * sin + dz * cos;
    return ground(x, z) + (mound ? moundY(lx, lz) : 0);
  };
  return { spec: s, at, yaw, glow, flames, surface };
}

/** A small family chapel: painted walls, an arched doorway behind an iron grille, candles inside, a plaque. */
export function familyChapel(p: Props, x: number, z: number, ry: number, paint: number, ep: number, roof: 'dome' | 'gable'): { light: THREE.Vector3; glow: THREE.Vector3; door: THREE.Vector3 } {
  const r = p.r;
  const cos = Math.cos(ry);
  const sin = Math.sin(ry);
  const y0 = Math.min(ground(x, z), ground(x - 1, z + 1), ground(x + 1, z + 1), ground(x, z - 1)) - 0.05;
  const W = (lx: number, ly: number, lz: number, rry = 0, rx = 0, rz = 0) => M(x + lx * cos + lz * sin, y0 + ly, z - lx * sin + lz * cos, ry + rry, rx, rz);
  const P = (lx: number, ly: number, lz: number) => new THREE.Vector3(x + lx * cos + lz * sin, y0 + ly, z - lx * sin + lz * cos);
  const w = 1.9;
  const d = 2.1;
  const h = 2.15;
  const t = 0.16;
  const c = new THREE.Color(paint);
  const trim = new THREE.Color(0xf2eee6);
  // plinth
  p.carved.add(boxUp(w + 0.2, 0.25, d + 0.2), W(0, -0.1, 0), { color: 0xa49e92 });
  p.carved.add(boxUp(w - 0.1, 0.02, d - 0.1), W(0, 0.15, 0), { color: 0x6a665e });
  // side and back walls
  for (const s of [-1, 1]) p.paint.add(boxUp(t, h, d), W(s * (w / 2 - t / 2), 0.15, 0), { color: c, uv: 1.4 });
  p.paint.add(boxUp(w, h, t), W(0, 0.15, -d / 2 + t / 2), { color: c, uv: 1.4 });
  // the front: piers each side of the door, a lintel band, pilasters, a cornice and a pediment
  const dw = 0.78;
  const dh = 1.5;
  const pw = (w - dw) / 2;
  for (const s of [-1, 1]) {
    p.paint.add(boxUp(pw, h, t), W(s * (dw / 2 + pw / 2), 0.15, d / 2 - t / 2), { color: c, uv: 1.4 });
    p.paint.add(boxUp(0.16, h + 0.05, 0.06), W(s * (w / 2 - 0.08), 0.15, d / 2 + 0.03), { color: trim, uv: 1.4 });
  }
  p.paint.add(boxUp(dw, h - dh, t), W(0, 0.15 + dh, d / 2 - t / 2), { color: c, uv: 1.4 });
  // arch over the door (a half ring of trim)
  p.paint.add(new THREE.TorusGeometry(dw / 2, 0.05, 6, 16, Math.PI), W(0, 0.15 + dh - 0.02, d / 2 + 0.01), { color: trim });
  // a fanlight of coloured glass in the arch, lit by the candles inside
  p.stained.add(roseHalf(dw / 2 - 0.05), W(0, 0.15 + dh - 0.01, d / 2 + 0.008), { color: new THREE.Color(2.4, 2.0, 1.6) });
  p.paint.add(boxUp(w + 0.12, 0.1, d + 0.12), W(0, 0.15 + h, 0), { color: trim, uv: 1.4 });
  const sh = new THREE.Shape();
  sh.moveTo(-w / 2 - 0.06, 0);
  sh.lineTo(w / 2 + 0.06, 0);
  sh.lineTo(0, 0.5);
  sh.lineTo(-w / 2 - 0.06, 0);
  const ped = new THREE.ExtrudeGeometry(sh, { depth: 0.12, bevelEnabled: false });
  p.paint.add(ped, W(0, 0.25 + h, d / 2 - 0.08), { color: c, uv: 1.4 });
  // the plaque in the pediment's foot
  p.carved.add(new THREE.BoxGeometry(1.0, 0.24, 0.03), W(0, 0.15 + dh + 0.32, d / 2 + 0.01), { color: 0xe6e2d8 });
  p.letters.add(plateGeometry(0.96, 0.24, p.atlasRect(ep), [0.3, 0.75]), W(0, 0.15 + dh + 0.32, d / 2 + 0.027));
  // a cross on the apex
  p.carved.add(boxUp(0.05, 0.36, 0.05), W(0, 0.25 + h + 0.48, d / 2 - 0.02), { color: 0xe8e4dc });
  p.carved.add(new THREE.BoxGeometry(0.2, 0.05, 0.05), W(0, 0.25 + h + 0.7, d / 2 - 0.02), { color: 0xe8e4dc });
  // the roof
  if (roof === 'dome') {
    p.paint.add(new THREE.CylinderGeometry(0.62, 0.66, 0.2, 20).translate(0, 0.1, 0), W(0, 0.25 + h, -0.1), { color: trim });
    p.tiles.add(new THREE.SphereGeometry(0.62, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), W(0, 0.45 + h, -0.1), { color: 0x6aa0a8, uv: 3 });
    p.paint.add(new THREE.SphereGeometry(0.06, 8, 6), W(0, 1.08 + h, -0.1), { color: trim });
  } else {
    const roofG = new THREE.BoxGeometry(w / 2 + 0.25, 0.05, d + 0.2);
    for (const s of [-1, 1]) p.tiles.add(roofG, W(s * (w / 4 + 0.02), 0.25 + h + 0.24, -0.05, 0, 0, -s * 0.48), { uv: 2.2 });
    p.paint.add(new THREE.BoxGeometry(0.1, 0.08, d + 0.2), W(0, 0.25 + h + 0.48, -0.05), { color: 0x8a4a34 });
  }
  // the iron grille in the doorway: bars, two rails, an arched top of bars
  for (let i = 0; i <= 7; i++) {
    const lx = -dw / 2 + 0.06 + (i / 7) * (dw - 0.12);
    const top = dh - 0.02 + Math.sqrt(Math.max(0, (dw / 2) ** 2 - lx * lx)) * 0.9;
    p.iron.add(boxUp(0.014, top, 0.014), W(lx, 0.15, d / 2 - 0.03));
  }
  for (const hy of [0.25, 0.9, dh - 0.05]) p.iron.add(new THREE.BoxGeometry(dw, 0.02, 0.02), W(0, 0.15 + hy, d / 2 - 0.03));
  p.iron.add(new THREE.TorusGeometry(0.12, 0.01, 5, 14), W(0, 0.15 + 1.2, d / 2 - 0.03));
  // inside: an altar shelf with a cloth, a crucifix, photographs, candles and flowers
  p.carved.add(boxUp(w - 0.4, 0.75, 0.38), W(0, 0.15, -d / 2 + 0.35), { color: 0xd8d2c4 });
  p.cloth.add(new THREE.PlaneGeometry(w - 0.38, 0.4).rotateX(-Math.PI / 2), W(0, 0.905, -d / 2 + 0.35), { color: 0xf4f0e8 });
  p.cloth.add(new THREE.PlaneGeometry(w - 0.38, 0.22), W(0, 0.79, -d / 2 + 0.545), { color: 0xf4f0e8 });
  p.gold.add(boxUp(0.03, 0.5, 0.02), W(0, 0.9, -d / 2 + 0.25));
  p.gold.add(new THREE.BoxGeometry(0.24, 0.03, 0.02), W(0, 1.28, -d / 2 + 0.25));
  const glowPts: THREE.Vector3[] = [];
  for (let i = 0; i < 9; i++) {
    const q = P(-0.65 + (i / 8) * 1.3, 0, -d / 2 + 0.3 + (i % 2) * 0.12);
    glowPts.push(p.candle(q.x, q.z, 0.12 + r() * 0.16, 0.022, y0 + 0.905));
  }
  for (const lx of [-0.4, 0.4]) {
    const q = P(lx, 0, -d / 2 + 0.22);
    p.photo(q.x, y0 + 0.905, q.z, ry, Math.floor(r() * 4), 1.1);
  }
  for (const lx of [-0.7, 0.7]) {
    const q = P(lx, 0, -d / 2 + 0.22);
    p.vase(q.x, q.z, y0 + 0.905, 8, false);
  }
  // outside: candles along the step, marigolds in vases by the door
  for (let i = 0; i < 6; i++) {
    const q = P(-0.75 + (i / 5) * 1.5, 0, d / 2 + 0.28);
    glowPts.push(p.candle(q.x, q.z, 0.1 + r() * 0.2, 0.024));
  }
  for (const s of [-1, 1]) {
    const q = P(s * 0.62, 0, d / 2 + 0.2);
    p.vase(q.x, q.z, undefined, 9, false);
  }
  const doorStep = P(0, 0, d / 2 + 0.25);
  const glow = new THREE.Vector3();
  for (const q of glowPts) glow.add(q);
  glow.divideScalar(glowPts.length);
  // petals from the step out
  for (let i = 0; i < 4; i++) p.petals.line(P(-0.3, 0, d / 2 + 0.4 + i * 0.03), P(0.3, 0, d / 2 + 0.45 + i * 0.03), 0.06, 40, (xx, zz) => ground(xx, zz) + 0.005);
  return { light: P(0, 1.15, 0.1), glow, door: doorStep };
}

/** The upper half of a rose window as a half disc, its uvs on the rose's half of the stained-glass batch. */
export function roseHalf(r: number): THREE.BufferGeometry {
  const g = new THREE.CircleGeometry(r, 18, 0, Math.PI);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) + 2);
  return g;
}

/** A whole rose window (a disc), uvs as above. */
export function roseDisc(r: number): THREE.BufferGeometry {
  const g = new THREE.CircleGeometry(r, 24);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) + 2);
  return g;
}

/** A pointed-arch lancet of w × h, its uvs spanning the lancet texture. */
export function lancet(w: number, h: number): THREE.BufferGeometry {
  const sh = new THREE.Shape();
  sh.moveTo(-w / 2, 0);
  sh.lineTo(w / 2, 0);
  sh.lineTo(w / 2, h * 0.68);
  sh.quadraticCurveTo(w / 2, h * 0.94, 0, h);
  sh.quadraticCurveTo(-w / 2, h * 0.94, -w / 2, h * 0.68);
  sh.lineTo(-w / 2, 0);
  const g = new THREE.ShapeGeometry(sh, 10);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) / w + 0.5, pos.getY(i) / h);
  return g;
}
