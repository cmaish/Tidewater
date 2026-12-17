import * as THREE from 'three';
import { fbm2, noise2, noise3, smooth } from '../../../animas/src/kit';
import { rng } from '../../../animas/src/textures';
import { sandTexture } from './paint';

/**
 * The ground of an island and its sea bed: one heightfield painted by height and slope (sea-bed sand and
 * seagrass, wet sand that shines at the water's edge, a wrack line of weed, dry sand, then grass and earth, rock
 * where it is steep), plus volcanic and coral rocks and coral heads for the reefs.
 */

export interface Isle {
  /** Centre and radii of an island's footprint (an ellipse, turned by `rot`). */
  x: number;
  z: number;
  rx: number;
  rz?: number;
  rot?: number;
  /** Height of its top above the sea bed. */
  h: number;
  /** 0: a smooth dome; 1: a flat-topped mesa with a beach round it. */
  plateau?: number;
}

/**
 * A quick height function: islands rising from a sea bed at `floor`, with a little noise. Combine it with your
 * own shapes (Math.max with a quay, minus a channel) as the scene needs.
 */
export function islandHeight(o: { floor: number; isles: Isle[]; noise?: number; seed?: number }): (x: number, z: number) => number {
  const amp = o.noise ?? 0.25;
  const seed = o.seed ?? 3;
  return (x, z) => {
    let land = 0;
    for (const i of o.isles) {
      const c = Math.cos(i.rot ?? 0);
      const s = Math.sin(i.rot ?? 0);
      const dx = x - i.x;
      const dz = z - i.z;
      const u = (dx * c + dz * s) / i.rx;
      const v = (-dx * s + dz * c) / (i.rz ?? i.rx);
      const wob = fbm2(x * 0.35, z * 0.35, 3, seed) * 0.35;
      const d = Math.sqrt(u * u + v * v) + wob;
      const p = i.plateau ?? 0.3;
      const dome = 1 - smooth(0, 1, d);
      const mesa = 1 - smooth(0.55, 1.05, d);
      land = Math.max(land, i.h * (dome * (1 - p) + mesa * p));
    }
    return o.floor + land + fbm2(x * 0.6, z * 0.6, 4, seed + 11) * amp;
  };
}

export interface GroundOptions {
  /** Height of the ground (land and sea bed) at x, z. */
  h: (x: number, z: number) => number;
  seaY: number;
  /** Half the block's width (default 10) and the grid's resolution (default 160 × 160). */
  half?: number;
  seg?: number;
  sand?: THREE.ColorRepresentation;
  grass?: THREE.ColorRepresentation;
  soil?: THREE.ColorRepresentation;
  rock?: THREE.ColorRepresentation;
  /** Height above the sea where grass begins (default 1.2; Infinity for a bare sand cay). */
  grassFrom?: number;
  /** Extra grass/earth mask 0…1 (paths are earth, clearings are grass). */
  grassMask?: (x: number, z: number) => number;
  /** Slope (rise over run) above which rock shows through (default 1.1). */
  rockSlope?: number;
  /** Seagrass meadows on the sea bed (0 none … 1 lots). */
  seagrass?: number;
}

