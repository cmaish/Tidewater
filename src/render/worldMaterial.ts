import * as THREE from 'three';
import { TEX, placeholderArray } from './materialTextures';

/** Maximum basins per district the shaders know about. */
export const MAX_BASINS = 24;
export const MAX_BEATS = 8;

/** Uniforms shared by every material in the scene (time, sun, water tints). */
export interface GlobalUniforms {
  uTime: { value: number };
  uSunDir: { value: THREE.Vector3 };
  uSunColor: { value: THREE.Color };
  uShallow: { value: THREE.Color };
  uDeep: { value: THREE.Color };
  uSkyTop: { value: THREE.Color };
  uSkyHorizon: { value: THREE.Color };
  uLantern: { value: number };
  /** Device pixels per world unit on screen (for sprites sized in world units). */
  uPxPerUnit: { value: number };
  /** The opaque scene behind the transparent layer: colour, depth and ambient occlusion (see PostFX). */
  tOpaque: { value: THREE.Texture | null };
  tDepth: { value: THREE.Texture | null };
  tAO: { value: THREE.Texture | null };
  uAOAmount: { value: number };
  /** Render target size in device pixels. */
  uResolution: { value: THREE.Vector2 };
  uCamNearFar: { value: THREE.Vector2 };
  /** Painted material detail (texture arrays, see materialTextures.ts): colour, and normal + cavity. */
  tAlbedo: { value: THREE.Texture };
  tRelief: { value: THREE.Texture };
}

/** Uniforms for one district: where its grid is, and the live state of its basins. */
export interface DistrictUniforms {
  uCellTex: { value: THREE.DataTexture };
  uShoreTex: { value: THREE.DataTexture };
  uGridOrigin: { value: THREE.Vector2 };
  uGridSize: { value: THREE.Vector2 };
  /** Per basin: level, floor, dry front, high-water mark. */
  uBasin: { value: THREE.Vector4[] };
  /** Per basin: cover (slab) height or 1e4, unused, unused, unused. */
  uBasinB: { value: THREE.Vector4[] };
  /** Per beat: restored (0..1), unused... */
  uBeat: { value: THREE.Vector4[] };
  /** Drying wave for the finale: origin x, z, radius, active (0/1). */
  uWave: { value: THREE.Vector4 };
}

export function makeGlobalUniforms(): GlobalUniforms {
  return {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0.4, 0.8, 0.3).normalize() },
    uSunColor: { value: new THREE.Color('#fff1da') },
    uShallow: { value: new THREE.Color('#8fd3c4') },
    uDeep: { value: new THREE.Color('#2a6278') },
    uSkyTop: { value: new THREE.Color('#bcd8e0') },
    uSkyHorizon: { value: new THREE.Color('#f6e7cf') },
    uLantern: { value: 0 },
    uPxPerUnit: { value: 40 },
    tOpaque: { value: null },
    tDepth: { value: null },
    tAO: { value: null },
    uAOAmount: { value: 1 },
    uResolution: { value: new THREE.Vector2(1, 1) },
    uCamNearFar: { value: new THREE.Vector2(0.1, 400) },
    tAlbedo: { value: placeholderArray(186, 186, 186) },
    tRelief: { value: placeholderArray(128, 128, 255) },
  };
}

