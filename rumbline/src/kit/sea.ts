import * as THREE from 'three';
import { waterNormalTexture } from '../../../src/render/waterNormals';
import { DEPTH_GLSL, LAYER_FX, type SharedUniforms } from '../../../animas/src/pipeline';
import { FX_LIGHTS_GLSL } from '../../../animas/src/world/water';
import type { FxLights } from '../../../animas/src/world/lights';

/**
 * Tropical sea: clear water over sand and coral, turquoise in the shallows and deepening to blue, with sunlight
 * dancing on the bottom (caustics), surf washing up the beaches and foaming over the reef crests (wherever the
 * water is shallow), a gentle swell, glints of the sun or lanterns, and the planar reflection. The block's cut
 * faces show the water in section like cast resin.
 */

type RGB = [number, number, number];

export interface SeaOptions {
  /** Sea level. */
  y: number;
  /** The sea bed (and the land: the sea is drawn over the whole rectangle and hidden where land rises above it). */
  bed: (x: number, z: number) => number;
  /** The rectangle in plan (default: the whole 20 × 20 block). */
  x0?: number;
  x1?: number;
  z0?: number;
  z1?: number;
  /** Which edges of the rectangle are cut faces of the block showing the water in section (default all four). */
  edges?: ('n' | 's' | 'e' | 'w')[];
  /** Colour of the water's body in the shallows and the deeps (lit by the sky and the sun). */
  shallow?: RGB;
  deep?: RGB;
  /** Depth (in units) over which it goes from shallow to deep. */
  deepAt?: number;
  /** Absorption per unit of path through the water: lower is clearer. */
  absorb?: RGB;
  /** Surf strength (0 none … 1 lively), caustics strength, swell height. */
  surf?: number;
  caustics?: number;
  swell?: number;
  /** Glassy (1) to choppy (2) small waves. */
  chop?: number;
  /** Mesh resolution of the surface (for the swell). */
  segments?: number;
}

export interface Sea {
  surface: THREE.Mesh;
  sides: THREE.Mesh;
  /** Bobbing things (a boat, a buoy): x, z, phase, strength — rings spread from them. Up to four. */
  ripples: THREE.Vector4[];
  /** Both meshes: `scene.add(sea.group)`, and return `reflectionY: sea.y, hideInReflection: [sea.surface]` from the scene. */
  group: THREE.Group;
  /** Sea level. */
  y: number;
}

