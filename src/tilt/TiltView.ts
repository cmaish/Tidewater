import * as THREE from 'three';
import { GeoBuilder, KIND_BLOOM, KIND_DRY, KIND_EARTH, KIND_STONE, mulberry } from '../render/geometry';
import { P, pick } from '../render/palette';
import { MAX_GATES, makeDistrictUniforms, makeWorldMaterial, type GlobalUniforms } from '../render/worldMaterial';
import { buildGoods } from './goods';
import { CELL, type DebrisKind, type Surface, type Table } from './table';
import { TiltSim } from './TiltSim';
import { TiltWater } from './TiltWater';

const BASE = -0.8;
const WHEEL_R = 0.42;

const SURFACE: Record<Surface, { kind: number; colour: string; top?: string }> = {
  rim: { kind: KIND_STONE, colour: P.stone, top: P.stoneCap },
  wall: { kind: KIND_STONE, colour: P.stone, top: P.stoneCap },
  low: { kind: KIND_STONE, colour: P.stoneDark, top: P.stoneCap },
  sill: { kind: KIND_STONE, colour: P.stoneDark, top: P.stoneCap },
  pond: { kind: 0, colour: P.channel },
  yard: { kind: 0.02, colour: P.paving },
  setts: { kind: 0.03, colour: P.cobbles },
  quay: { kind: 0.02, colour: P.flags },
  harbour: { kind: 0, colour: P.seabed },
  flume: { kind: 0.04, colour: P.planks },
  garden: { kind: KIND_BLOOM, colour: P.garden },
  meadow: { kind: KIND_BLOOM, colour: P.grass },
  hedge: { kind: KIND_DRY, colour: '#55803f' },
  sand: { kind: 0, colour: P.sand },
  gravel: { kind: 0, colour: '#b9ae9b' },
};

const DEBRIS_KINDS: DebrisKind[] = ['plank', 'barrel', 'duck', 'lily', 'lantern'];
/** How each kind sits: its height above the water's surface afloat, and above the ground aground. */
const SIT: Record<DebrisKind, [number, number]> = { plank: [-0.01, 0.022], barrel: [-0.02, 0.1], duck: [0.0, 0.07], lily: [0.004, 0.006], lantern: [0.0, 0.05] };

interface Wheel {
  pivot: THREE.Group;
  spinner: THREE.Mesh;
  angle: number;
  speed: number;
}

interface Debris {
  x: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  spin: number;
  y: number;
  kind: DebrisKind;
  phase: number;
}

interface GateView {
  board: THREE.Group;
  lift: number;
}

/** Everything drawn on the tilt table: the stone terraces, wheels, sacks, lamps, mill, debris and the water. */
export class TiltView {
  readonly group = new THREE.Group();
  readonly water: TiltWater;
  readonly wheels: Wheel[] = [];
  private sacks: THREE.MeshLambertMaterial[] = [];
  private lampOn: THREE.BufferAttribute;
  private lampOwner: number[] = [];
  private windows: THREE.MeshBasicMaterial;
  private debris: Debris[] = [];
  private floats = new Map<DebrisKind, THREE.InstancedMesh>();
  private gateViews: GateView[] = [];
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private v = { x: 0, z: 0 };

  private textures: THREE.Texture[];

