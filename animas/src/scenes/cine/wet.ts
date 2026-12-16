import * as THREE from 'three';
import { FX_LIGHTS_GLSL, LAYER_FX, NOISE_GLSL, type FxLights, type SharedUniforms } from '../../common';
import { CAR } from './car';
import { AWNING, BACK_KERB, FACADE_Z, FRONT_KERB, HALF, MARQUEE, SIDE_KERB, STREET_Y, WALK_Y, CORNER_X } from './layout';

const f = (x: number) => x.toFixed(3);

/** Where the street drains: a grate in the gutter in front of the cinema. */
export const DRAIN = new THREE.Vector3(-0.6, STREET_Y, BACK_KERB + 0.18);

/**
 * The wet street: a film over the asphalt and the flags, drawn after the opaque scene. It mirrors the world (the
 * pipeline's reflection of everything above the street) — sharply in puddles, smeared into long vertical streaks
 * on the glossy asphalt between them — rippled by raindrops, running in the gutters, and darkens what it covers.
 * Premultiplied: what it adds is the reflection, and the alpha is how much of the dry street it hides.
 */
export function buildWetStreet(shared: SharedUniforms, fx: FxLights): THREE.Mesh {
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...shared, ...fx },
    transparent: true,
    premultipliedAlpha: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -4,
    vertexShader: /* glsl */ `
uniform mat4 uReflMatrix;
varying vec3 vWorld;
varying vec4 vRefl;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  vRefl = uReflMatrix * wp;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`,
    fragmentShader: /* glsl */ `
uniform sampler2D tRefl;
uniform float uTime;
varying vec3 vWorld;
varying vec4 vRefl;
${NOISE_GLSL}
${FX_LIGHTS_GLSL}

float boxMask(vec2 p, vec4 b, float soft) {
  vec2 d = max(b.xy - p, p - b.zw);
  return 1.0 - smoothstep(-soft, soft * 0.5, max(d.x, d.y));
}

// Raindrop rings: one drop per cell at a time, at a random spot, each ring a narrow wave packet that spreads
// and fades. Returns the slope it puts on the water.
vec2 rings(vec2 p, float t, float cell, float seed) {
  vec2 id = floor(p / cell);
  float h = hh(id + seed);
  float period = 0.7 + h * 0.8;
  float k = floor(t / period + h * 7.0);
  vec2 c = (id + 0.3 + 0.4 * vec2(hh(id + k * 1.37 + seed), hh(id + k * 2.71 + 9.1 + seed))) * cell;
  float age = fract(t / period + h * 7.0);
  vec2 d = p - c;
  float r = length(d);
  float R = age * cell * 0.42;
  float x = r - R;
  float env = (1.0 - age) * (1.0 - age);
  float w = sin(x * 70.0) * exp(-x * x * 900.0) * env;
  return d / max(r, 1e-3) * w;
}

void main() {
  vec2 p = vWorld.xz;
  bool road = vWorld.y < ${f((STREET_Y + WALK_Y) / 2)};

  // How wet: the road is soaked, the pavement damp, and nothing under the marquee or the café's awning.
  float shelter = max(boxMask(p, vec4(${f(MARQUEE.x0)}, ${f(FACADE_Z - 2.0)}, ${f(MARQUEE.x1)}, ${f(MARQUEE.z1 - 0.12)}), 0.3),
                      boxMask(p, vec4(${f(AWNING.x0)}, ${f(FACADE_Z - 1.0)}, ${f(AWNING.x1)}, ${f(AWNING.z1 - 0.1)}), 0.25));
  float wet = road ? 1.0 : 0.62;
  wet *= 1.0 - shelter;

  // The gutters, along each kerb on the road side, and the water running in them toward the drain.
  float gut = 0.0;
  vec2 flow = vec2(0.0);
  if (road) {
    float dBack = p.x < ${f(SIDE_KERB)} ? abs(p.y - ${f(BACK_KERB)}) : 9.0;
    float dFront = abs(p.y - ${f(FRONT_KERB)});
    float dSide = p.y < ${f(BACK_KERB)} ? abs(p.x - ${f(SIDE_KERB)}) : 9.0;
    float dk = min(min(dBack, dFront), dSide);
    gut = 1.0 - smoothstep(0.06, 0.42, dk);
    vec2 dir = dSide < min(dBack, dFront) ? vec2(0.0, 1.0) : vec2(sign(${f(DRAIN.x)} - p.x), 0.0);
    float along = dot(p, dir);
    float ph = (along - uTime * 0.85) * 13.0 + vn(p * 4.0 + uTime * 0.3) * 5.0;
    flow = (dir * cos(ph) * 0.5 + vec2(-dir.y, dir.x) * sin(ph * 0.6 + along * 4.0) * 0.25) * gut;
    // Water gathering round the drain grate.
    gut = max(gut, 1.0 - smoothstep(0.2, 0.9, length(p - vec2(${f(DRAIN.x)}, ${f(DRAIN.z)}))));
  }

  // Puddles in the dips: mirror-flat water; between them, wet asphalt, glossy but rough.
  float n = fbm(p * 0.38 + vec2(3.7, 1.3)) + fbm(p * 1.6) * 0.12;
  float bias = road ? gut * 0.5 - 0.04 - smoothstep(2.0, 0.0, abs(p.y - ${f((BACK_KERB + FRONT_KERB) / 2)})) * 0.04 : -0.16;
  float puddle = smoothstep(0.5, 0.56, n + bias) * wet;
  puddle = max(puddle, gut * 0.85 * wet);

  vec2 s = rings(p, uTime, 0.85, 0.0) + rings(p + 0.43, uTime * 1.07 + 3.1, 0.85, 5.3) + rings(p * 1.31 + 0.2, uTime * 0.93 + 1.7, 0.85, 11.9) * 0.8;
  s *= wet * (0.5 + 0.5 * puddle);
  vec2 micro = vec2(vn(p * 11.0) - 0.5, vn(p * 11.0 + 17.0) - 0.5) * (1.0 - puddle) * wet;
  vec2 slope = s * 0.55 + micro * 0.5 + flow * 0.35;
  vec3 N = normalize(vec3(-slope.x, 1.0, -slope.y));
  vec3 V = normalize(cameraPosition - vWorld);
  float NdV = max(dot(N, V), 0.0);
  float F = 0.04 + 0.96 * pow(1.0 - NdV, 5.0);

  // The mirror, pushed about by the slopes: sideways a little, along the view a lot.
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 fwd = normalize(vec3(-viewMatrix[0][2], 0.0, -viewMatrix[2][2]));
  vec3 Nd = N - vec3(0.0, 1.0, 0.0);
  vec2 ruv = vRefl.xy / vRefl.w + vec2(dot(Nd, right) * 0.03, dot(Nd, fwd) * 0.07);
  vec3 sharp = texture2D(tRefl, ruv).rgb * 0.6 + texture2D(tRefl, ruv + vec2(0.0015, 0.0)).rgb * 0.2 + texture2D(tRefl, ruv - vec2(0.0015, 0.0)).rgb * 0.2;
  // Long streaks: the light of each lamp smeared down the asphalt toward the eye, broken up by the grain.
  float j = hh(gl_FragCoord.xy + vec2(fract(uTime * 7.0) * 61.0, 0.0));
  float grain = vn(p * vec2(3.0, 0.6) + 4.0);
  float len = 0.06 + grain * 0.04;
  vec3 streak = vec3(0.0);
  float wsum = 0.0;
  for (int i = -5; i <= 5; i++) {
    float k = (float(i) + j - 0.5) / 5.0;
    float w = exp(-k * k * 2.0);
    streak += texture2D(tRefl, ruv + vec2(k * 0.003, k * len)).rgb * w;
    wsum += w;
  }
  streak /= wsum;
  vec3 refl = mix(streak, sharp, puddle);
  // Oil: a rainbow film on the water where cars stand and drip, and in a few slicks along the road.
  if (road) {
    vec2 dc = (p - vec2(${f(CAR.x)}, ${f(CAR.z)})) * vec2(0.42, 1.0);
    float oil = (1.0 - smoothstep(0.4, 1.4, length(dc))) * 0.9 + smoothstep(0.66, 0.74, fbm(p * 0.7 + vec2(11.3, 4.1))) * 0.7;
    oil *= wet * (0.35 + 0.65 * puddle);
    float th = fbm(p * 2.6 + vec2(uTime * 0.02, 0.0)) * 2.2 + length(s) * 3.0;
    vec3 irid = 0.5 + 0.5 * cos(6.2832 * (th + vec3(0.0, 0.33, 0.67)));
    refl *= mix(vec3(1.0), irid * 1.8, clamp(oil, 0.0, 1.0) * 0.65);
    refl += irid * oil * 0.004;
  }

  float glossy = clamp(0.3 + F * 2.0, 0.0, 0.75) * wet;
  float mirror = clamp(0.6 + F * 2.0, 0.0, 0.95) * wet;
  float k = mix(glossy, mirror, puddle);

  // Broad sheen of the lamps on the wet ground (for the ones the mirror can't see), and the ring crests catching
  // the light so the rain shows even where nothing bright is reflected.
  vec3 sheen = vec3(0.0);
  for (int i = 0; i < FX_LIGHTS; i++) {
    vec3 L = uLightPos[i] - vWorld;
    float d2 = dot(L, L);
    vec3 H = normalize(normalize(L) + V);
    sheen += uLightCol[i] * pow(max(dot(N, H), 0.0), 90.0) / (1.0 + d2 * 0.12);
  }
  float crest = length(s) * 2.0;
  vec3 add = refl * k + sheen * 0.05 * wet + crest * (uAmbient * 0.3 + fxPointLight(vWorld + vec3(0.0, 0.5, 0.0), 0.35) * 0.012) * wet;
  float darken = road ? 0.38 : 0.25;
  float a = clamp(k + (1.0 - k) * darken * wet, 0.0, 1.0);
  gl_FragColor = vec4(add, a);
}`,
  });

  // Planes over the roadway and the pavements, a hair above each.
  const parts: [number, number, number, number, number][] = [
    [-HALF, HALF, BACK_KERB, FRONT_KERB, STREET_Y],
    [SIDE_KERB, HALF, -HALF, BACK_KERB, STREET_Y],
    [-HALF, SIDE_KERB, FACADE_Z, BACK_KERB, WALK_Y],
    [CORNER_X, SIDE_KERB, -HALF, FACADE_Z, WALK_Y],
    [-HALF, HALF, FRONT_KERB, HALF, WALK_Y],
  ];
  const pos: number[] = [];
  const idx: number[] = [];
  for (const [x0, x1, z0, z1, y] of parts) {
    const b = pos.length / 3;
    pos.push(x0, y + 0.004, z0, x1, y + 0.004, z0, x1, y + 0.004, z1, x0, y + 0.004, z1);
    idx.push(b, b + 2, b + 1, b, b + 3, b + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  const mesh = new THREE.Mesh(g, mat);
  mesh.layers.set(LAYER_FX);
  mesh.renderOrder = 0;
  mesh.frustumCulled = false;
  return mesh;
}
