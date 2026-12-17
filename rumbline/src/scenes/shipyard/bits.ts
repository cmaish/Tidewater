import { THREE, Batch, type AddOpts } from '../../common';

const UP = new THREE.Vector3(0, 1, 0);

/** A box of section w × d running from a to b (its length along its own y), turned `roll` about that axis. */
export function beam(b: Batch, a: THREE.Vector3, c: THREE.Vector3, w: number, d: number, opts: AddOpts = {}, roll = 0): void {
  // timber takes the plank texture at a low density, so its grain runs long and the board joints are rare
  opts = { uv: 0.5, ...opts };
  const len = a.distanceTo(c);
  if (!(len > 1e-4)) return;
  const dir = c.clone().sub(a).divideScalar(len);
  const q = new THREE.Quaternion().setFromUnitVectors(UP, dir);
  if (roll) q.multiply(new THREE.Quaternion().setFromAxisAngle(UP, roll));
  const m = new THREE.Matrix4().compose(a.clone().lerp(c, 0.5), q, new THREE.Vector3(1, 1, 1));
  b.add(new THREE.BoxGeometry(w, len, d), m, opts);
}

/** A round pole (or a log) from a to b, radius r0 at a and r1 at b. */
export function pole(b: Batch, a: THREE.Vector3, c: THREE.Vector3, r0: number, r1 = r0, opts: AddOpts = {}, radial = 7): void {
  opts = { uv: 0.5, ...opts };
  const len = a.distanceTo(c);
  if (!(len > 1e-4)) return;
  const dir = c.clone().sub(a).divideScalar(len);
  const q = new THREE.Quaternion().setFromUnitVectors(UP, dir);
  const m = new THREE.Matrix4().compose(a.clone().lerp(c, 0.5), q, new THREE.Vector3(1, 1, 1));
  b.add(new THREE.CylinderGeometry(r1, r0, len, radial, 1), m, opts);
}

/** A ladder from foot to top: two rails and rungs every 0.3. */
export function ladder(b: Batch, foot: THREE.Vector3, top: THREE.Vector3, width = 0.42, opts: AddOpts = {}): void {
  const dir = top.clone().sub(foot);
  const len = dir.length();
  dir.divideScalar(len);
  // the ladder's breadth runs level, across its climb
  const side = new THREE.Vector3().crossVectors(dir, UP);
  if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
  side.normalize().multiplyScalar(width / 2);
  for (const s of [-1, 1]) beam(b, foot.clone().addScaledVector(side, s), top.clone().addScaledVector(side, s), 0.05, 0.035, opts);
  for (let d = 0.25; d < len - 0.1; d += 0.3) {
    const p = foot.clone().addScaledVector(dir, d);
    beam(b, p.clone().addScaledVector(side, -1), p.clone().addScaledVector(side, 1), 0.03, 0.03, opts);
  }
}

/** An A-frame trestle across z at x, its top beam (length `span`) at height `top` above `y`. */
export function trestle(b: Batch, x: number, y: number, z: number, top: number, span = 0.9, opts: AddOpts = {}, ry = 0): void {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = ry;
  g.updateMatrixWorld(true);
  const W = (px: number, py: number, pz: number) => new THREE.Vector3(px, py, pz).applyMatrix4(g.matrixWorld);
  const spread = Math.max(0.18, top * 0.28);
  for (const s of [-1, 1]) {
    beam(b, W(-spread, 0, s * span * 0.38), W(-0.04, top - 0.06, s * span * 0.34), 0.07, 0.07, opts);
    beam(b, W(spread, 0, s * span * 0.38), W(0.04, top - 0.06, s * span * 0.34), 0.07, 0.07, opts);
  }
  beam(b, W(0, top - 0.05, -span / 2), W(0, top - 0.05, span / 2), 0.12, 0.1, opts);
  beam(b, W(-spread * 0.55, top * 0.45, 0), W(spread * 0.55, top * 0.45, 0), 0.05, 0.04, opts);
}

/** Deterministic randoms. */
export function rng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

/** Wood tints: fresh-cut, seasoned, weathered, tarred. */
export const WOOD = { fresh: 0xd2b080, seasoned: 0xb08a5e, grey: 0x8a7a66, dark: 0x5a4430, tar: 0x2e241a };
