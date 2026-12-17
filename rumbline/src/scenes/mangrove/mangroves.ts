import { THREE, M, Merge, leafTexture, rng, waving, type SharedUniforms } from '../../common';

/**
 * Red mangroves, built here: each stands on a cage of arching prop roots that splay out from the trunk and plunge
 * into the mud and water, with drop roots hanging from the branches, a twisting trunk, and dense dark crowns of
 * small glossy leaves. Oysters crust the roots between the tides. Everything merges into three meshes (bark,
 * oysters, leaves); the crowns stir in the night air.
 */

export interface MangroveSpec {
  x: number;
  z: number;
  /** Height of the root crown (where the prop roots leave the trunk) above the water. */
  crown?: number;
  /** How far the prop roots reach. */
  spread?: number;
  /** Height of the top of the canopy. */
  height?: number;
  /** Lean of the trunk, in plan. */
  lean?: [number, number];
  seed?: number;
  /** Keep one side clear of branches and leaves below `clearBelow` (for a lookout's platform): its bearing, atan2(dz, dx). */
  clear?: number;
  clearBelow?: number;
}

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** A tube along a curve whose radius tapers from r0 to r1 (a root, a branch), for merging. */
export function taperTube(curve: THREE.Curve<THREE.Vector3>, r0: number, r1: number, segs = 10, radial = 5): THREE.BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const frames = curve.computeFrenetFrames(segs, false);
  const p = new THREE.Vector3();
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    curve.getPointAt(t, p);
    const r = r0 + (r1 - r0) * t;
    const N = frames.normals[i];
    const B = frames.binormals[i];
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2;
      const c = Math.cos(a);
      const s = Math.sin(a);
      const nx = c * N.x + s * B.x;
      const ny = c * N.y + s * B.y;
      const nz = c * N.z + s * B.z;
      pos.push(p.x + nx * r, p.y + ny * r, p.z + nz * r);
      nor.push(nx, ny, nz);
      uv.push(j / radial, t);
    }
  }
  for (let i = 0; i < segs; i++)
    for (let j = 0; j < radial; j++) {
      const a = i * (radial + 1) + j;
      const b = a + radial + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

export interface Mangroves {
  group: THREE.Group;
  pickables: THREE.Mesh[];
  /** Branch points high in each crown (for a lookout's platform, a lantern on a hook), per tree. */
  forks: THREE.Vector3[];
}

export function buildMangroves(shared: SharedUniforms, trees: MangroveSpec[], ground: (x: number, z: number) => number, seaY = 0): Mangroves {
  const bark = new Merge();
  const shells = new Merge();
  const leaves = new Merge();
  const forks: THREE.Vector3[] = [];
  const barkC = new THREE.Color(0x5e554c);
  const wetC = new THREE.Color(0x2a2a22);
  const algaeC = new THREE.Color(0x3c4a2a);
  // bark darkens and goes green below the high-water mark, and is pale with dried salt just above it
  const shadeBark = (p: THREE.Vector3, _n: THREE.Vector3, c: THREE.Color) => {
    const y = p.y - seaY;
    if (y < 0.18) c.copy(wetC).lerp(algaeC, Math.min(1, Math.max(0, (0.18 - y) * 3)) * 0.6);
    else if (y < 0.42) c.copy(barkC).lerp(new THREE.Color(0x9a9282), (0.42 - y) * 1.6);
    else c.copy(barkC).multiplyScalar(0.85 + 0.3 * Math.sin(p.x * 13 + p.z * 7 + p.y * 5) * 0.5);
  };
  const leafG = new THREE.PlaneGeometry(0.11, 0.19).translate(0, 0.095, 0);
  const oyster = new THREE.IcosahedronGeometry(0.035, 0).scale(1.3, 0.55, 1);

  trees.forEach((t, ti) => {
    const r = rng(t.seed ?? 100 + ti * 37);
    const crownH = t.crown ?? 1.1 + r() * 0.5;
    const spread = t.spread ?? 1.1 + r() * 0.6;
    const height = t.height ?? 3.0 + r() * 1.2;
    const lean = t.lean ?? [(r() - 0.5) * 0.5, (r() - 0.5) * 0.5];
    const root = v(t.x, seaY + crownH, t.z);

    // --- prop roots: arching out from the trunk and down into the mud, in two tiers
    const nr = 9 + Math.floor(r() * 6);
    for (let i = 0; i < nr; i++) {
      const a = (i / nr) * Math.PI * 2 + (r() - 0.5) * 0.6;
      const tier = i % 3 === 0 ? 0.55 : 1;
      const R = spread * (0.65 + r() * 0.5) * (tier < 1 ? 0.7 : 1);
      const dir = v(Math.cos(a), 0, Math.sin(a));
      const s0 = root.clone().addScaledVector(dir, 0.06).setY(root.y - (1 - tier) * crownH * 0.5 + (r() - 0.5) * 0.15);
      const ex = t.x + dir.x * R;
      const ez = t.z + dir.z * R;
      const ey = Math.min(ground(ex, ez), seaY) - 0.12;
      const arch = (s0.y - ey) * (0.25 + r() * 0.2);
      const c1 = s0.clone().addScaledVector(dir, R * 0.35).setY(s0.y + arch * 0.6);
      const c2 = s0.clone().addScaledVector(dir, R * 0.75).setY(s0.y - (s0.y - ey) * 0.25);
      const end = v(ex, ey, ez);
      const curve = new THREE.CatmullRomCurve3([s0, c1, c2, end], false, 'centripetal');
      const rr = 0.032 + r() * 0.018;
      bark.add(taperTube(curve, rr * 1.2, rr * 0.75, 9, 5), null, { color: barkC, shade: shadeBark });
      // a fork near the end: a second, thinner root dropping beside it
      if (r() < 0.45) {
        const fp = curve.getPointAt(0.6);
        const fe = end.clone().add(v((r() - 0.5) * 0.4, 0, (r() - 0.5) * 0.4));
        fe.y = Math.min(ground(fe.x, fe.z), seaY) - 0.1;
        bark.add(taperTube(new THREE.CatmullRomCurve3([fp, fp.clone().lerp(fe, 0.5).add(v(0, 0.08, 0)), fe]), rr * 0.6, rr * 0.45, 6, 4), null, { color: barkC, shade: shadeBark });
      }
      // oysters crusting the roots between the tides
      for (let k = 0; k < 7; k++) {
        const u = 0.7 + r() * 0.3;
        const p = curve.getPointAt(u);
        if (p.y < seaY - 0.06 || p.y > seaY + 0.24) continue;
        const o = p.clone().add(v((r() - 0.5) * 0.05, 0, (r() - 0.5) * 0.05));
        shells.add(oyster, M(o.x, o.y, o.z, r() * 6.3, (r() - 0.5) * 1.2, (r() - 0.5) * 1.2, 0.8 + r() * 0.6), { color: new THREE.Color(0x9a958a).multiplyScalar(0.8 + r() * 0.35) });
      }
    }

    // --- the trunk, twisting up from the root crown, and its branches
    const top = v(t.x + lean[0], seaY + height * 0.72, t.z + lean[1]);
    const mid = root.clone().lerp(top, 0.5).add(v((r() - 0.5) * 0.3, 0, (r() - 0.5) * 0.3));
    const trunk = new THREE.CatmullRomCurve3([v(t.x, root.y - 0.45, t.z), root, mid, top]);
    bark.add(taperTube(trunk, 0.11 + height * 0.012, 0.06, 12, 7), null, { color: barkC, shade: shadeBark });
    forks.push(top.clone());
    const clumps: THREE.Vector3[] = [];
    const nb = 3 + Math.floor(r() * 3);
    const inClear = (a: number) => t.clear !== undefined && Math.abs(Math.atan2(Math.sin(a - t.clear), Math.cos(a - t.clear))) < 1.0;
    for (let b = 0; b < nb; b++) {
      const a = (b / nb) * Math.PI * 2 + r();
      const reach = 0.7 + r() * 0.9;
      if (inClear(a)) continue;
      const from = trunk.getPointAt(0.65 + r() * 0.3);
      const to = v(top.x + Math.cos(a) * reach, seaY + height * (0.72 + r() * 0.2), top.z + Math.sin(a) * reach);
      const bend = from.clone().lerp(to, 0.5).add(v(0, 0.25, 0));
      const br = new THREE.CatmullRomCurve3([from, bend, to]);
      bark.add(taperTube(br, 0.05, 0.025, 7, 5), null, { color: barkC, shade: shadeBark });
      clumps.push(to);
      // drop roots: thin aerial roots hanging straight down from the branches toward the water
      if (r() < 0.7) {
        const dp = br.getPointAt(0.4 + r() * 0.5);
        const dy = Math.min(ground(dp.x, dp.z), seaY) - 0.05;
        if (dp.y - dy > 0.6) bark.add(taperTube(new THREE.LineCurve3(dp, v(dp.x + (r() - 0.5) * 0.08, dy, dp.z + (r() - 0.5) * 0.08)), 0.016, 0.012, 3, 4), null, { color: barkC, shade: shadeBark });
      }
    }
    clumps.push(top.clone().add(v(0, 0.35, 0)));

    // --- the crown: dense clumps of small leaves on squashed domes over each branch end
    const tone = 0.85 + r() * 0.3;
    for (const c of clumps) {
      const cr = 0.6 + r() * 0.45;
      const n = Math.round(110 * cr * cr * 1.6);
      for (let k = 0; k < n; k++) {
        const u = r() * Math.PI * 2;
        const vv = Math.acos(1 - r() * 1.25);
        const d = v(Math.sin(vv) * Math.cos(u), Math.cos(vv) * 0.62, Math.sin(vv) * Math.sin(u));
        const p = c.clone().addScaledVector(d, cr * (0.7 + r() * 0.35));
        if (t.clear !== undefined && p.y < (t.clearBelow ?? 0) && inClear(Math.atan2(p.z - t.z, p.x - t.x))) continue;
        const lit = 0.55 + d.y * 0.45;
        const ph = ti * 3.1 + k * 0.13;
        leaves.add(leafG, M(p.x, p.y, p.z, u + Math.PI / 2 + (r() - 0.5), -vv * 0.7 - 0.35, (r() - 0.5) * 0.9, 0.8 + r() * 0.3), {
          color: new THREE.Color().setHSL(0.26 + r() * 0.05, 0.55, (0.085 + r() * 0.05) * tone * lit),
          wave: (q) => [0.02, 0.012, 0.015, Math.min(1, q.y / 0.19) * 0.7 + 0.3, ph, 1.6 + r() * 0.6],
        });
      }
    }
  });

  const group = new THREE.Group();
  const pickables: THREE.Mesh[] = [];
  const barkMesh = bark.mesh(waving(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88 }), shared, { key: 'mangrove-bark', gust: 0 }));
  const shellMesh = shells.empty ? null : shells.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }), false, true);
  const leafMesh = leaves.mesh(
    waving(new THREE.MeshStandardMaterial({ map: leafTexture('broad'), vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.62 }), shared, { key: 'mangrove-leaf', gust: 0.35, flutter: 0.004, glow: 0.02 }),
  );
  barkMesh.name = 'mangrove-bark';
  leafMesh.name = 'mangrove-leaves';
  group.add(barkMesh, leafMesh);
  pickables.push(barkMesh, leafMesh);
  if (shellMesh) group.add(shellMesh);
  return { group, pickables, forks };
}
