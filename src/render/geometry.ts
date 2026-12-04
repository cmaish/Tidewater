import * as THREE from 'three';

/**
 * Accumulates simple primitives into one merged, vertex-coloured BufferGeometry, so a whole district is a
 * handful of draw calls. Every vertex also carries `aParams` (x = surface kind, y = ground height of its column),
 * read by the world material.
 */
export const KIND_SURFACE = 0;
/** Diorama cut-away: coloured as earth strata by the shader. */
export const KIND_EARTH = 1;
/** Never gets wet or muddy (things that were never under water, e.g. high roofs are handled by height anyway). */
export const KIND_DRY = 2;
/** Plants and flowers: saturate strongly when their beat is restored. */
export const KIND_BLOOM = 3;
/** Dressed stone walls: the shader lays courses of ashlar blocks on their vertical faces. */
export const KIND_STONE = 4;
/** Tiled roof slopes. */
export const KIND_ROOF = 5;

const tmpV = new THREE.Vector3();
const tmpN = new THREE.Vector3();
const tmpC = new THREE.Color();

export class GeoBuilder {
  private pos: number[] = [];
  private nor: number[] = [];
  private col: number[] = [];
  private par: number[] = [];
  private ext: number[] = [];
  private idx: number[] = [];
  /** Free per-vertex data (aExtra), e.g. which gate a vertex belongs to. */
  extra: [number, number, number, number] = [0, 0, 0, 0];
  /** Applied to everything added while set. */
  matrix: THREE.Matrix4 | null = null;
  private normalMatrix = new THREE.Matrix3();
  kind = KIND_SURFACE;
  ground = 0;

  get vertexCount(): number {
    return this.pos.length / 3;
  }

  setMatrix(m: THREE.Matrix4 | null): void {
    this.matrix = m;
    if (m) this.normalMatrix.getNormalMatrix(m);
  }

  private vertex(x: number, y: number, z: number, nx: number, ny: number, nz: number, c: THREE.Color): number {
    tmpV.set(x, y, z);
    tmpN.set(nx, ny, nz);
    if (this.matrix) {
      tmpV.applyMatrix4(this.matrix);
      tmpN.applyMatrix3(this.normalMatrix).normalize();
    }
    this.pos.push(tmpV.x, tmpV.y, tmpV.z);
    this.nor.push(tmpN.x, tmpN.y, tmpN.z);
    this.col.push(c.r, c.g, c.b);
    this.par.push(this.kind, this.ground);
    this.ext.push(this.extra[0], this.extra[1], this.extra[2], this.extra[3]);
    return this.pos.length / 3 - 1;
  }

  /** A flat quad from four corners (counter-clockwise when seen from the front). */
  quad(a: THREE.Vector3Like, b: THREE.Vector3Like, c: THREE.Vector3Like, d: THREE.Vector3Like, colour: THREE.ColorRepresentation): void {
    const col = tmpC.set(colour).clone();
    const ab = new THREE.Vector3(b.x - a.x, b.y - a.y, b.z - a.z);
    const ad = new THREE.Vector3(d.x - a.x, d.y - a.y, d.z - a.z);
    const n = ab.cross(ad).normalize();
    const i0 = this.vertex(a.x, a.y, a.z, n.x, n.y, n.z, col);
    const i1 = this.vertex(b.x, b.y, b.z, n.x, n.y, n.z, col);
    const i2 = this.vertex(c.x, c.y, c.z, n.x, n.y, n.z, col);
    const i3 = this.vertex(d.x, d.y, d.z, n.x, n.y, n.z, col);
    this.idx.push(i0, i1, i2, i0, i2, i3);
  }

