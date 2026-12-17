import { Batch, M, THREE, fbm2, noise2, rng, rockGeometry, tubeAlong } from '../../common';
import { mesquiteTexture } from './paint';
import { addPainted } from './kit';
import { FLOOR, HARVEST, HARVESTER, SITE, bench, benchX, fieldWeight, h, pathDist } from './terrain';

/** Is (x, z) clear of the yard's works (shed, pit, heap, mill, track)? */
export function clearOfWorks(x: number, z: number, pad = 0): boolean {
  const S = SITE.shed;
  if (x > S.x0 - 0.9 - pad && x < S.x1 + 0.9 + pad && z > S.z0 - 0.9 - pad && z < S.z1 + 0.9 + pad) return false;
  if (Math.hypot(x - SITE.pit.x, z - SITE.pit.z) < 2.5 + pad) return false;
  if (Math.hypot(x - SITE.mill.x, z - SITE.mill.z) < 3.3 + pad) return false;
  if (Math.hypot(x - SITE.cart.x, (z - SITE.cart.z) * 0.7) < 1.6 + pad) return false;
  if (Math.hypot(x - 3.25, z + 2.3) < 0.9 + pad) return false;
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
      if (Math.hypot(x - HARVEST.x, z - HARVEST.z) < 1.15 || Math.hypot(x - HARVESTER.x, z - HARVESTER.z) < 1.3) continue;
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
  [8.9, -4.2, 7],
  [-4.9, -8.7, 6],
  [-9.0, 1.6, 5],
];

/** Prickly pear clumps: x, z, size. */
export const NOPALES: [number, number, number][] = [
  [8.45, 4.4, 1.15],
  [-2.85, 7.55, 0.9],
  [8.7, -0.95, 0.7],
  [-8.6, -6.2, 0.8],
];

/** Candelabra cacti, branching: x, z, height. */
export const CANDELABRA: [number, number, number][] = [
  [-6.2, 8.4, 2.6],
  [3.2, -9.1, 2.1],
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
  // candelabras: one ribbed trunk, arms that turn out and up
  CANDELABRA.forEach(([x, z, H], ci) => {
    const y = h(x, z) - 0.05;
    const rad = 0.13;
    const tint = new THREE.Color().setHSL(0.25 + r() * 0.03, 0.3, 0.28);
    addPainted(b, columnGeometry(rad, H, new THREE.Vector2(0.03, -0.02), 40 + ci), M(x, y, z, r() * 6), { color: tint });
    const arms = 3 + ci;
    for (let i = 0; i < arms; i++) {
      const a = (i / arms) * Math.PI * 2 + r() * 0.7;
      const at = H * (0.35 + r() * 0.3);
      const out = 0.28 + r() * 0.18;
      const dx = Math.cos(a);
      const dz = Math.sin(a);
      const p0 = new THREE.Vector3(x + dx * rad * 0.6, y + at, z + dz * rad * 0.6);
      const p1 = new THREE.Vector3(x + dx * (out * 0.7), y + at + 0.05, z + dz * (out * 0.7));
      const p2 = new THREE.Vector3(x + dx * out, y + at + 0.28, z + dz * out);
      b.add(tubeAlong([p0, p1, p2], rad * 0.78, 10), null, { color: tint.clone().multiplyScalar(0.9) });
      const up = H * (0.25 + r() * 0.3);
      addPainted(b, columnGeometry(rad * 0.8, up, new THREE.Vector2(dx * 0.04, dz * 0.04), 50 + ci * 7 + i), M(p2.x, p2.y - 0.04, p2.z, r() * 6), { color: tint });
    }
  });
  // prickly pears: jointed pads, each a flat oval studded with spines, with red fruit along the upper rims
  const pad = padGeometry();
  const fruit = new THREE.SphereGeometry(0.05, 8, 6).scale(1, 1.3, 1);
  NOPALES.forEach(([x, z, size], ni) => {
    const y = h(x, z) - 0.03;
    const grow = (p: THREE.Vector3, ry: number, tilt: number, s: number, depth: number) => {
      const m = M(p.x, p.y, p.z, ry, 0, tilt, s);
      // the dusty, bluish green of old pads, yellower on the young
      const tint = new THREE.Color().setHSL(0.3 + r() * 0.06 - depth * 0.025, 0.16 + r() * 0.08 + depth * 0.03, 0.29 + r() * 0.06);
      addPainted(b, pad, m, { color: tint });
      // the pad's top, where the next grows from
      const tip = new THREE.Vector3(0, 0.36, 0).applyMatrix4(m);
      if (depth >= 2 || r() < 0.2 * depth) {
        const k = r() < 0.45 ? 0 : 1 + Math.floor(r() * 2.4);
        for (let i = 0; i < k; i++) {
          const fa = (i / k - 0.5) * 1.2;
          const fp = new THREE.Vector3(Math.sin(fa) * 0.2, 0.3 + Math.cos(fa) * 0.06, 0).applyMatrix4(m);
          b.add(fruit, M(fp.x, fp.y + 0.025, fp.z, 0, 0, fa * 0.4, s * 0.8), { color: new THREE.Color().setHSL(0.95 + r() * 0.05, 0.5, 0.22 + r() * 0.1) });
        }
        return;
      }
      const n = 1 + Math.floor(r() * 2.2);
      for (let i = 0; i < n; i++) grow(tip.clone().add(new THREE.Vector3(0, -0.03, 0)), ry + (r() - 0.5) * 1.6, (r() - 0.5) * 1.2, s * (0.82 + r() * 0.12), depth + 1);
    };
    const base = 3 + Math.floor(size * 2);
    for (let i = 0; i < base; i++) {
      const a = (i / base) * Math.PI * 2 + ni;
      const d = 0.1 + r() * 0.25 * size;
      grow(new THREE.Vector3(x + Math.cos(a) * d, y, z + Math.sin(a) * d), a + Math.PI / 2 + (r() - 0.5), (r() - 0.5) * 0.6, size * (0.9 + r() * 0.25), 0);
    }
  });
  const mesh = b.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, color: 0xffffff }));
  return mesh;
}

