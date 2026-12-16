import * as THREE from 'three';
import { LAYER_FX, type SharedUniforms } from '../pipeline';
import { rng } from '../textures';
import { Sprites, fogMaterial, haloMaterial, smokeMaterial } from '../world/atmosphere';
import type { FxLights } from '../world/lights';

export { NOISE_GLSL, Sprites, fogMaterial, haloMaterial, smokeMaterial } from '../world/atmosphere';

type RGB = [number, number, number];

/**
 * Low banks of fog: horizontal sheets of drifting noise in the effects layer, lit by the fx lights, the key light
 * and the sky. Each sheet: centre, size in plan, and density (0.1 a wisp, 0.4 a bank).
 */
export function fogSheets(shared: SharedUniforms, fx: FxLights, sheets: { x: number; y: number; z: number; w: number; d: number; density: number }[]): THREE.Group {
  const g = new THREE.Group();
  sheets.forEach((s, i) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(s.w, s.d).rotateX(-Math.PI / 2), fogMaterial(shared, fx, s.density, i * 1.37 + 0.5));
    m.position.set(s.x, s.y, s.z);
    m.layers.set(LAYER_FX);
    m.renderOrder = 3 + i * 0.01;
    m.frustumCulled = false;
    g.add(m);
  });
  return g;
}

/** Soft glows in the damp air round lamps, candles and signs (additive, depth-faded). Set them up, then update. */
export class Halos {
  readonly sprites: Sprites;
  readonly mesh: THREE.Mesh;
  private list: { p: THREE.Vector3; c: RGB; a: number; s: number; flicker?: (t: number) => number }[] = [];
  constructor(shared: SharedUniforms, readonly max = 32) {
    this.sprites = new Sprites(max, haloMaterial(shared));
    this.mesh = this.sprites.mesh;
    this.mesh.renderOrder = 10;
  }
  /** A halo at p: colour, strength (0.15 faint … 0.6 strong), size in world units. Returns its index. */
  add(p: THREE.Vector3, c: RGB, a: number, s: number, flicker?: (t: number) => number): number {
    this.list.push({ p, c, a, s, flicker });
    return this.list.length - 1;
  }
  /** Move or change a halo (for moving lights: a lantern on a boat, a mote). */
  set(i: number, p: THREE.Vector3, a?: number): void {
    const h = this.list[i];
    h.p.copy(p);
    if (a !== undefined) h.a = a;
  }
  update(t: number): void {
    for (let i = 0; i < this.max; i++) {
      const h = this.list[i];
      if (!h) this.sprites.set(i, new THREE.Vector3(0, -100, 0), [0, 0, 0], 0, 0);
      else this.sprites.set(i, h.p, h.c, h.a * (h.flicker ? h.flicker(t) : 1), h.s);
    }
    this.sprites.commit();
  }
}

export interface SmokeSource {
  at: THREE.Vector3 | (() => THREE.Vector3 | undefined);
  /** Puffs per second, starting size, life in seconds, opacity. */
  rate: number;
  size: number;
  life: number;
  alpha: number;
  /** Tint (multiplies the light it's lit by): grey-blue woodsmoke by default; warmer for copal, darker for soot. */
  color?: RGB;
  /** Upward speed (default ~0.3); steam and dust can be slower or faster. */
  rise?: number;
  /** Growth over its life (default 3.2: puffs swell to ~4× their starting size). */
  grow?: number;
}

