import * as THREE from 'three';
import { M, clamp, noise2 } from '../../../animas/src/kit';
import type { SharedUniforms } from '../../../animas/src/pipeline';
import { frondTexture, rng } from '../../../animas/src/textures';
import { leafTexture } from './paint';
import { Merge, rand, rod, waving } from './util';

/**
 * The islands' plants, all gathered into a handful of merged meshes (trunks and stems, palm fronds, broad leaves,
 * banana leaves, grass, fruit), so a whole island's greenery costs six draw calls. Leaves sway in the breeze and
 * shiver; the shadows they cast stay still.
 *
 *   const green = new Greenery(shared);
 *   green.palm(2, h(2, -3), -3, { height: 7 });
 *   scene.add(green.build());
 */
export interface PalmOptions {
  /** Height of the crown above the base (default 6.5; 5 … 8 suits a person 1.8 tall). */
  height?: number;
  /** Which way and how far the trunk leans: [dx, dz] at the crown (default a gentle random lean). */
  lean?: [number, number];
  /** Number of green fronds (default 13), dead brown ones hanging below (default 3). */
  fronds?: number;
  dead?: number;
  /** A cluster of coconuts under the crown (default true). */
  coconuts?: boolean;
  seed?: number;
}

export interface BananaOptions {
  height?: number;
  leaves?: number;
  /** A hanging bunch of green bananas with its purple bell. */
  fruit?: boolean;
  seed?: number;
}

export interface BushOptions {
  /** Overall size (default 1: about a metre across). */
  size?: number;
  seed?: number;
  /** Flower colour (a few blossoms among the leaves), or none. */
  flowers?: THREE.ColorRepresentation;
  /** Leaf colour (default a deep tropical green). */
  color?: THREE.ColorRepresentation;
}

export interface GrassOptions {
  size?: number;
  seed?: number;
  /** Blade colour: a dusty sea-oat green by default (each clump varies). */
  color?: THREE.ColorRepresentation;
}

export class Greenery {
  private wood = new Merge();
  private fronds = new Merge();
  private leaves = new Merge();
  private bananaLeaves = new Merge();
  private grass = new Merge();
  private fruit = new Merge();
  private seedN = 1;
  /** Meshes made by build(), for picking. */
  readonly pickables: THREE.Mesh[] = [];
  /** Wind: the direction it blows toward in plan, and its strength (1 a steady trade wind). */
  constructor(private shared: SharedUniforms, private wind: [number, number] = [0.8, 0.6], private strength = 1) {}

  private w(): THREE.Vector3 {
    return new THREE.Vector3(this.wind[0], 0, this.wind[1]).normalize().multiplyScalar(this.strength);
  }

