import * as THREE from 'three';

/** Shape helpers for the calacas: lofted cloth, tapered tubes for bones, and normals without seams. */

/** One cross-section of a loft: a (super)ellipse at height y, centred on (x, z). */
export interface Ring {
  y: number;
  rx: number;
  rz: number;
  x?: number;
  z?: number;
  /** Superellipse power: 2 is an ellipse, higher is boxier (a tailored chest). */
  p?: number;
  /** Radial wobble: amplitude (fraction of radius) and count, for ruffles and folds. */
  wave?: [number, number];
}

export interface LoftOpts {
  /** Arc to sweep, in radians from +x toward +z; the default is all the way round. */
  a0?: number;
  a1?: number;
  /** Close the ends with a fan (needs a full sweep). */
  capTop?: boolean;
  capBottom?: boolean;
  /** Turn the surface inside out (a lining seen from within). */
  inward?: boolean;
}

/** Point on a ring at angle a (0 = +x, π/2 = front, +z). */
export function ringPoint(r: Ring, a: number, out = new THREE.Vector3()): THREE.Vector3 {
  const c = Math.cos(a);
  const s = Math.sin(a);
  const p = r.p ?? 2;
  const e = 2 / p;
  let k = 1;
  if (r.wave) k += r.wave[0] * Math.sin(a * r.wave[1]);
  return out.set((r.x ?? 0) + r.rx * k * Math.sign(c) * Math.abs(c) ** e, r.y, (r.z ?? 0) + r.rz * k * Math.sign(s) * Math.abs(s) ** e);
}

/** A surface through rings (listed top to bottom), seg segments around. */
export function loft(rings: Ring[], seg: number, o: LoftOpts = {}): THREE.BufferGeometry {
  const a0 = o.a0 ?? 0;
  const a1 = o.a1 ?? Math.PI * 2;
  const full = Math.abs(a1 - a0 - Math.PI * 2) < 1e-6;
  const cols = seg + 1;
  const pos: number[] = [];
  const idx: number[] = [];
  const v = new THREE.Vector3();
  for (const r of rings) {
    for (let j = 0; j < cols; j++) {
      ringPoint(r, a0 + ((a1 - a0) * j) / seg, v);
      pos.push(v.x, v.y, v.z);
    }
  }
  for (let i = 0; i < rings.length - 1; i++) {
    for (let j = 0; j < seg; j++) {
      const a = i * cols + j;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      // Rings run top to bottom and angles run from +x toward +z: this winding faces outward.
      idx.push(a, b, c, b, d, c);
    }
  }
  const cap = (ri: number, top: boolean) => {
    const r = rings[ri];
    const centre = pos.length / 3;
    pos.push(r.x ?? 0, r.y, r.z ?? 0);
    for (let j = 0; j < seg; j++) {
      const a = ri * cols + j;
      if (top) idx.push(centre, a + 1, a);
      else idx.push(centre, a, a + 1);
    }
  };
  if (full && o.capTop) cap(0, true);
  if (full && o.capBottom) cap(rings.length - 1, false);
  if (o.inward) for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  weldNormals(g);
  return g;
}

/** Average the normals of vertices that share a position, so seams and poles shade smoothly. */
export function weldNormals(g: THREE.BufferGeometry, eps = 1e-5): THREE.BufferGeometry {
  const pos = g.attributes.position as THREE.BufferAttribute;
  const nor = g.attributes.normal as THREE.BufferAttribute;
  if (!nor) return g;
  const groups = new Map<string, number[]>();
  const q = 1 / eps;
  for (let i = 0; i < pos.count; i++) {
    const key = `${Math.round(pos.getX(i) * q)},${Math.round(pos.getY(i) * q)},${Math.round(pos.getZ(i) * q)}`;
    const l = groups.get(key);
    if (l) l.push(i);
    else groups.set(key, [i]);
  }
  const n = new THREE.Vector3();
  for (const l of groups.values()) {
    if (l.length < 2) continue;
    n.set(0, 0, 0);
    for (const i of l) n.x += nor.getX(i), n.y += nor.getY(i), n.z += nor.getZ(i);
    if (n.lengthSq() < 1e-12) continue;
    n.normalize();
    for (const i of l) nor.setXYZ(i, n.x, n.y, n.z);
  }
  return g;
}

/**
 * A tube through points with a radius at each point (an elliptical section if ry is given), with rounded ends.
 * `up` steers which way the section's first axis points (default: whatever is most across the path).
 */
