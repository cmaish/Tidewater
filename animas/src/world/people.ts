import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { M, boxUp, lathe } from '../kit';
import type { Materials } from '../materials';
import { rng } from '../textures';
import { FACADE_Z, PIER, QUAY_Y, SEA_Y, SIDEWALK_Y } from './layout';
import type { Water } from './water';

/**
 * The townsfolk: calacas, the dressed-up skeletons of Day of the Dead folk art. Each figure is one skinned
 * mesh (one draw call) on a 13-bone skeleton, posed and animated by hand in code.
 */

const BONE = 0xe6dcc4;
const SOCKET = 0x1a1210;

export enum B {
  root,
  hips,
  spine,
  chest,
  head,
  armL,
  foreL,
  armR,
  foreR,
  thighL,
  shinL,
  thighR,
  shinR,
}

/** Rest positions of the bones relative to their parents (character faces +z; its left is +x). */
const RIG: [B, number, number, number][] = [
  [-1 as B, 0, 0, 0],
  [B.root, 0, 0.92, 0],
  [B.hips, 0, 0.16, 0],
  [B.spine, 0, 0.22, 0],
  [B.chest, 0, 0.13, 0],
  [B.chest, 0.19, 0.06, 0],
  [B.armL, 0, -0.28, 0],
  [B.chest, -0.19, 0.06, 0],
  [B.armR, 0, -0.28, 0],
  [B.hips, 0.095, -0.02, 0],
  [B.thighL, 0, -0.43, 0],
  [B.hips, -0.095, -0.02, 0],
  [B.thighR, 0, -0.43, 0],
];

export interface Style {
  jacket: number;
  trousers: number;
  shirt?: number;
  tie?: number;
  hat?: 'fedora' | 'sombrero' | 'straw' | 'flowers' | 'rebozo' | 'none';
  hatColor?: number;
  band?: number;
  dress?: number;
  ruffle?: number;
  rolled?: boolean;
  bowtie?: boolean;
  studs?: boolean;
  scale?: number;
  sugar?: number;
}

interface Part {
  g: THREE.BufferGeometry;
  bone: B;
}

class FigureBuilder {
  parts: Part[] = [];
  add(g: THREE.BufferGeometry, m: THREE.Matrix4, color: THREE.ColorRepresentation, bone: B): void {
    let gg = g.index ? g.toNonIndexed() : g.clone();
    for (const k of Object.keys(gg.attributes)) if (!['position', 'normal'].includes(k)) gg.deleteAttribute(k);
    gg.applyMatrix4(m);
    const n = gg.attributes.position.count;
    const c = new THREE.Color(color);
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
    gg.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const si = new Uint16Array(n * 4);
    const sw = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      si[i * 4] = bone;
      sw[i * 4] = 1;
    }
    gg.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
    gg.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    this.parts.push({ g: gg, bone });
    void gg;
  }
}

export interface Figure {
  mesh: THREE.SkinnedMesh;
  bones: THREE.Bone[];
  /** Zero every joint (call before posing each frame). */
  rest(): void;
}

