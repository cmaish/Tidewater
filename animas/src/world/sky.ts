import * as THREE from 'three';
import { MOON_DIR } from './lights';

type RGB = [number, number, number];

/** Everything that makes one sky: its gradient, the moon or sun, the glow round it and along the horizon. */
export interface SkyParams {
  /** Direction toward the moon or sun. */
  keyDir: THREE.Vector3;
  zenith: RGB;
  mid: RGB;
  horizon: RGB;
  /** Below the horizon (seen only past the edge of the table). */
  below: RGB;
  /** Disc radiance and angular radius (radians); maria 1 paints the moon's seas, 0 a plain sun. */
  disc: RGB;
  discRadius: number;
  maria: number;
  /** Two exponential glows round the disc: colour and falloff (bigger = tighter). */
  glowA: RGB;
  glowAk: number;
  glowB: RGB;
  glowBk: number;
  /** A band of light along the horizon on the key's side (sunrise, sunset, a town's glow). */
  horizonGlow: RGB;
  /** How tightly the horizon band gathers toward the key's azimuth. */
  horizonFocus: number;
  stars: number;
  /** For the reflections: how much brighter the dome is in the environment map, the warm light from below it,
   *  and soft emitters standing in for lamps and signs round about. */
  envBoost: number;
  envGround: RGB;
  envBlobs: { color: THREE.ColorRepresentation; intensity: number; dir: THREE.Vector3; size: number }[];
}

/** The harbour's night: deep indigo, a full moon high behind the town, the glow of lamps and neon. */
export const NIGHT_HARBOUR: SkyParams = {
  keyDir: MOON_DIR,
  zenith: [0.006, 0.009, 0.024],
  mid: [0.018, 0.026, 0.06],
  horizon: [0.05, 0.05, 0.085],
  below: [0.012, 0.01, 0.014],
  disc: [2.6, 2.5, 2.25],
  discRadius: 0.041,
  maria: 1,
  glowA: [0.096, 0.114, 0.168],
  glowAk: 9,
  glowB: [0.05, 0.06, 0.1],
  glowBk: 2.5,
  horizonGlow: [0, 0, 0],
  horizonFocus: 2,
  stars: 1,
  envBoost: 3,
  envGround: [0.25, 0.12, 0.05],
  envBlobs: [
    { color: 0xffb066, intensity: 6, dir: new THREE.Vector3(-0.4, 0.15, 0.8), size: 2.2 },
    { color: 0xffb066, intensity: 6, dir: new THREE.Vector3(0.6, 0.1, 0.7), size: 1.8 },
    { color: 0xff2f7d, intensity: 5, dir: new THREE.Vector3(0.1, 0.35, -0.9), size: 3 },
    { color: 0x38d4ff, intensity: 4, dir: new THREE.Vector3(0.8, 0.25, -0.5), size: 2 },
    { color: 0xffa050, intensity: 3, dir: new THREE.Vector3(-0.8, 0.05, -0.4), size: 4 },
    { color: 0xffd9a0, intensity: 2, dir: new THREE.Vector3(0.9, 0.3, 0.3), size: 2.5 },
  ],
};

const SKY_GLSL = /* glsl */ `
uniform vec3 uKeyDir, uZenith, uMid, uHorizon, uBelow, uDisc, uGlowA, uGlowB, uHorizonGlow;
uniform float uDiscR, uMaria, uGlowAk, uGlowBk, uHorizonFocus, uStars;
float hash3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
vec3 skyColor(vec3 d) {
  float h = d.y;
  vec3 c = mix(uHorizon, uMid, smoothstep(0.0, 0.25, h));
  c = mix(c, uZenith, smoothstep(0.25, 0.9, h));
  // The bright band along the horizon, gathered toward the key light's side of the sky.
  vec2 kd = normalize(uKeyDir.xz + vec2(1e-5));
  float side = dot(normalize(d.xz + vec2(1e-5)), kd) * 0.5 + 0.5;
  c += uHorizonGlow * pow(side, uHorizonFocus) * exp(-max(h, 0.0) * 7.0) * smoothstep(-0.08, 0.02, h);
  c = mix(c, uBelow, smoothstep(0.0, -0.25, h));
  // The disc, with limb darkening (and the moon's seas), and its glows in the damp air.
  float ang = acos(clamp(dot(d, uKeyDir), -1.0, 1.0));
  float disc = 1.0 - smoothstep(uDiscR * 0.93, uDiscR, ang);
  vec3 tang = normalize(cross(uKeyDir, vec3(0.0, 1.0, 0.0)));
  vec3 bit = cross(tang, uKeyDir);
  vec2 mp = vec2(dot(d, tang), dot(d, bit)) / (uDiscR * 0.976);
  float maria = 0.0;
  maria += smoothstep(0.55, 0.0, length(mp - vec2(-0.25, 0.2))) * 0.35;
  maria += smoothstep(0.4, 0.0, length(mp - vec2(0.3, -0.1))) * 0.3;
  maria += smoothstep(0.3, 0.0, length(mp - vec2(0.05, -0.45))) * 0.25;
  float limb = sqrt(max(0.0, 1.0 - dot(mp, mp)));
  c += disc * uDisc * (0.75 + 0.25 * limb) * (1.0 - maria * uMaria);
  c += uGlowA * exp(-ang * uGlowAk) + uGlowB * exp(-ang * uGlowBk);
  return c;
}
`;

