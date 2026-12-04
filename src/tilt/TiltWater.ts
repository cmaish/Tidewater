import * as THREE from 'three';
import { waterNormalTexture } from '../render/waterNormals';
import type { GlobalUniforms } from '../render/worldMaterial';
import type { TiltSim } from './TiltSim';

const DRY = 0.004;

/**
 * The tilt table's water: one vertex per simulation cell, moved every frame to the simulated surface, shaded like
 * the main game's water (refraction through the scene behind it, absorption by thickness, screen-space
 * reflections, glitter) plus white water wherever it runs fast.
 */
export class TiltWater {
  readonly mesh: THREE.Mesh;
  private pos: THREE.BufferAttribute;
  private nor: THREE.BufferAttribute;
  private info: THREE.BufferAttribute;
  private surf: Float32Array;
  private v = { x: 0, z: 0 };

  constructor(
    private sim: TiltSim,
    global: GlobalUniforms,
  ) {
    const { nx, nz, dx } = sim;
    const n = nx * nz;
    this.surf = new Float32Array(n);
    const geo = new THREE.BufferGeometry();
    const p = new Float32Array(n * 3);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i;
      p[k * 3] = (i + 0.5) * dx;
      p[k * 3 + 2] = (j + 0.5) * dx;
    }
    this.pos = new THREE.BufferAttribute(p, 3).setUsage(THREE.DynamicDrawUsage);
    this.nor = new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage);
    // x = depth, y = speed.
    this.info = new THREE.BufferAttribute(new Float32Array(n * 2), 2).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', this.pos);
    geo.setAttribute('normal', this.nor);
    geo.setAttribute('aInfo', this.info);
    const idx: number[] = [];
    for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i;
      idx.push(a, a + nx, a + 1, a + 1, a + nx, a + nx + 1);
    }
    geo.setIndex(idx);
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3((nx * dx) / 2, 1, (nz * dx) / 2), Math.hypot(nx, nz) * dx);
    const mat = new THREE.ShaderMaterial({
      uniforms: { ...global, tWaterNormal: { value: waterNormalTexture() } },
      transparent: true,
      depthWrite: true,
      vertexShader: VERT,
      fragmentShader: FRAG,
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    this.update();
  }

  /** Copy the simulated surface into the mesh. */
  update(): void {
    const { sim, surf } = this;
    const { nx, nz, dx, b, d } = sim;
    const p = this.pos.array as Float32Array;
    const nr = this.nor.array as Float32Array;
    const inf = this.info.array as Float32Array;
    // Surface per cell: wet cells their own; dry cells borrow the highest wet neighbour's, so the shoreline
    // falls between them (and the sheet tucks into walls) instead of dropping to the bed.
    for (let k = 0; k < nx * nz; k++) surf[k] = d[k] > DRY ? b[k] + d[k] : -1e3;
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i;
      let y = surf[k];
      if (y < -100) {
        if (i > 0) y = Math.max(y, surf[k - 1]);
        if (i < nx - 1) y = Math.max(y, surf[k + 1]);
        if (j > 0) y = Math.max(y, surf[k - nx]);
        if (j < nz - 1) y = Math.max(y, surf[k + nx]);
        if (y < -100) y = b[k] - 0.05;
      }
      p[k * 3 + 1] = y;
      inf[k * 2] = d[k] > DRY ? d[k] : 0;
      const vel = d[k] > DRY ? sim.velocity(i, j, this.v) : null;
      inf[k * 2 + 1] = vel ? Math.hypot(vel.x, vel.z) : 0;
    }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i;
      const y = p[k * 3 + 1];
      const yl = i > 0 && inf[(k - 1) * 2] > 0 ? p[(k - 1) * 3 + 1] : y;
      const yr = i < nx - 1 && inf[(k + 1) * 2] > 0 ? p[(k + 1) * 3 + 1] : y;
      const yu = j > 0 && inf[(k - nx) * 2] > 0 ? p[(k - nx) * 3 + 1] : y;
      const yd = j < nz - 1 && inf[(k + nx) * 2] > 0 ? p[(k + nx) * 3 + 1] : y;
      const gx = (yr - yl) / (2 * dx);
      const gz = (yd - yu) / (2 * dx);
      const l = Math.hypot(gx, 1, gz);
      nr[k * 3] = -gx / l;
      nr[k * 3 + 1] = 1 / l;
      nr[k * 3 + 2] = -gz / l;
    }
    this.pos.needsUpdate = true;
    this.nor.needsUpdate = true;
    this.info.needsUpdate = true;
  }
}