export function buildSea(shared: SharedUniforms, fx: FxLights, o: SeaOptions): Sea {
  const x0 = o.x0 ?? -10;
  const x1 = o.x1 ?? 10;
  const z0 = o.z0 ?? -10;
  const z1 = o.z1 ?? 10;
  const ripples = [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, 0, 0));
  const common = {
    ...shared,
    ...fx,
    tNormal: { value: waterNormalTexture() },
    uShallow: { value: new THREE.Vector3(...(o.shallow ?? [0.1, 0.64, 0.6])) },
    uDeep: { value: new THREE.Vector3(...(o.deep ?? [0.02, 0.17, 0.38])) },
    uDeepAt: { value: o.deepAt ?? 2.6 },
    uAbsorb: { value: new THREE.Vector3(...(o.absorb ?? [0.85, 0.2, 0.13])) },
    uSurf: { value: o.surf ?? 0.8 },
    uCaustics: { value: o.caustics ?? 1 },
    uSwell: { value: o.swell ?? 0.025 },
    uChop: { value: o.chop ?? 1 },
    uSeaY: { value: o.y },
    uRipples: { value: ripples },
  };

  const surfaceMat = new THREE.ShaderMaterial({
    uniforms: common,
    transparent: true,
    depthWrite: true,
    vertexShader: /* glsl */ `
uniform float uTime, uSwell;
uniform mat4 uReflMatrix;
varying vec3 vWorld;
varying vec4 vRefl;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  // A long, slow swell rolling in from the south-east, and a cross swell.
  wp.y += (sin(wp.x * 0.45 + wp.z * 0.6 - uTime * 0.9) * 0.6 + sin(wp.x * -0.8 + wp.z * 0.35 - uTime * 0.6) * 0.4) * uSwell;
  vWorld = wp.xyz;
  vRefl = uReflMatrix * wp;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`,
    fragmentShader: /* glsl */ `
uniform sampler2D tOpaque, tDepth, tRefl, tNormal;
uniform vec2 uResolution, uNearFar;
uniform vec3 uShallow, uDeep, uAbsorb;
uniform float uTime, uInReflection, uDeepAt, uSurf, uCaustics, uChop, uSeaY;
uniform vec4 uRipples[4];
varying vec3 vWorld;
varying vec4 vRefl;
${DEPTH_GLSL}
${FX_LIGHTS_GLSL}

vec2 slope(vec2 p, float scale, vec2 vel) {
  return texture2D(tNormal, p * scale + vel * uTime).rg - 0.5;
}
float height(vec2 p, float scale, vec2 vel) {
  return texture2D(tNormal, p * scale + vel * uTime).b;
}
// Sunlight focused by the waves on the bottom: thin bright lines where two drifting wave patterns agree.
float caustic(vec2 p) {
  float a = height(p, 0.21, vec2(0.012, 0.008));
  float b = height(p.yx * vec2(1.0, -1.0) + 3.7, 0.27, vec2(-0.01, 0.013));
  float c = 1.0 - abs(a + b - 1.0) * 2.4;
  return pow(clamp(c, 0.0, 1.0), 5.0);
}

void main() {
  vec2 suv = gl_FragCoord.xy / uResolution;
  vec2 s = (slope(vWorld.xz, 0.12, vec2(0.008, 0.005)) * 0.5
         + slope(vWorld.xz, 0.31, vec2(-0.012, 0.016)) * 0.45
         + slope(vWorld.xz, 0.83, vec2(0.03, -0.022)) * 0.25) * uChop;
  vec2 fine = slope(vWorld.xz, 2.3, vec2(-0.04, 0.05)) + slope(vWorld.xz.yx, 3.9, vec2(0.05, 0.035)) * 0.7;
  for (int i = 0; i < 4; i++) {
    vec4 rp = uRipples[i];
    if (rp.w <= 0.0) continue;
    vec2 d = vWorld.xz - rp.xy;
    float r = length(d);
    float ring = sin(r * 18.0 - uTime * 4.0 + rp.z) * exp(-r * 1.8) * rp.w;
    s += d / max(r, 0.001) * ring * 0.3;
  }
  vec3 N = normalize(vec3(-s.x * 0.2, 1.0, -s.y * 0.2));
  vec3 toCam = cameraPosition - vWorld;
  vec3 V = toCam / max(length(toCam), 1e-4);
  float NdV = max(dot(N, V), 0.0);
  float F = 0.02 + 0.98 * pow(1.0 - NdV, 5.0);

  // Reflection: the mirrored scene, nudged by the waves.
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 fh = vec3(-viewMatrix[0][2], 0.0, -viewMatrix[2][2]);
  vec3 fwd = fh / max(length(fh), 1e-4);
  vec3 Nd = N - vec3(0.0, 1.0, 0.0);
  vec2 ruv = vRefl.xy / vRefl.w + vec2(dot(Nd, right) * 0.03, dot(Nd, fwd) * 0.07);
  vec3 refl = texture2D(tRefl, ruv).rgb * 0.5 + texture2D(tRefl, ruv + vec2(0.0, 0.004)).rgb * 0.25 + texture2D(tRefl, ruv - vec2(0.0, 0.004)).rgb * 0.25;

  // What lies under the surface, bent a little by the waves, and where it is (for its depth, and the caustics).
  float surfZ = viewDist(gl_FragCoord.z, uNearFar.x, uNearFar.y);
  float behind = viewDist(texture2D(tDepth, suv).r, uNearFar.x, uNearFar.y);
  float thick0 = max(behind - surfZ, 0.0);
  vec2 ruv2 = suv + vec2(dot(Nd, right), dot(Nd, fwd)) * 0.025 * clamp(thick0, 0.0, 1.0);
  float behind2 = viewDist(texture2D(tDepth, ruv2).r, uNearFar.x, uNearFar.y);
  if (behind2 < surfZ) { ruv2 = suv; behind2 = behind; }
  float thick = max(behind2 - surfZ, 0.0);
  vec3 camFwd = -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
  vec3 rd = -V;
  float cosA = max(dot(rd, camFwd), 0.05);
  vec3 bedP = cameraPosition + rd * (behind2 / cosA);
  float depthV = clamp(uSeaY - bedP.y, 0.0, 40.0);
  vec3 bedP0 = cameraPosition + rd * (behind / cosA);
  float depth0 = clamp(uSeaY - bedP0.y, 0.0, 40.0);

  // Sun on the water: how much of the key light reaches in, and the sky's fill.
  float sunUp = clamp(uMoonDir.y * 2.0, 0.0, 1.0);
  vec3 sunCol = uMoonCol * sunUp;
  vec3 light = uAmbient * 0.9 + sunCol * 0.16;

  vec3 under = texture2D(tOpaque, ruv2).rgb;
  float cz = caustic(bedP.xz + uMoonDir.xz * depthV * 0.4);
  under *= 1.0 + cz * uCaustics * 1.6 * sunUp * smoothstep(0.02, 0.25, depthV) * exp(-depthV * 0.35);
  vec3 trans = exp(-thick * uAbsorb);
  vec3 bodyCol = mix(uShallow, uDeep, smoothstep(0.15, uDeepAt, depthV));
  vec3 body = under * trans + bodyCol * light * (1.0 - exp(-thick * 1.1));
  if (uInReflection > 0.5) body = uDeep * light;

  // Glints: the sun (or moon) and any lanterns, on a rougher normal, broken into sparkle.
  vec3 Ng = normalize(vec3(-(s.x + fine.x * 0.45) * 0.2, 1.0, -(s.y + fine.y * 0.45) * 0.2));
  float sparkle = smoothstep(0.12, 0.34, fine.x * fine.y * 4.0 + 0.12);
  vec3 Hs = normalize(uMoonDir + V);
  vec3 glint = uMoonCol * pow(max(dot(Ng, Hs), 0.0), 1400.0) * 1.2;
  for (int i = 0; i < FX_LIGHTS; i++) {
    vec3 L = uLightPos[i] - vWorld;
    float d2 = dot(L, L);
    L *= inversesqrt(max(d2, 1e-4));
    vec3 H = normalize(L + V);
    glint += uLightCol[i] * pow(max(dot(Ng, H), 0.0), 900.0) * 2.0 / (1.0 + d2 * 0.08);
  }
  glint *= sparkle;
  vec3 col = mix(body, refl, F) + glint;

  // Surf: a white line where the water meets the sand, and bands of foam washing up through the shallows
  // (crests of the swell breaking over the reef and on the beach), broken up by the wave pattern.
  float n1 = height(vWorld.xz, 0.55, vec2(0.02, -0.015));
  float n2 = height(vWorld.xz * 1.7 + 5.0, 0.55, vec2(-0.03, 0.02));
  float n3 = height(vWorld.xz * 2.3 + 1.3, 0.9, vec2(0.025, 0.03));
  // the edge of the wash: a thin bright line that breathes in and out with the swell
  float edge = max(0.006, 0.02 + 0.03 * n2 + 0.025 * sin(uTime * 0.7 + n1 * 4.0));
  float shore = 1.0 - smoothstep(edge * 0.4, edge, depth0);
  // thin lines of spent foam running up the shallows, and a fine lace of bubbles near the edge
  float wash = 0.5 + 0.5 * sin(depth0 * 26.0 - uTime * 1.6 + n1 * 4.0);
  float bands = pow(wash, 10.0) * (1.0 - smoothstep(0.03, 0.3, depth0)) * smoothstep(0.45, 0.75, n1 + n3 * 0.5);
  float lace = smoothstep(0.62, 0.72, n3) * smoothstep(0.35, 0.6, n2) * (1.0 - smoothstep(0.0, 0.16, depth0));
  float foam = clamp(shore * 0.95 + bands * 0.7 + lace * 0.55, 0.0, 1.0) * uSurf;
  vec3 foamCol = uAmbient * 0.9 + sunCol * 0.32 + fxPointLight(vWorld, 0.5) * 0.06;
  col = mix(col, foamCol, foam);

  float alpha = smoothstep(0.0, 0.03, thick0);
  if (uInReflection > 0.5) alpha = 1.0;
  gl_FragColor = vec4(col, alpha);
}`,
  });

  const W = x1 - x0;
  const D = z1 - z0;
  const seg = o.segments ?? 80;
  const geo = new THREE.PlaneGeometry(W, D, seg, Math.max(8, Math.round((seg * D) / W)));
  geo.rotateX(-Math.PI / 2);
  geo.translate((x0 + x1) / 2, o.y, (z0 + z1) / 2);
  const surface = new THREE.Mesh(geo, surfaceMat);
  surface.layers.set(LAYER_FX);
  surface.renderOrder = 1;
  surface.frustumCulled = false;

  // The cut faces: looking into the sea through the side of the model.
  const sideMat = new THREE.ShaderMaterial({
    uniforms: common,
    transparent: true,
    depthWrite: true,
    vertexShader: /* glsl */ `
varying vec3 vWorld;
varying vec3 vNormal;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  vNormal = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`,
    fragmentShader: /* glsl */ `
uniform sampler2D tOpaque, tDepth;
uniform vec2 uResolution, uNearFar;
uniform vec3 uShallow, uDeep, uAbsorb;
uniform float uTime, uSeaY, uDeepAt;
varying vec3 vWorld;
varying vec3 vNormal;
${DEPTH_GLSL}
${FX_LIGHTS_GLSL}
void main() {
  vec2 suv = gl_FragCoord.xy / uResolution;
  float surfZ = viewDist(gl_FragCoord.z, uNearFar.x, uNearFar.y);
  float behind = viewDist(texture2D(tDepth, suv).r, uNearFar.x, uNearFar.y);
  float thick = clamp(behind - surfZ, 0.0, 30.0);
  vec3 under = texture2D(tOpaque, suv).rgb;
  float depth = clamp((uSeaY - vWorld.y) / max(uDeepAt, 0.1), 0.0, 1.0);
  float sunUp = clamp(uMoonDir.y * 2.0, 0.0, 1.0);
  vec3 light = uAmbient * 0.9 + uMoonCol * sunUp * 0.15;
  vec3 body = mix(uShallow, uDeep, depth) * light * (1.0 - depth * 0.55);
  vec3 col = under * exp(-thick * uAbsorb * 0.5) + body * (1.0 - exp(-thick * 0.45));
  vec3 toCam = cameraPosition - vWorld;
  vec3 V = toCam / max(length(toCam), 1e-4);
  float F = 0.03 + 0.97 * pow(1.0 - max(dot(vNormal, V), 0.0), 5.0);
  col += light * 0.2 * F;
  // the bright meniscus at the waterline, and sunlight shafts slanting down through the section
  float meniscus = exp(-pow((vWorld.y - uSeaY) / 0.025, 2.0));
  col += meniscus * (light * 0.9 + fxPointLight(vWorld, 0.4) * 0.05);
  float shaft = 0.5 + 0.5 * sin(dot(vWorld.xz, vec2(2.3, 1.7)) + vWorld.y * 1.3 + uTime * 0.4);
  col += uMoonCol * sunUp * pow(shaft, 8.0) * 0.02 * (1.0 - depth);
  float speck = step(0.9985, fract(sin(dot(floor(vWorld.xy * 60.0 + vec2(uTime * 0.5, uTime * 0.2)), vec2(12.9898, 78.233))) * 43758.5453));
  col += speck * light * 0.4;
  gl_FragColor = vec4(col, 1.0);
}`,
  });
  const edges = o.edges ?? ['n', 's', 'e', 'w'];
  const P: number[] = [];
  const Nn: number[] = [];
  const steps = 120;
  const face = (ax: number, az: number, bx: number, bz: number, nx: number, nz: number) => {
    for (let i = 0; i < steps; i++) {
      const t0 = i / steps;
      const t1 = (i + 1) / steps;
      const xa = ax + (bx - ax) * t0;
      const za = az + (bz - az) * t0;
      const xb = ax + (bx - ax) * t1;
      const zb = az + (bz - az) * t1;
      const ya = Math.min(o.bed(xa, za), o.y);
      const yb = Math.min(o.bed(xb, zb), o.y);
      if (ya >= o.y - 1e-4 && yb >= o.y - 1e-4) continue;
      const tri = [
        [xa, ya, za],
        [xb, yb, zb],
        [xb, o.y, zb],
        [xa, ya, za],
        [xb, o.y, zb],
        [xa, o.y, za],
      ];
      const a = new THREE.Vector3(...tri[0]);
      const b = new THREE.Vector3(...tri[1]);
      const c = new THREE.Vector3(...tri[2]);
      const flip = b.clone().sub(a).cross(c.clone().sub(a)).dot(new THREE.Vector3(nx, 0, nz)) < 0;
      const order = flip ? [0, 2, 1, 3, 5, 4] : [0, 1, 2, 3, 4, 5];
      for (const k of order) {
        P.push(...tri[k]);
        Nn.push(nx, 0, nz);
      }
    }
  };
  if (edges.includes('s')) face(x0, z1, x1, z1, 0, 1);
  if (edges.includes('n')) face(x1, z0, x0, z0, 0, -1);
  if (edges.includes('e')) face(x1, z1, x1, z0, 1, 0);
  if (edges.includes('w')) face(x0, z0, x0, z1, -1, 0);
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  sg.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3));
  const sides = new THREE.Mesh(sg, sideMat);
  sides.layers.set(LAYER_FX);
  sides.renderOrder = 0;
  sides.frustumCulled = false;

  const group = new THREE.Group();
  group.add(sides, surface);
  return { surface, sides, ripples, group, y: o.y };
}
