import * as THREE from 'three';
import { Batch, M } from '../kit';

/**
 * A guitar (or, with sc > 1 and a deeper body, a big bass guitar), built standing up: the body's tail at y = 0,
 * the soundboard facing +z, the neck up +y. Waisted body with rounded edges, a sound hole with its rosette, a
 * bridge, a fretboard with frets, strings, and a slotted head with its pegs. Coloured per vertex, for one mesh.
 *
 *   body   y 0 … 0.372·sc     neck y 0.36 … 0.78·sc     head y 0.78 … 0.89·sc     soundboard at z ≈ +0.045·sc
 */
export function addGuitar(b: Batch, sc: number, wood: number, opts: { depth?: number; top?: number; m?: THREE.Matrix4 } = {}): Batch {
  const depth = opts.depth ?? 1;
  const base = opts.m ?? new THREE.Matrix4();
  const at = (m: THREE.Matrix4) => base.clone().multiply(m);
  const woodC = new THREE.Color(wood);
  const topC = new THREE.Color(opts.top ?? woodC.clone().lerp(new THREE.Color(0xe0b878), 0.45).getHex());
  const backC = woodC.clone().multiplyScalar(0.7);
  const rimC = new THREE.Color(0x1e120a);

  // Body outline: lower bout, waist, upper bout, as a smooth closed curve (right side up, left side down).
  const half: [number, number][] = [[0.0, 0.0], [0.085, 0.006], [0.135, 0.04], [0.15, 0.095], [0.13, 0.16], [0.104, 0.2], [0.112, 0.25], [0.122, 0.3], [0.1, 0.35], [0.05, 0.37], [0.0, 0.372]];
  const pts: THREE.Vector2[] = [];
  for (const [x, y] of half) pts.push(new THREE.Vector2(x * sc, y * sc));
  for (let i = half.length - 2; i > 0; i--) pts.push(new THREE.Vector2(-half[i][0] * sc, half[i][1] * sc));
  const shape = new THREE.Shape();
  shape.moveTo(pts[0].x, pts[0].y);
  shape.splineThru([...pts.slice(1), pts[0].clone()]);
  const thick = 0.07 * sc * depth;
  const bevel = 0.007 * sc;
  const body = new THREE.ExtrudeGeometry(shape, { depth: thick, curveSegments: 40, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2 });
  body.translate(0, 0, -thick / 2);
  const front = thick / 2 + bevel;
  // Soundboard light, back darker, the sides and the rounded binding dark (by facing).
  b.add(body, base, {
    shade: (_p, n, c) => {
      if (n.z > 0.8) c.copy(topC);
      else if (n.z < -0.8) c.copy(backC);
      else if (Math.abs(n.z) > 0.25) c.copy(rimC);
      else c.copy(woodC).multiplyScalar(0.85);
    },
  });

  // Sound hole and rosette.
  const hy = 0.255 * sc;
  b.add(new THREE.CircleGeometry(0.036 * sc, 20), at(M(0, hy, front + 0.0006)), { color: 0x070403 });
  b.add(new THREE.RingGeometry(0.037 * sc, 0.046 * sc, 24), at(M(0, hy, front + 0.0006)), { color: 0x2a1a10 });
  b.add(new THREE.RingGeometry(0.04 * sc, 0.043 * sc, 24), at(M(0, hy, front + 0.0009)), { color: 0xd8c49a });
  // Bridge with its saddle.
  b.add(new THREE.BoxGeometry(0.08 * sc, 0.016 * sc, 0.007 * sc), at(M(0, 0.1 * sc, front + 0.0035 * sc)), { color: 0x24160c });
  b.add(new THREE.BoxGeometry(0.052 * sc, 0.003 * sc, 0.004 * sc), at(M(0, 0.104 * sc, front + 0.008 * sc)), { color: 0xe8dcc0 });

  // Neck, heel and fretboard (running a little over the body), frets.
  const n0 = 0.355 * sc;
  const n1 = 0.78 * sc;
  const nz = front - 0.014 * sc;
  b.add(new THREE.BoxGeometry(0.044 * sc, n1 - n0, 0.026 * sc), at(M(0, (n0 + n1) / 2, nz)), { color: woodC.clone().multiplyScalar(0.75).getHex() });
  b.add(new THREE.BoxGeometry(0.046 * sc, 0.03 * sc, thick * 0.8), at(M(0, n0 + 0.012 * sc, 0)), { color: woodC.clone().multiplyScalar(0.75).getHex() });
  const fbz = nz + 0.013 * sc + 0.003 * sc;
  const f0 = 0.3 * sc;
  b.add(new THREE.BoxGeometry(0.046 * sc, n1 - f0, 0.006 * sc), at(M(0, (f0 + n1) / 2, fbz)), { color: 0x160e08 });
  for (let i = 1; i <= 12; i++) {
    const y = n1 - (n1 - 0.13 * sc) * (1 - Math.pow(2, -i / 12));
    if (y < f0) break;
    b.add(new THREE.BoxGeometry(0.046 * sc, 0.0028 * sc, 0.0035 * sc), at(M(0, y, fbz + 0.003 * sc)), { color: 0xb8b0a0 });
  }
  b.add(new THREE.BoxGeometry(0.046 * sc, 0.005 * sc, 0.008 * sc), at(M(0, n1, fbz + 0.003 * sc)), { color: 0xe8dcc0 });
  // Strings, bridge to nut, fanning slightly.
  const sz = fbz + 0.0065 * sc;
  for (let i = 0; i < 6; i++) {
    const u = (i - 2.5) / 2.5;
    const a = new THREE.Vector3(u * 0.023 * sc, 0.104 * sc, front + 0.0095 * sc);
    const z = new THREE.Vector3(u * 0.018 * sc, n1, sz);
    const len = a.distanceTo(z);
    const g = new THREE.BoxGeometry(0.0022 * sc, len, 0.0022 * sc);
    const m = new THREE.Matrix4().lookAt(a, z, new THREE.Vector3(0, 0, 1));
    // lookAt points -z at the target; turn the box's y onto that axis.
    m.multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2));
    m.setPosition(a.clone().lerp(z, 0.5));
    b.add(g, at(m), { color: i < 3 ? 0xe8e0d0 : 0xc8b080 });
  }

  // Head, tilted back, with three pegs a side.
  const hy0 = n1 + 0.055 * sc;
  const hm = M(0, hy0, nz - 0.008 * sc, 0, -0.22);
  b.add(new THREE.BoxGeometry(0.06 * sc, 0.115 * sc, 0.018 * sc), at(hm), { color: woodC.clone().multiplyScalar(0.6).getHex() });
  for (let i = 0; i < 3; i++)
    for (const s of [-1, 1]) {
      const peg = new THREE.Matrix4().multiplyMatrices(hm, M(s * 0.04 * sc, (-0.03 + i * 0.03) * sc, 0, 0, 0, Math.PI / 2));
      b.add(new THREE.CylinderGeometry(0.004 * sc, 0.004 * sc, 0.03 * sc, 5), at(peg), { color: 0xc8b890 });
      const knob = new THREE.Matrix4().multiplyMatrices(hm, M(s * 0.058 * sc, (-0.03 + i * 0.03) * sc, 0));
      b.add(new THREE.BoxGeometry(0.008 * sc, 0.012 * sc, 0.006 * sc), at(knob), { color: 0xe8dcc0 });
    }
  return b;
}

const GUITAR_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0 });

/** A guitar as one mesh (see addGuitar for its frame). */
export function guitarMesh(sc: number, wood: number, opts: { depth?: number; top?: number; material?: THREE.Material } = {}): THREE.Mesh {
  return addGuitar(new Batch(), sc, wood, opts).mesh(opts.material ?? GUITAR_MAT, true, true);
}