const VERT = /* glsl */ `
attribute vec2 aInfo;
varying vec3 vWorld;
varying vec3 vNormal;
varying float vDepth;
varying float vSpeed;
varying float vViewZ;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  vNormal = normal;
  vDepth = aInfo.x;
  vSpeed = aInfo.y;
  vec4 mv = viewMatrix * wp;
  vViewZ = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;

const FRAG = /* glsl */ `
uniform mat4 projectionMatrix;
uniform sampler2D tOpaque;
uniform sampler2D tDepth;
uniform sampler2D tAO;
uniform sampler2D tWaterNormal;
uniform float uAOAmount;
uniform vec2 uResolution;
uniform vec2 uCamNearFar;
uniform float uPxPerUnit;
uniform float uTime;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSkyTop;
uniform vec3 uSkyHorizon;
uniform vec3 uDeep;
uniform float uLantern;
varying vec3 vWorld;
varying vec3 vNormal;
varying float vDepth;
varying float vSpeed;
varying float vViewZ;

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
float sceneDist(vec2 uv) { return texture2D(tDepth, uv).r * (uCamNearFar.y - uCamNearFar.x) + uCamNearFar.x; }
vec3 opaqueAt(vec2 uv) { return texture2D(tOpaque, uv).rgb * mix(1.0, texture2D(tAO, uv).r, uAOAmount); }
vec3 skyColour(vec3 R) {
  vec3 sky = mix(uSkyHorizon, uSkyTop, smoothstep(-0.05, 0.65, R.y));
  return sky + uSunColor * pow(max(dot(R, normalize(uSunDir)), 0.0), 6.0) * 0.25;
}

