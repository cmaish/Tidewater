import * as THREE from 'three';
import { Batch, M, catenary, lathe, noise3, tubeAlong } from '../../../animas/src/kit';
import type { Materials } from '../../../animas/src/materials';
import type { SharedUniforms } from '../../../animas/src/pipeline';
import type { Halos } from '../../../animas/src/common/atmo';
import { Flames } from '../../../animas/src/world/fiesta';
import { flame, type Rig } from '../../../animas/src/world/lights';
import { rng } from '../../../animas/src/textures';
import { netTexture } from './paint';
import { rod } from './util';

/**
 * Pirate props, merged by material into a few meshes: barrels, kegs, crates, sacks, rope, nets, chests (open, with
 * coins), cannon and shot, anchors, oars, bottles, jugs, tar pots, buckets, planks and spars, and lanterns and
 * torches that light up (wired to the scene's rig). All placed in world coordinates; `ry` turns an item.
 *
 *   const props = new Props(ctx);
 *   props.barrel(1, 0, 2).chest(2, 0, 2, { open: true, coins: true }).torch(3, 0, 1, { lit: true });
 *   scene.add(props.build());
 *   props.light(rig, halos);        // after build; adds the lamps' lights (and halos) to the rig
 */

type V3 = THREE.Vector3;
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

// --- Shared part builders (ships use these too) ------------------------------------------------------------------

/** A ship's or hand lantern, origin at its foot, 0.36·s tall. Returns the light's centre (after `m`). */
export function lanternParts(frame: Batch, glass: Batch, m: THREE.Matrix4, s = 1): V3 {
  const at = (g: THREE.BufferGeometry, x: number, y: number, z: number) => g.translate(x, y, z).scale(s, s, s);
  frame.add(at(new THREE.CylinderGeometry(0.085, 0.095, 0.04, 8), 0, 0.02, 0), m, { color: 0x2a2622 });
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) frame.add(at(new THREE.CylinderGeometry(0.008, 0.008, 0.21, 4), x * 0.068, 0.145, z * 0.068), m, { color: 0x2a2622 });
  frame.add(at(new THREE.ConeGeometry(0.11, 0.09, 8), 0, 0.295, 0), m, { color: 0x2a2622 });
  frame.add(at(new THREE.CylinderGeometry(0.02, 0.025, 0.04, 6), 0, 0.355, 0), m, { color: 0x2a2622 });
  frame.add(at(new THREE.TorusGeometry(0.035, 0.007, 4, 10), 0, 0.395, 0), m, { color: 0x2a2622 });
  glass.add(at(new THREE.BoxGeometry(0.13, 0.2, 0.13), 0, 0.145, 0), m, { color: 0xffffff });
  return v(0, 0.15 * s, 0).applyMatrix4(m);
}

/**
 * A cannon, its muzzle toward +z, origin on the ground under the carriage's middle (the barrel's axis 0.45 up). On a
 * carriage with four trucks by default; without one it lies on the ground. `elev` raises the muzzle (radians).
 */