/** The island's ground: a heightfield over the whole block, painted per vertex, with wet sand that shines. */
export function buildGround(o: GroundOptions): THREE.Mesh {
  const half = o.half ?? 10;
  const seg = o.seg ?? 160;
  const g = new THREE.PlaneGeometry(half * 2, half * 2, seg, seg);
  g.rotateX(-Math.PI / 2);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const n = pos.count;
  const col = new Float32Array(n * 3);
  const wet = new Float32Array(n);
  const uv = new Float32Array(n * 2);
  const sand = new THREE.Color(o.sand ?? 0xe8d6aa);
  const grass = new THREE.Color(o.grass ?? 0x5c7a34);
  const soil = new THREE.Color(o.soil ?? 0x7a5c3c);
  const rock = new THREE.Color(o.rock ?? 0x6c645a);
  const weed = new THREE.Color(0x4a4026);
  const seagrassC = new THREE.Color(0x3c5a2a);
  const grassFrom = o.grassFrom ?? 1.2;
  const rockSlope = o.rockSlope ?? 1.1;
  const sg = o.seagrass ?? 0.4;
  const c = new THREE.Color();
  const e = (half * 2) / seg;
  for (let i = 0; i < n; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = o.h(x, z);
    pos.setY(i, y);
    const sx = (o.h(x + e, z) - o.h(x - e, z)) / (2 * e);
    const sz = (o.h(x, z + e) - o.h(x, z - e)) / (2 * e);
    const slope = Math.hypot(sx, sz);
    const a = y - o.seaY;
    const nz = noise2(x * 1.3, z * 1.3, 5);
    const nf = fbm2(x * 0.5, z * 0.5, 3, 9);
    // dry sand, with drifts of paler and warmer sand
    c.copy(sand).multiplyScalar(0.92 + nf * 0.25 + (nz - 0.5) * 0.08);
    let w = 0;
    if (a < 0) {
      // the sea bed: sand going a little grey-green with depth, and meadows of seagrass
      c.lerp(new THREE.Color(0xb8b498), smooth(0, 2.5, -a) * 0.5);
      const meadow = smooth(0.55, 0.7, noise2(x * 0.45, z * 0.45, 21)) * smooth(0.25, 0.6, -a) * sg;
      c.lerp(seagrassC, meadow);
      w = 1;
    } else {
      // wet sand at the water's edge (the wash reaches higher here and there), then the wrack line of weed
      const reach = 0.14 + nz * 0.1;
      w = 1 - smooth(reach * 0.6, reach, a);
      c.multiplyScalar(1 - w * 0.32);
      const wrack = Math.exp(-Math.pow((a - reach - 0.12) / 0.045, 2)) * smooth(0.45, 0.75, noise2(x * 2.4, z * 2.4, 33));
      c.lerp(weed, wrack * 0.55);
      // grass and earth higher up
      const gm = smooth(grassFrom, grassFrom + 0.5, a + nf * 0.6) * (o.grassMask ? o.grassMask(x, z) : 1);
      if (gm > 0) {
        // grass in patches of different greens, sun-scorched here and there, bare earth showing through
        const ground = c.clone().copy(grass).offsetHSL((noise2(x * 0.6, z * 0.6, 43) - 0.5) * 0.06, 0, 0);
        ground.lerp(new THREE.Color(0x8a8a40), smooth(0.55, 0.8, noise2(x * 0.35, z * 0.35, 47)) * 0.6);
        ground.lerp(soil, smooth(0.5, 0.75, noise2(x * 0.8, z * 0.8, 41)) * 0.8);
        ground.multiplyScalar(0.75 + nf * 0.4 + (nz - 0.5) * 0.25);
        c.lerp(ground, gm);
      }
    }
    // rock where it's steep
    const rk = smooth(rockSlope, rockSlope * 1.6, slope + (nz - 0.5) * 0.4);
    if (rk > 0) c.lerp(rock.clone().multiplyScalar(0.85 + nz * 0.3), rk);
    col[i * 3] = c.r;
    col[i * 3 + 1] = c.g;
    col[i * 3 + 2] = c.b;
    wet[i] = w;
    uv[i * 2] = x * 0.32;
    uv[i * 2 + 1] = z * 0.32;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aWet', new THREE.BufferAttribute(wet, 1));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.computeVertexNormals();
  const tex = sandTexture();
  const mat = new THREE.MeshStandardMaterial({ map: tex.map, normalMap: tex.normal, normalScale: new THREE.Vector2(0.6, 0.6), vertexColors: true, roughness: 0.95 });
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aWet;\nvarying float vWet;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWet = aWet;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vWet;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor *= 1.0 - clamp(vWet, 0.0, 1.0) * 0.72;');
  };
  mat.customProgramCacheKey = () => 'rumbline-ground';
  const mesh = new THREE.Mesh(g, mat);
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  return mesh;
}

export type RockKind = 'volcanic' | 'coral' | 'granite';

export interface RockSpec {
  x: number;
  y: number;
  z: number;
  /** Size, and squash (sy < 1 flattens). */
  r: number;
  sy?: number;
  ry?: number;
  kind?: RockKind;
  seed?: number;
}

const ROCK_COLOURS: Record<RockKind, number> = { volcanic: 0x3e3934, coral: 0xbcb29a, granite: 0x8a8278 };

