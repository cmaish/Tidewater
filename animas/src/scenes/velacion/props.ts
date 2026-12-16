import { THREE, Batch, Flames, M, lathe, makeTranslucent, rng, tubeAlong, type Materials, type SharedUniforms } from '../../common';
import { ground } from './terrain';

/**
 * The cemetery's small things, each kind gathered into one batch (one draw): stone, paint, wood, iron, wax,
 * glass, crockery, cloth, gilt, lettering, flowers, petals and flames; and the helpers that place them.
 */
export class Props {
  readonly carved = new Batch();
  readonly paint = new Batch();
  readonly wood = new Batch();
  readonly iron = new Batch();
  readonly wax = new Batch();
  readonly jars = new Batch();
  readonly ceramic = new Batch();
  readonly glass = new Batch();
  readonly cloth = new Batch();
  readonly gold = new Batch();
  readonly letters = new Batch();
  readonly photos = new Batch();
  readonly cocks = new Batch();
  readonly tiles = new Batch();
  readonly glow = new Batch();
  readonly wire = new Batch();
  readonly blankets = new Batch();
  readonly bark = new Batch();
  readonly flames: Flames;
  readonly flowers = new Blooms();
  readonly petals = new Petals();
  /** Papel picado strings, hung at the end. */
  readonly papel: [THREE.Vector3, THREE.Vector3, number][] = [];
  /** Where incense burns (smoke rises from these). */
  readonly copal: THREE.Vector3[] = [];
  readonly r = rng(1102);

  constructor(
    readonly shared: SharedUniforms,
    /** The ground's batch: grave mounds are earth too. */
    readonly terrainSoil: Batch,
    /** Where epitaph i sits in the lettering atlas. */
    readonly atlasRect: (i: number) => [number, number, number, number],
  ) {
    this.flames = new Flames(shared);
  }

  /** A candle standing on the ground (or on y if given): wax, wick and flame. Returns the flame's position. */
  candle(x: number, z: number, h = 0.18, rad = 0.028, y?: number, color: THREE.ColorRepresentation = 0xf4ead6): THREE.Vector3 {
    const by = y ?? ground(x, z) - 0.01;
    const lean = (this.r() - 0.5) * 0.08;
    this.wax.add(new THREE.CylinderGeometry(rad * 0.95, rad, h, 8).translate(0, h / 2, 0), M(x, by, z, 0, lean, 0), { color });
    // a drip of wax pooled round the foot
    this.wax.add(new THREE.CylinderGeometry(rad * 1.6, rad * 1.9, 0.012, 8), M(x, by + 0.004, z), { color });
    const top = new THREE.Vector3(x, by + h * Math.cos(lean) + 0.004, z - Math.sin(lean) * h);
    this.iron.add(new THREE.CylinderGeometry(0.002, 0.002, 0.02, 3), M(top.x, top.y + 0.006, top.z));
    this.flames.add(top.clone().setY(top.y + 0.004), 0.75 + this.r() * 0.35);
    return top;
  }

  /** A candle in a coloured glass jar (veladora). */
  veladora(x: number, z: number, y?: number): THREE.Vector3 {
    const cols = [0xd0202a, 0x7a2aa0, 0x2a8a3a, 0xe0a020, 0xe8e0d0, 0x1a6ad0, 0xe04a8a];
    const by = y ?? ground(x, z) - 0.005;
    this.jars.add(new THREE.CylinderGeometry(0.042, 0.04, 0.15, 10), M(x, by + 0.075, z), { color: cols[Math.floor(this.r() * cols.length)] });
    const p = new THREE.Vector3(x, by + 0.14, z);
    this.flames.add(p, 0.5);
    return p;
  }

