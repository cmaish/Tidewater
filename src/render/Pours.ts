import * as THREE from 'three';
import type { DistrictView } from './DistrictView';
import { MAX_RIPPLES } from './Water';
import { COMMON_GLSL, type GlobalUniforms } from './worldMaterial';

const ROWS = 14;
const GRAVITY = 9.8;
const MAX_DROPS = 320;

/**
 * Water pouring through open gates and over weirs: a curved, streaky sheet from the lip down to the water below,
 * foam and rings where it lands, and a spray of droplets. All pours share one dynamic mesh and one point cloud.
 */
export class Pours {
  readonly mesh: THREE.Mesh;
  readonly drops: THREE.Points;
  private pos: Float32Array;
  private amt: Float32Array;
  private dropPos: Float32Array;
  private dropLife: Float32Array;
  private dropVel: Float32Array;
  private nextDrop = 0;
  private fountainTimer = 0;
  private rippleTimer: number[];
  private dropTimer: number[];
  /** Total pour intensity this frame, for the audio. */
  loudness = 0;
  /** Per-connection intensity 0..1 this frame. */
  readonly intensity: Float32Array;
  private dropUniforms = { uPixel: { value: 1 } };

  constructor(private view: DistrictView, global: GlobalUniforms) {
    const n = view.gates.gates.length;
    this.intensity = new Float32Array(n);
    this.rippleTimer = Array(n).fill(0);
    this.dropTimer = Array(n).fill(0);
    const vertsPer = (ROWS + 1) * 2;
    this.pos = new Float32Array(n * vertsPer * 3);
    this.amt = new Float32Array(n * vertsPer);
    const uv = new Float32Array(n * vertsPer * 2);
    const index: number[] = [];
    for (let c = 0; c < n; c++) {
      const base = c * vertsPer;
      for (let r = 0; r <= ROWS; r++) {
        uv.set([0, r / ROWS, 1, r / ROWS], (base + r * 2) * 2);
        if (r < ROWS) {
          const a = base + r * 2;
          index.push(a, a + 1, a + 3, a, a + 3, a + 2);
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aAmt', new THREE.BufferAttribute(this.amt, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aUv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(index);
    this.mesh = new THREE.Mesh(
      geo,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: { ...global },
        vertexShader: /* glsl */ `
attribute float aAmt;
attribute vec2 aUv;
varying float vAmt;
varying vec2 vUv;
varying vec3 vWorld;
void main() {
  vAmt = aAmt;
  vUv = aUv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`,
        fragmentShader: /* glsl */ `
${COMMON_GLSL}
varying float vAmt;
varying vec2 vUv;
varying vec3 vWorld;
void main() {
  if (vAmt <= 0.001) discard;
  // Streaks running down the sheet, faster lower down.
  float s = twNoise(vec2(vUv.x * 9.0, vUv.y * 2.5 - uTime * 3.2));
  float s2 = twNoise(vec2(vUv.x * 23.0 + 3.0, vUv.y * 5.0 - uTime * 5.0));
  float streak = smoothstep(0.35, 0.85, s * 0.65 + s2 * 0.45);
  float edge = smoothstep(0.0, 0.12, vUv.x) * smoothstep(1.0, 0.88, vUv.x);
  // Lower down the sheet breaks into white water.
  float white = 0.25 + smoothstep(0.2, 0.85, vUv.y) * 0.65 + streak * 0.5;
  vec3 col = mix(uShallow * 1.08, vec3(0.97, 0.995, 1.0), clamp(white, 0.0, 1.0));
  col *= 0.8 + 0.3 * max(uSunDir.y, 0.2);
  col += uSunColor * pow(streak, 3.0) * 0.2;
  // Ragged, foamy edges lower down.
  float rag = twNoise(vec2(vUv.x * 14.0, vUv.y * 6.0 - uTime * 4.0));
  edge *= smoothstep(0.0, 0.25, edge + (rag - 0.5) * 0.4 * vUv.y);
  float a = (0.62 + 0.36 * streak) * edge * clamp(vAmt * 1.2, 0.0, 1.0);
  a *= smoothstep(0.0, 0.06, vUv.y);
  gl_FragColor = vec4(col, a);
}`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;

    this.dropPos = new Float32Array(MAX_DROPS * 3);
    this.dropVel = new Float32Array(MAX_DROPS * 3);
    this.dropLife = new Float32Array(MAX_DROPS);
    const dg = new THREE.BufferGeometry();
    dg.setAttribute('position', new THREE.BufferAttribute(this.dropPos, 3).setUsage(THREE.DynamicDrawUsage));
    dg.setAttribute('aLife', new THREE.BufferAttribute(this.dropLife, 1).setUsage(THREE.DynamicDrawUsage));
    this.drops = new THREE.Points(
      dg,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { ...this.dropUniforms, uSunColor: global.uSunColor },
        vertexShader: /* glsl */ `
attribute float aLife;
uniform float uPixel;
varying float vLife;
void main() {
  vLife = aLife;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = aLife > 0.0 ? uPixel * (3.0 + aLife * 8.0) : 0.0;
}`,
        fragmentShader: /* glsl */ `
uniform vec3 uSunColor;
varying float vLife;
void main() {
  float r = length(gl_PointCoord * 2.0 - 1.0);
  if (r > 1.0) discard;
  gl_FragColor = vec4(mix(vec3(0.94, 0.98, 1.0), uSunColor, 0.2), smoothstep(1.0, 0.2, r) * min(1.0, vLife * 2.5) * 0.9);
}`,
      }),
    );
    this.drops.frustumCulled = false;
    this.drops.renderOrder = 4;
    view.group.add(this.mesh, this.drops);
  }

  /**
   * Update every pour from the current flows (signed, + means a→b) and displayed levels.
   * Coordinates here are district-local (the group carries the district's offset).
   */
  update(dt: number, flows: ArrayLike<number>, time: number, pixelRatio: number): void {
    const view = this.view;
    const net = view.net;
    const levels = view.levels;
    const vertsPer = (ROWS + 1) * 2;
    let impactSlot = 0;
    this.loudness = 0;
    view.gates.gates.forEach((gv, k) => {
      const c = gv.conn;
      const q = flows[c] ?? 0;
      const target = Math.min(1, Math.abs(q) / 1.2);
      // Ease the visual intensity so pours swell and fade rather than pop.
      this.intensity[k] += (target - this.intensity[k]) * Math.min(1, dt * (target > this.intensity[k] ? 10 : 4));
      const amt = this.intensity[k];
      const base = k * vertsPer;
      if (amt < 0.01) {
        this.amt.fill(0, base, base + vertsPer);
        return;
      }
      this.loudness += amt;
      const [a, b] = [net.ends[c * 2], net.ends[c * 2 + 1]];
      const forward = q >= 0;
      const src = forward ? a : b;
      const dst = forward ? b : a;
      const n = gv.normal.clone().multiplyScalar(forward ? 1 : -1);
      const along = new THREE.Vector3(-n.z, 0, n.x);
      const ls = levels[src];
      const ld = Math.max(levels[dst], net.floor[dst]);
      const head = Math.max(0.02, ls - gv.sill);
      // Under a gate panel the jet is thinner; over a weir it is a broad sheet.
      const lip = gv.sill + head * (gv.isGate ? 0.45 : 0.66);
      const drop = Math.max(0, lip - ld);
      const v0 = 0.5 + Math.sqrt(head) * 1.6;
      const tFall = Math.sqrt((2 * Math.max(drop, 0.02)) / GRAVITY);
      const half = gv.width / 2 - 0.04;
      const width = half * (0.55 + 0.45 * Math.min(1, amt * 1.4));
      const start = gv.mouth.clone().addScaledVector(n, -0.12);
      for (let r = 0; r <= ROWS; r++) {
        const u = r / ROWS;
        let x: number;
        let y: number;
        if (u < 0.2) {
          // Over the lip: from the source surface curving down onto the sill.
          const f = u / 0.2;
          x = -0.12 + f * 0.14;
          y = ls + (lip - ls) * f * f;
        } else {
          const tau = ((u - 0.2) / 0.8) * tFall;
          x = 0.02 + v0 * tau;
          y = lip - 0.5 * GRAVITY * tau * tau;
        }
        // The sheet narrows a little as it falls.
        const w = width * (1 - u * 0.15);
        for (const side of [0, 1]) {
          const p = start.clone().addScaledVector(n, x + 0.12).addScaledVector(along, side ? w : -w);
          const i = (base + r * 2 + side) * 3;
          this.pos[i] = p.x;
          this.pos[i + 1] = y;
          this.pos[i + 2] = p.z;
          this.amt[base + r * 2 + side] = amt;
        }
      }
      // Where it lands.
      const landX = 0.02 + v0 * tFall;
      const land = start.clone().addScaledVector(n, landX + 0.12);
      if (impactSlot < MAX_RIPPLES - 2) {
        view.setImpact(impactSlot++, land.x + view.origin[0], land.z + view.origin[1], 0.35 + 0.5 * amt + gv.width * 0.25, Math.min(1, amt * 1.6));
      }
      this.rippleTimer[k] -= dt;
      if (this.rippleTimer[k] <= 0) {
        view.addRipple(land.x + view.origin[0], land.z + view.origin[1], 0.35 * amt, time);
        this.rippleTimer[k] = 0.35 + Math.random() * 0.3;
      }
      this.dropTimer[k] -= dt * (6 + amt * 55) * Math.min(1, drop * 2 + 0.25);
      while (this.dropTimer[k] <= 0) {
        this.dropTimer[k] += 1;
        this.spawnDrop(land, along, n, width, amt, ld);
      }
    });
    (this.mesh.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    (this.mesh.geometry.getAttribute('aAmt') as THREE.BufferAttribute).needsUpdate = true;
    this.updateDrops(dt);
    this.dropUniforms.uPixel.value = pixelRatio;
  }

  /** A fountain jet: droplets thrown up from a point (district-local), `amount` 0..1. */
  fountain(x: number, y: number, z: number, amount: number, dt: number): void {
    this.fountainTimer -= dt * 60 * amount;
    while (this.fountainTimer <= 0) {
      this.fountainTimer += 1;
      const i = this.nextDrop;
      this.nextDrop = (this.nextDrop + 1) % MAX_DROPS;
      const a = Math.random() * Math.PI * 2;
      const r = 0.15 + Math.random() * 0.25;
      this.dropPos.set([x, y, z], i * 3);
      this.dropVel.set([Math.cos(a) * r, 1.3 + Math.random() * 0.35, Math.sin(a) * r], i * 3);
      this.dropLife[i] = 0.32 + Math.random() * 0.12;
    }
  }

  private spawnDrop(land: THREE.Vector3, along: THREE.Vector3, n: THREE.Vector3, width: number, amt: number, y: number): void {
    const i = this.nextDrop;
    this.nextDrop = (this.nextDrop + 1) % MAX_DROPS;
    const s = (Math.random() * 2 - 1) * width;
    this.dropPos[i * 3] = land.x + along.x * s;
    this.dropPos[i * 3 + 1] = y + 0.02;
    this.dropPos[i * 3 + 2] = land.z + along.z * s;
    const out = (Math.random() - 0.3) * 0.8;
    const side = (Math.random() - 0.5) * 0.6;
    this.dropVel[i * 3] = n.x * out + along.x * side;
    this.dropVel[i * 3 + 1] = 0.8 + Math.random() * 1.2 * (0.5 + amt);
    this.dropVel[i * 3 + 2] = n.z * out + along.z * side;
    this.dropLife[i] = 0.35 + Math.random() * 0.35;
  }

  private updateDrops(dt: number): void {
    for (let i = 0; i < MAX_DROPS; i++) {
      if (this.dropLife[i] <= 0) continue;
      this.dropLife[i] -= dt;
      this.dropVel[i * 3 + 1] -= GRAVITY * dt;
      this.dropPos[i * 3] += this.dropVel[i * 3] * dt;
      this.dropPos[i * 3 + 1] += this.dropVel[i * 3 + 1] * dt;
      this.dropPos[i * 3 + 2] += this.dropVel[i * 3 + 2] * dt;
      if (this.dropLife[i] < 0) this.dropLife[i] = 0;
    }
    (this.drops.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    (this.drops.geometry.getAttribute('aLife') as THREE.BufferAttribute).needsUpdate = true;
  }
}