export function tube(points: THREE.Vector3[], rx: number[], radial = 6, o: { ry?: number[]; up?: THREE.Vector3; caps?: boolean } = {}): THREE.BufferGeometry {
  const n = points.length;
  const ry = o.ry ?? rx;
  const T: THREE.Vector3[] = [];
  for (let i = 0; i < n; i++) {
    const a = points[Math.max(0, i - 1)];
    const b = points[Math.min(n - 1, i + 1)];
    T.push(b.clone().sub(a).normalize());
  }
  // First frame across the path, then carried along it without twisting.
  let N = (o.up ?? new THREE.Vector3(0, 1, 0)).clone();
  if (Math.abs(N.dot(T[0])) > 0.95) N = Math.abs(T[0].x) < 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1);
  N.sub(T[0].clone().multiplyScalar(N.dot(T[0]))).normalize();
  const Ns: THREE.Vector3[] = [N.clone()];
  for (let i = 1; i < n; i++) {
    const prev = Ns[i - 1];
    const q = new THREE.Quaternion().setFromUnitVectors(T[i - 1], T[i]);
    const nn = prev.clone().applyQuaternion(q);
    nn.sub(T[i].clone().multiplyScalar(nn.dot(T[i]))).normalize();
    Ns.push(nn);
  }
  const pos: number[] = [];
  const idx: number[] = [];
  const cols = radial + 1;
  for (let i = 0; i < n; i++) {
    const Bn = new THREE.Vector3().crossVectors(T[i], Ns[i]).normalize();
    for (let j = 0; j < cols; j++) {
      const a = (j / radial) * Math.PI * 2;
      const p = points[i]
        .clone()
        .addScaledVector(Ns[i], Math.cos(a) * rx[i])
        .addScaledVector(Bn, Math.sin(a) * ry[i]);
      pos.push(p.x, p.y, p.z);
    }
  }
  for (let i = 0; i < n - 1; i++)
    for (let j = 0; j < radial; j++) {
      const a = i * cols + j;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
  if (o.caps !== false) {
    for (const end of [0, n - 1]) {
      const centre = pos.length / 3;
      const dir = end === 0 ? T[0].clone().negate() : T[n - 1].clone();
      const r = Math.min(rx[end], ry[end]) * 0.7;
      const p = points[end].clone().addScaledVector(dir, r);
      pos.push(p.x, p.y, p.z);
      for (let j = 0; j < radial; j++) {
        const a = end * cols + j;
        if (end === 0) idx.push(centre, a + 1, a);
        else idx.push(centre, a, a + 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  weldNormals(g);
  return g;
}

/** A long bone from a to b: a shaft that swells into knobbly ends. */
export function longBone(a: THREE.Vector3, b: THREE.Vector3, r: number, radial = 5, knob = 1.55): THREE.BufferGeometry {
  if (radial <= 4) {
    // small bones (fingers, toes): a waisted shaft between two knuckles
    const pts = [0, 0.5, 1].map((t) => a.clone().lerp(b, t));
    return tube(pts, [r * knob, r * 0.85, r * knob], radial);
  }
  const pts = [0, 0.12, 0.5, 0.88, 1].map((t) => a.clone().lerp(b, t));
  return tube(pts, [r * knob, r * 1.05, r * 0.82, r * 1.05, r * knob], radial);
}

/** A tiny faceted bead (studs, buttons that only need to glint). */
export function bead(c: THREE.Vector3, r: number, flat = 1): THREE.BufferGeometry {
  const g = new THREE.OctahedronGeometry(r, 0);
  g.scale(1, 1, flat);
  g.translate(c.x, c.y, c.z);
  return g;
}

/** A sphere scaled into an ellipsoid at a point. */
export function blob(c: THREE.Vector3, rx: number, ry: number, rz: number, w = 10, h = 8): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, w, h);
  g.scale(rx, ry, rz);
  g.translate(c.x, c.y, c.z);
  weldNormals(g);
  return g;
}

/** A small flat disc lying on a surface at p facing n (for painted dots and petals). */
export function decal(p: THREE.Vector3, n: THREE.Vector3, r: number, segs = 6, stretch = 1, spin = 0): THREE.BufferGeometry {
  const g = new THREE.CircleGeometry(r, segs);
  g.scale(stretch, 1, 1);
  g.rotateZ(spin);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), n.clone().normalize());
  g.applyQuaternion(q);
  g.translate(p.x, p.y, p.z);
  return g;
}

export const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
