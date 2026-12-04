import * as THREE from 'three';
import { GeoBuilder, KIND_BLOOM, KIND_EARTH, KIND_STONE, mulberry } from '../render/geometry';
import { P, pick } from '../render/palette';
import { MAX_GATES, makeDistrictUniforms, makeWorldMaterial, type GlobalUniforms } from '../render/worldMaterial';
import { CELL, COLS, DEPTH, ROWS, SACKS, WHEELS, WIDTH, cellAt, wheelSpan, type Surface } from './level';
import { TiltSim } from './TiltSim';
import { TiltWater } from './TiltWater';

const BASE = -0.8;
const WHEEL_R = 0.42;

const SURFACE: Record<Surface, { kind: number; colour: string; top?: string }> = {
  rim: { kind: KIND_STONE, colour: P.stone, top: P.stoneCap },
  wall: { kind: KIND_STONE, colour: P.stone, top: P.stoneCap },
  sill: { kind: KIND_STONE, colour: P.stoneDark, top: P.stoneCap },
  pond: { kind: 0, colour: P.channel },
  yard: { kind: 0.02, colour: P.paving },
  setts: { kind: 0.03, colour: P.cobbles },
  quay: { kind: 0.02, colour: P.flags },
  harbour: { kind: 0, colour: P.seabed },
};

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
  kind: 0 | 1;
  phase: number;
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
  private planks: THREE.InstancedMesh;
  private barrels: THREE.InstancedMesh;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private v = { x: 0, z: 0 };

  constructor(
    private sim: TiltSim,
    global: GlobalUniforms,
  ) {
    const cell = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
    cell.needsUpdate = true;
    const shore = new THREE.DataTexture(new Uint8Array([255]), 1, 1, THREE.RedFormat);
    shore.needsUpdate = true;
    const district = makeDistrictUniforms(cell, shore, [0, 0], [WIDTH, DEPTH]);
    const world = makeWorldMaterial(global, district);
    const wood = makeWorldMaterial(global, district, { gates: { uGate: { value: Array.from({ length: MAX_GATES }, () => new THREE.Vector4()) } } });

    // ---- Terraces: a top per map cell, stone faces wherever a neighbour is lower.
    const g = new GeoBuilder();
    const height = (c: number, r: number) => (c < 0 || r < 0 || c >= COLS || r >= ROWS ? BASE : cellAt(c, r).height);
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const t = cellAt(c, r);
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
      }
    }
    // The table's base, cut away to show the earth.
    g.kind = KIND_EARTH;
    g.ground = BASE;
    g.box(0, BASE - 0.7, 0, WIDTH, BASE, DEPTH, '#8a6a4c');

    // ---- Mill house on the yard, with trees and a bench.
    g.kind = 0;
    g.ground = 1.05;
    g.box(7.35, 1.05, 0.9, 9.25, 2.45, 3.1, P.plaster[1]);
    g.kind = 5;
    g.gable(7.35, 0.9, 9.25, 3.1, 2.45, 0.75, 'x', P.terracotta[0], P.plaster[1], 0.1);
    g.kind = 0;
    g.box(8.15, 1.05, 3.1, 8.45, 1.6, 3.14, P.door[1]);
    g.box(8.0, 2.45 + 0.3, 1.7, 8.25, 3.45, 1.95, P.plaster[3]);
    const rand = mulberry(11);
    g.kind = KIND_BLOOM;
    for (const [x, z, s] of [[7.6, 3.6, 0.34], [9.0, 3.75, 0.28], [7.4, 0.55, 0.22]] as const) {
      g.ground = 1.05;
      g.cylinder(x, 1.05, z, 0.045, 0.35 * s * 3, P.wood, 6);
      g.puff(x, 1.05 + s * 2.2, z, s, pick(P.tree, rand()), 0.9, 0.16, Math.floor(rand() * 99), 1);
    }
    // Wheel frames: posts either side and an axle.
    const spans = WHEELS.map(wheelSpan);
    g.kind = 0;
    for (const [w, sp] of spans.entries()) {
      const def = WHEELS[w];
      const sill = cellAt(sp.c0, sp.r0).height;
      const cx = ((sp.c0 + sp.c1 + 1) / 2) * CELL;
      const cz = ((sp.r0 + sp.r1 + 1) / 2) * CELL;
      const half = (def.axis === 'z' ? sp.c1 - sp.c0 + 1 : sp.r1 - sp.r0 + 1) * CELL * 0.5;
      const ay = sill + WHEEL_R - 0.04;
      for (const side of [-1, 1]) {
        const px = def.axis === 'z' ? cx + side * (half + 0.04) : cx;
        const pz = def.axis === 'z' ? cz : cz + side * (half + 0.04);
        g.box(px - 0.05, sill, pz - 0.05, px + 0.05, ay + 0.12, pz + 0.05, P.woodDark);
      }
    }
    this.group.add(mesh(g.build(), world, true));

    // ---- Wheels.
    for (const [w, sp] of spans.entries()) {
      const def = WHEELS[w];
      const sill = cellAt(sp.c0, sp.r0).height;
      const width = (def.axis === 'z' ? sp.c1 - sp.c0 + 1 : sp.r1 - sp.r0 + 1) * CELL - 0.1;
      const wg = new GeoBuilder();
      buildWheel(wg, width);
      const spinner = mesh(wg.build(), wood, true);
      const pivot = new THREE.Group();
      pivot.position.set(((sp.c0 + sp.c1 + 1) / 2) * CELL, sill + WHEEL_R - 0.04, ((sp.r0 + sp.r1 + 1) / 2) * CELL);
      if (def.axis === 'x') pivot.rotation.y = Math.PI / 2;
      pivot.add(spinner);
      this.group.add(pivot);
      this.wheels.push({ pivot, spinner, angle: 0, speed: 0 });
    }

    // ---- Flour sacks on pallets.
    for (const [n, s] of SACKS.entries()) {
      const sg = new GeoBuilder();
      const y = cellAt(s.c0, s.r0).height;
      const x0 = s.c0 * CELL + 0.15, x1 = (s.c1 + 1) * CELL - 0.15, z0 = s.r0 * CELL + 0.15, z1 = (s.r1 + 1) * CELL - 0.15;
      sg.box(x0, y, z0, x1, y + 0.06, z1, P.wood);
      const r2 = mulberry(40 + n);
      const cols = Math.max(2, Math.round((x1 - x0) / 0.3));
      const rows = Math.max(1, Math.round((z1 - z0) / 0.34));
      for (let a = 0; a < cols; a++) for (let b = 0; b < rows; b++) {
        const sx = x0 + ((a + 0.5) * (x1 - x0)) / cols;
        const sz = z0 + ((b + 0.5) * (z1 - z0)) / rows;
        sg.puff(sx, y + 0.06 + 0.11, sz, 0.15, r2() < 0.5 ? '#d8c49c' : '#cdb68c', 0.62, 0.12, Math.floor(r2() * 99), 1);
        if ((a + b) % 2 === 0) sg.puff(sx + 0.04, y + 0.06 + 0.3, sz - 0.03, 0.14, '#ddcba6', 0.6, 0.12, Math.floor(r2() * 99), 1);
      }
      const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
      this.sacks.push(mat);
      this.group.add(mesh(sg.build(), mat, true));
    }

    // ---- Lamps: two by each wheel, lit as it wakes, and the mill's windows for the end.
    const lamps: [number, number, number, number][] = [
      // x, z, owner wheel, base height
      [3.9, 4.3, 0, 1.45], [6.6, 4.3, 0, 1.45],
      [1.75, 8.7, 1, 1.45], [0.25, 7.5, 1, 1.7],
      [6.25, 9.8, 2, 1.45], [6.25, 12.7, 2, 1.45],
    ];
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
    const wg = new GeoBuilder();
    for (const x of [7.7, 8.9]) {
      wg.box(x - 0.17, 1.95, 3.1, x + 0.17, 2.25, 3.13, '#ffffff');
      wg.box(x - 0.17, 1.35, 3.1, x + 0.17, 1.62, 3.13, '#ffffff');
    }
    wg.box(9.25, 1.9, 1.6, 9.28, 2.2, 2.1, '#ffffff');
    this.windows = new THREE.MeshBasicMaterial({ color: P.window });
    this.group.add(mesh(wg.build(), this.windows, false));

    // ---- Floating debris: planks and barrels, carried by the water.
    const r3 = mulberry(77);
    for (let k = 0; k < 18; k++) {
      const inPond = k < 11;
      const x = inPond ? 1 + r3() * 5 : 1 + r3() * 8;
      const z = inPond ? 0.8 + r3() * 2.8 : 5 + r3() * 7.5;
      this.debris.push({ x, z, vx: 0, vz: 0, yaw: r3() * 6.28, spin: 0, y: 0, kind: k % 3 === 0 ? 1 : 0, phase: r3() * 6.28 });
    }
    const plankGeo = new THREE.BoxGeometry(0.42, 0.045, 0.1);
    const barrelGeo = new THREE.CylinderGeometry(0.1, 0.1, 0.26, 10);
    barrelGeo.rotateZ(Math.PI / 2);
    this.planks = new THREE.InstancedMesh(plankGeo, new THREE.MeshLambertMaterial({ color: '#8a6446' }), this.debris.length);
    this.barrels = new THREE.InstancedMesh(barrelGeo, new THREE.MeshLambertMaterial({ color: '#7d5a3c' }), this.debris.length);
    for (const im of [this.planks, this.barrels]) {
      im.castShadow = true;
      im.frustumCulled = false;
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
    let pi = 0;
    let bi = 0;
    for (const p of this.debris) {
      const k = at(p.x, p.z);
      const floating = d[k] > 0.06;
      if (floating) {
        sim.velocity(k % nx, Math.floor(k / nx), this.v);
        const drag = Math.min(1, dt * 2.5);
        p.vx += (this.v.x * 0.9 - p.vx) * drag;
        p.vz += (this.v.z * 0.9 - p.vz) * drag;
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
      if (b[kx] < surface - 0.04 && nxp > 0.3 && nxp < WIDTH - 0.3) p.x = nxp;
      else p.vx *= -0.3;
      if (b[kz] < surface - 0.04 && nzp > 0.3 && nzp < DEPTH - 0.3) p.z = nzp;
      else p.vz *= -0.3;
      p.yaw += p.spin * dt;
      const k2 = at(p.x, p.z);
      const targetY = d[k2] > 0.06 ? b[k2] + d[k2] - 0.01 + Math.sin(time * 2 + p.phase) * 0.008 : b[k2] + (p.kind ? 0.1 : 0.022);
      p.y += (targetY - p.y) * Math.min(1, dt * 8);
      this.e.set(Math.sin(time * 1.7 + p.phase) * 0.06 * (floating ? 1 : 0), p.yaw, Math.cos(time * 1.3 + p.phase) * 0.05 * (floating ? 1 : 0));
      this.q.setFromEuler(this.e);
      this.m.compose(new THREE.Vector3(p.x, p.y, p.z), this.q, new THREE.Vector3(1, 1, 1));
      if (p.kind === 0) this.planks.setMatrixAt(pi++, this.m);
      else this.barrels.setMatrixAt(bi++, this.m);
    }
    this.planks.count = pi;
    this.barrels.count = bi;
    this.planks.instanceMatrix.needsUpdate = true;
    this.barrels.instanceMatrix.needsUpdate = true;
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
    this.debris.forEach((p, k) => {
      const inPond = k < 11;
      p.x = inPond ? 1 + r3() * 5 : 1 + r3() * 8;
      p.z = inPond ? 0.8 + r3() * 2.8 : 5 + r3() * 7.5;
      p.yaw = r3() * 6.28;
      r3();
      p.vx = p.vz = p.spin = 0;
    });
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

