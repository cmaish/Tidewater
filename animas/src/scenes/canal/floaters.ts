import { THREE, Batch, Flames, M, Halos, rng, type Materials, type SharedUniforms } from '../../common';
import { BRIDGE_X, HALF, LANDING, WY, edgeN, edgeS } from './layout';
import { swell } from './life';

/**
 * What floats and flits: candles in clay dishes set adrift for the night, marigold petals turning slowly on the
 * current, rafts of water hyacinth along the banks, and fireflies over the gardens.
 */
export interface Floaters {
  group: THREE.Group;
  update(t: number, dt: number): void;
}

/** Stretches of water the boats never reach: under the bridge and along the margins. */
function freeWater(r: () => number): THREE.Vector3 {
  const k = r();
  if (k < 0.45) {
    const x = -HALF + 0.3 + r() * (BRIDGE_X + 1.3 + HALF - 0.3);
    const z = edgeN(x) + 0.35 + r() * (edgeS(x) - edgeN(x) - 0.7);
    return new THREE.Vector3(x, WY, z);
  }
  if (k < 0.85) {
    const x = BRIDGE_X + 3.2 + r() * (HALF - 0.4 - BRIDGE_X - 3.2);
    const z = 2.98 + r() * Math.max(0.05, edgeS(x) - 3.3);
    return new THREE.Vector3(x, WY, z);
  }
  const x = BRIDGE_X + 1.3 + r() * (LANDING.x0 - 0.4 - BRIDGE_X - 1.3);
  const z = edgeN(x) + 0.3 + r() * Math.max(0.05, -2.5 - edgeN(x) - 0.3);
  return new THREE.Vector3(x, WY, z);
}