  /** A coconut palm rising from (x, y, z): a ringed, curving trunk; a crown of arching fronds; coconuts. */
  palm(x: number, y: number, z: number, o: PalmOptions = {}): this {
    const seed = o.seed ?? this.seedN++ * 17;
    const r = rng(seed);
    const H = o.height ?? 6.5;
    const ang = r() * Math.PI * 2;
    const lean = o.lean ?? [Math.cos(ang) * H * 0.18, Math.sin(ang) * H * 0.18];
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      // palms lean, then turn up again toward the light
      const b = Math.sin(t * Math.PI * 0.5) * (1 - 0.25 * t);
      pts.push(new THREE.Vector3(x + lean[0] * b, y + t * H, z + lean[1] * b));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const trunk = new THREE.TubeGeometry(curve, 28, 0.16, 9, false);
    const tp = trunk.attributes.position as THREE.BufferAttribute;
    const c = new THREE.Vector3();
    for (let i = 0; i < tp.count; i++) {
      const t = clamp((tp.getY(i) - y) / H, 0, 1);
      curve.getPoint(t, c);
      const ring = Math.pow(Math.abs(Math.sin((tp.getY(i) - y) * 8)), 3);
      // a swollen foot, a slim top, rings of old leaf scars
      const k = (1 + ring * 0.07 + Math.max(0, 1 - t * H / 0.5) * 0.5) * (1 - t * 0.3);
      tp.setX(i, c.x + (tp.getX(i) - c.x) * k);
      tp.setZ(i, c.z + (tp.getZ(i) - c.z) * k);
    }
    trunk.computeVertexNormals();
    this.wood.add(trunk, null, {
      uv: 2.5,
      shade: (p, _n, col) => col.set(0x7a6a56).multiplyScalar(0.72 + Math.pow(Math.abs(Math.sin((p.y - y) * 8)), 3) * 0.45 + noise2(p.x * 3, p.y * 3, seed) * 0.15),
    });
    const top = pts[10];
    // the crown shaft and boots
    this.wood.add(new THREE.CylinderGeometry(0.17, 0.15, 0.5, 9), M(top.x, top.y - 0.1, top.z), { color: 0x6a6a3a });
    if (o.coconuts ?? true)
      for (let k = 0; k < 5; k++) {
        const a = k * 1.3 + r();
        this.fruit.add(new THREE.SphereGeometry(0.13, 10, 8).scale(1, 1.15, 1), M(top.x + Math.cos(a) * 0.2, top.y - 0.3 - r() * 0.15, top.z + Math.sin(a) * 0.2), {
          color: r() < 0.6 ? 0x5a6a20 : 0x6a4a22,
        });
      }
    // fronds: a midrib arching out and drooping, leaflets folded into a shallow V
    const L = 2.6 + H * 0.12;
    const frond = new THREE.PlaneGeometry(0.95, L, 1, 12);
    frond.translate(0, L / 2, 0);
    const fp = frond.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < fp.count; i++) {
      const t = fp.getY(i) / L;
      const fx = fp.getX(i);
      fp.setXYZ(i, fx, Math.sin(t * 1.9) * L * 0.36 - t * t * L * 0.5 + Math.abs(fx) * 0.3, t * L * 0.92);
    }
    frond.computeVertexNormals();
    const wv = this.w();
    const nF = o.fronds ?? 13;
    for (let k = 0; k < nF; k++) {
      const a = (k / nF) * Math.PI * 2 + r() * 0.35;
      const tilt = (r() - 0.35) * 0.5;
      const s = 0.8 + r() * 0.35;
      const ph = seed + k * 0.7;
      this.fronds.add(frond, M(top.x, top.y, top.z, a, tilt, 0, s), {
        color: new THREE.Color().setHSL(0.2 + r() * 0.06, 0.45, 0.2 + r() * 0.1),
        wave: (p) => {
          const t = clamp(p.z / L, 0, 1);
          return [wv.x * 0.28, 0.1, wv.z * 0.28, t * t, ph, 1.3];
        },
      });
    }
    // dead fronds hang down the trunk, brown and ragged
    for (let k = 0; k < (o.dead ?? 3); k++) {
      const a = r() * Math.PI * 2;
      this.fronds.add(frond, M(top.x, top.y - 0.15, top.z, a, 1.5 + r() * 0.3, 0, 0.7), {
        color: new THREE.Color().setHSL(0.08 + r() * 0.03, 0.4, 0.22 + r() * 0.08),
        wave: (p) => [wv.x * 0.1, 0, wv.z * 0.1, clamp(p.z / L, 0, 1), seed + k, 0.8],
      });
    }
    return this;
  }

  /** A banana plant: a green pseudostem and long torn leaves; a bunch of fruit if asked. */
  banana(x: number, y: number, z: number, o: BananaOptions = {}): this {
    const seed = o.seed ?? this.seedN++ * 31;
    const r = rng(seed);
    const H = o.height ?? 2.3;
    const stemH = H * 0.55;
    this.wood.add(new THREE.CylinderGeometry(0.07, 0.12, stemH, 8), M(x, y + stemH / 2, z), {
      shade: (p, _n, c) => c.set(0x6a7a3a).multiplyScalar(0.75 + noise2(p.y * 6, p.x * 6, seed) * 0.4),
    });
    const L = H * 0.75;
    const blade = new THREE.PlaneGeometry(0.42, L, 1, 8);
    blade.translate(0, L / 2, 0);
    const bp = blade.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < bp.count; i++) {
      const t = bp.getY(i) / L;
      const bx = bp.getX(i);
      // up from the stem, arching over; the halves droop from the midrib
      bp.setXYZ(i, bx, Math.sin(t * 1.6) * L * 0.55 - t * t * L * 0.35 - Math.abs(bx) * 0.25, t * L * 0.75);
    }
    blade.computeVertexNormals();
    const wv = this.w();
    const n = o.leaves ?? 7;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + r() * 0.5;
      const s = 0.75 + r() * 0.35;
      const ph = seed + k * 1.1;
      this.bananaLeaves.add(blade, M(x, y + stemH - 0.05, z, a, -0.25 - r() * 0.3, 0, s), {
        color: new THREE.Color().setHSL(0.24 + r() * 0.04, 0.5, 0.28 + r() * 0.1),
        wave: (p) => [wv.x * 0.16, 0.06, wv.z * 0.16, clamp(p.z / L, 0, 1), ph, 1.5],
      });
    }
    if (o.fruit) {
      const fx = x + 0.18;
      const fy = y + stemH - 0.1;
      this.wood.add(rod(new THREE.Vector3(x, y + stemH, z), new THREE.Vector3(fx, fy - 0.6, z), 0.02, 0.015), null, { color: 0x5a6a30 });
      for (let k = 0; k < 18; k++) {
        const a = k * 2.4;
        const yy = fy - 0.15 - (k / 18) * 0.35;
        this.fruit.add(new THREE.CapsuleGeometry(0.025, 0.12, 2, 5), M(fx + Math.cos(a) * 0.07, yy, z + Math.sin(a) * 0.07, a, 0, -0.5), { color: 0x7a9a2a });
      }
      this.fruit.add(new THREE.SphereGeometry(0.06, 8, 6).scale(1, 1.8, 1), M(fx, fy - 0.68, z), { color: 0x6a2440 });
    }
    return this;
  }

  /** Sea-grape: a low, sprawling shrub of the beach crest with big round leaves and bunches of green grapes. */
  seaGrape(x: number, y: number, z: number, o: BushOptions = {}): this {
    const seed = o.seed ?? this.seedN++ * 13;
    const r = rng(seed);
    const s = o.size ?? 1.2;
    const leafG = new THREE.PlaneGeometry(0.22, 0.26).translate(0, 0.13, 0);
    const wv = this.w();
    for (let b = 0; b < 5; b++) {
      // twisting branches along the sand
      const a = r() * Math.PI * 2;
      const len = s * (0.5 + r() * 0.5);
      const p0 = new THREE.Vector3(x, y, z);
      const p1 = new THREE.Vector3(x + Math.cos(a) * len, y + s * (0.25 + r() * 0.35), z + Math.sin(a) * len);
      this.wood.add(rod(p0, p1, 0.035, 0.02, 5), null, { color: 0x6a5040 });
      const nl = Math.round(14 * s);
      for (let k = 0; k < nl; k++) {
        const t = 0.25 + r() * 0.85;
        const p = p0.clone().lerp(p1, t).add(new THREE.Vector3((r() - 0.5) * 0.4 * s, (r() - 0.3) * 0.3 * s, (r() - 0.5) * 0.4 * s));
        const ph = seed + k;
        this.leaves.add(leafG, M(p.x, p.y, p.z, r() * 6.3, -0.3 - r() * 1.0, (r() - 0.5) * 0.8, s * (0.8 + r() * 0.4)), {
          color: o.color ?? new THREE.Color().setHSL(0.22 + r() * 0.06, 0.45, 0.24 + r() * 0.1).getHex(),
          shade: r() < 0.1 ? (_p, _n, c) => c.setHSL(0.03, 0.6, 0.35) : undefined,
          wave: (q) => [wv.x * 0.03, 0.02, wv.z * 0.03, clamp(q.y / 0.26, 0, 1), ph, 2.2],
        });
      }
      for (let k = 0; k < 2; k++) {
        const p = p0.clone().lerp(p1, 0.6 + r() * 0.3);
        for (let g = 0; g < 9; g++) this.fruit.add(new THREE.SphereGeometry(0.03, 6, 4), M(p.x + (r() - 0.5) * 0.06, p.y - 0.05 - g * 0.022, p.z + (r() - 0.5) * 0.06), { color: r() < 0.3 ? 0x5a2a4a : 0x8aa040 });
      }
    }
    return this;
  }

  /** A leafy shrub (hibiscus, croton and the like): a mound of leaves on a few stems, with blossoms if asked. */
  shrub(x: number, y: number, z: number, o: BushOptions = {}): this {
    const seed = o.seed ?? this.seedN++ * 19;
    const r = rng(seed);
    const s = o.size ?? 1;
    const leafG = new THREE.PlaneGeometry(0.16, 0.24).translate(0, 0.12, 0);
    const wv = this.w();
    const base = new THREE.Color(o.color ?? 0x2e5a22);
    for (let k = 0; k < 3; k++) this.wood.add(rod(new THREE.Vector3(x, y, z), new THREE.Vector3(x + (r() - 0.5) * 0.4 * s, y + 0.6 * s, z + (r() - 0.5) * 0.4 * s), 0.025, 0.012, 4), null, { color: 0x5a4636 });
    const n = Math.round(70 * s);
    for (let k = 0; k < n; k++) {
      // leaves on the surface of a squashed dome, facing outward
      const u = r() * Math.PI * 2;
      const v = Math.acos(1 - r() * 1.1);
      const d = new THREE.Vector3(Math.sin(v) * Math.cos(u), Math.cos(v) * 0.8, Math.sin(v) * Math.sin(u));
      const p = new THREE.Vector3(x, y + 0.45 * s, z).addScaledVector(d, 0.5 * s * (0.75 + r() * 0.3));
      const ph = seed + k * 0.3;
      this.leaves.add(leafG, M(p.x, p.y, p.z, u + Math.PI / 2 + (r() - 0.5), -v * 0.8 - 0.2, (r() - 0.5) * 0.8, s * (0.8 + r() * 0.5)), {
        color: base.clone().multiplyScalar(0.7 + r() * 0.6),
        wave: (q) => [wv.x * 0.025, 0.02, wv.z * 0.025, clamp(q.y / 0.24, 0, 1) * clamp(p.y - y, 0, 1), ph, 2.5],
      });
    }
    if (o.flowers !== undefined)
      for (let k = 0; k < 12 * s; k++) {
        const u = r() * Math.PI * 2;
        const v = r() * 1.2;
        const d = new THREE.Vector3(Math.sin(v) * Math.cos(u), Math.cos(v) * 0.8, Math.sin(v) * Math.sin(u));
        const p = new THREE.Vector3(x, y + 0.45 * s, z).addScaledVector(d, 0.55 * s);
        this.fruit.add(new THREE.ConeGeometry(0.06, 0.08, 6, 1, true).rotateX(Math.PI), M(p.x, p.y, p.z, 0, v, 0), { color: o.flowers });
      }
    return this;
  }

  /** A clump of beach grass (crossed cards of blades). */
  grassClump(x: number, y: number, z: number, o: GrassOptions = {}): this {
    const seed = o.seed ?? this.seedN++ * 7;
    const r = rng(seed);
    const s = o.size ?? 0.5;
    const card = new THREE.PlaneGeometry(s * 0.8, s, 1, 3).translate(0, s / 2, 0);
    const wv = this.w();
    const color = new THREE.Color(o.color ?? 0x7e8a46).offsetHSL((r() - 0.5) * 0.05, 0, (r() - 0.5) * 0.08);
    for (let k = 0; k < 3; k++) {
      const ph = seed + k + x;
      this.grass.add(card, M(x, y - 0.02, z, (k / 3) * Math.PI + r() * 0.4, (r() - 0.5) * 0.2, 0, 0.8 + r() * 0.5), {
        color: color.clone().multiplyScalar(0.8 + r() * 0.4),
        shade: (p, _n, c) => c.multiplyScalar(0.55 + clamp((p.y - y) / s, 0, 1) * 0.6),
        wave: (q) => [wv.x * 0.06 * s, 0, wv.z * 0.06 * s, clamp(q.y / s, 0, 1), ph, 2.0],
      });
    }
    return this;
  }

  /**
   * Scatter grass over an area, on the ground `h`, where `where(x, z)` says (0 none … 1 thick), e.g. above the
   * wet sand and away from paths.
   */
  grassField(area: { x0: number; x1: number; z0: number; z1: number }, count: number, h: (x: number, z: number) => number, where: (x: number, z: number) => number = () => 1, o: GrassOptions = {}): this {
    const r = rng(o.seed ?? 404);
    let placed = 0;
    for (let tries = 0; tries < count * 6 && placed < count; tries++) {
      const x = rand(r, area.x0, area.x1);
      const z = rand(r, area.z0, area.z1);
      if (r() > where(x, z)) continue;
      this.grassClump(x, h(x, z), z, { ...o, size: (o.size ?? 0.5) * (0.6 + r() * 0.7), seed: Math.floor(r() * 1e6) });
      placed++;
    }
    return this;
  }

  /** A climbing vine along a path of points (up a wall, a post, a trunk), with leaves along it. */
  vine(points: THREE.Vector3[], o: { leaves?: number; seed?: number; flowers?: THREE.ColorRepresentation } = {}): this {
    const seed = o.seed ?? this.seedN++ * 23;
    const r = rng(seed);
    const curve = new THREE.CatmullRomCurve3(points);
    this.wood.add(new THREE.TubeGeometry(curve, Math.max(8, points.length * 6), 0.015, 4, false), null, { color: 0x4a4a2a });
    const leafG = new THREE.PlaneGeometry(0.12, 0.14).translate(0, 0.07, 0);
    const wv = this.w();
    const n = o.leaves ?? Math.round(curve.getLength() * 30);
    const p = new THREE.Vector3();
    for (let k = 0; k < n; k++) {
      curve.getPoint(r(), p);
      p.add(new THREE.Vector3((r() - 0.5) * 0.12, (r() - 0.5) * 0.12, (r() - 0.5) * 0.12));
      this.leaves.add(leafG, M(p.x, p.y, p.z, r() * 6.3, -0.6 + (r() - 0.5), (r() - 0.5), 0.8 + r() * 0.5), {
        color: new THREE.Color().setHSL(0.25 + r() * 0.05, 0.5, 0.2 + r() * 0.1),
        wave: (q) => [wv.x * 0.02, 0.01, wv.z * 0.02, clamp(q.y / 0.14, 0, 1), seed + k, 2.8],
      });
      if (o.flowers !== undefined && r() < 0.15) this.fruit.add(new THREE.SphereGeometry(0.03, 6, 4), M(p.x, p.y, p.z), { color: o.flowers });
    }
    return this;
  }

  /** Merge everything into meshes (call once, after all the plants are in). */
  build(): THREE.Group {
    const g = new THREE.Group();
    const sh = this.shared;
    const leafMat = (tex: THREE.Texture, key: string, flutter: number, rough = 0.7) =>
      waving(new THREE.MeshStandardMaterial({ map: tex, vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide, roughness: rough }), sh, { key, flutter, glow: 0.05, gust: 0.4 });
    const add = (b: Merge, m: THREE.Material, cast = true) => {
      if (b.empty) return;
      const mesh = b.mesh(m, cast, true);
      g.add(mesh);
      this.pickables.push(mesh);
    };
    add(this.wood, waving(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), sh, { key: 'wood', gust: 0.4 }));
    add(this.fronds, leafMat(frondTexture(), 'frond', 0.02, 0.6));
    add(this.leaves, leafMat(leafTexture('broad'), 'leaf', 0.01, 0.55));
    add(this.bananaLeaves, leafMat(leafTexture('banana'), 'banana', 0.015, 0.5));
    add(this.grass, leafMat(leafTexture('grass'), 'grass', 0, 0.85), false);
    add(this.fruit, waving(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }), sh, { key: 'fruit' }));
    return g;
  }
}
