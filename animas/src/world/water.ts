import * as THREE from 'three';
import { waterNormalTexture } from '../../../src/render/waterNormals';
import { DEPTH_GLSL, LAYER_FX, type SharedUniforms } from '../pipeline';
import { HALF, QUAY_Z, SEA_Y, seabed } from './layout';
import type { FxLights } from './lights';

/** GLSL for the point lights that effects (water, fog) light themselves with. */
export const FX_LIGHTS_GLSL = /* glsl */ `
#define FX_LIGHTS 10
uniform vec3 uLightPos[FX_LIGHTS];
uniform vec3 uLightCol[FX_LIGHTS];
uniform vec3 uBeamPos;
uniform vec3 uBeamDir;
uniform vec3 uBeamCol;
uniform vec3 uMoonDir;
uniform vec3 uMoonCol;
uniform vec3 uAmbient;
vec3 fxPointLight(vec3 p, float k) {
  vec3 s = vec3(0.0);
  for (int i = 0; i < FX_LIGHTS; i++) {
    vec3 d = uLightPos[i] - p;
    s += uLightCol[i] / (1.0 + dot(d, d) * k);
  }
  return s;
}
// Light scattered toward the eye from the lighthouse beams (two opposed cones) at point p.
float fxBeam(vec3 p, float width) {
  vec3 d = p - uBeamPos;
  float along = dot(d, uBeamDir);
  vec3 perp = d - uBeamDir * along;
  float r = length(perp);
  float a = abs(along);
  float w = width * (0.25 + a * 0.12);
  return exp(-r * r / (w * w)) / (1.0 + a * 0.08) * smoothstep(0.3, 1.2, a);
}
`;

export interface Water {
  surface: THREE.Mesh;
  sides: THREE.Mesh;
  /** A bobbing float or hull: makes rings in the water. Up to four. */
  ripples: THREE.Vector4[];
}

/** Where a body of water lies: a rectangle in plan at height y over a bed, and the cut faces to show it in. */
export interface WaterRegion {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  y: number;
  bed: (x: number, z: number) => number;
  /** Cut faces of the block that show the water in section: from a to b in plan, facing (nx, nz). */
  faces: [number, number, number, number, number, number, number][];
  /** Absorption per unit of depth (red goes first), and the colour of light scattered in the water. */
  absorb?: [number, number, number];
  scatter?: [number, number, number];
}

export const HARBOUR_WATER: WaterRegion = {
  x0: -HALF,
  x1: HALF,
  z0: QUAY_Z,
  z1: HALF,
  y: SEA_Y,
  bed: seabed,
  faces: [
    [-HALF, HALF, HALF, HALF, 0, 1, 80],
    [HALF, HALF, HALF, QUAY_Z, 1, 0, 40],
    [-HALF, QUAY_Z, -HALF, HALF, -1, 0, 40],
  ],
};

