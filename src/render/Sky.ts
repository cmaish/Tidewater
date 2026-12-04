import * as THREE from 'three';
import type { GlobalUniforms } from './worldMaterial';
import type { PostParams } from './PostFX';

/** One moment of the day. Colours are sRGB hex; angles in degrees. */
interface DayKey {
  t: number;
  sunAz: number;
  sunEl: number;
  sun: string;
  sunI: number;
  hemiSky: string;
  hemiGround: string;
  hemiI: number;
  skyTop: string;
  skyHorizon: string;
  bgTop: string;
  bgBottom: string;
  shallow: string;
  deep: string;
  grade: string;
  lantern: number;
  bloom: number;
  exposure: number;
}

/** Morning → noon → afternoon → dusk. The district's progress walks along this. */
const KEYS: DayKey[] = [
  {
    t: 0, sunAz: 68, sunEl: 24, sun: '#ffe0bd', sunI: 2.5, hemiSky: '#d3e2ea', hemiGround: '#b39878', hemiI: 1.45,
    skyTop: '#c9e2e6', skyHorizon: '#f9e9d6', bgTop: '#f1e8db', bgBottom: '#eadbc6', shallow: '#8ee0d6', deep: '#2f8f9f',
    grade: '#fff7ef', lantern: 0, bloom: 0.14, exposure: 1.02,
  },
  {
    t: 0.4, sunAz: 18, sunEl: 52, sun: '#fff6e8', sunI: 2.9, hemiSky: '#d6e6ef', hemiGround: '#b8a284', hemiI: 1.5,
    skyTop: '#bfe0e6', skyHorizon: '#f4eee2', bgTop: '#f0e9de', bgBottom: '#ecdecb', shallow: '#86ddd3', deep: '#2a8a9c',
    grade: '#ffffff', lantern: 0, bloom: 0.12, exposure: 1.0,
  },
  {
    t: 0.75, sunAz: -30, sunEl: 32, sun: '#ffd9a8', sunI: 2.6, hemiSky: '#d9d9e2', hemiGround: '#b0896a', hemiI: 1.35,
    skyTop: '#c6d6e0', skyHorizon: '#f8dcb8', bgTop: '#efe3d6', bgBottom: '#edd3b6', shallow: '#8ad6c8', deep: '#2b7488',
    grade: '#fff1e2', lantern: 0.1, bloom: 0.2, exposure: 1.0,
  },
  {
    t: 1, sunAz: -62, sunEl: 11, sun: '#ffb388', sunI: 1.55, hemiSky: '#a7a9d2', hemiGround: '#7d6670', hemiI: 1.4,
    skyTop: '#7b83b4', skyHorizon: '#f2a27b', bgTop: '#8f8fb4', bgBottom: '#e8b293', shallow: '#86bdbb', deep: '#2b4d72',
    grade: '#fff1ec', lantern: 1, bloom: 0.45, exposure: 1.1,
  },
];

const c1 = new THREE.Color();
const c2 = new THREE.Color();
function lerpColour(out: THREE.Color, a: string, b: string, f: number): THREE.Color {
  c1.set(a);
  c2.set(b);
  return out.copy(c1).lerp(c2, f);
}

/**
 * Lights, backdrop and the time of day. `value` eases toward `target` slowly, so the day drifts on as the
 * district is solved instead of jumping.
 */
export class Sky {
  readonly sun: THREE.DirectionalLight;
  readonly hemi: THREE.HemisphereLight;
  readonly backdrop: THREE.Mesh;
  value = 0.05;
  target = 0.05;
  /** Lantern brightness (0..1), follows the day but can be driven by the finale. */
  lantern = 0;
  lanternOverride: number | null = null;
  private bgUniforms = { uTop: { value: new THREE.Color() }, uBottom: { value: new THREE.Color() }, uGlow: { value: new THREE.Color() } };
  private shadowCentre = new THREE.Vector3();
  private lastShadowValue = -1;

