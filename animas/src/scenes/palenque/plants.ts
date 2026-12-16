import { Batch, M, THREE, fbm2, noise2, rng, rockGeometry, tubeAlong } from '../../common';
import { mesquiteTexture } from './paint';
import { addPainted } from './kit';
import { FLOOR, SITE, bench, benchX, fieldWeight, h, pathDist } from './terrain';

/** Is (x, z) clear of the yard's works (shed, pit, heap, mill, track)? */
export function clearOfWorks(x: number, z: number, pad = 0): boolean {
  const S = SITE.shed;
  if (x > S.x0 - 0.9 - pad && x < S.x1 + 0.9 + pad && z > S.z0 - 0.9 - pad && z < S.z1 + 0.9 + pad) return false;
  if (Math.hypot(x - SITE.pit.x, z - SITE.pit.z) < 2.5 + pad) return false;
  if (Math.hypot(x - SITE.mill.x, z - SITE.mill.z) < 3.5 + pad) return false;
  if (Math.hypot(x - SITE.heap.x, z - SITE.heap.z) < 1.5 + pad) return false;
  if (pathDist(x, z) < 0.75 + pad) return false;
  return true;
}

// ---------------------------------------------------------------------------------------------------------------
// Agave: a rosette of stiff, channelled, blue-grey leaves, each ending in a dark spine.