/** A prickly-pear pad: a flattened oval standing on its narrow end, rows of pale areoles across both faces. */
function padGeometry(): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(0.2, 11, 8);
  const p = g.attributes.position as THREE.BufferAttribute;
  const col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    // narrower at the foot
    const k = 0.75 + 0.25 * Math.min(1, (y + 0.2) / 0.3);
    p.setXYZ(i, x * k, y * 0.95 + 0.19, z * 0.18);
    const ar = Math.sin(x * 70) * Math.sin(y * 70) > 0.82 ? 1.6 : 1;
    const rim = 1 - Math.abs(z) / 0.2;
    col[i * 3] = (0.95 + rim * 0.1) * ar;
    col[i * 3 + 1] = ar;
    col[i * 3 + 2] = (0.8 - rim * 0.05) * ar;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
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

/** Taller seeding grass: a few long stems each with a feathery head, in drifts along the edges and the wall. */
export function buildSeedGrass(): THREE.InstancedMesh {
  const r = rng(97);
  const pos: number[] = [];
  const col: number[] = [];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + r() * 0.6;
    const lean = 0.12 + r() * 0.35;
    const len = 0.34 + r() * 0.22;
    const w = 0.007;
    const dx = Math.cos(a) * Math.sin(lean);
    const dz = Math.sin(a) * Math.sin(lean);
    const dy = Math.cos(lean);
    const sx = -Math.sin(a) * w;
    const sz = Math.cos(a) * w;
    // the stem
    pos.push(-sx, 0, -sz, sx, 0, sz, dx * len, dy * len, dz * len);
    col.push(0.55, 0.48, 0.36, 0.55, 0.48, 0.36, 1.0, 0.9, 0.7);
    // the head: a feathery spindle along the last third, two crossed blades
    const h0 = len * 0.66;
    const hl = len * 0.42;
    for (const k of [0, 1]) {
      const ox = k ? sx * 3.5 : 0.01 * Math.cos(a + 1.5);
      const oz = k ? sz * 3.5 : 0.01 * Math.sin(a + 1.5);
      const b0 = [dx * h0, dy * h0, dz * h0];
      const b1 = [dx * (h0 + hl), dy * (h0 + hl), dz * (h0 + hl)];
      const mid = [(b0[0] + b1[0]) / 2, (b0[1] + b1[1]) / 2, (b0[2] + b1[2]) / 2];
      pos.push(b0[0], b0[1], b0[2], mid[0] + ox, mid[1], mid[2] + oz, b1[0], b1[1], b1[2]);
      pos.push(b0[0], b0[1], b0[2], b1[0], b1[1], b1[2], mid[0] - ox, mid[1], mid[2] - oz);
      for (let j = 0; j < 6; j++) col.push(1.35, 1.18, 0.86);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const nor = new Float32Array(pos.length);
  for (let i = 0; i < nor.length; i += 3) nor[i + 1] = 1;
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  const mat = new THREE.MeshStandardMaterial({ color: 0xd8c090, roughness: 0.8, side: THREE.DoubleSide, vertexColors: true });
  const N = 260;
  const im = new THREE.InstancedMesh(g, mat, N);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const c = new THREE.Color();
  let n = 0;
  for (let tries = 0; tries < 5000 && n < N; tries++) {
    const x = -9.7 + r() * 19.4;
    const z = -9.7 + r() * 19.4;
    if (!clearOfWorks(x, z, -0.2)) continue;
    let p = 0.08;
    if (Math.abs(z - WALL_Z) < 0.7) p += 0.7;
    if (Math.max(Math.abs(x), Math.abs(z)) > 9.0) p += 0.5;
    if (fieldWeight(x, z) > 0.5 && bench(x).t > 0.7) p += 0.35;
    p *= 0.3 + noise2(x * 0.5 + 9, z * 0.5, 22) * 1.2;
    if (r() > p) continue;
    const y = h(x, z) - 0.02;
    const s = 0.8 + r() * 0.7;
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), r() * 6.28);
    m4.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(s, s * (0.8 + r() * 0.5), s));
    im.setMatrixAt(n, m4);
    c.setHSL(0.11 + r() * 0.03, 0.3 + r() * 0.15, 0.55 + r() * 0.12).multiplyScalar(1.4);
    im.setColorAt(n, c);
    n++;
  }
  im.count = n;
  im.castShadow = true;
  im.receiveShadow = true;
  return im;
}

