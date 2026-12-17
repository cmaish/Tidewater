import * as THREE from 'three';

/**
 * Props for the crew's hands and poses: a tankard, a broom, an oar, a barrel, a crate, a rope, a coil of rope and a
 * stretch of ratlines. Each is a small group at its own origin (see each for where that is), casting shadows.
 * Pair them with the poses in `pose` (common): the poses return where an oar, a broom or a rope should go.
 */

const mat = (color: number, rough: number, metal = 0) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
const WOOD = mat(0x7a5434, 0.75);
const DARK_WOOD = mat(0x4a3020, 0.7);
const IRON = mat(0x2e2c2a, 0.55, 0.6);
const PEWTER = mat(0x9a9890, 0.35, 0.8);
const TAR_ROPE = mat(0x4a3a26, 0.9);
const HEMP = mat(0xa88a5a, 0.92);
const STRAW = mat(0xb8985a, 0.95);

function shadowed<T extends THREE.Object3D>(o: T): T {
  o.traverse((c) => {
    if ((c as THREE.Mesh).isMesh) {
      c.castShadow = true;
      c.receiveShadow = true;
    }
  });
  return o;
}

/** A pewter tankard with a lid and a handle; origin at the handle's middle (hang it on a hand bone). */
export function propTankard(): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.042, 0.1, 14), PEWTER);
  body.position.set(0, 0, 0.05);
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.039, 0.039, 0.008, 14), PEWTER);
  lid.position.set(0, 0.054, 0.05);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.006, 5, 10, Math.PI).rotateY(Math.PI / 2).rotateX(-Math.PI / 2), PEWTER);
  handle.position.set(0, 0, 0.012);
  handle.rotation.set(0, 0, 0);
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.003, 4, 14).rotateX(Math.PI / 2), PEWTER);
  band.position.set(0, -0.04, 0.05);
  g.add(body, lid, handle, band);
  return shadowed(g);
}

/** A besom broom: a long handle up +y from the origin, the bundle of twigs at the origin (on the ground). */
export function propBroom(length = 1.35): THREE.Group {
  const g = new THREE.Group();
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, length, 7).translate(0, length / 2 + 0.12, 0), WOOD);
  const twigs = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.085, 0.28, 10, 1, true).translate(0, 0.14, 0), STRAW);
  (twigs.material as THREE.Material).side = THREE.DoubleSide;
  const tie = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.03, 10).translate(0, 0.25, 0), TAR_ROPE);
  g.add(handle, twigs, tie);
  return shadowed(g);
}

/** An oar along +z from its handle (the origin) to its blade; the loom is leathered where it rests in the rowlock. */
export function propOar(length = 2.3): THREE.Group {
  const g = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, length, 8).rotateX(Math.PI / 2).translate(0, 0, length / 2), WOOD);
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.16, 8).rotateX(Math.PI / 2).translate(0, 0, 0.06), DARK_WOOD);
  const leather = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.14, 8).rotateX(Math.PI / 2).translate(0, 0, length * 0.3), mat(0x3a2414, 0.6));
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.014, 0.5).translate(0, 0, length - 0.24), WOOD);
  g.add(shaft, grip, leather, blade);
  return shadowed(g);
}

/** A barrel standing on its end, origin at the centre; radius about 0.2 and 0.56 tall. */
export function propBarrel(r = 0.2, h = 0.56): THREE.Group {
  const g = new THREE.Group();
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    pts.push(new THREE.Vector2(r * (0.86 + 0.14 * Math.sin(Math.PI * t)), -h / 2 + h * t));
  }
  const staves = new THREE.Mesh(new THREE.LatheGeometry(pts, 20), WOOD);
  const lid = new THREE.Mesh(new THREE.CircleGeometry(r * 0.84, 18).rotateX(-Math.PI / 2).translate(0, h / 2 - 0.012, 0), DARK_WOOD);
  const lid2 = new THREE.Mesh(new THREE.CircleGeometry(r * 0.84, 18).rotateX(Math.PI / 2).translate(0, -h / 2 + 0.012, 0), DARK_WOOD);
  g.add(staves, lid, lid2);
  for (const y of [-0.38, -0.3, 0.3, 0.38]) {
    const k = 0.86 + 0.14 * Math.sin(Math.PI * (0.5 + y));
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(r * k + 0.003, 0.006, 4, 22).rotateX(Math.PI / 2), IRON);
    hoop.position.y = y * h;
    g.add(hoop);
  }
  return shadowed(g);
}

