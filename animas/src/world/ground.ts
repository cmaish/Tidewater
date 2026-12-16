import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { Batch, M, boxUp, rockGeometry, fbm2, smooth } from '../kit';
import type { Materials } from '../materials';
import { plateTexture, strataTexture, walnutTexture, rng } from '../textures';
import {
  BOTTOM,
  CURB_Z,
  HALF,
  LIGHTHOUSE,
  PIER,
  PLINTH_BOTTOM,
  PLINTH_HALF,
  QUAY_Y,
  QUAY_Z,
  SIDEWALK_Y,
  seabed,
} from './layout';

/** Wet stone near the waterline: darker, a little green with weed just above and below the surface. */
export function wetShade(p: THREE.Vector3, _n: THREE.Vector3, c: THREE.Color): void {
  const wet = 1 - smooth(0.15, 0.55, p.y);
  const weed = smooth(-0.6, 0.05, p.y) * (1 - smooth(0.05, 0.3, p.y));
  c.multiplyScalar(1 - wet * 0.45);
  c.lerp(new THREE.Color(0x2f4a2a), weed * 0.45);
  if (p.y < -0.6) c.multiplyScalar(0.8);
}

export interface Ground {
  group: THREE.Group;
  /** Meshes the focus picker can hit. */
  pickables: THREE.Object3D[];
  update(t: number): void;
}