/** Pebbles and grit: small stones strewn over the whole hill, thickest on the track's edges and in the field. */
export function buildPebbles(): THREE.InstancedMesh {
  const r = rng(131);
  const geo = rockGeometry(1, 17, 0, 0.45);
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0 });
  const N = 900;
  const im = new THREE.InstancedMesh(geo, mat, N);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const c = new THREE.Color();
  let n = 0;
  for (let tries = 0; tries < 9000 && n < N; tries++) {
    const x = -9.8 + r() * 19.6;
    const z = -9.8 + r() * 19.6;
    if (!clearOfWorks(x, z, -0.7)) {
      // a few still lie inside the works' margins, just not on them
      if (r() > 0.15) continue;
      const S = SITE.shed;
      if (x > S.x0 - 0.2 && x < S.x1 + 0.2 && z > S.z0 - 0.2 && z < S.z1 + 0.2) continue;
      if (Math.hypot(x - SITE.pit.x, z - SITE.pit.z) < 2.1 || Math.hypot(x - SITE.mill.x, z - SITE.mill.z) < 2.5) continue;
    }
    const pd = pathDist(x, z);
    let p = 0.35 + 0.4 * fieldWeight(x, z) + (pd > 0.4 && pd < 0.9 ? 0.5 : 0) - (pd < 0.35 ? 0.25 : 0);
    p *= 0.4 + noise2(x * 0.8 + 2, z * 0.8, 23);
    if (r() > p) continue;
    const s = 0.018 + Math.pow(r(), 2.2) * 0.06;
    e.set(r() * 6, r() * 6, r() * 6);
    q.setFromEuler(e);
    m4.compose(new THREE.Vector3(x, h(x, z) + s * 0.15, z), q, new THREE.Vector3(s * (1 + r() * 0.5), s * (0.5 + r() * 0.3), s));
    im.setMatrixAt(n, m4);
    const tone = 0.45 + r() * 0.5;
    const warm = r();
    c.setRGB(0.44 * tone + warm * 0.1, 0.38 * tone + warm * 0.03, 0.33 * tone);
    im.setColorAt(n, c);
    n++;
  }
  im.count = n;
  im.castShadow = false;
  im.receiveShadow = true;
  return im;
}

