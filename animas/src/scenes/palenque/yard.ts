import { M, THREE, fbm2, lathe, noise2, rng, rockGeometry, type Materials, type Rig } from '../../common';
import { addPainted, rod, type Kit } from './kit';
import { MILL_Y, PIT_Y, SITE, h } from './terrain';

/**
 * The yard: the earth oven where the agave hearts roast for days under a smoking mound, the heap of raw hearts
 * waiting to go in, and the tahona, the stone wheel that a donkey drags round a circular trough to crush the
 * roasted hearts.
 */

export const PIT = { r: 1.85, h: 0.95 };
export const MILL = { curb: 2.0, wheelR: 0.6, wheelW: 0.3, wheelAt: 1.33, beamY: 0.66, beamEnd: 2.4, path: 2.72 };
/** Where the axe falls: the half-split heart on the ground before the woodsman. */
export const CHOP = new THREE.Vector3(-1.0, 0, 5.55);

// ---------------------------------------------------------------------------------------------------------------
// Agave hearts (piñas): ovoids clad in the stubs of their cut leaves; halves show the pale fibrous core.

function pinaGeometry(half: boolean): THREE.BufferGeometry {
  const g = half ? new THREE.SphereGeometry(1, 18, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2) : new THREE.SphereGeometry(1, 18, 11);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    let y = pos.getY(i);
    const z = pos.getZ(i);
    const th = Math.atan2(z, x);
    const ph = Math.acos(Math.max(-1, Math.min(1, y)));
    // leaf-base scales: a diamond lattice, each stub a little proud
    const lat = Math.sin(th * 4.5 + ph * 3.5) * Math.sin(th * 4.5 - ph * 3.5);
    const bump = 1 + Math.max(0, lat) * 0.15 - Math.max(0, -lat) * 0.04;
    // a little egg-shaped, narrowing to the crown where the leaves were cut away
    const taper = 1 - 0.16 * Math.max(0, y) * Math.max(0, y);
    y *= half ? 0.8 : 0.86;
    pos.setXYZ(i, x * bump * taper, y * bump, z * bump * taper);
    const k = 0.5 + 0.5 * lat;
    // cream leaf-stubs with blue-green edges, browner toward the base
    const base = Math.max(0, -y);
    const kk = k * k;
    col[i * 3] = 0.3 + kk * 0.68 - base * 0.12;
    col[i * 3 + 1] = 0.4 + kk * 0.52 - base * 0.2;
    col[i * 3 + 2] = 0.32 + kk * 0.3 - base * 0.18;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  if (!half) return g.toNonIndexed();
  // the cut face: concentric fibrous rings, creamy yellow
  const face = new THREE.CircleGeometry(1, 18).rotateX(-Math.PI / 2);
  const fp = face.attributes.position as THREE.BufferAttribute;
  const fc = new Float32Array(fp.count * 3);
  for (let i = 0; i < fp.count; i++) {
    const d = Math.hypot(fp.getX(i), fp.getZ(i));
    const ring = 0.92 + 0.08 * Math.sin(d * 22);
    fc[i * 3] = 1.15 * ring;
    fc[i * 3 + 1] = 1.05 * ring;
    fc[i * 3 + 2] = (0.6 + d * 0.15) * ring;
  }
  face.setAttribute('color', new THREE.BufferAttribute(fc, 3));
  const a = g.toNonIndexed();
  const b = face.toNonIndexed();
  // merge by hand (both have position, normal, uv, color)
  const out = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'uv', 'color']) {
    const A = a.attributes[name] as THREE.BufferAttribute;
    const Bq = b.attributes[name] as THREE.BufferAttribute;
    const arr = new Float32Array(A.array.length + Bq.array.length);
    arr.set(A.array as Float32Array, 0);
    arr.set(Bq.array as Float32Array, A.array.length);
    out.setAttribute(name, new THREE.BufferAttribute(arr, A.itemSize));
  }
  return out;
}

