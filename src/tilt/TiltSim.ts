/**
 * Shallow water on a tilting table: a "virtual pipes" height-field model. Every cell holds a water depth on a
 * fixed terrain height; every edge between two cells carries a flow that is accelerated by the difference in
 * their surface heights and keeps its momentum, so water sloshes, overtops sills and rocks back.
 *
 * Tilting the table adds a slope to gravity: the surface that water seeks is terrain + depth + sx·x + sz·z,
 * where sx and sz are the tangents of the tilt (positive sx raises the +x side, so water runs toward -x).
 *
 * Volume is conserved exactly: an outflow limiter never lets a cell give more than it holds.
 */
export class TiltSim {
  /** Terrain height per cell (row-major, x fastest). */
  readonly b: Float32Array;
  /** Water depth per cell. */
  readonly d: Float32Array;
  /** Flow across the edge between (i, j) and (i + 1, j), volume per second, positive toward +x. */
  readonly qx: Float32Array;
  /** Flow across the edge between (i, j) and (i, j + 1), positive toward +z. */
  readonly qz: Float32Array;
  private scale: Float32Array;
  /** Gravity, in world units per second². Higher than real for a lively tabletop slosh. */
  g = 30;
  /** Fraction of momentum lost per second everywhere, and extra drag in shallow water. */
  damping = 0.25;
  friction = 0.012;

  constructor(
    readonly nx: number,
    readonly nz: number,
    /** Cell size in world units. */
    readonly dx: number,
    terrain: ArrayLike<number>,
  ) {
    this.b = Float32Array.from(terrain);
    this.d = new Float32Array(nx * nz);
    this.qx = new Float32Array((nx - 1) * nz);
    this.qz = new Float32Array(nx * (nz - 1));
    this.scale = new Float32Array(nx * nz);
  }

  /** Fill the cells inside a rectangle (cell indices, inclusive) up to a surface height. */
  fill(i0: number, j0: number, i1: number, j1: number, level: number): void {
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const k = j * this.nx + i;
      this.d[k] = Math.max(this.d[k], level - this.b[k]);
    }
  }

  volume(): number {
    let v = 0;
    for (let k = 0; k < this.d.length; k++) v += this.d[k];
    return v * this.dx * this.dx;
  }

  /** Advance by dt seconds with the table tilted by (sx, sz). Keep dt under about dx / (3·√(g·depth)). */
  step(dt: number, sx: number, sz: number): void {
    const { nx, nz, dx, b, d, qx, qz, scale, g } = this;
    const sxc = sx * dx;
    const szc = sz * dx;
    const keep = Math.max(0, 1 - this.damping * dt);
    // 1. Accelerate every edge's flow by the surface difference across it.
    for (let j = 0; j < nz; j++) {
      const row = j * nx;
      for (let i = 0; i < nx - 1; i++) {
        const a = row + i;
        const c = a + 1;
        const ha = b[a] + d[a];
        const hc = b[c] + d[c];
        // Water deep enough to move across this edge: above the higher of the two beds.
        const h = Math.max(ha, hc) - Math.max(b[a], b[c]);
        const e = j * (nx - 1) + i;
        if (h <= 0) {
          qx[e] = 0;
          continue;
        }
        let q = qx[e] * keep + dt * g * h * (ha - hc - sxc);
        q /= 1 + (dt * this.friction) / (h * h + 1e-4);
        qx[e] = q;
      }
    }
    for (let j = 0; j < nz - 1; j++) {
      const row = j * nx;
      for (let i = 0; i < nx; i++) {
        const a = row + i;
        const c = a + nx;
        const ha = b[a] + d[a];
        const hc = b[c] + d[c];
        const h = Math.max(ha, hc) - Math.max(b[a], b[c]);
        const e = row + i;
        if (h <= 0) {
          qz[e] = 0;
          continue;
        }
        let q = qz[e] * keep + dt * g * h * (ha - hc - szc);
        q /= 1 + (dt * this.friction) / (h * h + 1e-4);
        qz[e] = q;
      }
    }
    // 2. No cell may give away more water than it holds: scale down its outflows.
    const area = dx * dx;
    for (let j = 0; j < nz; j++) {
      for (let i = 0; i < nx; i++) {
        const k = j * nx + i;
        let out = 0;
        if (i < nx - 1) out += Math.max(0, qx[j * (nx - 1) + i]);
        if (i > 0) out += Math.max(0, -qx[j * (nx - 1) + i - 1]);
        if (j < nz - 1) out += Math.max(0, qz[k]);
        if (j > 0) out += Math.max(0, -qz[k - nx]);
        const have = d[k] * area;
        scale[k] = out * dt > have ? have / (out * dt) : 1;
      }
    }
    for (let j = 0; j < nz; j++) {
      for (let i = 0; i < nx - 1; i++) {
        const e = j * (nx - 1) + i;
        const q = qx[e];
        qx[e] = q * (q > 0 ? scale[j * nx + i] : scale[j * nx + i + 1]);
      }
    }
    for (let j = 0; j < nz - 1; j++) {
      for (let i = 0; i < nx; i++) {
        const e = j * nx + i;
        const q = qz[e];
        qz[e] = q * (q > 0 ? scale[e] : scale[e + nx]);
      }
    }
    // 3. Move the water.
    const f = dt / area;
    for (let j = 0; j < nz; j++) {
      for (let i = 0; i < nx; i++) {
        const k = j * nx + i;
        let net = 0;
        if (i < nx - 1) net -= qx[j * (nx - 1) + i];
        if (i > 0) net += qx[j * (nx - 1) + i - 1];
        if (j < nz - 1) net -= qz[k];
        if (j > 0) net += qz[k - nx];
        const v = d[k] + net * f;
        d[k] = v > 0 ? v : 0;
      }
    }
  }

  /** Total flow (signed, volume per second) across a run of edges: x-edges at column i, rows j0..j1. */
  flowX(i: number, j0: number, j1: number): number {
    let s = 0;
    for (let j = j0; j <= j1; j++) s += this.qx[j * (this.nx - 1) + i];
    return s;
  }

  /** Total flow across z-edges between rows j and j + 1, columns i0..i1. */
  flowZ(j: number, i0: number, i1: number): number {
    let s = 0;
    for (let i = i0; i <= i1; i++) s += this.qz[j * this.nx + i];
    return s;
  }

  /** Water velocity at a cell centre (world units per second), averaged from the flows on its edges. */
  velocity(i: number, j: number, out: { x: number; z: number }): { x: number; z: number } {
    const { nx, nz, dx } = this;
    const k = j * nx + i;
    const h = Math.max(this.d[k], 0.02);
    const qL = i > 0 ? this.qx[j * (nx - 1) + i - 1] : 0;
    const qR = i < nx - 1 ? this.qx[j * (nx - 1) + i] : 0;
    const qU = j > 0 ? this.qz[k - nx] : 0;
    const qD = j < nz - 1 ? this.qz[k] : 0;
    out.x = (qL + qR) / (2 * h * dx);
    out.z = (qU + qD) / (2 * h * dx);
    return out;
  }
}