export function cannonParts(wood: Batch, iron: Batch, m: THREE.Matrix4, o: { carriage?: boolean; elev?: number; s?: number } = {}): void {
  const s = o.s ?? 1;
  const carriage = o.carriage ?? true;
  const barrel = lathe(
    [
      [0, -0.02],
      [0.05, -0.02],
      [0.07, 0.0],
      [0.13, 0.03],
      [0.15, 0.06],
      [0.15, 0.14],
      [0.135, 0.17],
      [0.13, 0.55],
      [0.12, 0.6],
      [0.11, 1.3],
      [0.125, 1.36],
      [0.135, 1.48],
      [0.12, 1.53],
      [0.055, 1.53],
      [0.055, 1.35],
      [0, 1.35],
    ],
    20,
  );
  barrel.rotateX(Math.PI / 2).translate(0, 0, -0.62);
  const knob = new THREE.SphereGeometry(0.045, 8, 6).translate(0, 0, -0.7);
  const neck = new THREE.CylinderGeometry(0.025, 0.025, 0.08, 6).rotateX(Math.PI / 2).translate(0, 0, -0.66);
  const trun = new THREE.CylinderGeometry(0.045, 0.045, 0.36, 8).rotateZ(Math.PI / 2);
  const by = carriage ? 0.45 : 0.15;
  const bm = m.clone().multiply(M(0, by * s, 0, 0, -(o.elev ?? 0), 0, s));
  for (const g of [barrel, knob, neck, trun]) iron.add(g, bm, { color: 0x2c2b2a, shade: (p, _n, c) => c.multiplyScalar(0.8 + noise3(p.x * 9, p.y * 9, p.z * 9, 2) * 0.4) });
  if (!carriage) return;
  const ms = (x: number, y: number, z: number, ry = 0, rx = 0, rz = 0) => m.clone().multiply(M(x * s, y * s, z * s, ry, rx, rz, s));
  for (const sx of [-1, 1]) {
    // stepped cheeks
    wood.add(new THREE.BoxGeometry(0.07, 0.24, 0.95), ms(sx * 0.19, 0.3, -0.05), { color: 0x6a4a30, uv: 2 });
    wood.add(new THREE.BoxGeometry(0.07, 0.12, 0.4), ms(sx * 0.19, 0.46, 0.18), { color: 0x6a4a30, uv: 2 });
    for (const z of [0.34, -0.36]) {
      wood.add(new THREE.CylinderGeometry(0.13, 0.13, 0.07, 14).rotateZ(Math.PI / 2), ms(sx * 0.3, 0.13, z), { color: 0x5a3e28 });
      iron.add(new THREE.CylinderGeometry(0.03, 0.03, 0.09, 6).rotateZ(Math.PI / 2), ms(sx * 0.31, 0.13, z), { color: 0x222222 });
    }
  }
  for (const z of [0.34, -0.36]) wood.add(new THREE.BoxGeometry(0.62, 0.1, 0.12), ms(0, 0.15, z), { color: 0x5a3e28, uv: 2 });
  wood.add(new THREE.BoxGeometry(0.34, 0.08, 0.1), ms(0, 0.32, 0.32), { color: 0x5a3e28 });
  // quoin under the breech
  wood.add(new THREE.BoxGeometry(0.16, 0.07, 0.3), ms(0, 0.31, -0.42, 0, 0.12), { color: 0x7a5a38 });
}

/** An anchor standing on its crown (origin), shank up the y axis, arms across x; about 1.9·s tall. */
export function anchorParts(iron: Batch, wood: Batch | null, m: THREE.Matrix4, s = 1): void {
  const ms = (g: THREE.BufferGeometry) => g.scale(s, s, s);
  const ic = { color: 0x2e2a26, shade: (p: V3, _n: V3, c: THREE.Color) => c.multiplyScalar(0.75 + noise3(p.x * 6, p.y * 6, p.z * 6, 5) * 0.5).lerp(new THREE.Color(0x6a3a1e), noise3(p.x * 3, p.y * 3, p.z * 3, 9) * 0.35) };
  iron.add(ms(new THREE.CylinderGeometry(0.045, 0.06, 1.62, 8).translate(0, 0.86, 0)), m, ic);
  iron.add(ms(new THREE.TorusGeometry(0.13, 0.025, 6, 14).translate(0, 1.82, 0)), m, ic);
  const arms = new THREE.TorusGeometry(0.55, 0.05, 6, 16, Math.PI * 0.78).rotateZ(-Math.PI * 0.89).translate(0, 0.6, 0);
  iron.add(ms(arms), m, ic);
  for (const sx of [-1, 1]) {
    const a = -Math.PI * 0.5 + sx * Math.PI * 0.39;
    const tip = v(Math.cos(a) * 0.55, 0.6 + Math.sin(a) * 0.55, 0);
    const fl = new THREE.ConeGeometry(0.14, 0.34, 4).scale(1, 1, 0.3).rotateZ(-sx * 0.75).translate(tip.x + sx * 0.04, tip.y + 0.12, 0);
    iron.add(ms(fl), m, ic);
  }
  const stock = new THREE.BoxGeometry(0.1, 0.1, 1.3).translate(0, 1.62, 0);
  if (wood) wood.add(ms(stock), m, { color: 0x5a4430, uv: 0.7 });
  else iron.add(ms(new THREE.CylinderGeometry(0.03, 0.03, 1.2, 6).rotateX(Math.PI / 2).translate(0, 1.62, 0)), m, ic);
}

// --- Lights --------------------------------------------------------------------------------------------------------

export interface LampOptions {
  color?: THREE.ColorRepresentation;
  /** Candela-ish: 3 a lantern, 5 a torch, 8 a bonfire (they only tell at dusk and night). */
  intensity?: number;
  shadow?: boolean;
  distance?: number;
  /** Add a halo in the air round it (pass the scene's Halos), its size and strength. */
  halos?: Halos;
  halo?: number;
  haloStrength?: number;
  flicker?: boolean;
  name?: string;
  seed?: number;
}

let lampN = 0;

