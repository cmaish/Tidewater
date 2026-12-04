import * as THREE from 'three';
import type { GlobalUniforms } from './worldMaterial';

const COUNT = 70;
const SPAN = 14;

/**
 * Sunlit motes drifting over the table: warm specks that wrap around the camera's target, so there are always a
 * few in view. Out of the focus band they bloom into soft bokeh through the tilt-shift.
 */
export class Motes {
  readonly points: THREE.Points;
  private uniforms: { uCentre: { value: THREE.Vector3 }; uPixel: { value: number }; uAmount: { value: number } };

  constructor(global: GlobalUniforms) {
    const pos = new Float32Array(COUNT * 3);
    const seed = new Float32Array(COUNT);
    let s = 7;
    const rand = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < COUNT; i++) {
      pos.set([rand() * SPAN, rand() * 3.2, rand() * SPAN], i * 3);
      seed[i] = rand();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    this.uniforms = { uCentre: { value: new THREE.Vector3() }, uPixel: { value: 1 }, uAmount: { value: 1 } };
    this.points = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { ...this.uniforms, uTime: global.uTime, uUnit: global.uPxPerUnit, uLantern: global.uLantern },
        vertexShader: /* glsl */ `
attribute float aSeed;
uniform vec3 uCentre;
uniform float uTime;
uniform float uPixel;
uniform float uUnit;
uniform float uAmount;
varying float vA;
void main() {
  // Drift on a slow wandering path, and wrap within a box that follows the camera target.
  vec3 p = position;
  float t = uTime * (0.05 + aSeed * 0.05);
  p.x += t * 1.4 + sin(uTime * 0.21 + aSeed * 30.0) * 0.6;
  p.z += t * 0.6 + cos(uTime * 0.17 + aSeed * 21.0) * 0.6;
  p.y += sin(uTime * 0.3 + aSeed * 12.0) * 0.35;
  vec3 c = uCentre - vec3(${SPAN / 2}.0, 0.0, ${SPAN / 2}.0);
  p.xz = c.xz + mod(p.xz - c.xz, ${SPAN}.0);
  p.y += uCentre.y + 0.4;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  // Twinkle in and out; each mote lives a few seconds, then rests.
  float life = sin(uTime * (0.35 + aSeed * 0.4) + aSeed * 50.0);
  vA = smoothstep(0.1, 0.8, life) * uAmount;
  gl_PointSize = vA > 0.01 ? clamp(uUnit * (0.07 + aSeed * 0.05), 2.5 * uPixel, 14.0 * uPixel) : 0.0;
}`,
        fragmentShader: /* glsl */ `
uniform float uLantern;
varying float vA;
void main() {
  float r = length(gl_PointCoord * 2.0 - 1.0);
  float a = (smoothstep(1.0, 0.0, r) * 0.35 + smoothstep(0.35, 0.0, r) * 0.65) * vA * 0.8;
  vec3 c = mix(vec3(1.0, 0.92, 0.7), vec3(1.0, 0.78, 0.45), uLantern);
  gl_FragColor = vec4(c * a, a);
}`,
      }),
    );
    this.points.frustumCulled = false;
    this.points.renderOrder = 7;
  }

  update(centre: THREE.Vector3, pixelRatio: number, amount = 1): void {
    this.uniforms.uCentre.value.copy(centre);
    this.uniforms.uPixel.value = pixelRatio;
    this.uniforms.uAmount.value = amount;
  }
}