/** GLSL shared by the world and water shaders: grid lookups and noise. */
export const COMMON_GLSL = /* glsl */ `
uniform sampler2D uCellTex;
uniform sampler2D uShoreTex;
uniform vec2 uGridOrigin;
uniform vec2 uGridSize;
uniform vec4 uBasin[${MAX_BASINS}];
uniform vec4 uBasinB[${MAX_BASINS}];
uniform vec4 uBeat[${MAX_BEATS}];
uniform vec4 uWave;
uniform float uTime;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uShallow;
uniform vec3 uDeep;
uniform vec3 uSkyTop;
uniform vec3 uSkyHorizon;
uniform float uLantern;

// Basin index (or -1) and beat index (or -1) of the cell under a world position.
ivec2 twCell(vec2 xz) {
  vec2 g = xz - uGridOrigin;
  if (g.x < 0.0 || g.y < 0.0 || g.x >= uGridSize.x || g.y >= uGridSize.y) return ivec2(-1);
  vec4 c = texelFetch(uCellTex, ivec2(floor(g)), 0);
  return ivec2(int(c.r * 255.0 + 0.5) - 1, int(c.g * 255.0 + 0.5) - 1);
}

float twHash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float twNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(twHash(i), twHash(i + vec2(1.0, 0.0)), u.x), mix(twHash(i + vec2(0.0, 1.0)), twHash(i + vec2(1.0, 1.0)), u.x), u.y);
}

float twFbm(vec2 p) {
  return twNoise(p) * 0.55 + twNoise(p * 2.13 + 7.1) * 0.3 + twNoise(p * 4.37 + 3.7) * 0.15;
}

vec2 twHash2(vec2 p) {
  p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
  return fract(sin(p) * 43758.5453);
}

// Distance to the nearest cell edge of an animated Voronoi pattern.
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

// Caustics: sunlight focused by the waves into a drifting web of bright lines. fw is the pattern's screen
// footprint, used to soften the lines and fade them out where they are too fine to draw.
float twCaustic(vec2 p, float t, float fw) {
  vec2 w = p + (vec2(twNoise(p * 0.7 + t * 0.08), twNoise(p * 0.7 + 4.1 - t * 0.07)) - 0.5) * 0.7;
  float e1 = twWeb(w * 2.1 + vec2(t * 0.05, -t * 0.03), t * 0.55);
  float e2 = twWeb(w * 3.4 + vec2(2.1, 5.3) - vec2(t * 0.04, t * 0.06), t * 0.7 + 1.7);
  float lw = 0.07 + fw * 3.0;
  float c = smoothstep(lw, 0.0, e1) * 0.85 + smoothstep(lw * 0.85, 0.0, e2) * 0.55;
  return c * (1.0 - smoothstep(0.1, 0.3, fw));
}
`;

/**
 * The district material: vertex-coloured Lambert with world-space effects added in the shader.
 * - Surfaces under the current water level are tinted by depth and get caustics.
 * - Surfaces between the water and the basin's high-water mark are wet and muddy until the dry front passes.
 * - Everything in a beat's area is faded until the beat is restored, then blooms back to full colour.
 * - The diorama's cut-away sides are drawn as earth strata.
 */
export const MAX_GATES = 24;

/** Per house: shutters open (0..1), window light (0..1), unused, unused. */
export const MAX_HOUSES = 32;
export interface HouseUniforms {
  uHouse: { value: THREE.Vector4[] };
}

export interface GateUniforms {
  /** Per gate: panel lift, wheel angle, highlight (0..1), shimmer (0..1). */
  uGate: { value: THREE.Vector4[] };
}

