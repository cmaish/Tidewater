import * as THREE from 'three';
import type { CompiledDistrict } from '../data/compile';
import { waterNormalTexture } from './waterNormals';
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
    uniforms: { ...global, ...district, ...uniforms, tWaterNormal: { value: waterNormalTexture() } },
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
varying float vViewZ;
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
  vec4 mv = viewMatrix * wp;
  vViewZ = -mv.z;
  gl_Position = projectionMatrix * mv;
}`,
    fragmentShader: /* glsl */ `
${COMMON_GLSL}
uniform vec4 uRipples[${MAX_RIPPLES}];
uniform vec4 uImpacts[${MAX_RIPPLES}];
uniform mat4 projectionMatrix;
uniform sampler2D tOpaque;
uniform sampler2D tDepth;
uniform sampler2D tAO;
uniform sampler2D tWaterNormal;
uniform float uAOAmount;
uniform vec2 uResolution;
uniform vec2 uCamNearFar;
uniform float uPxPerUnit;
varying vec3 vWorld;
varying vec3 vNormal;
varying float vDepth;
varying float vSide;
varying float vLevel;
varying float vWavy;
varying float vViewZ;

// Distance from the camera plane to the opaque scene at a screen position (orthographic depth is linear).
float sceneDist(vec2 uv) {
  return texture2D(tDepth, uv).r * (uCamNearFar.y - uCamNearFar.x) + uCamNearFar.x;
}

vec3 opaqueAt(vec2 uv) {
  return texture2D(tOpaque, uv).rgb * mix(1.0, texture2D(tAO, uv).r, uAOAmount);
}

// Wave slopes (d/dx, d/dz): three scrolling layers of the wave texture at different scales and headings,
// plus ripple rings from gates and pours.
vec2 slopes(vec2 p, out float height) {
  float t = uTime;
  vec4 a = texture2D(tWaterNormal, p * 0.21 + vec2(t * 0.018, t * 0.011));
  vec4 b = texture2D(tWaterNormal, mat2(0.8, -0.6, 0.6, 0.8) * p * 0.37 + vec2(-t * 0.021, t * 0.027));
  vec4 c = texture2D(tWaterNormal, mat2(-0.5, 0.87, -0.87, -0.5) * p * 0.93 + vec2(t * 0.047, -t * 0.036));
  vec2 s = (a.rg * 2.0 - 1.0) * 0.21 * 1.0;
  s += mat2(0.8, 0.6, -0.6, 0.8) * (b.rg * 2.0 - 1.0) * 0.37 * 0.75;
  s += mat2(-0.5, -0.87, 0.87, -0.5) * (c.rg * 2.0 - 1.0) * 0.93 * 0.32;
  height = (a.b + b.b * 0.6 + c.b * 0.25) / 1.85;
  s *= vWavy;
  for (int i = 0; i < ${MAX_RIPPLES}; i++) {
    vec4 r = uRipples[i];
    float age = t - r.z;
    if (age < 0.0 || age > 4.0 || r.w <= 0.0) continue;
    vec2 d = p - r.xy;
    float dist = length(d);
    float front = age * 0.9;
    float env = exp(-age * 0.9) * smoothstep(front + 0.3, front, dist) * smoothstep(0.0, 0.2, dist);
    s += d / max(dist, 1e-3) * cos((dist - front) * 22.0) * env * r.w * 1.6;
  }
  return s;
}

// What the sky looks like in a direction, with the sun's glow.
vec3 skyColour(vec3 R) {
  vec3 sky = mix(uSkyHorizon, uSkyTop, smoothstep(-0.05, 0.65, R.y));
  float sd = max(dot(R, normalize(uSunDir)), 0.0);
  sky += uSunColor * (pow(sd, 6.0) * 0.25);
  return sky;
}

float schlick(float c) {
  return 0.02 + 0.98 * pow(1.0 - c, 5.0);
}

