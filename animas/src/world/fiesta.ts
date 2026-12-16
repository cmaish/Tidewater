import * as THREE from 'three';
import { Batch, M, boxUp, catenary, clamp, lathe, tubeAlong } from '../kit';
import { makeTranslucent, type Materials } from '../materials';
import { LAYER_FX, type SharedUniforms } from '../pipeline';
import { frondTexture, papelPicadoTexture, rng } from '../textures';
import { FACADE_Z, HOTEL_Z, PIER, QUAY_Y, QUAY_Z, SIDEWALK_Y } from './layout';
import type { Lights } from './lights';
import { atlasUV, type SignAtlas } from '../scenes/puerto/art';

export interface Fiesta {
  group: THREE.Group;
  pickables: THREE.Object3D[];
  spots: Record<string, THREE.Vector3>;
  update(t: number, dt: number): void;
}

export const PAPEL_COLORS = [0xff2e88, 0xff8a00, 0xffd200, 0x00b8c4, 0x8e44ff, 0x2ecc71, 0xff3b3b, 0xffffff];

/** Candle flames: camera-facing quads, teardrop-shaped, flickering, very bright at the core. */
export class Flames {
  readonly mesh: THREE.Mesh;
  private offsets: number[] = [];
  private sizes: number[] = [];
  private seeds: number[] = [];

  constructor(private shared: SharedUniforms) {
    this.mesh = new THREE.Mesh(new THREE.InstancedBufferGeometry(), new THREE.ShaderMaterial());
  }

  add(p: THREE.Vector3, size = 1): void {
    this.offsets.push(p.x, p.y, p.z);
    this.sizes.push(size);
    this.seeds.push(Math.random() * 100);
  }