export function makeWorldMaterial(
  global: GlobalUniforms,
  district: DistrictUniforms,
  opts: { instanced?: boolean; gates?: GateUniforms; houses?: HouseUniforms } = {},
): THREE.MeshLambertMaterial {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const gates = opts.gates;
  const houses = opts.houses;
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, global, district, gates ?? {}, houses ?? {});
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
attribute vec2 aParams;
varying vec3 vTwWorld;
varying vec3 vTwNormal;
varying vec2 vTwParams;
${gates ? `attribute vec4 aExtra;
uniform vec4 uGate[${MAX_GATES}];
varying float vTwGlow;` : ''}
${houses ? `attribute vec4 aExtra;
uniform vec4 uHouse[${MAX_HOUSES}];
varying float vTwGlow;` : ''}`,
      )
      .replace(
        '#include <begin_vertex>',
        gates
          ? /* glsl */ `#include <begin_vertex>
{
  // aExtra: x = gate index, y = part (0 frame, 1 panel, 2 wheel), zw = wheel pivot (x, z).
  vec4 G = uGate[int(aExtra.x + 0.5)];
  vTwGlow = aExtra.y > 0.5 ? G.z + G.w : 0.0;
  if (aExtra.y > 0.5 && aExtra.y < 1.5) {
    transformed.y += G.x;
  } else if (aExtra.y > 1.5) {
    // The hand wheel turns in the plane of the gate: (x, y) for a gate across x, (z, y) for one across z.
    float c = cos(G.y), s = sin(G.y);
    vec2 pivot = vec2(aExtra.z, abs(aExtra.w));
    if (aExtra.w > 0.0) {
      vec2 rel = transformed.xy - pivot;
      transformed.xy = pivot + vec2(c * rel.x - s * rel.y, s * rel.x + c * rel.y);
      objectNormal.xy = vec2(c * objectNormal.x - s * objectNormal.y, s * objectNormal.x + c * objectNormal.y);
    } else {
      vec2 rel = transformed.zy - pivot;
      transformed.zy = pivot + vec2(c * rel.x - s * rel.y, s * rel.x + c * rel.y);
      objectNormal.zy = vec2(c * objectNormal.z - s * objectNormal.y, s * objectNormal.z + c * objectNormal.y);
    }
  }
}`
          : houses
            ? /* glsl */ `#include <begin_vertex>
{
  // aExtra: x = house index, y = part (0 frame, ±1 shutter swinging either way, 2 pane), zw = hinge (x, z).
  vec4 H = uHouse[int(aExtra.x + 0.5)];
  vTwGlow = aExtra.y > 1.5 ? H.y : 0.0;
  if (abs(aExtra.y) > 0.5 && abs(aExtra.y) < 1.5) {
    float a = H.x * 2.75 * sign(aExtra.y);
    vec2 rel = transformed.xz - aExtra.zw;
    float c = cos(a), s = sin(a);
    transformed.xz = aExtra.zw + vec2(c * rel.x - s * rel.y, s * rel.x + c * rel.y);
    objectNormal.xz = vec2(c * objectNormal.x - s * objectNormal.z, s * objectNormal.x + c * objectNormal.z);
  }
}`
            : '#include <begin_vertex>',
      )
      .replace(
        '#include <project_vertex>',
        /* glsl */ `#include <project_vertex>
{
  vec4 twW = vec4(transformed, 1.0);
  vec3 twN = objectNormal;
  #ifdef USE_INSTANCING
    twW = instanceMatrix * twW;
    twN = mat3(instanceMatrix) * twN;
  #endif
  vTwWorld = (modelMatrix * twW).xyz;
  vTwNormal = normalize(mat3(modelMatrix) * twN);
  vTwParams = aParams;
}`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
${COMMON_GLSL}
varying vec3 vTwWorld;
varying vec3 vTwNormal;
varying vec2 vTwParams;
${gates || houses ? 'varying float vTwGlow;' : ''}
uniform highp sampler2DArray tAlbedo;
uniform highp sampler2DArray tRelief;
float twWet;
float twLevel;
float twDepth;
// Painted relief for this fragment: tangent-space normal and the world tangent frame it lives in.
vec3 twTexN = vec3(0.0, 0.0, 1.0);
vec3 twTT = vec3(1.0, 0.0, 0.0);
vec3 twTB = vec3(0.0, 1.0, 0.0);
float twHasTex = 0.0;`,
      )
      .replace(
        '#include <color_fragment>',
        /* glsl */ `#include <color_fragment>
{
  vec3 N = normalize(vTwNormal);
  // Nudge the lookup into the cell this face looks at, so walls belong to the basin they face.
  ivec2 cell = twCell(vTwWorld.xz + N.xz * 0.03);
  int bi = cell.x;
  int bt = cell.y;
  float kind = vTwParams.x;
  twWet = 0.0;
  twLevel = -1e4;
  twDepth = 0.0;
  vec3 col = diffuseColor.rgb;
  float twIvy = 0.0;
  vec3 twIvyCol = vec3(0.0);
  if (kind > 0.5 && kind < 1.5) {
    // Earth strata in the cut-away: depth below this column's surface picks the layer.
    float below = vTwParams.y - vTwWorld.y;
    float wob = (twNoise(vTwWorld.xz * 1.7 + vTwWorld.y * 0.3) - 0.5) * 0.18;
    float d = below + wob;
    vec3 soil = vec3(0.36, 0.26, 0.18);
    vec3 clay = vec3(0.60, 0.43, 0.29);
    vec3 sand = vec3(0.74, 0.60, 0.42);
    vec3 rock = vec3(0.47, 0.42, 0.40);
    vec3 deep = vec3(0.33, 0.29, 0.30);
    vec3 s = soil;
    s = mix(s, clay, smoothstep(0.18, 0.32, d));
    s = mix(s, sand, smoothstep(0.9, 1.05, d + sin(vTwWorld.x * 0.9 + vTwWorld.z * 0.7) * 0.15));
    s = mix(s, clay * 0.92, smoothstep(1.55, 1.7, d));
    s = mix(s, rock, smoothstep(2.3, 2.5, d + sin(vTwWorld.x * 0.5 - vTwWorld.z * 0.6) * 0.25));
    s = mix(s, deep, smoothstep(4.0, 4.6, d));
    // Pebbles.
    float peb = step(0.92, twHash(floor(vTwWorld.xy * 9.0 + vTwWorld.zz * 9.0)));
    s = mix(s, s * 1.25, peb * 0.6);
    col = s;
  }
  float restoreHere = bt >= 0 ? uBeat[bt].x : 1.0;
  // ---- Painted materials. Pick a layer and a projection from the surface kind and which way the face points.
  vec3 W = vTwWorld;
  float tiling = floor(fract(kind) * 100.0 + 0.5);
  bool vertical = abs(N.y) < 0.5;
  // On terrain the vertex's ground height is its own height; props standing on the ground sit above it.
  bool terrainTop = N.y > 0.9 && abs(W.y - vTwParams.y) < 0.03;
  // Horizontal tangent of a vertical face, chosen so that (tangent, up, normal) is right-handed.
  vec3 Th = abs(N.x) > abs(N.z) ? vec3(0.0, 0.0, -sign(N.x)) : vec3(sign(N.z), 0.0, 0.0);
  float u = dot(W, Th);
  int layer = -1;
  vec2 tuv = vec2(0.0);
  vec3 tT = Th;
  vec3 tB = vec3(0.0, 1.0, 0.0);
  float nStr = 1.0;
  float detail = 1.0;
  ${gates ? `
  // Gates: oak boards running up and down, on every face.
  if (vertical) { layer = ${TEX.planks}; tuv = vec2(u, W.y) / 0.62; nStr = 0.8; }
  ` : `
  if (kind > 3.5 && kind < 4.5) {
    if (vertical) { layer = ${TEX.ashlar}; tuv = vec2(u / 1.6, W.y / 1.2); nStr = 0.85; }
    else if (N.y > 0.5) { layer = ${TEX.flags}; tuv = vec2(W.x, -W.z) * 0.9; tT = vec3(1.0, 0.0, 0.0); tB = vec3(0.0, 0.0, -1.0); }
  } else if (kind > 4.5 && kind < 5.5) {
    if (N.y > 0.2) {
      vec3 T = normalize(vec3(-N.z, 0.0, N.x) + vec3(1e-4, 0.0, 0.0));
      vec3 B = cross(N, T);
      if (B.y < 0.0) { T = -T; B = -B; }
      // Blue-grey roofs are slate; warm ones clay pantiles.
      bool slate = col.b > col.r;
      layer = slate ? ${TEX.slates} : ${TEX.pantiles};
      tuv = slate ? vec2(dot(W, T) / 0.9, W.y / 0.36) : vec2(dot(W, T) / 0.56, W.y / 0.344);
      tT = T; tB = B; nStr = slate ? 0.9 : 1.2;
    }
  } else if (kind > 0.5 && kind < 1.5) {
    if (vertical) { layer = ${TEX.soil}; tuv = vec2(u, W.y) * 0.8; nStr = 0.9; }
  } else if (kind > 2.5 && kind < 3.5) {
    if (terrainTop) { layer = ${TEX.grass}; tuv = vec2(W.x, -W.z) * 0.75; tT = vec3(1.0, 0.0, 0.0); tB = vec3(0.0, 0.0, -1.0); }
    else if (vertical && W.y < vTwParams.y + 0.01) { layer = ${TEX.soil}; tuv = vec2(u, W.y); }
  } else if (kind < 0.5) {
    if (vertical) { layer = ${TEX.plaster}; tuv = vec2(u, W.y) / 1.3; nStr = 0.6; detail = 0.6; }
    else if (terrainTop) {
      vec2 g = W.xz - uGridOrigin;
      tT = vec3(1.0, 0.0, 0.0); tB = vec3(0.0, 0.0, -1.0);
      if (tiling > 3.5) { layer = ${TEX.planks}; tuv = vec2(g.x, -g.y); }
      else if (tiling > 2.5) { layer = ${TEX.setts}; tuv = vec2(g.x, -g.y) * 0.75; nStr = 1.1; }
      else if (tiling > 1.5) { layer = ${TEX.flags}; tuv = vec2(g.x, -g.y); }
      else { layer = ${TEX.gravel}; tuv = vec2(g.x, -g.y) * 1.4; nStr = 0.8; }
    }
  }
  `}
  if (layer >= 0) {
    vec3 tc = vec3(tuv, float(layer));
    vec3 alb = texture(tAlbedo, tc).rgb;
    vec4 rel = texture(tRelief, tc);
    col *= mix(vec3(1.0), alb * 2.0, detail);
    col *= mix(1.0, rel.b, 0.75);
    vec2 nxy = (rel.rg * 2.0 - 1.0) * nStr;
    twTexN = normalize(vec3(nxy, 1.0));
    twTT = tT;
    twTB = tB;
    twHasTex = 1.0;
  }
  if (kind > 3.5 && kind < 4.5 && vertical) {
    // Ivy spilling down from the top of the wall in clumps; fuller once the street is restored.
    float v = W.y;
    float below = vTwParams.y - v;
    float clump = smoothstep(0.36, 0.56, twNoise(vec2(u * 0.45 + 5.0, 1.3 + vTwParams.y * 0.37)));
    float tongue = twNoise(vec2(u * 2.2, 7.0));
    float hang = clump * (0.16 + 1.1 * tongue * tongue + 0.3 * twNoise(vec2(u * 0.7, 3.0))) * mix(0.65, 1.0, restoreHere);
    float leafN = twNoise(vec2(u, v) * 19.0);
    float ivy = smoothstep(0.0, 0.035, hang - below + (leafN - 0.5) * 0.16) * step(-0.08, below);
    if (ivy > 0.0) {
      // Overlapping leaves: each cell of a jittered grid holds one pointed, tilted leaf; the nearest wins.
      vec2 q = vec2(u, v) * 24.0;
      vec2 ci = floor(q);
      float best = 9.0;
      float lt = 0.0;
      vec2 lf = vec2(0.0);
      for (int y = -1; y <= 1; y++) {
        for (int x = -1; x <= 1; x++) {
          vec2 g = vec2(float(x), float(y));
          vec2 o = twHash2(ci + g);
          vec2 c = g + 0.15 + 0.7 * o - fract(q);
          float a = (o.x - 0.5) * 2.2 - 1.5708 * step(0.5, o.y) * 0.4;
          vec2 r = mat2(cos(a), -sin(a), sin(a), cos(a)) * c;
          // A heart-ish leaf: wider at the top, pointed at the tip.
          float d = length(vec2(r.x * (1.25 + r.y * 0.9), r.y * 1.05));
          if (d < best) { best = d; lt = o.y; lf = r; }
        }
      }
      float leaf = smoothstep(0.62, 0.52, best);
      vec3 ivyCol = mix(vec3(0.2, 0.32, 0.13), vec3(0.46, 0.6, 0.25), lt);
      ivyCol *= 0.8 + 0.35 * smoothstep(-0.05, 0.2, -below + hang * 0.4);
      // Vein and a darker rim.
      ivyCol *= (1.0 - 0.25 * smoothstep(0.35, 0.6, best)) * (1.0 - 0.18 * smoothstep(0.04, 0.0, abs(lf.x)));
      twIvy = ivy * leaf;
      twIvyCol = ivyCol;
      // Leaves stand off the wall, tipped toward the light.
      if (twIvy > 0.5) {
        twTexN = normalize(vec3(lf.x * 0.9, 0.45 - lf.y * 0.5, 1.0));
        twTT = Th;
        twTB = vec3(0.0, 1.0, 0.0);
        twHasTex = 1.0;
      }
    }
  }
  if (kind < 0.5 && vertical) {
    // Contact shadow where a wall meets the ground.
    float aoH = W.y - vTwParams.y;
    if (aoH > -0.001) col *= mix(0.82, 1.0, smoothstep(0.0, 0.3, aoH));
  }
  if (bi >= 0) {
    vec4 B = uBasin[bi];
    float level = min(B.x, uBasinB[bi].x - 0.16);
    float y = vTwWorld.y;
    twLevel = level;
    if (y < level) {
      // Under water: darker, as wet stone is, with a film of weed that thickens with depth.
      float under = level - y;
      col *= 0.8;
      col = mix(col, col * vec3(0.78, 0.92, 0.72), smoothstep(0.15, 1.2, under) * 0.45 * (1.0 - restoreHere * 0.5));
    }
    float hw = B.w;
    bool wettable = kind < 0.5 || kind > 2.5;
    if (wettable && y > level - 0.002 && y < hw + 0.03) {
      // Wet until the dry front (which follows the water down a few seconds later) passes.
      float front = B.z;
      float w = smoothstep(-0.05, 0.25, front - y);
      // Once dry, what the flood left behind stays as a dusty stain until the finale's wave washes the town clean.
      float clean = 0.0;
      if (uWave.w > 0.5) {
        float dist = length(vTwWorld.xz - uWave.xy);
        clean = smoothstep(uWave.z, uWave.z - 1.4, dist + (twNoise(vTwWorld.xz * 1.3) - 0.5) * 0.9);
      }
      float blot = twFbm(vTwWorld.xz * 2.3 + vTwWorld.y * 1.7);
      float tide = (1.0 - smoothstep(0.0, 0.05, abs(y - hw + 0.02))) * 0.35 * (1.0 - clean);
      twWet = w;
      vec3 mud = vec3(0.36, 0.30, 0.22);
      float mudAmt = w * smoothstep(0.25, 0.75, blot + w * 0.35) * 0.75;
      col = mix(col, mud, mudAmt);
      col *= 1.0 - 0.32 * w - tide;
      vec3 dust = vec3(0.66, 0.6, 0.5);
      float stain = (1.0 - w) * (1.0 - clean) * smoothstep(0.2, 0.7, blot + 0.15) * 0.5;
      col = mix(col, dust * (0.85 + 0.3 * blot), stain);
    }
  }
  // Faded until the beat that owns this area is restored.
  float restore = restoreHere;
  float bloom = kind > 2.5 && kind < 3.5 ? 1.0 : 0.0;
  float grey = dot(col, vec3(0.299, 0.587, 0.114));
  float keep = mix(0.78, 1.0, restore);
  keep = mix(keep, mix(0.62, 1.12, restore), bloom);
  col = mix(vec3(grey), col, keep) * mix(0.95, 1.0, restore);
  // Ivy sits over the grading: always green, a little brighter once the street is restored.
  col = mix(col, twIvyCol * mix(0.85, 1.05, restore) * (1.0 - twWet * 0.35), twIvy);
  diffuseColor.rgb = col;
}`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        /* glsl */ `#include <normal_fragment_maps>
if (twHasTex > 0.5) {
  vec3 twNw = normalize(vTwNormal);
  vec3 twP = normalize(twTT * twTexN.x + twTB * twTexN.y + twNw * twTexN.z);
  normal = normalize((viewMatrix * vec4(twP, 0.0)).xyz);
}`,
      )
      .replace(
        '#include <opaque_fragment>',
        /* glsl */ `{
  vec3 N = normalize(vTwNormal);
  vec3 V = normalize(cameraPosition - vTwWorld);
  // Wet sheen.
  if (twWet > 0.0) {
    vec3 H = normalize(uSunDir + V);
    float spec = pow(max(dot(N, H), 0.0), 40.0) * twWet * 0.55;
    outgoingLight += uSunColor * spec;
  }
  // Under water: the water's own shader absorbs and tints what is seen through it; here, only caustics,
  // which follow the direct light (so none in shadow), projected down along the sun from the surface above.
  float depth = twLevel - vTwWorld.y;
  if (depth > 0.0) {
    vec3 L = normalize(uSunDir);
    vec2 cp = vTwWorld.xz + L.xz * (depth / max(L.y, 0.25)) + N.xz * 0.15;
    float fw = max(fwidth(cp.x), fwidth(cp.y)) * 2.1;
    float c = twCaustic(cp, uTime, fw);
    float fade = smoothstep(0.0, 0.08, depth) * exp(-depth * 0.55) * (0.35 + 0.65 * max(N.y, 0.0));
    outgoingLight += reflectedLight.directDiffuse * (c * 1.7 - 0.22) * fade * (1.0 - uLantern * 0.6);
  }
  ${gates ? 'outgoingLight += vec3(1.0, 0.78, 0.42) * vTwGlow * (0.35 + 0.25 * sin(uTime * 4.0));' : ''}
  ${houses ? `if (vTwGlow > 0.0) {
    // Lamplight behind the glass: warm, a little uneven, with a slow flicker.
    float fl = 0.88 + 0.12 * sin(uTime * 3.1 + vTwWorld.x * 7.0) * sin(uTime * 4.7 + vTwWorld.z * 5.0);
    vec3 lamp = vec3(1.0, 0.72, 0.38) * (0.8 + 0.4 * twNoise(vTwWorld.xy * 30.0));
    outgoingLight = mix(outgoingLight, lamp * 1.9 * fl, clamp(vTwGlow, 0.0, 1.0));
  }` : ''}
}
#include <opaque_fragment>`,
      );
  };
  mat.customProgramCacheKey = () => 'tw-world' + (opts.instanced ? '-i' : '') + (gates ? '-g' : '') + (houses ? '-h' : '');
  return mat;
}

/** Build the per-district uniforms with sensible defaults. */
export function makeDistrictUniforms(cellTex: THREE.DataTexture, shoreTex: THREE.DataTexture, origin: [number, number], size: [number, number]): DistrictUniforms {
  return {
    uCellTex: { value: cellTex },
    uShoreTex: { value: shoreTex },
    uGridOrigin: { value: new THREE.Vector2(origin[0], origin[1]) },
    uGridSize: { value: new THREE.Vector2(size[0], size[1]) },
    uBasin: { value: Array.from({ length: MAX_BASINS }, () => new THREE.Vector4(-1e4, -1e4, -1e4, -1e4)) },
    uBasinB: { value: Array.from({ length: MAX_BASINS }, () => new THREE.Vector4(1e4, 0, 0, 0)) },
    uBeat: { value: Array.from({ length: MAX_BEATS }, () => new THREE.Vector4(0, 0, 0, 0)) },
    uWave: { value: new THREE.Vector4(0, 0, 0, 0) },
  };
}