  /** A bunch of marigolds (cempasúchil) in a tin or clay vase. */
  vase(x: number, z: number, y?: number, n = 7, tin = this.r() < 0.5): void {
    const by = y ?? ground(x, z) - 0.01;
    const h = tin ? 0.15 : 0.18;
    if (tin) this.iron.add(new THREE.CylinderGeometry(0.05, 0.05, h, 10).translate(0, h / 2, 0), M(x, by, z), { color: 0x9a9a92 });
    else this.ceramic.add(lathe([[0, 0], [0.05, 0], [0.07, 0.08], [0.045, 0.16], [0.055, 0.18], [0, 0.18]], 10), M(x, by, z), { color: 0xa0522d });
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + this.r();
      const rr = k === 0 ? 0 : 0.045 + this.r() * 0.03;
      this.flowers.add(new THREE.Vector3(x + Math.cos(a) * rr, by + h + 0.07 + this.r() * 0.08 + (k === 0 ? 0.06 : 0), z + Math.sin(a) * rr), 0.8);
      this.wood.add(new THREE.CylinderGeometry(0.004, 0.004, 0.14, 3), M(x + Math.cos(a) * rr * 0.6, by + h + 0.02, z + Math.sin(a) * rr * 0.6), { color: 0x3a5a22 });
    }
  }

  /** Magenta cockscomb (mano de león): velvety crests in a pot. */
  cockscomb(x: number, z: number, y?: number, n = 4): void {
    const by = y ?? ground(x, z) - 0.01;
    this.ceramic.add(lathe([[0, 0], [0.06, 0], [0.075, 0.12], [0.08, 0.14], [0, 0.14]], 10), M(x, by, z), { color: 0x8a4a2a });
    const crest = new THREE.IcosahedronGeometry(0.06, 1);
    const pos = crest.attributes.position as THREE.BufferAttribute;
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const f = 1 + Math.sin(v.x * 90) * Math.sin(v.y * 70 + v.z * 40) * 0.25;
      pos.setXYZ(i, v.x * f, v.y * f * 0.9, v.z * f * 0.55);
    }
    crest.computeVertexNormals();
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + this.r();
      const rr = 0.03 + this.r() * 0.03;
      const c = new THREE.Color().setHSL(0.92 + this.r() * 0.05, 0.85, 0.3 + this.r() * 0.1);
      this.cocks.add(crest, M(x + Math.cos(a) * rr, by + 0.22 + this.r() * 0.08, z + Math.sin(a) * rr, a, (this.r() - 0.5) * 0.5, (this.r() - 0.5) * 0.5, 0.9 + this.r() * 0.5), { color: c });
      this.wood.add(new THREE.CylinderGeometry(0.006, 0.006, 0.12, 3), M(x + Math.cos(a) * rr * 0.6, by + 0.15, z + Math.sin(a) * rr * 0.6), { color: 0x3a5a22 });
    }
  }

  /** A framed photograph leaning back against something at (x, z), facing yaw ry. */
  photo(x: number, y: number, z: number, ry: number, k: number, s = 1): void {
    const lean = -0.22;
    this.gold.add(new THREE.BoxGeometry(0.16 * s, 0.2 * s, 0.014).translate(0, 0.1 * s, 0), M(x, y, z, ry, lean));
    const g = new THREE.PlaneGeometry(0.115 * s, 0.15 * s);
    const uv = g.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setX(i, (k % 4) / 4 + uv.getX(i) / 4);
    g.translate(0, 0.1 * s, 0.0075);
    this.photos.add(g, M(x, y, z, ry, lean));
  }

  /** A plate of offerings: sweet bread with its bones of dough, fruit, a cup of chocolate. */
  offering(x: number, y: number, z: number, ry: number): void {
    const r = this.r;
    const P = (lx: number, lz: number) => new THREE.Vector3(x + lx * Math.cos(ry) + lz * Math.sin(ry), y, z - lx * Math.sin(ry) + lz * Math.cos(ry));
    const plate = P(0, 0);
    this.ceramic.add(lathe([[0, 0], [0.08, 0], [0.11, 0.018], [0.105, 0.02], [0, 0.012]], 16), M(plate.x, y, plate.z), { color: r() < 0.5 ? 0xe8e0d0 : 0xb0603a });
    // the bread: a glazed dome, a knob on top, crossed bones of dough
    const b = P(-0.02, 0);
    this.ceramic.add(new THREE.SphereGeometry(0.06, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), M(b.x, y + 0.012, b.z, 0, 0, 0, 1, 0.65, 1), { color: 0xb8742e });
    this.ceramic.add(new THREE.SphereGeometry(0.016, 8, 6), M(b.x, y + 0.05, b.z), { color: 0xa0602a });
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + 0.4;
      this.ceramic.add(new THREE.CapsuleGeometry(0.008, 0.05, 2, 5).rotateZ(Math.PI / 2), M(b.x + Math.cos(a) * 0.03, y + 0.036, b.z + Math.sin(a) * 0.03, -a, 0, 0.55), { color: 0xa86a2c });
    }
    // fruit
    for (let k = 0; k < 3; k++) {
      const f = P(0.08 + (k % 2) * 0.03, -0.05 + k * 0.045);
      this.ceramic.add(new THREE.SphereGeometry(0.026, 10, 8), M(f.x, y + 0.03, f.z), { color: [0xe07a10, 0xc8a020, 0xb02018][k] });
    }
    const cup = P(-0.02, 0.15);
    this.ceramic.add(lathe([[0, 0], [0.025, 0], [0.035, 0.06], [0.032, 0.062], [0, 0.05]], 10), M(cup.x, y, cup.z), { color: 0xa0522d });
    this.ceramic.add(new THREE.CircleGeometry(0.03, 10).rotateX(-Math.PI / 2), M(cup.x, y + 0.052, cup.z), { color: 0x3a1a0c });
  }

  /** A bottle (of something strong) with a paper label. */
  bottle(x: number, z: number, y?: number, kind = Math.floor(this.r() * 3)): void {
    const by = y ?? ground(x, z) - 0.005;
    const col = [0x2a4a22, 0x5a3010, 0xc8d0c8][kind];
    this.glass.add(lathe([[0, 0], [0.032, 0], [0.033, 0.15], [0.014, 0.2], [0.012, 0.26], [0.014, 0.27], [0, 0.27]], 10), M(x, by, z), { color: col });
    this.ceramic.add(new THREE.CylinderGeometry(0.0335, 0.0335, 0.06, 10, 1, true), M(x, by + 0.08, z), { color: [0xe8dcc0, 0xd8b050, 0xc03028][kind] });
  }

  /** A sugar skull: white sugar, coloured icing round the eyes and over the brow, a foil spot on the forehead. */
  skull(x: number, y: number, z: number, ry: number, s = 1): void {
    const c = [0xff2e88, 0x2ec4d0, 0xffd200, 0x8e44ff, 0x2ecc71][Math.floor(this.r() * 5)];
    const m = (lx: number, ly: number, lz: number) => new THREE.Vector3(lx, ly, lz).multiplyScalar(s).applyAxisAngle(new THREE.Vector3(0, 1, 0), ry).add(new THREE.Vector3(x, y, z));
    const head = m(0, 0.045, 0);
    this.ceramic.add(new THREE.SphereGeometry(0.05 * s, 12, 10), M(head.x, head.y, head.z, ry, 0, 0, 1, 0.92, 1.05), { color: 0xf4efe6 });
    const jaw = m(0, 0.012, 0.02);
    this.ceramic.add(new THREE.BoxGeometry(0.06 * s, 0.03 * s, 0.05 * s), M(jaw.x, jaw.y, jaw.z, ry), { color: 0xf4efe6 });
    for (const sx of [-1, 1]) {
      const e = m(sx * 0.02, 0.05, 0.045);
      this.ceramic.add(new THREE.SphereGeometry(0.014 * s, 8, 6), M(e.x, e.y, e.z), { color: 0x1a8a9a });
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2;
        const d = m(sx * 0.02 + Math.cos(a) * 0.02, 0.05 + Math.sin(a) * 0.02, 0.042);
        this.ceramic.add(new THREE.SphereGeometry(0.005 * s, 5, 4), M(d.x, d.y, d.z), { color: c });
      }
    }
    const brow = m(0, 0.085, 0.032);
    this.ceramic.add(new THREE.SphereGeometry(0.009 * s, 6, 4), M(brow.x, brow.y, brow.z), { color: 0xd8b040 });
  }

  /** An arch of marigolds on bent canes over (x, y, z), across the x axis rotated by ry. */
  arch(x: number, y: number, z: number, ry: number, w = 1.0, h = 1.1): void {
    const pts: THREE.Vector3[] = [];
    const n = 18;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI;
      const lx = -Math.cos(a) * w / 2;
      const ly = Math.sin(a) * h;
      pts.push(new THREE.Vector3(x + lx * Math.cos(ry), y + ly, z - lx * Math.sin(ry)));
    }
    this.wood.add(tubeAlong(pts, 0.011, 4), null, { color: 0x6a5a3a });
    const curve = new THREE.CatmullRomCurve3(pts);
    const len = curve.getLength();
    const m = Math.floor(len / 0.06);
    for (let i = 0; i <= m; i++) {
      const p = curve.getPoint(Math.min(1, i / m));
      const s = 0.75 + this.r() * 0.2;
      this.flowers.add(p.clone().add(new THREE.Vector3((this.r() - 0.5) * 0.03, (this.r() - 0.5) * 0.03, (this.r() - 0.5) * 0.04)), s);
      if (i % 5 === 2) this.flowers.add(p.clone().add(new THREE.Vector3(0, 0, 0.05)), 0.6, 0.012);
    }
  }

  /** A clay incense burner with a heap of glowing copal; smoke rises from it. */
  burner(x: number, z: number, y?: number): void {
    const by = y ?? ground(x, z) - 0.01;
    this.ceramic.add(lathe([[0, 0], [0.04, 0], [0.03, 0.05], [0.05, 0.07], [0.08, 0.12], [0.075, 0.125], [0, 0.1]], 12), M(x, by, z), { color: 0x9a5a34 });
    this.glow.add(new THREE.SphereGeometry(0.05, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), M(x, by + 0.105, z, 0, 0, 0, 1, 0.4, 1), { color: 0xff6a20 });
    this.copal.push(new THREE.Vector3(x, by + 0.15, z));
  }

  /** A string of papel picado between two canes. */
  canes(a: THREE.Vector3, b: THREE.Vector3, h = 1.15, sag = 0.12): void {
    for (const p of [a, b]) this.wood.add(new THREE.CylinderGeometry(0.012, 0.014, h + 0.1, 5).translate(0, (h + 0.1) / 2 - 0.1, 0), M(p.x, p.y, p.z), { color: 0x7a6a48 });
    this.papel.push([a.clone().setY(a.y + h - 0.02), b.clone().setY(b.y + h - 0.02), sag]);
  }

  /** Every batch into meshes, with the materials it wants. */
  meshes(mats: Materials, atlas: THREE.Texture, photoMap: THREE.Texture, blanketMap: THREE.Texture): THREE.Object3D[] {
    const out: THREE.Object3D[] = [];
    const stone = mats.plain(0xffffff, 0.86);
    const paint = mats.surface('plaster', 0x7c7a76, { roughness: 1, normalScale: 0.5 });
    const wood = mats.surface('planks', 0x8a8a8a, { roughness: 0.85 });
    const wax = mats.plain(0xffffff, 0.45, 0, { emissive: 0x401a04, emissiveIntensity: 1 });
    makeTranslucent(wax, 0.12);
    const cock = mats.plain(0xffffff, 0.95);
    makeTranslucent(cock, 0.05);
    // blended rather than cut out: thin letters, shrunk to a few pixels, would otherwise vanish in the mipmaps
    const letters = new THREE.MeshStandardMaterial({ map: atlas, transparent: true, alphaTest: 0.02, depthWrite: false, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const photo = new THREE.MeshStandardMaterial({ map: photoMap, roughness: 0.3, polygonOffset: true, polygonOffsetFactor: -1 });
    const blanket = new THREE.MeshStandardMaterial({ map: blanketMap, roughness: 0.95, vertexColors: true, side: THREE.DoubleSide });
    const jarMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.15, emissive: 0xffffff, emissiveIntensity: 0 });
    jarMat.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += vColor.rgb * 1.5;');
    };
    jarMat.customProgramCacheKey = () => 'velacion-jar';
    // lamp glass and embers: each glows in its own vertex colour
    const glowMat = new THREE.MeshStandardMaterial({ color: 0x000000, vertexColors: true, roughness: 0.5 });
    glowMat.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += vColor.rgb * 4.0;');
    };
    glowMat.customProgramCacheKey = () => 'velacion-glow';
    const list: [Batch, THREE.Material, boolean, boolean, string?][] = [
      [this.carved, stone, true, true],
      [this.paint, paint, true, true, 'paint'],
      [this.wood, wood, true, true, 'wood'],
      [this.iron, mats.iron, true, true],
      [this.wax, wax, false, true],
      [this.jars, jarMat, false, false],
      [this.ceramic, mats.plain(0xffffff, 0.55), true, true],
      [this.glass, mats.plain(0xffffff, 0.12, 0, { envMapIntensity: 1.6 }), true, true],
      [this.cloth, mats.plain(0xffffff, 0.92, 0, { side: THREE.DoubleSide }), true, true],
      [this.gold, mats.plain(0xc9a04a, 0.35, 0.85), true, true],
      [this.letters, letters, false, true],
      [this.photos, photo, false, true],
      [this.cocks, cock, true, true],
      [this.tiles, mats.surface('pantiles', 0x8a4a34, { roughness: 0.95 }), true, true],
      [this.glow, glowMat, false, false],
      [this.wire, mats.plain(0x141414, 0.6), false, false],
      [this.blankets, blanket, false, true],
      [this.bark, mats.plain(0xffffff, 0.95), true, true],
    ];
    for (const [b, m, cast, recv, name] of list) {
      if (b.empty) continue;
      const mesh = b.mesh(m, cast, recv);
      mesh.name = name ?? '';
      out.push(mesh);
    }
    out.push(this.flowers.build(), this.petals.build(), this.flames.build());
    return out;
  }
}

