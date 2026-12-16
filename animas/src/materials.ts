import * as THREE from 'three';
import type { Surface, SurfaceMaps } from './textures';

export interface SurfaceOpts {
  roughness?: number;
  metalness?: number;
  normalScale?: number;
  envMapIntensity?: number;
  side?: THREE.Side;
}

/** Materials for the model. Painted surfaces carry colour, normal, cavity and roughness maps. */
export class Materials {
  private cache = new Map<string, THREE.Material>();

  constructor(private surfaces: Record<Surface, SurfaceMaps>) {}

  /** A painted surface tinted to `color` (the tile's detail averages to mid grey, so the tint is doubled). */
  surface(kind: Surface, color: THREE.ColorRepresentation, o: SurfaceOpts = {}): THREE.MeshStandardMaterial {
    const key = `${kind}|${new THREE.Color(color).getHexString()}|${JSON.stringify(o)}`;
    const hit = this.cache.get(key);
    if (hit) return hit as THREE.MeshStandardMaterial;
    const s = this.surfaces[kind];
    const m = new THREE.MeshStandardMaterial({
      color: new THREE.Color(color).multiplyScalar(2),
      map: s.map,
      normalMap: s.normalMap,
      normalScale: new THREE.Vector2(o.normalScale ?? 1, o.normalScale ?? 1),
      aoMap: s.orm,
      aoMapIntensity: 1,
      roughnessMap: s.orm,
      roughness: o.roughness ?? 1,
      metalness: o.metalness ?? 0,
      envMapIntensity: o.envMapIntensity ?? 1,
      vertexColors: true,
      side: o.side ?? THREE.FrontSide,
    });
    this.cache.set(key, m);
    return m;
  }

  /** A plain material (paint, metal, cloth), vertex-tinted. */
  plain(color: THREE.ColorRepresentation, roughness = 0.7, metalness = 0, extra: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
    const key = `plain|${new THREE.Color(color).getHexString()}|${roughness}|${metalness}|${JSON.stringify(extra, (_k, v) => (v instanceof THREE.Texture ? v.uuid : v))}`;
    const hit = this.cache.get(key);
    if (hit) return hit as THREE.MeshStandardMaterial;
    const m = new THREE.MeshStandardMaterial({ color, roughness, metalness, vertexColors: true, ...extra });
    this.cache.set(key, m);
    return m;
  }

  /** Something that glows: an emissive colour well above 1 so it blooms. */
  glow(color: THREE.ColorRepresentation, intensity: number, extra: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
    return new THREE.MeshStandardMaterial({
      color: 0x111111,
      emissive: new THREE.Color(color),
      emissiveIntensity: intensity,
      roughness: 0.4,
      vertexColors: true,
      ...extra,
    });
  }

  get iron(): THREE.MeshStandardMaterial {
    return this.plain(0x1c1d1f, 0.42, 0.75);
  }

  get bone(): THREE.MeshStandardMaterial {
    return this.plain(0xe6dcc4, 0.55, 0);
  }
}

/**
 * Adds a tiny translucency to a lit material: light from behind a thin sheet (paper, cloth, leaves) shows
 * through as a faint glow of its own colour.
 */
export function makeTranslucent(m: THREE.MeshStandardMaterial, amount: number): void {
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uTranslucency = { value: amount };
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uTranslucency;')
      .replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * uTranslucency;',
      );
  };
  m.customProgramCacheKey = () => `translucent${amount}`;
}
