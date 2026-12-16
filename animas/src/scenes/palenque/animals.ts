import { Batch, M, THREE, rng } from '../../common';
import { rod } from './kit';

/**
 * The yard's animals, each a little rigid puppet of merged parts: the donkey that turns the mill, the old dog
 * lying by the bench, and hens scratching about.
 */

type Mat = THREE.Material;

function geo(fn: (b: Batch) => void): THREE.BufferGeometry {
  const b = new Batch();
  fn(b);
  return b.geometry();
}

function mesh(g: THREE.BufferGeometry, mat: Mat, parent: THREE.Object3D, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(g, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

const cap = (r: number, len: number, rs = 8) => new THREE.CapsuleGeometry(r, len, 3, rs);
const sph = (r: number, w = 10, h = 8) => new THREE.SphereGeometry(r, w, h);

// ---------------------------------------------------------------------------------------------------------------

export interface Donkey {
  root: THREE.Group;
  /** Walk at this speed (units/s) for dt; legs, head and tail follow. */
  step(dt: number, speed: number): void;
}

export function makeDonkey(mat: Mat): Donkey {
  const root = new THREE.Group();
  const coat = 0x6a5c50;
  const pale = 0xd0c6b6;
  const dark = 0x2a2420;
  const body = new THREE.Group();
  root.add(body);
  mesh(
    geo((b) => {
      b.add(cap(0.27, 0.62, 12).rotateX(Math.PI / 2), M(0, 0.9, 0, 0, 0, 0, 1, 1.06, 1), { color: coat });
      b.add(sph(0.27, 14, 10), M(0, 0.92, 0.36, 0, 0, 0, 0.95, 1.05, 1), { color: coat });
      b.add(sph(0.28, 14, 10), M(0, 0.95, -0.36, 0, 0, 0, 1.0, 1.0, 1), { color: coat });
      // pale belly, dark dorsal stripe and the shoulder cross
      b.add(cap(0.2, 0.55, 10).rotateX(Math.PI / 2), M(0, 0.78, 0, 0, 0, 0, 1, 0.7, 1), { color: pale });
      b.add(new THREE.BoxGeometry(0.035, 0.02, 1.05), M(0, 1.21, -0.02), { color: dark });
      b.add(new THREE.BoxGeometry(0.5, 0.02, 0.035), M(0, 1.17, 0.36, 0, 0, 0), { color: dark });
      // neck and mane
      b.add(rod(new THREE.Vector3(0, 0.98, 0.48), new THREE.Vector3(0, 1.32, 0.76), 0.15, 0.11, 10), null, { color: coat });
      b.add(rod(new THREE.Vector3(0, 1.14, 0.5), new THREE.Vector3(0, 1.43, 0.75), 0.03, 0.025, 5), null, { color: dark });
      // the collar and the saddle-cloth
      b.add(new THREE.TorusGeometry(0.17, 0.045, 6, 16), M(0, 1.06, 0.56, 0, -0.85), { color: 0x5a3a22 });
      b.add(new THREE.BoxGeometry(0.6, 0.05, 0.5), M(0, 1.18, -0.02, 0, 0, 0), { color: 0x8a2a24 });
      b.add(new THREE.BoxGeometry(0.62, 0.012, 0.06), M(0, 1.205, 0.1), { color: 0xd8a830 });
      b.add(new THREE.BoxGeometry(0.62, 0.012, 0.06), M(0, 1.205, -0.14), { color: 0x2a4a7a });
      for (const s of [-1, 1]) b.add(new THREE.BoxGeometry(0.02, 0.26, 0.5), M(s * 0.3, 1.06, -0.02, 0, 0, s * 0.2), { color: 0x8a2a24 });
    }),
    mat,
    body,
  );
  // head: pivot at the top of the neck
  const head = new THREE.Group();
  head.position.set(0, 1.36, 0.8);
  body.add(head);
  mesh(
    geo((b) => {
      b.add(cap(0.1, 0.26, 10), M(0, -0.12, 0.1, 0, -0.85), { color: coat });
      b.add(sph(0.095, 10, 8), M(0, -0.25, 0.24, 0, 0, 0, 1, 0.9, 1.1), { color: pale });
      b.add(sph(0.016, 6, 4), M(0.04, -0.27, 0.33), { color: dark });
      b.add(sph(0.016, 6, 4), M(-0.04, -0.27, 0.33), { color: dark });
      for (const s of [-1, 1]) {
        b.add(sph(0.02, 6, 4), M(s * 0.085, -0.02, 0.1), { color: 0x0e0c0a });
        b.add(sph(0.032, 6, 4), M(s * 0.085, -0.02, 0.095), { color: pale });
        // the long ears, tipped dark
        b.add(new THREE.ConeGeometry(0.045, 0.3, 6).translate(0, 0.15, 0), M(s * 0.055, 0.06, 0.0, 0, -0.25, -s * 0.35, 1, 1, 0.55), { color: coat });
        b.add(new THREE.ConeGeometry(0.02, 0.08, 5).translate(0, 0.04, 0), M(s * 0.13, 0.265, -0.05, 0, -0.25, -s * 0.35), { color: dark });
      }
      // halter
      b.add(new THREE.TorusGeometry(0.105, 0.012, 4, 14), M(0, -0.2, 0.2, 0, -0.85), { color: 0x3a2a1a });
    }),
    mat,
    head,
  );
  // tail
  const tail = new THREE.Group();
  tail.position.set(0, 1.0, -0.62);
  body.add(tail);
  mesh(
    geo((b) => {
      b.add(rod(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -0.42, -0.1), 0.025, 0.018, 5), null, { color: coat });
      b.add(cap(0.04, 0.12, 6), M(0, -0.5, -0.12), { color: dark });
    }),
    mat,
    tail,
  );
  // legs: hip/shoulder pivots, knee pivots, hooves
  const legs: { up: THREE.Group; low: THREE.Group; off: number; front: boolean }[] = [];
  const LEG: [number, number, number, boolean][] = [
    [0.13, -0.38, 0.0, false],
    [0.13, 0.36, 0.25, true],
    [-0.13, -0.38, 0.5, false],
    [-0.13, 0.36, 0.75, true],
  ];
  for (const [x, z, off, front] of LEG) {
    const up = new THREE.Group();
    up.position.set(x, front ? 0.76 : 0.8, z);
    body.add(up);
    mesh(geo((b) => b.add(rod(new THREE.Vector3(0, 0.05, 0), new THREE.Vector3(0, -0.38, 0), front ? 0.075 : 0.09, 0.045, 7), null, { color: coat })), mat, up);
    const low = new THREE.Group();
    low.position.set(0, -0.38, 0);
    up.add(low);
    mesh(
      geo((b) => {
        b.add(rod(new THREE.Vector3(0, 0.02, 0), new THREE.Vector3(0, -0.34, 0), 0.036, 0.03, 6), null, { color: coat });
        b.add(new THREE.CylinderGeometry(0.036, 0.042, 0.06, 8), M(0, -0.37, 0.01), { color: dark });
      }),
      mat,
      low,
    );
    legs.push({ up, low, off, front });
  }
  let phase = 0;
  return {
    root,
    step(dt, speed) {
      phase += dt * speed * 11.5;
      const P = Math.PI * 2;
      for (const l of legs) {
        const f = phase + l.off * P;
        l.up.rotation.x = 0.36 * Math.sin(f);
        const swing = Math.max(0, -Math.cos(f));
        l.low.rotation.x = (l.front ? 0.9 : -0.5) * swing * swing;
      }
      body.position.y = 0.018 * Math.sin(phase * 2);
      body.rotation.z = 0.025 * Math.sin(phase);
      head.rotation.x = 0.08 * Math.sin(phase * 2 + 1) + 0.15;
      head.rotation.y = 0.05 * Math.sin(phase * 0.21);
      tail.rotation.z = 0.15 * Math.sin(phase * 0.5);
      tail.rotation.x = 0.12 + 0.05 * Math.sin(phase);
    },
  };
}

// ---------------------------------------------------------------------------------------------------------------

export interface Dog {
  root: THREE.Group;
  update(t: number, dt: number): void;
}

export function makeDog(mat: Mat): Dog {
  const root = new THREE.Group();
  const coat = 0xa87a4c;
  const pale = 0xe2cca4;
  const dark = 0x1a1410;
  const body = new THREE.Group();
  root.add(body);
  mesh(
    geo((b) => {
      b.add(cap(0.12, 0.34, 10).rotateX(Math.PI / 2), M(0, 0.13, -0.04, 0, 0, 0, 1.05, 0.95, 1), { color: coat });
      b.add(sph(0.135, 12, 10), M(0, 0.17, 0.18), { color: coat });
      b.add(sph(0.1, 10, 8), M(0, 0.16, 0.25, 0, 0, 0, 0.9, 1, 0.8), { color: pale });
      // the forelegs stretched out in front, the hind legs tucked
      for (const s of [-1, 1]) {
        b.add(rod(new THREE.Vector3(s * 0.07, 0.06, 0.24), new THREE.Vector3(s * 0.065, 0.035, 0.48), 0.035, 0.03, 6), null, { color: coat });
        b.add(sph(0.034, 8, 6), M(s * 0.065, 0.03, 0.5, 0, 0, 0, 1, 0.7, 1.3), { color: pale });
        b.add(sph(0.085, 10, 8), M(s * 0.11, 0.1, -0.2, 0, 0, 0, 0.7, 0.9, 1.3), { color: coat });
        b.add(rod(new THREE.Vector3(s * 0.13, 0.03, -0.26), new THREE.Vector3(s * 0.12, 0.03, -0.04), 0.03, 0.03, 5), null, { color: coat });
      }
    }),
    mat,
    body,
  );
  const head = new THREE.Group();
  head.position.set(0, 0.29, 0.3);
  body.add(head);
  mesh(
    geo((b) => {
      b.add(sph(0.085, 12, 10), M(0, 0.02, 0, 0, 0, 0, 0.95, 0.9, 1.05), { color: coat });
      b.add(rod(new THREE.Vector3(0, -0.005, 0.05), new THREE.Vector3(0, -0.02, 0.17), 0.05, 0.035, 8), null, { color: coat });
      b.add(sph(0.022, 6, 4), M(0, -0.012, 0.175), { color: dark });
      for (const s of [-1, 1]) {
        b.add(sph(0.013, 6, 4), M(s * 0.04, 0.035, 0.07), { color: dark });
        b.add(new THREE.ConeGeometry(0.035, 0.08, 4).translate(0, 0.04, 0), M(s * 0.06, 0.06, -0.01, 0, 0.2, -s * 2.0), { color: 0x7a5432 });
      }
    }),
    mat,
    head,
  );
  const neck = rod(new THREE.Vector3(0, 0.18, 0.2), new THREE.Vector3(0, 0.28, 0.29), 0.07, 0.06, 8);
  mesh(geo((b) => b.add(neck, null, { color: coat })), mat, body);
  const tail = new THREE.Group();
  tail.position.set(0, 0.12, -0.24);
  body.add(tail);
  mesh(
    geo((b) => b.add(tubeTail(), null, { color: coat })),
    mat,
    tail,
  );
  let look = 0;
  let lookT = 3;
  let target = 0;
  return {
    root,
    update(t, dt) {
      // breathing, a slow wag, now and then a look round
      body.scale.y = 1 + 0.03 * Math.sin(t * 1.9);
      tail.rotation.y = 0.35 * Math.sin(t * 5.5) * (0.5 + 0.5 * Math.sin(t * 0.3));
      lookT -= dt;
      if (lookT < 0) {
        target = (Math.random() - 0.5) * 1.6;
        lookT = 2.5 + Math.random() * 5;
      }
      look += (target - look) * Math.min(1, dt * 2.2);
      head.rotation.y = look;
      head.rotation.x = 0.1 + 0.05 * Math.sin(t * 0.7);
      head.rotation.z = look * 0.15;
    },
  };
}

function tubeTail(): THREE.BufferGeometry {
  const pts = [new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.05, -0.05, -0.12), new THREE.Vector3(0.14, -0.08, -0.22), new THREE.Vector3(0.24, -0.09, -0.27)];
  const curve = new THREE.CatmullRomCurve3(pts);
  return new THREE.TubeGeometry(curve, 8, 0.022, 5, false);
}

