import { M, THREE, noise3, rng } from '../../common';
import { shade } from './fx';

type Kind = 'marigold' | 'cockscomb' | 'cloud' | 'statice' | 'leaf' | 'stem' | 'bucket' | 'basket';

/** Paint every vertex white so instance colours tint it (InstancedMesh multiplies both). */
function white(g: THREE.BufferGeometry, tint?: (p: THREE.Vector3, i: number) => THREE.Color): THREE.BufferGeometry {
  const n = g.attributes.position.count;
  const col = new Float32Array(n * 3);
  const p = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const c = tint ? tint(p.fromBufferAttribute(g.attributes.position as THREE.BufferAttribute, i), i) : new THREE.Color(1, 1, 1);
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

function marigoldGeo(): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(0.075, 1);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const n = Math.sin(v.x * 140) * Math.sin(v.y * 130) * Math.sin(v.z * 150);
    v.multiplyScalar(1 + n * 0.2);
    if (v.y < -0.025) v.y = -0.025;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  // darker in the folds, a little green at the base
  return white(g, (p) => new THREE.Color().setRGB(1, 1, 1).multiplyScalar(0.75 + 0.25 * Math.min(1, (p.length() / 0.075) ** 2)).lerp(new THREE.Color(0.35, 0.45, 0.15), p.y < -0.02 ? 0.6 : 0));
}

function cockscombGeo(): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(0.1, 12, 8);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    v.set(v.x * 1.25, v.y * 0.85, v.z * 0.5);
    if (v.y > 0) {
      v.y += Math.abs(Math.sin(v.x * 55)) * 0.03 + Math.sin(v.z * 120) * 0.008;
      v.z += Math.sin(v.x * 70) * 0.02;
    } else v.y *= 0.6;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return white(g, (p) => new THREE.Color().setScalar(p.y > 0.02 ? 1 : 0.6));
}

function cloudGeo(): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(0.12, 2);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const k = noise3(v.x * 40, v.y * 40, v.z * 40, 5);
    v.multiplyScalar(0.7 + k * 0.6);
    if (v.y < -0.04) v.y = -0.04 - (v.y + 0.04) * 0.3;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  // the tiny white flowers on a haze of fine green stems
  return white(g, (p, i) => (i % 5 === 0 || p.y < -0.03 ? new THREE.Color(0.55, 0.62, 0.45) : new THREE.Color(1, 1, 1)));
}

function staticeGeo(): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(0.055, 0);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  const r = rng(12);
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    v.multiplyScalar(0.8 + r() * 0.5);
    v.y *= 0.7;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return white(g, (_p, i) => (i % 7 === 0 ? new THREE.Color(1.6, 1.6, 1.6) : new THREE.Color(1, 1, 1)));
}

function leafGeo(): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(0.08, 0);
  g.scale(1.3, 0.45, 0.9);
  return white(g);
}

function stemGeo(): THREE.BufferGeometry {
  return white(new THREE.CylinderGeometry(0.5, 0.42, 1, 7, 1, true).translate(0, 0.5, 0));
}

/** A tin bucket: the outside, the rim, the inside down to a floor (unit height 1 at radius ~0.16). */
function bucketGeo(): THREE.BufferGeometry {
  const prof: [number, number][] = [
    [0.0, 0.0],
    [0.12, 0.0],
    [0.125, 0.02],
    [0.155, 0.3],
    [0.165, 0.305],
    [0.165, 0.32],
    [0.153, 0.318],
    [0.143, 0.3],
    [0.115, 0.04],
    [0.0, 0.04],
  ];
  const g = new THREE.LatheGeometry(
    prof.map(([a, b]) => new THREE.Vector2(a, b)),
    16,
  );
  // two pressed rings round the outside
  g.computeVertexNormals();
  return white(g, (p) => new THREE.Color().setScalar(p.y < 0.05 && Math.hypot(p.x, p.z) < 0.13 ? 0.45 : 1));
}

function basketGeo(): THREE.BufferGeometry {
  const prof: [number, number][] = [];
  for (let i = 0; i <= 12; i++) {
    const y = (i / 12) * 0.26;
    prof.push([0.2 + (i / 12) * 0.06 + (i % 2) * 0.008, y]);
  }
  prof.push([0.25, 0.26], [0.23, 0.24], [0.19, 0.03], [0, 0.03]);
  const g = new THREE.LatheGeometry(
    [new THREE.Vector2(0, 0), ...prof.map(([a, b]) => new THREE.Vector2(a, b))],
    18,
  );
  g.computeVertexNormals();
  return white(g, (p) => {
    const a = Math.atan2(p.z, p.x);
    const weave = 0.8 + 0.2 * Math.sign(Math.sin(a * 18 + Math.floor(p.y * 46) * Math.PI));
    return new THREE.Color().setScalar(weave);
  });
}