function agaveGeometry(seed: number): THREE.BufferGeometry {
  const r = rng(seed);
  const pos: number[] = [];
  const col: number[] = [];
  const up = new THREE.Vector3(0, 1, 0);
  const push = (p: THREE.Vector3, c: [number, number, number]) => {
    pos.push(p.x, p.y, p.z);
    col.push(...c);
  };
  const tri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, ca: [number, number, number], cb: [number, number, number], cc: [number, number, number]) => {
    push(a, ca);
    push(b, cb);
    push(c, cc);
  };
  // rings: count, length, elevation (radians), width
  const rings: [number, number, number, number][] = [
    [5, 0.5, 1.32, 0.07],
    [8, 0.72, 1.0, 0.1],
    [10, 0.86, 0.68, 0.12],
    [9, 0.8, 0.38, 0.12],
  ];
  const STATIONS = 5;
  let a0 = r() * 6.28;
  rings.forEach(([n, len, elev, wid], ri) => {
    for (let i = 0; i < n; i++) {
      const az = a0 + (i / n) * Math.PI * 2 + (r() - 0.5) * 0.35;
      const L = len * (0.85 + r() * 0.3);
      const e0 = elev + (r() - 0.5) * 0.2;
      const droop = ri >= 2 ? 0.18 + r() * 0.2 : 0.04;
      const fwd = new THREE.Vector3(Math.sin(az), 0, Math.cos(az));
      const side = new THREE.Vector3().crossVectors(up, fwd).normalize();
      const base = fwd.clone().multiplyScalar(0.05 + ri * 0.025).setY(0.04 + (3 - ri) * 0.03);
      const st: { l: THREE.Vector3; m: THREE.Vector3; rr: THREE.Vector3; t: number }[] = [];
      let p = base.clone();
      for (let s = 0; s < STATIONS; s++) {
        const t = s / (STATIONS - 1);
        const e = e0 - droop * t * t;
        const dir = fwd.clone().multiplyScalar(Math.cos(e)).addScaledVector(up, Math.sin(e));
        const nrm = new THREE.Vector3().crossVectors(side, dir).normalize();
        const w = wid * (t < 0.22 ? 0.75 + t * 1.1 : Math.max(0, (1 - t) / 0.78)) * 0.5;
        const fold = w * 0.55;
        st.push({ l: p.clone().addScaledVector(side, w).addScaledVector(nrm, fold), m: p.clone(), rr: p.clone().addScaledVector(side, -w).addScaledVector(nrm, fold), t });
        if (s < STATIONS - 1) p = p.clone().addScaledVector(dir, L / (STATIONS - 1));
      }
      const cAt = (t: number, edge: boolean): [number, number, number] => {
        const k = edge ? 0.92 : 1.0;
        if (t < 0.15) return [0.95 * k, 1.02 * k, 0.85 * k];
        if (t > 0.9) return [0.55 * k, 0.5 * k, 0.42 * k];
        return [k, k, k];
      };
      for (let s = 0; s < STATIONS - 1; s++) {
        const A = st[s];
        const Bn = st[s + 1];
        tri(A.l, A.m, Bn.l, cAt(A.t, true), cAt(A.t, false), cAt(Bn.t, true));
        tri(A.m, Bn.m, Bn.l, cAt(A.t, false), cAt(Bn.t, false), cAt(Bn.t, true));
        tri(A.m, A.rr, Bn.m, cAt(A.t, false), cAt(A.t, true), cAt(Bn.t, false));
        tri(A.rr, Bn.rr, Bn.m, cAt(A.t, true), cAt(Bn.t, true), cAt(Bn.t, false));
      }
      // the terminal spine
      const tip = st[STATIONS - 1].m;
      const prev = st[STATIONS - 2].m;
      const d = tip.clone().sub(prev).normalize();
      const sp = tip.clone().addScaledVector(d, 0.06);
      const dk: [number, number, number] = [0.12, 0.08, 0.06];
      const o1 = side.clone().multiplyScalar(0.008);
      tri(tip.clone().add(o1), tip.clone().sub(o1), sp, dk, dk, dk);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

export function buildAgaves(): THREE.Group {
  const group = new THREE.Group();
  const r = rng(515);
  const spots: [number, number, number][] = [];
  // the rows along the terraces, one per bench, a plant every metre or so
  for (let k = 1; k <= 4; k++) {
    const x0 = benchX(k);
    for (let z = -9.3 + r() * 0.4; z < 9.4; z += 1.05 + r() * 0.25) {
      const x = x0 + (r() - 0.5) * 0.22;
      if (x < -9.55) continue;
      if (Math.hypot(x - SITE.tree.x, z - SITE.tree.z) < 1.4) continue;
      if (CACTI.some(([cx, cz]) => Math.hypot(x - cx, z - cz) < 1.1)) continue;
      if (Math.abs(z - 9.1) < 0.55) continue;
      spots.push([x, z, 0.95 + r() * 0.42]);
    }
  }
  // young plants and strays round the yard's edges
  for (let i = 0; i < 70 && spots.length < 98; i++) {
    const x = -2.8 + r() * 12.4;
    const z = -9.4 + r() * 18.6;
    if (!clearOfWorks(x, z, 0.6)) continue;
    if (Math.abs(z - 9.1) < 0.6) continue;
    const edge = Math.max(Math.abs(x), Math.abs(z));
    if (edge < 7.5 && r() < 0.8) continue;
    if (CACTI.some(([cx, cz]) => Math.hypot(x - cx, z - cz) < 1.0) || Math.hypot(x - SITE.tree.x, z - SITE.tree.z) < 1.6) continue;
    spots.push([x, z, 0.4 + r() * 0.45]);
  }
  const geos = [agaveGeometry(11), agaveGeometry(29)];
  const mat = new THREE.MeshStandardMaterial({ color: 0x92aa9e, roughness: 0.5, metalness: 0, vertexColors: true, side: THREE.DoubleSide, envMapIntensity: 0.8 });
  const per: [number, number, number][][] = [[], []];
  spots.forEach((s, i) => per[i % 2].push(s));
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const c = new THREE.Color();
  per.forEach((list, gi) => {
    const im = new THREE.InstancedMesh(geos[gi], mat, list.length);
    list.forEach(([x, z, s], i) => {
      const y = h(x, z) - 0.03;
      e.set((r() - 0.5) * 0.12, r() * 6.28, (r() - 0.5) * 0.12);
      q.setFromEuler(e);
      m4.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(s, s * (0.9 + r() * 0.25), s));
      im.setMatrixAt(i, m4);
      c.setHSL(0.44 + (r() - 0.5) * 0.05, 0.06 + r() * 0.1, 0.44 + r() * 0.08);
      c.multiplyScalar(2.0);
      im.setColorAt(i, c);
    });
    im.castShadow = true;
    im.receiveShadow = true;
    group.add(im);
  });
  return group;
}

// ---------------------------------------------------------------------------------------------------------------
// Organ-pipe cactus: clusters of ribbed green columns standing straight up.

export const CACTI: [number, number, number][] = [
  [8.5, -1.6, 7],
  [-4.9, -8.7, 6],
  [-9.0, 1.6, 5],
];

function columnGeometry(rad: number, height: number, lean: THREE.Vector2, seed: number): THREE.BufferGeometry {
  const RAD = 16;
  const RINGS = 13;
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const ribs = 6 + (seed % 2);
  const ringY: number[] = [];
  for (let j = 0; j <= RINGS; j++) ringY.push(j / RINGS);
  for (let j = 0; j <= RINGS + 3; j++) {
    let t: number;
    let rr: number;
    if (j <= RINGS) {
      t = (j / RINGS) * (height - rad * 0.8);
      rr = rad * (1 + (j === 0 ? 0.08 : 0)) * (1 - 0.06 * (j / RINGS));
    } else {
      const k = (j - RINGS) / 3;
      t = height - rad * 0.8 + Math.sin((k * Math.PI) / 2) * rad * 0.8;
      // a blunt, rounded crown (no needle-fine tip to flicker against the sky)
      rr = rad * 0.94 * Math.pow(Math.cos((k * Math.PI) / 2), 0.55) + 0.004;
    }
    const u = t / height;
    const cx = lean.x * u * u;
    const cz = lean.y * u * u;
    for (let i = 0; i <= RAD; i++) {
      const a = (i / RAD) * Math.PI * 2;
      const rib = Math.cos(a * ribs);
      const R = rr * (1 + 0.17 * rib);
      pos.push(cx + Math.cos(a) * R, t, cz + Math.sin(a) * R);
      const crest = Math.max(0, rib);
      const band = 0.9 + 0.1 * Math.sin(t * 9 + seed);
      const age = 1 - 0.35 * Math.max(0, 1 - t / 0.6);
      const k = (0.78 + crest * 0.35) * band * age;
      // areoles: pale dots along the crests
      const ar = crest > 0.96 && Math.sin(t * 38) > 0.85 ? 1.5 : 1;
      col.push(k * ar * (t < 0.5 ? 1.15 : 1), k * ar, k * ar * (t < 0.5 ? 0.85 : 1));
    }
  }
  const W = RAD + 1;
  for (let j = 0; j < RINGS + 3; j++)
    for (let i = 0; i < RAD; i++) {
      const a = j * W + i;
      idx.push(a, a + W, a + 1, a + 1, a + W, a + W + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g.toNonIndexed();
}

export function buildCacti(): THREE.Mesh {
  const b = new Batch();
  const r = rng(77);
  CACTI.forEach(([x, z, n], ci) => {
    const y = h(x, z) - 0.05;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + r() * 0.6;
      const d = i === 0 ? 0 : 0.18 + r() * 0.2;
      const height = (i === 0 ? 3.6 : 2.0 + r() * 1.7) * (ci === 2 ? 0.85 : 1);
      const rad = 0.1 + r() * 0.035;
      const lean = new THREE.Vector2(Math.cos(a) * (0.12 + r() * 0.2), Math.sin(a) * (0.12 + r() * 0.2));
      const g = columnGeometry(rad, height, lean, ci * 10 + i);
      // the sun-bleached green of old columns, fresher on the young
      const tint = new THREE.Color().setHSL(0.27 + r() * 0.04, 0.32, 0.27 + r() * 0.06);
      addPainted(b, g, M(x + Math.cos(a) * d, y, z + Math.sin(a) * d, r() * 6), { color: tint });
    }
    // the stout common trunk
    b.add(new THREE.CylinderGeometry(0.2, 0.28, 0.55, 12), M(x, y + 0.27, z), { color: 0x6a6040 });
  });
  const mesh = b.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, color: 0xffffff }));
  return mesh;
}

