import * as THREE from 'three';
import { projectUV, type AddOpts } from '../../../animas/src/kit';
import type { SharedUniforms } from '../../../animas/src/pipeline';

/**
 * Like the engine's Batch (many small geometries merged into one mesh for one material), but it keeps the
 * movement attributes the islands' waving materials read:
 *   aWave  (vec4) — xyz: the direction and size of the movement, in the mesh's own space; w: its weight (0 is still)
 *   aPhase (vec2) — x: phase; y: rate in radians per second
 * Give them per vertex with `wave(p)` (p is the vertex's position in the piece's own space, before `m`), or leave
 * them out for parts that stay still. aWave's direction turns with `m`.
 */
export interface WaveOpts extends AddOpts {
  /** Per vertex: [dx, dy, dz, weight, phase, rate]; p and uv are the vertex's own (before `m`). */
  wave?: (p: THREE.Vector3, uv: THREE.Vector2) => [number, number, number, number, number, number];
}

export class Merge {
  private parts: THREE.BufferGeometry[] = [];
  /** Vertices added so far. */
  count = 0;

  add(geometry: THREE.BufferGeometry, m?: THREE.Matrix4 | null, o: WaveOpts = {}): this {
    const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    if (!g.attributes.normal) g.computeVertexNormals();
    const n = g.attributes.position.count;
    const wave = new Float32Array(n * 4);
    const phase = new Float32Array(n * 2);
    const p = new THREE.Vector3();
    if (o.wave) {
      const pos = g.attributes.position as THREE.BufferAttribute;
      const uvs = g.attributes.uv as THREE.BufferAttribute | undefined;
      const t = new THREE.Vector2();
      for (let i = 0; i < n; i++) {
        p.fromBufferAttribute(pos, i);
        if (uvs) t.fromBufferAttribute(uvs, i);
        const w = o.wave(p, t);
        wave.set([w[0], w[1], w[2], w[3]], i * 4);
        phase.set([w[4], w[5]], i * 2);
      }
    }
    if (m) {
      g.applyMatrix4(m);
      if (o.wave) {
        const r = new THREE.Matrix3().setFromMatrix4(m);
        const d = new THREE.Vector3();
        for (let i = 0; i < n; i++) {
          d.set(wave[i * 4], wave[i * 4 + 1], wave[i * 4 + 2]).applyMatrix3(r);
          wave[i * 4] = d.x;
          wave[i * 4 + 1] = d.y;
          wave[i * 4 + 2] = d.z;
        }
      }
    }
    if (o.uv !== undefined) projectUV(g, o.uv, o.swapTop, o.uvOffset ?? 0);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    const col = new Float32Array(n * 3);
    const base = new THREE.Color(o.color ?? 0xffffff);
    const c = new THREE.Color();
    const nn = new THREE.Vector3();
    const pos = g.attributes.position as THREE.BufferAttribute;
    const nor = g.attributes.normal as THREE.BufferAttribute;
    for (let i = 0; i < n; i++) {
      c.copy(base);
      if (o.shade) {
        p.fromBufferAttribute(pos, i);
        nn.fromBufferAttribute(nor, i);
        o.shade(p, nn, c);
      }
      col[i * 3] = c.r;
      col[i * 3 + 1] = c.g;
      col[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('aWave', new THREE.BufferAttribute(wave, 4));
    g.setAttribute('aPhase', new THREE.BufferAttribute(phase, 2));
    this.parts.push(g);
    this.count += n;
    return this;
  }

  get empty(): boolean {
    return this.parts.length === 0;
  }

  geometry(): THREE.BufferGeometry {
    const names = ['position', 'normal', 'uv', 'color', 'aWave', 'aPhase'];
    const out = new THREE.BufferGeometry();
    for (const name of names) {
      const size = this.parts[0].attributes[name].itemSize;
      const arr = new Float32Array(this.count * size);
      let o = 0;
      for (const p of this.parts) {
        arr.set(p.attributes[name].array as Float32Array, o);
        o += p.attributes[name].array.length;
      }
      out.setAttribute(name, new THREE.BufferAttribute(arr, size));
    }
    out.computeBoundingSphere();
    out.computeBoundingBox();
    return out;
  }

  mesh(material: THREE.Material, castShadow = true, receiveShadow = true): THREE.Mesh {
    const mesh = new THREE.Mesh(this.geometry(), material);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    return mesh;
  }
}

/**
 * Make a material move by its mesh's aWave / aPhase attributes (see Merge): leaves in the breeze, sails breathing,
 * flags streaming. `gust` slowly swells and eases the whole movement; `flutter` adds a fine fast shiver (leaves,
 * flags). `glow` lets light through thin cloth and leaves (0 none … 0.3). Static in the shadow map.
 */
export function waving(m: THREE.MeshStandardMaterial, shared: SharedUniforms, o: { gust?: number; flutter?: number; glow?: number; key: string }): THREE.MeshStandardMaterial {
  const gust = o.gust ?? 0.3;
  const flutter = o.flutter ?? 0;
  const glow = o.glow ?? 0;
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = shared.uTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nattribute vec4 aWave;\nattribute vec2 aPhase;')
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `#include <begin_vertex>
        {
          float tt = uTime * aPhase.y + aPhase.x;
          float g = 1.0 - ${gust.toFixed(3)} + ${gust.toFixed(3)} * (0.5 + 0.5 * sin(uTime * 0.23 + aPhase.x * 0.05) * sin(uTime * 0.37 + 1.3));
          transformed += aWave.xyz * aWave.w * g * (sin(tt) * 0.7 + sin(tt * 2.3 + 1.7) * 0.3);
          ${flutter > 0 ? `transformed += normal * aWave.w * ${flutter.toFixed(3)} * sin(uTime * 9.0 + position.x * 7.0 + position.z * 5.0 + aPhase.x);` : ''}
        }`,
      );
    if (glow > 0)
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * ${glow.toFixed(3)};`,
      );
  };
  m.customProgramCacheKey = () => `rum-wave-${o.key}-${gust}-${flutter}-${glow}`;
  return m;
}

/** A cylinder from a to b (rope, spar, rail), for merging. */
export function rod(a: THREE.Vector3, b: THREE.Vector3, r0: number, r1 = r0, radial = 5): THREE.BufferGeometry {
  const d = b.clone().sub(a);
  const len = Math.max(d.length(), 1e-4);
  const g = new THREE.CylinderGeometry(r1, r0, len, radial, 1, false);
  g.translate(0, len / 2, 0);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.multiplyScalar(1 / len));
  g.applyQuaternion(q);
  g.translate(a.x, a.y, a.z);
  return g;
}

/** A seeded random in [a, b). */
export const rand = (r: () => number, a: number, b: number) => a + (b - a) * r();