/**
 * Rocks, merged into one mesh: dark porous volcanic stone, pale pitted coral rock, or weathered granite. Below
 * `seaY + 0.2` they darken and go green with weed and barnacles, as rocks do at the tide line.
 */
export function buildRocks(list: RockSpec[], seaY = 0): THREE.Mesh {
  const parts: THREE.BufferGeometry[] = [];
  const c = new THREE.Color();
  const p = new THREE.Vector3();
  list.forEach((s, k) => {
    const kind = s.kind ?? 'volcanic';
    const seed = s.seed ?? k * 7 + 3;
    const g = rockGeometryFor(kind, s.r, seed);
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(s.x, s.y, s.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, s.ry ?? seed * 1.3, 0)), new THREE.Vector3(1, s.sy ?? 0.75, 1)));
    const pos = g.attributes.position as THREE.BufferAttribute;
    const cols = new Float32Array(pos.count * 3);
    const base = new THREE.Color(ROCK_COLOURS[kind]);
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i);
      const nn = noise3(p.x * 3.1, p.y * 3.1, p.z * 3.1, seed);
      c.copy(base).multiplyScalar(0.78 + nn * 0.45);
      const tide = 1 - smooth(seaY - 0.1, seaY + 0.25, p.y);
      if (tide > 0) c.lerp(new THREE.Color(0x2c3a24), tide * 0.55);
      if (kind === 'coral' && nn > 0.62) c.multiplyScalar(0.7);
      cols[i * 3] = c.r;
      cols[i * 3 + 1] = c.g;
      cols[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    parts.push(g);
  });
  const geo = mergeAll(parts);
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, flatShading: false }));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function rockGeometryFor(kind: RockKind, r: number, seed: number): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(r, kind === 'granite' ? 2 : 3);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const p = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    const n = p.clone().normalize();
    let d = 0;
    let amp = kind === 'granite' ? 0.22 : 0.32;
    let f = 1.2;
    for (let o = 0; o < 4; o++) {
      d += (noise3(n.x * f + seed, n.y * f, n.z * f, seed) - 0.5) * amp;
      amp *= 0.5;
      f *= 2.2;
    }
    // volcanic: vesicles; coral rock: pits; granite: rounded
    if (kind === 'volcanic') d -= Math.pow(noise3(n.x * 9, n.y * 9, n.z * 9, seed + 5), 6) * 0.25;
    if (kind === 'coral') d -= Math.pow(noise3(n.x * 6, n.y * 6, n.z * 6, seed + 9), 4) * 0.2;
    p.copy(n).multiplyScalar(r * (1 + d));
    if (p.y < 0) p.y *= 0.5;
    pos.setXYZ(i, p.x, p.y, p.z);
  }
  const ng = g.index ? g.toNonIndexed() : g.clone();
  ng.deleteAttribute('uv');
  ng.computeVertexNormals();
  return ng;
}

export type CoralKind = 'brain' | 'branch' | 'fan' | 'table' | 'tube';

export interface CoralSpec {
  x: number;
  y: number;
  z: number;
  s?: number;
  ry?: number;
  kind: CoralKind;
  color?: THREE.ColorRepresentation;
}

const CORAL_COLOURS = [0xe87a8a, 0xb46ac8, 0xf0a040, 0xd8c040, 0x9ad060, 0xe85a3a, 0xf0b8a8];