  tri(a: THREE.Vector3Like, b: THREE.Vector3Like, c: THREE.Vector3Like, colour: THREE.ColorRepresentation): void {
    const col = tmpC.set(colour).clone();
    const n = new THREE.Vector3(b.x - a.x, b.y - a.y, b.z - a.z).cross(new THREE.Vector3(c.x - a.x, c.y - a.y, c.z - a.z)).normalize();
    const i0 = this.vertex(a.x, a.y, a.z, n.x, n.y, n.z, col);
    const i1 = this.vertex(b.x, b.y, b.z, n.x, n.y, n.z, col);
    const i2 = this.vertex(c.x, c.y, c.z, n.x, n.y, n.z, col);
    this.idx.push(i0, i1, i2);
  }

  /** Axis-aligned box from min to max corner. `faces` can skip hidden faces: order +x -x +y -y +z -z. */
  box(
    x0: number, y0: number, z0: number, x1: number, y1: number, z1: number,
    colour: THREE.ColorRepresentation,
    opts: { top?: THREE.ColorRepresentation; faces?: [boolean, boolean, boolean, boolean, boolean, boolean]; shade?: number } = {},
  ): void {
    const f = opts.faces ?? [true, true, true, true, true, true];
    const side = new THREE.Color(colour);
    const top = new THREE.Color(opts.top ?? colour);
    const v = (x: number, y: number, z: number) => ({ x, y, z });
    if (f[0]) this.quad(v(x1, y0, z1), v(x1, y0, z0), v(x1, y1, z0), v(x1, y1, z1), side);
    if (f[1]) this.quad(v(x0, y0, z0), v(x0, y0, z1), v(x0, y1, z1), v(x0, y1, z0), side);
    if (f[2]) this.quad(v(x0, y1, z1), v(x1, y1, z1), v(x1, y1, z0), v(x0, y1, z0), top);
    if (f[3]) this.quad(v(x0, y0, z0), v(x1, y0, z0), v(x1, y0, z1), v(x0, y0, z1), side);
    if (f[4]) this.quad(v(x0, y0, z1), v(x1, y0, z1), v(x1, y1, z1), v(x0, y1, z1), side);
    if (f[5]) this.quad(v(x1, y0, z0), v(x0, y0, z0), v(x0, y1, z0), v(x1, y1, z0), side);
  }

  /** Box centred at (cx, cz) on the ground y0. */
  block(cx: number, y0: number, cz: number, w: number, h: number, d: number, colour: THREE.ColorRepresentation, top?: THREE.ColorRepresentation): void {
    this.box(cx - w / 2, y0, cz - d / 2, cx + w / 2, y0 + h, cz + d / 2, colour, { top });
  }

  /** Gable roof over a w×d rectangle whose eaves sit at y; ridge along x or z. */
  gable(x0: number, z0: number, x1: number, z1: number, y: number, rise: number, ridge: 'x' | 'z', colour: THREE.ColorRepresentation, gableColour: THREE.ColorRepresentation, overhang = 0.08): void {
    const ox = overhang;
    const roofA = new THREE.Color(colour);
    const roofB = new THREE.Color(colour).multiplyScalar(0.86);
    if (ridge === 'x') {
      const zm = (z0 + z1) / 2;
      const a0 = { x: x0 - ox, y: y - 0.04, z: z1 + ox };
      const a1 = { x: x1 + ox, y: y - 0.04, z: z1 + ox };
      const r1 = { x: x1 + ox, y: y + rise, z: zm };
      const r0 = { x: x0 - ox, y: y + rise, z: zm };
      const b0 = { x: x0 - ox, y: y - 0.04, z: z0 - ox };
      const b1 = { x: x1 + ox, y: y - 0.04, z: z0 - ox };
      this.quad(a0, a1, r1, r0, roofA);
      this.quad(b1, b0, r0, r1, roofB);
      // gable ends
      this.tri({ x: x1, y, z: z1 }, { x: x1, y, z: z0 }, { x: x1, y: y + rise, z: zm }, gableColour);
      this.tri({ x: x0, y, z: z0 }, { x: x0, y, z: z1 }, { x: x0, y: y + rise, z: zm }, gableColour);
    } else {
      const xm = (x0 + x1) / 2;
      const a0 = { x: x1 + ox, y: y - 0.04, z: z1 + ox };
      const a1 = { x: x1 + ox, y: y - 0.04, z: z0 - ox };
      const r1 = { x: xm, y: y + rise, z: z0 - ox };
      const r0 = { x: xm, y: y + rise, z: z1 + ox };
      const b0 = { x: x0 - ox, y: y - 0.04, z: z1 + ox };
      const b1 = { x: x0 - ox, y: y - 0.04, z: z0 - ox };
      this.quad(a0, a1, r1, r0, roofA);
      this.quad(b1, b0, r0, r1, roofB);
      this.tri({ x: x0, y, z: z1 }, { x: x1, y, z: z1 }, { x: xm, y: y + rise, z: z1 }, gableColour);
      this.tri({ x: x1, y, z: z0 }, { x: x0, y, z: z0 }, { x: xm, y: y + rise, z: z0 }, gableColour);
    }
  }

