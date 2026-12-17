import * as THREE from 'three';
import { Batch, M, clamp } from '../../../animas/src/kit';
import { rng } from '../../../animas/src/textures';
import { rod } from './util';

/**
 * The islands' creatures, as little rigid puppets of merged parts: gulls wheeling overhead and standing about,
 * a parrot on a perch, crabs scuttling on the sand, chickens pecking, a goat. (No monkeys.)
 * Each has build/update; flocks are instanced (a few draw calls whatever their number).
 */

type V3 = THREE.Vector3;
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const geo = (fn: (b: Batch) => void) => {
  const b = new Batch();
  fn(b);
  return b.geometry();
};
const feather = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide });
const cap = (r: number, len: number, rs = 8) => new THREE.CapsuleGeometry(r, len, 3, rs);
const sph = (r: number, w = 10, h = 8) => new THREE.SphereGeometry(r, w, h);

// --- Gulls -------------------------------------------------------------------------------------------------------

export interface GullOptions {
  /** Centre of the airspace they wheel round, its radius, and their height above it. */
  center?: V3;
  radius?: number;
  height?: number;
  seed?: number;
  /** Size (1: a herring gull, wingspan about 1.4 — a little big, so they read at this scale). */
  size?: number;
}

/** Gulls: `n` wheeling and gliding on the wind (flapping now and then), plus any you `perch` on posts and rails. */
export class Gulls {
  readonly group = new THREE.Group();
  private fly: { r: number; h: number; w: number; ph: number; cx: number; cz: number }[] = [];
  private perched: { p: V3; ry: number }[] = [];
  private body!: THREE.InstancedMesh;
  private wingL!: THREE.InstancedMesh;
  private wingR!: THREE.InstancedMesh;
  private s: number;
  constructor(n: number, o: GullOptions = {}) {
    const r = rng(o.seed ?? 61);
    const c = o.center ?? V(0, 0, 0);
    this.s = o.size ?? 1;
    for (let i = 0; i < n; i++)
      this.fly.push({
        r: (o.radius ?? 7) * (0.55 + r() * 0.5),
        h: c.y + (o.height ?? 9) * (0.8 + r() * 0.4),
        w: (0.18 + r() * 0.1) * (r() < 0.5 ? 1 : -1),
        ph: r() * 10,
        cx: c.x + (r() - 0.5) * 2,
        cz: c.z + (r() - 0.5) * 2,
      });
  }

  /** A gull standing at p (on a post, a rail, the sand), facing ry. */
  perch(p: V3, ry = 0): this {
    this.perched.push({ p: p.clone(), ry });
    return this;
  }

  build(): THREE.Group {
    const s = this.s;
    const white = 0xf2f0ea;
    const grey = 0xa8b0b8;
    const bodyG = geo((b) => {
      b.add(cap(0.075, 0.2, 10).rotateX(Math.PI / 2), M(0, 0.2, 0, 0, 0, 0, 1, 0.95, 1), { color: white });
      b.add(sph(0.055), M(0, 0.27, 0.15), { color: white });
      b.add(new THREE.ConeGeometry(0.014, 0.075, 5).rotateX(Math.PI / 2), M(0, 0.262, 0.23), { color: 0xe8b830 });
      b.add(new THREE.ConeGeometry(0.06, 0.16, 4).rotateX(-Math.PI / 2).scale(1, 0.3, 1), M(0, 0.21, -0.2), { color: grey });
      for (const sx of [-1, 1]) {
        b.add(sph(0.007, 4, 3), M(sx * 0.04, 0.285, 0.18), { color: 0x101010 });
        b.add(rod(V(sx * 0.03, 0.15, 0.0), V(sx * 0.035, 0.0, 0.01), 0.008, 0.007, 4), null, { color: 0xd8a070 });
      }
    }).scale(s, s, s);
    // a wing: two panels from the shoulder out along +x, grey above, black tips
    const wingG = geo((b) => {
      const inner = new THREE.PlaneGeometry(0.32, 0.17).rotateX(-Math.PI / 2).translate(0.16, 0, 0);
      const outer = new THREE.PlaneGeometry(0.36, 0.13).rotateX(-Math.PI / 2).translate(0.5, 0, -0.025);
      const tip = new THREE.PlaneGeometry(0.1, 0.1).rotateX(-Math.PI / 2).translate(0.72, 0, -0.04);
      b.add(inner, null, { color: grey });
      b.add(outer, null, { color: grey });
      b.add(tip, null, { color: 0x1a1a1a });
    }).scale(s, s, s);
    const n = this.fly.length + this.perched.length;
    this.body = new THREE.InstancedMesh(bodyG, feather(), n);
    this.wingL = new THREE.InstancedMesh(wingG, feather(), n);
    this.wingR = new THREE.InstancedMesh(wingG, feather(), n);
    for (const m of [this.body, this.wingL, this.wingR]) {
      m.castShadow = true;
      m.frustumCulled = false;
      this.group.add(m);
    }
    this.update(0);
    return this.group;
  }