/** Smoke and steam: puffs emitted from sources, rising, slowing, drifting on the wind, swelling and fading. */
export class Smoke {
  readonly sprites: Sprites;
  readonly mesh: THREE.Mesh;
  private puffs: { p: THREE.Vector3; v: THREE.Vector3; age: number; life: number; size: number; seed: number; alpha: number; color: RGB; grow: number }[] = [];
  private acc: number[] = [];
  private sources: SmokeSource[] = [];
  private r = rng(909);
  private tmp = new THREE.Vector3();
  constructor(shared: SharedUniforms, fx: FxLights, readonly max = 90, readonly wind = new THREE.Vector3(0.18, 0, 0.1)) {
    this.sprites = new Sprites(max, smokeMaterial(shared, fx));
    this.mesh = this.sprites.mesh;
    this.mesh.renderOrder = 4;
  }
  add(s: SmokeSource): void {
    this.sources.push(s);
    this.acc.push(0);
  }
  update(t: number, dt: number): void {
    const r = this.r;
    this.sources.forEach((s, k) => {
      const p = typeof s.at === 'function' ? s.at() : s.at;
      if (!p) return;
      this.acc[k] += dt * s.rate;
      while (this.acc[k] > 1 && this.puffs.length < this.max) {
        this.acc[k] -= 1;
        const rise = s.rise ?? 0.3;
        this.puffs.push({
          p: p.clone().add(new THREE.Vector3((r() - 0.5) * 0.05, 0, (r() - 0.5) * 0.05)),
          v: new THREE.Vector3((r() - 0.5) * 0.05, rise * (0.9 + r() * 0.4), (r() - 0.5) * 0.05),
          age: 0,
          life: s.life * (0.8 + r() * 0.4),
          size: s.size,
          seed: r(),
          alpha: s.alpha,
          color: s.color ?? [0.9, 0.92, 1.0],
          grow: s.grow ?? 3.2,
        });
      }
      if (this.acc[k] > 1) this.acc[k] = 1;
    });
    const puffs = this.puffs;
    for (let i = puffs.length - 1; i >= 0; i--) {
      const pf = puffs[i];
      pf.age += dt;
      if (pf.age > pf.life) {
        puffs.splice(i, 1);
        continue;
      }
      pf.v.y *= 1 - dt * 0.12;
      pf.p.addScaledVector(pf.v, dt).addScaledVector(this.wind, dt * Math.min(1, pf.age * 0.5));
      pf.p.x += Math.sin(t * 0.8 + pf.seed * 10) * dt * 0.05;
    }
    for (let i = 0; i < this.max; i++) {
      const pf = puffs[i];
      if (!pf) {
        this.sprites.set(i, this.tmp.set(0, -100, 0), [0, 0, 0], 0, 0);
        continue;
      }
      const u = pf.age / pf.life;
      const a = Math.sin(Math.min(1, u * 4) * Math.PI * 0.5) * (1 - u) * pf.alpha;
      this.sprites.set(i, pf.p, pf.color, Math.max(0.001, a), pf.size * (0.6 + u * pf.grow));
    }
    this.sprites.commit();
  }
}

export interface DrifterOptions {
  count: number;
  /** The shape of one: a small flat thing (a petal, a leaf, a scrap of paper). */
  geometry?: THREE.BufferGeometry;
  material?: THREE.Material;
  color: (r: () => number) => THREE.Color;
  /** Where they live: they fall and drift through this box and are re-dropped at its top. */
  box: { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number };
  /** Ground height: below it a drifter is picked up again. */
  ground: (x: number, z: number) => number;
  wind: THREE.Vector3;
  /** Falling speed range. */
  fall?: [number, number];
  castShadow?: boolean;
}

/** Things adrift in the air: petals, leaves, ash, confetti. Tumbling, wind-blown, endlessly re-dropped. */
export class Drifters {
  readonly mesh: THREE.InstancedMesh;
  private state: { p: THREE.Vector3; spin: THREE.Vector3; w: THREE.Vector3; fall: number }[];
  private r = rng(4242);
  private m4 = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private one = new THREE.Vector3(1, 1, 1);
  constructor(readonly o: DrifterOptions) {
    const r = this.r;
    const g = o.geometry ?? new THREE.CircleGeometry(0.03, 5).scale(1, 0.6, 1);
    const m = o.material ?? new THREE.MeshStandardMaterial({ color: 0xffffff, side: THREE.DoubleSide, roughness: 0.7 });
    this.mesh = new THREE.InstancedMesh(g, m, o.count);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const b = o.box;
    const [f0, f1] = o.fall ?? [0.12, 0.27];
    this.state = Array.from({ length: o.count }, () => ({
      p: new THREE.Vector3(b.x0 + r() * (b.x1 - b.x0), b.y0 + r() * (b.y1 - b.y0), b.z0 + r() * (b.z1 - b.z0)),
      spin: new THREE.Vector3(r() * 6, r() * 6, r() * 6),
      w: new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(4),
      fall: f0 + r() * (f1 - f0),
    }));
    this.state.forEach((_, i) => this.mesh.setColorAt(i, o.color(r)));
    this.mesh.castShadow = o.castShadow ?? false;
    this.mesh.frustumCulled = false;
  }
  update(t: number, dt: number): void {
    const { box: b, wind, ground } = this.o;
    const r = this.r;
    this.state.forEach((s, i) => {
      s.p.x += (wind.x + Math.sin(t * 0.3 + i) * 0.15) * dt;
      s.p.z += (wind.z + Math.cos(t * 0.23 + i * 2) * 0.1) * dt;
      s.p.y -= s.fall * dt * (0.6 + 0.4 * Math.sin(t * 2 + i)) - wind.y * dt;
      s.spin.addScaledVector(s.w, dt);
      if (s.p.y < ground(s.p.x, s.p.z) + 0.03 || s.p.x > b.x1 || s.p.x < b.x0 || s.p.z > b.z1 || s.p.z < b.z0 || s.p.y > b.y1 + 1) {
        s.p.set(b.x0 + r() * (b.x1 - b.x0), b.y1 - r() * 0.5, b.z0 + r() * (b.z1 - b.z0));
      }
      this.e.set(s.spin.x, s.spin.y, s.spin.z);
      this.q.setFromEuler(this.e);
      this.m4.compose(s.p, this.q, this.one);
      this.mesh.setMatrixAt(i, this.m4);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