function skyUniforms(p: SkyParams): Record<string, THREE.IUniform> {
  const v = (c: RGB) => ({ value: new THREE.Vector3(...c) });
  return {
    uKeyDir: { value: p.keyDir.clone().normalize() },
    uZenith: v(p.zenith),
    uMid: v(p.mid),
    uHorizon: v(p.horizon),
    uBelow: v(p.below),
    uDisc: v(p.disc),
    uGlowA: v(p.glowA),
    uGlowB: v(p.glowB),
    uHorizonGlow: v(p.horizonGlow),
    uDiscR: { value: p.discRadius },
    uMaria: { value: p.maria },
    uGlowAk: { value: p.glowAk },
    uGlowBk: { value: p.glowBk },
    uHorizonFocus: { value: p.horizonFocus },
    uStars: { value: p.stars },
  };
}

/** The painted backdrop: a dome of sky with the moon or sun and (at night) stars, heavily defocused by the lens. */
export function buildSky(p: SkyParams = NIGHT_HARBOUR): THREE.Mesh {
  const mat = new THREE.ShaderMaterial({
    uniforms: skyUniforms(p),
    side: THREE.BackSide,
    depthWrite: true,
    vertexShader: /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww;
  gl_Position.z = gl_Position.w * 0.999999;
}`,
    fragmentShader: /* glsl */ `
varying vec3 vDir;
${SKY_GLSL}
void main() {
  vec3 d = normalize(vDir);
  vec3 c = skyColor(d);
  // Stars: sparse, a few bright; they become soft discs of bokeh far out of focus.
  vec3 g = floor(d * 140.0);
  float s = hash3(g);
  float star = step(0.9965, s) * smoothstep(0.02, 0.25, d.y);
  vec3 tint = mix(vec3(1.0, 0.85, 0.7), vec3(0.75, 0.85, 1.0), hash3(g + 3.0));
  c += star * tint * (0.6 + 5.0 * pow(hash3(g + 7.0), 6.0)) * uStars;
  gl_FragColor = vec4(c, 1.0);
}`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 48, 24), mat);
  sky.frustumCulled = false;
  sky.renderOrder = -10;
  return sky;
}

/**
 * The environment for reflections (glass, wet stone, brass, the plinth's lacquer): the same sky, and the light of
 * lamps and signs round about as soft emitters, prefiltered for every roughness.
 */
export function buildEnvironment(renderer: THREE.WebGLRenderer, p: SkyParams = NIGHT_HARBOUR): THREE.Texture {
  const scene = new THREE.Scene();
  const uniforms = { ...skyUniforms(p), uStars: { value: 0 }, uBoost: { value: p.envBoost }, uGround: { value: new THREE.Vector3(...p.envGround) } };
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(50, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      uniforms,
      vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0);} ',
      fragmentShader: `varying vec3 vDir;\nuniform float uBoost;\nuniform vec3 uGround;\n${SKY_GLSL}\nvoid main(){ vec3 d = normalize(vDir); vec3 c = skyColor(d) * uBoost; c += uGround * smoothstep(0.15, -0.05, d.y) * smoothstep(-0.5, -0.05, d.y); gl_FragColor = vec4(c, 1.0);} `,
    }),
  );
  scene.add(dome);
  for (const b of p.envBlobs) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(b.size, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(b.color).multiplyScalar(b.intensity) }));
    m.position.copy(b.dir.clone().normalize().multiplyScalar(40));
    scene.add(m);
  }
  const pmrem = new THREE.PMREMGenerator(renderer);
  const rt = pmrem.fromScene(scene, 0.02);
  pmrem.dispose();
  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) {
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
  });
  // The PMREM is a cube render target (36 framebuffers): free all of it when its texture is disposed, not just the
  // texture, or every scene switch leaves the rest behind on the GPU.
  const free = () => {
    rt.texture.removeEventListener('dispose', free);
    rt.dispose();
  };
  rt.texture.addEventListener('dispose', free);
  return rt.texture;
}