/** Marigold pom-poms as one instanced mesh, lighter than the harbour's (these are many). */
export class Blooms {
  private list: { m: THREE.Matrix4; c: THREE.Color }[] = [];
  private r = rng(77);
  add(p: THREE.Vector3, s = 1, hue?: number): void {
    const r = this.r;
    this.list.push({
      m: M(p.x, p.y, p.z, r() * 6, r() * 0.6, r() * 0.6, s * (0.9 + r() * 0.25)),
      c: new THREE.Color().setHSL(hue ?? 0.065 + r() * 0.05, 0.95, 0.4 + r() * 0.1),
    });
  }
  build(): THREE.InstancedMesh {
    const g = new THREE.IcosahedronGeometry(0.07, 1);
    const pos = g.attributes.position as THREE.BufferAttribute;
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const n = Math.sin(v.x * 140) * Math.sin(v.y * 130) * Math.sin(v.z * 150);
      v.multiplyScalar(1 + n * 0.18);
      if (v.y < -0.03) v.y = -0.03;
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    g.computeVertexNormals();
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });
    makeTranslucent(m, 0.07);
    const mesh = new THREE.InstancedMesh(g, m, Math.max(1, this.list.length));
    this.list.forEach((e, i) => {
      mesh.setMatrixAt(i, e.m);
      mesh.setColorAt(i, e.c);
    });
    mesh.count = this.list.length;
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    return mesh;
  }
}