// ---------------------------------------------------------------------------------------------------------------

export interface Hen {
  root: THREE.Group;
  update(t: number, dt: number): void;
}

/** A hen: plump body, a cocked tail, a bobbing head; she wanders a little, stops, pecks. */
export function makeHen(mat: Mat, color: number, home: THREE.Vector3, ground: (x: number, z: number) => number, seed: number, avoid: (x: number, z: number) => boolean): Hen {
  const r = rng(seed);
  const root = new THREE.Group();
  const comb = 0xb81c18;
  const beak = 0xd8a840;
  const c2 = new THREE.Color(color).multiplyScalar(0.75).getHex();
  mesh(
    geo((b) => {
      b.add(sph(0.11, 12, 10), M(0, 0.21, 0, 0, 0, 0, 0.85, 0.82, 1.2), { color });
      b.add(sph(0.08, 10, 8), M(0, 0.25, 0.08, 0, 0, 0, 0.9, 1, 1), { color });
      b.add(new THREE.ConeGeometry(0.085, 0.16, 8).translate(0, 0.08, 0), M(0, 0.24, -0.1, 0, -0.75, 0, 0.45, 1, 1), { color: c2 });
      for (const s of [-1, 1]) {
        b.add(sph(0.06, 8, 6), M(s * 0.075, 0.22, -0.01, 0, 0, 0, 0.35, 0.8, 1.2), { color: c2 });
        b.add(rod(new THREE.Vector3(s * 0.035, 0.13, 0), new THREE.Vector3(s * 0.04, 0.0, 0.01), 0.008, 0.007, 4), null, { color: beak });
        b.add(new THREE.BoxGeometry(0.05, 0.006, 0.06), M(s * 0.04, 0.003, 0.03), { color: beak });
      }
    }),
    mat,
    root,
  );
  const head = new THREE.Group();
  head.position.set(0, 0.29, 0.12);
  root.add(head);
  mesh(
    geo((b) => {
      b.add(rod(new THREE.Vector3(0, -0.02, -0.02), new THREE.Vector3(0, 0.07, 0.02), 0.035, 0.028, 6), null, { color });
      b.add(sph(0.034, 8, 6), M(0, 0.085, 0.03), { color });
      b.add(new THREE.ConeGeometry(0.012, 0.035, 5).rotateX(Math.PI / 2), M(0, 0.08, 0.075), { color: beak });
      b.add(new THREE.BoxGeometry(0.008, 0.03, 0.05), M(0, 0.125, 0.03), { color: comb });
      b.add(sph(0.012, 5, 4), M(0, 0.055, 0.06, 0, 0, 0, 0.7, 1.3, 0.8), { color: comb });
      for (const s of [-1, 1]) b.add(sph(0.007, 5, 4), M(s * 0.028, 0.093, 0.045), { color: 0x0e0a08 });
    }),
    mat,
    head,
  );
  const pos = home.clone();
  let target = home.clone();
  let heading = r() * 6.28;
  let state: 'walk' | 'peck' | 'look' = 'look';
  let timer = r() * 2;
  let walk = 0;
  return {
    root,
    update(t, dt) {
      timer -= dt;
      if (timer < 0) {
        const k = r();
        if (k < 0.45) {
          state = 'walk';
          for (let i = 0; i < 8; i++) {
            const a = r() * 6.28;
            const d = r() * 1.3;
            const nx = home.x + Math.cos(a) * d;
            const nz = home.z + Math.sin(a) * d;
            if (!avoid(nx, nz)) {
              target = new THREE.Vector3(nx, 0, nz);
              break;
            }
          }
          timer = 4;
        } else if (k < 0.85) {
          state = 'peck';
          timer = 1.2 + r() * 2.5;
        } else {
          state = 'look';
          timer = 0.8 + r() * 1.5;
        }
      }
      head.rotation.set(0, 0, 0);
      if (state === 'walk') {
        const dx = target.x - pos.x;
        const dz = target.z - pos.z;
        const d = Math.hypot(dx, dz);
        if (d < 0.05) {
          state = 'peck';
          timer = 1 + r() * 2;
        } else {
          const want = Math.atan2(dx, dz);
          let dh = want - heading;
          dh = Math.atan2(Math.sin(dh), Math.cos(dh));
          heading += dh * Math.min(1, dt * 6);
          const v = 0.28 * Math.min(1, d * 3);
          pos.x += Math.sin(heading) * v * dt;
          pos.z += Math.cos(heading) * v * dt;
          walk += dt * 16;
          head.position.z = 0.12 + 0.03 * Math.sin(walk);
          root.rotation.z = 0.06 * Math.sin(walk * 0.5);
        }
      } else if (state === 'peck') {
        const u = (t * 2.6 + seed) % 1;
        head.rotation.x = u < 0.3 ? Math.sin((u / 0.3) * Math.PI) * 1.25 : 0;
        head.position.z = 0.12 + (u < 0.3 ? Math.sin((u / 0.3) * Math.PI) * 0.06 : 0);
        root.rotation.z = 0;
      } else {
        head.rotation.y = 0.6 * Math.sin(t * 3 + seed);
        head.position.z = 0.12;
        root.rotation.z = 0;
      }
      root.position.set(pos.x, ground(pos.x, pos.z), pos.z);
      root.rotation.y = heading;
    },
  };
}
