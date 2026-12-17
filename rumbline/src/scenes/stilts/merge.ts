import { THREE, Batch } from '../../common';

/**
 * Merge a small prop made of several meshes (a tankard, an oar, a fiddle) into one mesh with one material, its
 * parts' colours kept as vertex tints, so it costs one draw call in each pass instead of several.
 */
export function flatten(g: THREE.Object3D, material: THREE.Material, castShadow = true): THREE.Mesh {
  const b = new Batch();
  g.updateMatrixWorld(true);
  const inv = g.matrixWorld.clone().invert();
  g.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const mat = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.MeshStandardMaterial;
    b.add(m.geometry.clone(), inv.clone().multiply(m.matrixWorld), { color: mat.color ?? 0xffffff });
  });
  return b.mesh(material, castShadow, true);
}
