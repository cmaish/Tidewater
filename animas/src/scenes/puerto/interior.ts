import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { Batch, M, boxUp, lathe } from '../../kit';
import type { Materials } from '../../materials';
import type { SharedUniforms } from '../../pipeline';
import { rng } from '../../textures';
import { CANTINA } from '../../world/buildings';
import { Flames } from '../../world/fiesta';
import { FACADE_Z, SIDEWALK_Y } from '../../world/layout';
import { atlasUV, type SignAtlas } from './art';

/**
 * What you see of the bar through its windows and open door: a back bar of shelves crowded with bottles that
 * catch the light, brass taps and a till, a clock, candles on the tables, a glowing jukebox in the corner and
 * ceiling fans turning slowly over it all.
 */
export interface Interior {
  group: THREE.Group;
  update(t: number, dt: number): void;
}

export function buildInterior(mats: Materials, shared: SharedUniforms, atlas: SignAtlas, signs: Batch): Interior {
  const group = new THREE.Group();
  const r = rng(2024);
  const Y0 = SIDEWALK_Y;
  const C = CANTINA;
  const backZ = C.zBack + C.wall;
  const wood = new Batch();
  const glass = new Batch();
  const brass = new Batch();
  const glow = new Batch();
  const wax = new Batch();
  const flames = new Flames(shared);

  // --- The back bar ---------------------------------------------------------------------------------------------
  const bx0 = -1.55;
  const bx1 = 3.55;
  const bw = bx1 - bx0;
  const bcx = (bx0 + bx1) / 2;
  wood.add(boxUp(bw, 0.95, 0.42), M(bcx, Y0, backZ + 0.21), { uv: 2, color: 0x4a2814 });
  wood.add(boxUp(bw + 0.08, 0.04, 0.48), M(bcx, Y0 + 0.95, backZ + 0.24), { uv: 2, color: 0x2a1408 });
  // cupboard doors
  for (let x = bx0 + 0.32; x < bx1; x += 0.64) wood.add(new THREE.BoxGeometry(0.56, 0.7, 0.02), M(x, Y0 + 0.47, backZ + 0.43), { uv: 2, color: 0x5a3218 });
  // Shelves on brass brackets, and the uprights framing them.
  const shelfY = [Y0 + 1.38, Y0 + 1.76, Y0 + 2.14];
  for (const y of shelfY) {
    glass.add(boxUp(bw, 0.018, 0.24), M(bcx, y, backZ + 0.13), { color: 0x8aa0a0 });
    for (let x = bx0 + 0.2; x < bx1; x += 1.2) brass.add(new THREE.BoxGeometry(0.02, 0.06, 0.2), M(x, y - 0.03, backZ + 0.11));
  }
  for (const x of [bx0 - 0.05, bcx, bx1 + 0.05]) wood.add(boxUp(0.1, 1.45, 0.26), M(x, Y0 + 0.99, backZ + 0.13), { uv: 2, color: 0x3a1e0e });
  wood.add(boxUp(bw + 0.3, 0.16, 0.3), M(bcx, Y0 + 2.44, backZ + 0.15), { uv: 2, color: 0x3a1e0e });
  // Bottles: a few shapes, many colours, crowded and uneven.
  const shapes: [number, number][][] = [
    // wine
    [[0, 0], [0.035, 0], [0.036, 0.17], [0.03, 0.2], [0.012, 0.23], [0.011, 0.29], [0, 0.29]],
    // squat spirits
    [[0, 0], [0.045, 0], [0.046, 0.13], [0.03, 0.16], [0.013, 0.17], [0.013, 0.21], [0, 0.21]],
    // tall and thin
    [[0, 0], [0.028, 0], [0.028, 0.22], [0.011, 0.26], [0.01, 0.33], [0, 0.33]],
    // a round flask
    [[0, 0], [0.025, 0], [0.05, 0.06], [0.045, 0.12], [0.012, 0.16], [0.012, 0.2], [0, 0.2]],
  ];
  const geos = shapes.map((s) => lathe(s, 10));
  const tints = [0x2a5a2a, 0x6a3a12, 0xc8b070, 0x3a1a10, 0x2a4a6a, 0xd8d8d0, 0x8a1a1a, 0xa08a2a];
  const bottle = (x: number, y: number, z: number) => {
    const g = geos[Math.floor(r() * geos.length)];
    glass.add(g, M(x, y, z, r() * 6, 0, 0, 0.9 + r() * 0.25), { color: tints[Math.floor(r() * tints.length)] });
  };
  for (const y of shelfY) for (let x = bx0 + 0.08; x < bx1 - 0.05; x += 0.075 + r() * 0.06) if (r() > 0.12) bottle(x, y + 0.018, backZ + 0.1 + (r() - 0.5) * 0.08);
  for (let x = bx0 + 0.1; x < bx1; x += 0.12 + r() * 0.25) bottle(x, Y0 + 0.99, backZ + 0.2 + (r() - 0.5) * 0.1);
  // The clock over the shelves, and a string of little bulbs along the cornice.
  {
    const g = new THREE.CircleGeometry(0.22, 24);
    const uv = g.attributes.uv as THREE.BufferAttribute;
    const reg = atlas.regions.clock;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, reg[0] + uv.getX(i) * (reg[2] - reg[0]), reg[1] + uv.getY(i) * (reg[3] - reg[1]));
    signs.add(g, M(bcx, Y0 + 2.86, backZ + 0.02));
    brass.add(new THREE.TorusGeometry(0.23, 0.025, 6, 28), M(bcx, Y0 + 2.86, backZ + 0.03));
  }
  for (let x = bx0 - 0.1; x <= bx1 + 0.1; x += 0.2) glow.add(new THREE.SphereGeometry(0.022, 6, 4), M(x, Y0 + 2.62 + Math.sin(x * 2.3) * 0.015, backZ + 0.32), { color: [0xffb060, 0xff5080, 0x60d0ff, 0xffd080][Math.floor(r() * 4)] });
  // Pictures on the side walls.
  signs.add(atlasUV(new THREE.PlaneGeometry(0.75, 0.56), atlas.regions.seascape), M(C.x0 + C.wall + 0.012, Y0 + 2.4, -7.4, Math.PI / 2));
  signs.add(atlasUV(new THREE.PlaneGeometry(0.6, 0.45), atlas.regions.seascape), M(C.x1 - C.wall - 0.012, Y0 + 2.3, -8.4, -Math.PI / 2));

  // --- The counter: taps, a till, glasses and a brass foot rail -----------------------------------------------------
  const cz = -8.1;
  const top = Y0 + 1.11;
  for (const x of [0.15, 0.5, 0.85]) {
    brass.add(new THREE.CylinderGeometry(0.03, 0.04, 0.34, 10), M(x, top + 0.17, cz - 0.12));
    brass.add(new THREE.CylinderGeometry(0.012, 0.012, 0.1, 6).rotateX(Math.PI / 2), M(x, top + 0.3, cz - 0.07));
    wood.add(new THREE.CylinderGeometry(0.014, 0.012, 0.12, 6), M(x, top + 0.4, cz - 0.12), { color: 0x101010 });
  }
  brass.add(new THREE.BoxGeometry(1.1, 0.05, 0.25), M(0.5, top + 0.025, cz - 0.12));
  // the till
  brass.add(new RoundedBoxGeometry(0.42, 0.26, 0.36, 2, 0.03), M(2.9, top + 0.13, cz - 0.05));
  brass.add(new THREE.BoxGeometry(0.38, 0.14, 0.05), M(2.9, top + 0.3, cz - 0.18, 0, -0.5));
  glow.add(new THREE.PlaneGeometry(0.2, 0.06), M(2.9, top + 0.33, cz - 0.21, Math.PI, 0.5), { color: 0xa0ffa0 });
  // glasses and a bottle or two on the counter
  for (const [x, h] of [
    [-1.1, 0.1],
    [-0.7, 0.14],
    [1.5, 0.1],
    [1.75, 0.1],
    [2.2, 0.16],
  ] as const)
    glass.add(new THREE.CylinderGeometry(0.035, 0.03, h, 10), M(x, top + h / 2, cz + (r() - 0.5) * 0.2), { color: 0xc8d4d4 });
  bottle(-0.9, top, cz - 0.05);
  bottle(2.4, top, cz + 0.05);
  // foot rail on posts
  brass.add(new THREE.CylinderGeometry(0.022, 0.022, 5.3, 10).rotateZ(Math.PI / 2), M(1.0, Y0 + 0.18, cz + 0.36));
  for (let x = -1.5; x <= 3.5; x += 1.0) brass.add(new THREE.CylinderGeometry(0.015, 0.015, 0.2, 6), M(x, Y0 + 0.1, cz + 0.33, 0, 0.5));

  // --- Tables: a candle on each, and a two-top by the west window ---------------------------------------------------
  const tables: [number, number][] = [
    [-1.9, -5.8],
    [3.6, -5.9],
    [4.6, -7.0],
    [-1.05, -5.25],
  ];
  // the new one, with its chairs
  {
    const [x, z] = tables[3];
    wood.add(new THREE.CylinderGeometry(0.34, 0.34, 0.04, 16), M(x, Y0 + 0.75, z), { color: 0xd8d0c0 });
    wood.add(new THREE.CylinderGeometry(0.04, 0.12, 0.75, 8), M(x, Y0 + 0.37, z), { color: 0x222222 });
    for (const a of [0.2, 3.3]) wood.add(boxUp(0.36, 0.45, 0.36), M(x + Math.cos(a) * 0.55, Y0, z + Math.sin(a) * 0.55, a), { color: 0x5a3520 });
  }
  for (const [x, z] of tables) {
    const h = 0.12 + r() * 0.06;
    wax.add(new THREE.CylinderGeometry(0.025, 0.027, h, 8), M(x + 0.05, Y0 + 0.77 + h / 2, z), { color: 0xf0e4c8 });
    // drips down the side, and a puddle of wax on a saucer
    for (let k = 0; k < 3; k++) wax.add(new THREE.CapsuleGeometry(0.006, h * (0.2 + r() * 0.4), 2, 4), M(x + 0.05 + Math.cos(k * 2.1) * 0.026, Y0 + 0.77 + h * (0.6 + r() * 0.2), z + Math.sin(k * 2.1) * 0.026), { color: 0xf0e4c8 });
    wax.add(new THREE.CylinderGeometry(0.06, 0.05, 0.012, 12), M(x + 0.05, Y0 + 0.775, z), { color: 0x8a5a2a });
    flames.add(new THREE.Vector3(x + 0.05, Y0 + 0.77 + h + 0.004, z), 0.6);
    // a glass or two, a small vase of marigolds
    glass.add(new THREE.CylinderGeometry(0.03, 0.026, 0.1, 10), M(x - 0.12, Y0 + 0.82, z + 0.08), { color: 0xc8d4d4 });
    wood.add(new THREE.CylinderGeometry(0.03, 0.04, 0.12, 8), M(x - 0.05, Y0 + 0.83, z - 0.12), { color: 0x2a5a8a });
    for (let k = 0; k < 3; k++) wax.add(new THREE.IcosahedronGeometry(0.03, 0), M(x - 0.05 + (r() - 0.5) * 0.05, Y0 + 0.92 + r() * 0.04, z - 0.12 + (r() - 0.5) * 0.05), { color: 0xf09020 });
  }

  // --- The jukebox in the back corner, facing the street ---------------------------------------------------------
  {
    const jx = -2.42;
    const jz = backZ + 0.36;
    const jm = M(jx, Y0, jz, 0.25);
    wood.add(boxUp(0.78, 1.0, 0.5), jm, { uv: 2, color: 0x6a2a1a });
    const arch = new THREE.CylinderGeometry(0.39, 0.39, 0.5, 20, 1, false, -Math.PI / 2, Math.PI);
    arch.rotateX(Math.PI / 2);
    wood.add(arch, jm.clone().multiply(M(0, 1.0, 0)), { color: 0x6a2a1a });
    // glowing tubes up the sides and round the arch; a lit window of records; a speaker grille below
    const tube = (pts: THREE.Vector3[], col: number) => {
      const curve = new THREE.CatmullRomCurve3(pts);
      glow.add(new THREE.TubeGeometry(curve, 24, 0.022, 5, false), jm, { color: col });
    };
    const archPts = (rr: number, z: number) => Array.from({ length: 13 }, (_, i) => new THREE.Vector3(Math.cos((i / 12) * Math.PI) * rr, 1.0 + Math.sin((i / 12) * Math.PI) * rr, z));
    tube([new THREE.Vector3(0.33, 0.1, 0.26), new THREE.Vector3(0.33, 1.0, 0.26), ...archPts(0.33, 0.26), new THREE.Vector3(-0.33, 1.0, 0.26), new THREE.Vector3(-0.33, 0.1, 0.26)], 0xff7a20);
    tube(archPts(0.24, 0.255), 0xff3a8a);
    glow.add(new THREE.PlaneGeometry(0.42, 0.2), jm.clone().multiply(M(0, 1.02, 0.253)), { color: 0xffe0a0 });
    for (let k = 0; k < 5; k++) glow.add(new THREE.PlaneGeometry(0.04, 0.32), jm.clone().multiply(M(-0.16 + k * 0.08, 0.62, 0.252)), { color: k % 2 ? 0x40c0ff : 0xffb040 });
    for (let y = 0.15; y < 0.45; y += 0.05) brass.add(new THREE.BoxGeometry(0.5, 0.012, 0.02), jm.clone().multiply(M(0, y, 0.255)));
  }

  // --- A hat stand by the door, a coat on it -------------------------------------------------------------------------
  {
    const hx = C.x0 + 4.95 + 0.25;
    const hz = FACADE_Z - 0.55;
    wood.add(new THREE.CylinderGeometry(0.02, 0.025, 1.8, 6), M(hx, Y0 + 0.9, hz), { color: 0x2a1a10 });
    for (let k = 0; k < 4; k++) wood.add(new THREE.CylinderGeometry(0.012, 0.012, 0.2, 4).rotateZ(1.0), M(hx, Y0 + 1.72, hz, (k * Math.PI) / 2), { color: 0x2a1a10 });
    wood.add(new THREE.CylinderGeometry(0.15, 0.2, 0.08, 10), M(hx, Y0 + 0.04, hz), { color: 0x2a1a10 });
    // a hat on a hook, a long coat hanging
    wood.add(new THREE.CylinderGeometry(0.17, 0.17, 0.015, 14), M(hx + 0.1, Y0 + 1.78, hz, 0, 0.3), { color: 0x2a2420 });
    wood.add(new THREE.CylinderGeometry(0.09, 0.1, 0.1, 12), M(hx + 0.1, Y0 + 1.84, hz, 0, 0.3), { color: 0x2a2420 });
    wood.add(new THREE.CylinderGeometry(0.12, 0.2, 1.0, 10, 1, true), M(hx - 0.08, Y0 + 1.15, hz), { color: 0x3a4a5a });
  }

  // --- Ceiling fans: brass hubs on rods, wooden blades that turn ---------------------------------------------------
  const fanPos = [new THREE.Vector3(-0.4, C.yCornice - 0.42, -6.1), new THREE.Vector3(2.9, C.yCornice - 0.42, -6.1)];
  for (const p of fanPos) {
    brass.add(new THREE.CylinderGeometry(0.012, 0.012, 0.36, 5), M(p.x, p.y + 0.24, p.z));
    brass.add(new THREE.CylinderGeometry(0.08, 0.06, 0.1, 12), M(p.x, p.y + 0.02, p.z));
    glow.add(new THREE.SphereGeometry(0.06, 10, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), M(p.x, p.y - 0.03, p.z), { color: 0xffd0a0 });
  }
  const rotorB = new Batch();
  for (let k = 0; k < 4; k++) {
    const blade = new RoundedBoxGeometry(0.56, 0.012, 0.13, 1, 0.005);
    blade.translate(0.36, 0, 0);
    rotorB.add(blade, M(0, 0, 0, (k * Math.PI) / 2, 0.12), { color: 0x6a4a2a });
  }
  const rotors = new THREE.InstancedMesh(rotorB.geometry(), mats.surface('planks', 0xffffff, { roughness: 0.6 }), fanPos.length);
  rotors.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  rotors.castShadow = false;
  rotors.receiveShadow = true;
  rotors.frustumCulled = false;
  group.add(rotors);

  // --- Meshes -------------------------------------------------------------------------------------------------------
  // Bottle glass: glossy, tinted, and lit a little from within by the lamps behind (so it reads as glass, not paint).
  const glassMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.06, metalness: 0.1, envMapIntensity: 2.6 });
  glassMat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += vColor.rgb * 0.18;');
  };
  glassMat.customProgramCacheKey = () => 'puerto-bottles';
  const vcGlow = new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(1, 1, 1).multiplyScalar(7) });
  const list: [Batch, THREE.Material, boolean][] = [
    [wood, mats.surface('planks', 0xffffff, { roughness: 0.55 }), false],
    [glass, glassMat, false],
    [brass, mats.plain(0xc9a24a, 0.28, 1), false],
    [glow, vcGlow, false],
    [wax, mats.plain(0xffffff, 0.45, 0, { emissive: 0x401a04, emissiveIntensity: 1 }), false],
  ];
  for (const [b, m, cast] of list) {
    if (b.empty) continue;
    group.add(b.mesh(m, cast, true));
  }
  group.add(flames.build());

  const q = new THREE.Quaternion();
  const one = new THREE.Vector3(1, 1, 1);
  const m4 = new THREE.Matrix4();
  const up = new THREE.Vector3(0, 1, 0);
  return {
    group,
    update(t: number) {
      fanPos.forEach((p, i) => {
        q.setFromAxisAngle(up, t * (1.1 + i * 0.17) + i);
        rotors.setMatrixAt(i, m4.compose(p, q, one));
      });
      rotors.instanceMatrix.needsUpdate = true;
    },
  };
}
