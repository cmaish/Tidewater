import * as THREE from 'three';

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

// Cheap animated caustics: two warped interference patterns.
float twCaustic(vec2 p, float t) {
  vec2 q = p * 2.6;
  float a = sin(q.x * 1.7 + t * 0.9 + sin(q.y * 1.3 + t * 0.7) * 1.4);
  float b = sin(q.y * 1.9 - t * 0.8 + sin(q.x * 1.1 - t * 0.6) * 1.6);
  float c = sin((q.x + q.y) * 1.2 + t * 0.5);
  float v = (a + b + c) / 3.0;
  return pow(clamp(1.0 - abs(v) * 1.6, 0.0, 1.0), 3.0);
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
    vec2 rel = transformed.xz - aExtra.zw;
    float c = cos(G.y), s = sin(G.y);
    transformed.xz = aExtra.zw + vec2(c * rel.x - s * rel.y, s * rel.x + c * rel.y);
    objectNormal.xz = vec2(c * objectNormal.x - s * objectNormal.z, s * objectNormal.x + c * objectNormal.z);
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
float twWet;
float twLevel;
float twDepth;`,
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
  if (kind > 3.5 && abs(N.y) < 0.5) {
    // Ashlar: courses of dressed blocks, staggered, each a slightly different tone, with soft mortar joints.
    float u = abs(N.x) > 0.5 ? vTwWorld.z : vTwWorld.x;
    float v = vTwWorld.y;
    float course = floor(v / 0.19);
    float uu = u / 0.42 + mod(course, 2.0) * 0.5;
    vec2 blk = vec2(floor(uu), course);
    vec2 f = vec2(fract(uu) * 0.42, fract(v / 0.19) * 0.19);
    float joint = min(min(f.x, 0.42 - f.x), min(f.y, 0.19 - f.y));
    float mortar = 1.0 - smoothstep(0.004, 0.014, joint);
    float tone = twHash(blk + floor(vTwWorld.xz * 0.1) * 3.1);
    col *= 0.93 + tone * 0.12;
    col = mix(col, col * 0.72, mortar * 0.8);
  }
  if (bi >= 0) {
    vec4 B = uBasin[bi];
    float level = min(B.x, uBasinB[bi].x - 0.16);
    float y = vTwWorld.y;
    twLevel = level;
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
  float restore = bt >= 0 ? uBeat[bt].x : 1.0;
  float bloom = kind > 2.5 && kind < 3.5 ? 1.0 : 0.0;
  float grey = dot(col, vec3(0.299, 0.587, 0.114));
  float keep = mix(0.62, 1.0, restore);
  keep = mix(keep, mix(0.3, 1.12, restore), bloom);
  col = mix(vec3(grey), col, keep) * mix(0.93, 1.0, restore);
  diffuseColor.rgb = col;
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
  // Under water: absorb with depth, tint toward the water colour, and add caustics.
  float depth = twLevel - vTwWorld.y;
  if (depth > 0.0) {
    float absorb = 1.0 - exp(-depth * 1.35);
    vec3 waterCol = mix(uShallow, uDeep, clamp(depth * 0.5, 0.0, 1.0));
    float lightLevel = 0.55 + 0.45 * clamp(uSunDir.y * 1.4, 0.0, 1.0);
    outgoingLight = mix(outgoingLight * mix(vec3(0.75, 0.92, 0.95), vec3(0.55, 0.8, 0.85), absorb), waterCol * 0.55 * lightLevel, absorb * 0.82);
    float c = twCaustic(vTwWorld.xz + N.xz * 0.2, uTime) * exp(-depth * 0.9) * max(N.y, 0.25);
    outgoingLight += uSunColor * c * 0.28 * lightLevel;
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
