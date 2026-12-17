import { Batch, LAYER_FX, THREE, type Materials } from '../../common';
import { own, shade } from './fx';

/** Every static batch in the scene, by material: builders add to these and the scene merges each into one mesh. */
export interface Batches {
  iron: Batch;
  black: Batch;
  stone: Batch;
  brick: Batch;
  plaster: Batch;
  floor: Batch;
  setts: Batch;
  wood: Batch;
  paint: Batch;
  zinc: Batch;
  chrome: Batch;
  rubber: Batch;
  dark: Batch;
  atlas: Batch;
  white: Batch;
  glow: Batch;
  bulbs: Batch;
  clay: Batch;
  foliage: Batch;
  cloth: Batch;
  wire: Batch;
  coal: Batch;
  glass: Batch;
}

export function batches(): Batches {
  const keys: (keyof Batches)[] = ['iron', 'black', 'stone', 'brick', 'plaster', 'floor', 'setts', 'wood', 'paint', 'zinc', 'chrome', 'rubber', 'dark', 'atlas', 'white', 'glow', 'bulbs', 'clay', 'foliage', 'cloth', 'wire', 'coal', 'glass'];
  return Object.fromEntries(keys.map((k) => [k, new Batch()])) as unknown as Batches;
}

/** The materials those batches become (and a few more the builders need directly). */
export function palette(mats: Materials, atlas: THREE.Texture) {
  const glass = new THREE.MeshStandardMaterial({ color: 0x000000, roughness: 0.05, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, envMapIntensity: 1.6, vertexColors: true, side: THREE.DoubleSide });
  const white = shade(new THREE.MeshStandardMaterial({ color: 0xaaa190, roughness: 0.85, vertexColors: true, side: THREE.FrontSide }), { translucent: 0.04, key: 'white' });
  white.shadowSide = THREE.DoubleSide;
  // The whitewashed glass seen from inside: lit through by the low sun.
  const glow = new THREE.MeshStandardMaterial({ color: 0x1a1814, emissive: new THREE.Color(1.0, 0.8, 0.6), emissiveIntensity: 0.55, roughness: 0.8, vertexColors: true });
  glow.shadowSide = THREE.DoubleSide;
  const bulbs = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: new THREE.Color(1.0, 0.72, 0.4), emissiveIntensity: 6, roughness: 0.4, vertexColors: true });
  const coal = new THREE.MeshStandardMaterial({ color: 0x0a0806, emissive: new THREE.Color(1.0, 0.32, 0.06), emissiveIntensity: 3.5, roughness: 0.9, vertexColors: true });
  return {
    iron: own(mats.plain(0x203a30, 0.5, 0.3), { grime: 0.55, key: 'iron' }),
    black: own(mats.plain(0x18191a, 0.55, 0.5), { grime: 0.25, key: 'black' }),
    stone: own(mats.surface('ashlar', 0xcdbfa4), { grime: 0.8, key: 'stone' }),
    brick: own(mats.surface('ashlar', 0x9c5a46, { normalScale: 1.3 }), { grime: 0.9, key: 'brick' }),
    plaster: own(mats.surface('plaster', 0xffffff), { grime: 0.85, key: 'plaster' }),
    floor: own(mats.surface('flags', 0x8c8276), { grime: 0.55, key: 'floor' }),
    setts: own(mats.surface('setts', 0x887a69), { grime: 0.5, key: 'setts' }),
    wood: own(mats.surface('planks', 0xffffff), { grime: 0.45, key: 'wood' }),
    paint: own(mats.plain(0xffffff, 0.42, 0.15), { grime: 0.3, key: 'paint' }),
    zinc: own(mats.plain(0x7c858a, 0.42, 0.7), { grime: 0.5, key: 'zinc' }),
    chrome: own(mats.plain(0xd6dbde, 0.16, 1.0)),
    rubber: own(mats.plain(0x1a1a1b, 0.88, 0)),
    dark: own(mats.plain(0x0c1013, 0.08, 0)),
    atlas: shade(new THREE.MeshStandardMaterial({ map: atlas, roughness: 0.34, vertexColors: true }), { key: 'atlas' }),
    white,
    glow,
    bulbs,
    clay: own(mats.plain(0xffffff, 0.82, 0), { grime: 0.35, key: 'clay' }),
    foliage: shade(new THREE.MeshStandardMaterial({ roughness: 0.9, vertexColors: true }), { translucent: 0.07, key: 'foliage' }),
    cloth: shade(new THREE.MeshStandardMaterial({ roughness: 0.92, vertexColors: true, side: THREE.DoubleSide }), { translucent: 0.12, key: 'cloth' }),
    wire: own(mats.plain(0x1c1c1c, 0.6, 0.3)),
    coal,
    glass,
  };
}
export type Palette = ReturnType<typeof palette>;