  /** Hipped roof (four slopes) over a rectangle. */
  hip(x0: number, z0: number, x1: number, z1: number, y: number, rise: number, colour: THREE.ColorRepresentation, overhang = 0.08): void {
    const o = overhang;
    const c = new THREE.Color(colour);
    const c2 = c.clone().multiplyScalar(0.88);
    const c3 = c.clone().multiplyScalar(0.94);
    const w = x1 - x0;
    const d = z1 - z0;
    const inset = Math.min(w, d) / 2;
    const yr = y + rise;
    const e = y - 0.04;
    const A = { x: x0 - o, y: e, z: z0 - o };
    const B = { x: x1 + o, y: e, z: z0 - o };
    const C = { x: x1 + o, y: e, z: z1 + o };
    const D = { x: x0 - o, y: e, z: z1 + o };
    let R0, R1;
    if (w >= d) {
      R0 = { x: x0 + inset, y: yr, z: (z0 + z1) / 2 };
      R1 = { x: x1 - inset, y: yr, z: (z0 + z1) / 2 };
      this.quad(D, C, R1, R0, c); // south
      this.quad(B, A, R0, R1, c2); // north
      this.tri(C, B, R1, c3); // east
      this.tri(A, D, R0, c3); // west
    } else {
      R0 = { x: (x0 + x1) / 2, y: yr, z: z0 + inset };
      R1 = { x: (x0 + x1) / 2, y: yr, z: z1 - inset };
      this.quad(C, B, R0, R1, c3); // east
      this.quad(A, D, R1, R0, c2); // west
      this.tri(D, C, R1, c); // south
      this.tri(B, A, R0, c2); // north
    }
  }

