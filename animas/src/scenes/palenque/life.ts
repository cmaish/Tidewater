import { Batch, M, THREE, rng } from '../../common';
import { rod } from './kit';

/**
 * Small lives about the place: a cat asleep on a barrel (her tail twitching, an ear turning now and then), and
 * birds — a loose flock wheeling over the field in the low sun, and a pair of vultures riding high above.
 */

type Mat = THREE.Material;

const sph = (r: number, w = 10, h = 8) => new THREE.SphereGeometry(r, w, h);

export interface Cat {
  root: THREE.Group;
  update(t: number, dt: number): void;
}

/** A tabby curled on top of something, nose to tail; her flank rises and falls. */
export function makeCat(mat: Mat): Cat {
  const root = new THREE.Group();
  const coat = 0x8a7258;
  const dark = 0x4a3a2c;
  const pale = 0xe8dcc4;
  const body = new THREE.Group();
  root.add(body);
  const b = new Batch();
  // the curled body: a fat torus segment, the haunch, the folded paws
  const curl = new THREE.TorusGeometry(0.09, 0.075, 8, 16, Math.PI * 1.45);
  curl.rotateX(Math.PI / 2);
  b.add(curl, M(0, 0.075, 0, 0.6, 0, 0, 1, 0.85, 1), {
    color: coat,
    // tabby bands round the body
    shade: (p, _n, c) => c.multiplyScalar(Math.sin(Math.atan2(p.z, p.x) * 9) > 0.4 ? 0.62 : 1),
  });
  b.add(sph(0.085, 12, 8), M(-0.02, 0.08, -0.07, 0, 0, 0, 1.1, 0.85, 1), { color: coat });
  b.add(sph(0.03, 8, 6), M(0.08, 0.025, 0.06, 0, 0, 0, 1.4, 0.7, 1), { color: pale });
  b.add(sph(0.028, 8, 6), M(0.1, 0.025, 0.01, 0, 0, 0, 1.4, 0.7, 1), { color: pale });
  const bodyMesh = new THREE.Mesh(b.geometry(), mat);
  bodyMesh.castShadow = bodyMesh.receiveShadow = true;
  body.add(bodyMesh);
  // the head, tucked into the curve, resting on the paws
  const head = new THREE.Group();
  head.position.set(0.075, 0.09, 0.09);
  body.add(head);
  const hb = new Batch();
  hb.add(sph(0.052, 12, 10), M(0, 0, 0, 0, 0, 0, 1.05, 0.9, 1), { color: coat });
  hb.add(sph(0.026, 8, 6), M(0.035, -0.014, 0.02, 0, 0, 0, 1, 0.8, 1), { color: pale });
  hb.add(sph(0.006, 5, 4), M(0.058, -0.008, 0.024), { color: 0x6a3a34 });
  // closed eyes: two dark slits
  for (const s of [-1, 1]) hb.add(new THREE.BoxGeometry(0.004, 0.003, 0.016), M(0.04, 0.012, 0.022 * s + 0.006, 0, 0, 0), { color: 0x1a1410 });
  // a stripe or two over the brow
  hb.add(new THREE.BoxGeometry(0.03, 0.004, 0.008), M(0.0, 0.05, 0.0, 0, 0, 0.3), { color: dark });
  const earG = new THREE.ConeGeometry(0.02, 0.04, 4).translate(0, 0.02, 0);
  hb.add(earG, M(-0.005, 0.04, -0.026, 0, -0.3, 0), { color: coat });
  const headMesh = new THREE.Mesh(hb.geometry(), mat);
  headMesh.castShadow = true;
  head.add(headMesh);
  // the ear that turns
  const ear = new THREE.Group();
  ear.position.set(-0.005, 0.04, 0.026);
  head.add(ear);
  const eb = new Batch();
  eb.add(earG, M(0, 0, 0, 0, 0.3, 0), { color: coat });
  const earMesh = new THREE.Mesh(eb.geometry(), mat);
  ear.add(earMesh);
  // the tail, round over the nose; its tip twitches
  const tail = new THREE.Group();
  tail.position.set(-0.08, 0.04, -0.1);
  body.add(tail);
  const tb = new Batch();
  const pts = [new THREE.Vector3(0, 0, 0), new THREE.Vector3(-0.04, -0.005, 0.08), new THREE.Vector3(0.0, -0.01, 0.17), new THREE.Vector3(0.09, -0.012, 0.21)];
  tb.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 0.018, 6, false), null, {
    color: coat,
    shade: (p, _n, c) => c.multiplyScalar(Math.sin(p.z * 70) > 0.3 ? 0.6 : 1),
  });
  const tailMesh = new THREE.Mesh(tb.geometry(), mat);
  tailMesh.castShadow = true;
  tail.add(tailMesh);
  let flick = 0;
  let next = 2;
  let earT = 5;
  return {
    root,
    update(t, dt) {
      body.scale.set(1, 1 + 0.035 * Math.sin(t * 1.7), 1 + 0.02 * Math.sin(t * 1.7));
      next -= dt;
      if (next < 0) {
        flick = 1;
        next = 1.5 + Math.random() * 4;
      }
      flick = Math.max(0, flick - dt * 1.6);
      tail.rotation.y = 0.25 * Math.sin(t * 9) * flick;
      earT -= dt;
      ear.rotation.y = earT < 0 && earT > -0.8 ? -0.9 * Math.sin((-earT / 0.8) * Math.PI) : 0;
      if (earT < -0.8) earT = 4 + Math.random() * 6;
    },
  };
}