export interface Yard {
  group: THREE.Group;
  pickables: THREE.Object3D[];
  /** The sweep's angle (radians, increasing), for the donkey and the miller. */
  theta: { value: number };
  /** Where smoke seeps from the oven. */
  vents: THREE.Vector3[];
  /** A heart lying ready on the chopping spot (hidden while it's carried off). */
  update(t: number, dt: number): void;
}

/** A heart placed by another module (on the cart, in a basket): its transform, and whether it is roasted. */
export interface PinaPlacement {
  m: THREE.Matrix4;
  cooked?: boolean;
  half?: boolean;
}

export function buildYard(kit: Kit, mats: Materials, rig: Rig, extra: PinaPlacement[] = []): Yard {
  const group = new THREE.Group();
  const pickables: THREE.Object3D[] = [];
  const r = rng(2024);

  // --- The oven: a low cone of earth over the stones and the roasting hearts, cracked and smoking.
  const P = SITE.pit;
  const RINGS = 22;
  const SEG = 60;
  const mpos: number[] = [];
  const mcol: number[] = [];
  const midx: number[] = [];
  const surf = (rho: number, a: number) => {
    const u = rho / PIT.r;
    const x = P.x + Math.cos(a) * rho;
    const z = P.z + Math.sin(a) * rho;
    const lumps = fbm2(x * 1.4, z * 1.4, 4, 41) * 0.22 + fbm2(x * 4, z * 4, 2, 43) * 0.05;
    const y = PIT_Y + PIT.h * Math.pow(Math.max(0, 1 - u * u), 0.85) + lumps * Math.sin(Math.PI * Math.min(1, u * 1.2));
    return new THREE.Vector3(x, Math.max(y, h(x, z) - 0.05), z);
  };
  for (let j = 0; j <= RINGS; j++) {
    const rho = (j / RINGS) * (PIT.r + 0.15);
    for (let i = 0; i <= SEG; i++) {
      const a = (i / SEG) * Math.PI * 2;
      const p = surf(rho, a);
      mpos.push(p.x, p.y, p.z);
      const n = noise2(p.x * 3, p.z * 3, 7);
      const ash = smoothStep(0.55, 0.8, n);
      const straw = smoothStep(0.6, 0.85, noise2(p.x * 2.2 + 5, p.z * 2.2, 9)) * (1 - j / RINGS);
      // packed red earth gone dark with the heat, grey ash round the cracks, old fibre poking through
      const c = new THREE.Color(0.25, 0.115, 0.07).lerp(new THREE.Color(0.15, 0.13, 0.12), ash * 0.7).lerp(new THREE.Color(0.44, 0.3, 0.15), straw * 0.5);
      if (j > RINGS - 3) c.lerp(new THREE.Color(0.32, 0.15, 0.085), 0.5);
      mcol.push(c.r, c.g, c.b);
    }
  }
  for (let j = 0; j < RINGS; j++)
    for (let i = 0; i < SEG; i++) {
      const a = j * (SEG + 1) + i;
      midx.push(a, a + 1, a + SEG + 1, a + 1, a + SEG + 2, a + SEG + 1);
    }
  const mound = new THREE.BufferGeometry();
  mound.setAttribute('position', new THREE.Float32BufferAttribute(mpos, 3));
  mound.setAttribute('color', new THREE.Float32BufferAttribute(mcol, 3));
  mound.setIndex(midx);
  mound.computeVertexNormals();
  addPainted(kit.earth, mound, null, { uv: 0.6 });
  // a ring of fieldstones round the foot
  for (let i = 0; i < 34; i++) {
    const a = (i / 34) * Math.PI * 2 + r() * 0.08;
    const rr = PIT.r + 0.12 + (r() - 0.5) * 0.1;
    const x = P.x + Math.cos(a) * rr;
    const z = P.z + Math.sin(a) * rr;
    const s = 0.11 + r() * 0.08;
    const tone = 0.5 + r() * 0.35;
    kit.stone.add(rockGeometry(s, 300 + i, 1, 0.6), M(x, h(x, z) + s * 0.3, z, r() * 6, 0, 0, 1.3, 0.8, 1), { color: new THREE.Color(0.32 * tone, 0.29 * tone, 0.26 * tone), uv: 1.5 });
  }
  // glowing cracks, and the vents the smoke seeps from
  const vents: THREE.Vector3[] = [];
  const top = surf(0, 0);
  vents.push(top.clone().add(new THREE.Vector3(0, 0.02, 0)));
  for (let i = 0; i < 11; i++) {
    const a = r() * 6.28;
    const rho = 0.35 + r() * 1.3;
    const p = surf(rho, a);
    const hot = 0.6 + r() * 0.8;
    const g = rockGeometry(0.06 + r() * 0.05, 500 + i, 1, 0.3);
    g.scale(1.6, 0.22, 0.6);
    kit.glow.add(g, M(p.x, p.y - 0.005, p.z, a + Math.PI / 2 + (r() - 0.5) * 0.6), { color: new THREE.Color(7 * hot, 1.7 * hot, 0.3 * hot) });
    if (i % 3 === 0) vents.push(p.clone().add(new THREE.Vector3(0, 0.03, 0)));
  }
  // the top vent glows
  kit.glow.add(new THREE.CircleGeometry(0.09, 9).rotateX(-Math.PI / 2), M(top.x, top.y + 0.012, top.z), { color: new THREE.Color(10, 3, 0.5) });
  rig.point('pit', top.clone().add(new THREE.Vector3(0.0, 0.35, 0.0)), 0xff5a1c, 1.6, 2.2, { flicker: (t) => 0.8 + 0.12 * Math.sin(t * 2.3) + 0.08 * Math.sin(t * 5.1 + 1) });
  // a shovel stuck in the earth by the oven, and its rake
  const sv = new THREE.Vector3(P.x + 1.6, 0, P.z - 1.55);
  sv.y = h(sv.x, sv.z);
  kit.wood.add(rod(sv.clone().add(new THREE.Vector3(0, 0.12, 0)), sv.clone().add(new THREE.Vector3(0.12, 1.15, -0.06)), 0.018, 0.016, 6), null, { color: 0x9a7a52 });
  kit.iron.add(new THREE.BoxGeometry(0.2, 0.26, 0.015), M(sv.x - 0.005, sv.y + 0.02, sv.z + 0.003, 0.4, 0, 0.1), { color: 0x3a3634 });

  // the oven's other things: a pile of river stones for the next firing, a heap of fresh earth with its spade,
  // charred log ends poking from the mound's foot, a palm mat thrown over one shoulder of it, a raked edge
  const SP = new THREE.Vector3(-2.25, 0, -0.35);
  for (let i = 0; i < 34; i++) {
    const a = r() * 6.28;
    const d = Math.sqrt(r()) * 0.55;
    const x = SP.x + Math.cos(a) * d * 1.2;
    const z = SP.z + Math.sin(a) * d;
    const s = 0.07 + r() * 0.06;
    const y = h(x, z) + (0.55 - d) * 0.42 + s * 0.4;
    const tone = 0.45 + r() * 0.45;
    const burnt = r() < 0.4 ? 0.55 : 1;
    kit.stone.add(rockGeometry(s, 1300 + i, 1, 0.7), M(x, y, z, r() * 6, r(), r()), { color: new THREE.Color(0.36 * tone * burnt, 0.33 * tone * burnt, 0.3 * tone * burnt), uv: 2 });
  }
  {
    const EH = new THREE.Vector3(0.55, 0, -0.95);
    const g = new THREE.SphereGeometry(0.62, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2);
    const gp = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < gp.count; i++) {
      const x = gp.getX(i);
      const y = gp.getY(i);
      const z = gp.getZ(i);
      const k = 1 + fbm2(x * 5 + 3, z * 5, 3, 81) * 0.5;
      gp.setXYZ(i, x * k, y * 0.42 * (0.8 + noise2(x * 6, z * 6, 82) * 0.4), z * k * 0.8);
    }
    g.computeVertexNormals();
    kit.earth.add(g, M(EH.x, h(EH.x, EH.z) - 0.04, EH.z, 0.6), { color: 0x9a5a3e, uv: 1.2, shade: (q, _n, c) => c.multiplyScalar(0.8 + 0.35 * noise2(q.x * 7, q.z * 7, 83)) });
    // the spade stuck in its top
    const sb = new THREE.Vector3(EH.x + 0.1, h(EH.x, EH.z) + 0.2, EH.z);
    kit.wood.add(rod(sb, sb.clone().add(new THREE.Vector3(-0.18, 1.0, 0.1)), 0.017, 0.015, 6), null, { color: 0x8a6a48 });
    kit.wood.add(new THREE.BoxGeometry(0.16, 0.03, 0.03), M(sb.x - 0.18, sb.y + 1.0, sb.z + 0.1, 0.5), { color: 0x7a5a3c });
    kit.iron.add(new THREE.BoxGeometry(0.19, 0.24, 0.012), M(sb.x + 0.02, sb.y - 0.08, sb.z - 0.01, 0.4, 0, -0.17), { color: 0x4a4440 });
  }
  for (let i = 0; i < 7; i++) {
    const a = 0.3 + i * 0.85 + r() * 0.3;
    const p0 = surf(PIT.r * 0.92, a);
    const out = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    const len = 0.25 + r() * 0.25;
    kit.wood.add(rod(p0.clone().addScaledVector(out, -0.15), p0.clone().addScaledVector(out, len).setY(p0.y - 0.02), 0.045, 0.04, 6), null, { color: 0x2a1e18, uv: 2 });
    kit.glow.add(new THREE.CircleGeometry(0.035, 7), M(p0.x + out.x * len, p0.y - 0.02, p0.z + out.z * len, Math.atan2(out.x, out.z)), { color: new THREE.Color(2.2, 0.5, 0.08) });
  }
  {
    // the mat: a patch of the mound's own surface, lifted a little, woven
    const mp: number[] = [];
    const mi: number[] = [];
    const NI = 8;
    const NJ = 10;
    for (let j = 0; j <= NJ; j++)
      for (let i = 0; i <= NI; i++) {
        const rho = 0.35 + (i / NI) * 1.35;
        const a = 3.6 + (j / NJ) * 0.95 + (i / NI) * 0.1;
        const q = surf(rho, a);
        mp.push(q.x, q.y + 0.025 + (i === NI ? -0.03 : 0), q.z);
      }
    for (let j = 0; j < NJ; j++)
      for (let i = 0; i < NI; i++) {
        const a = j * (NI + 1) + i;
        mi.push(a, a + NI + 1, a + 1, a + 1, a + NI + 1, a + NI + 2);
      }
    const mg = new THREE.BufferGeometry();
    mg.setAttribute('position', new THREE.Float32BufferAttribute(mp, 3));
    mg.setIndex(mi);
    mg.computeVertexNormals();
    kit.matte.add(mg, null, {
      color: 0xa08a5c,
      shade: (q, _n, c) => c.multiplyScalar(0.72 + 0.3 * Math.abs(Math.sin(q.x * 38) * Math.sin(q.z * 38)) - Math.max(0, noise2(q.x * 3, q.z * 3, 84) - 0.6)),
    });
  }

  // --- The hearts: a heap of raw piñas by the oven, a few halved; roasted ones by the mill.
  const whole = pinaGeometry(false);
  const half = pinaGeometry(true);
  const pinaMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, color: 0xffffff });
  const W: THREE.Matrix4[] = [];
  const Wc: THREE.Color[] = [];
  const Hh: THREE.Matrix4[] = [];
  const Hc: THREE.Color[] = [];
  const Hp = SITE.heap;
  const raw = () => new THREE.Color().setHSL(0.11 + r() * 0.04, 0.22 + r() * 0.14, 0.62 + r() * 0.12);
  const cooked = () => new THREE.Color().setHSL(0.06 + r() * 0.03, 0.6, 0.12 + r() * 0.06);
  const layers: [number, number, number][] = [
    [0, 1.25, 13],
    [0.24, 0.95, 10],
    [0.46, 0.6, 6],
    [0.66, 0.2, 2],
  ];
  for (const [ly, rad, n] of layers) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + ly * 3 + r() * 0.3;
      const d = rad * (0.7 + r() * 0.3);
      const x = Hp.x + Math.cos(a) * d;
      const z = Hp.z + Math.sin(a) * d * 0.85;
      const s = 0.22 + r() * 0.08;
      const y = h(x, z) + ly + s * 0.72;
      const m = M(x, y, z, r() * 6, (r() - 0.5) * 1.2, (r() - 0.5) * 1.2, s);
      if (r() < 0.82 || ly > 0.5) {
        W.push(m);
        Wc.push(raw());
      } else {
        Hh.push(M(x, y - s * 0.4, z, r() * 6, (r() - 0.5) * 0.4, (r() - 0.5) * 0.4, s));
        Hc.push(raw());
      }
    }
  }
  // split halves round the chopping spot
  const C = CHOP;
  C.y = h(C.x, C.z);
  const halves: [number, number, number][] = [
    [0, 0, 0.27],
    [0.55, 0.45, 0.24],
    [-0.5, 0.35, 0.25],
    [-0.25, -0.55, 0.23],
    [0.2, 0.75, 0.22],
  ];
  halves.forEach(([dx, dz, s], i) => {
    const x = C.x + dx;
    const z = C.z + dz;
    Hh.push(M(x, h(x, z) + s * 0.8 - 0.02, z, r() * 6, i === 0 ? 0 : (r() - 0.5) * 0.5, i === 0 ? 0 : (r() - 0.5) * 0.5, s));
    Hc.push(raw());
  });
  // roasted hearts waiting for the mill, dark and sticky: a heap on a palm mat by the shed's front
  const Mi = SITE.mill;
  const RH = new THREE.Vector3(3.25, 0, -2.3);
  RH.y = h(RH.x, RH.z);
  {
    const mat = new THREE.CircleGeometry(0.7, 18).rotateX(-Math.PI / 2);
    kit.matte.add(mat, M(RH.x, RH.y + 0.015, RH.z, 0.4, 0, 0, 1.15, 1, 0.8), {
      color: 0xb89a68,
      shade: (p, _n, c) => c.multiplyScalar(0.8 + 0.25 * Math.sin((p.x * 0.92 + p.z * 0.39) * 60) * Math.sin((p.x * -0.39 + p.z * 0.92) * 60)),
    });
  }
  const roastLayers: [number, number, number][] = [
    [0, 0.5, 7],
    [0.21, 0.27, 4],
    [0.4, 0.04, 1],
  ];
  for (const [ly, rad, n] of roastLayers) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + ly * 5 + r() * 0.4;
      const d = rad * (0.75 + r() * 0.25);
      const x = RH.x + Math.cos(a) * d * 1.1;
      const z = RH.z + Math.sin(a) * d * 0.8;
      const s = 0.17 + r() * 0.07;
      const y = RH.y + ly + s * 0.7;
      if (i % 3 === 0 && ly === 0) {
        Hh.push(M(x, y - s * 0.4, z, r() * 6, (r() - 0.5) * 0.3, (r() - 0.5) * 0.3, s));
        Hc.push(cooked());
      } else {
        W.push(M(x, y, z, r() * 6, r() - 0.5, r() - 0.5, s));
        Wc.push(cooked());
      }
    }
  }
  // a few dropped on the way from the oven
  for (const [x, z] of [
    [1.55, -0.35],
    [2.75, -1.25],
  ]) {
    const s = 0.16;
    Hh.push(M(x, h(x, z) + s * 0.45, z, r() * 6, 0.1, 0, s));
    Hc.push(cooked());
  }
  // and the ones other modules place (the cart's load)
  for (const e of extra) {
    if (e.half) {
      Hh.push(e.m);
      Hc.push(e.cooked ? cooked() : raw());
    } else {
      W.push(e.m);
      Wc.push(e.cooked ? cooked() : raw());
    }
  }
  const mk = (geo: THREE.BufferGeometry, ms: THREE.Matrix4[], cs: THREE.Color[]) => {
    const im = new THREE.InstancedMesh(geo, pinaMat, ms.length);
    ms.forEach((m, i) => {
      im.setMatrixAt(i, m);
      im.setColorAt(i, cs[i]);
    });
    im.castShadow = true;
    im.receiveShadow = true;
    group.add(im);
    pickables.push(im);
    return im;
  };
  mk(whole, W, Wc);
  mk(half, Hh, Hc);

  // --- The tahona: a stone-curbed circular trough, a central pivot, the wheel on its beam.
  const Mx = Mi.x;
  const Mz = Mi.z;
  for (let course = 0; course < 2; course++) {
    const n = 46 - course * 4;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + course * 0.07;
      const rr = MILL.curb + 0.14 + (r() - 0.5) * 0.06;
      const s = 0.15 + r() * 0.05;
      const tone = 0.62 + r() * 0.35;
      kit.stone.add(rockGeometry(s, 700 + i + course * 50, 1, 0.7), M(Mx + Math.cos(a) * rr, MILL_Y + 0.08 + course * 0.17, Mz + Math.sin(a) * rr, -a, 0, 0, 0.9, 0.8, 1.5), {
        color: new THREE.Color(0.36 * tone, 0.32 * tone, 0.28 * tone),
        uv: 1.5,
      });
    }
  }
  // the paved floor of the trough and the raised hub
  for (let i = 0; i < 70; i++) {
    const a = r() * 6.28;
    const rr = 0.8 + r() * 1.35;
    const s = 0.14 + r() * 0.08;
    const tone = 0.55 + r() * 0.3;
    kit.stone.add(rockGeometry(s, 900 + i, 0, 0.3), M(Mx + Math.cos(a) * rr, MILL_Y - 0.02, Mz + Math.sin(a) * rr, r() * 6, 0, 0, 1, 0.25, 1), { color: new THREE.Color(0.3 * tone, 0.27 * tone, 0.24 * tone), uv: 1.5 });
  }
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const tone = 0.7 + r() * 0.3;
    kit.stone.add(rockGeometry(0.16, 950 + i, 1, 0.7), M(Mx + Math.cos(a) * 0.62, MILL_Y + 0.12, Mz + Math.sin(a) * 0.62, -a, 0, 0, 0.8, 1, 1.3), { color: new THREE.Color(0.34 * tone, 0.31 * tone, 0.27 * tone), uv: 1.5 });
  }
  kit.stone.add(new THREE.CylinderGeometry(0.62, 0.66, 0.26, 20), M(Mx, MILL_Y + 0.13, Mz), { color: 0x5a544c, uv: 1.5 });
  kit.wood.add(new THREE.CylinderGeometry(0.11, 0.13, 1.0, 10), M(Mx, MILL_Y + 0.26 + 0.5, Mz), { color: 0x5a4434, uv: 1.2 });
  // crushed fibre heaped round the trough, the wheel's rut through it
  const fpos: number[] = [];
  const fcol: number[] = [];
  const fidx: number[] = [];
  const FR = 8;
  const FS = 72;
  for (let j = 0; j <= FR; j++) {
    const u = j / FR;
    const rr = 0.78 + u * 1.32;
    for (let i = 0; i <= FS; i++) {
      const a = (i / FS) * Math.PI * 2;
      const x = Mx + Math.cos(a) * rr;
      const z = Mz + Math.sin(a) * rr;
      const rut = Math.abs(rr - MILL.wheelAt) / (MILL.wheelW * 0.8);
      const hgt = (0.09 + fbm2(x * 3, z * 3, 3, 61) * 0.22 + fbm2(x * 9, z * 9, 2, 62) * 0.06) * Math.sin(Math.PI * u) * Math.min(1, 0.3 + rut * 0.7) + 0.02;
      fpos.push(x, MILL_Y + hgt, z);
      const k = 0.75 + noise2(x * 6, z * 6, 63) * 0.4;
      fcol.push(0.44 * k, 0.32 * k, 0.18 * k);
    }
  }
  for (let j = 0; j < FR; j++)
    for (let i = 0; i < FS; i++) {
      const a = j * (FS + 1) + i;
      fidx.push(a, a + 1, a + FS + 1, a + 1, a + FS + 2, a + FS + 1);
    }
  const fib = new THREE.BufferGeometry();
  fib.setAttribute('position', new THREE.Float32BufferAttribute(fpos, 3));
  fib.setAttribute('color', new THREE.Float32BufferAttribute(fcol, 3));
  fib.setIndex(fidx);
  fib.computeVertexNormals();
  addPainted(kit.matte, fib, null, { uv: 2 });

  // the sweep: the beam is the wheel's axle, pivoting on the post; the donkey pulls its outer end
  const sweep = new THREE.Group();
  sweep.position.set(Mx, MILL_Y, Mz);
  group.add(sweep);
  const woodMat = mats.surface('planks', 0xffffff, { roughness: 0.92, normalScale: 0.9 });
  const beamG = new THREE.CylinderGeometry(0.075, 0.09, MILL.beamEnd + 0.15, 9).rotateZ(Math.PI / 2).translate((MILL.beamEnd + 0.15) / 2 - 0.1, 0, 0);
  const beamCol = new Float32Array(beamG.attributes.position.count * 3).fill(0.42);
  beamG.setAttribute('color', new THREE.BufferAttribute(beamCol, 3));
  const beam = new THREE.Mesh(beamG, woodMat);
  beam.position.y = MILL.beamY;
  beam.rotation.z = 0.04;
  beam.castShadow = beam.receiveShadow = true;
  sweep.add(beam);
  // the collar round the pivot post
  const collarG = new THREE.CylinderGeometry(0.17, 0.17, 0.14, 12);
  collarG.setAttribute('color', new THREE.BufferAttribute(new Float32Array(collarG.attributes.position.count * 3).fill(0.12), 3));
  const collar = new THREE.Mesh(collarG, mats.plain(0xffffff, 0.55, 0.8));
  collar.position.y = MILL.beamY;
  collar.castShadow = true;
  sweep.add(collar);
  // the wheel: a thick disc of stone, worn round its rim
  const wg = new THREE.CylinderGeometry(MILL.wheelR, MILL.wheelR, MILL.wheelW, 30, 2);
  const wp = wg.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < wp.count; i++) {
    const x = wp.getX(i);
    const y = wp.getY(i);
    const z = wp.getZ(i);
    const n = 1 + (noise2(x * 5 + y * 3, z * 5, 71) - 0.5) * 0.05;
    const rim = Math.abs(y) > MILL.wheelW * 0.49 && Math.hypot(x, z) > MILL.wheelR * 0.9 ? 0.96 : 1;
    wp.setXYZ(i, x * n * rim, y * (Math.hypot(x, z) < 0.15 ? 1.4 : 1), z * n * rim);
  }
  wg.rotateZ(Math.PI / 2);
  wg.computeVertexNormals();
  const wcol = new Float32Array(wp.count * 3);
  for (let i = 0; i < wp.count; i++) {
    const k = 0.6 + noise2(wp.getX(i) * 7, wp.getZ(i) * 7 + wp.getY(i) * 7, 73) * 0.25;
    wcol[i * 3] = 0.36 * k;
    wcol[i * 3 + 1] = 0.33 * k;
    wcol[i * 3 + 2] = 0.3 * k;
  }
  wg.setAttribute('color', new THREE.BufferAttribute(wcol, 3));
  const wheel = new THREE.Mesh(wg, mats.surface('gravel', 0x8c8c8c, { roughness: 0.95, normalScale: 1.1 }));
  wheel.position.set(MILL.wheelAt, MILL.wheelR + 0.03, 0);
  wheel.castShadow = wheel.receiveShadow = true;
  sweep.add(wheel);
  pickables.push(wheel, beam);
  // the chain from the beam's end to the donkey's collar
  const chainMat = mats.plain(0xffffff, 0.6, 0.6);
  const chainG = new THREE.CylinderGeometry(0.012, 0.012, 1, 5).translate(0, 0.5, 0);
  chainG.setAttribute('color', new THREE.BufferAttribute(new Float32Array(chainG.attributes.position.count * 3).fill(0.18), 3));
  const chain = new THREE.Mesh(chainG, chainMat);
  chain.castShadow = true;
  group.add(chain);

  // the miller's fork leaning on the curb, a wooden rake, a bucket of water for the donkey
  {
    const a = 2.3;
    const fx = Mx + Math.cos(a) * (MILL.curb + 0.38);
    const fz = Mz + Math.sin(a) * (MILL.curb + 0.38);
    const fy = h(fx, fz);
    const top = new THREE.Vector3(Mx + Math.cos(a) * (MILL.curb + 0.08), MILL_Y + 1.25, Mz + Math.sin(a) * (MILL.curb + 0.08));
    const foot = new THREE.Vector3(fx, fy, fz);
    kit.wood.add(rod(foot.clone().setY(fy + 0.35), top, 0.016, 0.015, 6), null, { color: 0xa0825a });
    const dir = top.clone().sub(foot).normalize();
    for (let k = -1; k <= 1; k++) {
      const side = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(k * 0.06);
      kit.iron.add(rod(foot.clone().add(side).setY(fy + 0.02), foot.clone().add(side.clone().multiplyScalar(0.4)).addScaledVector(dir, 0.36), 0.006, 0.007, 4), null, { color: 0x3a3632 });
    }
    const bx = Mx + Math.cos(2.95) * 3.35;
    const bz = Mz + Math.sin(2.95) * 3.35;
    const by = h(bx, bz);
    kit.wood.add(lathe([[0, 0], [0.16, 0], [0.19, 0.26], [0.2, 0.27], [0.17, 0.27], [0.15, 0.03], [0, 0.03]], 16), M(bx, by, bz), { color: 0x7a5a3a });
    kit.iron.add(new THREE.TorusGeometry(0.18, 0.008, 4, 16), M(bx, by + 0.2, bz, 0, Math.PI / 2), { color: 0x2a2624 });
    kit.glossy.add(new THREE.CircleGeometry(0.17, 14).rotateX(-Math.PI / 2), M(bx, by + 0.22, bz), { color: 0x2a3438 });
  }

  const theta = { value: 0.6 };
  const OMEGA = 0.15;
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  return {
    group,
    pickables,
    theta,
    vents,
    update(_t, dt) {
      theta.value += dt * OMEGA;
      const th = theta.value;
      sweep.rotation.y = -th;
      wheel.rotation.x = (th * MILL.wheelAt) / MILL.wheelR;
      // chain: from the beam's end to the collar, which leads it a little round the circle
      a.set(Mx + Math.cos(th) * MILL.beamEnd, MILL_Y + MILL.beamY + 0.1, Mz + Math.sin(th) * MILL.beamEnd);
      const tc = th + 0.17;
      b.set(Mx + Math.cos(tc) * (MILL.path - 0.05), MILL_Y + 0.88, Mz + Math.sin(tc) * (MILL.path - 0.05));
      chain.position.copy(a);
      const d = b.clone().sub(a);
      chain.scale.set(1, d.length(), 1);
      chain.quaternion.setFromUnitVectors(up, d.normalize());
    },
  };
}

function smoothStep(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
