import { DEPTH_GLSL, Drifters, FX_LIGHTS_GLSL, LAYER_FX, NOISE_GLSL, Smoke, THREE, softSprite, type FxLights, type SharedUniforms } from '../../common';
import { SITE, h } from './terrain';

/**
 * The evening air: dusty haze lying over the hill and smoke from the pit and the stills, both lit by the low sun
 * with a forward-scattering phase, so they glow gold looking toward it and go mauve looking away; the shed's
 * shadow (and the roof over the stills) keeps the sun off what drifts under it.
 */

export interface ShedShade {
  /** x0, x1, z0, z1 of the roof. */
  box: THREE.Vector4;
  /** Eave and ridge heights. */
  y: THREE.Vector2;
}

const SUN_GLSL = /* glsl */ `
uniform vec4 uShedBox;
uniform vec2 uShedY;
// Henyey-Greenstein, normalised to 1 for isotropic scattering.
float phaseHG(float mu, float g) {
  return (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * mu, 1.5);
}
// How much of the sun reaches p: none under the roof, nor in its long shadow running off to the east.
float sunVis(vec3 p) {
  float inZ = smoothstep(uShedBox.z - 0.4, uShedBox.z + 0.4, p.z) * smoothstep(uShedBox.w + 0.4, uShedBox.w - 0.4, p.z);
  float inX = smoothstep(uShedBox.x - 0.6, uShedBox.x + 1.4, p.x);
  float top = mix(uShedY.x, uShedY.y, 0.55) - max(0.0, p.x - uShedBox.y) * 0.12;
  float under = smoothstep(top + 0.5, top - 0.5, p.y);
  // and the low sun skims in under the west eave
  float skim = smoothstep(uShedY.x - 0.3, uShedY.x - 1.6 - (p.x - uShedBox.x) * 0.12, p.y) * smoothstep(uShedBox.x + 5.0, uShedBox.x, p.x);
  return 1.0 - inZ * inX * under * (1.0 - skim * 0.7) * 0.9;
}
`;

function shadeUniforms(s: ShedShade) {
  return { uShedBox: { value: s.box }, uShedY: { value: s.y } };
}

/** A sheet of haze: drifting noise, depth-faded where it meets the ground, lit by sun, sky and fires. */
export function hazeMaterial(shared: SharedUniforms, fx: FxLights, shade: ShedShade, density: number, seed: number, scale = 0.2): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...shared, ...fx, ...shadeUniforms(shade), uDensity: { value: density }, uSeed: { value: seed }, uScale: { value: scale } },
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
varying vec3 vWorld;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`,
    fragmentShader: /* glsl */ `
uniform sampler2D tDepth;
uniform vec2 uResolution, uNearFar;
uniform float uTime, uInReflection, uDensity, uSeed, uScale;
varying vec3 vWorld;
${DEPTH_GLSL}
${FX_LIGHTS_GLSL}
${NOISE_GLSL}
${SUN_GLSL}
void main() {
  vec2 p = vWorld.xz * uScale + vec2(uSeed * 13.1, uSeed * 7.7);
  vec2 drift = vec2(-uTime * 0.03, uTime * 0.008);
  float n = fbm(p + drift + fbm(p * 0.6 - drift * 1.2) * 1.3);
  float d = (0.35 + smoothstep(0.35, 0.8, n)) * uDensity;
  float edge = min(10.0 - abs(vWorld.x), 10.0 - abs(vWorld.z));
  d *= smoothstep(0.0, 2.4, edge);
  if (uInReflection < 0.5) {
    vec2 suv = gl_FragCoord.xy / uResolution;
    float scene = viewDist(texture2D(tDepth, suv).r, uNearFar.x, uNearFar.y);
    float me = viewDist(gl_FragCoord.z, uNearFar.x, uNearFar.y);
    d *= clamp((scene - me) / 1.6, 0.0, 1.0);
  }
  vec3 v = normalize(vWorld - cameraPosition);
  float mu = dot(v, normalize(uMoonDir));
  float ph = phaseHG(mu, 0.62) * 0.55 + phaseHG(mu, 0.1) * 0.45;
  vec3 light = uAmbient * 1.6 + uMoonCol * ph * 0.16 * sunVis(vWorld) + fxPointLight(vWorld, 0.6) * 0.45;
  gl_FragColor = vec4(light, d);
}`,
  });
}

/** Smoke puffs, sunlit: brighter on the side toward the sun and glowing when seen against it. */
export function sunSmokeMaterial(shared: SharedUniforms, fx: FxLights, shade: ShedShade): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...shared, ...fx, ...shadeUniforms(shade) },
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
attribute vec3 aOffset;
attribute vec4 aColor;
attribute float aSize;
uniform vec3 uMoonDir;
varying vec2 vUv;
varying vec4 vColor;
varying vec3 vWorld;
varying float vDepth;
varying vec2 vSun;
void main() {
  vUv = uv;
  vColor = aColor;
  vWorld = aOffset;
  vec4 c = viewMatrix * vec4(aOffset, 1.0);
  vDepth = -c.z;
  float a = aColor.a * 6.0 + aOffset.y * 0.7;
  mat2 rot = mat2(cos(a), -sin(a), sin(a), cos(a));
  vec2 q = rot * position.xy;
  c.xy += q * aSize;
  // the sun's direction across the sprite (in the sprite's own, rotated frame)
  vec3 sv = (viewMatrix * vec4(uMoonDir, 0.0)).xyz;
  vSun = transpose(rot) * normalize(sv.xy + vec2(1e-4));
  gl_Position = projectionMatrix * c;
}`,
    fragmentShader: /* glsl */ `
uniform sampler2D tDepth;
uniform vec2 uResolution, uNearFar;
uniform float uTime, uInReflection;
varying vec2 vUv;
varying vec4 vColor;
varying vec3 vWorld;
varying float vDepth;
varying vec2 vSun;
${DEPTH_GLSL}
${FX_LIGHTS_GLSL}
${NOISE_GLSL}
${SUN_GLSL}
void main() {
  vec2 p = vUv - 0.5;
  float r = length(p) * 2.0;
  float n = fbm(vUv * 2.6 + vColor.a * 17.0 + uTime * 0.04);
  float a = smoothstep(1.0, 0.15, r + (n - 0.5) * 1.0) * vColor.a;
  if (uInReflection < 0.5) {
    vec2 suv = gl_FragCoord.xy / uResolution;
    float scene = viewDist(texture2D(tDepth, suv).r, uNearFar.x, uNearFar.y);
    a *= clamp((scene - vDepth) / 0.5, 0.0, 1.0);
  }
  vec3 v = normalize(vWorld - cameraPosition);
  float mu = dot(v, normalize(uMoonDir));
  float ph = phaseHG(mu, 0.55) * 0.7 + 0.3;
  // the side toward the sun is lit, the far side in the puff's own shade
  float side = clamp(0.55 + dot(p * 2.0, vSun) * 0.6 - (n - 0.5) * 0.5, 0.12, 1.0);
  float sun = sunVis(vWorld);
  vec3 light = uAmbient * 2.6 + uMoonCol * (side * 0.32 + ph * 0.2) * sun + fxPointLight(vWorld, 0.5) * 0.55;
  gl_FragColor = vec4(light * vColor.rgb, a * 0.6);
}`,
  });
}