  build(): THREE.Mesh {
    const g = this.mesh.geometry as THREE.InstancedBufferGeometry;
    const quad = new THREE.PlaneGeometry(1, 1);
    g.index = quad.index;
    g.setAttribute('position', quad.attributes.position);
    g.setAttribute('uv', quad.attributes.uv);
    g.setAttribute('aOffset', new THREE.InstancedBufferAttribute(new Float32Array(this.offsets), 3));
    g.setAttribute('aSize', new THREE.InstancedBufferAttribute(new Float32Array(this.sizes), 1));
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(new Float32Array(this.seeds), 1));
    g.instanceCount = this.sizes.length;
    this.mesh.material = new THREE.ShaderMaterial({
      uniforms: { uTime: this.shared.uTime },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
attribute vec3 aOffset;
attribute float aSize;
attribute float aSeed;
uniform float uTime;
varying vec2 vUv;
varying float vFlick;
void main() {
  vUv = uv;
  float t = uTime * 1.0 + aSeed;
  float flick = 0.85 + 0.1 * sin(t * 13.0) + 0.08 * sin(t * 23.0 + 1.3) + 0.05 * sin(t * 37.0);
  vFlick = flick;
  vec4 c = viewMatrix * vec4(aOffset, 1.0);
  float w = 0.045 * aSize;
  float h = 0.11 * aSize * flick;
  // the tip leans with the draught
  float lean = (uv.y) * (sin(t * 2.1) * 0.25 + sin(t * 5.3) * 0.12) * w;
  c.xy += vec2(position.x * w + lean, (position.y + 0.5) * h);
  gl_Position = projectionMatrix * c;
}`,
      fragmentShader: /* glsl */ `
varying vec2 vUv;
varying float vFlick;
void main() {
  vec2 p = vUv - vec2(0.5, 0.0);
  float y = vUv.y;
  // teardrop: wide near the base, a point at the top
  float width = 0.5 * sqrt(max(0.0, y)) * (1.0 - y) * 1.9;
  float d = abs(p.x) / max(width, 0.001);
  float body = smoothstep(1.0, 0.35, d) * smoothstep(0.0, 0.12, y) * smoothstep(1.0, 0.55, y);
  float core = smoothstep(0.6, 0.0, d) * smoothstep(0.05, 0.25, y) * smoothstep(0.75, 0.3, y);
  vec3 col = vec3(3.2, 1.15, 0.28) * body + vec3(5.0, 3.6, 1.8) * core;
  // a blue root at the wick
  col += vec3(0.15, 0.25, 1.0) * smoothstep(0.25, 0.0, y) * smoothstep(1.0, 0.2, d) * 0.6;
  gl_FragColor = vec4(col * vFlick * 2.4, 1.0);
}`,
    });
    this.mesh.layers.set(LAYER_FX);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 7;
    return this.mesh;
  }
}

/** Marigold pom-poms (cempasúchil) as one instanced mesh. */
export class Marigolds {
  private mats: THREE.Matrix4[] = [];
  private cols: THREE.Color[] = [];
  private r = rng(71);
  add(p: THREE.Vector3, s = 1): void {
    const r = this.r;
    this.mats.push(M(p.x, p.y, p.z, r() * 6, r() * 0.6, r() * 0.6, s * (0.9 + r() * 0.25)));
    this.cols.push(new THREE.Color().setHSL(0.07 + r() * 0.045, 0.95, 0.42 + r() * 0.1));
  }
  build(): THREE.InstancedMesh {
    const g = new THREE.IcosahedronGeometry(0.075, 2);
    const pos = g.attributes.position as THREE.BufferAttribute;
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      // ruffled petals
      const n = Math.sin(v.x * 140) * Math.sin(v.y * 130) * Math.sin(v.z * 150);
      v.multiplyScalar(1 + n * 0.16);
      if (v.y < -0.03) v.y = -0.03;
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    g.computeVertexNormals();
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });
    makeTranslucent(m, 0.06);
    const mesh = new THREE.InstancedMesh(g, m, this.mats.length);
    this.mats.forEach((mm, i) => {
      mesh.setMatrixAt(i, mm);
      mesh.setColorAt(i, this.cols[i]);
    });
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }
}

/**
 * Papel picado: cut-paper flags hung along strings between pairs of points (each with its sag), as one mesh whose
 * paper sways in the vertex shader. The strings themselves go into `wire`.
 */
export function papelPicado(strings: [THREE.Vector3, THREE.Vector3, number][], shared: SharedUniforms, wire: Batch, r: () => number = rng(303)): THREE.Mesh {
  const P: number[] = [];
  const N: number[] = [];
  const UV: number[] = [];
  const C: number[] = [];
  const SW: number[] = [];
  const PH: number[] = [];
  const idx: number[] = [];
  const fw = 0.3;
  const fh = 0.38;
  let flagCount = 0;
  for (const [a, b, sag] of strings) {
    const pts = catenary(a, b, sag, 40);
    wire.add(tubeAlong(pts, 0.006, 3));
    const len = a.distanceTo(b);
    const n = Math.floor(len / 0.37);
    const dir = b.clone().sub(a);
    dir.y = 0;
    dir.normalize();
    for (let i = 1; i < n; i++) {
      const t = i / n;
      const p = a.clone().lerp(b, t);
      p.y -= sag * 4 * t * (1 - t);
      const design = Math.floor(r() * 4);
      const col = new THREE.Color(PAPEL_COLORS[flagCount % PAPEL_COLORS.length]);
      const phase = r() * 6.28;
      const base = P.length / 3;
      const nrm = new THREE.Vector3(-dir.z, 0, dir.x);
      for (const [cx, cy] of [
        [0, 0],
        [1, 0],
        [0, 1],
        [1, 1],
      ]) {
        const q = p.clone().addScaledVector(dir, (cx - 0.5) * fw);
        q.y -= cy * fh;
        P.push(q.x, q.y, q.z);
        N.push(nrm.x, nrm.y, nrm.z);
        UV.push((design + cx) / 4, 1 - cy);
        C.push(col.r, col.g, col.b);
        SW.push(cy);
        PH.push(phase);
      }
      idx.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
      flagCount++;
    }
  }
  const flagG = new THREE.BufferGeometry();
  flagG.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  flagG.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  flagG.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
  flagG.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  flagG.setAttribute('aSway', new THREE.Float32BufferAttribute(SW, 1));
  flagG.setAttribute('aPhase', new THREE.Float32BufferAttribute(PH, 1));
  flagG.setIndex(idx);
  const papelTex = papelPicadoTexture();
  const papelMat = new THREE.MeshStandardMaterial({ map: papelTex, vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.75 });
  papelMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = shared.uTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nattribute float aSway;\nattribute float aPhase;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float gust = 0.6 + 0.4 * sin(uTime * 0.31 + position.x * 0.05);
        float sw = aSway * aSway;
        transformed += objectNormal * sin(uTime * 2.3 + aPhase) * 0.07 * sw * gust;
        transformed.y += sin(uTime * 3.1 + aPhase * 1.7) * 0.01 * sw;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uTranslucency;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * 0.05;');
  };
  papelMat.customProgramCacheKey = () => 'papel';
  const papel = new THREE.Mesh(flagG, papelMat);
  papel.castShadow = true;
  papel.receiveShadow = true;
  papel.frustumCulled = false;
  return papel;
}

/** A string of festoon bulbs from a to b: wire and sockets into `wire`, the bulbs (every fifth warmer) into `bulbs`. */
export function festoon(a: THREE.Vector3, b: THREE.Vector3, sag: number, wire: Batch, bulbs: Batch, spacing = 0.32): void {
  const pts = catenary(a, b, sag, 30);
  wire.add(tubeAlong(pts, 0.006, 3));
  const n = Math.floor(a.distanceTo(b) / spacing);
  for (let i = 1; i < n; i++) {
    const t = i / n;
    const p = a.clone().lerp(b, t);
    p.y -= sag * 4 * t * (1 - t) + 0.06;
    bulbs.add(new THREE.SphereGeometry(0.038, 8, 6), M(p.x, p.y, p.z), { color: i % 5 === 0 ? 0xff9a6a : 0xffffff });
    wire.add(new THREE.CylinderGeometry(0.012, 0.012, 0.04, 5), M(p.x, p.y + 0.045, p.z));
  }
}

export function buildFiesta(mats: Materials, lights: Lights, shared: SharedUniforms, signs?: { batch: Batch; atlas: SignAtlas }): Fiesta {
  const group = new THREE.Group();
  const pickables: THREE.Object3D[] = [];
  const spots: Record<string, THREE.Vector3> = {};
  const r = rng(303);
  const wood = new Batch();
  const wire = new Batch();
  const bulbs = new Batch();
  const cloth = new Batch();
  const wax = new Batch();
  const clay = new Batch();
  const jars = new Batch();
  const sugar = new Batch();
  const flames = new Flames(shared);
  const flowers = new Marigolds();
  // Tiny papel picado on the altar's tiers (filled in while building the tiers).
  const fringe: [THREE.BufferGeometry, THREE.Matrix4, number][] = [];

  // --- Poles along the quay edge, and the strings between them and the buildings -------------------------------
  const poleZ = 0.0;
  const poleTop = QUAY_Y + 4.75;
  const poles = [-6.2, -0.4, 4.4].map((x) => new THREE.Vector3(x, poleTop, poleZ));
  for (const p of poles) {
    wood.add(new THREE.CylinderGeometry(0.06, 0.08, poleTop - QUAY_Y, 8), M(p.x, (poleTop + QUAY_Y) / 2, p.z), { uv: 1.2, color: 0x6a5240 });
    wood.add(new THREE.CylinderGeometry(0.1, 0.1, 0.05, 8), M(p.x, poleTop + 0.02, p.z), { color: 0x3a2a1c });
  }
  const facadeY = 4.95;
  const F1 = new THREE.Vector3(-2.2, facadeY, FACADE_Z + 0.03);
  const F2 = new THREE.Vector3(3.3, facadeY, FACADE_Z + 0.03);
  const H1 = new THREE.Vector3(-7.4, facadeY, HOTEL_Z + 0.03);
  const E1 = new THREE.Vector3(6.03, facadeY, -7.2);
  const plazaLampTop = new THREE.Vector3(8.6, SIDEWALK_Y + 3.75, -2.7);
  const strings: [THREE.Vector3, THREE.Vector3, number][] = [
    [H1, poles[0], 0.55],
    [F1, poles[0], 0.6],
    [F1, poles[1], 0.55],
    [F2, poles[1], 0.6],
    [F2, poles[2], 0.5],
    [E1, plazaLampTop, 0.35],
  ];

  // Papel picado: flags hung along each string (one mesh; the paper sways in the vertex shader).
  const papel = papelPicado(strings, shared, wire, r);
  const papelTex = (papel.material as THREE.MeshStandardMaterial).map as THREE.Texture;
  group.add(papel);

  // Festoon bulbs along the quay between the poles, and from the hotel to the first pole.
  const festoons: [THREE.Vector3, THREE.Vector3, number][] = [
    [poles[0].clone().setY(poleTop - 0.25), poles[1].clone().setY(poleTop - 0.25), 0.45],
    [poles[1].clone().setY(poleTop - 0.25), poles[2].clone().setY(poleTop - 0.25), 0.45],
    [new THREE.Vector3(-9.6, 4.7, HOTEL_Z + 0.03), poles[0].clone().setY(poleTop - 0.25), 0.4],
  ];
  for (const [a, b, sag] of festoons) festoon(a, b, sag, wire, bulbs);

  // --- The ofrenda in the plaza ------------------------------------------------------------------------------------
  const O = new THREE.Vector3(7.95, SIDEWALK_Y, -6.9);
  spots.ofrenda = O.clone();
  const tiers: [number, number, number][] = [
    [2.6, 0.42, 1.25],
    [2.1, 0.84, 0.9],
    [1.5, 1.26, 0.55],
  ];
  for (const [w, top, d] of tiers) {
    const z = O.z - 0.6 + (1.25 - d) * -0.45 + d / 2 - 0.0;
    cloth.add(boxUp(w, top, d), M(O.x, O.y, z), { color: top < 0.5 ? 0x5a2a6e : top < 1 ? 0xe8e0d0 : 0x5a2a6e });
    // a fringe of tiny papel picado along each tier's front edge
    for (let x = -w / 2 + 0.09; x < w / 2 - 0.05; x += 0.16) {
      const g = new THREE.PlaneGeometry(0.14, 0.16);
      const uv = g.attributes.uv as THREE.BufferAttribute;
      const k = Math.floor(r() * 4);
      for (let i = 0; i < uv.count; i++) uv.setX(i, (k + uv.getX(i)) / 4);
      fringe.push([g, M(O.x + x, O.y + top - 0.08, z + d / 2 + 0.006), PAPEL_COLORS[Math.floor(r() * 7)]]);
    }
    // candles along the tier
    const nC = Math.round(w / 0.22);
    for (let i = 0; i < nC; i++) {
      const x = O.x - w / 2 + 0.12 + (i / (nC - 1)) * (w - 0.24);
      const zz = z + d / 2 - 0.12 - (i % 2) * 0.08;
      const h = 0.18 + r() * 0.22;
      const wc = new THREE.Color(0xf2e6cc).multiplyScalar(0.9 + r() * 0.1);
      wax.add(new THREE.CylinderGeometry(0.03, 0.032, h, 8), M(x, O.y + top + h / 2, zz), { color: wc });
      // wax run down the sides and pooled at the foot
      for (let k = 0; k < 2; k++) {
        const a = r() * Math.PI * 2;
        const dl = h * (0.25 + r() * 0.45);
        wax.add(new THREE.CapsuleGeometry(0.007, dl, 2, 4), M(x + Math.cos(a) * 0.03, O.y + top + h - dl / 2 - 0.01, zz + Math.sin(a) * 0.03), { color: wc });
      }
      wax.add(new THREE.CylinderGeometry(0.05 + r() * 0.02, 0.055, 0.008, 10), M(x, O.y + top + 0.004, zz), { color: wc });
      flames.add(new THREE.Vector3(x, O.y + top + h + 0.005, zz), 0.8 + r() * 0.3);
    }
  }
  // Photographs in frames, sugar skulls, bread, a glass of water, marigold vases.
  let photoIndex = 0;
  for (const [x, y, z, w, h] of [
    [-0.35, 1.26, -7.45, 0.26, 0.34],
    [0.3, 1.26, -7.45, 0.22, 0.3],
    [-0.75, 0.84, -7.25, 0.2, 0.26],
    [0.7, 0.84, -7.25, 0.24, 0.2],
  ]) {
    clay.add(new THREE.BoxGeometry(w + 0.04, h + 0.04, 0.025), M(O.x + x, O.y + y + h / 2 + 0.02, z, 0, -0.12), { color: 0x9a7a3a });
    const k = photoIndex++ % 4;
    if (signs) signs.batch.add(atlasUV(new THREE.PlaneGeometry(w - 0.02, h - 0.02), signs.atlas.regions[`photo${k}`]), M(O.x + x, O.y + y + h / 2 + 0.02, z, 0, -0.12).multiply(M(0, 0, 0.0135)));
    else clay.add(new THREE.BoxGeometry(w - 0.02, h - 0.02, 0.01), M(O.x + x, O.y + y + h / 2 + 0.02, z + 0.012, 0, -0.12), { color: 0xcfc2a0 });
    // a strut behind, holding it up
    clay.add(new THREE.BoxGeometry(0.02, h * 0.8, 0.01), M(O.x + x, O.y + y + h * 0.4, z - 0.06, 0, 0.35), { color: 0x6a5a3a });
  }
  for (let i = 0; i < 7; i++) {
    const x = O.x - 1.05 + i * 0.35;
    const z = O.z + 0.2;
    sugar.add(new THREE.SphereGeometry(0.06, 10, 8).scale(1, 0.9, 1.05), M(x, O.y + 0.42 + 0.055, z), { color: 0xf4efe6 });
    for (const dx of [-0.022, 0.022]) sugar.add(new THREE.SphereGeometry(0.016, 6, 4), M(x + dx, O.y + 0.42 + 0.065, z + 0.05), { color: [0x1aa0c8, 0xe0287a, 0x2ab050, 0xf0a020][i % 4] });
  }
  for (const x of [-0.6, 0.6]) {
    clay.add(new THREE.SphereGeometry(0.12, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), M(O.x + x, O.y + 0.84, O.z - 0.05), { color: 0xb07a3a });
    for (let k = 0; k < 4; k++) clay.add(new THREE.CapsuleGeometry(0.012, 0.12, 2, 4).rotateZ(Math.PI / 2), M(O.x + x, O.y + 0.84 + 0.08, O.z - 0.05, (k * Math.PI) / 4), { color: 0x9a6a30 });
  }
  jars.add(new THREE.CylinderGeometry(0.04, 0.035, 0.12, 10), M(O.x + 0.2, O.y + 1.26 + 0.06, O.z - 0.45), { color: 0xaaccdd });
  for (const sx of [-1, 1]) {
    const vx = O.x + sx * 1.15;
    const vz = O.z - 0.15;
    clay.add(lathe([[0, 0], [0.12, 0], [0.16, 0.12], [0.1, 0.32], [0.12, 0.38], [0, 0.38]], 14), M(vx, O.y, vz), { color: 0x9a4a2a });
    for (let k = 0; k < 9; k++) flowers.add(new THREE.Vector3(vx + (r() - 0.5) * 0.3, O.y + 0.45 + r() * 0.25, vz + (r() - 0.5) * 0.3), 1.1);
  }
  // Marigold arch over the altar.
  const archR = 1.4;
  for (let i = 0; i <= 70; i++) {
    const a = (i / 70) * Math.PI;
    const x = O.x + Math.cos(a) * archR;
    const y = O.y + 1.45 + Math.sin(a) * archR * 0.95;
    for (let k = 0; k < 2; k++) flowers.add(new THREE.Vector3(x + (r() - 0.5) * 0.06, y + (r() - 0.5) * 0.06, O.z - 0.62 + (k - 0.5) * 0.09), 0.9);
  }
  wood.add(new THREE.TorusGeometry(archR, 0.025, 5, 32, Math.PI).scale(1, 0.95, 1), M(O.x, O.y + 1.45, O.z - 0.62), { color: 0x6a5a3a });
  for (const sx of [-1, 1]) wood.add(new THREE.CylinderGeometry(0.03, 0.03, 1.45, 5), M(O.x + sx * archR, O.y + 0.72, O.z - 0.62), { color: 0x6a5a3a });
  // Copal burner on the ground before the altar.
  clay.add(lathe([[0, 0], [0.06, 0], [0.05, 0.1], [0.12, 0.2], [0.13, 0.24], [0, 0.22]], 12), M(O.x + 0.55, O.y, O.z + 0.55), { color: 0x8a4a2a });
  spots.copal = new THREE.Vector3(O.x + 0.55, O.y + 0.25, O.z + 0.55);

  // Bread of the dead on the middle tier: domed loaves with bone-shaped ridges and a knob on top, sugared.
  const bread = (x: number, y: number, z: number, s = 1) => {
    clay.add(new THREE.SphereGeometry(0.09 * s, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.62, 1), M(x, y, z), { color: 0xa0602a });
    for (let k = 0; k < 4; k++) clay.add(new THREE.CapsuleGeometry(0.011 * s, 0.1 * s, 2, 5).rotateZ(Math.PI / 2 - 0.45), M(x, y + 0.03 * s, z, (k * Math.PI) / 2).multiply(M(0.045 * s, 0, 0)), { color: 0x8a4a1a });
    clay.add(new THREE.SphereGeometry(0.022 * s, 8, 6), M(x, y + 0.058 * s, z), { color: 0x8a4a1a });
  };
  bread(O.x - 0.28, O.y + 0.84, -7.1);
  bread(O.x + 0.32, O.y + 0.84, -7.08, 0.9);
  // Floor offerings either side of the altar: oranges and bread on a palm mat, a clay jug and cups, bananas.
  const matG = new THREE.PlaneGeometry(0.72, 0.5).rotateX(-Math.PI / 2);
  cloth.add(matG, M(O.x - 1.15, O.y + 0.004, -6.1, 0.15), { color: 0xb89a5a });
  cloth.add(matG, M(O.x + 1.2, O.y + 0.004, -6.1, -0.2), { color: 0xa88a4a });
  for (const [dx, dy, dz] of [
    [-0.08, 0, 0],
    [0.04, 0, 0.06],
    [0.06, 0, -0.07],
    [-0.04, 0, -0.08],
    [0.0, 0.075, -0.01],
  ])
    clay.add(new THREE.SphereGeometry(0.045, 10, 8), M(O.x - 1.3 + dx, O.y + 0.045 + dy, -6.1 + dz), { color: 0xe07a10 });
  clay.add(new THREE.CylinderGeometry(0.15, 0.11, 0.08, 14, 1, true), M(O.x - 0.98, O.y + 0.04, -6.05), { color: 0x9a7a4a });
  for (let k = 0; k < 3; k++) bread(O.x - 0.98 + (k - 1) * 0.07, O.y + 0.06, -6.05 + (k % 2) * 0.04, 0.55);
  clay.add(lathe([[0, 0], [0.06, 0], [0.09, 0.08], [0.07, 0.17], [0.04, 0.2], [0.045, 0.24], [0, 0.24]], 12), M(O.x + 1.05, O.y, -6.15), { color: 0x9a4a2a });
  for (const dx of [0.2, 0.3]) clay.add(lathe([[0, 0], [0.03, 0], [0.04, 0.07], [0, 0.07]], 10), M(O.x + 1.05 + dx, O.y, -6.0 + dx * 0.3), { color: 0x8a3a1a });
  for (let k = 0; k < 4; k++) clay.add(new THREE.CapsuleGeometry(0.018, 0.12, 2, 6).rotateZ(Math.PI / 2), M(O.x + 1.38, O.y + 0.025, -6.2, k * 0.35 - 0.5).multiply(M(0.06, 0, 0, 0, 0, 0.3)), { color: 0xd8c030 });
  // Tall church candles in clay holders at the front corners.
  for (const sx of [-1, 1]) {
    const cx = O.x + sx * 1.32;
    const cz = -6.42;
    clay.add(lathe([[0, 0], [0.09, 0], [0.07, 0.06], [0.05, 0.1], [0.07, 0.14], [0, 0.14]], 12), M(cx, O.y, cz), { color: 0x7a3a1a });
    const ch = 0.62;
    wax.add(new THREE.CylinderGeometry(0.04, 0.042, ch, 10), M(cx, O.y + 0.14 + ch / 2, cz), { color: 0xf4ead4 });
    for (let k = 0; k < 3; k++) wax.add(new THREE.CapsuleGeometry(0.008, 0.1 + r() * 0.15, 2, 4), M(cx + Math.cos(k * 2.2) * 0.04, O.y + 0.14 + ch - 0.12 - r() * 0.1, cz + Math.sin(k * 2.2) * 0.04), { color: 0xf4ead4 });
    flames.add(new THREE.Vector3(cx, O.y + 0.14 + ch + 0.005, cz), 1.1);
  }
  // Sugar cane tied to the arch posts, leaves fanning at the top.
  for (const sx of [-1, 1]) {
    for (let k = 0; k < 2; k++) {
      const x = O.x + sx * (archR + 0.06 + k * 0.05);
      const z = O.z - 0.55 + k * 0.08;
      const lean = sx * (0.05 + k * 0.04);
      const hgt = 2.3 + k * 0.2;
      const m = M(x, O.y, z, 0, 0, lean);
      for (let y = 0; y < hgt; y += 0.22) wood.add(new THREE.CylinderGeometry(0.02, 0.022, 0.21, 6), m.clone().multiply(M(0, y + 0.105, 0)), { color: 0x8a9a3a });
      for (let j = 0; j < 5; j++) {
        const leaf = new THREE.PlaneGeometry(0.05, 0.55, 1, 3).translate(0, 0.27, 0);
        wood.add(leaf, m.clone().multiply(M(0, hgt, 0, j * 1.3, 0, (j % 2 ? 1 : -1) * (0.5 + r() * 0.4))), { color: 0x5a7a2a });
      }
    }
  }
  // A little clay incense burner on the top tier: copal smoke curls up past the photographs.
  clay.add(lathe([[0, 0], [0.035, 0], [0.03, 0.04], [0.06, 0.08], [0.065, 0.1], [0, 0.09]], 10), M(O.x, O.y + 1.26, -7.68), { color: 0x7a3a1a });
  spots.incense = new THREE.Vector3(O.x, O.y + 1.37, -7.68);

  // A path of petals from the altar out to the street, and veladoras along it.
  const petalMats: THREE.Matrix4[] = [];
  const petalCols: THREE.Color[] = [];
  const pathPts: THREE.Vector3[] = [];
  for (let i = 0; i <= 20; i++) {
    const t = i / 20;
    pathPts.push(new THREE.Vector3(O.x - 0.3 - t * 2.6 + Math.sin(t * 5) * 0.25, 0, O.z + 0.8 + t * 3.9));
  }
  for (let i = 0; i < 700; i++) {
    const t = r();
    const k = Math.min(19, Math.floor(t * 20));
    const p = pathPts[k].clone().lerp(pathPts[k + 1], t * 20 - k);
    const spread = 0.35 + t * 0.2;
    const x = p.x + (r() - 0.5) * spread * 2 * (0.4 + r());
    const z = p.z + (r() - 0.5) * spread;
    const y = z > -3.1 ? QUAY_Y + 0.006 : SIDEWALK_Y + 0.006;
    petalMats.push(M(x, y, z, r() * 6, -Math.PI / 2 + (r() - 0.5) * 0.4, (r() - 0.5) * 0.4));
    petalCols.push(new THREE.Color().setHSL(0.06 + r() * 0.05, 0.95, 0.38 + r() * 0.12));
  }
  // and scattered under the strings, where the wind has taken them
  for (let i = 0; i < 260; i++) {
    const x = -9 + r() * 15;
    const z = -2.9 + r() * 2.9;
    petalMats.push(M(x, QUAY_Y + 0.006, z, r() * 6, -Math.PI / 2 + (r() - 0.5) * 0.4, (r() - 0.5) * 0.4));
    petalCols.push(new THREE.Color().setHSL(0.06 + r() * 0.05, 0.9, 0.36 + r() * 0.12));
  }
  const petalG = new THREE.CircleGeometry(0.028, 5);
  petalG.scale(1, 0.6, 1);
  const petalMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7, side: THREE.DoubleSide });
  const petals = new THREE.InstancedMesh(petalG, petalMat, petalMats.length);
  petalMats.forEach((m, i) => {
    petals.setMatrixAt(i, m);
    petals.setColorAt(i, petalCols[i]);
  });
  petals.receiveShadow = true;
  group.add(petals);

  // Veladoras: candles in coloured glass, along the petal path, the quay edge by the pier and the harbour steps.
  const glassCols = [0xd0202a, 0x7a2aa0, 0x2a8a3a, 0xe0a020, 0xe8e0d0, 0x1a6ad0];
  const veladora = (x: number, y: number, z: number) => {
    const c = glassCols[Math.floor(r() * glassCols.length)];
    jars.add(new THREE.CylinderGeometry(0.045, 0.045, 0.16, 10), M(x, y + 0.08, z), { color: c });
    flames.add(new THREE.Vector3(x, y + 0.155, z), 0.55);
  };
  for (let i = 1; i < 20; i += 2) {
    const p = pathPts[i];
    for (const s of [-1, 1]) {
      const x = p.x + s * 0.55;
      const z = p.z + (r() - 0.5) * 0.2;
      veladora(x, z > -3.1 ? QUAY_Y : SIDEWALK_Y, z);
    }
  }
  for (let x = PIER.x0 - 2.2; x < PIER.x1 + 2.0; x += 0.45 + r() * 0.3) if (x < PIER.x0 - 0.1 || x > PIER.x1 + 0.1) veladora(x, QUAY_Y + 0.06, QUAY_Z - 0.2 + (r() - 0.5) * 0.15);
  for (let i = 0; i < 9; i += 2) veladora(-4.3 - i * 0.42, QUAY_Y - 0.05 - (i + 1) * 0.17, QUAY_Z + 0.3);
  for (let z = QUAY_Z + 0.4; z < PIER.z1; z += 0.9) veladora(PIER.x1 - 0.12, PIER.deckY, z + r() * 0.2);
  // On the café tables.
  for (const [x, z] of [
    [-2.0, -3.75],
    [2.9, -3.8],
  ])
    veladora(x, SIDEWALK_Y + 0.76, z);

  // Pots of marigolds along the pavement, and at the door.
  for (const [x, z, s] of [
    [-0.15, -4.35, 1],
    [2.0, -4.35, 1],
    [-3.6, -4.75, 1.2],
    [-8.9, -4.7, 1.1],
    [6.4, -3.4, 1.3],
    [9.5, -3.4, 1.2],
  ]) {
    clay.add(lathe([[0, 0], [0.14 * s, 0], [0.19 * s, 0.24 * s], [0.21 * s, 0.27 * s], [0, 0.27 * s]], 14), M(x, SIDEWALK_Y, z), { color: 0xa0522d });
    for (let k = 0; k < 7; k++) flowers.add(new THREE.Vector3(x + (r() - 0.5) * 0.26 * s, SIDEWALK_Y + 0.3 * s + r() * 0.12, z + (r() - 0.5) * 0.26 * s), s);
  }
  // Marigolds on the hotel balconies.
  for (const x of [-8.75, -6.53, -4.3]) for (let k = 0; k < 5; k++) flowers.add(new THREE.Vector3(x + 0.38 + (r() - 0.5) * 0.12, 5.05 + 0.2 + r() * 0.08, HOTEL_Z + 0.38 + (r() - 0.5) * 0.12), 0.8);

  // --- A palm in the plaza ------------------------------------------------------------------------------------------
  const palmBase = new THREE.Vector3(9.0, SIDEWALK_Y, -8.9);
  const trunkPts: THREE.Vector3[] = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    trunkPts.push(new THREE.Vector3(palmBase.x - Math.sin(t * 1.4) * 0.9, palmBase.y + t * 6.8, palmBase.z + Math.sin(t * 1.2) * 0.6));
  }
  const trunkCurve = new THREE.CatmullRomCurve3(trunkPts);
  const trunk = new THREE.TubeGeometry(trunkCurve, 40, 0.17, 10, false);
  const tp = trunk.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < tp.count; i++) {
    const y = tp.getY(i) - palmBase.y;
    const ring = Math.pow(Math.abs(Math.sin(y * 9)), 3);
    const k = 1 + ring * 0.08 + Math.max(0, 1 - y / 0.6) * 0.35;
    const t = clamp(y / 6.8, 0, 1);
    const c = trunkCurve.getPoint(t);
    tp.setX(i, c.x + (tp.getX(i) - c.x) * k * (1 - t * 0.25));
    tp.setZ(i, c.z + (tp.getZ(i) - c.z) * k * (1 - t * 0.25));
  }
  trunk.computeVertexNormals();
  wood.add(trunk, null, { uv: 2.5, shade: (p, _n, c) => c.set(0x6e5c48).multiplyScalar(0.8 + Math.pow(Math.abs(Math.sin((p.y - palmBase.y) * 9)), 3) * 0.4) });
  const crown = trunkPts[12];
  for (let k = 0; k < 4; k++) wood.add(new THREE.SphereGeometry(0.11, 10, 8), M(crown.x + Math.cos(k * 1.6) * 0.16, crown.y - 0.15, crown.z + Math.sin(k * 1.6) * 0.16), { color: 0x4a3a20 });
  const frondG = new THREE.PlaneGeometry(0.9, 3.2, 1, 12);
  frondG.translate(0, 1.6, 0);
  const fp = frondG.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < fp.count; i++) {
    const y = fp.getY(i);
    const t = y / 3.2;
    // arch up then droop; the leaflets fold into a shallow V
    fp.setZ(i, Math.abs(fp.getX(i)) * 0.35);
    fp.setY(i, Math.sin(t * 1.9) * 1.25 * (t < 1 ? 1 : 1));
    fp.setZ(i, fp.getZ(i) + t * 3.0);
    fp.setY(i, fp.getY(i) - t * t * 1.6);
  }
  frondG.computeVertexNormals();
  const fronds = new Batch();
  for (let k = 0; k < 13; k++) {
    const a = (k / 13) * Math.PI * 2 + r() * 0.3;
    const tilt = (r() - 0.5) * 0.4;
    fronds.add(frondG, M(crown.x, crown.y, crown.z, a, tilt, 0, 0.85 + r() * 0.3), { color: new THREE.Color().setHSL(0.22 + r() * 0.05, 0.4, 0.2 + r() * 0.08) });
  }
  const frondMat = new THREE.MeshStandardMaterial({ map: frondTexture(), vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.65 });
  frondMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = shared.uTime;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        float d = length(wp.xz - vec2(${crown.x.toFixed(2)}, ${crown.z.toFixed(2)}));
        float k = smoothstep(0.3, 3.0, d);
        transformed.y += sin(uTime * 1.3 + d * 1.7 + wp.x) * 0.09 * k;
        transformed.x += sin(uTime * 0.9 + wp.z) * 0.05 * k;
      }`,
    );
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * 0.04;');
  };
  frondMat.customProgramCacheKey = () => 'frond';
  const frondMesh = fronds.mesh(frondMat, true, true);
  group.add(frondMesh);

