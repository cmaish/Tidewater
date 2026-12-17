import { THREE, Batch, Flames, M, lathe, makeTranslucent, rng, tubeAlong, type Materials, type SharedUniforms } from '../../common';
import { ground } from './terrain';
import { weather } from './weather';

/** Wax: mostly ivory and cream, now and then tinted. */
const WAX = [0xf4ead6, 0xf2e4c8, 0xf6eee0, 0xeee0c0, 0xf4ead6, 0xf0dcc8, 0xf4e6b0, 0xf2e8da];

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
  readonly grass = new Batch();
  readonly stained = new Batch();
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

  /**
   * A candle standing on the ground (or on y if given): a lathed stick of wax with a melted crater at the top, a
   * runnel or two of wax down its side, a pool at its foot, a wick and its flame. Returns the flame's position.
   */
  candle(x: number, z: number, h = 0.18, rad = 0.028, y?: number, color?: THREE.ColorRepresentation): THREE.Vector3 {
    const r = this.r;
    const by = y ?? ground(x, z) - 0.01;
    const lean = (r() - 0.5) * 0.08;
    const base = new THREE.Color(color ?? WAX[Math.floor(r() * WAX.length)]);
    // brighter toward the flame: the wax glows where it is thin and lit from above
    const glowShade = (top: number) => (q: THREE.Vector3, _n: THREE.Vector3, c: THREE.Color) => {
      const u = Math.min(1, Math.max(0, (q.y - by) / Math.max(0.01, top)));
      c.multiplyScalar(0.78 + 0.5 * u * u);
    };
    const prof: [number, number][] = [
      [0, 0],
      [rad * 1.02, 0],
      [rad * 0.97, h * 0.97],
      [rad * 1.03, h],
      [rad * 0.7, h - 0.005],
      [0, h - 0.013],
    ];
    this.wax.add(lathe(prof, 8), M(x, by, z, r() * 6, lean, 0), { color: base, shade: glowShade(h) });
    // runnels of wax down the side, a drip at the bottom of each
    const runs = h > 0.12 ? 1 + Math.floor(r() * 2.4) : Math.floor(r() * 1.5);
    for (let k = 0; k < runs; k++) {
      const a = r() * Math.PI * 2;
      const len = h * (0.3 + r() * 0.55);
      const run = new THREE.CapsuleGeometry(rad * 0.22, len, 1, 3).translate(0, h - len / 2 - 0.006, 0);
      run.translate(Math.cos(a) * rad * 0.98, 0, Math.sin(a) * rad * 0.98);
      this.wax.add(run, M(x, by, z, 0, lean, 0), { color: base, shade: glowShade(h) });
    }
    // a drip of wax pooled round the foot, lumpy
    const pool = new THREE.CylinderGeometry(rad * (1.5 + r() * 0.6), rad * (1.9 + r() * 0.8), 0.012, 9);
    this.wax.add(pool, M(x + (r() - 0.5) * rad, by + 0.004, z + (r() - 0.5) * rad, r() * 6, 0, 0, 1, 1, 0.7 + r() * 0.5), { color: base.clone().multiplyScalar(0.85) });
    const top = new THREE.Vector3(x, by + h * Math.cos(lean) - 0.008, z - Math.sin(lean) * h);
    this.iron.add(new THREE.CylinderGeometry(0.002, 0.002, 0.02, 3), M(top.x, top.y + 0.006, top.z));
    this.flames.add(top.clone().setY(top.y + 0.006), 0.75 + r() * 0.35);
    return top;
  }

  /** A tall church candle (cirio) in a clay holder, a ribbon of colour round it. Returns the flame's position. */
  cirio(x: number, z: number, y?: number, h = 0.42 + this.r() * 0.2): THREE.Vector3 {
    const by = y ?? ground(x, z) - 0.01;
    this.ceramic.add(lathe([[0, 0], [0.05, 0], [0.055, 0.02], [0.03, 0.05], [0.042, 0.07], [0, 0.07]], 10), M(x, by, z), { color: 0x8a4a2a });
    const top = this.candle(x, z, h, 0.03, by + 0.065, 0xf6efdc);
    const rib = [0xc8202e, 0x7a2aa0, 0xe0a020, 0x2a6ab0][Math.floor(this.r() * 4)];
    this.cloth.add(new THREE.CylinderGeometry(0.0315, 0.0315, 0.035, 10, 1, true), M(x, by + 0.065 + h * 0.38, z), { color: rib });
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
    for (let i = 0; i < uv.count; i++) uv.setX(i, (k % 8) / 8 + uv.getX(i) / 8);
    g.translate(0, 0.1 * s, 0.0075);
    this.photos.add(g, M(x, y, z, ry, lean));
  }

  /** A clay jug (jarrito) with a loop handle, glazed brown with a pale band. */
  jug(x: number, y: number, z: number, ry = 0, s = 1): void {
    this.ceramic.add(lathe([[0, 0], [0.03, 0], [0.042, 0.03], [0.04, 0.06], [0.026, 0.085], [0.03, 0.095], [0, 0.09]].map(([a, b]) => [a * s, b * s] as [number, number]), 12), M(x, y, z), { color: 0x8a4a26 });
    this.ceramic.add(new THREE.TorusGeometry(0.022 * s, 0.005 * s, 4, 10, Math.PI * 1.3), M(x + Math.cos(ry) * 0.04 * s, y + 0.055 * s, z - Math.sin(ry) * 0.04 * s, ry, 0, Math.PI * 0.35), { color: 0x7a3e20 });
    this.ceramic.add(new THREE.CylinderGeometry(0.0405 * s, 0.0412 * s, 0.012 * s, 12, 1, true), M(x, y + 0.045 * s, z), { color: 0xe8d8b0 });
  }

  /** A clay cup (or two) and a glass of water: drink for the thirsty souls after their long road. */
  drinks(x: number, y: number, z: number, ry = 0): void {
    const P = (lx: number, lz: number) => [x + lx * Math.cos(ry) + lz * Math.sin(ry), z - lx * Math.sin(ry) + lz * Math.cos(ry)];
    const [cx, cz] = P(0.06, 0);
    this.ceramic.add(lathe([[0, 0], [0.018, 0], [0.026, 0.04], [0.024, 0.042], [0, 0.036]], 10), M(cx, y, cz), { color: 0x9a5030 });
    this.ceramic.add(new THREE.CircleGeometry(0.022, 10).rotateX(-Math.PI / 2), M(cx, y + 0.034, cz), { color: 0x2a1408 });
    const [gx, gz] = P(-0.05, 0.02);
    this.glass.add(new THREE.CylinderGeometry(0.024, 0.02, 0.075, 10, 1, true).translate(0, 0.0375, 0), M(gx, y, gz), { color: 0xd8e4e0 });
    this.glass.add(new THREE.CircleGeometry(0.022, 10).rotateX(-Math.PI / 2), M(gx, y + 0.055, gz), { color: 0x9ab8c0 });
  }

  /** A pot of flowers: red or pink geranium-like heads, white cloud (tiny puffs), or purple velvet. */
  pot(x: number, z: number, y?: number, kind = Math.floor(this.r() * 3)): void {
    const r = this.r;
    const by = y ?? ground(x, z) - 0.01;
    const tin = r() < 0.35;
    if (tin) this.iron.add(new THREE.CylinderGeometry(0.06, 0.055, 0.11, 10).translate(0, 0.055, 0), M(x, by, z), { color: [0xb02a20, 0x2a6a9a, 0xd8c040][Math.floor(r() * 3)] });
    else this.ceramic.add(lathe([[0, 0], [0.045, 0], [0.065, 0.1], [0.072, 0.105], [0.07, 0.115], [0, 0.11]], 10), M(x, by, z), { color: 0xa0522d });
    const top = by + 0.11;
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + r();
      this.wood.add(new THREE.IcosahedronGeometry(0.03, 0), M(x + Math.cos(a) * 0.04, top + 0.02, z + Math.sin(a) * 0.04, r() * 6, 0, 0, 1, 0.5, 1), { color: 0x2a4a1e });
    }
    if (kind === 1) {
      for (let k = 0; k < 10; k++) this.flowers.add(new THREE.Vector3(x + (r() - 0.5) * 0.14, top + 0.04 + r() * 0.1, z + (r() - 0.5) * 0.14), 0.36, 0.1, 0.08, 0.9);
    } else {
      const hue = kind === 0 ? (r() < 0.6 ? 0.99 : 0.93) : 0.78;
      for (let k = 0; k < 5; k++) this.flowers.add(new THREE.Vector3(x + (r() - 0.5) * 0.1, top + 0.06 + r() * 0.07, z + (r() - 0.5) * 0.1), 0.55, hue, 0.75, 0.42);
    }
  }

  /** A tuft of grass or weeds at (x, z): n blades, up to h tall, browner if dry. */
  tuft(x: number, z: number, y?: number, n = 6, h = 0.18, dry = this.r()): void {
    const r = this.r;
    const by = y ?? ground(x, z);
    for (let k = 0; k < n; k++) {
      const bh = h * (0.45 + r() * 0.55);
      const c = new THREE.Color().setHSL(0.17 + dry * 0.07, 0.42 - dry * 0.18, 0.09 + dry * 0.09 + r() * 0.03);
      this.grass.add(BLADE, M(x + (r() - 0.5) * 0.08, by - 0.01, z + (r() - 0.5) * 0.08, r() * 6, (r() - 0.5) * 0.7, (r() - 0.5) * 0.7, 1, bh, 1), { color: c });
    }
  }

  /** A square of embroidered cloth laid on the ground or a slab, w across, turned by ry. */
  linen(x: number, y: number, z: number, ry: number, w = 0.42, d = w): void {
    this.cloth.add(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), M(x, y + 0.004, z, ry), { color: 0xffffff });
  }

  /** A plate of offerings: sweet bread with its bones of dough, fruit, a cup of chocolate. */
  offering(x: number, y: number, z: number, ry: number): void {
    const r = this.r;
    const P = (lx: number, lz: number) => new THREE.Vector3(x + lx * Math.cos(ry) + lz * Math.sin(ry), y, z - lx * Math.sin(ry) + lz * Math.cos(ry));
    const plate = P(0, 0);
    // an embroidered cloth under it all
    const mid = P(0.02, 0.07);
    this.linen(mid.x, y, mid.z, ry, 0.4, 0.46);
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
    const jg = P(0.13, 0.17);
    this.jug(jg.x, y, jg.z, ry + 0.8);
    const dr = P(-0.13, -0.08);
    this.drinks(dr.x, y, dr.z, ry);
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
  meshes(mats: Materials, atlas: THREE.Texture, photoMap: THREE.Texture, blanketMap: THREE.Texture, clothMap: THREE.Texture, glassMaps: { lancet: THREE.Texture; rose: THREE.Texture }): THREE.Object3D[] {
    const out: THREE.Object3D[] = [];
    // weathered: lichen on the stones, worn limewash, rusting iron (own copies: the shared ones stay clean)
    const stone = weather(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.86, vertexColors: true }), 'stone');
    const paint = weather(mats.surface('plaster', 0x7c7a76, { roughness: 1, normalScale: 0.5 }).clone(), 'plaster');
    const iron = weather(new THREE.MeshStandardMaterial({ color: 0x24221f, roughness: 0.5, metalness: 0.7, vertexColors: true }), 'iron');
    const wood = mats.surface('planks', 0x8a8a8a, { roughness: 0.85 });
    const wax = mats.plain(0xffffff, 0.42, 0, { emissive: 0x5a2406, emissiveIntensity: 1 });
    makeTranslucent(wax, 0.2);
    const cock = mats.plain(0xffffff, 0.95);
    makeTranslucent(cock, 0.05);
    // blended rather than cut out: thin letters, shrunk to a few pixels, would otherwise vanish in the mipmaps
    const letters = new THREE.MeshStandardMaterial({ map: atlas, transparent: true, alphaTest: 0.02, depthWrite: false, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const photo = new THREE.MeshStandardMaterial({ map: photoMap, roughness: 0.3, polygonOffset: true, polygonOffsetFactor: -1 });
    const blanket = new THREE.MeshStandardMaterial({ map: blanketMap, roughness: 0.95, vertexColors: true, side: THREE.DoubleSide });
    const cloth = new THREE.MeshStandardMaterial({ map: clothMap, alphaTest: 0.5, roughness: 0.9, vertexColors: true, side: THREE.DoubleSide });
    makeTranslucent(cloth, 0.04);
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
    const grass = mats.plain(0xffffff, 0.9, 0, { side: THREE.DoubleSide });
    const list: [Batch, THREE.Material, boolean, boolean, string?][] = [
      [this.carved, stone, true, true, 'carved'],
      [this.paint, paint, true, true, 'paint'],
      [this.wood, wood, true, true, 'wood'],
      [this.iron, iron, true, true],
      [this.wax, wax, false, true],
      [this.jars, jarMat, false, false],
      [this.ceramic, mats.plain(0xffffff, 0.55), false, true],
      [this.glass, mats.plain(0xffffff, 0.12, 0, { envMapIntensity: 1.6 }), false, true],
      [this.cloth, cloth, false, true],
      [this.gold, mats.plain(0xc9a04a, 0.35, 0.85), false, true],
      [this.letters, letters, false, true],
      [this.photos, photo, false, true],
      [this.cocks, cock, false, true],
      [this.tiles, mats.surface('pantiles', 0x8a4a34, { roughness: 0.95 }), true, true],
      [this.glow, glowMat, false, false],
      [this.wire, mats.plain(0x141414, 0.6), false, false],
      [this.blankets, blanket, false, true],
      [this.bark, mats.plain(0xffffff, 0.95), true, true],
      [this.grass, grass, false, true],
    ];
    for (const [b, m, cast, recv, name] of list) {
      if (b.empty) continue;
      const mesh = b.mesh(m, cast, recv);
      mesh.name = name ?? '';
      out.push(mesh);
    }
    // stained glass, lit from within: the lancets and the roses share a batch by their uvs' halves
    if (!this.stained.empty) {
      const glass = new THREE.MeshBasicMaterial({ map: glassMaps.lancet, vertexColors: true });
      glass.onBeforeCompile = (shader) => {
        shader.uniforms.tRose = { value: glassMaps.rose };
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', '#include <common>\nuniform sampler2D tRose;')
          .replace(
            '#include <map_fragment>',
            `{
              // u in [0,1) is the lancet; u in [2,3) the rose
              vec4 lc = vMapUv.x < 1.5 ? texture2D(map, vMapUv) : texture2D(tRose, vec2(vMapUv.x - 2.0, vMapUv.y));
              diffuseColor *= lc;
            }`,
          );
      };
      glass.customProgramCacheKey = () => 'velacion-stained';
      const m = this.stained.mesh(glass, false, false);
      m.name = 'stained';
      out.push(m);
    }
    out.push(this.flowers.build(), this.petals.build(), this.flames.build());
    return out;
  }
}

/** One blade of grass: a thin triangle, normal tipped up so it catches the sky. */
const BLADE = new THREE.BufferGeometry();
BLADE.setAttribute('position', new THREE.Float32BufferAttribute([-0.012, 0, 0, 0.012, 0, 0, 0.0, 1, 0], 3));
BLADE.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0.3, 1, 0, 0.3, 1, 0, 0.3, 1], 3));
BLADE.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0.5, 1], 2));

/** Marigold pom-poms as one instanced mesh, lighter than the harbour's (these are many). */
export class Blooms {
  private list: { m: THREE.Matrix4; c: THREE.Color }[] = [];
  private r = rng(77);
  add(p: THREE.Vector3, s = 1, hue?: number, sat = 0.95, light?: number): void {
    const r = this.r;
    this.list.push({
      m: M(p.x, p.y, p.z, r() * 6, r() * 0.6, r() * 0.6, s * (0.9 + r() * 0.25)),
      c: new THREE.Color().setHSL(hue ?? 0.065 + r() * 0.05, sat, (light ?? 0.4) + r() * 0.1),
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