// ---------------------------------------------------------------------------------------------------------------
// Mesquite: a gnarled trunk, low spreading limbs, and a lacy canopy of feathery leaves.

export function buildMesquite(wood: Batch): THREE.Mesh {
  const r = rng(404);
  const base = SITE.tree.clone();
  base.y = h(base.x, base.z) - 0.1;
  const tips: THREE.Vector3[] = [];
  const limb = (p0: THREE.Vector3, dir: THREE.Vector3, len: number, rad: number, depth: number) => {
    const pts = [p0.clone()];
    let p = p0.clone();
    const d = dir.clone();
    const n = 4;
    for (let i = 0; i < n; i++) {
      d.x += (r() - 0.5) * 0.5;
      d.z += (r() - 0.5) * 0.5;
      d.y += (r() - 0.5) * 0.3 - 0.04 * depth;
      d.normalize();
      p = p.clone().addScaledVector(d, len / n);
      pts.push(p);
    }
    wood.add(tubeAlong(pts, rad, 7), null, { color: 0x4a3a30 });
    // taper: a thinner tube along the outer half
    if (depth < 3) {
      const k = 2 + Math.floor(r() * 2);
      for (let i = 0; i < k; i++) {
        const nd = d.clone();
        nd.x += (r() - 0.5) * 1.4;
        nd.z += (r() - 0.5) * 1.4;
        nd.y = Math.max(-0.1, nd.y + (r() - 0.3) * 0.6);
        nd.normalize();
        limb(pts[3 + (i % 2)], nd, len * (0.62 + r() * 0.2), rad * 0.6, depth + 1);
      }
    } else tips.push(p);
    if (depth >= 2) tips.push(pts[2]);
  };
  // twin leaning trunks
  limb(base, new THREE.Vector3(0.35, 1, -0.15).normalize(), 2.0, 0.17, 0);
  limb(base.clone().add(new THREE.Vector3(0.1, 0, 0.1)), new THREE.Vector3(-0.5, 1, 0.3).normalize(), 1.7, 0.13, 1);
  // root flare
  wood.add(rockGeometry(0.3, 4, 1, 0.3), M(base.x, base.y + 0.05, base.z, 0, 0, 0, 1, 0.5, 1), { color: 0x4a3a30 });

  // leaf sprays: crossed cards round every tip, drooping a little
  const tex = mesquiteTexture();
  const cards = new Batch();
  const card = new THREE.PlaneGeometry(0.9, 0.9).translate(0, 0.4, 0);
  for (const t of tips) {
    const k = 4 + Math.floor(r() * 3);
    for (let i = 0; i < k; i++) {
      const s = 0.7 + r() * 0.6;
      const p = t.clone().add(new THREE.Vector3((r() - 0.5) * 0.7, (r() - 0.3) * 0.4, (r() - 0.5) * 0.7));
      const tint = new THREE.Color().setHSL(0.2 + r() * 0.06, 0.3, 0.55 + r() * 0.2);
      cards.add(card, M(p.x, p.y, p.z, r() * 6.28, -0.9 - r() * 0.9, (r() - 0.5) * 0.6, s), { color: tint });
    }
  }
  const mat = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.42, side: THREE.DoubleSide, vertexColors: true, roughness: 0.8, color: 0xffffff });
  const leaves = cards.mesh(mat, true, true);
  return leaves;
}