  update(t: number): void {
    if (!this.body) return;
    const s = this.s;
    const mb = new THREE.Matrix4();
    const mw = new THREE.Matrix4();
    const shoulder = (sx: number) => M(sx * 0.06 * s, 0.24 * s, 0.03 * s);
    let i = 0;
    for (const f of this.fly) {
      const a = t * f.w + f.ph;
      const x = f.cx + Math.cos(a) * f.r;
      const z = f.cz + Math.sin(a) * f.r;
      const y = f.h + Math.sin(t * 0.4 + f.ph) * 0.6;
      // heading along the circle, banked into the turn
      const heading = Math.atan2(-Math.sin(a) * f.w, Math.cos(a) * f.w);
      const bank = Math.sign(f.w) * 0.35;
      mb.copy(M(x, y, z, heading, Math.sin(t * 0.4 + f.ph) * 0.1, bank));
      this.body.setMatrixAt(i, mb);
      // bursts of flapping between glides
      const flapping = clamp(Math.sin(t * 0.35 + f.ph * 2) * 3, 0, 1);
      const flap = 0.15 + flapping * Math.sin(t * 9 + f.ph) * 0.55;
      for (const sx of [1, -1]) {
        mw.copy(mb).multiply(shoulder(sx)).multiply(M(0, 0, 0, sx > 0 ? 0 : Math.PI, 0, sx > 0 ? flap : -flap));
        (sx > 0 ? this.wingR : this.wingL).setMatrixAt(i, mw);
      }
      i++;
    }
    for (const p of this.perched) {
      // standing: wings folded along the back; a look round now and then
      const look = Math.sin(t * 0.5 + p.p.x) > 0.8 ? 0.4 : 0;
      mb.copy(M(p.p.x, p.p.y, p.p.z, p.ry + look));
      this.body.setMatrixAt(i, mb);
      for (const sx of [1, -1]) {
        mw.copy(mb)
          .multiply(shoulder(sx))
          .multiply(M(0, 0, 0, sx > 0 ? -1.45 : Math.PI + 1.45, 0, sx * -0.25, 0.55, 1, 0.8));
        (sx > 0 ? this.wingR : this.wingL).setMatrixAt(i, mw);
      }
      i++;
    }
    for (const m of [this.body, this.wingL, this.wingR]) m.instanceMatrix.needsUpdate = true;
  }
}

// --- Parrot ------------------------------------------------------------------------------------------------------

export type ParrotColours = 'scarlet' | 'green' | 'blue';