void main() {
  if (vDepth < 0.003) discard;
  vec2 suv = gl_FragCoord.xy / uResolution;
  vec2 uvPerUnit = vec2(uPxPerUnit) / uResolution;
  vec3 V = normalize(cameraPosition - vWorld);
  vec3 L = normalize(uSunDir);
  float lightLevel = (0.6 + 0.4 * clamp(L.y * 1.6, 0.0, 1.0)) * (1.0 - uLantern * 0.35);
  // Absorption per world unit of water (red goes first, then green: clear water turns teal, then blue-green),
  // and the colour light scatters back out of the depths.
  vec3 sigma = vec3(0.55, 0.15, 0.1);
  vec3 scatter = uDeep * (0.55 + 0.45 * uSunColor) * lightLevel * 0.95;

  if (vSide > 0.5) {
    // The glass tank: look through the water body at the basin behind it.
    float below = vLevel - vWorld.y;
    vec2 wob = vec2(twNoise(vWorld.xy * 3.0 + uTime * 0.3), twNoise(vWorld.zy * 3.0 - uTime * 0.25)) - 0.5;
    vec2 uv = suv + wob * 0.06 * uvPerUnit;
    float thick = max(sceneDist(uv) - vViewZ, 0.0);
    thick = min(thick, 8.0) + below * 0.6;
    vec3 trans = exp(-sigma * thick * 0.8);
    vec3 c = mix(scatter * mix(1.0, 0.55, smoothstep(0.0, 2.5, below)), opaqueAt(uv), trans);
    // Light shafts falling through the body.
    float rays = twNoise(vec2(vWorld.x + vWorld.z, vWorld.y * 0.25) * 3.0 + uTime * 0.15);
    c += uSunColor * pow(rays, 3.0) * 0.1 * exp(-below * 0.8) * lightLevel;
    // Glass: a faint sheen and the meniscus line at the top.
    float meniscus = smoothstep(0.03, 0.0, below);
    c = mix(c, vec3(0.92, 0.98, 0.97), meniscus * 0.6);
    float streak = smoothstep(0.93, 1.0, sin((vWorld.x - vWorld.z) * 2.0 + vWorld.y * 1.4) * 0.5 + 0.5) * 0.08;
    gl_FragColor = vec4(c + streak, 1.0);
    return;
  }

  // ---- Surface normal.
  vec2 p = vWorld.xz;
  float hgt;
  vec2 s = slopes(p, hgt);
  // Pour impacts churn the surface.
  float churn = 0.0;
  for (int i = 0; i < ${MAX_RIPPLES}; i++) {
    vec4 im = uImpacts[i];
    if (im.w <= 0.0) continue;
    float dd = length(p - im.xy);
    churn = max(churn, smoothstep(im.z * 1.6, 0.0, dd) * im.w);
  }
  if (churn > 0.0) {
    vec2 q = p * 6.0 + vec2(uTime * 1.7, -uTime * 1.3);
    s += (vec2(twNoise(q), twNoise(q + 17.0)) - 0.5) * churn * 2.2;
  }
  float amp = 0.3;
  vec3 N = normalize(vec3(-s.x * amp, 1.0, -s.y * amp));
  float ndv = max(dot(N, V), 0.0);

  // ---- Refraction: look through the surface at the opaque scene, bent by the waves.
  float zScene = sceneDist(suv);
  float thick0 = max(zScene - vViewZ, 0.0);
  vec3 Nv = (viewMatrix * vec4(N, 0.0)).xyz;
  vec2 uvR = suv + Nv.xy * 0.22 * min(thick0, 1.2) * uvPerUnit;
  float zR = sceneDist(uvR);
  // Never refract something in front of the water into it.
  if (zR < vViewZ) { uvR = suv; zR = zScene; }
  float thick = max(zR - vViewZ, 0.0);
  // Light goes down to what we see and back up along our view.
  float vertical = thick * V.y;
  float path = thick + vertical / max(L.y, 0.5) * 0.5;
  vec3 trans = exp(-sigma * path);
  vec3 under = opaqueAt(uvR);
  vec3 col = mix(scatter, under, trans);

  // ---- Reflection: march the reflected ray across the screen against the depth buffer; sky where it misses.
  // Reflections see the waves more strongly than refraction does (grazing light), so tilt a little further.
  vec3 Nr = normalize(vec3(N.x * 1.7, N.y, N.z * 1.7));
  vec3 R = reflect(-V, Nr);
  R.y = abs(R.y);
  ndv = max(dot(Nr, V), 0.0);
  vec3 refl = skyColour(R);
  vec3 P0 = (viewMatrix * vec4(vWorld, 1.0)).xyz;
  vec3 Rv = (viewMatrix * vec4(R, 0.0)).xyz;
  float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  float stepLen = 0.09;
  float tRay = stepLen * (0.5 + jitter);
  float hit = 0.0;
  vec2 huv = suv;
  for (int i = 0; i < 18; i++) {
    vec3 P = P0 + Rv * tRay;
    vec4 cp = projectionMatrix * vec4(P, 1.0);
    vec2 uv = cp.xy / cp.w * 0.5 + 0.5;
    if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) break;
    float zs = sceneDist(uv);
    float diff = -P.z - zs;
    if (diff > 0.0 && diff < stepLen * 2.5 + 0.08) {
      // Refine between the last two steps.
      float t0 = tRay - stepLen;
      float t1 = tRay;
      for (int j = 0; j < 4; j++) {
        float tm = 0.5 * (t0 + t1);
        vec3 Pm = P0 + Rv * tm;
        vec4 cm = projectionMatrix * vec4(Pm, 1.0);
        vec2 um = cm.xy / cm.w * 0.5 + 0.5;
        if (-Pm.z - sceneDist(um) > 0.0) { t1 = tm; uv = um; } else t0 = tm;
      }
      huv = uv;
      vec2 edge = smoothstep(0.0, 0.06, huv) * smoothstep(1.0, 0.94, huv);
      hit = edge.x * edge.y * (1.0 - smoothstep(0.6, 1.0, tRay / 3.2));
      break;
    }
    tRay += stepLen;
    stepLen *= 1.13;
  }
  if (hit > 0.0) refl = mix(refl, opaqueAt(huv) * 0.92, hit);
  // Physically a 38° view gives only a few per cent of reflection; lift it a little so the walls show.
  float F = clamp(schlick(ndv) * 3.0 + 0.07, 0.0, 1.0);
  col = mix(col, refl, F);

  // ---- Sun: a broad sheen and sharp glitter. The table is lit from behind the camera, so the glitter comes
  // from a virtual sun low in front of us (22° up, opposite the camera): only wave faces tilted toward us catch
  // it, which gives the scattered sparkle the eye expects of sunlit water.
  vec2 away = -normalize(V.xz);
  vec3 Lg = vec3(away * 0.899, 0.438);
  vec3 H = normalize(Lg + V);
  float nh = max(dot(N, H), 0.0);
  float a2 = 0.003;
  float dd = nh * nh * (a2 - 1.0) + 1.0;
  float ggx = a2 / (3.14159 * dd * dd);
  float sunUp = clamp(L.y * 2.5, 0.0, 1.0) * (1.0 - uLantern * 0.7);
  vec3 glint = uSunColor * min(ggx * 0.007, 1.5) * sunUp;
  float sheen = pow(max(dot(N, normalize(L + V)), 0.0), 60.0) * 0.12;
  col += glint + uSunColor * sheen * sunUp;

  // ---- Foam: a lacy line where the water meets walls and steps, and churned water under pours.
  float n1 = twNoise(p * 7.0 + vec2(uTime * 0.31, uTime * 0.22));
  float n2 = twNoise(p * 17.0 - vec2(uTime * 0.4, uTime * 0.17));
  float lace = n1 * 0.65 + n2 * 0.35;
  vec2 gridUv = (vWorld.xz - uGridOrigin) / uGridSize;
  float shore = texture2D(uShoreTex, gridUv).r;
  float contact = (1.0 - smoothstep(0.0, 0.012 + 0.015 * lace, thick0 * V.y)) * 0.6;
  contact *= smoothstep(0.3, 0.12, shore);
  float edgeFoam = max(contact, smoothstep(0.09, 0.0, shore + (lace - 0.5) * 0.08) * 0.7);
  edgeFoam *= smoothstep(0.35, 0.65, lace + edgeFoam * 0.3) * smoothstep(0.0, 0.08, vDepth);
  float foam = max(edgeFoam * 0.8, smoothstep(0.25, 0.75, churn * (0.6 + lace * 0.8)));
  col = mix(col, vec3(0.96, 0.98, 0.97) * (0.55 + 0.45 * uSunColor) * lightLevel * 1.05, clamp(foam, 0.0, 1.0) * 0.85);
  // Soft, transparent edge where the water meets the ground, so the shoreline doesn't cut hard.
  float alpha = smoothstep(0.0, 0.025, thick0 * V.y + 0.004) * smoothstep(0.0, 0.03, vDepth);
  gl_FragColor = vec4(col, alpha);
}`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 2;
  mesh.frustumCulled = false;
  return { mesh, uniforms };
}