export function buildFloaters(mats: Materials, shared: SharedUniforms, flames: Flames, halos: Halos): Floaters {
  const group = new THREE.Group();
  const r = rng(4411);

  // --- Candles adrift in little clay dishes. -------------------------------------------------------------------
  const candles: { p: THREE.Vector3; k: number }[] = [];
  for (let i = 0; i < 26; i++) candles.push({ p: freeWater(r), k: r() * 10 });
  const dishG = new THREE.LatheGeometry([new THREE.Vector2(0, -0.012), new THREE.Vector2(0.05, -0.01), new THREE.Vector2(0.075, 0.012), new THREE.Vector2(0.08, 0.02), new THREE.Vector2(0.07, 0.016), new THREE.Vector2(0.0, 0.004)], 14);
  const waxG = new THREE.CylinderGeometry(0.022, 0.024, 0.05, 10).translate(0, 0.03, 0);
  const dishes = new THREE.InstancedMesh(dishG, mats.plain(0xa0522d, 0.75, 0, { vertexColors: false }), candles.length);
  const wax = new THREE.InstancedMesh(waxG, mats.plain(0xf2e4c4, 0.45, 0, { vertexColors: false, emissive: 0xff9a40, emissiveIntensity: 0.35 }), candles.length);
  dishes.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  wax.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  dishes.receiveShadow = true;
  dishes.frustumCulled = wax.frustumCulled = false;
  group.add(dishes, wax);
  candles.forEach((c, i) => {
    flames.add(c.p.clone().add(new THREE.Vector3(0, 0.058, 0)), 0.7);
    if (i % 3 === 0) halos.add(c.p.clone().add(new THREE.Vector3(0, 0.12, 0)), [1.0, 0.55, 0.22], 0.16, 0.7);
  });

  // --- Marigold petals on the water, drifting in slow eddies. -------------------------------------------------
  const N = 420;
  const petals: { home: THREE.Vector3; a: number; rad: number; w: number; spin: number }[] = [];
  for (let i = 0; i < N; i++) {
    // petals gather where the candles are, and in long drifts along the margins
    const near = r() < 0.55 ? candles[Math.floor(r() * candles.length)].p.clone().add(new THREE.Vector3((r() - 0.5) * 1.2, 0, (r() - 0.5) * 0.7)) : freeWater(r);
    petals.push({ home: near, a: r() * Math.PI * 2, rad: 0.05 + r() * 0.35, w: (r() < 0.5 ? -1 : 1) * (0.03 + r() * 0.06), spin: r() * 6 });
  }
  const petalG = new THREE.CircleGeometry(0.03, 6).scale(1, 0.62, 1).rotateX(-Math.PI / 2);
  const petalM = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, side: THREE.DoubleSide });
  const petalMesh = new THREE.InstancedMesh(petalG, petalM, N);
  petalMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  for (let i = 0; i < N; i++) petalMesh.setColorAt(i, new THREE.Color().setHSL(r() < 0.85 ? 0.065 + r() * 0.05 : 0.95, 0.95, 0.42 + r() * 0.1));
  petalMesh.frustumCulled = false;
  petalMesh.receiveShadow = true;
  group.add(petalMesh);

  // --- Water hyacinth along the banks: glossy round leaves, a few lilac spikes. ------------------------------
  {
    const leaves = new Batch();
    const flowers = new Batch();
    for (let k = 0; k < 16; k++) {
      const north = r() < 0.4;
      let x = -HALF + 0.6 + r() * (HALF * 2 - 1.2);
      if (north && x > LANDING.x0 - 0.6) x = BRIDGE_X + 1.6 + r() * 2.5;
      if (Math.abs(x - BRIDGE_X) < 1.1) x += 2.2;
      const z = north ? edgeN(x) + 0.32 + r() * 0.15 : edgeS(x) - 0.32 - r() * 0.12;
      const n = 6 + Math.floor(r() * 8);
      for (let i = 0; i < n; i++) {
        const a = r() * Math.PI * 2;
        const rad = r() * 0.28;
        const lx = x + Math.cos(a) * rad * 1.6;
        const lz = z + Math.sin(a) * rad;
        leaves.add(new THREE.SphereGeometry(0.07, 10, 6).scale(1, 0.32, 1.1), M(lx, WY + 0.02, lz, r() * 6, (r() - 0.5) * 0.4, (r() - 0.5) * 0.4), { color: new THREE.Color().setHSL(0.27 + r() * 0.04, 0.55, 0.2 + r() * 0.08) });
        if (r() < 0.2) {
          flowers.add(new THREE.CylinderGeometry(0.006, 0.008, 0.16, 4).translate(0, 0.08, 0), M(lx, WY + 0.02, lz), { color: 0x3a6a2a });
          for (let f = 0; f < 4; f++) flowers.add(new THREE.SphereGeometry(0.022, 6, 4), M(lx + (r() - 0.5) * 0.04, WY + 0.12 + f * 0.03, lz + (r() - 0.5) * 0.04), { color: f % 2 ? 0xa080e0 : 0x8a60d0 });
        }
      }
    }
    group.add(leaves.mesh(mats.plain(0xffffff, 0.35), true, true));
    group.add(flowers.mesh(mats.plain(0xffffff, 0.6), true, false));
  }

  // --- Fireflies: little green-gold sparks blinking over the gardens and under the willows. --------------------
  const flies = new Halos(shared, 40);
  const fly = Array.from({ length: 40 }, () => {
    const north = r() < 0.5;
    const x = -HALF + 1 + r() * (HALF * 2 - 2);
    const z = north ? edgeN(x) - 0.5 - r() * 3.5 : edgeS(x) + 0.5 + r() * 3.5;
    return { c: new THREE.Vector3(x, 0.8 + r() * 1.4, z), ph: r() * 20, sp: 0.6 + r() * 0.8, rad: 0.3 + r() * 0.5, idx: 0 };
  });
  fly.forEach((f) => (f.idx = flies.add(f.c.clone(), [0.75, 1.0, 0.3], 0, 0.16)));
  group.add(flies.mesh);

  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const one = new THREE.Vector3(1, 1, 1);
  const p = new THREE.Vector3();
  return {
    group,
    update(t) {
      candles.forEach((c, i) => {
        p.copy(c.p);
        p.y += swell(p.x, p.z, t) + Math.sin(t * 1.1 + c.k) * 0.004;
        e.set(Math.sin(t * 0.9 + c.k) * 0.06, c.k, Math.cos(t * 0.7 + c.k) * 0.06);
        q.setFromEuler(e);
        m4.compose(p, q, one);
        dishes.setMatrixAt(i, m4);
        wax.setMatrixAt(i, m4);
      });
      dishes.instanceMatrix.needsUpdate = true;
      wax.instanceMatrix.needsUpdate = true;
      petals.forEach((pt, i) => {
        const a = pt.a + t * pt.w;
        p.set(pt.home.x + Math.cos(a) * pt.rad * 1.6, 0, pt.home.z + Math.sin(a) * pt.rad);
        p.y = WY + 0.006 + swell(p.x, p.z, t) + Math.sin(t * 1.3 + i) * 0.002;
        e.set(Math.sin(t + i) * 0.1, pt.spin + t * pt.w * 2, 0);
        q.setFromEuler(e);
        m4.compose(p, q, one);
        petalMesh.setMatrixAt(i, m4);
      });
      petalMesh.instanceMatrix.needsUpdate = true;
      for (const f of fly) {
        const tt = t * 0.35 * f.sp + f.ph;
        p.set(f.c.x + Math.sin(tt) * f.rad + Math.sin(tt * 2.3) * 0.15, f.c.y + Math.sin(tt * 1.7) * 0.25, f.c.z + Math.cos(tt * 0.8) * f.rad);
        const blink = Math.pow(Math.max(0, Math.sin(t * 1.3 * f.sp + f.ph * 3)), 10);
        flies.set(f.idx, p, 0.04 + blink * 0.75);
      }
      flies.update(t);
    },
  };
}