  constructor(
    private sim: TiltSim,
    global: GlobalUniforms,
    readonly table: Table,
  ) {
    const { def, cols: COLS, rows: ROWS, width: WIDTH, depth: DEPTH } = table;
    const cellAt = (c: number, r: number) => table.cellAt(c, r);
    const cell = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
    cell.needsUpdate = true;
    const shore = new THREE.DataTexture(new Uint8Array([255]), 1, 1, THREE.RedFormat);
    shore.needsUpdate = true;
    this.textures = [cell, shore];
    const district = makeDistrictUniforms(cell, shore, [0, 0], [WIDTH, DEPTH]);
    const world = makeWorldMaterial(global, district);
    const wood = makeWorldMaterial(global, district, { gates: { uGate: { value: Array.from({ length: MAX_GATES }, () => new THREE.Vector4()) } } });

    // ---- Terraces: a top per map cell, stone faces wherever a neighbour is lower.
    const g = new GeoBuilder();
    const gateOpen = new Map((def.gates ?? []).map((gd) => [gd.char, gd.open]));
    const height = (c: number, r: number) => (c < 0 || r < 0 || c >= COLS || r >= ROWS ? BASE : (gateOpen.get(def.map[r][c]) ?? cellAt(c, r).height));
    const hedgeRand = mulberry(5);
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const t = { ...cellAt(c, r), height: height(c, r) };
        const s = SURFACE[t.surface];
        const x0 = c * CELL, x1 = x0 + CELL, z0 = r * CELL, z1 = z0 + CELL, h = t.height;
        g.ground = h;
        g.kind = s.kind;
        g.box(x0, BASE, z0, x1, h, z1, s.colour, { top: s.top, faces: [false, false, true, false, false, false] });
        g.kind = KIND_STONE;
        const sides: [number, number, number][] = [[height(c + 1, r), 0, 0], [height(c - 1, r), 1, 0], [height(c, r + 1), 4, 0], [height(c, r - 1), 5, 0]];
        for (const [nh, face] of sides) {
          if (nh >= h - 1e-3) continue;
          const f: [boolean, boolean, boolean, boolean, boolean, boolean] = [false, false, false, false, false, false];
          f[face] = true;
          g.box(x0, nh, z0, x1, h, z1, s.colour, { faces: f });
        }
        if (t.surface === 'hedge') {
          g.kind = KIND_BLOOM;
          g.puff(x0 + 0.25 + (hedgeRand() - 0.5) * 0.06, h + 0.02, z0 + 0.25 + (hedgeRand() - 0.5) * 0.06, 0.3, pick(['#5a8a40', '#628f46', '#557f3c'], hedgeRand()), 0.55, 0.2, Math.floor(hedgeRand() * 99), 1);
        }
      }
    }
    // The table's base, cut away to show the earth.
    g.kind = KIND_EARTH;
    g.ground = BASE;
    g.box(0, BASE - 0.7, 0, WIDTH, BASE, DEPTH, '#8a6a4c');

    // ---- The table's own houses, trees and frames.
    const wg = new GeoBuilder();
    def.decorate(g, wg);
    // Wheel frames: posts either side and an axle.
    const WHEELS = def.wheels;
    const spans = WHEELS.map((w) => table.wheelSpan(w));
    g.kind = 0;
    for (const [w, sp] of spans.entries()) {
      const wd = WHEELS[w];
      const sill = cellAt(sp.c0, sp.r0).height;
      const cx = ((sp.c0 + sp.c1 + 1) / 2) * CELL;
      const cz = ((sp.r0 + sp.r1 + 1) / 2) * CELL;
      const half = (wd.axis === 'z' ? sp.c1 - sp.c0 + 1 : sp.r1 - sp.r0 + 1) * CELL * 0.5;
      const ay = sill + WHEEL_R - 0.04;
      for (const side of [-1, 1]) {
        const px = wd.axis === 'z' ? cx + side * (half + 0.04) : cx;
        const pz = wd.axis === 'z' ? cz : cz + side * (half + 0.04);
        g.box(px - 0.05, sill, pz - 0.05, px + 0.05, ay + 0.12, pz + 0.05, P.woodDark);
      }
    }
    this.group.add(mesh(g.build(), world, true));

    // ---- Wheels.
    for (const [w, sp] of spans.entries()) {
      const wd = WHEELS[w];
      const sill = cellAt(sp.c0, sp.r0).height;
      const width = (wd.axis === 'z' ? sp.c1 - sp.c0 + 1 : sp.r1 - sp.r0 + 1) * CELL - 0.1;
      const wg = new GeoBuilder();
      buildWheel(wg, width);
      const spinner = mesh(wg.build(), wood, true);
      const pivot = new THREE.Group();
      pivot.position.set(((sp.c0 + sp.c1 + 1) / 2) * CELL, sill + WHEEL_R - 0.04, ((sp.r0 + sp.r1 + 1) / 2) * CELL);
      if (wd.axis === 'x') pivot.rotation.y = Math.PI / 2;
      pivot.add(spinner);
      this.group.add(pivot);
      this.wheels.push({ pivot, spinner, angle: 0, speed: 0 });
    }

    // ---- Goods on pallets.
    for (const [n, st] of def.stores.entries()) {
      const y = cellAt(st.c0, st.r0).height;
      const sg = buildGoods(def.goods, { x0: st.c0 * CELL + 0.15, x1: (st.c1 + 1) * CELL - 0.15, z0: st.r0 * CELL + 0.15, z1: (st.r1 + 1) * CELL - 0.15, y }, 40 + n);
      const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
      this.sacks.push(mat);
      this.group.add(mesh(sg.build(), mat, true));
    }

    // ---- Sluice gates: a board between two posts under a winch, lifted clear as the gate opens.
    for (const gd of def.gates ?? []) {
      let c0 = 99, r0 = 99, c1 = -1, r1 = -1;
      def.map.forEach((row, r) => [...row].forEach((ch, c) => {
        if (ch !== gd.char) return;
        c0 = Math.min(c0, c);
        r0 = Math.min(r0, r);
        c1 = Math.max(c1, c);
        r1 = Math.max(r1, r);
      }));
      const closed = def.legend[gd.char].height;
      const top = closed + 0.5;
      const fg = new GeoBuilder();
      fg.kind = KIND_DRY;
      const bg = new GeoBuilder();
      bg.kind = KIND_DRY;
      // Along: the span the board covers; across: where it stands in the flow.
      const along = gd.axis === 'z' ? [c0 * CELL, (c1 + 1) * CELL] : [r0 * CELL, (r1 + 1) * CELL];
      const mid = gd.axis === 'z' ? ((r0 + r1 + 1) / 2) * CELL : ((c0 + c1 + 1) / 2) * CELL;
      const box = (a0: number, y0: number, m0: number, a1: number, y1: number, m1: number, col: string, gb = fg) =>
        gd.axis === 'z' ? gb.box(a0, y0, m0, a1, y1, m1, col) : gb.box(m0, y0, a0, m1, y1, a1, col);
      for (const a of [along[0] - 0.04, along[1] + 0.04]) box(a - 0.06, gd.open, mid - 0.07, a + 0.06, top + 0.08, mid + 0.07, P.gatePost);
      box(along[0] - 0.1, top + 0.08, mid - 0.06, along[1] + 0.1, top + 0.18, mid + 0.06, P.gatePost);
      box(along[0] + 0.02, gd.open + 0.005, mid - 0.04, along[1] - 0.02, closed + 0.04, mid + 0.04, P.gate, bg);
      for (const f of [0.25, 0.75]) {
        const a = along[0] + (along[1] - along[0]) * f;
        box(a - 0.015, gd.open, mid - 0.05, a + 0.015, closed + 0.04, mid + 0.05, P.iron, bg);
        box(a - 0.012, closed + 0.04, mid - 0.012, a + 0.012, top + 0.08, mid + 0.012, P.iron, bg);
      }
      this.group.add(mesh(fg.build(), wood, true));
      const board = new THREE.Group();
      board.add(mesh(bg.build(), wood, true));
      this.group.add(board);
      this.gateViews.push({ board, lift: closed - gd.open + 0.08 });
    }

    // ---- Lamps: two by each wheel, lit as it wakes, and the mill's windows for the end.
    const lamps = def.lamps;
    const lg = new GeoBuilder();
    const glowPos: number[] = [];
    for (const [x, z, owner, y] of lamps) {
      lg.cylinder(x, y, z, 0.035, 0.75, P.lampPost, 6);
      lg.block(x, y + 0.75, z, 0.13, 0.14, 0.13, P.lantern);
      lg.block(x, y + 0.89, z, 0.17, 0.04, 0.17, P.lampPost);
      glowPos.push(x, y + 0.82, z);
      this.lampOwner.push(owner);
    }
    this.group.add(mesh(lg.build(), new THREE.MeshLambertMaterial({ vertexColors: true }), true));
    const glowGeo = new THREE.BufferGeometry();
    glowGeo.setAttribute('position', new THREE.Float32BufferAttribute(glowPos, 3));
    this.lampOn = new THREE.BufferAttribute(new Float32Array(lamps.length), 1);
    glowGeo.setAttribute('aOn', this.lampOn);
    const glows = new THREE.Points(
      glowGeo,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { uUnit: global.uPxPerUnit, uTime: global.uTime },
        vertexShader: /* glsl */ `
attribute float aOn;
uniform float uUnit;
uniform float uTime;
varying float vA;
void main() {
  vA = aOn * (0.9 + 0.1 * sin(uTime * 5.0 + position.x * 9.0));
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = aOn > 0.01 ? uUnit * 1.3 : 0.0;
}`,
        fragmentShader: /* glsl */ `
varying float vA;
void main() {
  float r = length(gl_PointCoord * 2.0 - 1.0);
  float a = (smoothstep(1.0, 0.0, r) * 0.35 + smoothstep(0.25, 0.0, r) * 0.6) * vA;
  gl_FragColor = vec4(vec3(1.0, 0.74, 0.42) * a, a);
}`,
      }),
    );
    glows.frustumCulled = false;
    glows.renderOrder = 5;
    this.group.add(glows);
    this.windows = new THREE.MeshBasicMaterial({ color: P.window });
    if (wg.vertexCount > 0) this.group.add(mesh(wg.build(), this.windows, false));

    // ---- Floating things, carried by the water.
    for (const area of def.debris) {
      const kinds = area.kinds ?? ['barrel', 'plank', 'plank'];
      for (let k = 0; k < area.n; k++) {
        const kind = kinds[this.debris.length % kinds.length];
        this.debris.push({ x: 0, z: 0, vx: 0, vz: 0, yaw: 0, spin: 0, y: 0, kind, phase: 0 });
      }
    }
    this.resetDebris();
    for (const kind of DEBRIS_KINDS) {
      const n = this.debris.filter((p) => p.kind === kind).length;
      if (!n) continue;
      const im = new THREE.InstancedMesh(floatGeometry(kind), floatMaterial(kind), n);
      im.castShadow = kind !== 'lantern';
      im.frustumCulled = false;
      this.floats.set(kind, im);
      this.group.add(im);
    }

    this.water = new TiltWater(sim, global);
    this.group.add(this.water.mesh);
  }

  /** Turn each wheel by the flow through it; carry the debris; refresh the water surface. */
  update(dt: number, time: number, flows: number[]): void {
    this.water.update();
    for (const [w, wheel] of this.wheels.entries()) {
      // Flow (volume/s) → angular speed, with a little inertia; the sign follows the water.
      const target = flows[w] * 3.2;
      wheel.speed += (target - wheel.speed) * Math.min(1, dt * 3);
      wheel.angle += wheel.speed * dt;
      wheel.spinner.rotation.x = wheel.angle;
    }
    this.stepDebris(dt, time);
  }

  private stepDebris(dt: number, time: number): void {
    const { sim } = this;
    const { nx, nz, dx, b, d } = sim;
    const at = (x: number, z: number) => {
      const i = Math.min(nx - 1, Math.max(0, Math.floor(x / dx)));
      const j = Math.min(nz - 1, Math.max(0, Math.floor(z / dx)));
      return j * nx + i;
    };
    const counts = new Map<DebrisKind, number>();
    for (const p of this.debris) {
      const k = at(p.x, p.z);
      const floating = d[k] > 0.06;
      if (floating) {
        sim.velocity(k % nx, Math.floor(k / nx), this.v);
        const drag = Math.min(1, dt * 2.5);
        let wx = 0, wz = 0;
        if (p.kind === 'duck') {
          // Ducks paddle about on their own when the water is calm.
          const heading = p.phase + time * 0.25 + Math.sin(time * 0.37 + p.phase * 3) * 1.4;
          wx = Math.sin(heading) * 0.09;
          wz = Math.cos(heading) * 0.09;
        }
        p.vx += (this.v.x * 0.9 + wx - p.vx) * drag;
        p.vz += (this.v.z * 0.9 + wz - p.vz) * drag;
        p.spin += ((this.v.x - this.v.z) * 0.6 - p.spin) * drag;
      } else {
        p.vx *= Math.max(0, 1 - dt * 6);
        p.vz *= Math.max(0, 1 - dt * 6);
        p.spin *= Math.max(0, 1 - dt * 6);
      }
      const surface = b[k] + d[k];
      // Don't climb onto anything higher than the water it floats on.
      const nxp = p.x + p.vx * dt;
      const nzp = p.z + p.vz * dt;
      const kx = at(nxp, p.z);
      const kz = at(p.x, nzp);
      if (b[kx] < surface - 0.04 && nxp > 0.3 && nxp < this.table.width - 0.3) p.x = nxp;
      else p.vx *= -0.3;
      if (b[kz] < surface - 0.04 && nzp > 0.3 && nzp < this.table.depth - 0.3) p.z = nzp;
      else p.vz *= -0.3;
      if (p.kind === 'duck') {
        // Face where it's going.
        const speed = Math.hypot(p.vx, p.vz);
        if (speed > 0.02) {
          const want = Math.atan2(-p.vz, p.vx);
          let dy = want - p.yaw;
          dy = Math.atan2(Math.sin(dy), Math.cos(dy));
          p.yaw += dy * Math.min(1, dt * 3);
        }
      } else p.yaw += p.spin * dt;
      const k2 = at(p.x, p.z);
      const [afloat, aground] = SIT[p.kind];
      const bob = p.kind === 'lily' ? 0.003 : 0.008;
      const targetY = d[k2] > 0.06 ? b[k2] + d[k2] + afloat + Math.sin(time * 2 + p.phase) * bob : b[k2] + aground;
      p.y += (targetY - p.y) * Math.min(1, dt * 8);
      const rock = floating && p.kind !== 'lily' ? 1 : 0;
      this.e.set(Math.sin(time * 1.7 + p.phase) * 0.06 * rock, p.yaw, Math.cos(time * 1.3 + p.phase) * 0.05 * rock);
      this.q.setFromEuler(this.e);
      this.m.compose(new THREE.Vector3(p.x, p.y, p.z), this.q, new THREE.Vector3(1, 1, 1));
      const n = counts.get(p.kind) ?? 0;
      this.floats.get(p.kind)!.setMatrixAt(n, this.m);
      counts.set(p.kind, n + 1);
    }
    for (const im of this.floats.values()) im.instanceMatrix.needsUpdate = true;
  }

  /** A gate's board, from shut (0) to lifted clear (1). */
  setGate(i: number, f: number): void {
    const gv = this.gateViews[i];
    if (gv) gv.board.position.y = gv.lift * f;
  }

  /** Lamps by a wheel brighten as it wakes (0..1). */
  setWheelLight(w: number, on: number): void {
    this.lampOwner.forEach((owner, i) => {
      if (owner === w) this.lampOn.setX(i, on);
    });
    this.lampOn.needsUpdate = true;
  }

  setWindows(on: number): void {
    this.windows.color.set(P.window).lerp(new THREE.Color('#ffc979'), on);
  }

  /** Soaked flour goes dark and heavy. */
  setSackWet(n: number, wet: number): void {
    this.sacks[n].color.setRGB(1 - 0.45 * wet, 1 - 0.42 * wet, 1 - 0.36 * wet);
  }

  /** Reset the debris to where it started. */
  resetDebris(): void {
    const r3 = mulberry(77);
    let k = 0;
    for (const area of this.table.def.debris) for (let n = 0; n < area.n; n++) {
      const p = this.debris[k++];
      p.x = area.x0 + r3() * (area.x1 - area.x0);
      p.z = area.z0 + r3() * (area.z1 - area.z0);
      p.yaw = r3() * 6.28;
      p.phase = r3() * 6.28;
      p.y = 0;
      p.vx = p.vz = p.spin = 0;
      const k2 = Math.floor(p.z / this.sim.dx) * this.sim.nx + Math.floor(p.x / this.sim.dx);
      p.y = this.sim.b[k2] + this.sim.d[k2];
    }
  }

  /** Free the GPU resources of everything this view made. */
  dispose(): void {
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
      else mat?.dispose();
    });
    for (const t of this.textures) t.dispose();
  }
}