/** A big parrot sitting on a perch (origin at its feet), about 0.6 long with the tail; bobs, cocks its head, preens. */
export function parrot(o: { colours?: ParrotColours; seed?: number } = {}): { group: THREE.Group; update(t: number): void } {
  const pal = {
    scarlet: { body: 0xd02a1e, wing: 0x2a7ac0, band: 0xf0c030, tail: 0xc02818 },
    green: { body: 0x3aa83a, wing: 0x1a6a8a, band: 0xd02a1e, tail: 0x2a8a3a },
    blue: { body: 0x2a6ad0, wing: 0x1a3a9a, band: 0xf0c030, tail: 0x2a5ab0 },
  }[o.colours ?? 'scarlet'];
  const ph = (o.seed ?? 3) * 1.7;
  const group = new THREE.Group();
  const mat = feather();
  const body = new THREE.Mesh(
    geo((b) => {
      b.add(cap(0.06, 0.13, 10), M(0, 0.13, 0, 0, -0.25), { color: pal.body });
      for (const sx of [-1, 1]) {
        b.add(cap(0.035, 0.15, 6), M(sx * 0.055, 0.12, -0.02, 0, -0.35, sx * 0.08, 1, 1, 0.7), { color: pal.wing });
        b.add(new THREE.BoxGeometry(0.02, 0.05, 0.06), M(sx * 0.06, 0.17, 0.02, 0, -0.35), { color: pal.band });
        b.add(rod(V(sx * 0.02, 0.06, 0.01), V(sx * 0.025, 0.0, 0.025), 0.008, 0.007, 4), null, { color: 0x3a3a3a });
      }
      b.add(new THREE.BoxGeometry(0.06, 0.32, 0.015).translate(0, -0.16, 0), M(0, 0.07, -0.05, 0, -0.45), { color: pal.tail });
      b.add(new THREE.BoxGeometry(0.03, 0.3, 0.012).translate(0, -0.15, 0), M(0, 0.07, -0.058, 0, -0.42), { color: pal.wing });
    }),
    mat,
  );
  const head = new THREE.Group();
  head.position.set(0, 0.23, 0.04);
  head.add(
    new THREE.Mesh(
      geo((b) => {
        b.add(sph(0.05, 12, 10), M(0, 0.02, 0), { color: pal.body });
        b.add(sph(0.032, 8, 6), M(0, 0.0, 0.04, 0, 0, 0, 1, 0.9, 1.1), { color: 0xf0ece0 });
        // the hooked beak
        b.add(new THREE.TorusGeometry(0.022, 0.012, 5, 8, Math.PI), M(0, 0.005, 0.07, Math.PI / 2, 0, -Math.PI / 2), { color: 0x2a2624 });
        b.add(sph(0.015, 6, 4), M(0, -0.01, 0.065), { color: 0x2a2624 });
        for (const sx of [-1, 1]) b.add(sph(0.008, 5, 4), M(sx * 0.032, 0.02, 0.04), { color: 0x0a0a0a });
      }),
      mat,
    ),
  );
  group.add(body, head);
  for (const m of [body, head.children[0] as THREE.Mesh]) m.castShadow = true;
  return {
    group,
    update(t) {
      const bob = Math.sin(t * 1.3 + ph) > 0.7 ? Math.sin(t * 9) * 0.015 : 0;
      body.position.y = bob;
      head.position.y = 0.23 + bob;
      head.rotation.z = Math.sin(t * 0.6 + ph) > 0.4 ? 0.5 : 0;
      head.rotation.y = Math.sin(t * 0.37 + ph) * 0.8;
      head.rotation.x = Math.sin(t * 0.21 + ph) > 0.85 ? 0.9 : 0;
    },
  };
}

// --- Crabs -------------------------------------------------------------------------------------------------------