/** A flame's light at p in the scene's rig (flickering), with a halo if given Halos. Returns the light. */
export function lamp(rig: Rig, p: V3, o: LampOptions = {}): THREE.PointLight {
  lampN++;
  const seed = o.seed ?? lampN * 1.73;
  const fl = o.flicker === false ? undefined : flame(seed);
  const color = new THREE.Color(o.color ?? 0xffa457);
  const l = rig.point(o.name ?? `lamp${lampN}`, p, color, o.intensity ?? 3, 1, { shadow: o.shadow, distance: o.distance ?? 0, flicker: fl, mapSize: 512 });
  if (o.halos) o.halos.add(p.clone(), [color.r, color.g, color.b], o.haloStrength ?? 0.32, o.halo ?? 1.1, fl);
  return l;
}

// --- The props kit -------------------------------------------------------------------------------------------------

export interface PropOpts {
  ry?: number;
  s?: number;
  color?: THREE.ColorRepresentation;
}

interface LightSpec {
  p: V3;
  intensity: number;
  shadow: boolean;
  halo: number;
}

export class Props {
  readonly wood = new Batch();
  readonly paint = new Batch();
  readonly iron = new Batch();
  readonly gold = new Batch();
  readonly rope = new Batch();
  readonly cloth = new Batch();
  readonly glass = new Batch();
  readonly glow = new Batch();
  readonly net = new Batch();
  readonly flames: Flames;
  readonly pickables: THREE.Mesh[] = [];
  private lights: LightSpec[] = [];
  private r: () => number;

  constructor(private ctx: { mats: Materials; shared: SharedUniforms }, seed = 11) {
    this.flames = new Flames(ctx.shared);
    this.r = rng(seed);
  }

  private m(x: number, y: number, z: number, o: PropOpts, rx = 0, rz = 0): THREE.Matrix4 {
    return M(x, y, z, o.ry ?? 0, rx, rz, o.s ?? 1);
  }

  /** A barrel, 0.9 tall (upright, or `lying` on its side along x), with iron hoops. */
  barrel(x: number, y: number, z: number, o: PropOpts & { lying?: boolean } = {}): this {
    const m = o.lying ? this.m(x, y + 0.33 * (o.s ?? 1), z, o, 0, Math.PI / 2).multiply(M(0, -0.45, 0)) : this.m(x, y, z, o);
    const body = lathe([[0, 0], [0.27, 0], [0.31, 0.15], [0.335, 0.45], [0.31, 0.75], [0.27, 0.9], [0, 0.9]], 18);
    const col = new THREE.Color(o.color ?? 0x7a5a3a).multiplyScalar(0.85 + this.r() * 0.3);
    this.wood.add(body, m, { color: col, shade: (p, _n, c) => c.multiplyScalar(0.85 + 0.25 * Math.abs(Math.sin(Math.atan2(p.z, p.x) * 9))) });
    for (const [hy, hr] of [[0.06, 0.285], [0.24, 0.322], [0.66, 0.322], [0.84, 0.285]]) this.iron.add(new THREE.CylinderGeometry(hr + 0.008, hr + 0.008, 0.04, 18, 1, true).translate(0, hy, 0), m, { color: 0x33302c });
    return this;
  }

  /** A small keg (rum, powder), 0.5 tall, with a spigot. */
  keg(x: number, y: number, z: number, o: PropOpts & { lying?: boolean } = {}): this {
    const m = o.lying ? this.m(x, y + 0.19 * (o.s ?? 1), z, o, 0, Math.PI / 2).multiply(M(0, -0.25, 0)) : this.m(x, y, z, o);
    const body = lathe([[0, 0], [0.15, 0], [0.18, 0.12], [0.19, 0.25], [0.18, 0.38], [0.15, 0.5], [0, 0.5]], 14);
    this.wood.add(body, m, { color: o.color ?? 0x8a6a44, shade: (p, _n, c) => c.multiplyScalar(0.85 + 0.25 * Math.abs(Math.sin(Math.atan2(p.z, p.x) * 7))) });
    for (const hy of [0.05, 0.45]) this.iron.add(new THREE.CylinderGeometry(0.163, 0.163, 0.03, 14, 1, true).translate(0, hy, 0), m, { color: 0x6a4a2a });
    this.paint.add(new THREE.CylinderGeometry(0.015, 0.015, 0.08, 6).rotateX(Math.PI / 2).translate(0, 0.12, 0.2), m, { color: 0x4a3a28 });
    return this;
  }