function mesh(geo: THREE.BufferGeometry, mat: THREE.Material, shadow: boolean): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = shadow;
  m.receiveShadow = true;
  return m;
}

/** An undershot mill wheel on an axle along x: hub, spokes, two rims and paddles. */
function buildWheel(g: GeoBuilder, width: number): void {
  const half = width / 2;
  const R = WHEEL_R;
  const m = new THREE.Matrix4();
  g.log(-half - 0.06, half + 0.06, 0, 0, 0.05, P.woodDark, 8);
  g.log(-half * 0.5, half * 0.5, 0, 0, 0.1, P.gateWheel, 10);
  const N = 10;
  for (let k = 0; k < N; k++) {
    const a = (k / N) * Math.PI * 2;
    g.setMatrix(m.makeRotationX(a));
    // Paddle.
    g.box(-half + 0.03, R - 0.17, -0.02, half - 0.03, R + 0.02, 0.02, P.wood);
    // Spokes at each rim.
    for (const s of [-1, 1]) g.box(s * (half - 0.06) - 0.025, 0.08, -0.018, s * (half - 0.06) + 0.025, R - 0.04, 0.018, P.gateWheel);
  }
  // Rims.
  const RS = 20;
  for (let k = 0; k < RS; k++) {
    const a = (k / RS) * Math.PI * 2;
    const chord = 2 * R * Math.sin(Math.PI / RS) + 0.01;
    g.setMatrix(m.makeRotationX(a));
    for (const s of [-1, 1]) g.box(s * (half - 0.06) - 0.03, R - 0.07, -chord / 2, s * (half - 0.06) + 0.03, R - 0.01, chord / 2, P.gateWheel);
  }
  g.setMatrix(null);
}