export interface Air {
  group: THREE.Group;
  smoke: Smoke;
  update(t: number, dt: number): void;
}

export function buildAir(shared: SharedUniforms, fx: FxLights, shade: ShedShade): Air {
  const group = new THREE.Group();

  // Haze: a thin golden layer over the whole hill, a thicker one lying in the field below the brow.
  const sheets: [number, number, number, number, number, number, number][] = [
    [0, 2.0, 0, 20, 20, 0.035, 0.18],
    [-6.6, 1.0, 0, 8, 20, 0.08, 0.24],
    [0, 3.2, 0, 20, 20, 0.025, 0.12],
  ];
  sheets.forEach(([x, y, z, w, d, dens, sc], i) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), hazeMaterial(shared, fx, shade, dens, i * 1.91 + 0.3, sc));
    m.position.set(x, y, z);
    m.layers.set(LAYER_FX);
    m.renderOrder = 3 + i * 0.01;
    m.frustumCulled = false;
    group.add(m);
  });

  // Smoke: one pool of puffs for the pit, the fireboxes and the thatch, drifting east on the evening breeze.
  const smoke = new Smoke(shared, fx, 170, new THREE.Vector3(0.2, 0.02, -0.05));
  (smoke.mesh.material as THREE.Material).dispose();
  smoke.mesh.material = sunSmokeMaterial(shared, fx, shade);
  group.add(smoke.mesh);

  // Dust motes and seed fluff adrift in the slanting light.
  const motes = new Drifters({
    count: 150,
    geometry: new THREE.PlaneGeometry(0.022, 0.022),
    material: new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
    color: (r) => new THREE.Color(1.6, 1.0, 0.55).multiplyScalar(0.5 + r() * 0.9),
    box: { x0: -9.5, x1: 9.5, y0: 0.8, y1: 4.8, z0: -9.5, z1: 9.5 },
    ground: (x, z) => h(x, z),
    wind: new THREE.Vector3(0.12, 0.015, -0.03),
    fall: [0.004, 0.03],
  });
  motes.mesh.layers.set(LAYER_FX);
  motes.mesh.renderOrder = 8;
  group.add(motes.mesh);

  const fluff = new Drifters({
    count: 34,
    geometry: new THREE.PlaneGeometry(0.09, 0.09),
    material: new THREE.MeshBasicMaterial({ map: softSprite(), color: 0xffffff, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
    color: (r) => new THREE.Color(1.3, 1.05, 0.8).multiplyScalar(0.6 + r() * 0.5),
    box: { x0: -9.5, x1: 9.5, y0: 1.2, y1: 5.5, z0: -9.5, z1: 9.5 },
    ground: (x, z) => h(x, z),
    wind: new THREE.Vector3(0.22, 0.03, -0.04),
    fall: [0.01, 0.05],
  });
  fluff.mesh.layers.set(LAYER_FX);
  fluff.mesh.renderOrder = 8;
  group.add(fluff.mesh);

  void SITE;
  return {
    group,
    smoke,
    update(t, dt) {
      smoke.update(t, dt);
      motes.update(t, dt);
      fluff.update(t, dt);
    },
  };
}