export function makeFigure(style: Style, mat: THREE.Material): Figure {
  const f = new FigureBuilder();
  const cap = (r: number, len: number) => new THREE.CapsuleGeometry(r, len, 4, 10);
  const sph = (r: number, ws = 14, hs = 10) => new THREE.SphereGeometry(r, ws, hs);
  const dress = style.dress !== undefined;
  const shirt = style.shirt ?? 0xe8e0d0;

  // Head: cranium, cheekbones, jaw, deep sockets, nasal hole, teeth.
  f.add(sph(0.125, 18, 14), M(0, 1.6, -0.005, 0, 0, 0, 0.92, 1.0, 1.05), BONE, B.head);
  f.add(sph(0.08, 12, 8), M(0, 1.515, 0.045, 0, 0, 0, 1.0, 0.62, 0.95), BONE, B.head);
  for (const s of [-1, 1]) {
    f.add(sph(0.043, 10, 8), M(s * 0.047, 1.6, 0.093, 0, 0, 0, 1, 1.08, 0.6), SOCKET, B.head);
    f.add(sph(0.03, 8, 6), M(s * 0.075, 1.548, 0.07), BONE, B.head);
  }
  f.add(new THREE.ConeGeometry(0.016, 0.034, 3).rotateX(Math.PI), M(0, 1.553, 0.118, 0, -0.3), SOCKET, B.head);
  f.add(new THREE.BoxGeometry(0.09, 0.006, 0.02), M(0, 1.508, 0.108), SOCKET, B.head);
  for (let k = -3; k <= 3; k++) f.add(new THREE.BoxGeometry(0.003, 0.028, 0.012), M(k * 0.012, 1.508, 0.115), SOCKET, B.head);
  if (style.sugar !== undefined) {
    // sugar-skull paint: petals round the sockets and a dot on the brow
    for (const s of [-1, 1])
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        f.add(sph(0.011, 6, 4), M(s * 0.047 + Math.cos(a) * 0.05, 1.6 + Math.sin(a) * 0.052, 0.1), style.sugar, B.head);
      }
    f.add(sph(0.014, 6, 4), M(0, 1.675, 0.105), style.sugar, B.head);
  }
  // Neck vertebrae.
  for (let k = 0; k < 3; k++) f.add(new THREE.CylinderGeometry(0.03, 0.03, 0.025, 8), M(0, 1.43 + k * 0.035, -0.01), BONE, B.head);

  // Hats.
  const hc = style.hatColor ?? 0x2a2420;
  switch (style.hat ?? 'none') {
    case 'fedora':
      f.add(new THREE.CylinderGeometry(0.105, 0.12, 0.12, 16), M(0, 1.735, -0.005), hc, B.head);
      f.add(new THREE.CylinderGeometry(0.21, 0.21, 0.012, 22), M(0, 1.68, -0.005, 0, -0.08), hc, B.head);
      f.add(new THREE.CylinderGeometry(0.122, 0.122, 0.03, 16), M(0, 1.7, -0.005), style.band ?? 0x111111, B.head);
      f.add(new THREE.BoxGeometry(0.02, 0.03, 0.18), M(0, 1.79, -0.005), hc, B.head);
      break;
    case 'sombrero':
      f.add(new THREE.ConeGeometry(0.11, 0.24, 16), M(0, 1.8, 0), hc, B.head);
      f.add(new THREE.CylinderGeometry(0.34, 0.36, 0.015, 28), M(0, 1.69, 0), hc, B.head);
      f.add(new THREE.TorusGeometry(0.35, 0.012, 4, 28).rotateX(Math.PI / 2), M(0, 1.7, 0), style.band ?? 0xc8c8c8, B.head);
      f.add(new THREE.TorusGeometry(0.105, 0.01, 4, 16).rotateX(Math.PI / 2), M(0, 1.72, 0), style.band ?? 0xc8c8c8, B.head);
      break;
    case 'straw':
      f.add(new THREE.CylinderGeometry(0.1, 0.12, 0.1, 14), M(0, 1.73, 0), hc, B.head);
      f.add(new THREE.CylinderGeometry(0.26, 0.27, 0.01, 22), M(0, 1.685, 0, 0, 0.05), hc, B.head);
      break;
    case 'flowers': {
      // a broad dark hat heaped with flowers and plumes
      f.add(new THREE.CylinderGeometry(0.12, 0.13, 0.09, 16), M(0, 1.73, -0.02), hc, B.head);
      f.add(new THREE.CylinderGeometry(0.3, 0.31, 0.012, 26), M(0, 1.69, -0.02, 0, -0.16, 0.08), hc, B.head);
      const r = rng(5);
      const fc = [0xff7a00, 0xd0206a, 0xf0e0d0, 0x8a2ab0, 0xffb000];
      for (let k = 0; k < 9; k++) {
        const a = r() * Math.PI * 2;
        f.add(sph(0.035 + r() * 0.02, 8, 6), M(Math.cos(a) * 0.12, 1.77 + r() * 0.03, -0.02 + Math.sin(a) * 0.12), fc[k % fc.length], B.head);
      }
      f.add(new THREE.ConeGeometry(0.02, 0.32, 5), M(-0.08, 1.9, -0.1, 0, -0.4, 0.5), 0x1a1a1a, B.head);
      break;
    }
    case 'rebozo':
      f.add(sph(0.15, 16, 10, ).scale(1, 1.1, 1.1), M(0, 1.6, -0.03), hc, B.head);
      break;
    default:
      break;
  }

  // Torso.
  if (dress) {
    f.add(new THREE.CylinderGeometry(0.15, 0.13, 0.22, 14), M(0, 1.29, 0, 0, 0, 0, 1, 1, 0.72), style.dress!, B.chest);
    f.add(new THREE.CylinderGeometry(0.13, 0.13, 0.18, 14), M(0, 1.1, 0, 0, 0, 0, 1, 1, 0.72), style.dress!, B.spine);
    // Skirt: a flared lathe with ruffle bands.
    const prof: [number, number][] = [
      [0.13, 0],
      [0.2, -0.2],
      [0.3, -0.5],
      [0.4, -0.72],
      [0.43, -0.78],
      [0.0, -0.78],
    ];
    f.add(lathe(prof.map(([x, y]) => [x, y] as [number, number]), 24), M(0, 1.02, 0, 0, 0, 0, 1, 1, 0.85), style.dress!, B.hips);
    for (const y of [-0.5, -0.72]) f.add(new THREE.TorusGeometry(y < -0.6 ? 0.41 : 0.3, 0.025, 5, 24).rotateX(Math.PI / 2), M(0, 1.02 + y, 0, 0, 0, 0, 1, 1, 0.85), style.ruffle ?? 0x111111, B.hips);
    // Neckline of bare collarbones.
    f.add(new THREE.BoxGeometry(0.2, 0.012, 0.02), M(0, 1.41, 0.07), BONE, B.chest);
  } else {
    f.add(new THREE.CylinderGeometry(0.19, 0.15, 0.24, 14), M(0, 1.3, 0, 0, 0, 0, 1, 1, 0.66), style.jacket, B.chest);
    f.add(new THREE.CylinderGeometry(0.15, 0.15, 0.2, 14), M(0, 1.09, 0, 0, 0, 0, 1, 1, 0.66), style.jacket, B.spine);
    f.add(new THREE.CylinderGeometry(0.15, 0.145, 0.16, 14), M(0, 0.93, 0, 0, 0, 0, 1, 1, 0.7), style.trousers, B.hips);
    // Shirt front and tie.
    const v = new THREE.ConeGeometry(0.07, 0.2, 3).rotateZ(Math.PI);
    f.add(v, M(0, 1.33, 0.095, 0, -0.2, 0, 1, 1, 0.2), shirt, B.chest);
    if (style.bowtie) f.add(new THREE.BoxGeometry(0.07, 0.025, 0.02), M(0, 1.405, 0.11), style.tie ?? 0x111111, B.chest);
    else if (style.tie !== undefined) f.add(new THREE.BoxGeometry(0.03, 0.15, 0.01), M(0, 1.33, 0.115, 0, -0.18), style.tie, B.chest);
    if (style.studs) for (let k = 0; k < 6; k++) f.add(sph(0.01, 5, 4), M(0.06 + (k % 2) * 0.03, 1.2 + k * 0.035, 0.1), 0xd0d0d0, B.chest);
    f.add(new THREE.CylinderGeometry(0.152, 0.152, 0.025, 14), M(0, 1.0, 0, 0, 0, 0, 1, 1, 0.68), 0x111111, B.hips);
  }

  // Arms: sleeves to the wrist (or rolled to bare bone forearms), bony hands.
  for (const s of [1, -1]) {
    const arm = s > 0 ? B.armL : B.armR;
    const fore = s > 0 ? B.foreL : B.foreR;
    const x = s * 0.19;
    const sleeve = dress ? BONE : style.jacket;
    if (!dress) f.add(sph(0.065, 10, 8), M(x * 0.95, 1.37, 0), style.jacket, B.chest);
    f.add(cap(dress ? 0.022 : 0.05, 0.2), M(x, 1.25, 0), sleeve, arm);
    if (style.rolled || dress) {
      f.add(cap(0.02, 0.2), M(x, 0.99, 0), BONE, fore);
      if (!dress) f.add(new THREE.TorusGeometry(0.045, 0.02, 5, 10).rotateX(Math.PI / 2), M(x, 1.1, 0), style.jacket, fore);
    } else {
      f.add(cap(0.045, 0.16), M(x, 1.0, 0), style.jacket, fore);
      f.add(new THREE.CylinderGeometry(0.035, 0.035, 0.03, 8), M(x, 0.9, 0), shirt, fore);
    }
    // hand: palm and four finger bones
    f.add(new THREE.BoxGeometry(0.04, 0.06, 0.02), M(x, 0.85, 0), BONE, fore);
    for (let k = 0; k < 4; k++) f.add(cap(0.006, 0.045), M(x + s * 0.0 + (k - 1.5) * 0.009, 0.8, 0.005), BONE, fore);
  }

  // Legs.
  for (const s of [1, -1]) {
    const thigh = s > 0 ? B.thighL : B.thighR;
    const shin = s > 0 ? B.shinL : B.shinR;
    const x = s * 0.095;
    if (dress) {
      f.add(cap(0.025, 0.36), M(x, 0.68, 0), BONE, thigh);
      f.add(cap(0.022, 0.34), M(x, 0.27, 0), BONE, shin);
      f.add(new THREE.BoxGeometry(0.07, 0.05, 0.16), M(x, 0.035, 0.03), style.ruffle ?? 0x111111, shin);
      f.add(new THREE.BoxGeometry(0.015, 0.1, 0.02), M(x, 0.07, -0.045), style.ruffle ?? 0x111111, shin);
    } else {
      f.add(cap(0.072, 0.32), M(x, 0.69, 0), style.trousers, thigh);
      if (style.rolled) {
        f.add(cap(0.058, 0.08), M(x, 0.4, 0), style.trousers, shin);
        f.add(cap(0.022, 0.26), M(x, 0.2, 0), BONE, shin);
        // bare foot bones
        for (let k = 0; k < 4; k++) f.add(cap(0.008, 0.11), M(x + (k - 1.5) * 0.015, 0.02, 0.05, 0, Math.PI / 2), BONE, shin);
      } else {
        f.add(cap(0.06, 0.3), M(x, 0.27, 0), style.trousers, shin);
        f.add(new THREE.BoxGeometry(0.1, 0.07, 0.25).translate(0, 0, 0.0), M(x, 0.035, 0.045), 0x0e0d0c, shin);
      }
    }
  }

  // Bones of the rig.
  const bones: THREE.Bone[] = [];
  RIG.forEach(([parent, x, y, z], i) => {
    const b = new THREE.Bone();
    b.position.set(x, y, z);
    b.name = B[i];
    bones.push(b);
    if (parent >= 0) bones[parent].add(b);
  });
  const g = mergeGeometries(f.parts.map((p) => p.g), false)!;
  g.computeBoundingSphere();
  const mesh = new THREE.SkinnedMesh(g, mat);
  mesh.add(bones[0]);
  mesh.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(bones));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  const s = style.scale ?? 1;
  mesh.scale.setScalar(s);
  const restPos = bones.map((b) => b.position.clone());
  return {
    mesh,
    bones,
    rest() {
      bones.forEach((b, i) => {
        b.rotation.set(0, 0, 0);
        b.position.copy(restPos[i]);
      });
    },
  };
}