  constructor(scene: THREE.Scene, private global: GlobalUniforms, shadowBounds: THREE.Box3) {
    this.sun = new THREE.DirectionalLight('#ffffff', 2.6);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.02;
    this.sun.shadow.radius = 3.5;
    // Lights shine on both the opaque and the transparent layer.
    this.sun.layers.enableAll();
    const size = shadowBounds.getSize(new THREE.Vector3());
    shadowBounds.getCenter(this.shadowCentre);
    const r = Math.hypot(size.x, size.z) * 0.55 + 2;
    const cam = this.sun.shadow.camera;
    cam.left = -r;
    cam.right = r;
    cam.top = r;
    cam.bottom = -r;
    cam.near = 1;
    cam.far = 120;
    cam.updateProjectionMatrix();
    this.sun.target.position.copy(this.shadowCentre);
    scene.add(this.sun, this.sun.target);
    this.hemi = new THREE.HemisphereLight('#ffffff', '#886644', 1.4);
    this.hemi.layers.enableAll();
    scene.add(this.hemi);

    // A soft gradient behind the diorama, like a backdrop card on a table.
    this.backdrop = new THREE.Mesh(
      new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)),
      new THREE.ShaderMaterial({
        uniforms: this.bgUniforms,
        depthTest: false,
        depthWrite: false,
        vertexShader: /* glsl */ `
varying vec2 vUv;
void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.9999, 1.0); }`,
        fragmentShader: /* glsl */ `
uniform vec3 uTop;
uniform vec3 uBottom;
uniform vec3 uGlow;
varying vec2 vUv;
void main() {
  vec3 c = mix(uBottom, uTop, smoothstep(0.05, 0.95, vUv.y));
  float glow = smoothstep(0.75, 0.0, length((vUv - vec2(0.5, 0.55)) * vec2(1.0, 0.8)));
  c = mix(c, uGlow, glow * 0.35);
  gl_FragColor = vec4(c, 1.0);
}`,
      }),
    );
    this.backdrop.frustumCulled = false;
    this.backdrop.renderOrder = -100;
    scene.add(this.backdrop);
    this.apply(this.value, null);
  }

  /** Ease the time of day toward the target; returns true when the shadow map should be refreshed. */
  update(dt: number, post: PostParams | null): boolean {
    const diff = this.target - this.value;
    if (Math.abs(diff) > 1e-4) this.value += diff * Math.min(1, dt * 0.25) + Math.sign(diff) * Math.min(Math.abs(diff), dt * 0.004);
    this.apply(this.value, post);
    if (Math.abs(this.value - this.lastShadowValue) > 0.004) {
      this.lastShadowValue = this.value;
      return true;
    }
    return false;
  }

  apply(t: number, post: PostParams | null): void {
    let i = 0;
    while (i < KEYS.length - 2 && t > KEYS[i + 1].t) i++;
    const a = KEYS[i];
    const b = KEYS[i + 1];
    const f = THREE.MathUtils.smootherstep(t, a.t, b.t);
    const lerp = (x: number, y: number) => x + (y - x) * f;
    const az = THREE.MathUtils.degToRad(lerp(a.sunAz, b.sunAz));
    const el = THREE.MathUtils.degToRad(lerp(a.sunEl, b.sunEl));
    const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    this.sun.position.copy(this.shadowCentre).addScaledVector(dir, 50);
    this.sun.target.position.copy(this.shadowCentre);
    lerpColour(this.sun.color, a.sun, b.sun, f);
    this.sun.intensity = lerp(a.sunI, b.sunI);
    lerpColour(this.hemi.color, a.hemiSky, b.hemiSky, f);
    lerpColour(this.hemi.groundColor, a.hemiGround, b.hemiGround, f);
    this.hemi.intensity = lerp(a.hemiI, b.hemiI);
    const g = this.global;
    g.uSunDir.value.copy(dir);
    g.uSunColor.value.copy(this.sun.color);
    lerpColour(g.uSkyTop.value, a.skyTop, b.skyTop, f);
    lerpColour(g.uSkyHorizon.value, a.skyHorizon, b.skyHorizon, f);
    lerpColour(g.uShallow.value, a.shallow, b.shallow, f);
    lerpColour(g.uDeep.value, a.deep, b.deep, f);
    lerpColour(this.bgUniforms.uTop.value, a.bgTop, b.bgTop, f);
    lerpColour(this.bgUniforms.uBottom.value, a.bgBottom, b.bgBottom, f);
    this.bgUniforms.uGlow.value.copy(g.uSkyHorizon.value);
    this.lantern = this.lanternOverride ?? lerp(a.lantern, b.lantern);
    g.uLantern.value = this.lantern;
    if (post) {
      lerpColour(post.tint, a.grade, b.grade, f);
      post.bloom = lerp(a.bloom, b.bloom);
      post.exposure = lerp(a.exposure, b.exposure);
    }
  }
}
