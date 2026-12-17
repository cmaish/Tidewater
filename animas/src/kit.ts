import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** A transform: position, rotation (radians, XYZ order) and scale. */
export function M(x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, sx = 1, sy = sx, sz = sx): THREE.Matrix4 {
  const m = new THREE.Matrix4();
  m.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(sx, sy, sz));
  return m;
}

/**
 * World-projected UVs: each face takes the two world axes across its normal, in tiles per metre.
 * `swapTop` turns the pattern on upward faces by 90° (planks across a pier rather than along it).
 */
export function projectUV(g: THREE.BufferGeometry, density: number, swapTop = false, offset = 0): void {
  const pos = g.attributes.position as THREE.BufferAttribute;
  const nor = g.attributes.normal as THREE.BufferAttribute;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) + offset;
    const y = pos.getY(i);
    const z = pos.getZ(i) + offset * 0.37;
    const ax = Math.abs(nor.getX(i));
    const ay = Math.abs(nor.getY(i));
    const az = Math.abs(nor.getZ(i));
    let u: number;
    let v: number;
    if (ay >= ax && ay >= az) [u, v] = swapTop ? [z, x] : [x, z];
    else if (ax >= az) [u, v] = [z, y];
    else [u, v] = [x, y];
    uv[i * 2] = u * density;
    uv[i * 2 + 1] = v * density;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

export interface AddOpts {
  /** Vertex tint (multiplies the material colour). */
  color?: THREE.ColorRepresentation | THREE.Color;
  /** World-projected UVs at this many tiles per metre; omit to keep the geometry's own UVs. */
  uv?: number;
  swapTop?: boolean;
  /** Shift the projected pattern so neighbouring pieces don't repeat exactly. */
  uvOffset?: number;
  /** Per-vertex tint from the world position (applied after `color`). */
  shade?: (p: THREE.Vector3, n: THREE.Vector3, c: THREE.Color) => void;
}

/**
 * Collects many small geometries for one material and merges them into a single mesh (one draw call).
 * Every part gets position, normal, uv and colour attributes so they merge cleanly.
 */
export class Batch {
  private parts: THREE.BufferGeometry[] = [];

  add(geometry: THREE.BufferGeometry, m?: THREE.Matrix4 | null, opts: AddOpts = {}): this {
    let g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    if (!g.attributes.normal) g.computeVertexNormals();
    if (m) g.applyMatrix4(m);
    if (opts.uv !== undefined) projectUV(g, opts.uv, opts.swapTop, opts.uvOffset ?? 0);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    const n = g.attributes.position.count;
    const col = new Float32Array(n * 3);
    const base = new THREE.Color(opts.color ?? 0xffffff);
    const p = new THREE.Vector3();
    const nn = new THREE.Vector3();
    const c = new THREE.Color();
    const pos = g.attributes.position;
    const nor = g.attributes.normal;
    for (let i = 0; i < n; i++) {
      c.copy(base);
      if (opts.shade) {
        p.fromBufferAttribute(pos as THREE.BufferAttribute, i);
        nn.fromBufferAttribute(nor as THREE.BufferAttribute, i);
        opts.shade(p, nn, c);
      }
      col[i * 3] = c.r;
      col[i * 3 + 1] = c.g;
      col[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    if (geometry !== g && geometry.index) {
      /* toNonIndexed made a copy already */
    }
    this.parts.push(g);
    return this;
  }

  get empty(): boolean {
    return this.parts.length === 0;
  }

  geometry(): THREE.BufferGeometry {
    const g = mergeGeometries(this.parts, false)!;
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }

  mesh(material: THREE.Material, castShadow = true, receiveShadow = true): THREE.Mesh {
    const mesh = new THREE.Mesh(this.geometry(), material);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    return mesh;
  }
}

/** A box whose base sits at y = 0 (handy for building up from a floor). */
export function boxUp(w: number, h: number, d: number): THREE.BoxGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(0, h / 2, 0);
  return g;
}

/** Tube along points (for ropes, wires and strings). */
export function tubeAlong(points: THREE.Vector3[], radius: number, radial = 5): THREE.TubeGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  return new THREE.TubeGeometry(curve, Math.max(4, points.length * 2), radius, radial, false);
}

/** A hanging rope between two points with a sag, as a list of points. */
export function catenary(a: THREE.Vector3, b: THREE.Vector3, sag: number, n = 16): THREE.Vector3[] {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const p = a.clone().lerp(b, t);
    p.y -= sag * 4 * t * (1 - t);
    pts.push(p);
  }
  return pts;
}

/** Smooth value noise in 2D (for terrain and rocks). */
export function noise2(x: number, y: number, seed = 0): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const h = (i: number, j: number) => {
    let n = i * 374761393 + j * 668265263 + seed * 982451653;
    n = (n ^ (n >> 13)) * 1274126177;
    return ((n ^ (n >> 16)) & 0xffff) / 0xffff;
  };
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = h(xi, yi);
  const b = h(xi + 1, yi);
  const c = h(xi, yi + 1);
  const d = h(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export function fbm2(x: number, y: number, oct = 4, seed = 0): number {
  let s = 0;
  let a = 0.5;
  let f = 1;
  for (let i = 0; i < oct; i++) {
    s += a * (noise2(x * f, y * f, seed + i) - 0.5);
    f *= 2.03;
    a *= 0.5;
  }
  return s;
}

/** Smooth 3D value noise (rocks). */
export function noise3(x: number, y: number, z: number, seed = 0): number {
  const a = noise2(x + z * 1.7, y - z * 0.6, seed);
  const b = noise2(y + x * 0.3, z + x * 1.3, seed + 7);
  return (a + b) * 0.5;
}

/** A rock: an icosphere pushed about by noise, flattened a little at the bottom. */
export function rockGeometry(radius: number, seed: number, detail = 3, flat = 0.6): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(radius, detail);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const p = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    const n = p.clone().normalize();
    let d = 0;
    let amp = 0.35;
    let f = 1.3 / radius;
    for (let o = 0; o < 4; o++) {
      d += (noise3(n.x * f * radius + seed, n.y * f * radius, n.z * f * radius, seed) - 0.5) * amp;
      amp *= 0.5;
      f *= 2.1;
    }
    // Faceted, fractured look: quantise a little.
    const r = radius * (1 + d);
    p.copy(n).multiplyScalar(r);
    if (p.y < 0) p.y *= flat;
    pos.setXYZ(i, p.x, p.y, p.z);
  }
  g.computeVertexNormals();
  return g;
}

/** A lathe from a 2D profile given as [radius, height] pairs. */
export function lathe(profile: [number, number][], segments = 24): THREE.LatheGeometry {
  return new THREE.LatheGeometry(
    profile.map(([r, y]) => new THREE.Vector2(r, y)),
    segments,
  );
}

export const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
