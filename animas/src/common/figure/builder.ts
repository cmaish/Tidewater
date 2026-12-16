import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Assembles a calaca from many small shapes into one skinned geometry. Every vertex carries its colour, how it
 * takes the light (roughness, metal, the fuzz of cloth, baked shade; read by FigureMaterial) and up to four bone
 * weights, so cloth and joints can bend smoothly instead of cracking apart at the joints.
 */

/** What a surface is made of. */
export interface Paint {
  color: THREE.ColorRepresentation;
  /** Roughness (0 = mirror, 1 = chalk). */
  rough?: number;
  metal?: number;
  /** Cloth fuzz: brighter at grazing angles, like wool, velvet or felt. */
  sheen?: number;
  /** Baked shade for crevices the screen-space shade can't resolve (1 = open). */
  ao?: number;
}

/** Bone weights: [bone, weight] pairs, normalised by the builder. */
export type Weights = [number, number][];
/** A whole part on one bone, or weights worked out per vertex from its rest position. */
export type Skin = number | ((p: THREE.Vector3) => Weights);

/** Per-vertex changes to a part's look: i is the vertex index in the part, p its position, n its normal. */
export interface Surface {
  c: THREE.Color;
  rough: number;
  metal: number;
  sheen: number;
  ao: number;
}
export type Tint = (i: number, p: THREE.Vector3, n: THREE.Vector3, s: Surface) => void;

const KEEP = ['position', 'normal'];

export class FigureBuilder {
  private parts: THREE.BufferGeometry[] = [];
  triangles = 0;

  /** Add a shape, moved by m (or as it is), painted, and skinned. */
  add(g: THREE.BufferGeometry, m: THREE.Matrix4 | null, paint: Paint, skin: Skin, tint?: Tint): void {
    const gg = g.clone();
    if (g !== gg) g.dispose();
    for (const k of Object.keys(gg.attributes)) if (!KEEP.includes(k)) gg.deleteAttribute(k);
    if (!gg.index) {
      const n = gg.attributes.position.count;
      const idx = new (n > 65535 ? Uint32Array : Uint16Array)(n);
      for (let i = 0; i < n; i++) idx[i] = i;
      gg.setIndex(new THREE.BufferAttribute(idx, 1));
    }
    if (!gg.attributes.normal) gg.computeVertexNormals();
    if (m) {
      gg.applyMatrix4(m);
      // A mirrored part would face inward: turn its triangles back round.
      if (m.determinant() < 0) {
        const ix = gg.index!;
        for (let i = 0; i < ix.count; i += 3) {
          const t = ix.getX(i + 1);
          ix.setX(i + 1, ix.getX(i + 2));
          ix.setX(i + 2, t);
        }
      }
    }
    const pos = gg.attributes.position as THREE.BufferAttribute;
    const nor = gg.attributes.normal as THREE.BufferAttribute;
    const n = pos.count;
    const col = new Float32Array(n * 3);
    const fm = new Float32Array(n * 4);
    const si = new Uint16Array(n * 4);
    const sw = new Float32Array(n * 4);
    const base = new THREE.Color(paint.color);
    const s: Surface = { c: new THREE.Color(), rough: 0, metal: 0, sheen: 0, ao: 1 };
    const p = new THREE.Vector3();
    const nn = new THREE.Vector3();
    const rigid: Weights = typeof skin === 'number' ? [[skin, 1]] : [];
    for (let i = 0; i < n; i++) {
      p.fromBufferAttribute(pos, i);
      nn.fromBufferAttribute(nor, i);
      s.c.copy(base);
      s.rough = paint.rough ?? 0.7;
      s.metal = paint.metal ?? 0;
      s.sheen = paint.sheen ?? 0;
      s.ao = paint.ao ?? 1;
      if (tint) tint(i, p, nn, s);
      col[i * 3] = s.c.r;
      col[i * 3 + 1] = s.c.g;
      col[i * 3 + 2] = s.c.b;
      fm[i * 4] = Math.min(1, Math.max(0.04, s.rough));
      fm[i * 4 + 1] = Math.min(1, Math.max(0, s.metal));
      fm[i * 4 + 2] = Math.min(1, Math.max(0, s.sheen));
      fm[i * 4 + 3] = Math.min(1, Math.max(0, s.ao));
      const w = typeof skin === 'number' ? rigid : top4(skin(p));
      let sum = 0;
      for (const [, x] of w) sum += x;
      for (let k = 0; k < 4; k++) {
        const e = w[k];
        si[i * 4 + k] = e ? e[0] : 0;
        sw[i * 4 + k] = e && sum > 0 ? e[1] / sum : k === 0 && sum <= 0 ? 1 : 0;
      }
    }
    gg.setAttribute('color', new THREE.BufferAttribute(col, 3));
    gg.setAttribute('figMat', new THREE.BufferAttribute(fm, 4));
    gg.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
    gg.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    // Every part gets a 32-bit index so they all merge into one.
    const ix = gg.index!;
    if (!(ix.array instanceof Uint32Array)) gg.setIndex(new THREE.BufferAttribute(Uint32Array.from(ix.array as ArrayLike<number>), 1));
    this.triangles += gg.index!.count / 3;
    this.parts.push(gg);
  }

  build(): THREE.BufferGeometry {
    const g = mergeGeometries(this.parts, false);
    if (!g) throw new Error('calaca: parts would not merge');
    // Back to 16-bit indices when they fit (they always do for one figure).
    const ix = g.index!;
    if (g.attributes.position.count <= 65535) g.setIndex(new THREE.BufferAttribute(Uint16Array.from(ix.array as ArrayLike<number>), 1));
    for (const p of this.parts) p.dispose();
    this.parts = [];
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }
}

/** The four heaviest weights, merged by bone. */
function top4(w: Weights): Weights {
  const by = new Map<number, number>();
  for (const [b, x] of w) if (x > 1e-4 && Number.isFinite(x)) by.set(b, (by.get(b) ?? 0) + x);
  const out = [...by.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);
  return out.length ? out : w.length ? [[w[0][0], 1]] : [[0, 1]];
}

export const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * Weights that change along the height of a part in its rest pose: stops are [bone, y] from top to bottom,
 * blending between neighbouring stops (two stops on the same bone hold it).
 */
export function along(stops: [number, number][]): (p: THREE.Vector3) => Weights {
  return (p) => {
    if (p.y >= stops[0][1]) return [[stops[0][0], 1]];
    for (let i = 0; i < stops.length - 1; i++) {
      const [b0, y0] = stops[i];
      const [b1, y1] = stops[i + 1];
      if (p.y <= y0 && p.y >= y1) {
        const t = smooth(y0, y1, p.y);
        return [
          [b0, 1 - t],
          [b1, t],
        ];
      }
    }
    return [[stops[stops.length - 1][0], 1]];
  };
}

/** Mix two weightings: a by (1 − t), b by t. */
export function mixW(a: Weights, b: Weights, t: number): Weights {
  return [...a.map(([k, w]) => [k, w * (1 - t)] as [number, number]), ...b.map(([k, w]) => [k, w * t] as [number, number])];
}