/** Crabs scuttling sideways about the sand (instanced), each in its own patch of beach, pausing and darting. */
export class Crabs {
  readonly mesh: THREE.InstancedMesh;
  private list: { x: number; z: number; ry: number; ph: number; reach: number }[] = [];
  constructor(spots: { x: number; z: number }[], private ground: (x: number, z: number) => number, o: { color?: THREE.ColorRepresentation; size?: number; seed?: number } = {}) {
    const r = rng(o.seed ?? 5);
    const s = o.size ?? 1;
    const shell = new THREE.Color(o.color ?? 0xd8642a);
    const g = geo((b) => {
      b.add(sph(0.06, 10, 6).scale(1.25, 0.42, 1), M(0, 0.04, 0), { color: shell });
      for (const sx of [-1, 1]) {
        for (let k = 0; k < 4; k++) {
          const z = -0.035 + k * 0.022;
          b.add(rod(V(sx * 0.06, 0.035, z), V(sx * 0.1, 0.055, z * 1.3), 0.006, 0.005, 3), null, { color: shell });
          b.add(rod(V(sx * 0.1, 0.055, z * 1.3), V(sx * 0.13, 0.0, z * 1.5), 0.005, 0.004, 3), null, { color: shell });
        }
        // claws, one bigger
        const cs = sx > 0 ? 1.4 : 1;
        b.add(rod(V(sx * 0.04, 0.04, 0.04), V(sx * 0.06, 0.06, 0.09), 0.009, 0.008, 4), null, { color: shell });
        b.add(sph(0.022 * cs, 6, 5).scale(1, 0.6, 1.4), M(sx * 0.065, 0.06, 0.11), { color: shell.clone().multiplyScalar(1.1) });
        b.add(rod(V(sx * 0.02, 0.05, 0.05), V(sx * 0.025, 0.075, 0.055), 0.004, 0.004, 3), null, { color: 0x2a1a10 });
      }
    }).scale(s, s, s);
    for (const p of spots) this.list.push({ x: p.x, z: p.z, ry: r() * Math.PI * 2, ph: r() * 20, reach: 0.4 + r() * 0.8 });
    this.mesh = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 }), spots.length);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.update(0);
  }
  update(t: number): void {
    this.list.forEach((c, i) => {
      // dart sideways, stop, dart back
      const k = t * 0.5 + c.ph;
      const seg = Math.floor(k);
      const f = k - seg;
      const go = clamp(f * 4, 0, 1);
      const dir = seg % 2 === 0 ? 1 : -1;
      const off = (dir > 0 ? go : 1 - go) * c.reach - c.reach / 2;
      const x = c.x + Math.cos(c.ry) * off;
      const z = c.z - Math.sin(c.ry) * off;
      const hop = go > 0 && go < 1 ? Math.abs(Math.sin(t * 40)) * 0.006 : 0;
      this.mesh.setMatrixAt(i, M(x, this.ground(x, z) + hop, z, c.ry));
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

// --- Chickens ----------------------------------------------------------------------------------------------------

/** Hens (and a rooster, the first) wandering about a yard, pecking; instanced body and head. */
export class Chickens {
  readonly group = new THREE.Group();
  private body: THREE.InstancedMesh;
  private head: THREE.InstancedMesh;
  private list: { x: number; z: number; ry: number; ph: number; s: number }[] = [];
  constructor(n: number, private area: { x: number; z: number; r: number }, private ground: (x: number, z: number) => number, seed = 21) {
    const r = rng(seed);
    const bodyG = geo((b) => {
      b.add(sph(0.12, 12, 10), M(0, 0.22, 0, 0, 0, 0, 0.85, 0.9, 1.15), { color: 0xffffff });
      b.add(new THREE.ConeGeometry(0.08, 0.16, 6).rotateX(-0.9), M(0, 0.3, -0.12), { color: 0xffffff });
      for (const sx of [-1, 1]) b.add(rod(V(sx * 0.04, 0.13, 0), V(sx * 0.045, 0, 0.01), 0.01, 0.008, 4), null, { color: 0xd8a040 });
    });
    const headG = geo((b) => {
      b.add(rod(V(0, 0, 0), V(0, 0.1, 0.04), 0.045, 0.035, 8), null, { color: 0xffffff });
      b.add(sph(0.045), M(0, 0.12, 0.05), { color: 0xffffff });
      b.add(new THREE.ConeGeometry(0.014, 0.05, 5).rotateX(Math.PI / 2), M(0, 0.115, 0.105), { color: 0xd8a040 });
      b.add(new THREE.BoxGeometry(0.012, 0.045, 0.06), M(0, 0.17, 0.05), { color: 0xc81e1e });
      b.add(sph(0.016, 5, 4), M(0, 0.085, 0.085), { color: 0xc81e1e });
    });
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
    this.body = new THREE.InstancedMesh(bodyG, mat, n);
    this.head = new THREE.InstancedMesh(headG, mat, n);
    const cols = [0xf0ece2, 0x9a5a2a, 0x3a2a22, 0xd8b890, 0xb87a3a];
    for (let i = 0; i < n; i++) {
      const c = new THREE.Color(i === 0 ? 0xb8501e : cols[Math.floor(r() * cols.length)]);
      this.body.setColorAt(i, c);
      this.head.setColorAt(i, i === 0 ? new THREE.Color(0xc8661e) : c);
      this.list.push({ x: area.x + (r() - 0.5) * area.r, z: area.z + (r() - 0.5) * area.r, ry: r() * 6, ph: r() * 30, s: i === 0 ? 1.25 : 0.9 + r() * 0.15 });
    }
    for (const m of [this.body, this.head]) {
      m.castShadow = true;
      m.frustumCulled = false;
      this.group.add(m);
    }
    this.update(0);
  }
  update(t: number): void {
    this.list.forEach((c, i) => {
      // amble: walk a few steps, stop and peck, turn
      const k = t * 0.25 + c.ph;
      const seg = Math.floor(k);
      const f = k - seg;
      const walking = f < 0.35;
      const turn = Math.sin(seg * 12.9898 + c.ph) * 1.5;
      const ry = c.ry + turn;
      if (walking) {
        c.x += Math.sin(ry) * 0.006;
        c.z += Math.cos(ry) * 0.006;
        // stay in the yard
        const dx = c.x - this.area.x;
        const dz = c.z - this.area.z;
        const d = Math.hypot(dx, dz);
        if (d > this.area.r) {
          c.x = this.area.x + (dx / d) * this.area.r;
          c.z = this.area.z + (dz / d) * this.area.r;
          c.ry += Math.PI * 0.7;
        }
      }
      const y = this.ground(c.x, c.z);
      const bobble = walking ? Math.abs(Math.sin(t * 12 + c.ph)) * 0.012 : 0;
      const mb = M(c.x, y + bobble, c.z, ry, 0, 0, c.s);
      this.body.setMatrixAt(i, mb);
      const peck = !walking && Math.sin(t * 5 + c.ph) > 0.2 ? 1.1 : walking ? Math.sin(t * 12 + c.ph) * 0.15 : 0;
      this.head.setMatrixAt(i, mb.clone().multiply(M(0, 0.27, 0.1, 0, peck)));
    });
    this.body.instanceMatrix.needsUpdate = true;
    this.head.instanceMatrix.needsUpdate = true;
  }
}

// --- Goat --------------------------------------------------------------------------------------------------------

/** A goat (origin between its feet, facing +z): grazes, looks up chewing, flicks its tail. */
export function goat(o: { coat?: THREE.ColorRepresentation; patches?: THREE.ColorRepresentation; seed?: number } = {}): { group: THREE.Group; update(t: number): void } {
  const coat = new THREE.Color(o.coat ?? 0xe8e2d4);
  const patch = new THREE.Color(o.patches ?? 0x6a4a30);
  const ph = (o.seed ?? 4) * 2.3;
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
  const group = new THREE.Group();
  const shade = (p: V3, _n: V3, c: THREE.Color) => {
    if (Math.sin(p.x * 13 + 1) * Math.sin(p.z * 9 + p.y * 7) > 0.35) c.copy(patch);
  };
  const body = new THREE.Mesh(
    geo((b) => {
      b.add(cap(0.17, 0.42, 12).rotateX(Math.PI / 2), M(0, 0.58, 0), { color: coat, shade });
      for (const [x, z] of [[-0.09, 0.22], [0.09, 0.22], [-0.09, -0.22], [0.09, -0.22]]) {
        b.add(rod(V(x, 0.52, z), V(x, 0.28, z + 0.02), 0.04, 0.03, 6), null, { color: coat });
        b.add(rod(V(x, 0.28, z + 0.02), V(x, 0.03, z), 0.025, 0.02, 5), null, { color: coat });
        b.add(new THREE.CylinderGeometry(0.022, 0.026, 0.04, 6), M(x, 0.02, z), { color: 0x2a2420 });
      }
    }),
    mat,
  );
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.12, 5).translate(0, 0.06, 0), mat);
  (() => {
    const c = new Float32Array(tail.geometry.attributes.position.count * 3).fill(0);
    for (let i = 0; i < c.length; i += 3) c.set([coat.r, coat.g, coat.b], i);
    tail.geometry.setAttribute('color', new THREE.BufferAttribute(c, 3));
  })();
  tail.position.set(0, 0.7, -0.38);
  tail.rotation.x = -0.6;
  const head = new THREE.Group();
  head.position.set(0, 0.7, 0.3);
  head.add(
    new THREE.Mesh(
      geo((b) => {
        b.add(rod(V(0, -0.05, -0.04), V(0, 0.16, 0.1), 0.08, 0.06, 8), null, { color: coat });
        b.add(cap(0.06, 0.12, 8).rotateX(Math.PI / 2 - 0.5), M(0, 0.17, 0.18), { color: coat });
        b.add(sph(0.045, 8, 6), M(0, 0.12, 0.26), { color: coat.clone().multiplyScalar(0.9) });
        // beard, horns curving back, ears out sideways, eyes
        b.add(new THREE.ConeGeometry(0.03, 0.1, 5).rotateX(Math.PI), M(0, 0.05, 0.25), { color: patch });
        for (const sx of [-1, 1]) {
          b.add(new THREE.TorusGeometry(0.07, 0.016, 5, 8, Math.PI * 0.7), M(sx * 0.035, 0.26, 0.1, Math.PI / 2, 0, Math.PI * 0.15), { color: 0x6a5a48 });
          b.add(new THREE.BoxGeometry(0.1, 0.02, 0.045), M(sx * 0.08, 0.22, 0.12, 0, 0, sx * -0.4), { color: coat });
          b.add(sph(0.012, 6, 4), M(sx * 0.045, 0.21, 0.2), { color: 0x2a2010 });
        }
      }),
      mat,
    ),
  );
  group.add(body, tail, head);
  for (const m of [body, tail, head.children[0] as THREE.Mesh]) {
    m.castShadow = true;
    m.receiveShadow = true;
  }
  return {
    group,
    update(t) {
      // graze for a while, then look up and chew
      const grazing = Math.sin(t * 0.18 + ph) > -0.2;
      const target = grazing ? 1.15 : -0.1;
      head.rotation.x += (target - head.rotation.x) * 0.05;
      head.rotation.y = grazing ? Math.sin(t * 0.5 + ph) * 0.2 : Math.sin(t * 0.3 + ph) * 0.5;
      head.position.y = 0.7 + (grazing ? 0 : Math.sin(t * 7) * 0.006);
      tail.rotation.z = Math.sin(t * 0.8 + ph) > 0.9 ? Math.sin(t * 30) * 0.5 : 0;
    },
  };
}