  /** Low-poly vertical cylinder. */
  cylinder(cx: number, y0: number, cz: number, r: number, h: number, colour: THREE.ColorRepresentation, segs = 8, top?: THREE.ColorRepresentation, rTop = r): void {
    const c = new THREE.Color(colour);
    const ct = new THREE.Color(top ?? colour);
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = ((i + 1) / segs) * Math.PI * 2;
      const p0 = { x: cx + Math.cos(a0) * r, y: y0, z: cz + Math.sin(a0) * r };
      const p1 = { x: cx + Math.cos(a1) * r, y: y0, z: cz + Math.sin(a1) * r };
      const q1 = { x: cx + Math.cos(a1) * rTop, y: y0 + h, z: cz + Math.sin(a1) * rTop };
      const q0 = { x: cx + Math.cos(a0) * rTop, y: y0 + h, z: cz + Math.sin(a0) * rTop };
      this.quad(p1, p0, q0, q1, c);
      this.tri({ x: cx, y: y0 + h, z: cz }, q1, q0, ct);
    }
  }

  /** Horizontal cylinder along x (barrels on their side, logs, rolled nets). */
  log(x0: number, x1: number, cy: number, cz: number, r: number, colour: THREE.ColorRepresentation, segs = 7): void {
    const c = new THREE.Color(colour);
    const cap = c.clone().multiplyScalar(0.85);
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = ((i + 1) / segs) * Math.PI * 2;
      const y0 = cy + Math.sin(a0) * r, z0 = cz + Math.cos(a0) * r;
      const y1 = cy + Math.sin(a1) * r, z1 = cz + Math.cos(a1) * r;
      this.quad({ x: x0, y: y0, z: z0 }, { x: x1, y: y0, z: z0 }, { x: x1, y: y1, z: z1 }, { x: x0, y: y1, z: z1 }, c);
      this.tri({ x: x1, y: cy, z: cz }, { x: x1, y: y1, z: z1 }, { x: x1, y: y0, z: z0 }, cap);
      this.tri({ x: x0, y: cy, z: cz }, { x: x0, y: y0, z: z0 }, { x: x0, y: y1, z: z1 }, cap);
    }
  }

  /** Faceted blob (tree crowns, bushes): an octahedron-ish low-poly sphere. */
  blob(cx: number, cy: number, cz: number, r: number, colour: THREE.ColorRepresentation, squash = 1, jitter = 0.18, seed = 1): void {
    const geo = new THREE.IcosahedronGeometry(r, 0);
    const p = geo.getAttribute('position');
    const rand = mulberry(seed);
    const c = new THREE.Color(colour);
    // Non-indexed icosahedron: each 3 vertices a face. Jitter shared corners consistently by position hash.
    const jit = new Map<string, number>();
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i < p.count; i++) {
      const v = new THREE.Vector3().fromBufferAttribute(p, i);
      const key = `${v.x.toFixed(3)},${v.y.toFixed(3)},${v.z.toFixed(3)}`;
      if (!jit.has(key)) jit.set(key, 1 + (rand() - 0.5) * 2 * jitter);
      v.multiplyScalar(jit.get(key)!);
      v.y *= squash;
      pts.push(v.add(new THREE.Vector3(cx, cy, cz)));
    }
    for (let i = 0; i < pts.length; i += 3) {
      const shade = 0.88 + rand() * 0.2;
      this.tri(pts[i], pts[i + 1], pts[i + 2], c.clone().multiplyScalar(shade));
    }
    geo.dispose();
  }

  /**
   * A rounded, lumpy ball with smooth shading (tree canopies, hedges): an icosphere with its corners pushed in
   * and out by a little noise, lit from the top a touch brighter so it reads as foliage in sun.
   */
  puff(cx: number, cy: number, cz: number, r: number, colour: THREE.ColorRepresentation, squash = 1, lump = 0.14, seed = 1, detail = 1): void {
    const geo = new THREE.IcosahedronGeometry(1, detail);
    const p = geo.getAttribute('position');
    const rand = mulberry(seed);
    const base = new THREE.Color(colour);
    const offs: THREE.Vector3[] = [];
    for (let k = 0; k < 5; k++) offs.push(new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize());
    for (let i = 0; i < p.count; i += 3) {
      const ids: number[] = [];
      for (let j = 0; j < 3; j++) {
        const v = new THREE.Vector3().fromBufferAttribute(p, i + j).normalize();
        let bump = 0;
        for (const o of offs) bump += Math.max(0, v.dot(o)) ** 3;
        const k = 1 + (bump - 0.6) * lump * 2;
        const n = v.clone();
        n.y /= squash;
        n.normalize();
        const c = base.clone().multiplyScalar(0.86 + 0.24 * (v.y * 0.5 + 0.5));
        ids.push(this.vertex(cx + v.x * r * k, cy + v.y * r * k * squash, cz + v.z * r * k, n.x, n.y, n.z, c));
      }
      this.idx.push(ids[0], ids[1], ids[2]);
    }
    geo.dispose();
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('aParams', new THREE.Float32BufferAttribute(this.par, 2));
    g.setAttribute('aExtra', new THREE.Float32BufferAttribute(this.ext, 4));
    g.setIndex(this.vertexCount > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }
}

/** Small deterministic PRNG so the town looks the same every time. */
export function mulberry(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Hash two integers into [0, 1). */
export function hash2(x: number, y: number, seed = 0): number {
  let h = (x * 374761393 + y * 668265263 + seed * 144269504) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