/** Shapes of the floating things, each centred on its waterline and facing +x. */
function floatGeometry(kind: DebrisKind): THREE.BufferGeometry {
  if (kind === 'plank') return new THREE.BoxGeometry(0.42, 0.045, 0.1);
  if (kind === 'barrel') {
    const g = new THREE.CylinderGeometry(0.1, 0.1, 0.26, 10);
    g.rotateZ(Math.PI / 2);
    return g;
  }
  const g = new GeoBuilder();
  if (kind === 'duck') {
    g.puff(0, 0.035, 0, 0.085, '#f4f1ea', 0.62, 0.1, 3, 1);
    g.puff(-0.075, 0.07, 0, 0.04, '#f4f1ea', 0.8, 0.1, 4, 1);
    g.puff(0.07, 0.115, 0, 0.042, '#f6f3ee', 1, 0.05, 5, 1);
    g.box(0.1, 0.1, -0.014, 0.145, 0.118, 0.014, '#e8962f');
    for (const s of [-1, 1]) g.box(0.085, 0.125, s * 0.03 - 0.006, 0.097, 0.137, s * 0.03 + 0.006, '#1d1d1f');
  } else if (kind === 'lily') {
    g.cylinder(0, -0.004, 0, 0.13, 0.008, '#5f8f40', 12, '#6c9a48');
    g.puff(0.04, 0.02, 0.03, 0.035, '#f6d7e2', 0.7, 0.2, 7, 1);
  } else {
    g.cylinder(0, 0.0, 0, 0.055, 0.02, '#6b4b34', 8);
    g.cylinder(0, 0.02, 0, 0.05, 0.085, '#ffcf7a', 8, '#ffe0a0', 0.04);
    g.cylinder(0, 0.105, 0, 0.03, 0.02, '#6b4b34', 8);
  }
  return g.build();
}

function floatMaterial(kind: DebrisKind): THREE.Material {
  if (kind === 'plank') return new THREE.MeshLambertMaterial({ color: '#8a6446' });
  if (kind === 'barrel') return new THREE.MeshLambertMaterial({ color: '#7d5a3c' });
  // Paper lanterns glow: unlit, so the bloom picks them up at dusk.
  if (kind === 'lantern') return new THREE.MeshBasicMaterial({ vertexColors: true });
  return new THREE.MeshLambertMaterial({ vertexColors: true });
}