export function buildWater(shared: SharedUniforms, fx: FxLights, region: WaterRegion = HARBOUR_WATER): Water {
  const ab = region.absorb ?? [1.1, 0.42, 0.34];
  const sc = region.scatter ?? [0.1, 0.26, 0.3];
  const normals = waterNormalTexture();
  const ripples = [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, 0, 0));
  const common = {
    ...shared,
    ...fx,
    tNormal: { value: normals },
    uAbsorb: { value: new THREE.Vector3(...ab) },
    uScatter: { value: new THREE.Vector3(...sc) },
    uRipples: { value: ripples },
  };

  const surfaceMat = new THREE.ShaderMaterial({
    uniforms: common,
    transparent: true,
    depthWrite: true,
    vertexShader: /* glsl */ `
uniform float uTime;
uniform mat4 uReflMatrix;
varying vec3 vWorld;
varying vec4 vRefl;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  // A slow swell, tiny at this scale but enough to make the reflections breathe.
  wp.y += sin(wp.x * 0.7 + uTime * 0.8) * 0.012 + sin(wp.z * 0.9 - uTime * 0.6) * 0.01;
  vWorld = wp.xyz;
  vRefl = uReflMatrix * wp;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`,
    fragmentShader: /* glsl */ `
uniform sampler2D tOpaque, tDepth, tRefl, tNormal;
uniform vec2 uResolution, uNearFar;
uniform vec3 uAbsorb, uScatter;
uniform float uTime, uInReflection;
uniform vec4 uRipples[4];
varying vec3 vWorld;
varying vec4 vRefl;
${DEPTH_GLSL}
${FX_LIGHTS_GLSL}

vec2 slope(vec2 p, float scale, vec2 vel) {
  return texture2D(tNormal, p * scale + vel * uTime).rg - 0.5;
}

void main() {
  vec2 suv = gl_FragCoord.xy / uResolution;
  // Wave slopes: scrolling octaves of the tileable wind-sea texture, at the scale of a harbour model, a chop of
  // ripples a few centimetres long. A finer octave only roughens the glints, breaking them into sparkle.
  vec2 s = slope(vWorld.xz, 0.16, vec2(0.010, 0.006)) * 0.55
         + slope(vWorld.xz, 0.42, vec2(-0.016, 0.02)) * 0.5
         + slope(vWorld.xz, 1.1, vec2(0.04, -0.03)) * 0.3;
  vec2 fine = slope(vWorld.xz, 2.9, vec2(-0.05, 0.07)) + slope(vWorld.xz.yx, 4.7, vec2(0.06, 0.045)) * 0.7;
  // Rings from things bobbing in the water.
  for (int i = 0; i < 4; i++) {
    vec4 rp = uRipples[i];
    if (rp.w <= 0.0) continue;
    vec2 d = vWorld.xz - rp.xy;
    float r = length(d);
    float ring = sin(r * 22.0 - uTime * 5.0 + rp.z) * exp(-r * 2.2) * rp.w;
    s += d / max(r, 0.001) * ring * 0.35;
  }
  vec3 N = normalize(vec3(-s.x * 0.24, 1.0, -s.y * 0.24));
  vec3 V = normalize(cameraPosition - vWorld);
  float NdV = max(dot(N, V), 0.0);
  float F = 0.02 + 0.98 * pow(1.0 - NdV, 5.0);

  // Reflection: the mirrored scene, pushed about by the waves. Offsets are bigger along the view's vertical,
  // so lights draw long streaks down the water as they do on a real harbour at night.
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 fwd = normalize(vec3(-viewMatrix[0][2], 0.0, -viewMatrix[2][2]));
  vec3 Nd = N - vec3(0.0, 1.0, 0.0);
  vec2 off = vec2(dot(Nd, right) * 0.035, dot(Nd, fwd) * 0.13);
  vec2 ruv = vRefl.xy / vRefl.w + off;
  vec3 refl = vec3(0.0);
  refl += texture2D(tRefl, ruv).rgb * 0.36;
  refl += texture2D(tRefl, ruv + vec2(0.0, 0.006)).rgb * 0.22;
  refl += texture2D(tRefl, ruv - vec2(0.0, 0.006)).rgb * 0.22;
  refl += texture2D(tRefl, ruv + vec2(0.0, 0.014)).rgb * 0.1;
  refl += texture2D(tRefl, ruv - vec2(0.0, 0.014)).rgb * 0.1;

  // Refraction and absorption by the water between the surface and what lies under it.
  float surfZ = viewDist(gl_FragCoord.z, uNearFar.x, uNearFar.y);
  float behind = viewDist(texture2D(tDepth, suv).r, uNearFar.x, uNearFar.y);
  float thick0 = max(behind - surfZ, 0.0);
  vec2 ruv2 = suv + vec2(dot(Nd, right), dot(Nd, fwd)) * 0.03 * clamp(thick0, 0.0, 1.0);
  float behind2 = viewDist(texture2D(tDepth, ruv2).r, uNearFar.x, uNearFar.y);
  if (behind2 < surfZ) { ruv2 = suv; behind2 = behind; }
  float thick = max(behind2 - surfZ, 0.0);
  vec3 under = texture2D(tOpaque, ruv2).rgb;
  vec3 trans = exp(-thick * uAbsorb);
  // Light scattered in the water: dim moonlit teal, warmer near the lamps.
  vec3 scatter = uAmbient * uScatter * 0.6 + fxPointLight(vWorld - vec3(0.0, 0.6, 0.0), 0.5) * uScatter * vec3(0.5, 0.35, 0.27);
  vec3 body = under * trans + scatter * (1.0 - exp(-thick * 0.8));
  if (uInReflection > 0.5) body = scatter;

  // Sharp glints of the lamps and the moon on the tiny facets: a rougher normal, a tight lobe, and a sparkle mask
  // so the glade is made of points of light rather than smooth patches.
  vec3 Ng = normalize(vec3(-(s.x + fine.x * 0.5) * 0.24, 1.0, -(s.y + fine.y * 0.5) * 0.24));
  float sparkle = smoothstep(0.1, 0.3, fine.x * fine.y * 4.0 + 0.12);
  vec3 glint = vec3(0.0);
  for (int i = 0; i < FX_LIGHTS; i++) {
    vec3 L = uLightPos[i] - vWorld;
    float d2 = dot(L, L);
    L = normalize(L);
    vec3 H = normalize(L + V);
    glint += uLightCol[i] * pow(max(dot(Ng, H), 0.0), 900.0) * 2.0 / (1.0 + d2 * 0.08);
  }
  vec3 Hm = normalize(uMoonDir + V);
  glint += uMoonCol * pow(max(dot(Ng, Hm), 0.0), 2600.0) * 1.6;
  glint *= sparkle;

  vec3 col = mix(body, refl, F) + glint;
  // A faint line of foam where the water touches stone and timber.
  float foam = (1.0 - smoothstep(0.0, 0.12, thick0)) * (0.6 + 0.4 * sin(uTime * 1.7 + vWorld.x * 9.0 + vWorld.z * 7.0));
  col += foam * (uAmbient * 0.25 + fxPointLight(vWorld, 0.6) * 0.03);
  float alpha = smoothstep(0.0, 0.04, thick0);
  if (uInReflection > 0.5) alpha = 1.0;
  gl_FragColor = vec4(col, alpha);
}`,
  });

  const W = region.x1 - region.x0;
  const D = region.z1 - region.z0;
  const geo = new THREE.PlaneGeometry(W, D, 60, 30);
  geo.rotateX(-Math.PI / 2);
  geo.translate((region.x0 + region.x1) / 2, region.y, region.z0 + D / 2);
  const surface = new THREE.Mesh(geo, surfaceMat);
  surface.layers.set(LAYER_FX);
  surface.renderOrder = 1;
  surface.frustumCulled = false;

  // The cut faces of the water: looking into the harbour through the side of the model, like cast resin.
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
uniform vec3 uAbsorb, uScatter;
uniform float uTime, uInReflection;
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
  vec3 trans = exp(-thick * uAbsorb * 0.5);
  float depth = clamp(-vWorld.y / 2.5, 0.0, 1.0);
  vec3 scatter = uAmbient * uScatter * 0.75 * (1.0 - depth * 0.6)
               + fxPointLight(vWorld, 0.35) * vec3(0.03, 0.05, 0.045) * (1.0 - depth);
  vec3 col = under * trans + scatter * (1.0 - exp(-thick * 0.35));
  // The resin face itself: a soft sheen and a bright meniscus line at the waterline.
  vec3 V = normalize(cameraPosition - vWorld);
  float F = 0.03 + 0.97 * pow(1.0 - max(dot(vNormal, V), 0.0), 5.0);
  col += uAmbient * 0.25 * F;
  float meniscus = exp(-pow((vWorld.y - ${region.y.toFixed(3)}) / 0.025, 2.0));
  col += meniscus * (uAmbient * 0.8 + fxPointLight(vWorld, 0.4) * 0.05);
  // Fine suspended specks drifting in the water.
  float speck = step(0.9985, fract(sin(dot(floor(vWorld.xy * 60.0 + vec2(uTime * 0.6, uTime * 0.2)), vec2(12.9898, 78.233))) * 43758.5453));
  col += speck * scatter * 3.0;
  gl_FragColor = vec4(col, 1.0);
}`,
  });
  const P: number[] = [];
  const Nn: number[] = [];
  const face = (ax: number, az: number, bx: number, bz: number, nx: number, nz: number, steps: number) => {
    for (let i = 0; i < steps; i++) {
      const t0 = i / steps;
      const t1 = (i + 1) / steps;
      const x0 = ax + (bx - ax) * t0;
      const z0 = az + (bz - az) * t0;
      const x1 = ax + (bx - ax) * t1;
      const z1 = az + (bz - az) * t1;
      const y0 = region.bed(x0, z0);
      const y1 = region.bed(x1, z1);
      const tri = [
        [x0, y0, z0],
        [x1, y1, z1],
        [x1, region.y, z1],
        [x0, y0, z0],
        [x1, region.y, z1],
        [x0, region.y, z0],
      ];
      // wind counter-clockwise seen from outside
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
  for (const f of region.faces) face(...f);
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  sg.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3));
  const sides = new THREE.Mesh(sg, sideMat);
  sides.layers.set(LAYER_FX);
  sides.renderOrder = 0;
  return { surface, sides, ripples };
}