/** Loose marigold petals scattered in lines on the ground and the graves. */
export class Petals {
  private list: { m: THREE.Matrix4; c: THREE.Color }[] = [];
  private r = rng(55);
  add(p: THREE.Vector3, tilt = 0.2): void {
    const r = this.r;
    this.list.push({
      m: M(p.x, p.y + 0.012, p.z, r() * 6, -Math.PI / 2 + (r() - 0.5) * tilt, (r() - 0.5) * tilt, 0.8 + r() * 0.5),
      c: new THREE.Color().setHSL(0.06 + r() * 0.06, 0.95, 0.38 + r() * 0.14),
    });
  }
  /** A band of petals along a line (a few abreast). */
  line(a: THREE.Vector3, b: THREE.Vector3, width = 0.08, density = 70, h?: (x: number, z: number) => number): void {
    const len = a.distanceTo(b);
    const n = Math.ceil(len * density);
    for (let i = 0; i < n; i++) {
      const t = this.r();
      const p = a.clone().lerp(b, t);
      const dx = b.z - a.z;
      const dz = -(b.x - a.x);
      const l = Math.hypot(dx, dz) || 1;
      const o = (this.r() - 0.5) * width;
      p.x += (dx / l) * o;
      p.z += (dz / l) * o;
      if (h) p.y = h(p.x, p.z);
      this.add(p);
    }
  }
  build(): THREE.InstancedMesh {
    const g = new THREE.CircleGeometry(0.024, 5).scale(1, 0.6, 1);
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75, side: THREE.DoubleSide });
    makeTranslucent(m, 0.04);
    const mesh = new THREE.InstancedMesh(g, m, Math.max(1, this.list.length));
    this.list.forEach((e, i) => {
      mesh.setMatrixAt(i, e.m);
      mesh.setColorAt(i, e.c);
    });
    mesh.count = this.list.length;
    mesh.receiveShadow = true;
    return mesh;
  }
}
