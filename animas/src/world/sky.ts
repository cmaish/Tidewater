import * as THREE from 'three';
import { MOON_DIR } from './lights';

const SKY_GLSL = /* glsl */ `
uniform vec3 uMoonDir;
uniform float uStars;
float hash3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
vec3 skyColor(vec3 d) {
  float h = d.y;
  // Deep indigo overhead, a smoky violet-blue band at the horizon, the glow of the town below it.
  vec3 zenith = vec3(0.006, 0.009, 0.024);
  vec3 mid = vec3(0.018, 0.026, 0.06);
  vec3 horizon = vec3(0.05, 0.05, 0.085);
  vec3 c = mix(horizon, mid, smoothstep(0.0, 0.25, h));
  c = mix(c, zenith, smoothstep(0.25, 0.9, h));
  c = mix(c, vec3(0.012, 0.01, 0.014), smoothstep(0.0, -0.25, h));
  // Moon: a disc with limb darkening and a wide soft halo in the damp air.
  float md = dot(d, uMoonDir);
  float ang = acos(clamp(md, -1.0, 1.0));
  float disc = 1.0 - smoothstep(0.038, 0.041, ang);
  vec3 tang = normalize(cross(uMoonDir, vec3(0.0, 1.0, 0.0)));
  vec3 bit = cross(tang, uMoonDir);
  vec2 mp = vec2(dot(d, tang), dot(d, bit)) / 0.04;
  float maria = 0.0;
  maria += smoothstep(0.55, 0.0, length(mp - vec2(-0.25, 0.2))) * 0.35;
  maria += smoothstep(0.4, 0.0, length(mp - vec2(0.3, -0.1))) * 0.3;
  maria += smoothstep(0.3, 0.0, length(mp - vec2(0.05, -0.45))) * 0.25;
  float limb = sqrt(max(0.0, 1.0 - dot(mp, mp)));
  c += disc * vec3(2.6, 2.5, 2.25) * (0.75 + 0.25 * limb) * (1.0 - maria);
  c += vec3(0.16, 0.19, 0.28) * exp(-ang * 9.0) * 0.6 + vec3(0.05, 0.06, 0.1) * exp(-ang * 2.5);
  return c;
}
`;

/** The painted backdrop: a dome of night sky with stars and the moon (heavily defocused by the lens). */
export function buildSky(): THREE.Mesh {
  const mat = new THREE.ShaderMaterial({
    uniforms: { uMoonDir: { value: MOON_DIR.clone() }, uStars: { value: 1 } },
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
 * The environment for reflections (glass, wet stone, brass, the plinth's lacquer): the night sky, the moon,
 * and the warm glow of lamps and neon around the harbour, prefiltered for every roughness.
 */
export function buildEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const scene = new THREE.Scene();
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(50, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      uniforms: { uMoonDir: { value: MOON_DIR.clone() }, uStars: { value: 0 } },
      vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0);} ',
      fragmentShader: `varying vec3 vDir;\n${SKY_GLSL}\nvoid main(){ vec3 d = normalize(vDir); vec3 c = skyColor(d) * 3.0; c += vec3(0.25, 0.12, 0.05) * smoothstep(0.15, -0.05, d.y) * smoothstep(-0.5, -0.05, d.y); gl_FragColor = vec4(c, 1.0);} `,
    }),
  );
  scene.add(dome);
  // Lamps and signs as soft emitters around the horizon.
  const blob = (color: number, intensity: number, dir: THREE.Vector3, size: number) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(size, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity) }));
    m.position.copy(dir.normalize().multiplyScalar(40));
    scene.add(m);
  };
  blob(0xffb066, 6, new THREE.Vector3(-0.4, 0.15, 0.8), 2.2);
  blob(0xffb066, 6, new THREE.Vector3(0.6, 0.1, 0.7), 1.8);
  blob(0xff2f7d, 5, new THREE.Vector3(0.1, 0.35, -0.9), 3);
  blob(0x38d4ff, 4, new THREE.Vector3(0.8, 0.25, -0.5), 2);
  blob(0xffa050, 3, new THREE.Vector3(-0.8, 0.05, -0.4), 4);
  blob(0xffd9a0, 2, new THREE.Vector3(0.9, 0.3, 0.3), 2.5);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const rt = pmrem.fromScene(scene, 0.02);
  pmrem.dispose();
  return rt.texture;
}