void main() {
  if (vDepth < ${DRY}) discard;
  vec2 suv = gl_FragCoord.xy / uResolution;
  vec2 uvPerUnit = vec2(uPxPerUnit) / uResolution;
  vec3 V = normalize(cameraPosition - vWorld);
  vec3 L = normalize(uSunDir);
  float t = uTime;
  vec2 p = vWorld.xz;
  // Ripples: the wave texture, scrolled faster and stronger where the water runs.
  float run = clamp(vSpeed * 0.32, 0.0, 1.0);
  vec2 s = (texture2D(tWaterNormal, p * 0.3 + vec2(t * 0.02, t * 0.013)).rg * 2.0 - 1.0) * 0.3;
  s += (texture2D(tWaterNormal, mat2(0.8, -0.6, 0.6, 0.8) * p * 0.9 + vec2(-t * 0.05, t * 0.06) * (1.0 + run * 3.0)).rg * 2.0 - 1.0) * (0.3 + run * 0.5);
  vec3 N = normalize(normalize(vNormal) + vec3(-s.x, 0.0, -s.y) * 0.25);
  float lightLevel = (0.6 + 0.4 * clamp(L.y * 1.6, 0.0, 1.0)) * (1.0 - uLantern * 0.35);
  vec3 sigma = vec3(0.55, 0.15, 0.1);
  vec3 scatter = uDeep * (0.55 + 0.45 * uSunColor) * lightLevel * 0.95;

  // Refraction and absorption.
  float zScene = sceneDist(suv);
  float thick0 = max(zScene - vViewZ, 0.0);
  vec3 Nv = (viewMatrix * vec4(N, 0.0)).xyz;
  vec2 uvR = suv + Nv.xy * 0.22 * min(thick0, 1.2) * uvPerUnit;
  float zR = sceneDist(uvR);
  if (zR < vViewZ) { uvR = suv; zR = zScene; }
  float thick = max(zR - vViewZ, 0.0);
  float path = thick + thick * V.y / max(L.y, 0.5) * 0.5;
  vec3 col = mix(scatter, opaqueAt(uvR), exp(-sigma * path));

  // Reflections: march across the depth buffer, sky where nothing is hit.
  vec3 Nr = normalize(vec3(N.x * 1.5, N.y, N.z * 1.5));
  vec3 R = reflect(-V, Nr);
  R.y = abs(R.y);
  vec3 refl = skyColour(R);
  vec3 P0 = (viewMatrix * vec4(vWorld, 1.0)).xyz;
  vec3 Rv = (viewMatrix * vec4(R, 0.0)).xyz;
  float stepLen = 0.09;
  float tr = stepLen * (0.5 + hash(gl_FragCoord.xy));
  for (int i = 0; i < 16; i++) {
    vec3 P = P0 + Rv * tr;
    vec4 cp = projectionMatrix * vec4(P, 1.0);
    vec2 uv = cp.xy / cp.w * 0.5 + 0.5;
    if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) break;
    float diff = -P.z - sceneDist(uv);
    if (diff > 0.0 && diff < stepLen * 2.5 + 0.08) {
      vec2 edge = smoothstep(0.0, 0.06, uv) * smoothstep(1.0, 0.94, uv);
      refl = mix(refl, opaqueAt(uv) * 0.92, edge.x * edge.y * (1.0 - smoothstep(0.6, 1.0, tr / 3.0)));
      break;
    }
    tr += stepLen;
    stepLen *= 1.13;
  }
  float ndv = max(dot(Nr, V), 0.0);
  float F = clamp((0.02 + 0.98 * pow(1.0 - ndv, 5.0)) * 3.0 + 0.07, 0.0, 1.0);
  col = mix(col, refl, F);

  // Glitter from a low virtual sun in front of us.
  vec2 away = -normalize(V.xz);
  vec3 H = normalize(vec3(away * 0.899, 0.438) + V);
  float nh = max(dot(N, H), 0.0);
  float a2 = 0.003;
  float dd = nh * nh * (a2 - 1.0) + 1.0;
  col += uSunColor * min(a2 / (3.14159 * dd * dd) * 0.007, 1.5) * clamp(L.y * 2.5, 0.0, 1.0);

  // White water: where it runs fast, tumbles over a sill or thins out at the edge.
  float lace = noise(p * 7.0 + vec2(t * 0.5, -t * 0.4) * (1.0 + run * 4.0)) * 0.65 + noise(p * 17.0 - t * 0.6) * 0.35;
  float whitewater = smoothstep(0.75, 1.2, run * 0.85 + lace * 0.5) * smoothstep(0.0, 0.05, vDepth) * (0.3 + 0.7 * smoothstep(0.35, 0.75, lace));
  whitewater += (1.0 - smoothstep(0.0, 0.012 + lace * 0.02, vDepth)) * 0.3 * lace;
  whitewater += (1.0 - smoothstep(0.0, 0.012 + 0.015 * lace, thick0 * V.y)) * 0.35;
  col = mix(col, vec3(0.96, 0.98, 0.97) * (0.55 + 0.45 * uSunColor) * lightLevel * 1.05, clamp(whitewater, 0.0, 1.0) * 0.72);
  float alpha = smoothstep(${DRY.toFixed(3)}, 0.02, vDepth) * smoothstep(0.0, 0.02, thick0 * V.y + 0.004);
  gl_FragColor = vec4(col, alpha);
}`;
