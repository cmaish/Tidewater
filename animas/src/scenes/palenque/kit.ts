import { Batch, THREE, type AddOpts, type Materials } from '../../common';
import { brickTexture } from './paint';

/**
 * The scene's static batches, one per material: every module adds its pieces, and they are merged at the end
 * into a handful of draw calls.
 */
export interface Kit {
  wood: Batch;
  stone: Batch;
  earth: Batch;
  clay: Batch;
  matte: Batch;
  glossy: Batch;
  copper: Batch;
  iron: Batch;
  brick: Batch;
  /** Emissive: the vertex colour is the emitted radiance (coals, embers, lamp glass). */
  glow: Batch;
}

export function makeKit(): Kit {
  return {
    wood: new Batch(),
    stone: new Batch(),
    earth: new Batch(),
    clay: new Batch(),
    matte: new Batch(),
    glossy: new Batch(),
    copper: new Batch(),
    iron: new Batch(),
    brick: new Batch(),
    glow: new Batch(),
  };
}

/** An emissive material whose glow is the vertex colour times `level` (animated for flicker). */
export function glowMaterial(): THREE.MeshStandardMaterial & { userData: { level: { value: number } } } {
  const level = { value: 1 };
  const m = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveIntensity: 1, roughness: 0.6, vertexColors: true });
  m.onBeforeCompile = (s) => {
    s.uniforms.uGlowLevel = level;
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uGlowLevel;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vColor.rgb * uGlowLevel;\ndiffuseColor.rgb = vec3(0.02);');
  };
  m.customProgramCacheKey = () => 'palenque-glow';
  m.userData.level = level;
  return m as THREE.MeshStandardMaterial & { userData: { level: { value: number } } };
}

export interface KitMeshes {
  meshes: THREE.Mesh[];
  glow: THREE.MeshStandardMaterial & { userData: { level: { value: number } } };
}

export function buildKit(kit: Kit, mats: Materials): KitMeshes {
  const brick = new THREE.MeshStandardMaterial({ map: brickTexture(), vertexColors: true, roughness: 0.92, color: 0xffffff });
  const glow = glowMaterial();
  const table: [Batch, THREE.Material, boolean][] = [
    [kit.wood, mats.surface('planks', 0xffffff, { roughness: 0.92, normalScale: 0.9 }), true],
    [kit.stone, mats.surface('gravel', 0x8c8c8c, { roughness: 0.95, normalScale: 1.1 }), true],
    [kit.earth, mats.surface('soil', 0xffffff, { roughness: 1, normalScale: 1.2 }), true],
    [kit.clay, mats.plain(0xffffff, 0.86), true],
    [kit.matte, mats.plain(0xffffff, 0.93), true],
    [kit.glossy, mats.plain(0xffffff, 0.34), true],
    [kit.copper, mats.plain(0xffffff, 0.3, 1.0), true],
    [kit.iron, mats.plain(0xffffff, 0.55, 0.8), true],
    [kit.brick, brick, true],
    [kit.glow, glow, false],
  ];
  const meshes: THREE.Mesh[] = [];
  const names = Object.keys(kit);
  for (const [b, m, cast] of table) {
    if (b.empty) continue;
    const mesh = b.mesh(m, cast, true);
    mesh.name = names[Object.values(kit).indexOf(b)];
    meshes.push(mesh);
  }
  return { meshes, glow };
}

/** Scale a geometry's own UVs (lathes and cylinders wrap their textures once; boards want several). */
export function scaleUV<T extends THREE.BufferGeometry>(g: T, su: number, sv: number, ou = 0, ov = 0): T {
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su + ou, uv.getY(i) * sv + ov);
  return g;
}

/** A cylinder between two points. */
export function rod(a: THREE.Vector3, b: THREE.Vector3, r0: number, r1 = r0, seg = 8): THREE.BufferGeometry {
  const d = b.clone().sub(a);
  const len = d.length();
  const g = new THREE.CylinderGeometry(r1, r0, len, seg, 1, false);
  g.translate(0, len / 2, 0);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  g.applyQuaternion(q);
  g.translate(a.x, a.y, a.z);
  return g;
}

/**
 * Add a geometry that carries its own vertex colours (the batch keeps only position, normal and uv, so the
 * colours are passed through its per-vertex shade, multiplied by any tint).
 */
export function addPainted(b: Batch, geometry: THREE.BufferGeometry, m: THREE.Matrix4 | null, opts: AddOpts = {}): void {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  const col = g.attributes.color as THREE.BufferAttribute;
  let i = 0;
  b.add(g, m, {
    ...opts,
    shade: (_p, _n, c) => {
      c.r *= col.getX(i);
      c.g *= col.getY(i);
      c.b *= col.getZ(i);
      i++;
    },
  });
}
