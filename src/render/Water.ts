import * as THREE from 'three';
import type { CompiledDistrict } from '../data/compile';
import { COMMON_GLSL, type DistrictUniforms, type GlobalUniforms } from './worldMaterial';

export const MAX_RIPPLES = 8;

export interface WaterUniforms {
  /** Expanding rings: x, z, start time, strength. */
  uRipples: { value: THREE.Vector4[] };
  /** Foam where pours land: x, z, radius, strength. */
  uImpacts: { value: THREE.Vector4[] };
}

/**
 * Every basin's water in one mesh: a flat surface per cell (raised to the basin's level in the vertex shader)
 * and, on the outside of the block, glass-tank cross-sections from the basin floor up to the surface.
 */
export function buildWater(cd: CompiledDistrict, global: GlobalUniforms, district: DistrictUniforms): { mesh: THREE.Mesh; uniforms: WaterUniforms } {
  const { grid } = cd;
  const { w, d } = grid;
  const pos: number[] = [];
  const nor: number[] = [];
  const wat: number[] = [];
  const index: number[] = [];
  const push = (x: number, z: number, n: [number, number, number], basin: number, side: number, top: number) => {
    pos.push(x, 0, z);
    nor.push(...n);
    wat.push(basin, side, top, 0);
    return pos.length / 3 - 1;
  };
  for (let z = 0; z < d; z++) {
    for (let x = 0; x < w; x++) {
      const b = grid.basin[z * w + x];
      if (b < 0) continue;
      const a = push(x, z + 1, [0, 1, 0], b, 0, 1);
      const bb = push(x + 1, z + 1, [0, 1, 0], b, 0, 1);
      const c = push(x + 1, z, [0, 1, 0], b, 0, 1);
      const dd = push(x, z, [0, 1, 0], b, 0, 1);
      index.push(a, bb, c, a, c, dd);
      // Glass cross-section on the outside of the block.
      const sideQuad = (p0: [number, number], p1: [number, number], n: [number, number, number]) => {
        const i0 = push(p0[0], p0[1], n, b, 1, 0);
        const i1 = push(p1[0], p1[1], n, b, 1, 0);
        const i2 = push(p1[0], p1[1], n, b, 1, 1);
        const i3 = push(p0[0], p0[1], n, b, 1, 1);
        index.push(i0, i1, i2, i0, i2, i3);
      };
      if (z === 0) sideQuad([x + 1, 0], [x, 0], [0, 0, -1]);
      if (z === d - 1) sideQuad([x, d], [x + 1, d], [0, 0, 1]);
      if (x === 0) sideQuad([0, z], [0, z + 1], [-1, 0, 0]);
      if (x === w - 1) sideQuad([w, z + 1], [w, z], [1, 0, 0]);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('aWater', new THREE.Float32BufferAttribute(wat, 4));
  geo.setIndex(index);
  // Levels move in the shader, so give the culler a generous box.
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(w / 2, 2, d / 2), Math.hypot(w, d));

  const uniforms: WaterUniforms = {
    uRipples: { value: Array.from({ length: MAX_RIPPLES }, () => new THREE.Vector4(0, 0, -100, 0)) },
    uImpacts: { value: Array.from({ length: MAX_RIPPLES }, () => new THREE.Vector4(0, 0, 0, 0)) },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...global, ...district, ...uniforms },
    transparent: true,
    depthWrite: true,
    vertexShader: /* glsl */ `
${COMMON_GLSL}
attribute vec4 aWater;
varying vec3 vWorld;
varying vec3 vNormal;
varying float vDepth;
varying float vSide;
varying float vLevel;
varying float vWavy;
void main() {
  int bi = int(aWater.x + 0.5);
  vec4 B = uBasin[bi];
  float level = min(B.x, uBasinB[bi].x - 0.17);
  float floorY = B.y;
  vec3 p = position;
  float depth = level - floorY;
  if (aWater.y < 0.5) p.y = level;
  else p.y = mix(floorY, level, aWater.z);
  if (depth < 0.003) p.y = floorY - 0.02;
  vec4 wp = modelMatrix * vec4(p, 1.0);
  vWorld = wp.xyz;
  vNormal = normal;
  vDepth = depth;
  vSide = aWater.y;
  vLevel = (modelMatrix * vec4(0.0, level, 0.0, 1.0)).y;
  vWavy = uBasinB[bi].y;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`,
    fragmentShader: /* glsl */ `
${COMMON_GLSL}
uniform vec4 uRipples[${MAX_RIPPLES}];
uniform vec4 uImpacts[${MAX_RIPPLES}];
varying vec3 vWorld;
varying vec3 vNormal;
varying float vDepth;
varying float vSide;
varying float vLevel;
varying float vWavy;

vec2 twHash2(vec2 p) {
  p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
  return fract(sin(p) * 43758.5453);
}

// Distance to the nearest cell edge of an animated Voronoi pattern: thin bright lines where sunlight is focused.
float twWeb(vec2 p, float t) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  float d1 = 8.0;
  float d2 = 8.0;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(float(x), float(y));
      vec2 o = twHash2(i + g);
      o = 0.5 + 0.42 * sin(t + 6.2831 * o);
      float d = length(g + o - f);
      if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) { d2 = d; }
    }
  }
  return d2 - d1;
}

float surfaceHeight(vec2 p) {
  float t = uTime;
  float v = 0.0;
  v += sin(dot(p, vec2(0.8, 0.6)) * 3.1 + t * 1.1) * 0.45;
  v += sin(dot(p, vec2(-0.5, 0.86)) * 4.7 - t * 1.5) * 0.3;
  v += sin(dot(p, vec2(0.2, -0.98)) * 7.3 + t * 1.9) * 0.18;
  v += (twNoise(p * 3.2 + vec2(t * 0.35, -t * 0.25)) - 0.5) * 0.9;
  v *= vWavy;
  for (int i = 0; i < ${MAX_RIPPLES}; i++) {
    vec4 r = uRipples[i];
    float age = t - r.z;
    if (age < 0.0 || age > 4.0 || r.w <= 0.0) continue;
    float dist = length(p - r.xy);
    float front = age * 0.9;
    float env = exp(-age * 0.9) * smoothstep(front + 0.25, front, dist) * smoothstep(0.0, 0.2, dist);
    v += sin((dist - front) * 22.0) * env * r.w * 2.5;
  }
  return v;
}

void main() {
  if (vDepth < 0.003) discard;
  vec3 V = normalize(cameraPosition - vWorld);
  vec2 gridUv = (vWorld.xz - uGridOrigin) / uGridSize;
  float shore = texture2D(uShoreTex, gridUv).r;
  float deep = 1.0 - exp(-vDepth * 0.75);
  vec3 body = mix(uShallow, uDeep, deep);
  if (vSide > 0.5) {
    // The glass tank: water body seen from the side, darker with depth below the surface.
    float below = vLevel - vWorld.y;
    vec3 c = mix(uShallow * 0.95, uDeep * 0.8, smoothstep(0.0, 2.2, below));
    float rays = twNoise(vec2(vWorld.x + vWorld.z, vWorld.y * 0.3) * 3.0 + uTime * 0.2);
    c += uSunColor * pow(rays, 3.0) * 0.08 * exp(-below);
    float meniscus = smoothstep(0.035, 0.0, below);
    c = mix(c, vec3(0.92, 0.98, 0.97), meniscus * 0.7);
    float streak = smoothstep(0.92, 1.0, sin((vWorld.x - vWorld.z) * 2.0 + vWorld.y * 1.4) * 0.5 + 0.5) * 0.12;
    float a = 0.62 + smoothstep(0.0, 2.0, below) * 0.18 + meniscus * 0.2;
    gl_FragColor = vec4(c + streak, a);
    return;
  }
  // Surface normal from an animated height field.
  vec2 p = vWorld.xz;
  float e = 0.04;
  float h0 = surfaceHeight(p);
  float hx = surfaceHeight(p + vec2(e, 0.0));
  float hz = surfaceHeight(p + vec2(0.0, e));
  float amp = 0.035;
  vec3 N = normalize(vec3(-(hx - h0) / e * amp, 1.0, -(hz - h0) / e * amp));
  vec3 R = reflect(-V, N);
  vec3 sky = mix(uSkyHorizon, uSkyTop, smoothstep(-0.05, 0.7, R.y));
  // Fake reflections: near walls and houses the surface reflects their warm stone, not the sky.
  vec3 wallRefl = vec3(0.62, 0.55, 0.46) * (0.55 + 0.45 * uSunColor);
  sky = mix(sky, wallRefl, (1.0 - smoothstep(0.0, 0.45, shore)) * 0.45);
  float ndv = max(dot(N, V), 0.0);
  float fres = 0.08 + 0.45 * pow(1.0 - ndv, 3.0);
  vec3 col = mix(body, sky, fres);
  float alpha = mix(0.5, 0.9, deep) + fres * 0.2;
  // Caustic web: drifting light lines, warped by slow noise so they wander, anti-aliased by their footprint
  // and faded out where the pattern is too fine to resolve (zoomed far out).
  vec2 wp = p * 1.2 + N.xz * 2.5;
  wp += (vec2(twNoise(p * 0.8 + uTime * 0.07), twNoise(p * 0.8 + 5.3 - uTime * 0.06)) - 0.5) * 0.9;
  float fw = max(fwidth(wp.x), fwidth(wp.y));
  float web = twWeb(wp + vec2(uTime * 0.04, -uTime * 0.025), uTime * 0.5);
  float web2 = twWeb(wp * 1.9 + vec2(3.1, 1.7) - vec2(uTime * 0.035, uTime * 0.05), uTime * 0.65 + 2.0);
  float lw = 0.045 + fw * 1.2;
  float lines = smoothstep(lw, lw * 0.15, web) * 0.8 + smoothstep(lw * 0.8, 0.0, web2) * 0.3;
  lines *= 1.0 - smoothstep(0.1, 0.3, fw);
  lines *= (0.5 + 0.5 * smoothstep(0.0, 0.3, vDepth)) * (0.75 + 0.25 * clamp(uSunDir.y * 2.0, 0.0, 1.0)) * (1.0 - uLantern * 0.55);
  col = mix(col, vec3(0.93, 1.0, 0.98) * (0.82 + 0.18 * uSunColor), clamp(lines, 0.0, 1.0) * 0.55);
  alpha = min(1.0, alpha + lines * 0.2);
  // Sun glints: a soft sheen and a sparkle.
  float sd = max(dot(R, normalize(uSunDir)), 0.0);
  float sparkle = smoothstep(0.62, 0.9, twNoise(p * 26.0 + uTime * vec2(1.3, -0.9)));
  // Tiny star glints scattered over the surface, twinkling.
  vec2 sc = floor(p * 11.0);
  float sh = twHash(sc + floor(uTime * 1.3) * 0.37);
  vec2 sf = fract(p * 11.0) - 0.5;
  float star = step(0.965, sh) * smoothstep(0.16, 0.0, length(sf)) * (0.5 + 0.5 * sin(uTime * 6.0 + sh * 40.0));
  vec3 glint = uSunColor * (pow(sd, 24.0) * 0.22 + pow(sd, 260.0) * 2.4 * (0.4 + sparkle) + star * 0.9 * (1.0 - uLantern * 0.6));
  col += glint;
  alpha = min(1.0, alpha + length(glint) * 0.3);
  // Soft foam where the water meets walls, and where pours land.
  float n = twNoise(p * 9.0 + uTime * vec2(0.4, 0.3));
  float foam = smoothstep(0.13, 0.02, shore + (n - 0.5) * 0.09) * (0.55 + 0.25 * sin(uTime * 1.3 + p.x * 3.0));
  for (int i = 0; i < ${MAX_RIPPLES}; i++) {
    vec4 im = uImpacts[i];
    if (im.w <= 0.0) continue;
    float dd = length(p - im.xy);
    float f = smoothstep(im.z, im.z * 0.2, dd + (n - 0.5) * 0.15) * im.w;
    foam = max(foam, f);
  }
  foam *= smoothstep(0.0, 0.05, vDepth);
  col = mix(col, vec3(0.97, 0.99, 0.98) * (0.75 + 0.25 * uSunColor), foam * 0.85);
  alpha = max(alpha, foam * 0.9);
  // Thin water at the very end of a drain fades out.
  alpha *= smoothstep(0.0, 0.05, vDepth);
  gl_FragColor = vec4(col, alpha);
}`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 2;
  mesh.frustumCulled = false;
  return { mesh, uniforms };
}
