import { THREE, noise2, rng, smooth } from '../../common';
import type { Brig } from './brig';

/**
 * What the crew are taking off her, and putting on: a skin laid over the bottom she shows (found by raycasting a grid
 * across it, kept where it lies below her waterline) — from the stern to amidships a green-brown coat of slime with
 * weed streaming from it and crusts of barnacles; forward of that she is scraped back to the bare, pale wood (the
 * hull's own bottom), with wet black tar going on where the tarrers are at work by the bow.
 */
export interface FoulingOptions {
  /** World x where the foul coat ends (forward of it she is scraped clean). */
  foulTo: number;
  /** Where the new tar is going on, wet and black (world x, y). */
  tar: { x: number; y: number; r: number }[];
  /** Patches already scraped clean inside the foul coat, round the scrapers (world x, y). */
  clean: { x: number; y: number; r: number }[];
  seed?: number;
}

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

export function buildFouling(brig: Brig, o: FoulingOptions): THREE.Group {
  const group = new THREE.Group();
  const ray = new THREE.Raycaster();
  ray.far = 14;
  const dir = V(0, 0, -1);
  const body = brig.ship.body;
  body.updateMatrixWorld(true);

  // the grid of hits over her bottom
  const X0 = -10.6;
  const X1 = 3.4;
  const Y0 = 0.25;
  const Y1 = 3.7;
  const nx = 36;
  const ny = 16;
  type Hit = { p: THREE.Vector3; n: THREE.Vector3; ly: number } | null;
  const grid: Hit[][] = [];
  const q = new THREE.Vector3();
  for (let i = 0; i <= nx; i++) {
    const col: Hit[] = [];
    const x = X0 + ((X1 - X0) * i) / nx;
    for (let j = 0; j <= ny; j++) {
      const y = Y0 + ((Y1 - Y0) * j) / ny;
      ray.set(V(x, y, 8), dir);
      const hit = ray.intersectObjects(brig.ship.pickables, false)[0];
      if (!hit || !hit.face) {
        col.push(null);
        continue;
      }
      const n = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
      if (n.z < 0) n.negate();
      q.copy(hit.point);
      body.worldToLocal(q);
      col.push({ p: hit.point.clone(), n, ly: q.y });
    }
    grid.push(col);
  }

  const r = rng(o.seed ?? 5);
  const wavy = (x: number, y: number, k: number) => (noise2(x * k, y * k, 61) - 0.5) * 2;
  /** 0 clean … 1 foul at a world point: the coat ends raggedly at foulTo, with scraped patches inside it. */
  const foulness = (p: THREE.Vector3) => {
    let f = smooth(o.foulTo + 0.35, o.foulTo - 0.35, p.x + 0.55 * wavy(p.x, p.y, 1.3));
    for (const c of o.clean) {
      const d = Math.hypot(p.x - c.x, (p.y - c.y) * 1.2) + 0.25 * wavy(p.x, p.y, 3.1);
      f *= smooth(c.r * 0.75, c.r, d);
    }
    return f;
  };
  const tarred = (p: THREE.Vector3) => {
    let t = 0;
    for (const c of o.tar) t = Math.max(t, smooth(c.r, c.r * 0.7, Math.hypot(p.x - c.x, (p.y - c.y) * 1.3) + 0.3 * wavy(p.x, p.y + 4, 2.2)));
    return t;
  };

  // --- the coats: a quad per grid cell whose corners all lie on her bottom; each vertex carries how much coat is
  // there, and the material cuts the coat off where that falls below a half, so its edge runs raggedly across cells
  const slime: number[] = [];
  const slimeN: number[] = [];
  const slimeC: number[] = [];
  const tar: number[] = [];
  const tarN: number[] = [];
  const tarC: number[] = [];
  const cells: { h: NonNullable<Hit>[] }[] = [];
  const weedA = new THREE.Color(0x2e3a1e);
  const weedB = new THREE.Color(0x5a5a34);
  const crust = new THREE.Color(0x8a8676);
  const c = new THREE.Color();
  const tri = [0, 1, 2, 0, 2, 3];
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < ny; j++) {
      const hs = [grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1]];
      if (hs.some((x) => !x)) continue;
      const hh = hs as NonNullable<Hit>[];
      // under the waterline, on one smooth stretch of planking (no jumps to another part of her)
      if (hh.some((x) => x.ly > -0.04)) continue;
      let ok = true;
      for (let k = 0; k < 4; k++) if (hh[k].p.distanceTo(hh[(k + 1) % 4].p) > 0.9 || hh[k].n.dot(hh[(k + 1) % 4].n) < 0.8) ok = false;
      if (!ok) continue;
      cells.push({ h: hh });
      const fs = hh.map((x) => foulness(x.p) + 0.22 * wavy(x.p.x, x.p.y, 4.7));
      const ts = hh.map((x) => tarred(x.p) + 0.2 * wavy(x.p.x + 9, x.p.y, 5.3));
      if (Math.max(...fs) > 0.3) {
        for (const k of tri) {
          const v = hh[k].p.clone().addScaledVector(hh[k].n, 0.012);
          slime.push(v.x, v.y, v.z);
          slimeN.push(hh[k].n.x, hh[k].n.y, hh[k].n.z);
          c.copy(weedA).lerp(weedB, noise2(v.x * 2.3, v.y * 2.3, 71));
          // a pale crust of dead barnacle here and there
          c.lerp(crust, 0.4 * smooth(0.55, 0.85, noise2(v.x * 5, v.y * 5, 72)));
          c.multiplyScalar(0.8 + 0.4 * noise2(v.x * 9, v.y * 9, 73));
          slimeC.push(c.r, c.g, c.b, Math.min(1, Math.max(0, fs[k])));
        }
      }
      if (Math.max(...ts) > 0.3) {
        for (const k of tri) {
          const v = hh[k].p.clone().addScaledVector(hh[k].n, 0.01);
          tar.push(v.x, v.y, v.z);
          tarN.push(hh[k].n.x, hh[k].n.y, hh[k].n.z);
          const g = 0.035 + 0.02 * noise2(v.x * 6, v.y * 6, 74);
          tarC.push(g, g * 0.85, g * 0.7, Math.min(1, Math.max(0, ts[k])));
        }
      }
    }
  }
  const mesh = (pos: number[], nor: number[], col: number[], rough: number) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, alphaTest: 0.5 }));
    m.receiveShadow = true;
    return m;
  };
  if (slime.length) group.add(mesh(slime, slimeN, slimeC, 0.82));
  if (tar.length) group.add(mesh(tar, tarN, tarC, 0.16));

  // --- weed streaming down her, and barnacles in clusters, scattered over the foul coat -----------------------------------
  const foul = cells;
  const at = (cell: (typeof cells)[number], u: number, v: number) => {
    const [a, b, cc, d] = cell.h;
    const p = a.p.clone().lerp(b.p, u).lerp(d.p.clone().lerp(cc.p, u), v);
    const n = a.n.clone().lerp(b.n, u).lerp(d.n.clone().lerp(cc.n, u), v).normalize();
    return { p, n };
  };
  const m4 = new THREE.Matrix4();
  const basis = new THREE.Matrix4();
  const down = V(0, -1, 0);
  if (foul.length) {
    // weed: narrow ribbons hanging from the slime, lying along the planking, drooping downhill
    const NW = Math.min(900, foul.length * 9);
    const ribbon = new THREE.PlaneGeometry(0.03, 1, 1, 3).translate(0, -0.5, 0);
    // tapering to a point, with a little wave in it
    const rp = ribbon.attributes.position as THREE.BufferAttribute;
    for (let k = 0; k < rp.count; k++) {
      const y = rp.getY(k);
      rp.setX(k, rp.getX(k) * (1 + 0.8 * y) + 0.012 * Math.sin(y * 7));
    }
    const weed = new THREE.InstancedMesh(ribbon, new THREE.MeshStandardMaterial({ roughness: 0.7, side: THREE.DoubleSide }), NW);
    const wc = new THREE.Color();
    let tries = 0;
    let placed = 0;
    for (let k = 0; k < NW && tries < NW * 6; tries++) {
      const cell = foul[Math.floor(r() * foul.length)];
      const { p, n } = at(cell, r(), r());
      if (foulness(p) < 0.75) continue;
      // "down" along the hull's surface, with a little sideways scatter
      const along = down.clone().addScaledVector(n, -down.dot(n));
      if (along.lengthSq() < 1e-4) along.set(0, 0, 1);
      along.normalize().applyAxisAngle(n, (r() - 0.5) * 0.35);
      const Y = along.clone().negate();
      const Z = n.clone();
      const X = new THREE.Vector3().crossVectors(Y, Z).normalize();
      basis.makeBasis(X, Y, Z);
      const len = 0.08 + r() * r() * 0.26;
      m4.copy(basis).scale(V(0.7 + r() * 0.8, len, 1)).setPosition(p.addScaledVector(n, 0.02));
      weed.setMatrixAt(k, m4);
      wc.setHSL(0.17 + r() * 0.08, 0.3 + r() * 0.25, 0.1 + r() * 0.12);
      weed.setColorAt(k, wc);
      placed = ++k;
    }
    weed.count = placed;
    weed.instanceMatrix.needsUpdate = true;
    weed.receiveShadow = true;
    group.add(weed);

    // barnacles: little volcano shells, crowded together in clusters
    const shell = new THREE.CylinderGeometry(0.008, 0.024, 0.026, 6, 1, true).translate(0, 0.013, 0);
    const NB = Math.min(1400, foul.length * 14);
    const barn = new THREE.InstancedMesh(shell, new THREE.MeshStandardMaterial({ roughness: 0.85 }), NB);
    const bc = new THREE.Color();
    const up = V(0, 1, 0);
    const qn = new THREE.Quaternion();
    let k = 0;
    let guard = 0;
    while (k < NB && guard++ < NB * 4) {
      const cell = foul[Math.floor(r() * foul.length)];
      const u0 = r();
      const v0 = r() * 0.6;
      if (foulness(at(cell, u0, v0).p) < 0.8) continue;
      const count = 4 + Math.floor(r() * 10);
      for (let m = 0; m < count && k < NB; m++, k++) {
        const { p, n } = at(cell, Math.min(1, Math.max(0, u0 + (r() - 0.5) * 0.25)), Math.min(1, Math.max(0, v0 + (r() - 0.5) * 0.25)));
        qn.setFromUnitVectors(up, n);
        const s = 0.5 + r() * 0.6;
        m4.compose(p.addScaledVector(n, 0.008), qn, V(s, s * (0.7 + r() * 0.6), s));
        barn.setMatrixAt(k, m4);
        bc.setHSL(0.11, 0.06 + r() * 0.1, 0.36 + r() * 0.22);
        barn.setColorAt(k, bc);
      }
    }
    barn.count = k;
    barn.instanceMatrix.needsUpdate = true;
    barn.receiveShadow = true;
    group.add(barn);
  }
  return group;
}