// ---------------------------------------------------------------------------------------------------------------
// The dry-stone wall along the front, with a gap for the track; and loose stones.

export const WALL_Z = 9.1;
export const WALL_TOP = 0.56;

export function buildWall(stone: Batch): void {
  const r = rng(616);
  // runs of wall: the front (with the gap for the gate) and the east side, from corner to the mill's shoulder
  const runs: [number, number, number, number][] = [
    [-9.65, WALL_Z, 3.55, WALL_Z],
    [6.05, WALL_Z, 9.6, WALL_Z],
    [9.6, WALL_Z - 0.25, 9.6, -2.6],
  ];
  for (const [ax, az, bx, bz] of runs) {
    const L = Math.hypot(bx - ax, bz - az);
    const ux = (bx - ax) / L;
    const uz = (bz - az) / L;
    const nx = -uz;
    const nz = ux;
    const yaw = Math.atan2(-uz, ux);
    const wob = (t: number) => fbm2((ax + bx) * 0.1 + t * 0.3, (az + bz) * 0.1, 2, 3) * 0.3;
    for (let course = 0; course < 3; course++) {
      let t = (course % 2) * 0.15;
      while (t < L) {
        const sz = 0.16 + r() * 0.1 - course * 0.02;
        const len = sz * (1.4 + r() * 0.6);
        const tc = t + len / 2;
        const off = (r() - 0.5) * 0.08 + wob(tc);
        const xc = ax + ux * tc + nx * off;
        const zc = az + uz * tc + nz * off;
        const y = h(xc, zc) + 0.02 + course * 0.17 + sz * 0.45;
        for (const side of [-1, 1]) {
          const g = rockGeometry(sz, Math.floor(r() * 1000), course === 2 ? 1 : 0, 0.8);
          const tone = 0.75 + r() * 0.4;
          const c = new THREE.Color(0.36 * tone, 0.31 * tone, 0.27 * tone);
          if (r() < 0.2) c.multiplyScalar(0.7);
          // lichen on a few of the older stones
          if (r() < 0.12) c.lerp(new THREE.Color(0.42, 0.4, 0.26), 0.5);
          const d = side * (0.15 - course * 0.03);
          stone.add(g, M(xc + nx * d, y, zc + nz * d, yaw + r() * 0.3, (r() - 0.5) * 0.4, (r() - 0.5) * 0.4, len / sz / 2 + 0.25, 0.75, 0.85), { color: c });
        }
        t += len * 0.88;
      }
    }
    // capstones
    let t = 0;
    while (t < L) {
      const sz = 0.15 + r() * 0.05;
      const off = wob(t + sz);
      const x = ax + ux * (t + sz) + nx * off;
      const z = az + uz * (t + sz) + nz * off;
      const tone = 0.8 + r() * 0.35;
      stone.add(rockGeometry(sz, Math.floor(r() * 1000), 1, 0.7), M(x, h(x, z) + WALL_TOP - 0.05, z, yaw + r() * 0.5, 0, 0, 1.3, 0.6, 1.6), { color: new THREE.Color(0.38 * tone, 0.34 * tone, 0.29 * tone) });
      t += sz * 1.9;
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