export interface People {
  group: THREE.Group;
  pickables: THREE.Object3D[];
  update(t: number, dt: number): void;
}

export const sitThighs = (b: THREE.Bone[], knee = Math.PI / 2) => {
  b[B.thighL].rotation.x = -Math.PI / 2;
  b[B.thighR].rotation.x = -Math.PI / 2;
  b[B.shinL].rotation.x = knee;
  b[B.shinR].rotation.x = knee;
};

export function buildPeople(mats: Materials, town: Record<string, THREE.Vector3>, harbour: Record<string, THREE.Vector3>, water: Water): People {
  const group = new THREE.Group();
  const pickables: THREE.Object3D[] = [];
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0 });
  const props = new THREE.MeshStandardMaterial({ vertexColors: false, roughness: 0.6, color: 0xffffff });
  const anims: ((t: number, dt: number) => void)[] = [];
  const place = (f: Figure, x: number, y: number, z: number, ry: number) => {
    f.mesh.position.set(x, y, z);
    f.mesh.rotation.y = ry;
    group.add(f.mesh);
    pickables.push(f.mesh);
  };
  const attach = (bone: THREE.Bone, obj: THREE.Object3D) => {
    bone.add(obj);
    obj.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.castShadow = true;
    });
  };

  // --- The guitarist, on a crate by the cantina door, in a studded black suit and a wide sombrero. ----------------
  {
    const f = makeFigure({ jacket: 0x161616, trousers: 0x161616, tie: 0x9a1a1a, hat: 'sombrero', hatColor: 0x1a1a1a, band: 0xbdbdbd, studs: true, sugar: 0x1aa0c8 }, mat);
    const x = -0.55;
    const z = FACADE_Z + 0.48;
    place(f, x, SIDEWALK_Y - 0.44, z, 0.25);
    const crate = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.44, 0.36).translate(0, 0.22, 0), mats.surface('planks', 0x8a6a48, { roughness: 0.8 }));
    crate.position.set(x, SIDEWALK_Y, z - 0.05);
    crate.rotation.y = 0.25;
    crate.castShadow = crate.receiveShadow = true;
    group.add(crate);
    // The guitar, held across the body.
    const guitar = new THREE.Group();
    const body = new THREE.Mesh(
      lathe([[0, 0], [0.13, 0.01], [0.16, 0.1], [0.11, 0.2], [0.13, 0.3], [0.1, 0.38], [0, 0.39]], 16).scale(1, 1, 0.35),
      new THREE.MeshStandardMaterial({ color: 0xb0743a, roughness: 0.35 }),
    );
    body.rotation.x = Math.PI / 2;
    body.rotation.z = 0;
    const hole = new THREE.Mesh(new THREE.CircleGeometry(0.04, 12), new THREE.MeshBasicMaterial({ color: 0x0a0604 }));
    hole.position.set(0, 0.23, 0.04);
    const neck = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.42, 0.025), new THREE.MeshStandardMaterial({ color: 0x3a2214, roughness: 0.5 }));
    neck.position.set(0, 0.58, 0.02);
    const headstock = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.1, 0.02), neck.material);
    headstock.position.set(0, 0.83, 0.01);
    headstock.rotation.x = -0.25;
    const g0 = new THREE.Group();
    body.position.set(0, 0, 0.0);
    g0.add(body, hole, neck, headstock);
    guitar.add(g0);
    guitar.position.set(-0.02, -0.12, 0.16);
    guitar.rotation.set(0, 0, 1.15);
    attach(f.bones[B.spine], guitar);
    anims.push((t) => {
      const b = f.bones;
      f.rest();
      sitThighs(b);
      b[B.thighL].rotation.y = 0.25;
      b[B.thighR].rotation.y = -0.2;
      b[B.spine].rotation.x = 0.12;
      b[B.chest].rotation.x = 0.06;
      // left hand on the neck, right hand strumming over the soundhole
      b[B.armL].rotation.set(-0.85, 0, 0.75);
      b[B.foreL].rotation.set(-1.5, 0, 0.1);
      const beat = t * 2.1 * Math.PI;
      b[B.armR].rotation.set(-0.55, 0, -0.45);
      b[B.foreR].rotation.set(-1.35 + Math.sin(beat * 2) * 0.12, 0, -0.75 + Math.sin(beat * 2) * 0.1);
      b[B.head].rotation.x = 0.12 + Math.sin(beat) * 0.06;
      b[B.head].rotation.z = Math.sin(t * 0.5) * 0.08;
      // a foot keeps time
      b[B.shinR].rotation.x = Math.PI / 2 - Math.max(0, Math.sin(beat)) * 0.12;
    });
  }

  // --- A couple dancing slowly in the street under the papel picado. -----------------------------------------------
  {
    const he = makeFigure({ jacket: 0xd5c8aa, trousers: 0xcfc2a4, tie: 0x8a1a2a, hat: 'fedora', hatColor: 0x3a2a1a, band: 0x1a1210 }, mat);
    const she = makeFigure({ jacket: 0, trousers: 0, dress: 0xb0185a, ruffle: 0x14101a, hat: 'flowers', hatColor: 0x1e141e, sugar: 0xe0287a, scale: 0.95 }, mat);
    const center = new THREE.Vector3(-3.9, QUAY_Y, -1.35);
    group.add(he.mesh, she.mesh);
    pickables.push(he.mesh, she.mesh);
    anims.push((t) => {
      const turn = t * 0.55;
      const step = t * Math.PI * 2 * 0.95;
      for (const [f, side] of [
        [he, 0],
        [she, Math.PI],
      ] as const) {
        const a = turn + side;
        const x = center.x + Math.cos(a) * 0.26;
        const z = center.z + Math.sin(a) * 0.26;
        f.mesh.position.set(x, center.y + Math.abs(Math.sin(step)) * 0.025, z);
        // face the partner
        f.mesh.rotation.y = Math.atan2(center.x - x, center.z - z);
        const b = f.bones;
        f.rest();
        const sw = Math.sin(step + side);
        b[B.thighL].rotation.x = sw * 0.22;
        b[B.thighR].rotation.x = -sw * 0.22;
        b[B.shinL].rotation.x = Math.max(0, -sw) * 0.35;
        b[B.shinR].rotation.x = Math.max(0, sw) * 0.35;
        b[B.hips].rotation.y = Math.sin(step) * 0.08;
        b[B.spine].rotation.z = Math.sin(step) * 0.04;
        b[B.head].rotation.z = 0.15 * (side ? -1 : 1);
        b[B.head].rotation.x = side ? 0.05 : -0.05;
        // his right arm round her back; held hands out to the side; her hand on his shoulder
        b[B.armR].rotation.set(-1.0, 0, -0.35);
        b[B.foreR].rotation.set(-0.9, 0, 0.6);
        b[B.armL].rotation.set(-0.6, 0, 1.15);
        b[B.foreL].rotation.set(-1.3, 0, 0);
        if (side) {
          b[B.armL].rotation.set(-1.25, 0, 0.35);
          b[B.foreL].rotation.set(-0.7, 0, -0.5);
          b[B.armR].rotation.set(-0.6, 0, -1.15);
          b[B.foreR].rotation.set(-1.3, 0, 0);
          b[B.hips].rotation.z = Math.sin(step * 0.5) * 0.05;
        }
      }
    });
  }

  // --- The fisherman, at the end of the pier, legs over the water, line out. ---------------------------------------
  {
    const f = makeFigure({ jacket: 0x4d6a86, trousers: 0x5a4a38, hat: 'straw', hatColor: 0xc4aa72, rolled: true }, mat);
    const s = harbour.fisher ?? new THREE.Vector3(PIER.headX0, PIER.deckY, 7.85);
    place(f, s.x + 0.16, s.y - 0.88, s.z, -Math.PI / 2);
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.014, 2.3, 5).translate(0, 1.15, 0), new THREE.MeshStandardMaterial({ color: 0x5a4024, roughness: 0.6 }));
    rod.position.set(0, -0.12, 0.02);
    rod.rotation.x = 0.0;
    const rodHolder = new THREE.Group();
    rodHolder.add(rod);
    attach(f.bones[B.foreR], rodHolder);
    const tip = new THREE.Object3D();
    tip.position.set(0, 2.3, 0);
    rod.add(tip);
    const float = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), new THREE.MeshStandardMaterial({ color: 0xd02a20, roughness: 0.4 }));
    const floatTop = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 6), new THREE.MeshStandardMaterial({ color: 0xf0f0f0, roughness: 0.4 }));
    floatTop.position.y = 0.03;
    float.add(floatTop);
    group.add(float);
    const floatHome = new THREE.Vector3(s.x - 2.35, SEA_Y, s.z + 0.35);
    const lineG = new THREE.BufferGeometry().setFromPoints(Array.from({ length: 12 }, () => new THREE.Vector3()));
    const line = new THREE.Line(lineG, new THREE.LineBasicMaterial({ color: 0x8a8478, transparent: true, opacity: 0.28 }));
    line.frustumCulled = false;
    group.add(line);
    const tipW = new THREE.Vector3();
    anims.push((t) => {
      const b = f.bones;
      f.rest();
      sitThighs(b);
      b[B.shinL].rotation.x = Math.PI / 2 + Math.sin(t * 0.8) * 0.15;
      b[B.shinR].rotation.x = Math.PI / 2 + Math.sin(t * 0.8 + 2) * 0.15;
      b[B.spine].rotation.x = 0.22;
      b[B.head].rotation.x = 0.15;
      b[B.head].rotation.y = Math.sin(t * 0.13) * 0.3;
      // A nibble every so often: the float dips and the rod lifts.
      const cycle = t % 11;
      const bite = cycle > 8 && cycle < 9.2 ? Math.sin((cycle - 8) * Math.PI * 4) * 0.5 + 0.5 : 0;
      const lift = cycle > 9.2 && cycle < 10.4 ? Math.sin(((cycle - 9.2) / 1.2) * Math.PI) : 0;
      b[B.armR].rotation.set(-0.95 - lift * 0.35, 0, -0.1);
      b[B.foreR].rotation.set(-0.75 - lift * 0.2, 0, 0);
      rodHolder.rotation.set(0.75 - lift * 0.25, 0, 0);
      b[B.armL].rotation.set(-0.5, 0, 0.1);
      b[B.foreL].rotation.set(-0.6, 0, -0.4);
      float.position.set(floatHome.x + Math.sin(t * 0.3) * 0.08, SEA_Y + 0.01 + Math.sin(t * 1.7) * 0.012 - bite * 0.05 + lift * 0.06, floatHome.z + Math.cos(t * 0.27) * 0.08);
      water.ripples[0].set(float.position.x, float.position.z, 0, 0.5 + bite * 1.2);
      // The line: a sagging curve from the rod tip to the float.
      tip.getWorldPosition(tipW);
      const pos = lineG.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < 12; i++) {
        const u = i / 11;
        const p = tipW.clone().lerp(float.position, u);
        p.y -= Math.sin(u * Math.PI) * (0.35 - lift * 0.25) * (1 - u * 0.3);
        pos.setXYZ(i, p.x, p.y, p.z);
      }
      pos.needsUpdate = true;
    });
  }

  // --- The smoker, leaning on the quay lamp in a navy pinstripe suit. -----------------------------------------------
  {
    const f = makeFigure({ jacket: 0x232a3c, trousers: 0x232a3c, tie: 0xb08a2a, hat: 'fedora', hatColor: 0x16161c, band: 0x6a1a1a }, mat);
    const s = harbour.smoker ?? new THREE.Vector3(-2.6, QUAY_Y, 0);
    place(f, s.x + 0.06, s.y, s.z + 0.02, 0.35);
    const ember = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 4), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.35, 0.08).multiplyScalar(8) }));
    const cigar = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.07, 5).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x5a3a20 }));
    cigar.position.set(0, -0.6, 0.05);
    ember.position.set(0, -0.6, 0.09);
    const hand = new THREE.Group();
    hand.add(cigar, ember);
    attach(f.bones[B.foreL], hand);
    town.cigar = new THREE.Vector3();
    anims.push((t) => {
      const b = f.bones;
      f.rest();
      // leaning on the post with the right shoulder, ankles crossed
      b[B.hips].rotation.z = 0.1;
      b[B.spine].rotation.z = 0.05;
      b[B.thighL].rotation.set(0.0, 0, -0.18);
      b[B.thighR].rotation.set(0.0, 0, 0.05);
      b[B.shinL].rotation.z = 0.12;
      b[B.armR].rotation.set(-0.2, 0, -0.35);
      b[B.foreR].rotation.set(-1.7, 0, 0.4);
      // a slow draw on the cigar every seven seconds
      const c = t % 7;
      const up = c < 2.4 ? Math.sin((c / 2.4) * Math.PI) : 0;
      b[B.armL].rotation.set(-0.35 - up * 0.55, 0, 0.25 + up * 0.1);
      b[B.foreL].rotation.set(-1.0 - up * 1.0, 0, -0.35 - up * 0.3);
      b[B.head].rotation.set(-0.05 + up * 0.05, 0.35 + Math.sin(t * 0.21) * 0.25, 0);
      (ember.material as THREE.MeshBasicMaterial).color.setRGB(1, 0.35, 0.08).multiplyScalar(4 + up * 18);
      ember.getWorldPosition(town.cigar);
    });
  }

  // --- The waiter, between the door and the tables, tray held high. ----------------------------------------------
  {
    const f = makeFigure({ jacket: 0xece6da, trousers: 0x141414, shirt: 0xffffff, tie: 0x111111, bowtie: true }, mat);
    group.add(f.mesh);
    pickables.push(f.mesh);
    const tray = new THREE.Group();
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.012, 18), new THREE.MeshStandardMaterial({ color: 0xc0c0c0, metalness: 0.9, roughness: 0.3 }));
    const glassA = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.02, 0.09, 8), new THREE.MeshStandardMaterial({ color: 0xffd27a, roughness: 0.1, emissive: 0x3a2000 }));
    glassA.position.set(0.05, 0.05, 0.02);
    const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.2, 8), new THREE.MeshStandardMaterial({ color: 0x2a4a2a, roughness: 0.15 }));
    bottle.position.set(-0.06, 0.1, -0.02);
    tray.add(disc, glassA, bottle);
    tray.position.set(0, -0.62, 0.02);
    attach(f.bones[B.foreL], tray);
    const door = town.door ?? new THREE.Vector3(1.0, SIDEWALK_Y, FACADE_Z + 0.2);
    const route = [
      new THREE.Vector3(door.x, SIDEWALK_Y, FACADE_Z + 0.35),
      new THREE.Vector3(door.x - 0.4, SIDEWALK_Y, -3.55),
      new THREE.Vector3(-1.45, SIDEWALK_Y, -3.45),
      new THREE.Vector3(door.x - 0.4, SIDEWALK_Y, -3.55),
      new THREE.Vector3(door.x, SIDEWALK_Y, FACADE_Z + 0.35),
      new THREE.Vector3(2.35, SIDEWALK_Y, -3.45),
    ];
    const pauses = [2.5, 0, 3.5, 0, 2.0, 3.5];
    let leg = 0;
    let u = 0;
    let wait = 1;
    let heading = Math.PI;
    let walkPhase = 0;
    const pos = route[0].clone();
    anims.push((_t, dt) => {
      const b = f.bones;
      f.rest();
      let moving = false;
      if (wait > 0) wait -= dt;
      else {
        const a = route[leg];
        const c = route[(leg + 1) % route.length];
        const len = a.distanceTo(c);
        u += (dt * 0.65) / Math.max(0.01, len);
        if (u >= 1) {
          u = 0;
          leg = (leg + 1) % route.length;
          wait = pauses[leg];
        }
        pos.copy(a).lerp(c, Math.min(1, u));
        const want = Math.atan2(c.x - a.x, c.z - a.z);
        let d = want - heading;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        heading += d * Math.min(1, dt * 8);
        moving = true;
      }
      if (!moving) {
        // face the table (or the door) while pausing
        const want = leg === 2 ? Math.atan2(-2.0 - pos.x, -3.75 - pos.z) : leg === 5 ? Math.atan2(2.9 - pos.x, -3.8 - pos.z) : Math.PI;
        let d = want - heading;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        heading += d * Math.min(1, dt * 4);
      }
      walkPhase += dt * (moving ? 7.5 : 0);
      const sw = moving ? Math.sin(walkPhase) : 0;
      f.mesh.position.set(pos.x, pos.y + Math.abs(Math.cos(walkPhase)) * 0.02 * (moving ? 1 : 0), pos.z);
      f.mesh.rotation.y = heading;
      b[B.thighL].rotation.x = sw * 0.4;
      b[B.thighR].rotation.x = -sw * 0.4;
      b[B.shinL].rotation.x = Math.max(0, -Math.sin(walkPhase - 0.6)) * 0.6 * (moving ? 1 : 0);
      b[B.shinR].rotation.x = Math.max(0, Math.sin(walkPhase - 0.6)) * 0.6 * (moving ? 1 : 0);
      b[B.armR].rotation.x = sw * 0.35;
      b[B.foreR].rotation.x = -0.2;
      b[B.armL].rotation.set(-0.3, 0, 0.5);
      b[B.foreL].rotation.set(-1.9, 0, 0.1);
      b[B.spine].rotation.x = moving ? 0.04 : wait > 0.5 && (leg === 2 || leg === 5) ? 0.25 : 0;
      b[B.head].rotation.y = moving ? 0 : Math.sin(_t * 0.7) * 0.3;
    });
  }

  // --- A patron at the first café table, taking a drink now and then. ---------------------------------------------
  {
    const f = makeFigure({ jacket: 0x5a3a28, trousers: 0x4a3020, shirt: 0xd8d0c0, tie: 0x2a4a6a, hat: 'none' }, mat);
    const c = town.chairA ?? new THREE.Vector3(-1.5, SIDEWALK_Y + 0.48, -3.6);
    const tbl = town.tableA ?? new THREE.Vector3(-2.0, SIDEWALK_Y + 0.78, -3.75);
    const face = Math.atan2(tbl.x - c.x, tbl.z - c.z);
    place(f, c.x, c.y - 0.92 + 0.02, c.z, face);
    const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.022, 0.1, 8), new THREE.MeshStandardMaterial({ color: 0xc87a30, roughness: 0.1, emissive: 0x2a1000 }));
    glass.position.set(0, -0.62, 0.03);
    attach(f.bones[B.foreR], glass);
    anims.push((t) => {
      const b = f.bones;
      f.rest();
      sitThighs(b);
      b[B.thighL].rotation.y = 0.12;
      b[B.thighR].rotation.y = -0.12;
      const c2 = (t + 3) % 9;
      const sip = c2 < 2.5 ? Math.sin((c2 / 2.5) * Math.PI) : 0;
      b[B.armR].rotation.set(-0.7 - sip * 0.5, 0, -0.1);
      b[B.foreR].rotation.set(-0.9 - sip * 1.0, 0, 0.3 + sip * 0.2);
      b[B.armL].rotation.set(-0.6, 0, 0.1);
      b[B.foreL].rotation.set(-0.8, 0, -0.3);
      b[B.head].rotation.set(-sip * 0.25 + 0.05, Math.sin(t * 0.3) * 0.5 + 0.2, 0);
      b[B.spine].rotation.x = 0.1;
    });
  }

  // --- A mourner at the ofrenda, under a dark rebozo, with a bunch of marigolds. ----------------------------------
  {
    const f = makeFigure({ jacket: 0, trousers: 0, dress: 0x1c1a22, ruffle: 0x3a2040, hat: 'rebozo', hatColor: 0x3a2040, scale: 0.93 }, mat);
    place(f, 7.75, SIDEWALK_Y, -5.75, Math.PI + 0.1);
    const bunch = new THREE.Group();
    const r = rng(9);
    for (let k = 0; k < 6; k++) {
      const fl = new THREE.Mesh(new THREE.IcosahedronGeometry(0.04, 1), new THREE.MeshStandardMaterial({ color: new THREE.Color().setHSL(0.08, 0.95, 0.45), roughness: 0.8 }));
      fl.position.set((r() - 0.5) * 0.08, -0.66 + r() * 0.05, 0.06 + (r() - 0.5) * 0.06);
      bunch.add(fl);
    }
    attach(f.bones[B.foreL], bunch);
    anims.push((t) => {
      const b = f.bones;
      f.rest();
      b[B.head].rotation.x = 0.35 + Math.sin(t * 0.4) * 0.03;
      b[B.chest].rotation.x = 0.08 + Math.sin(t * 0.9) * 0.015;
      b[B.armL].rotation.set(-0.55, 0, -0.15);
      b[B.foreL].rotation.set(-1.1, 0, -0.5);
      b[B.armR].rotation.set(-0.45, 0, 0.2);
      b[B.foreR].rotation.set(-1.0, 0, 0.55);
    });
  }

  // --- The bartender behind the bar, polishing a glass. -----------------------------------------------------------
  {
    const f = makeFigure({ jacket: 0x1a1a1a, trousers: 0x1a1a1a, shirt: 0xf0ece4, tie: 0x8a1a1a, bowtie: true, rolled: true }, mat);
    const s = town.bartender ?? new THREE.Vector3(1.6, SIDEWALK_Y, -8.75);
    place(f, s.x, s.y, s.z, 0);
    anims.push((t) => {
      const b = f.bones;
      f.rest();
      const a = t * 3.2;
      b[B.armL].rotation.set(-0.7, 0, -0.2);
      b[B.foreL].rotation.set(-1.1, 0, -0.6);
      b[B.armR].rotation.set(-0.7 + Math.sin(a) * 0.08, 0, 0.2 + Math.cos(a) * 0.08);
      b[B.foreR].rotation.set(-1.1, 0, 0.6 + Math.sin(a) * 0.1);
      b[B.head].rotation.set(0.25, Math.sin(t * 0.25) * 0.5, 0);
    });
  }

  // --- A black cat on the barrel, tail curling. -----------------------------------------------------------------------
  {
    const s = harbour.catBarrel ?? new THREE.Vector3(-7.45, QUAY_Y + 0.72, -2.4);
    const cat = new THREE.Group();
    const fur = new THREE.MeshStandardMaterial({ color: 0x0c0b0b, roughness: 0.8 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 10).scale(0.85, 1.15, 1.1), fur);
    body.position.set(0, 0.1, 0);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 10), fur);
    head.position.set(0, 0.24, 0.05);
    for (const sx of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.05, 4), fur);
      ear.position.set(sx * 0.03, 0.045, -0.005);
      ear.rotation.z = -sx * 0.25;
      head.add(ear);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.009, 6, 4), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.7, 1.0, 0.25).multiplyScalar(2.5) }));
      eye.position.set(sx * 0.022, 0.01, 0.05);
      head.add(eye);
    }
    const tail = new THREE.Group();
    tail.position.set(0, 0.04, -0.09);
    const segs: THREE.Object3D[] = [];
    let parent: THREE.Object3D = tail;
    for (let k = 0; k < 7; k++) {
      const seg = new THREE.Mesh(new THREE.CapsuleGeometry(0.012, 0.035, 2, 5), fur);
      seg.position.y = k === 0 ? 0 : 0.045;
      seg.rotation.x = -0.3;
      parent.add(seg);
      segs.push(seg);
      parent = seg;
    }
    tail.rotation.x = -1.2;
    cat.add(body, head, tail);
    cat.position.copy(s);
    cat.rotation.y = 0.8;
    cat.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.castShadow = true;
    });
    group.add(cat);
    anims.push((t) => {
      segs.forEach((sg, k) => {
        sg.rotation.z = Math.sin(t * 1.3 - k * 0.6) * 0.25;
      });
      head.rotation.y = Math.sin(t * 0.37) * 0.6 + (Math.sin(t * 0.11) > 0.8 ? 0.6 : 0);
    });
  }

  void props;
  void boxUp;
  return {
    group,
    pickables,
    update(t: number, dt: number) {
      for (const a of anims) a(t, dt);
    },
  };
}