export interface Birds {
  mesh: THREE.Mesh;
  update(t: number, dt: number): void;
}

/**
 * Birds as dark silhouettes against the sky: each is four triangles (two wings, a body, a tail) rebuilt each
 * frame on the CPU, so the wings can beat. Swallows wheel low over the field; two vultures turn slow circles high
 * up, wings held still.
 */
export function buildBirds(): Birds {
  const r = rng(5150);
  interface Bird {
    c: THREE.Vector3;
    rad: number;
    speed: number;
    phase: number;
    wob: number;
    span: number;
    flap: number;
    glide: boolean;
  }
  const birds: Bird[] = [];
  for (let i = 0; i < 9; i++)
    birds.push({
      c: new THREE.Vector3(-6.5 + r() * 2.5, 5.2 + r() * 1.6, -1 + r() * 4),
      rad: 1.6 + r() * 2.4,
      speed: (0.55 + r() * 0.35) * (r() < 0.3 ? -1 : 1),
      phase: r() * 6.28,
      wob: r() * 6.28,
      span: 0.16 + r() * 0.04,
      flap: 11 + r() * 5,
      glide: false,
    });
  for (let i = 0; i < 2; i++)
    birds.push({
      c: new THREE.Vector3(-2 + i * 3, 11.5 + i * 1.4, -3 + i * 2),
      rad: 3.5 + i * 1.2,
      speed: 0.16 + i * 0.03,
      phase: i * 2.5,
      wob: i,
      span: 0.75,
      flap: 0,
      glide: true,
    });
  const TRI = 4;
  const pos = new Float32Array(birds.length * TRI * 9);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  (g.attributes.position as THREE.BufferAttribute).setUsage(THREE.DynamicDrawUsage);
  const nor = new Float32Array(pos.length);
  for (let i = 1; i < nor.length; i += 3) nor[i] = 1;
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 8, 0), 30);
  const mat = new THREE.MeshBasicMaterial({ color: 0x1a1214, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(g, mat);
  mesh.frustumCulled = false;
  const P = new THREE.Vector3();
  const F = new THREE.Vector3();
  const S = new THREE.Vector3();
  const U = new THREE.Vector3(0, 1, 0);
  const tmp = new THREE.Vector3();
  let k = 0;
  const put = (v: THREE.Vector3) => {
    pos[k++] = v.x;
    pos[k++] = v.y;
    pos[k++] = v.z;
  };
  const at = (f: number, s: number, u: number) => tmp.copy(P).addScaledVector(F, f).addScaledVector(S, s).addScaledVector(U, u).clone();
  return {
    mesh,
    update(t) {
      k = 0;
      for (const b of birds) {
        const a = b.phase + t * b.speed;
        const wobR = b.rad * (1 + 0.25 * Math.sin(t * 0.37 + b.wob));
        P.set(b.c.x + Math.cos(a) * wobR, b.c.y + 0.4 * Math.sin(t * 0.5 + b.wob), b.c.z + Math.sin(a) * wobR);
        // heading: along the circle
        F.set(-Math.sin(a) * Math.sign(b.speed), 0, Math.cos(a) * Math.sign(b.speed));
        S.crossVectors(U, F);
        const bank = b.glide ? 0.25 : 0.4 * Math.sign(b.speed);
        const beat = b.glide ? 0.04 * Math.sin(t * 0.8 + b.wob) : Math.sin(t * b.flap + b.wob) * (Math.sin(t * 0.7 + b.wob) > -0.3 ? 1 : 0.1);
        const w = b.span;
        const tipUp = beat * w * 0.55;
        const L = w * 0.42;
        // left wing, right wing (swept back), body, tail
        put(at(L * 0.35, 0, 0));
        put(at(-L * 0.25, 0, 0));
        put(at(-L * 0.55, w, tipUp + bank * w * 0.3));
        put(at(L * 0.35, 0, 0));
        put(at(-L * 0.55, -w, tipUp - bank * w * 0.3));
        put(at(-L * 0.25, 0, 0));
        put(at(L * 0.75, 0, 0));
        put(at(-L * 0.9, w * 0.07, 0));
        put(at(-L * 0.9, -w * 0.07, 0));
        put(at(-L * 0.8, 0, 0));
        put(at(-L * 1.35, w * 0.16, 0));
        put(at(-L * 1.35, -w * 0.16, 0));
      }
      g.attributes.position.needsUpdate = true;
    },
  };
}

void rod;