const GEOS: Record<Kind, () => THREE.BufferGeometry> = {
  marigold: marigoldGeo,
  cockscomb: cockscombGeo,
  cloud: cloudGeo,
  statice: staticeGeo,
  leaf: leafGeo,
  stem: stemGeo,
  bucket: bucketGeo,
  basket: basketGeo,
};

const MARIGOLD = () => new THREE.Color();

/**
 * The flowers, buckets and baskets of the whole scene, each kind one instanced mesh. Builders call `bunch`,
 * `bucketOf`, `heap` and friends; `build` makes the meshes.
 */
export class Flora {
  private items: Record<Kind, { m: THREE.Matrix4; c: THREE.Color }[]> = { marigold: [], cockscomb: [], cloud: [], statice: [], leaf: [], stem: [], bucket: [], basket: [] };
  readonly r = rng(2024);

  add(kind: Kind, m: THREE.Matrix4, c: THREE.Color): void {
    this.items[kind].push({ m, c });
  }

  marigoldColor(): THREE.Color {
    const r = this.r;
    const c = MARIGOLD();
    const k = r();
    if (k < 0.72) c.setHSL(0.075 + r() * 0.025, 0.98, 0.45 + r() * 0.07);
    else if (k < 0.92) c.setHSL(0.11 + r() * 0.02, 0.98, 0.5 + r() * 0.06);
    else c.setHSL(0.04 + r() * 0.02, 0.9, 0.36 + r() * 0.06);
    return c;
  }

  flowerColor(kind: 'marigold' | 'cockscomb' | 'cloud' | 'statice'): THREE.Color {
    const r = this.r;
    if (kind === 'marigold') return this.marigoldColor();
    if (kind === 'cockscomb') return r() < 0.8 ? new THREE.Color().setHSL(0.92 + r() * 0.04, 0.85, 0.32 + r() * 0.1) : new THREE.Color().setHSL(0.97 + r() * 0.02, 0.85, 0.3);
    if (kind === 'cloud') return new THREE.Color().setScalar(0.92 + r() * 0.08);
    return r() < 0.85 ? new THREE.Color().setHSL(0.74 + r() * 0.04, 0.55, 0.42 + r() * 0.12) : new THREE.Color().setHSL(0.15, 0.7, 0.75);
  }