  // --- Meshes -------------------------------------------------------------------------------------------------------
  const fringeB = new Batch();
  for (const [g, m, c] of fringe) fringeB.add(g, m, { color: c });
  const fringeMat = new THREE.MeshStandardMaterial({ map: papelTex, vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.75 });
  const meshes: [Batch, THREE.Material, boolean][] = [
    [wood, mats.surface('planks', 0xffffff, { roughness: 0.85 }), true],
    [wire, mats.plain(0x111111, 0.6), false],
    [cloth, mats.plain(0xffffff, 0.92), true],
    [wax, mats.plain(0xffffff, 0.45, 0, { emissive: 0x401a04, emissiveIntensity: 1 }), false],
    [clay, mats.plain(0xffffff, 0.75), true],
    [sugar, mats.plain(0xffffff, 0.5), true],
    [fringeB, fringeMat, false],
  ];
  for (const [b, m, cast] of meshes) {
    if (b.empty) continue;
    const mesh = b.mesh(m, cast, true);
    group.add(mesh);
    pickables.push(mesh);
  }
  const bulbMesh = bulbs.mesh(mats.glow(0xffc480, 7), false, false);
  group.add(bulbMesh);
  // Coloured glass of the veladoras, glowing from the candle inside.
  const jarMesh = jars.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.15, emissive: 0xffffff, emissiveIntensity: 0, transparent: false }), false, false);
  (jarMesh.material as THREE.MeshStandardMaterial).onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += vColor.rgb * 1.6;');
  };
  group.add(jarMesh);
  group.add(flowers.build());
  group.add(flames.build());

  void lights;
  void QUAY_Z;
  return {
    group,
    pickables,
    spots,
    update() {},
  };
}
