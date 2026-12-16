import { THREE, B, Batch, Halos, M, Smoke, catenary, flame, rng, sitThighs, tubeAlong, type FxLights, type Materials, type Rig, type SharedUniforms, type Townsfolk } from '../../common';
import { BRIDGE_X, HALF, WY, edgeN, edgeS, ground } from './layout';
import { reach } from '../../world/people';
import { PADDLES, type CanalWater } from './water';

/**
 * The canal's small life: lily pads and their flowers in the quiet margins, ducks paddling with little wakes,
 * strings of coloured bulbs across the water, and the food seller's canoe tied up by the bridge with its brazier
 * glowing and a customer waiting on the bank.
 */
export interface Life {
  group: THREE.Group;
  pickables: THREE.Object3D[];
  /** Things lying on the water: left out of the mirror pass (they would only mirror into themselves). */
  noMirror: THREE.Object3D[];
  update(t: number, dt: number): void;
}

/** The water's slow swell (the same as the surface's vertex shader), so floating things ride it. */
export function swell(x: number, z: number, t: number): number {
  return Math.sin(x * 0.7 + t * 0.8) * 0.012 + Math.sin(z * 0.9 - t * 0.6) * 0.01;
}

/** Floats an instanced material on the swell in its vertex shader (each instance by its own origin). */
function floating(m: THREE.MeshStandardMaterial, shared: SharedUniforms, key: string): THREE.MeshStandardMaterial {
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = shared.uTime;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
  {
#ifdef USE_INSTANCING
    vec4 ip = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
#else
    vec4 ip = modelMatrix * vec4(0.0, 0.0, 0.0, 1.0);
#endif
    transformed.y += sin(ip.x * 0.7 + uTime * 0.8) * 0.012 + sin(ip.z * 0.9 - uTime * 0.6) * 0.01;
  }`,
    );
  };
  m.customProgramCacheKey = () => `canal-float-${key}`;
  return m;
}

/** Emissive bulbs, each glowing in its own vertex colour. */
function bulbMaterial(intensity: number): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0xffffff, emissiveIntensity: intensity, roughness: 0.35, vertexColors: true });
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance *= vColor.rgb;');
  };
  m.customProgramCacheKey = () => 'canal-bulbs';
  return m;
}

/** A duck, facing +x, its waterline at y = 0: drake (green head, white collar, chestnut breast) or brown hen. */
function duckGeometry(drake: boolean): THREE.BufferGeometry {
  const b = new Batch();
  const body = drake ? 0xa8a49a : 0x8a6a48;
  b.add(new THREE.SphereGeometry(1, 12, 7), M(0, 0.04, 0, 0, 0, 0.12, 0.2, 0.095, 0.11), { color: body });
  b.add(new THREE.SphereGeometry(1, 9, 6), M(0.1, 0.065, 0, 0, 0, 0, 0.11, 0.085, 0.1), { color: drake ? 0x6a3420 : 0x7a5a3a });
  for (const s of [-1, 1]) b.add(new THREE.SphereGeometry(1, 8, 4), M(-0.03, 0.085, s * 0.065, s * 0.1, 0, 0.1, 0.15, 0.045, 0.05), { color: drake ? 0x7a7466 : 0x6a4e34 });
  b.add(new THREE.ConeGeometry(0.05, 0.12, 8).rotateZ(Math.PI / 2 + 0.5), M(-0.21, 0.09, 0), { color: drake ? 0x1a1a1e : 0x5a4028 });
  if (drake) b.add(new THREE.TorusGeometry(0.036, 0.008, 5, 12).rotateX(Math.PI / 2), M(0.165, 0.135, 0, 0, 0, -0.35), { color: 0xf0f0ea });
  b.add(new THREE.CylinderGeometry(0.03, 0.04, 0.11, 10), M(0.165, 0.17, 0, 0, 0, -0.3), { color: drake ? 0x1a5a32 : 0x7a5a3a });
  b.add(new THREE.SphereGeometry(1, 10, 7), M(0.19, 0.235, 0, 0, 0, 0, 0.06, 0.05, 0.045), { color: drake ? 0x16603a : 0x7a5838 });
  b.add(new THREE.SphereGeometry(1, 6, 4), M(0.255, 0.222, 0, 0, 0, -0.15, 0.05, 0.014, 0.024), { color: drake ? 0xd8b020 : 0xc07a30 });
  for (const s of [-1, 1]) b.add(new THREE.OctahedronGeometry(0.008, 0), M(0.215, 0.248, s * 0.036), { color: 0x0a0a0a });
  return b.mesh(new THREE.MeshBasicMaterial()).geometry;
}

export function buildLife(mats: Materials, shared: SharedUniforms, fx: FxLights, rig: Rig, halos: Halos, water: CanalWater, folk: Townsfolk, willows: THREE.Vector3[]): Life {
  const group = new THREE.Group();
  const pickables: THREE.Object3D[] = [];
  const noMirror: THREE.Object3D[] = [];
  const anims: ((t: number, dt: number) => void)[] = [];
  const r = rng(6262);

  // --- Lily pads in the quiet water: under the bridge, west of it, and in the margins out of the boats' lanes. --
  {
    const spots: [number, number][] = [];
    const tryAt = (x: number, z: number) => {
      if (x < -HALF + 0.25 || x > HALF - 0.25) return;
      if (z < edgeN(x) + 0.15 || z > edgeS(x) - 0.12) return;
      // keep clear of the food canoe's berth
      if (x < -7.1 && z < -1.85) return;
      spots.push([x, z]);
    };
    const clusters: [number, number, number, number][] = [];
    for (let k = 0; k < 7; k++) clusters.push([-9.5 + r() * 2.2, -1.6 + r() * 4.8, 0.35 + r() * 0.3, 10 + Math.floor(r() * 8)]);
    for (let k = 0; k < 12; k++) {
      let x = -9.4 + r() * 18.8;
      if (Math.abs(x - BRIDGE_X) < 1.0) x += 2.0;
      clusters.push([x, 3.12 + r() * 0.25, 0.22 + r() * 0.18, 6 + Math.floor(r() * 8)]);
    }
    for (let k = 0; k < 3; k++) clusters.push([-5.2 + r() * 1.0, -2.7 + r() * 0.2, 0.2, 5 + Math.floor(r() * 4)]);
    for (const [cx, cz, rad, n] of clusters)
      for (let i = 0; i < n; i++) {
        const a = r() * Math.PI * 2;
        const d = Math.sqrt(r()) * rad;
        tryAt(cx + Math.cos(a) * d * 1.8, cz + Math.sin(a) * d);
      }
    // A pad: a slightly cupped disc with the notch to its stem, and a vein pattern raised a hair.
    const pad = new THREE.CircleGeometry(0.11, 16, 0.18, Math.PI * 2 - 0.36).rotateX(-Math.PI / 2);
    {
      const p = pad.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i);
        const z = p.getZ(i);
        const rr = Math.hypot(x, z) / 0.11;
        p.setY(i, 0.012 + rr * rr * 0.008);
      }
      pad.computeVertexNormals();
    }
    const padMat = floating(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.38, envMapIntensity: 1.1 }), shared, 'pad');
    const pads = new THREE.InstancedMesh(pad, padMat, spots.length);
    const col = new THREE.Color();
    spots.forEach(([x, z], i) => {
      const s = 0.65 + r() * 0.7;
      pads.setMatrixAt(i, M(x, WY, z, r() * Math.PI * 2, 0, 0, s, 1, s));
      col.setHSL(0.24 + r() * 0.08, 0.5 + r() * 0.2, 0.13 + r() * 0.08);
      if (r() < 0.12) col.setHSL(0.08 + r() * 0.04, 0.5, 0.2);
      pads.setColorAt(i, col);
    });
    pads.receiveShadow = true;
    pads.castShadow = false;
    group.add(pads);
    noMirror.push(pads);
    // Water lilies on some: a cup of pointed petals with a gold heart.
    const lily = new Batch();
    const petal = new THREE.OctahedronGeometry(1, 0);
    for (let ring = 0; ring < 2; ring++)
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2 + ring * 0.5;
        lily.add(petal, M(Math.cos(a) * (0.03 - ring * 0.008), 0.025 + ring * 0.008, Math.sin(a) * (0.03 - ring * 0.008), -a, 0, 0.9 - ring * 0.4, 0.035, 0.008, 0.014), { color: 0xffffff });
      }
    lily.add(new THREE.IcosahedronGeometry(0.012, 0), M(0, 0.035, 0), { color: 0xffc020 });
    const lg = lily.mesh(new THREE.MeshBasicMaterial()).geometry;
    const blooms = spots.filter(() => r() < 0.14);
    const lilies = new THREE.InstancedMesh(lg, floating(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }), shared, 'lily'), blooms.length);
    blooms.forEach(([x, z], i) => {
      lilies.setMatrixAt(i, M(x + 0.02, WY + 0.01, z, r() * 6, 0, 0, 1.1 + r() * 0.5));
      lilies.setColorAt(i, col.setHSL(r() < 0.6 ? 0.0 : 0.93, r() < 0.6 ? 0 : 0.6, r() < 0.6 ? 0.95 : 0.8));
    });
    group.add(lilies);
    noMirror.push(lilies);
  }

  // --- Ducks: a few pairs and a little party, paddling round in slow loops. -----------------------------------
  {
    interface Duck {
      cx: number;
      cz: number;
      rx: number;
      rz: number;
      period: number;
      ph: number;
      mesh: THREE.InstancedMesh;
      i: number;
      slot: number;
    }
    const drakes = new THREE.InstancedMesh(duckGeometry(true), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }), 4);
    const hens = new THREE.InstancedMesh(duckGeometry(false), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 }), 4);
    const ducks: Duck[] = [];
    let nd = 0;
    let nh = 0;
    const add = (drake: boolean, cx: number, cz: number, rx: number, rz: number, period: number, ph: number) => {
      const mesh = drake ? drakes : hens;
      ducks.push({ cx, cz, rx, rz, period, ph, mesh, i: drake ? nd++ : nh++, slot: ducks.length });
    };
    // a little party west of the bridge, one behind another
    add(false, -8.5, 0.7, 0.55, 1.1, 46, 0);
    add(true, -8.5, 0.7, 0.55, 1.1, 46, -0.42);
    add(false, -8.5, 0.7, 0.55, 1.1, 46, -0.8);
    // a pair working along the south bank
    add(true, 1.5, 3.17, 3.2, 0.1, 120, 0.4);
    add(false, 1.5, 3.17, 3.2, 0.1, 120, 0.25);
    // and a pair in the far east corner
    add(true, 9.3, 0.4, 0.22, 0.55, 28, 1.0);
    add(false, 9.3, 0.4, 0.22, 0.55, 28, 2.6);
    for (const m of [drakes, hens]) {
      m.count = m === drakes ? nd : nh;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.castShadow = true;
      m.receiveShadow = true;
      m.frustumCulled = false;
      group.add(m);
    }
    const p = new THREE.Vector3();
    anims.push((t) => {
      for (const d of ducks) {
        const w = (Math.PI * 2) / d.period;
        // they paddle in spurts: a little faster, then drifting
        const a = w * t + d.ph + Math.sin(t * 0.7 + d.slot) * 0.04;
        const x = d.cx + Math.sin(a) * d.rx;
        const z = d.cz + Math.cos(a) * d.rz;
        const dx = Math.cos(a) * d.rx;
        const dz = -Math.sin(a) * d.rz;
        const sp = Math.hypot(dx, dz);
        const yaw = Math.atan2(-dz, dx);
        p.set(x, WY + swell(x, z, t) - 0.005, z);
        d.mesh.setMatrixAt(d.i, M(p.x, p.y, p.z, yaw, Math.sin(t * 1.3 + d.slot) * 0.04, Math.sin(t * 2.1 + d.slot * 2) * 0.05, 1));
        if (d.slot < PADDLES && sp > 1e-4) water.paddles[d.slot].set(x + (dx / sp) * 0.22, z + (dz / sp) * 0.22, (dx / sp) * 0.8, (dz / sp) * 0.8);
      }
      drakes.instanceMatrix.needsUpdate = true;
      hens.instanceMatrix.needsUpdate = true;
    });
  }

  // --- Strings of coloured bulbs across the canal, from the north willows to posts on the south bank. ---------
  {
    const wire = new Batch();
    const bulbs = new Batch();
    const sparkles = new Halos(shared, 28);
    const BULB = [0xff3a3a, 0x3aff6a, 0xffb43a, 0x4a8aff, 0xff5ad8, 0xffe08a];
    const ball = new THREE.SphereGeometry(0.032, 7, 4);
    let bi = 0;
    let nSpark = 0;
    const string = (a: THREE.Vector3, b: THREE.Vector3, sag: number, spacing = 0.34) => {
      const pts = catenary(a, b, sag, 30);
      wire.add(tubeAlong(pts, 0.006, 3), null, { color: 0x1a1a1a });
      const n = Math.floor(a.distanceTo(b) / spacing);
      for (let i = 1; i < n; i++) {
        const tt = i / n;
        const q = a.clone().lerp(b, tt);
        q.y -= sag * 4 * tt * (1 - tt) + 0.06;
        const c = BULB[bi % BULB.length];
        bulbs.add(ball, M(q.x, q.y, q.z), { color: c });
        if (bi % 4 === 1 && nSpark < 28) {
          nSpark++;
          const cc = new THREE.Color(c);
          const k = bi * 1.37;
          sparkles.add(q.clone(), [cc.r * 0.7 + 0.3, cc.g * 0.7 + 0.3, cc.b * 0.7 + 0.3], 0.22, 0.55, (tm) => 0.75 + 0.25 * Math.sin(tm * 2.3 + k) * Math.sin(tm * 0.9 + k * 2));
        }
        bi++;
      }
    };
    const pole = (x: number, z: number, h: number) => {
      const y = ground(x, z) - 0.05;
      wire.add(new THREE.CylinderGeometry(0.035, 0.05, h, 7).translate(0, h / 2, 0), M(x, y, z, 0, (r() - 0.5) * 0.04, (r() - 0.5) * 0.04), { color: 0x6a5a40 });
      wire.add(new THREE.CylinderGeometry(0.05, 0.05, 0.05, 7), M(x, y + h, z), { color: 0x3a3028 });
      return new THREE.Vector3(x, y + h - 0.05, z);
    };
    const north = willows.filter((w) => w.z < 0 && w.x > 1 && w.x < 8).sort((a, b) => a.x - b.x);
    const sA = pole(0.9, edgeS(0.9) + 0.4, 3.3);
    const sB = pole(4.6, edgeS(4.6) + 0.4, 3.4);
    const sC = pole(8.2, edgeS(8.2) + 0.4, 3.3);
    const top = (w: THREE.Vector3, h: number) => new THREE.Vector3(w.x + 0.05, w.y + h, w.z + 0.12);
    if (north.length >= 3) {
      string(top(north[0], 3.6), sA, 0.55);
      string(top(north[1], 3.7), sB, 0.6);
      string(top(north[2], 3.6), sC, 0.55);
      string(top(north[0], 3.4), top(north[1], 3.4), 0.35);
      string(top(north[1], 3.45), top(north[2], 3.4), 0.35);
    }
    string(sA, sB, 0.4);
    string(sB, sC, 0.4);
    const wm = wire.mesh(mats.plain(0xffffff, 0.7), true, true);
    group.add(wm);
    pickables.push(wm);
    group.add(bulbs.mesh(bulbMaterial(4.0), false, false));
    group.add(sparkles.mesh);
    anims.push((t) => sparkles.update(t));
  }

  // --- The food seller's canoe, tied up west of the bridge: a brazier of coals under a griddle, pots, steam. -------
  {
    const canoe = new THREE.Group();
    group.add(canoe);
    const home = new THREE.Vector3(-8.45, WY + 0.02, edgeN(-8.45) + 0.66);
    // A dugout: the lower half of a long spindle, open at the top, its gunwale 0.22 above the water.
    const hull = new THREE.LatheGeometry(
      [
        [0.0, -1.25],
        [0.16, -1.05],
        [0.27, -0.6],
        [0.3, 0.0],
        [0.27, 0.6],
        [0.16, 1.05],
        [0.0, 1.25],
      ].map(([u, v]) => new THREE.Vector2(u, v)),
      14,
      Math.PI,
      Math.PI,
    );
    hull.rotateZ(Math.PI / 2);
    hull.translate(0, 0.22, 0);
    const wood = new Batch();
    const clay = new Batch();
    const glow = new Batch();
    const iron = clay;
    const cloth = clay;
    wood.add(hull, null, { color: 0x5a4632 });
    // gunwale rails painted red, floorboards, thwarts and the cook's box seat
    for (const sz of [-1, 1]) {
      const pts: THREE.Vector3[] = [];
      for (let k = 0; k <= 16; k++) {
        const x = -1.2 + (k / 16) * 2.4;
        const rr = 0.3 * Math.sqrt(Math.max(0, 1 - Math.pow(x / 1.25, 2))) * (1 - 0.15 * Math.pow(x / 1.25, 2));
        pts.push(new THREE.Vector3(x, 0.225, sz * rr));
      }
      wood.add(tubeAlong(pts, 0.018, 4), null, { color: 0xc8402a });
    }
    wood.add(new THREE.BoxGeometry(1.3, 0.02, 0.3), M(0, 0.05, 0), { color: 0x7a6044, uv: 2 });
    wood.add(new THREE.BoxGeometry(0.2, 0.03, 0.56), M(-0.86, 0.235, 0), { color: 0x2a6a9a, uv: 2 });
    wood.add(new THREE.BoxGeometry(0.26, 0.22, 0.3), M(-0.88, 0.36, 0), { color: 0x6a5038, uv: 2 });
    wood.add(new THREE.BoxGeometry(0.5, 0.03, 0.56), M(0.58, 0.235, 0), { color: 0x2a6a9a, uv: 2 });
    // the brazier: a clay drum on the floorboards, coals glowing, a griddle with tortillas
    const bx = -0.12;
    clay.add(new THREE.CylinderGeometry(0.17, 0.13, 0.3, 16, 1, true).translate(0, 0.15, 0), M(bx, 0.06, 0), { color: 0x9a4a28 });
    clay.add(new THREE.TorusGeometry(0.17, 0.018, 6, 16).rotateX(Math.PI / 2), M(bx, 0.36, 0), { color: 0x8a4022 });
    for (let k = 0; k < 12; k++) glow.add(new THREE.IcosahedronGeometry(0.028 + r() * 0.018, 0), M(bx + (r() - 0.5) * 0.2, 0.31 + r() * 0.03, (r() - 0.5) * 0.2, r() * 6, r() * 6), { color: r() < 0.5 ? 0xff5a10 : 0xffa030 });
    iron.add(new THREE.CylinderGeometry(0.21, 0.21, 0.014, 20), M(bx, 0.39, 0), { color: 0x1c1d1f });
    for (let k = 0; k < 3; k++) cloth.add(new THREE.CylinderGeometry(0.07, 0.07, 0.01, 14), M(bx + Math.cos(k * 2.1) * 0.09, 0.402 + k * 0.004, Math.sin(k * 2.1) * 0.09), { color: 0xe8d8a8 });
    // on the shelf: a bean pot, a pot of stew steaming, and a cloth-covered basket of tortillas at the bow
    const pot = (x: number, z: number, s: number, c: number) =>
      clay.add(new THREE.LatheGeometry([[0, 0], [0.1, 0.01], [0.15, 0.09], [0.13, 0.17], [0.09, 0.21], [0.1, 0.24], [0, 0.22]].map(([u, v]) => new THREE.Vector2(u * s, v * s)), 14), M(x, 0.25, z), { color: c });
    pot(0.5, 0.1, 0.95, 0x8a4a2a);
    pot(0.62, -0.13, 0.8, 0x9a5a32);
    glow.add(new THREE.CircleGeometry(0.085, 14).rotateX(-Math.PI / 2), M(0.5, 0.25 + 0.24 * 0.95 - 0.012, 0.1), { color: 0x5a2a10 });
    clay.add(new THREE.CylinderGeometry(0.13, 0.1, 0.1, 14, 1, true).translate(0, 0.05, 0), M(0.95, 0.2, 0), { color: 0xb08a50 });
    cloth.add(new THREE.SphereGeometry(0.13, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.45, 1), M(0.95, 0.29, 0), { color: 0xe0485a });
    // a little striped awning on four sticks over the brazier
    for (const [sx, sz] of [
      [-0.28, -0.25],
      [-0.28, 0.25],
      [0.42, -0.25],
      [0.42, 0.25],
    ] as const)
      wood.add(new THREE.CylinderGeometry(0.014, 0.014, 1.24, 5).translate(0, 0.62, 0), M(sx, 0.22, sz), { color: 0x6a5038 });
    for (let k = 0; k < 6; k++) cloth.add(new THREE.BoxGeometry(0.82, 0.012, 0.1), M(0.07, 1.47 + (k === 2 || k === 3 ? 0.02 : k === 1 || k === 4 ? 0.01 : 0), -0.25 + k * 0.1), { color: k % 2 ? 0xffffff : 0x2a9a5a });
    for (let k = 0; k < 9; k++) cloth.add(new THREE.ConeGeometry(0.03, 0.06, 4).rotateX(Math.PI), M(-0.31 + k * 0.095, 1.43, -0.3), { color: k % 2 ? 0xffffff : 0x2a9a5a });
    const outer = wood.mesh(mats.surface('planks', 0xffffff, { roughness: 0.8, side: THREE.DoubleSide }), true, true);
    canoe.add(outer);
    pickables.push(outer);
    canoe.add(clay.mesh(mats.plain(0xffffff, 0.8), true, true));
    canoe.add(glow.mesh(mats.glow(0xff6a20, 2.6), false, false));
    const light = new THREE.PointLight(0xff7a30, 1.4, 0, 2);
    light.position.set(bx, 0.5, 0);
    canoe.add(light);
    rig.add(light, 0.9, flame(5.5));
    const hi = halos.add(new THREE.Vector3(), [1.0, 0.45, 0.15], 0.3, 0.9, flame(5.5));
    const smoke = new Smoke(shared, fx, 40, new THREE.Vector3(0.12, 0, 0.06));
    const steamAt = new THREE.Vector3();
    smoke.add({ at: () => canoe.localToWorld(steamAt.set(bx, 0.45, 0)), rate: 3, size: 0.1, life: 3.2, alpha: 0.22, color: [0.95, 0.92, 0.9], rise: 0.35, grow: 3 });
    group.add(smoke.mesh);
    // The cook, on the box at the stern, fanning the coals and turning tortillas.
    const cook = folk.figure({ jacket: 0, trousers: 0, dress: 0x6a2a7a, ruffle: 0xffd23a, hat: 'rebozo', hatColor: 0x1a5a8a, sugar: 0xff8a1e, scale: 0.92 }, 0, 0, 0, 0);
    canoe.add(cook.mesh);
    cook.mesh.position.set(-0.9, 0.48 - 0.86 * 0.92, 0);
    cook.mesh.rotation.y = Math.PI / 2;
    const fan = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.18, 0.01), mats.plain(0xc8a868, 0.9, 0, { vertexColors: false }));
    fan.position.set(0, -0.26, 0.04);
    fan.castShadow = true;
    folk.attach(cook.bones[B.foreR], fan);
    // A customer on the bank, bowl in hand.
    const cx = -8.05;
    const cz = edgeN(cx) - 0.32;
    const cust = folk.figure({ jacket: 0x5a3a2a, trousers: 0x2a2a30, shirt: 0xe8e0d0, hat: 'straw', hatColor: 0xc8b078, band: 0x2a1a10 }, cx, ground(cx, cz) - 0.01, cz, 0.25);
    const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), mats.plain(0xb0603a, 0.6, 0, { vertexColors: false, side: THREE.DoubleSide }));
    bowl.position.set(0, -0.27, 0.04);
    folk.attach(cust.bones[B.foreL], bowl);
    const tmpV = new THREE.Vector3();
    const inCook = (x: number, y: number, z: number) => cook.mesh.worldToLocal(canoe.localToWorld(tmpV.set(x, y, z))).clone();
    anims.push((t, dt) => {
      canoe.position.set(home.x, home.y + swell(home.x, home.z, t) + Math.sin(t * 0.9) * 0.008, home.z);
      canoe.rotation.set(Math.sin(t * 0.6) * 0.01, 0.05 + Math.sin(t * 0.13) * 0.03, Math.sin(t * 0.8) * 0.02);
      canoe.updateMatrixWorld(true);
      halos.set(hi, canoe.localToWorld(steamAt.set(bx, 0.42, 0)));
      smoke.update(t, dt);
      {
        const b = cook.bones;
        cook.rest();
        sitThighs(b);
        const fanning = Math.sin(t * 7.0);
        b[B.spine].rotation.x = 0.34;
        b[B.chest].rotation.x = 0.1;
        b[B.head].rotation.set(0.3, Math.sin(t * 0.21) * 0.3, 0);
        cook.mesh.updateMatrixWorld(true);
        // the right hand fans the coals from the side; the left reaches to the griddle's edge to turn a tortilla
        reach(cook, 'R', inCook(bx - 0.26, 0.36 + fanning * 0.03, -0.2), { elbow: new THREE.Vector3(-1, -0.4, -0.3), roll: -0.3 + fanning * 0.25 });
        const turn = Math.max(0, Math.sin(t * 0.6));
        reach(cook, 'L', inCook(bx - 0.14 + turn * 0.06, 0.43 + turn * 0.04, 0.08), { elbow: new THREE.Vector3(1, -0.6, -0.3), roll: 0.2 + turn * 0.5 });
      }
      {
        const b = cust.bones;
        cust.rest();
        b[B.armL].rotation.set(-0.55, 0, 0.1);
        b[B.foreL].rotation.set(-1.2, 0, -0.35);
        const eat = Math.pow(Math.max(0, Math.sin(t * 0.9)), 4);
        b[B.armR].rotation.set(-0.5 - eat * 0.4, 0, -0.1);
        b[B.foreR].rotation.set(-1.0 - eat * 1.0, 0, 0.35);
        b[B.head].rotation.x = 0.25 - eat * 0.2;
        b[B.head].rotation.y = Math.sin(t * 0.17) * 0.3;
      }
    });
  }

  return {
    group,
    pickables,
    noMirror,
    update(t, dt) {
      for (const a of anims) a(t, dt);
    },
  };
}