  /**
   * A bunch standing up from `base`: stems leaning along `up`, a dome of heads `rad` across at height `h`.
   */
  bunch(kind: 'marigold' | 'cockscomb' | 'cloud' | 'statice', base: THREE.Vector3, h: number, rad: number, up = new THREE.Vector3(0, 1, 0), heads = 0): void {
    const r = this.r;
    const u = up.clone().normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), u);
    const stemR = rad * 0.45;
    this.add('stem', new THREE.Matrix4().compose(base, q, new THREE.Vector3(stemR, h, stemR)), new THREE.Color(0.22, 0.36, 0.12).multiplyScalar(0.8 + r() * 0.3));
    const top = base.clone().addScaledVector(u, h);
    const size = { marigold: 0.075, cockscomb: 0.1, cloud: 0.12, statice: 0.055 }[kind];
    const n = heads || Math.max(3, Math.round(((rad * rad) / (size * size)) * (kind === 'cloud' ? 0.8 : 1.15)));
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2;
      const d = Math.sqrt(r()) * rad;
      const local = new THREE.Vector3(Math.cos(a) * d, Math.sqrt(Math.max(0, 1 - (d / (rad + 1e-3)) ** 2)) * rad * 0.45 - rad * 0.1, Math.sin(a) * d).applyQuaternion(q);
      const p = top.clone().add(local);
      const s = kind === 'cockscomb' ? 0.7 + r() * 0.5 : 0.8 + r() * 0.35;
      this.add(kind, M(p.x, p.y, p.z, r() * 6.28, (r() - 0.5) * 0.6, (r() - 0.5) * 0.6, s), this.flowerColor(kind));
    }
    if (kind !== 'cloud')
      for (let i = 0; i < Math.max(2, n / 4); i++) {
        const a = r() * Math.PI * 2;
        const p = top.clone().addScaledVector(u, -rad * 0.35).add(new THREE.Vector3(Math.cos(a) * rad * 0.9, 0, Math.sin(a) * rad * 0.9));
        this.add('leaf', M(p.x, p.y, p.z, a, (r() - 0.5) * 0.8, (r() - 0.5) * 0.8, 0.8 + r() * 0.5), new THREE.Color(0.16, 0.3, 0.1).multiplyScalar(0.8 + r() * 0.4));
      }
  }

  /** A bunch lying on its side (stems toward `-dir`), as stacked on a truck or a counter. */
  lying(kind: 'marigold' | 'cockscomb' | 'cloud' | 'statice', p: THREE.Vector3, dir: THREE.Vector3, len = 0.5, rad = 0.17): void {
    const d = dir.clone().normalize();
    this.bunch(kind, p.clone().addScaledVector(d, -len), len, rad, d);
  }

  /** A tin bucket with a bunch in it. */
  bucketOf(kind: 'marigold' | 'cockscomb' | 'cloud' | 'statice', base: THREE.Vector3, s = 1, h = 0.55): void {
    const r = this.r;
    const tint = new THREE.Color().setScalar(0.78 + r() * 0.3);
    if (r() < 0.25) tint.setRGB(0.55, 0.65, 0.85);
    this.add('bucket', M(base.x, base.y, base.z, r() * 6, 0, 0, s), tint);
    const lean = new THREE.Vector3((r() - 0.5) * 0.25, 1, (r() - 0.5) * 0.25);
    this.bunch(kind, base.clone().add(new THREE.Vector3(0, 0.05 * s, 0)), h * s, 0.19 * s * (kind === 'cloud' ? 1.25 : 1), lean);
  }

  basket(base: THREE.Vector3, s = 1, ry = 0, color = new THREE.Color(0.78, 0.6, 0.38)): void {
    this.add('basket', M(base.x, base.y, base.z, ry, 0, 0, s), color);
  }

  /**
   * A heap of marigold heads (as on a truck bed or a floor tarp): a mound of heads, packed, with a few leaves.
   * Centre on the floor, radii in plan, height.
   */
  heap(c: THREE.Vector3, rx: number, rz: number, h: number, ry = 0, kind: 'marigold' | 'cockscomb' = 'marigold', density = 1): void {
    const r = this.r;
    const cos = Math.cos(ry);
    const sin = Math.sin(ry);
    const n = Math.round(((rx * rz) / 0.0045) * density);
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2;
      const d = Math.sqrt(r());
      const lx = Math.cos(a) * d * rx;
      const lz = Math.sin(a) * d * rz;
      const top = h * Math.sqrt(Math.max(0, 1 - d * d)) * (0.85 + r() * 0.2);
      const y = top * (0.55 + 0.45 * Math.sqrt(r()));
      const p = new THREE.Vector3(c.x + lx * cos + lz * sin, c.y + y, c.z - lx * sin + lz * cos);
      this.add(kind, M(p.x, p.y, p.z, r() * 6.28, (r() - 0.5) * 1.2, (r() - 0.5) * 1.2, 0.9 + r() * 0.35), this.flowerColor(kind));
      if (r() < 0.12) this.add('leaf', M(p.x, p.y - 0.02, p.z, r() * 6.28, (r() - 0.5), (r() - 0.5), 1), new THREE.Color(0.15, 0.28, 0.09));
    }
  }

  get counts(): Record<Kind, number> {
    return Object.fromEntries(Object.entries(this.items).map(([k, v]) => [k, v.length])) as Record<Kind, number>;
  }

  build(): THREE.InstancedMesh[] {
    const out: THREE.InstancedMesh[] = [];
    const petals = shade(new THREE.MeshStandardMaterial({ roughness: 0.82, vertexColors: true }), { translucent: 0.09, key: 'petals' });
    const metal = shade(new THREE.MeshStandardMaterial({ color: 0xb9bec2, roughness: 0.42, metalness: 0.85, vertexColors: true, side: THREE.DoubleSide }), { key: 'tin' });
    const wicker = shade(new THREE.MeshStandardMaterial({ roughness: 0.9, vertexColors: true, side: THREE.DoubleSide }), { key: 'wicker' });
    const green = shade(new THREE.MeshStandardMaterial({ roughness: 0.85, vertexColors: true, side: THREE.DoubleSide }), { translucent: 0.05, key: 'green' });
    for (const kind of Object.keys(this.items) as Kind[]) {
      const list = this.items[kind];
      if (!list.length) continue;
      const mat = kind === 'bucket' ? metal : kind === 'basket' ? wicker : kind === 'stem' || kind === 'leaf' ? green : petals;
      const mesh = new THREE.InstancedMesh(GEOS[kind](), mat, list.length);
      list.forEach((it, i) => {
        mesh.setMatrixAt(i, it.m);
        mesh.setColorAt(i, it.c);
      });
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      mesh.name = kind;
      out.push(mesh);
    }
    return out;
  }
}