  /** A slatted crate (w × h × d, default 0.6 × 0.5 × 0.5). */
  crate(x: number, y: number, z: number, o: PropOpts & { w?: number; h?: number; d?: number } = {}): this {
    const w = o.w ?? 0.6;
    const h = o.h ?? 0.5;
    const d = o.d ?? 0.5;
    const m = this.m(x, y, z, o);
    const col = new THREE.Color(o.color ?? 0x8a6a46).multiplyScalar(0.85 + this.r() * 0.3);
    this.wood.add(new THREE.BoxGeometry(w - 0.04, h - 0.02, d - 0.04).translate(0, h / 2, 0), m, { color: col.clone().multiplyScalar(0.8), uv: 2 });
    for (const sy of [0.04, h - 0.04])
      for (const sz of [-1, 1]) this.wood.add(new THREE.BoxGeometry(w, 0.06, 0.03).translate(0, sy, sz * (d / 2 - 0.015)), m, { color: col, uv: 2 });
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) this.wood.add(new THREE.BoxGeometry(0.05, h, 0.05).translate(sx * (w / 2 - 0.025), h / 2, sz * (d / 2 - 0.025)), m, { color: col, uv: 2 });
    return this;
  }

  /** A sack of sacking, tied at the neck, slumped (0.55 tall). */
  sack(x: number, y: number, z: number, o: PropOpts = {}): this {
    const g = new THREE.SphereGeometry(0.24, 14, 10);
    const pos = g.attributes.position as THREE.BufferAttribute;
    const seed = this.r() * 10;
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i);
      let py = pos.getY(i);
      const pz = pos.getZ(i);
      // flat bottom, a slumped belly, a gathered neck
      const neck = Math.max(0, py / 0.24 - 0.55) / 0.45;
      const k = (1 - neck * 0.7) * (1 + 0.08 * Math.sin(px * 20 + seed) * Math.sin(pz * 17));
      py = Math.max(py, -0.16);
      pos.setXYZ(i, px * k * 1.1, py * 1.15 + 0.2, pz * k);
    }
    g.computeVertexNormals();
    const m = this.m(x, y, z, o);
    this.cloth.add(g, m, { color: o.color ?? 0xb09a72 });
    this.rope.add(new THREE.TorusGeometry(0.06, 0.012, 4, 10).rotateX(Math.PI / 2).translate(0, 0.43, 0), m, { color: 0x8a7a58 });
    this.cloth.add(new THREE.ConeGeometry(0.08, 0.1, 8).rotateX(Math.PI).translate(0, 0.49, 0), m, { color: o.color ?? 0xb09a72 });
    return this;
  }

  /** A flat coil of rope on the ground (radius r, default 0.35). */
  coil(x: number, y: number, z: number, o: PropOpts & { r?: number } = {}): this {
    const R = o.r ?? 0.35;
    const m = this.m(x, y, z, o);
    for (let k = 0; k < 5; k++) {
      const rr = R - k * 0.045;
      this.rope.add(new THREE.TorusGeometry(rr, 0.025, 5, 28).rotateX(Math.PI / 2).translate(0, 0.025 + (k % 2) * 0.02, 0), m, { color: o.color ?? 0x9a8660 });
    }
    // the free end running off
    this.rope.add(tubeAlong([v(R, 0.03, 0), v(R + 0.25, 0.02, 0.2), v(R + 0.5, 0.02, 0.15)], 0.025, 5), m, { color: o.color ?? 0x9a8660 });
    return this;
  }

  /** A rope along points (or hanging between two points with `sag`). Hemp by default; tarred if dark. */
  ropeLine(points: V3[], o: { r?: number; sag?: number; color?: THREE.ColorRepresentation } = {}): this {
    const pts = points.length === 2 && o.sag ? catenary(points[0], points[1], o.sag, 12) : points;
    this.rope.add(tubeAlong(pts, o.r ?? 0.02, 5), null, { color: o.color ?? 0x9a8660 });
    return this;
  }

  /** A fishing net hung to dry from a line between two points, sagging and draped (w along the line, h deep). */
  hangNet(a: V3, b: V3, h = 1.2, sag = 0.25): this {
    const w = a.distanceTo(b);
    const g = new THREE.PlaneGeometry(w, h, 12, 6);
    const pos = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const t = pos.getX(i) / w + 0.5;
      const yy = pos.getY(i) - h / 2;
      const droop = 4 * t * (1 - t) * sag;
      pos.setXYZ(i, pos.getX(i) * (1 - 0.15 * (-yy / h)), yy - droop * (1 - (-yy / h) * 0.3), Math.sin(t * 9 + yy * 3) * 0.06);
    }
    g.computeVertexNormals();
    const mid = a.clone().add(b).multiplyScalar(0.5);
    const ry = -Math.atan2(b.z - a.z, b.x - a.x);
    this.net.add(g, M(mid.x, mid.y, mid.z, ry, 0, Math.atan2(b.y - a.y, w)), { color: 0x8a7a5a });
    this.ropeLine([a, b], { sag: sag * 0.8, r: 0.012 });
    return this;
  }

  /** A heap of net on the ground, with a few cork floats. */
  netPile(x: number, y: number, z: number, o: PropOpts = {}): this {
    const g = new THREE.SphereGeometry(0.5, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2);
    const pos = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i);
      const pz = pos.getZ(i);
      const n = noise3(px * 4, 0, pz * 4, 3);
      pos.setXYZ(i, px * (1 + n * 0.3), pos.getY(i) * (0.35 + n * 0.3), pz * (1 + n * 0.25));
    }
    g.computeVertexNormals();
    const m = this.m(x, y, z, o);
    this.net.add(g, m, { color: o.color ?? 0x7a6a4a });
    this.net.add(g.clone().scale(0.96, 0.92, 0.96), m, { color: o.color ?? 0x5a4a34 });
    for (let k = 0; k < 6; k++) {
      const a = this.r() * Math.PI * 2;
      const rr = 0.2 + this.r() * 0.35;
      this.paint.add(new THREE.CylinderGeometry(0.05, 0.05, 0.06, 8), m.clone().multiply(M(Math.cos(a) * rr, 0.18 - rr * 0.2, Math.sin(a) * rr, 0, 0.5)), { color: 0xa87a4a });
    }
    return this;
  }

  /** A sea chest with iron straps and a brass lock: shut, or `open` (and heaped with `coins` and a few gems). */
  chest(x: number, y: number, z: number, o: PropOpts & { open?: boolean; coins?: boolean } = {}): this {
    const m = this.m(x, y, z, o);
    const W = 0.8;
    const D = 0.48;
    const H = 0.42;
    const col = new THREE.Color(o.color ?? 0x6a3a22);
    // the box (a hollow: floor, four walls) so it can be seen into
    this.wood.add(new THREE.BoxGeometry(W, 0.04, D).translate(0, 0.02, 0), m, { color: col, uv: 2 });
    for (const sz of [-1, 1]) this.wood.add(new THREE.BoxGeometry(W, H, 0.04).translate(0, H / 2, sz * (D / 2 - 0.02)), m, { color: col, uv: 2 });
    for (const sx of [-1, 1]) this.wood.add(new THREE.BoxGeometry(0.04, H, D - 0.08).translate(sx * (W / 2 - 0.02), H / 2, 0), m, { color: col, uv: 2 });
    // the domed lid, hinged at the back
    const lid = new THREE.CylinderGeometry(D / 2, D / 2, W, 14, 1, false, -Math.PI / 2, Math.PI).rotateZ(Math.PI / 2).scale(1, 0.55, 1);
    const hinge = M(0, H, -D / 2).multiply(M(0, 0, 0, 0, o.open ? -1.95 : 0)).multiply(M(0, 0, D / 2));
    this.wood.add(lid, m.clone().multiply(hinge), { color: col.clone().multiplyScalar(1.1) });
    for (const sx of [-0.28, 0, 0.28]) {
      this.iron.add(new THREE.BoxGeometry(0.05, H + 0.01, D + 0.012).translate(sx, H / 2, 0), m, { color: 0x2a2622 });
      this.iron.add(new THREE.CylinderGeometry(D / 2 + 0.006, D / 2 + 0.006, 0.05, 14, 1, true, -Math.PI / 2, Math.PI).rotateZ(Math.PI / 2).scale(1, 0.55, 1).translate(sx, 0, 0), m.clone().multiply(hinge), { color: 0x2a2622 });
    }
    this.gold.add(new THREE.BoxGeometry(0.09, 0.1, 0.03).translate(0, H - 0.05, D / 2 + 0.015), m, { color: 0xc89a40 });
    if (o.open && (o.coins ?? true)) {
      // a heap of gold, spilling over the front
      const heap = new THREE.SphereGeometry(0.36, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.05, 0.42, 0.6);
      this.gold.add(heap, m.clone().multiply(M(0, H - 0.12, 0)), { color: 0xe0b040 });
      for (let k = 0; k < 40; k++) {
        const inside = k < 26;
        const px = inside ? (this.r() - 0.5) * 0.62 : (this.r() - 0.5) * 0.9;
        const pz = inside ? (this.r() - 0.5) * 0.3 : D / 2 + 0.05 + this.r() * 0.35;
        const py = inside ? H + 0.01 + this.r() * 0.08 - Math.abs(px) * 0.15 : 0.006;
        this.gold.add(new THREE.CylinderGeometry(0.028, 0.028, 0.006, 10), m.clone().multiply(M(px, py, pz, this.r() * 3, (this.r() - 0.5) * 0.8, (this.r() - 0.5) * 0.8)), { color: this.r() < 0.2 ? 0xc0c0c0 : 0xe8b848 });
      }
      for (let k = 0; k < 5; k++) this.glass.add(new THREE.OctahedronGeometry(0.03, 0), m.clone().multiply(M((this.r() - 0.5) * 0.5, H + 0.06, (this.r() - 0.5) * 0.2)), { color: [0xc0203a, 0x20a060, 0x3050d0, 0xd8d0ff, 0xc02090][k] });
      // a string of pearls over the lip
      const pearls: V3[] = [];
      for (let k = 0; k < 14; k++) pearls.push(v(-0.15 + k * 0.025, H + 0.02 - Math.sin((k / 13) * Math.PI) * 0.12 * (k > 6 ? 1 : 0.3), D / 2 + 0.03 + (k > 6 ? 0.02 : 0)));
      for (const p of pearls) this.paint.add(new THREE.SphereGeometry(0.012, 6, 4), m.clone().multiply(M(p.x, p.y, p.z)), { color: 0xf0ece0 });
    }
    return this;
  }

  /** A cannon on its carriage, muzzle toward +z turned by ry (or lying on the ground with `carriage: false`). */
  cannon(x: number, y: number, z: number, o: PropOpts & { carriage?: boolean; elev?: number } = {}): this {
    cannonParts(this.wood, this.iron, this.m(x, y, z, { ry: o.ry }), { carriage: o.carriage, elev: o.elev, s: o.s });
    return this;
  }

  /** Round shot: a pyramid of `levels` layers (default 3), or a scatter of `count` balls on the ground. */
  shot(x: number, y: number, z: number, o: PropOpts & { levels?: number; count?: number } = {}): this {
    const R = 0.07 * (o.s ?? 1);
    const ball = new THREE.SphereGeometry(R, 10, 8);
    if (o.count) {
      for (let k = 0; k < o.count; k++) this.iron.add(ball, M(x + (this.r() - 0.5) * 0.8, y + R, z + (this.r() - 0.5) * 0.8), { color: 0x252424 });
      return this;
    }
    const L = o.levels ?? 3;
    for (let l = 0; l < L; l++) {
      const n = L - l;
      for (let i = 0; i < n; i++)
        for (let j = 0; j < n; j++) {
          const p = v((i - (n - 1) / 2) * R * 2, R + l * R * 1.414, (j - (n - 1) / 2) * R * 2).applyAxisAngle(v(0, 1, 0), o.ry ?? 0);
          this.iron.add(ball, M(x + p.x, y + p.y, z + p.z), { color: 0x252424 });
        }
    }
    return this;
  }

  /** An anchor: standing on its crown, or `lying` on its side. */
  anchor(x: number, y: number, z: number, o: PropOpts & { lying?: boolean } = {}): this {
    const s = o.s ?? 1;
    // lying: on its side, one fluke dug into the ground
    const m = o.lying ? M(x, y + 0.05 * s, z, o.ry ?? 0, 0, Math.PI / 2).multiply(M(0, -0.95 * s, 0)) : M(x, y, z, o.ry ?? 0);
    anchorParts(this.iron, this.wood, m, s);
    return this;
  }

  /** An oar (2.6 long) from its loom at (x, y, z), laid along ry, tilted by `pitch`. */
  oar(x: number, y: number, z: number, o: PropOpts & { pitch?: number; len?: number } = {}): this {
    const L = o.len ?? 2.6;
    const m = M(x, y, z, o.ry ?? 0, 0, o.pitch ?? 0);
    this.wood.add(new THREE.CylinderGeometry(0.025, 0.03, L * 0.78, 6).rotateZ(Math.PI / 2).translate(L * 0.39, 0, 0), m, { color: o.color ?? 0xb09068 });
    this.wood.add(new THREE.BoxGeometry(L * 0.24, 0.02, 0.13).translate(L * 0.88, 0, 0), m, { color: o.color ?? 0xb09068 });
    return this;
  }

  /** A bottle (rum, wine), 0.28 tall, dark glass; `lying` on its side. */
  bottle(x: number, y: number, z: number, o: PropOpts & { lying?: boolean } = {}): this {
    const g = lathe([[0, 0], [0.04, 0], [0.042, 0.01], [0.042, 0.15], [0.03, 0.19], [0.014, 0.22], [0.014, 0.27], [0, 0.27]], 10);
    const m = o.lying ? this.m(x, y + 0.042, z, o, 0, Math.PI / 2).multiply(M(0, -0.14, 0)) : this.m(x, y, z, o);
    this.glass.add(g, m, { color: o.color ?? [0x2a4a22, 0x4a2a12, 0x1a2a1a][Math.floor(this.r() * 3)] });
    this.paint.add(new THREE.CylinderGeometry(0.013, 0.012, 0.03, 6).translate(0, 0.28, 0), m, { color: 0x8a6a40 });
    return this;
  }

  /** A stoneware jug (cream with a brown shoulder), 0.35 tall. */
  jug(x: number, y: number, z: number, o: PropOpts = {}): this {
    const m = this.m(x, y, z, o);
    this.paint.add(lathe([[0, 0], [0.09, 0], [0.12, 0.1], [0.12, 0.18], [0.08, 0.27], [0.035, 0.3], [0.035, 0.34], [0, 0.34]], 14), m, { shade: (p, _n, c) => c.set(p.y > 0.2 ? 0x6a3a1a : 0xd8c8a0) });
    this.paint.add(new THREE.TorusGeometry(0.05, 0.012, 5, 10, Math.PI).rotateZ(-Math.PI / 2).translate(0.07, 0.24, 0), m, { color: 0x6a3a1a });
    return this;
  }

  /** A tar pot on three legs, black tar inside; with a fire under it if `fire` (lit by light()). */
  tarPot(x: number, y: number, z: number, o: PropOpts & { fire?: boolean } = {}): this {
    const m = this.m(x, y, z, o);
    this.iron.add(lathe([[0, 0.25], [0.18, 0.26], [0.24, 0.38], [0.25, 0.55], [0.26, 0.58], [0.24, 0.58], [0.22, 0.4], [0, 0.4]], 16), m, { color: 0x1e1c1a });
    this.paint.add(new THREE.CircleGeometry(0.235, 16).rotateX(-Math.PI / 2).translate(0, 0.52, 0), m, { color: 0x080706 });
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2;
      this.iron.add(rod(v(Math.cos(a) * 0.15, 0.3, Math.sin(a) * 0.15), v(Math.cos(a) * 0.28, 0, Math.sin(a) * 0.28), 0.015, 0.015, 4), m, { color: 0x1e1c1a });
    }
    if (o.fire) {
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2;
        this.wood.add(new THREE.CylinderGeometry(0.03, 0.035, 0.4, 5).rotateZ(Math.PI / 2 - 0.2).rotateY(a), m.clone().multiply(M(0, 0.06, 0)), { color: 0x3a2a1a });
      }
      const p = v(0, 0.14, 0).applyMatrix4(m);
      this.flames.add(p, 3.0);
      this.flames.add(p.clone().add(v(0.06, -0.02, 0.03)), 2.2);
      this.lights.push({ p: p.clone().add(v(0, 0.2, 0)), intensity: 4, shadow: false, halo: 1.4 });
    }
    return this;
  }

  /** A wooden bucket with iron hoops and a rope handle. */
  bucket(x: number, y: number, z: number, o: PropOpts = {}): this {
    const m = this.m(x, y, z, o);
    this.wood.add(lathe([[0, 0], [0.13, 0], [0.16, 0.3], [0.15, 0.3], [0.12, 0.03], [0, 0.03]], 14), m, { color: o.color ?? 0x8a6a46 });
    for (const hy of [0.06, 0.24]) this.iron.add(new THREE.CylinderGeometry(0.136 + hy * 0.1, 0.134 + hy * 0.1, 0.025, 14, 1, true).translate(0, hy, 0), m, { color: 0x33302c });
    this.rope.add(new THREE.TorusGeometry(0.155, 0.01, 4, 12, Math.PI).translate(0, 0.3, 0), m, { color: 0x9a8660 });
    return this;
  }

  /** A loose plank (len × w), lying or leaning (rz tilts it up). */
  plank(x: number, y: number, z: number, o: PropOpts & { len?: number; w?: number; rz?: number } = {}): this {
    const L = o.len ?? 2.4;
    this.wood.add(new THREE.BoxGeometry(L, 0.05, o.w ?? 0.24).translate(L / 2, 0.025, 0), M(x, y, z, o.ry ?? 0, 0, o.rz ?? 0), { color: o.color ?? 0x9a7a52, uv: 2 });
    return this;
  }

  /** A spar or log (len, radius r) from (x, y, z) along ry, tilted by rz. */
  spar(x: number, y: number, z: number, o: PropOpts & { len?: number; r?: number; rz?: number } = {}): this {
    const L = o.len ?? 4;
    const R = o.r ?? 0.1;
    this.wood.add(new THREE.CylinderGeometry(R * 0.8, R, L, 8).rotateZ(-Math.PI / 2).translate(L / 2, R, 0), M(x, y, z, o.ry ?? 0, 0, o.rz ?? 0), { color: o.color ?? 0x8a6a46, uv: 1.5 });
    return this;
  }

  /** A lantern on the ground or a table, or hung (`hang`: from a hook 0.3 above). Lit: glowing glass, a candle, a light. */
  lantern(x: number, y: number, z: number, o: PropOpts & { lit?: boolean; hang?: boolean; shadow?: boolean; intensity?: number } = {}): this {
    const s = o.s ?? 1;
    const m = this.m(x, y, z, o);
    const glassB = o.lit ? this.glow : this.glass;
    const p = lanternParts(this.iron, glassB, m, s);
    if (o.hang) this.rope.add(new THREE.CylinderGeometry(0.006, 0.006, 0.3, 4).translate(0, 0.4 * s + 0.15, 0), m, { color: 0x222222 });
    if (o.lit) {
      this.flames.add(p.clone().add(v(0, -0.04 * s, 0)), 0.9 * s);
      this.lights.push({ p, intensity: o.intensity ?? 3, shadow: o.shadow ?? false, halo: 1.0 * s });
    }
    return this;
  }

  /** A torch (pole stuck in the ground, 1.7 tall, a pitch-soaked head) — burning if `lit`. */
  torch(x: number, y: number, z: number, o: PropOpts & { lit?: boolean; shadow?: boolean; intensity?: number; height?: number } = {}): this {
    const H = o.height ?? 1.7;
    const m = this.m(x, y, z, o);
    this.wood.add(new THREE.CylinderGeometry(0.03, 0.035, H, 6).translate(0, H / 2, 0), m, { color: 0x5a4430 });
    this.cloth.add(new THREE.CylinderGeometry(0.06, 0.045, 0.2, 8).translate(0, H + 0.02, 0), m, { color: 0x1c1610 });
    if (o.lit) {
      const p = v(0, H + 0.12, 0).applyMatrix4(m);
      this.flames.add(p, 4.5 * (o.s ?? 1));
      this.flames.add(p.clone().add(v(0.03, 0.02, -0.02)), 3.2 * (o.s ?? 1));
      this.lights.push({ p: p.clone().add(v(0, 0.2, 0)), intensity: o.intensity ?? 5, shadow: o.shadow ?? false, halo: 1.6 });
    }
    return this;
  }

  /** Where the lit lanterns, torches and fires are (their light centres), in the order they were added. */
  get lamps(): V3[] {
    return this.lights.map((l) => l.p.clone());
  }

  /** Merge everything into meshes: one per material. */
  build(): THREE.Group {
    const { mats } = this.ctx;
    const g = new THREE.Group();
    const netMat = new THREE.MeshStandardMaterial({ map: netTexture(), vertexColors: true, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.9 });
    const list: [Batch, THREE.Material, boolean][] = [
      [this.wood, mats.surface('planks', 0xffffff, { roughness: 0.85 }), true],
      [this.paint, mats.plain(0xffffff, 0.6), true],
      [this.iron, mats.plain(0xffffff, 0.45, 0.7), true],
      [this.gold, mats.plain(0xffffff, 0.28, 1.0), true],
      [this.rope, mats.plain(0xffffff, 0.95), true],
      [this.cloth, mats.plain(0xffffff, 0.95), true],
      [this.glass, mats.plain(0xffffff, 0.12, 0, { transparent: true, opacity: 0.82 }), true],
      [this.glow, mats.glow(0xffb468, 4.5), false],
      [this.net, netMat, true],
    ];
    for (const [b, mat, cast] of list) {
      if (b.empty) continue;
      const mesh = b.mesh(mat, cast, true);
      g.add(mesh);
      this.pickables.push(mesh);
    }
    if (this.lights.length) g.add(this.flames.build());
    return g;
  }

  /**
   * Light the lit lanterns, torches and fires: a flickering point light each in the rig (only the first
   * `shadows` cast shadows, default 1), and a halo each if given the scene's Halos. Call after build().
   */
  light(rig: Rig, halos?: Halos, o: { shadows?: number; intensity?: number } = {}): THREE.PointLight[] {
    return this.lights.map((l, i) =>
      lamp(rig, l.p, { intensity: l.intensity * (o.intensity ?? 1), shadow: l.shadow || i < (o.shadows ?? 1), halos, halo: l.halo }),
    );
  }
}