/** Coral heads for a reef, merged into one mesh: brain, staghorn, sea fans, table and tube corals. */
export function buildCoral(list: CoralSpec[], seed = 77): THREE.Mesh {
  const r = rng(seed);
  const parts: THREE.BufferGeometry[] = [];
  const push = (g: THREE.BufferGeometry, m: THREE.Matrix4, color: THREE.Color, shade?: (p: THREE.Vector3) => number) => {
    let geo = g.index ? g.toNonIndexed() : g.clone();
    for (const k of Object.keys(geo.attributes)) if (k !== 'position' && k !== 'normal') geo.deleteAttribute(k);
    if (!geo.attributes.normal) geo.computeVertexNormals();
    geo.applyMatrix4(m);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const cols = new Float32Array(pos.count * 3);
    const p = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i);
      const k = shade ? shade(p) : 1;
      cols[i * 3] = color.r * k;
      cols[i * 3 + 1] = color.g * k;
      cols[i * 3 + 2] = color.b * k;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    parts.push(geo);
    geo = null as unknown as THREE.BufferGeometry;
  };
  for (const s of list) {
    const sc = s.s ?? 1;
    const color = new THREE.Color(s.color ?? CORAL_COLOURS[Math.floor(r() * CORAL_COLOURS.length)]);
    const base = new THREE.Matrix4().compose(new THREE.Vector3(s.x, s.y, s.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, s.ry ?? r() * 6.28, 0)), new THREE.Vector3(sc, sc, sc));
    if (s.kind === 'brain') {
      const g = new THREE.SphereGeometry(0.35, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55);
      g.scale(1, 0.7, 1);
      push(g, base, color, (p) => 0.75 + 0.35 * Math.abs(Math.sin(p.x * 40 + Math.sin(p.z * 30) * 2)));
    } else if (s.kind === 'branch') {
      // staghorn: forking tapered branches
      const grow = (from: THREE.Vector3, dir: THREE.Vector3, len: number, rad: number, depth: number) => {
        const to = from.clone().addScaledVector(dir, len);
        const g = new THREE.CylinderGeometry(rad * 0.7, rad, len, 5, 1);
        g.translate(0, len / 2, 0);
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
        push(g, base.clone().multiply(new THREE.Matrix4().compose(from, q, new THREE.Vector3(1, 1, 1))), color, (p) => 0.8 + (p.y - s.y) * 0.6);
        if (depth > 0)
          for (let k = 0; k < 2; k++) {
            const d2 = dir.clone().add(new THREE.Vector3((r() - 0.5) * 1.2, 0.4, (r() - 0.5) * 1.2)).normalize();
            grow(to, d2, len * 0.75, rad * 0.7, depth - 1);
          }
      };
      for (let k = 0; k < 3; k++) grow(new THREE.Vector3(0, 0, 0), new THREE.Vector3((r() - 0.5) * 0.8, 1, (r() - 0.5) * 0.8).normalize(), 0.22, 0.035, 2);
    } else if (s.kind === 'fan') {
      const g = new THREE.CircleGeometry(0.4, 14, 0, Math.PI);
      push(g, base.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.02, 0)), color, (p) => 0.7 + 0.3 * Math.abs(Math.sin(p.x * 60) * Math.sin(p.y * 60)));
    } else if (s.kind === 'table') {
      push(new THREE.CylinderGeometry(0.05, 0.08, 0.25, 6).translate(0, 0.125, 0), base, color.clone().multiplyScalar(0.7));
      const g = new THREE.CylinderGeometry(0.42, 0.36, 0.05, 16).translate(0, 0.27, 0);
      push(g, base, color, (p) => 0.8 + 0.25 * noise2(p.x * 20, p.z * 20, 3));
    } else {
      for (let k = 0; k < 6; k++) {
        const h = 0.15 + r() * 0.3;
        const g = new THREE.CylinderGeometry(0.035, 0.045, h, 7, 1, true).translate((r() - 0.5) * 0.2, h / 2, (r() - 0.5) * 0.2);
        push(g, base, color, (p) => 0.7 + (p.y - s.y) * 1.2);
      }
    }
  }
  const mesh = new THREE.Mesh(mergeAll(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide }));
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  return mesh;
}

/** Merge geometries that all carry position, normal and colour. */
export function mergeAll(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let count = 0;
  for (const p of parts) count += p.attributes.position.count;
  const P = new Float32Array(count * 3);
  const N = new Float32Array(count * 3);
  const C = new Float32Array(count * 3);
  let o = 0;
  for (const p of parts) {
    P.set(p.attributes.position.array as Float32Array, o * 3);
    N.set(p.attributes.normal.array as Float32Array, o * 3);
    if (p.attributes.color) C.set(p.attributes.color.array as Float32Array, o * 3);
    else C.fill(1, o * 3, (o + p.attributes.position.count) * 3);
    o += p.attributes.position.count;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  g.setAttribute('color', new THREE.BufferAttribute(C, 3));
  g.computeBoundingSphere();
  return g;
}
