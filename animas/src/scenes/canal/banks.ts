import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { THREE, Batch, M, clamp, fbm2, makeTranslucent, noise3, rng, smooth, tubeAlong, type Materials, type SharedUniforms } from '../../common';
import { BRIDGE_X, HALF, HOUSE, LAND, LANDING, edgeN, edgeS, ground, intoWater } from './layout';

/**
 * The two garden islands: tilled earth in furrowed beds of marigold, cockscomb and baby's breath, grassy verges,
 * banks held by stakes and woven withies, reed beds at the water, and tall columnar willows that sway.
 */
export interface Banks {
  group: THREE.Group;
  pickables: THREE.Object3D[];
  /** Willow bases (for stringing paper flags and placing things). */
  willows: THREE.Vector3[];
  /** Small things never seen in the water's mirror (left out of that pass). */
  noMirror: THREE.Object3D[];
}

/** Bends vertices of a material sideways with height and time (willows and reeds in the evening air). */
export function swaying(m: THREE.MeshStandardMaterial, shared: SharedUniforms, amp: number, base: number, span: number, key: string): THREE.MeshStandardMaterial {
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = shared.uTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
  {
    vec4 wq = modelMatrix * vec4(transformed, 1.0);
    float h = clamp((wq.y - ${base.toFixed(3)}) / ${span.toFixed(3)}, 0.0, 1.0);
    float ph = wq.x * 0.37 + wq.z * 0.23;
    float gust = 0.6 + 0.4 * sin(uTime * 0.21 + wq.x * 0.05);
    vec2 sway = vec2(sin(uTime * 0.83 + ph) + 0.35 * sin(uTime * 2.1 + ph * 3.0), cos(uTime * 0.61 + ph * 1.3) * 0.6);
    transformed.xz += sway * ${amp.toFixed(4)} * h * h * gust;
  }`,
      );
  };
  m.customProgramCacheKey = () => `canal-sway-${key}`;
  return m;
}

/** Is (x, z) in a tilled bed? Returns the bed's furrow phase or -1. */
function inField(x: number, z: number): boolean {
  const north = x > 2.3 && x < HALF - 0.4 && z > -HALF + 0.5 && z < edgeN(x) - 0.95;
  const southW = x > -HALF + 0.4 && x < BRIDGE_X - 0.95 && z > edgeS(x) + 0.95 && z < HALF - 0.5;
  const southE = x > BRIDGE_X + 0.95 && x < HALF - 0.4 && z > edgeS(x) + 0.95 && z < HALF - 0.5;
  return north || southW || southE;
}

/** Ground with furrows in the beds. */
export function groundAt(x: number, z: number): number {
  let y = ground(x, z);
  if (inField(x, z)) y += Math.cos((z / 0.6) * Math.PI * 2) * 0.03 - 0.02;
  return y;
}

export function buildBanks(mats: Materials, shared: SharedUniforms): Banks {
  const group = new THREE.Group();
  const pickables: THREE.Object3D[] = [];
  const noMirror: THREE.Object3D[] = [];
  const r = rng(907);

  // --- Ground: a height field, finer across the banks where it falls steeply into the water. -------------------
  {
    const xs: number[] = [];
    for (let i = 0; i <= 100; i++) xs.push(-HALF + (i / 100) * HALF * 2);
    const zset = new Set<number>();
    for (let z = -HALF; z <= HALF + 1e-6; z += 0.1) zset.add(+z.toFixed(3));
    for (let z = -3.55; z <= -0.8; z += 0.04) zset.add(+z.toFixed(3));
    for (let z = 1.3; z <= 4.05; z += 0.04) zset.add(+z.toFixed(3));
    const zs = [...zset].sort((a, b) => a - b);
    const nx = xs.length;
    const nz = zs.length;
    const pos = new Float32Array(nx * nz * 3);
    const col = new Float32Array(nx * nz * 3);
    const c = new THREE.Color();
    const tilled = new THREE.Color(0x3a2a1f);
    const verge = new THREE.Color(0x4a5a2c);
    const wet = new THREE.Color(0x231a13);
    const mud = new THREE.Color(0x2e2a1a);
    const pathC = new THREE.Color(0x6a5a46);
    for (let j = 0; j < nz; j++)
      for (let i = 0; i < nx; i++) {
        const x = xs[i];
        const z = zs[j];
        const y = groundAt(x, z);
        const k = (j * nx + i) * 3;
        pos[k] = x;
        pos[k + 1] = y;
        pos[k + 2] = z;
        const d = intoWater(x, z);
        const field = inField(x, z) ? 1 : 0;
        // Grass on the verges and round the house; tilled earth in the beds; wet earth on the bank; mud below.
        c.copy(verge).lerp(tilled, field * 0.92);
        const n = fbm2(x * 0.9, z * 0.9, 3, 31);
        c.multiplyScalar(0.85 + n * 0.5);
        const pathK = Math.exp(-Math.pow((x - BRIDGE_X) / 0.5, 2)) * smooth(edgeS(x) + 0.2, edgeS(x) + 0.8, z) + Math.exp(-Math.pow((x - (HOUSE.x + 0.2)) / 0.42, 2)) * smooth(LANDING.zLand + 0.1, LANDING.zLand - 0.3, z) * smooth(HOUSE.z + HOUSE.d / 2 + 1.0, HOUSE.z + HOUSE.d / 2 + 1.6, z);
        c.lerp(pathC, clamp(pathK, 0, 1) * 0.7);
        c.lerp(wet, smooth(-0.5, -0.05, d));
        c.lerp(mud, smooth(0.02, 0.3, d));
        col[k] = c.r;
        col[k + 1] = c.g;
        col[k + 2] = c.b;
      }
    const idx: number[] = [];
    for (let j = 0; j < nz - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        const a = j * nx + i;
        const b = a + 1;
        const cc = a + nx;
        const dd = cc + 1;
        idx.push(a, cc, b, b, cc, dd);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    // World-projected UVs from above.
    const uv = new Float32Array(nx * nz * 2);
    for (let k = 0; k < nx * nz; k++) {
      uv[k * 2] = pos[k * 3] * 0.9;
      uv[k * 2 + 1] = pos[k * 3 + 2] * 0.9;
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    const m = new THREE.Mesh(g, mats.surface('soil', 0xffffff, { roughness: 0.95, normalScale: 1.2 }));
    m.receiveShadow = true;
    m.castShadow = false;
    group.add(m);
    pickables.push(m);
  }

  // --- Staked banks: posts driven along the edge with withies woven between them. -----------------------------
  const timber = new Batch();
  {
    const skip = (x: number, north: boolean) =>
      Math.abs(x - BRIDGE_X) < 1.25 || (north && x > LANDING.x0 - 0.2 && x < LANDING.x1 + 0.2);
    for (const north of [true, false]) {
      const edge = north ? edgeN : edgeS;
      const out = north ? -1 : 1; // toward the land
      let run: THREE.Vector3[][] = [[], []];
      const flush = () => {
        for (const line of run) if (line.length > 3) timber.add(tubeAlong(line, 0.022, 4), null, { color: 0x6a5a3e });
        run = [[], []];
      };
      for (let x = -HALF + 0.15; x <= HALF - 0.15; x += 0.32) {
        if (skip(x, north)) {
          flush();
          continue;
        }
        const z = edge(x) + out * 0.04;
        const top = ground(x, z + out * 0.3);
        const h = top + 0.08 + r() * 0.08 - -0.55;
        timber.add(new THREE.CylinderGeometry(0.026, 0.03, h, 6), M(x + (r() - 0.5) * 0.04, -0.55 + h / 2, z, 0, (r() - 0.5) * 0.12, (r() - 0.5) * 0.12), { color: r() < 0.5 ? 0x5a4a34 : 0x6e5c42 });
        run[0].push(new THREE.Vector3(x, top - 0.05, z - out * 0.03));
        run[1].push(new THREE.Vector3(x, top - 0.2, z - out * 0.03));
      }
      flush();
    }
  }

  // --- Willows: tall slim trunks with stacked clumps of narrow leaves, swaying a little. ------------------------
  const willows: THREE.Vector3[] = [];
  const trunks = new Batch();
  const leafGeos: THREE.BufferGeometry[] = [];
  {
    const spots: [number, boolean][] = [
      [-9.1, true],
      [-4.4, true],
      [-2.9, true],
      [2.1, true],
      [4.4, true],
      [6.9, true],
      [9.2, true],
      [-8.8, false],
      [-4.0, false],
    ];
    const leafCol = new THREE.Color();
    for (const [x0, north] of spots) {
      const z0 = north ? edgeN(x0) - 0.5 - r() * 0.2 : edgeS(x0) + 0.5 + r() * 0.2;
      const y0 = ground(x0, z0) - 0.05;
      const base = new THREE.Vector3(x0, y0, z0);
      willows.push(base);
      const H = 4.4 + r() * 1.4;
      const lx = (r() - 0.5) * 0.5;
      const lz = (north ? 0.25 : -0.25) + (r() - 0.5) * 0.2;
      const at = (f: number) => new THREE.Vector3(x0 + lx * f * f, y0 + H * f, z0 + lz * f * f);
      // Trunk: a tapering cylinder bent along the lean.
      const tg = new THREE.CylinderGeometry(0.035, 0.1, H * 0.92, 8, 10).translate(0, (H * 0.92) / 2, 0);
      const tp = tg.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < tp.count; i++) {
        const f = tp.getY(i) / H;
        const p = at(f);
        const flare = 1 + Math.max(0, 0.12 - f) * 5;
        tp.setXYZ(i, p.x + tp.getX(i) * flare, p.y, p.z + tp.getZ(i) * flare);
      }
      tg.computeVertexNormals();
      trunks.add(tg, null, { color: 0x5a5040, uv: 3 });
      // A few upright branches.
      for (let k = 0; k < 4; k++) {
        const f = 0.3 + r() * 0.45;
        const p = at(f);
        const a = r() * Math.PI * 2;
        trunks.add(new THREE.CylinderGeometry(0.012, 0.025, 1.1, 5).translate(0, 0.55, 0), M(p.x, p.y, p.z, a, 0.35, 0), { color: 0x5a5040 });
      }
      // Foliage: one tall column of leafy clumps hugging the trunk (the willow's narrow crown), lumpy with noise,
      // darker in the hollows, with a few loose sprays standing out from it.
      {
        const f0 = 0.24;
        const span = 1.04 - f0;
        const wMax = 0.36 + r() * 0.1;
        const g = new THREE.SphereGeometry(1, 16, 30);
        const gp = g.attributes.position as THREE.BufferAttribute;
        const col = new Float32Array(gp.count * 3);
        const seed = r() * 50;
        const base = new THREE.Color().setHSL(0.19 + r() * 0.04, 0.34, 0.15);
        const c = new THREE.Color();
        for (let i = 0; i < gp.count; i++) {
          const ux = gp.getX(i);
          const uy = gp.getY(i);
          const uz = gp.getZ(i);
          const f = (uy + 1) / 2;
          const prof = Math.pow(Math.sin(Math.PI * Math.min(1, 0.08 + f * 1.02)), 0.55) * (1 - 0.45 * f) + 0.02;
          const ff = f0 + f * span;
          const p = at(ff);
          const n1 = noise3(ux * 2.2 + seed, uy * 9, uz * 2.2, 3) - 0.5;
          const n2 = noise3(ux * 6 + seed, uy * 22, uz * 6, 4) - 0.5;
          const bump = 1 + n1 * 0.75 + n2 * 0.35;
          const w = wMax * prof * bump;
          gp.setXYZ(i, p.x + ux * w, p.y + uy * 0.06 + n2 * 0.08, p.z + uz * w);
          const k = clamp(0.55 + n1 * 0.9 + n2 * 0.5 + f * 0.25, 0.25, 1.25);
          c.copy(base).multiplyScalar(k);
          c.offsetHSL((n2 * 0.04), 0, 0);
          col[i * 3] = c.r;
          col[i * 3 + 1] = c.g;
          col[i * 3 + 2] = c.b;
        }
        g.setAttribute('color', new THREE.BufferAttribute(col, 3));
        g.deleteAttribute('uv');
        g.computeVertexNormals();
        leafGeos.push(g);
        for (let k = 0; k < 4; k++) {
          const ff = 0.35 + r() * 0.5;
          const p = at(ff);
          const a = r() * Math.PI * 2;
          const d = wMax * 0.75;
          const sg = new THREE.IcosahedronGeometry(1, 1);
          const sp = sg.attributes.position as THREE.BufferAttribute;
          const sw = 0.13 + r() * 0.06;
          for (let i = 0; i < sp.count; i++) {
            const bump = 1 + (noise3(sp.getX(i) * 3 + k, sp.getY(i) * 3, sp.getZ(i) * 3, 7) - 0.5) * 0.8;
            sp.setXYZ(i, sp.getX(i) * sw * bump, sp.getY(i) * sw * 2.2 * bump, sp.getZ(i) * sw * bump);
          }
          sg.deleteAttribute('uv');
          sg.applyMatrix4(M(p.x + Math.cos(a) * d, p.y, p.z + Math.sin(a) * d, a, 0, (r() - 0.5) * 0.5));
          sg.computeVertexNormals();
          leafCol.copy(base).multiplyScalar(0.9 + r() * 0.3);
          const sc = new Float32Array(sp.count * 3);
          for (let i = 0; i < sp.count; i++) {
            const k2 = 0.7 + 0.5 * clamp(sg.attributes.normal.getY(i) * 0.5 + 0.5, 0, 1);
            sc[i * 3] = leafCol.r * k2;
            sc[i * 3 + 1] = leafCol.g * k2;
            sc[i * 3 + 2] = leafCol.b * k2;
          }
          sg.setAttribute('color', new THREE.BufferAttribute(sc, 3));
          leafGeos.push(sg);
        }
      }
    }
  }
  const trunkMat = swaying(mats.surface('planks', 0x6a6050, { roughness: 0.9 }).clone(), shared, 0.08, 0.6, 6, 'trunk');
  const leafMat = swaying(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 }), shared, 0.08, 0.6, 6, 'leaf');
  makeTranslucent(leafMat, 0.05);
  {
    const lm = new THREE.Mesh(mergeGeometries(leafGeos.map((g) => (g.index ? g.toNonIndexed() : g)), false)!, leafMat);
    lm.castShadow = true;
    lm.receiveShadow = true;
    group.add(lm);
    pickables.push(lm);
  }
  for (const [b, m] of [
    [trunks, trunkMat],
    [timber, mats.surface('planks', 0xffffff, { roughness: 0.9 })],
  ] as const) {
    const mesh = b.mesh(m, true, true);
    group.add(mesh);
    pickables.push(mesh);
  }

  // --- Reeds at the water's edge, in clumps, some with brown seed heads. --------------------------------------
  {
    const clump = new Batch();
    const rr = rng(55);
    for (let k = 0; k < 16; k++) {
      const a = rr() * Math.PI * 2;
      const rad = rr() * 0.14;
      const h = 0.55 + rr() * 0.55;
      const blade = new THREE.ConeGeometry(0.012, h, 3, 1).translate(0, h / 2, 0);
      clump.add(blade, M(Math.cos(a) * rad, 0, Math.sin(a) * rad, rr() * 6, (rr() - 0.5) * 0.35, (rr() - 0.5) * 0.35), { color: rr() < 0.3 ? 0x8a8a4a : 0x4a6a2e });
      if (k % 5 === 0) clump.add(new THREE.CylinderGeometry(0.018, 0.018, 0.1, 5), M(Math.cos(a) * rad, h * 0.9, Math.sin(a) * rad), { color: 0x4a3220 });
    }
    const g = clump.mesh(new THREE.MeshBasicMaterial()).geometry;
    const reedMat = swaying(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), shared, 0.05, -0.2, 1.2, 'reed');
    const spots: THREE.Matrix4[] = [];
    for (const north of [true, false]) {
      for (let x = -HALF + 0.3; x < HALF - 0.3; x += 0.25 + r() * 0.5) {
        if (Math.abs(x - BRIDGE_X) < 1.3) continue;
        if (north && x > LANDING.x0 - 0.6 && x < LANDING.x1 + 0.4) continue;
        if (fbm2(x * 0.5, north ? 1 : 9, 2, 61) < -0.05) continue;
        const z = north ? edgeN(x) + 0.12 + r() * 0.15 : edgeS(x) - 0.12 - r() * 0.15;
        const y = ground(x, z);
        const s = 0.7 + r() * 0.6;
        spots.push(M(x, Math.max(y, -0.25), z, r() * 6, 0, 0, s, s * (0.8 + r() * 0.5), s));
      }
    }
    const reeds = new THREE.InstancedMesh(g, reedMat, spots.length);
    spots.forEach((m, i) => reeds.setMatrixAt(i, m));
    reeds.castShadow = false;
    reeds.receiveShadow = true;
    group.add(reeds);
  }

  // --- Flower beds: rows of marigold, cockscomb and baby's breath along the furrows. --------------------------
  {
    type Kind = 'marigold' | 'comb' | 'cloud';
    const plants: { x: number; y: number; z: number; kind: Kind; s: number }[] = [];
    const rowKind = (row: number, north: boolean): Kind => {
      const pat: Kind[] = north ? ['marigold', 'marigold', 'comb', 'marigold', 'marigold', 'comb', 'marigold', 'cloud', 'comb'] : ['comb', 'marigold', 'marigold', 'comb', 'marigold', 'marigold', 'comb', 'marigold', 'cloud'];
      return pat[((row % pat.length) + pat.length) % pat.length];
    };
    for (let row = -16; row <= 16; row++) {
      const z = row * 0.6;
      for (let x = -HALF + 0.5; x < HALF - 0.4; x += 0.19) {
        const xx = x + (r() - 0.5) * 0.06;
        const zz = z + (r() - 0.5) * 0.06;
        if (!inField(xx, zz)) continue;
        if (r() < 0.06) continue;
        const north = zz < 0;
        plants.push({ x: xx, y: groundAt(xx, zz), z: zz, kind: rowKind(row, north), s: 0.8 + r() * 0.45 });
      }
    }
    // A few pots and clumps of marigolds by the house.
    for (let k = 0; k < 14; k++) {
      const x = HOUSE.x - HOUSE.w / 2 - 0.3 + r() * (HOUSE.w + 0.6);
      const z = HOUSE.z + HOUSE.d / 2 + 1.75 + r() * 0.35;
      if (Math.abs(x - (HOUSE.x + 0.2)) < 0.5) continue;
      plants.push({ x, y: ground(x, z), z, kind: r() < 0.7 ? 'marigold' : 'comb', s: 1 });
    }

    const bush = new THREE.IcosahedronGeometry(0.11, 0);
    {
      const p = bush.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) p.setY(i, Math.max(p.getY(i) * 0.75, -0.02) + 0.06);
      bush.computeVertexNormals();
    }
    const head = new THREE.IcosahedronGeometry(0.045, 0);
    {
      const p = head.attributes.position as THREE.BufferAttribute;
      const v = new THREE.Vector3();
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i);
        v.multiplyScalar(1 + Math.sin(v.x * 160) * Math.sin(v.y * 150) * Math.sin(v.z * 170) * 0.18);
        if (v.y < -0.015) v.y = -0.015;
        p.setXYZ(i, v.x, v.y, v.z);
      }
      head.computeVertexNormals();
    }
    // Cockscomb: a flattened, folded crest.
    const crest = new THREE.SphereGeometry(0.06, 7, 4);
    {
      const p = crest.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i);
        const y = p.getY(i);
        const z = p.getZ(i);
        const fold = 1 + 0.25 * Math.sin(x * 120) * Math.max(0, y / 0.06);
        p.setXYZ(i, x * 1.1, (y * 0.9 + 0.01) * fold, z * 0.45);
      }
      crest.computeVertexNormals();
    }
    const cloud = new THREE.IcosahedronGeometry(0.1, 0);
    {
      const p = cloud.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) {
        const k = 1 + (noise3(p.getX(i) * 30, p.getY(i) * 30, p.getZ(i) * 30, 8) - 0.5) * 0.6;
        p.setXYZ(i, p.getX(i) * k, Math.max(p.getY(i) * k * 0.8, -0.02), p.getZ(i) * k);
      }
      cloud.computeVertexNormals();
    }
    const leafMat2 = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, flatShading: false });
    const flowerMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75 });
    const velvetMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.9, sheen: 1, sheenRoughness: 0.4, sheenColor: new THREE.Color(0xff3a6a) });
    const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 });
    const bushes = new THREE.InstancedMesh(bush, leafMat2, plants.length);
    const heads: THREE.Matrix4[] = [];
    const headCols: THREE.Color[] = [];
    const crests: THREE.Matrix4[] = [];
    const crestCols: THREE.Color[] = [];
    const clouds: THREE.Matrix4[] = [];
    plants.forEach((pl, i) => {
      const s = pl.s;
      bushes.setMatrixAt(i, M(pl.x, pl.y - 0.02, pl.z, r() * 6, 0, 0, s * (pl.kind === 'cloud' ? 0.8 : 1), s * (pl.kind === 'comb' ? 1.3 : 1.05), s));
      bushes.setColorAt(i, new THREE.Color().setHSL(0.24 + r() * 0.06, 0.45, 0.13 + r() * 0.06));
      if (pl.kind === 'marigold') {
        const n = 2 + Math.floor(r() * 3);
        for (let k = 0; k < n; k++) {
          const a = r() * Math.PI * 2;
          const rad = r() * 0.07 * s;
          heads.push(M(pl.x + Math.cos(a) * rad, pl.y + 0.15 * s + r() * 0.06, pl.z + Math.sin(a) * rad, r() * 6, r() * 0.4, 0, s * (0.75 + r() * 0.35)));
          headCols.push(new THREE.Color().setHSL(0.065 + r() * 0.05, 0.98, 0.42 + r() * 0.08));
        }
      } else if (pl.kind === 'comb') {
        const n = 1 + Math.floor(r() * 2);
        for (let k = 0; k < n; k++) {
          crests.push(M(pl.x + (r() - 0.5) * 0.08, pl.y + 0.18 * s + r() * 0.05, pl.z + (r() - 0.5) * 0.08, r() * 6, (r() - 0.5) * 0.3, (r() - 0.5) * 0.3, s * (0.8 + r() * 0.4)));
          crestCols.push(new THREE.Color().setHSL(0.94 + r() * 0.05, 0.85, 0.3 + r() * 0.1));
        }
      } else {
        clouds.push(M(pl.x, pl.y + 0.12 * s, pl.z, r() * 6, 0, 0, s));
      }
    });
    const inst = (g: THREE.BufferGeometry, m: THREE.Material, list: THREE.Matrix4[], cols?: THREE.Color[]) => {
      const mesh = new THREE.InstancedMesh(g, m, list.length);
      list.forEach((mm, i) => {
        mesh.setMatrixAt(i, mm);
        if (cols) mesh.setColorAt(i, cols[i]);
      });
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      group.add(mesh);
      noMirror.push(mesh);
      return mesh;
    };
    bushes.castShadow = false;
    bushes.receiveShadow = true;
    group.add(bushes);
    noMirror.push(bushes);
    inst(head, flowerMat, heads, headCols);
    inst(crest, velvetMat, crests, crestCols);
    inst(cloud, cloudMat, clouds, clouds.map(() => new THREE.Color().setHSL(0.95, 0.25, 0.6 + r() * 0.08)));
  }

  // --- Grass tufts on the verges. ---------------------------------------------------------------------------------
  {
    const tuft = new Batch();
    const rr = rng(77);
    for (let k = 0; k < 9; k++) {
      const h = 0.1 + rr() * 0.12;
      tuft.add(new THREE.ConeGeometry(0.012, h, 3).translate(0, h / 2, 0), M((rr() - 0.5) * 0.08, 0, (rr() - 0.5) * 0.08, rr() * 6, (rr() - 0.5) * 0.6, (rr() - 0.5) * 0.6), { color: rr() < 0.25 ? 0x8a8a52 : 0x56733a });
    }
    const g = tuft.mesh(new THREE.MeshBasicMaterial()).geometry;
    const list: THREE.Matrix4[] = [];
    for (let k = 0; k < 1400; k++) {
      const x = -HALF + 0.2 + r() * (HALF * 2 - 0.4);
      const z = -HALF + 0.2 + r() * (HALF * 2 - 0.4);
      const d = intoWater(x, z);
      if (d > -0.15 || inField(x, z)) continue;
      // Not on the house, the porch or the paths.
      if (Math.abs(x - HOUSE.x) < HOUSE.w / 2 + 0.3 && z > HOUSE.z - HOUSE.d / 2 - 0.3 && z < HOUSE.z + HOUSE.d / 2 + 1.5) continue;
      if (Math.abs(x - BRIDGE_X) < 0.7 && z > 0) continue;
      const y = ground(x, z);
      if (y < LAND - 0.35) continue;
      const s = 0.7 + r() * 0.8;
      list.push(M(x, y - 0.01, z, r() * 6, 0, 0, s));
    }
    const mesh = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), list.length);
    list.forEach((m, i) => mesh.setMatrixAt(i, m));
    mesh.receiveShadow = true;
    group.add(mesh);
    noMirror.push(mesh);
  }

  return { group, pickables, willows, noMirror };
}