export function buildGround(mats: Materials): Ground {
  const group = new THREE.Group();
  const pickables: THREE.Object3D[] = [];
  const add = (m: THREE.Mesh) => {
    group.add(m);
    pickables.push(m);
    return m;
  };

  // --- The display table and the walnut plinth -----------------------------------------------------------------
  const table = new THREE.Mesh(
    new THREE.CircleGeometry(120, 64).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0x07080b, roughness: 0.85, metalness: 0 }),
  );
  table.position.y = PLINTH_BOTTOM;
  table.receiveShadow = true;
  group.add(table);

  const wal = walnutTexture();
  wal.map.repeat.set(1.2, 1);
  const walnut = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: wal.map,
    roughnessMap: wal.rough,
    roughness: 1,
    clearcoat: 0.85,
    clearcoatRoughness: 0.12,
  });
  const ph = BOTTOM - PLINTH_BOTTOM;
  const plinth = new THREE.Mesh(new RoundedBoxGeometry(PLINTH_HALF * 2, ph, PLINTH_HALF * 2, 4, 0.06), walnut);
  plinth.position.y = PLINTH_BOTTOM + ph / 2;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  add(plinth);
  // Brass plate on the front.
  const plateMat = new THREE.MeshStandardMaterial({ map: plateTexture(), metalness: 0.95, roughness: 0.32, color: 0xffffff });
  const plate = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.53, 0.02), plateMat);
  plate.position.set(0, PLINTH_BOTTOM + ph / 2, PLINTH_HALF + 0.01);
  group.add(plate);
  for (const sx of [-1.58, 1.58]) {
    const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.02, 12).rotateX(Math.PI / 2), mats.plain(0x6b5430, 0.4, 1));
    screw.position.set(sx, plate.position.y, PLINTH_HALF + 0.025);
    group.add(screw);
  }

  // --- The block's cut faces: layered earth, following the top of the model along each edge ----------------------
  const strata = strataTexture();
  const strataMat = new THREE.MeshStandardMaterial({ map: strata, roughness: 0.95, color: 0xbbb0a0 });
  const sides = new THREE.BufferGeometry();
  const P: number[] = [];
  const UV: number[] = [];
  const N: number[] = [];
  const H = QUAY_Y - BOTTOM;
  /** A strip of the cut face from a to b (in plan), its top following `top`, facing `normal`. */
  const strip = (ax: number, az: number, bx: number, bz: number, top: (x: number, z: number) => number, nx: number, nz: number, steps: number) => {
    for (let i = 0; i < steps; i++) {
      const t0 = i / steps;
      const t1 = (i + 1) / steps;
      const x0 = ax + (bx - ax) * t0;
      const z0 = az + (bz - az) * t0;
      const x1 = ax + (bx - ax) * t1;
      const z1 = az + (bz - az) * t1;
      const y0 = top(x0, z0);
      const y1 = top(x1, z1);
      const u0 = (x0 + z0) / 6;
      const u1 = (x1 + z1) / 6;
      const v = (y: number) => (y - BOTTOM) / H;
      // two triangles, counter-clockwise seen from outside
      const quad = [
        [x0, BOTTOM, z0, u0, 0],
        [x1, BOTTOM, z1, u1, 0],
        [x1, y1, z1, u1, v(y1)],
        [x0, BOTTOM, z0, u0, 0],
        [x1, y1, z1, u1, v(y1)],
        [x0, y0, z0, u0, v(y0)],
      ];
      for (const q of quad) {
        P.push(q[0], q[1], q[2]);
        UV.push(q[3], q[4]);
        N.push(nx, 0, nz);
      }
    }
  };
  const land = () => QUAY_Y;
  // South (front), east, west and north faces. Winding is fixed up below by checking normals.
  strip(-HALF, HALF, HALF, HALF, seabed, 0, 1, 80);
  strip(HALF, HALF, HALF, QUAY_Z, seabed, 1, 0, 40);
  strip(HALF, QUAY_Z, HALF, -HALF, land, 1, 0, 4);
  strip(HALF, -HALF, -HALF, -HALF, land, 0, -1, 4);
  strip(-HALF, -HALF, -HALF, QUAY_Z, land, -1, 0, 4);
  strip(-HALF, QUAY_Z, -HALF, HALF, seabed, -1, 0, 40);
  // The quay's own side faces, from the harbour floor up to the quay, at each end of the quay wall.
  sides.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  sides.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
  sides.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  fixWinding(sides);
  const sideMesh = new THREE.Mesh(sides, strataMat);
  sideMesh.receiveShadow = true;
  add(sideMesh);
  // The vertical step in the cut faces where the quay wall meets them (x = ±HALF at z = QUAY_Z) is covered by
  // the quay wall's own end, built below.

  // --- Quay surfaces ----------------------------------------------------------------------------------------------
  const setts = new Batch();
  setts.add(boxUp(HALF * 2, 0.06, QUAY_Z - 0.85 - CURB_Z), M(0, QUAY_Y - 0.06, (QUAY_Z - 0.85 + CURB_Z) / 2), { uv: 1.35 });
  add(setts.mesh(mats.surface('setts', 0x5e5a56, { roughness: 1, normalScale: 1.3, envMapIntensity: 1.4 }), false, true));

  // Pavement: one raised strip under the buildings, the plaza and the alley, with a granite kerb.
  const flags = new Batch();
  flags.add(boxUp(HALF * 2, SIDEWALK_Y - QUAY_Y + 0.06, CURB_Z + HALF), M(0, QUAY_Y - 0.06, (CURB_Z - HALF) / 2), { uv: 0.6 });
  add(flags.mesh(mats.surface('flags', 0x7d766d, { roughness: 1, envMapIntensity: 1.3 }), false, true));
  const kerb = new Batch();
  kerb.add(boxUp(HALF * 2, SIDEWALK_Y - QUAY_Y + 0.07, 0.16), M(0, QUAY_Y - 0.06, CURB_Z + 0.08), { uv: 0.9 });
  add(kerb.mesh(mats.surface('ashlar', 0x9a958d, { roughness: 1 }), true, true));

  // --- Quay wall, capstones, harbour steps -------------------------------------------------------------------------
  const wall = new Batch();
  const wallBottom = -2.2;
  wall.add(boxUp(HALF * 2, QUAY_Y - 0.06 - wallBottom, 0.5), M(0, wallBottom, QUAY_Z - 0.25), { uv: 0.55, shade: wetShade });
  // Harbour steps against the wall, going down westward to the water.
  const steps = 9;
  for (let i = 0; i < steps; i++) {
    const top = QUAY_Y - 0.05 - (i + 1) * 0.17;
    const x = -4.3 - i * 0.42;
    wall.add(boxUp(0.42, top - wallBottom, 1.05), M(x, wallBottom, QUAY_Z + 0.52), { uv: 0.55, shade: wetShade, uvOffset: i * 0.3 });
  }
  // Landing at the bottom, just above the water.
  wall.add(boxUp(1.3, 0.12 - wallBottom, 1.05), M(-4.3 - steps * 0.42 - 0.44, wallBottom, QUAY_Z + 0.52), { uv: 0.55, shade: wetShade });
  // Ends of the land block (fill the step in the cut faces).
  add(wall.mesh(mats.surface('ashlar', 0x8b8379, { roughness: 1, normalScale: 1.2 }), true, true));
  const caps = new Batch();
  const r = rng(4);
  for (let x = -HALF; x < HALF - 0.01; ) {
    const w = Math.min(HALF - x, 0.9 + r() * 0.7);
    caps.add(new RoundedBoxGeometry(w - 0.03, 0.16, 0.95, 2, 0.03), M(x + w / 2, QUAY_Y - 0.02, QUAY_Z - 0.4, 0, 0, (r() - 0.5) * 0.01), {
      uv: 0.5,
      uvOffset: x,
      color: new THREE.Color(0.9 + r() * 0.15, 0.9 + r() * 0.12, 0.88 + r() * 0.1),
    });
    x += w;
  }
  add(caps.mesh(mats.surface('ashlar', 0x9b968e, { roughness: 1, normalScale: 0.7, envMapIntensity: 1.2 }), true, true));

  // Iron mooring rings on the wall face, a ladder by the pier.
  const iron = new Batch();
  for (const x of [-7.5, -1.4, 6.2]) iron.add(new THREE.TorusGeometry(0.12, 0.022, 6, 16), M(x, 0.35, QUAY_Z + 0.03));
  for (let y = -0.6; y < QUAY_Y; y += 0.28) iron.add(new THREE.CylinderGeometry(0.018, 0.018, 0.38, 6).rotateZ(Math.PI / 2), M(4.15, y, QUAY_Z + 0.12));
  for (const x of [3.97, 4.33]) iron.add(new THREE.CylinderGeometry(0.022, 0.022, 2.0, 6), M(x, -0.2, QUAY_Z + 0.12));
  add(iron.mesh(mats.plain(0x2a2420, 0.6, 0.7), true, true));

  // --- Harbour floor: sand and grit, with stones -------------------------------------------------------------------
  const W = HALF * 2;
  const D = HALF - QUAY_Z;
  const bed = new THREE.PlaneGeometry(W, D, 100, 46);
  bed.rotateX(-Math.PI / 2);
  bed.translate(0, 0, QUAY_Z + D / 2);
  const bp = bed.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < bp.count; i++) bp.setY(i, seabed(bp.getX(i), bp.getZ(i)));
  bed.computeVertexNormals();
  const bedB = new Batch().add(bed, null, {
    uv: 0.7,
    shade: (p, _n, c) => {
      c.multiplyScalar(0.85 + fbm2(p.x * 0.6, p.z * 0.6, 3, 2) * 0.6);
      c.lerp(new THREE.Color(0x2c3b2a), smooth(-1.6, -0.6, p.y) * 0.4);
    },
  });
  add(bedB.mesh(mats.surface('gravel', 0x6a604f, { roughness: 1 }), false, true));

  // Rocks: the lighthouse skerry and a few strays on the bottom.
  const rocks = new Batch();
  const rr = rng(17);
  const rockShade = (p: THREE.Vector3, n: THREE.Vector3, c: THREE.Color) => {
    c.multiplyScalar(0.8 + fbm2(p.x * 3, p.z * 3 + p.y * 2, 3, 5) * 0.9);
    wetShade(p, n, c);
    // Lichen on the tops.
    c.lerp(new THREE.Color(0x8a8458), Math.max(0, n.y - 0.6) * smooth(0.5, 1.2, p.y) * 0.5);
  };
  const L = LIGHTHOUSE;
  rocks.add(rockGeometry(2.3, 3, 4, 0.5), M(L.x, -0.6, L.z, 0.4, 0, 0, 1.25, 0.72, 1.1), { uv: 0.6, shade: rockShade });
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2 + rr() * 0.4;
    const d = 1.9 + rr() * 1.3;
    const s = 0.45 + rr() * 0.6;
    const x = L.x + Math.cos(a) * d * 1.1;
    const z = L.z + Math.sin(a) * d;
    if (x > HALF - 0.4 || z > HALF - 0.4) continue;
    rocks.add(rockGeometry(s, 20 + i, 2, 0.6), M(x, seabed(x, z) + s * 0.35 + 0.2 * rr(), z, rr() * 6, 0, 0, 1, 0.7 + rr() * 0.4, 1), { uv: 0.6, shade: rockShade });
  }
  for (let i = 0; i < 26; i++) {
    const x = -HALF + 0.5 + rr() * (W - 1);
    const z = QUAY_Z + 0.4 + rr() * (D - 0.9);
    const s = 0.12 + rr() * 0.3;
    rocks.add(rockGeometry(s, 50 + i, 1, 0.5), M(x, seabed(x, z) + s * 0.2, z, rr() * 6), { uv: 0.6, shade: rockShade });
  }
  // Rubble at the foot of the quay wall.
  for (let i = 0; i < 20; i++) {
    const x = -HALF + 0.4 + rr() * (W - 0.8);
    const z = QUAY_Z + 0.15 + rr() * 0.5;
    const s = 0.15 + rr() * 0.25;
    rocks.add(rockGeometry(s, 80 + i, 1, 0.5), M(x, seabed(x, z) + s * 0.25, z, rr() * 6), { uv: 0.6, shade: rockShade });
  }
  add(rocks.mesh(mats.surface('ashlar', 0x5a5650, { roughness: 0.85, normalScale: 0.6, envMapIntensity: 1.3 }), true, true));

  // Kelp: ribbons rising from the floor near the cut faces, swaying in the water.
  const kelpG = new Batch();
  const kr = rng(31);
  const kelpSpots: [number, number][] = [];
  for (let i = 0; i < 34; i++) {
    const edge = kr();
    let x: number;
    let z: number;
    if (edge < 0.55) {
      x = -HALF + 0.3 + kr() * (W - 0.6);
      z = HALF - 0.2 - kr() * 1.6;
    } else if (edge < 0.78) {
      x = -HALF + 0.2 + kr() * 1.4;
      z = QUAY_Z + 0.5 + kr() * (D - 1);
    } else {
      x = HALF - 0.2 - kr() * 1.4;
      z = QUAY_Z + 0.5 + kr() * (D - 1);
    }
    if (Math.hypot(x - L.x, z - L.z) < 3) continue;
    kelpSpots.push([x, z]);
  }
  for (const [x, z] of kelpSpots) {
    const y0 = seabed(x, z);
    const h = Math.min(-0.15 - y0, 0.6 + kr() * 1.3);
    const blade = new THREE.PlaneGeometry(0.09 + kr() * 0.05, h, 1, 8);
    blade.translate(0, h / 2, 0);
    kelpG.add(blade, M(x, y0, z, kr() * Math.PI), { color: new THREE.Color().setHSL(0.17 + kr() * 0.06, 0.45, 0.16 + kr() * 0.08) });
  }
  const kelpMat = mats.plain(0xffffff, 0.6, 0, { side: THREE.DoubleSide }).clone();
  const kelpTime = { value: 0 };
  kelpMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = kelpTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          float k = clamp((wp.y + 2.6) / 2.4, 0.0, 1.0);
          float h = k * k;
          transformed.x += sin(uTime * 0.9 + wp.x * 1.3 + wp.z * 0.7) * 0.18 * h;
          transformed.z += cos(uTime * 0.7 + wp.x * 0.9) * 0.12 * h;
        }`,
      );
  };
  kelpMat.customProgramCacheKey = () => 'kelp';
  const kelp = kelpG.mesh(kelpMat, false, true);
  group.add(kelp);

  // Stones on the plinth's top edge would be odd; a thin dark bevel line frames the cut instead.
  const frame = new Batch();
  const ft = 0.05;
  frame.add(new THREE.BoxGeometry(HALF * 2 + ft * 2, 0.04, ft), M(0, BOTTOM + 0.02, HALF + ft / 2));
  frame.add(new THREE.BoxGeometry(HALF * 2 + ft * 2, 0.04, ft), M(0, BOTTOM + 0.02, -HALF - ft / 2));
  frame.add(new THREE.BoxGeometry(ft, 0.04, HALF * 2), M(HALF + ft / 2, BOTTOM + 0.02, 0));
  frame.add(new THREE.BoxGeometry(ft, 0.04, HALF * 2), M(-HALF - ft / 2, BOTTOM + 0.02, 0));
  group.add(frame.mesh(mats.plain(0x15110d, 0.5, 0.2)));

  void PIER;
  return {
    group,
    pickables,
    update(t: number) {
      kelpTime.value = t;
    },
  };
}

/** Make each triangle wind counter-clockwise around its stored normal. */
function fixWinding(g: THREE.BufferGeometry): void {
  const p = g.attributes.position as THREE.BufferAttribute;
  const n = g.attributes.normal as THREE.BufferAttribute;
  const uv = g.attributes.uv as THREE.BufferAttribute;
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const nn = new THREE.Vector3();
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i);
    b.fromBufferAttribute(p, i + 1);
    c.fromBufferAttribute(p, i + 2);
    nn.fromBufferAttribute(n, i);
    const face = b.clone().sub(a).cross(c.clone().sub(a));
    if (face.dot(nn) < 0) {
      // swap vertices 1 and 2
      const tmp = [p.getX(i + 1), p.getY(i + 1), p.getZ(i + 1), uv.getX(i + 1), uv.getY(i + 1)];
      p.setXYZ(i + 1, p.getX(i + 2), p.getY(i + 2), p.getZ(i + 2));
      uv.setXY(i + 1, uv.getX(i + 2), uv.getY(i + 2));
      p.setXYZ(i + 2, tmp[0], tmp[1], tmp[2]);
      uv.setXY(i + 2, tmp[3], tmp[4]);
    }
  }
}