// ---------------------------------------------------------------------------------------------------------------
// Dry grass: tufts of thin bleached blades.

export function buildGrass(): THREE.InstancedMesh {
  const r = rng(88);
  const pos: number[] = [];
  const col: number[] = [];
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2 + r() * 0.5;
    const lean = 0.2 + r() * 0.5;
    const len = 0.16 + r() * 0.2;
    const w = 0.012;
    const bx = Math.cos(a) * 0.03;
    const bz = Math.sin(a) * 0.03;
    const tx = bx + Math.cos(a) * Math.sin(lean) * len;
    const tz = bz + Math.sin(a) * Math.sin(lean) * len;
    const ty = Math.cos(lean) * len;
    const sx = -Math.sin(a) * w;
    const sz = Math.cos(a) * w;
    pos.push(bx - sx, 0, bz - sz, bx + sx, 0, bz + sz, tx, ty, tz);
    col.push(0.6, 0.52, 0.4, 0.6, 0.52, 0.4, 1.1, 1.0, 0.82);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  // light the blades as if their normals pointed up (they are too thin to shade sideways)
  const nor = g.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i < nor.count; i++) nor.setXYZ(i, 0, 1, 0);
  const mat = new THREE.MeshStandardMaterial({ color: 0xc8ae7a, roughness: 0.85, side: THREE.DoubleSide, vertexColors: true });
  const N = 520;
  const im = new THREE.InstancedMesh(g, mat, N);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const c = new THREE.Color();
  let n = 0;
  for (let tries = 0; tries < 6000 && n < N; tries++) {
    const x = -9.7 + r() * 19.4;
    const z = -9.7 + r() * 19.4;
    if (!clearOfWorks(x, z, -0.3)) continue;
    // more along the wall, the field's risers and the block's edges
    const w = fieldWeight(x, z);
    let p = 0.25 + 0.4 * w;
    if (w > 0) {
      const { t } = bench(x);
      if (t > 0.68) p += 0.4;
    }
    if (Math.abs(z - 9.1) < 0.9) p += 0.5;
    if (Math.max(Math.abs(x), Math.abs(z)) > 8.8) p += 0.3;
    p *= 0.5 + noise2(x * 0.6, z * 0.6, 21);
    if (r() > p) continue;
    const y = h(x, z) - 0.02;
    const s = 0.7 + r() * 0.9;
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), r() * 6.28);
    m4.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(s, s * (0.7 + r() * 0.6), s));
    im.setMatrixAt(n, m4);
    c.setHSL(0.1 + r() * 0.04, 0.25 + r() * 0.2, 0.5 + r() * 0.15).multiplyScalar(1.6);
    im.setColorAt(n, c);
    n++;
  }
  im.count = n;
  im.castShadow = true;
  im.receiveShadow = true;
  return im;
}

