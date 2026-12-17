import { M, RoundedBoxGeometry, THREE } from '../../common';
import type { Flora } from './flora';
import { panel, type Atlas } from './paint';
import { rod, type Batches } from './parts';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** Faded paint, rust gathering low down and round the arches. */
const weathered = (base: number) => {
  const b = new THREE.Color(base);
  const rust = new THREE.Color(0x6a3a22);
  return (p: THREE.Vector3, _n: THREE.Vector3, c: THREE.Color) => {
    c.copy(b);
    const k = Math.max(0, Math.min(1, (0.95 - p.y) * 2.2)) * 0.55 + Math.max(0, Math.sin(p.x * 13.1 + p.z * 7.7) * Math.sin(p.z * 5.3 - p.y * 9.1) - 0.75) * 1.6;
    c.lerp(rust, Math.min(0.7, k));
  };
};

/**
 * An old rounded flatbed: bulbous fenders, a tall grille, a stake bed piled with marigolds and buckets, its tailgate
 * let down. Built in its own frame (rear at the origin, facing +z) and placed by `m`.
 */
export function buildTruck(B: Batches, F: Flora, atlas: Atlas, base: THREE.Vector3, ry: number): { loaderStand: THREE.Vector3; tail: THREE.Vector3 } {
  const T = new THREE.Matrix4().makeRotationY(ry).setPosition(base);
  const at = (m: THREE.Matrix4) => T.clone().multiply(m);
  const P = (x: number, y: number, z: number) => V(x, y, z).applyMatrix4(T);
  const body = 0x6fa2a4;
  const shadeBody = (p: THREE.Vector3, n: THREE.Vector3, c: THREE.Color) => weathered(body)(p.clone().sub(base), n, c);

  // wheels
  const wheel = (x: number, z: number) => {
    const m = at(M(x, 0.42, z, 0, 0, Math.PI / 2));
    B.rubber.add(new THREE.TorusGeometry(0.31, 0.11, 8, 20).rotateY(Math.PI / 2), at(M(x, 0.42, z)));
    B.paint.add(new THREE.CylinderGeometry(0.24, 0.24, 0.14, 18), m, { color: 0xe6dcc0 });
    B.chrome.add(new THREE.SphereGeometry(0.09, 12, 8).scale(0.6, 1, 1), at(M(x + Math.sign(x) * 0.07, 0.42, z)));
  };
  for (const x of [-0.8, 0.8]) for (const z of [1.0, 4.15]) wheel(x, z);
  // chassis, axles
  for (const x of [-0.45, 0.45]) B.black.add(new THREE.BoxGeometry(0.1, 0.18, 4.9), at(M(x, 0.62, 2.55)));
  for (const z of [1.0, 4.15]) rod(B.black, P(-0.75, 0.42, z), P(0.75, 0.42, z), 0.05, 6);

  // the bed: planks on bearers, stake sides, the tailgate let down
  B.wood.add(new THREE.BoxGeometry(1.95, 0.08, 2.85), at(M(0, 1.02, 1.5)), { uv: 2.4, color: 0x9b7550 });
  for (let z = 0.25; z < 2.9; z += 0.6) B.black.add(new THREE.BoxGeometry(1.95, 0.1, 0.08), at(M(0, 0.93, z)));
  for (const x of [-0.95, 0.95]) {
    for (let z = 0.15; z < 2.95; z += 0.68) B.wood.add(new THREE.BoxGeometry(0.06, 0.62, 0.07), at(M(x, 1.34, z)), { color: 0x7a5a3c });
    for (const y of [1.22, 1.52]) B.wood.add(new THREE.BoxGeometry(0.05, 0.12, 2.85), at(M(x, y, 1.5)), { uv: 2.4, color: 0x8a6848 });
  }
  B.wood.add(new THREE.BoxGeometry(1.95, 0.7, 0.07), at(M(0, 1.4, 2.95)), { uv: 2.4, color: 0x8a6848 });
  B.wood.add(new THREE.BoxGeometry(1.9, 0.55, 0.06), at(M(0, 0.78, -0.02, 0, 0.0, 0)), { uv: 2.4, color: 0x8a6848 });
  for (const x of [-0.7, 0.7]) rod(B.black, P(x, 1.02, 0.0), P(x, 0.55, -0.02), 0.012, 4);
  // rear mudguards
  for (const x of [-0.8, 0.8]) B.paint.add(new THREE.CylinderGeometry(0.5, 0.5, 0.3, 14, 1, true, -Math.PI / 2, Math.PI).rotateZ(Math.PI / 2), at(M(x, 0.48, 1.0)), { color: 0x2a2a2a });

  // cab and hood, rounded; fenders; grille
  B.paint.add(new RoundedBoxGeometry(1.7, 1.25, 1.2, 4, 0.24), at(M(0, 1.62, 3.6)), { shade: shadeBody });
  B.paint.add(new RoundedBoxGeometry(1.76, 0.12, 1.28, 2, 0.05), at(M(0, 2.24, 3.6)), { shade: shadeBody });
  B.paint.add(new RoundedBoxGeometry(1.08, 0.72, 1.25, 4, 0.22), at(M(0, 1.42, 4.75, 0, 0.05, 0)), { shade: shadeBody });
  for (const s of [-1, 1]) {
    B.paint.add(new THREE.SphereGeometry(0.5, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.42, 0.95, 1.25), at(M(s * 0.8, 0.72, 4.15)), { shade: shadeBody });
    B.paint.add(new THREE.BoxGeometry(0.34, 0.05, 1.1), at(M(s * 0.86, 0.68, 3.4)), { color: 0x2a2a2a });
    // headlamps on the fenders
    B.chrome.add(new THREE.CylinderGeometry(0.13, 0.11, 0.16, 16).rotateX(Math.PI / 2), at(M(s * 0.68, 1.35, 4.95)));
    B.white.add(new THREE.CircleGeometry(0.11, 16), at(M(s * 0.68, 1.35, 5.035)), { color: 0xf0f0e8 });
    // doors: the outline and the name
    B.black.add(new THREE.BoxGeometry(0.01, 0.9, 0.012), at(M(s * 0.855, 1.55, 3.05)));
    B.black.add(new THREE.BoxGeometry(0.01, 0.9, 0.012), at(M(s * 0.855, 1.55, 4.1)));
    B.atlas.add(panel(atlas.truck, 0.88), at(M(s * 0.862, 1.42, 3.58, s * Math.PI / 2)));
    // side windows
    B.dark.add(new THREE.BoxGeometry(0.02, 0.36, 0.72), at(M(s * 0.85, 1.98, 3.55)));
    // mirror
    rod(B.chrome, P(s * 0.86, 1.9, 4.05), P(s * 1.08, 2.0, 4.15), 0.012, 4);
    B.chrome.add(new THREE.CylinderGeometry(0.07, 0.07, 0.02, 12).rotateX(Math.PI / 2), at(M(s * 1.1, 2.05, 4.16)));
  }
  B.dark.add(new THREE.BoxGeometry(1.3, 0.42, 0.04), at(M(0, 1.98, 4.19, 0, -0.18, 0)));
  B.dark.add(new THREE.BoxGeometry(0.9, 0.3, 0.03), at(M(0, 1.95, 2.99)));
  // grille: a tall rounded frame with bars
  B.chrome.add(new THREE.TorusGeometry(0.36, 0.035, 6, 20, Math.PI), at(M(0, 1.42, 5.39)));
  B.chrome.add(new THREE.BoxGeometry(0.75, 0.05, 0.06), at(M(0, 1.05, 5.39)));
  for (let k = -4; k <= 4; k++) {
    const x = k * 0.075;
    const h = 0.36 + Math.sqrt(Math.max(0, 0.36 * 0.36 - x * x));
    B.chrome.add(new THREE.BoxGeometry(0.025, h, 0.03), at(M(x, 1.05 + h / 2, 5.38)));
  }
  B.chrome.add(new THREE.BoxGeometry(2.0, 0.13, 0.1), at(M(0, 0.62, 5.45)));
  B.chrome.add(new THREE.BoxGeometry(1.95, 0.1, 0.08), at(M(0, 0.62, -0.08)));
  B.chrome.add(new THREE.SphereGeometry(0.06, 8, 6), at(M(0, 1.84, 5.32)));
  // steering wheel and seat glimpsed through the glass
  B.black.add(new THREE.TorusGeometry(0.17, 0.02, 5, 16), at(M(0.35, 1.72, 3.95, 0, -0.9, 0)));
  B.wood.add(new THREE.BoxGeometry(1.4, 0.16, 0.5), at(M(0, 1.3, 3.25)), { color: 0x5a3a2a });

  // the load: buckets along the headboard, bunches laid in rows, a heap at the back
  const r = F.r;
  for (let x = -0.72; x <= 0.75; x += 0.36) F.bucketOf(r() < 0.5 ? 'statice' : 'cloud', P(x, 1.06, 2.7), 1.0, 0.5);
  for (let row = 0; row < 3; row++) {
    const z = 1.95 - row * 0.5;
    for (let x = -0.75; x <= 0.76; x += 0.25) {
      const p = P(x + (r() - 0.5) * 0.05, 1.18 + (row % 2) * 0.06 + r() * 0.06, z);
      F.lying('marigold', p, V(Math.sin(ry), 0.05, Math.cos(ry)).multiplyScalar(-1), 0.42, 0.14);
    }
  }
  F.heap(P(0, 1.06, 0.55), 0.85, 0.45, 0.42, ry, 'marigold', 1.1);
  return { loaderStand: P(0.25, 1.06, 1.15), tail: P(0, 1.0, -0.35) };
}