/** Merge every non-empty batch into a mesh with its material. Glass goes in the effects layer. */
export function realize(b: Batches, p: Palette, group: THREE.Group, pickables: THREE.Object3D[]): void {
  const noShadow = new Set<keyof Batches>(['glass', 'bulbs', 'glow', 'coal', 'wire']);
  for (const k of Object.keys(b) as (keyof Batches)[]) {
    if (b[k].empty) continue;
    const mesh = b[k].mesh(p[k], !noShadow.has(k) || k === 'glow', !['glass', 'bulbs', 'coal'].includes(k));
    if (k === 'glass') {
      mesh.layers.set(LAYER_FX);
      mesh.renderOrder = 1;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
    }
    if (k === 'wire') mesh.castShadow = true;
    // the ground has nothing under it to shade: keep its fine grid out of the shadow passes
    if (k === 'setts') mesh.castShadow = false;
    mesh.name = k;
    group.add(mesh);
    if (k !== 'glass') pickables.push(mesh);
  }
}

const UP = new THREE.Vector3(0, 1, 0);
const SIDE = new THREE.Vector3(1, 0, 0);

/** A box beam from a to b: w across (horizontal), h the other way. */
export function beam(batch: Batch, a: THREE.Vector3, b: THREE.Vector3, w: number, h: number, opts: Parameters<Batch['add']>[2] = {}): void {
  const d = b.clone().sub(a);
  const len = d.length();
  if (len < 1e-4) return;
  const m = new THREE.Matrix4().lookAt(a, b, Math.abs(d.y / len) > 0.97 ? SIDE : UP);
  m.setPosition(a.clone().add(b).multiplyScalar(0.5));
  batch.add(new THREE.BoxGeometry(w, h, len), m, opts);
}

/** A round rod from a to b. */
export function rod(batch: Batch, a: THREE.Vector3, b: THREE.Vector3, r: number, seg = 6, opts: Parameters<Batch['add']>[2] = {}): void {
  const d = b.clone().sub(a);
  const len = d.length();
  if (len < 1e-4) return;
  const g = new THREE.CylinderGeometry(r, r, len, seg, 1, false).rotateX(Math.PI / 2);
  const m = new THREE.Matrix4().lookAt(a, b, Math.abs(d.y / len) > 0.97 ? SIDE : UP);
  m.setPosition(a.clone().add(b).multiplyScalar(0.5));
  batch.add(g, m, opts);
}

/** A flat quad from four corners, its front facing `facing` (corners in any winding). */
export function quad(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, facing: THREE.Vector3): THREE.BufferGeometry {
  const n = b.clone().sub(a).cross(c.clone().sub(a));
  const pts = n.dot(facing) >= 0 ? [a, b, c, a, c, d] : [a, c, b, a, d, c];
  const uvs = n.dot(facing) >= 0 ? [0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1] : [0, 0, 1, 1, 1, 0, 0, 0, 0, 1, 1, 1];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts.flatMap((v) => [v.x, v.y, v.z]), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.computeVertexNormals();
  return g;
}

/** A torus ring standing in the x–y plane (turn it with the matrix). */
export const ringGeo = (r: number, tube: number, seg = 16) => new THREE.TorusGeometry(r, tube, 5, seg);