// ---------------------------------------------------------------------------------------------------------------
// The dry-stone wall along the front, with a gap for the track; and loose stones.

export const WALL_Z = 9.1;
export const WALL_TOP = 0.56;

export function buildWall(stone: Batch): void {
  const r = rng(616);
  const runs: [number, number][] = [
    [-9.65, 3.7],
    [5.9, 9.65],
  ];
  for (const [xa, xb] of runs) {
    for (let course = 0; course < 3; course++) {
      let x = xa + (course % 2) * 0.15;
      while (x < xb) {
        const s = 0.16 + r() * 0.1 - course * 0.02;
        const len = s * (1.4 + r() * 0.6);
        const xc = x + len / 2;
        const z = WALL_Z + (r() - 0.5) * 0.08 + fbm2(xc * 0.3, 0, 2, 3) * 0.3;
        const y = h(xc, z) + 0.02 + course * 0.17 + s * 0.45;
        for (const side of [-1, 1]) {
          const g = rockGeometry(s, Math.floor(r() * 1000), course === 2 ? 1 : 0, 0.8);
          const tone = 0.75 + r() * 0.4;
          const c = new THREE.Color(0.36 * tone, 0.31 * tone, 0.27 * tone);
          if (r() < 0.2) c.multiplyScalar(0.7);
          stone.add(g, M(xc, y, z + side * (0.15 - course * 0.03), r() * 6, (r() - 0.5) * 0.4, (r() - 0.5) * 0.4, len / s / 2 + 0.25, 0.75, 0.85), { color: c });
        }
        x += len * 0.88;
      }
    }
    // capstones
    let x = xa;
    while (x < xb) {
      const s = 0.15 + r() * 0.05;
      const z = WALL_Z + fbm2((x + s) * 0.3, 0, 2, 3) * 0.3;
      const tone = 0.8 + r() * 0.35;
      stone.add(rockGeometry(s, Math.floor(r() * 1000), 1, 0.7), M(x + s, h(x + s, z) + WALL_TOP - 0.05, z, r() * 6, 0, 0, 1.3, 0.6, 1.6), { color: new THREE.Color(0.38 * tone, 0.34 * tone, 0.29 * tone) });
      x += s * 1.9;
    }
  }
  // loose stones about the yard and field
  for (let i = 0; i < 60; i++) {
    const x = -9.6 + r() * 19.2;
    const z = -9.6 + r() * 19.2;
    if (!clearOfWorks(x, z, -0.4)) continue;
    const s = 0.05 + r() * 0.12;
    const tone = 0.6 + r() * 0.4;
    stone.add(rockGeometry(s, i * 7, 1, 0.5), M(x, h(x, z) + s * 0.2, z, r() * 6), { color: new THREE.Color(0.34 * tone, 0.29 * tone, 0.26 * tone) });
  }
  void FLOOR;
}