/** A plank crate, origin at the middle of its base. */
export function propCrate(w = 0.5, h = 0.42, d = 0.42): THREE.Group {
  const g = new THREE.Group();
  const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0), WOOD);
  g.add(box);
  // battens on the faces
  for (const s of [-1, 1]) {
    for (const y of [0.04, h - 0.04]) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(w + 0.012, 0.05, 0.016), DARK_WOOD);
      b.position.set(0, y, s * (d / 2 + 0.004));
      const c = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.05, d + 0.012), DARK_WOOD);
      c.position.set(s * (w / 2 + 0.004), y, 0);
      g.add(b, c);
    }
  }
  return shadowed(g);
}

/** A rope through the points (world space), tarred or plain hemp. */
export function propRope(points: THREE.Vector3[], r = 0.012, tarred = false): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(points);
  const m = new THREE.Mesh(new THREE.TubeGeometry(curve, Math.max(8, points.length * 10), r, 6), tarred ? TAR_ROPE : HEMP);
  return shadowed(m);
}

/** A coil of rope lying flat, origin at its centre on the ground. */
export function propCoil(r = 0.22, turns = 4): THREE.Group {
  const g = new THREE.Group();
  for (let i = 0; i < turns; i++) {
    const t = new THREE.Mesh(new THREE.TorusGeometry(r - i * 0.028, 0.016, 5, 24).rotateX(Math.PI / 2), HEMP);
    t.position.y = 0.016 + (i % 2) * 0.014;
    g.add(t);
  }
  return shadowed(g);
}

/**
 * A stretch of ratlines: two tarred shrouds `width` apart rising `height` from their deadeyes on a rail at the origin,
 * with rungs every `rung` (the first at the rail's height, 0). The net faces +z and -z; the shrouds are at x ±width/2.
 */
export function propRatlines(width = 0.8, height = 3, rung = 0.33): THREE.Group {
  const g = new THREE.Group();
  for (const s of [-1, 1]) {
    const shroud = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, height, 6).translate(s * width / 2, height / 2, 0), TAR_ROPE);
    const eye = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.03, 10).rotateX(Math.PI / 2), DARK_WOOD);
    eye.position.set(s * width / 2, -0.06, 0);
    g.add(shroud, eye);
  }
  for (let y = 0; y <= height - 0.1; y += rung) {
    const r = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, width, 5).rotateZ(Math.PI / 2), TAR_ROPE);
    r.position.y = y;
    g.add(r);
  }
  const rail = new THREE.Mesh(new THREE.BoxGeometry(width + 0.5, 0.08, 0.12), DARK_WOOD);
  rail.position.y = -0.12;
  g.add(rail);
  return shadowed(g);
}

/** Point an object's +y (a broom) or +z (an oar) from a to b. */
export function aimAlong(o: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, axis: 'y' | 'z' = 'y'): void {
  o.position.copy(a);
  const d = b.clone().sub(a).normalize();
  o.quaternion.setFromUnitVectors(axis === 'y' ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, 0, 1), d);
}

const _q = new THREE.Quaternion();
const _p = new THREE.Quaternion();
/** Turn a held object (hung on a bone) so it stays upright in the world, tipped by tilt about its parent's x. */
export function keepUpright(o: THREE.Object3D, tilt = 0, yaw = 0): void {
  if (!o.parent) return;
  o.parent.updateWorldMatrix(true, false);
  o.parent.getWorldQuaternion(_p);
  _q.setFromEuler(new THREE.Euler(tilt, yaw, 0, 'YXZ'));
  o.quaternion.copy(_p.invert().multiply(_q));
}
