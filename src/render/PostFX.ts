import * as THREE from 'three';

const FULLSCREEN_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

/** One triangle that covers the screen. */
function fullscreenTriangle(): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  return g;
}

export interface PostParams {
  /** Screen-space y (0 bottom, 1 top) of the centre of the sharp band. */
  focus: number;
  /** Half-height of the fully sharp band. */
  band: number;
  /** Distance over which blur ramps to full. */
  falloff: number;
  /** Strength of the blur at the screen edges (0..1). */
  strength: number;
  saturation: number;
  contrast: number;
  exposure: number;
  vignette: number;
  bloom: number;
  tint: THREE.Color;
  enabled: boolean;
}

export const defaultPost = (): PostParams => ({
  focus: 0.47,
  band: 0.12,
  falloff: 0.34,
  strength: 1,
  saturation: 1.14,
  contrast: 1.05,
  exposure: 1.0,
  vignette: 0.22,
  bloom: 0.2,
  tint: new THREE.Color(1, 1, 1),
  enabled: true,
});

/**
 * Tilt-shift pipeline, kept cheap for phones:
 *   scene (MSAA) → ½-res blur (2 passes) → ¼-res blur (2 passes) → composite.
 * The composite mixes sharp → mid → far blur by distance from the focus band, then grades, adds a little bloom
 * from the ¼-res buffer, a vignette and dither, and converts to sRGB.
 */
export class PostFX {
  readonly sceneRT: THREE.WebGLRenderTarget;
  private half = [new THREE.WebGLRenderTarget(1, 1), new THREE.WebGLRenderTarget(1, 1)];
  private quarter = [new THREE.WebGLRenderTarget(1, 1), new THREE.WebGLRenderTarget(1, 1)];
  private camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private quad: THREE.Mesh;
  private down: THREE.ShaderMaterial;
  private blur: THREE.ShaderMaterial;
  private composite: THREE.ShaderMaterial;
  private size = new THREE.Vector2(1, 1);
  params = defaultPost();
  /** Draw calls and triangles of the last scene pass (renderer.info is reset by the post passes). */
  readonly stats = { calls: 0, triangles: 0 };

  constructor(renderer: THREE.WebGLRenderer) {
    const halfFloat = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
    const type = halfFloat ? THREE.HalfFloatType : THREE.UnsignedByteType;
    this.sceneRT = new THREE.WebGLRenderTarget(1, 1, { type, samples: 4, depthBuffer: true });
    for (const rt of [...this.half, ...this.quarter]) {
      rt.texture.type = type;
      rt.texture.minFilter = rt.texture.magFilter = THREE.LinearFilter;
      rt.depthBuffer = false;
    }
    this.down = new THREE.ShaderMaterial({
      uniforms: { tInput: { value: null }, uTexel: { value: new THREE.Vector2() } },
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: /* glsl */ `
uniform sampler2D tInput;
uniform vec2 uTexel;
varying vec2 vUv;
void main() {
  // Four bilinear taps = a 4×4 box, a good cheap downsample.
  vec3 c = texture2D(tInput, vUv + uTexel * vec2(-1.0, -1.0)).rgb;
  c += texture2D(tInput, vUv + uTexel * vec2(1.0, -1.0)).rgb;
  c += texture2D(tInput, vUv + uTexel * vec2(-1.0, 1.0)).rgb;
  c += texture2D(tInput, vUv + uTexel * vec2(1.0, 1.0)).rgb;
  gl_FragColor = vec4(c * 0.25, 1.0);
}`,
      depthTest: false,
      depthWrite: false,
    });
    this.blur = new THREE.ShaderMaterial({
      uniforms: { tInput: { value: null }, uDir: { value: new THREE.Vector2() } },
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: /* glsl */ `
uniform sampler2D tInput;
uniform vec2 uDir;
varying vec2 vUv;
void main() {
  // 9-tap Gaussian using linear sampling (5 fetches).
  vec3 c = texture2D(tInput, vUv).rgb * 0.2270270270;
  c += texture2D(tInput, vUv + uDir * 1.3846153846).rgb * 0.3162162162;
  c += texture2D(tInput, vUv - uDir * 1.3846153846).rgb * 0.3162162162;
  c += texture2D(tInput, vUv + uDir * 3.2307692308).rgb * 0.0702702703;
  c += texture2D(tInput, vUv - uDir * 3.2307692308).rgb * 0.0702702703;
  gl_FragColor = vec4(c, 1.0);
}`,
      depthTest: false,
      depthWrite: false,
    });
    this.composite = new THREE.ShaderMaterial({
      uniforms: {
        tSharp: { value: null },
        tMid: { value: null },
        tFar: { value: null },
        uFocus: { value: 0.5 },
        uBand: { value: 0.1 },
        uFalloff: { value: 0.3 },
        uStrength: { value: 1 },
        uSat: { value: 1.1 },
        uContrast: { value: 1.05 },
        uExposure: { value: 1 },
        uVignette: { value: 0.2 },
        uBloom: { value: 0.2 },
        uTint: { value: new THREE.Color(1, 1, 1) },
        uAspect: { value: 1 },
        uResolution: { value: new THREE.Vector2(1, 1) },
      },
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: /* glsl */ `
uniform sampler2D tSharp;
uniform sampler2D tMid;
uniform sampler2D tFar;
uniform float uFocus, uBand, uFalloff, uStrength, uSat, uContrast, uExposure, uVignette, uBloom, uAspect;
uniform vec3 uTint;
uniform vec2 uResolution;
varying vec2 vUv;

vec3 toneMap(vec3 x) {
  // A gentle filmic shoulder that keeps pastel colours bright (Narkowicz ACES fit, softened).
  vec3 a = x * (2.51 * x + 0.03);
  vec3 b = x * (2.43 * x + 0.59) + 0.14;
  vec3 aces = clamp(a / b, 0.0, 1.0);
  return mix(clamp(x, 0.0, 1.0), aces, 0.55);
}

vec3 toSRGB(vec3 c) {
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}

float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

void main() {
  vec2 uv = vUv;
  float dy = abs(uv.y - uFocus);
  float b = smoothstep(uBand, uBand + uFalloff, dy) * uStrength;
  vec3 sharp = texture2D(tSharp, uv).rgb;
  vec3 mid = texture2D(tMid, uv).rgb;
  vec3 far = texture2D(tFar, uv).rgb;
  vec3 c = mix(sharp, mid, smoothstep(0.0, 0.55, b));
  c = mix(c, far, smoothstep(0.5, 1.0, b));
  c += max(far - vec3(0.85), vec3(0.0)) * uBloom * 2.0 + far * uBloom * 0.06;
  c = toneMap(c * uExposure);
  c = toSRGB(c);
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, uSat);
  c = (c - 0.5) * uContrast + 0.5;
  c *= uTint;
  vec2 q = uv - 0.5;
  q.x *= uAspect;
  float v = smoothstep(0.95, 0.3, length(q * vec2(0.85, 0.72)));
  c *= mix(1.0 - uVignette, 1.0, v);
  c += (hash(uv * uResolution) - 0.5) / 255.0;
  gl_FragColor = vec4(c, 1.0);
}`,
      depthTest: false,
      depthWrite: false,
    });
    this.quad = new THREE.Mesh(fullscreenTriangle(), this.down);
    this.quad.frustumCulled = false;
  }

  setSize(width: number, height: number): void {
    this.size.set(width, height);
    this.sceneRT.setSize(width, height);
    const hw = Math.max(1, Math.round(width / 2));
    const hh = Math.max(1, Math.round(height / 2));
    const qw = Math.max(1, Math.round(width / 4));
    const qh = Math.max(1, Math.round(height / 4));
    this.half.forEach((rt) => rt.setSize(hw, hh));
    this.quarter.forEach((rt) => rt.setSize(qw, qh));
  }

  private pass(renderer: THREE.WebGLRenderer, mat: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget | null): void {
    this.quad.material = mat;
    renderer.setRenderTarget(target);
    renderer.render(this.quad, this.camera);
  }

  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera): void {
    const p = this.params;
    renderer.setRenderTarget(this.sceneRT);
    renderer.clear();
    renderer.render(scene, camera);
    this.stats.calls = renderer.info.render.calls;
    this.stats.triangles = renderer.info.render.triangles;
    const [w, h] = [this.size.x, this.size.y];
    // ½ res
    this.down.uniforms.tInput.value = this.sceneRT.texture;
    this.down.uniforms.uTexel.value.set(1 / w, 1 / h);
    this.pass(renderer, this.down, this.half[0]);
    const hw = this.half[0].width;
    const hh = this.half[0].height;
    this.blur.uniforms.tInput.value = this.half[0].texture;
    this.blur.uniforms.uDir.value.set(1 / hw, 0);
    this.pass(renderer, this.blur, this.half[1]);
    this.blur.uniforms.tInput.value = this.half[1].texture;
    this.blur.uniforms.uDir.value.set(0, 1 / hh);
    this.pass(renderer, this.blur, this.half[0]);
    // ¼ res
    this.down.uniforms.tInput.value = this.half[0].texture;
    this.down.uniforms.uTexel.value.set(1 / hw, 1 / hh);
    this.pass(renderer, this.down, this.quarter[0]);
    const qw = this.quarter[0].width;
    const qh = this.quarter[0].height;
    this.blur.uniforms.tInput.value = this.quarter[0].texture;
    this.blur.uniforms.uDir.value.set(1.6 / qw, 0);
    this.pass(renderer, this.blur, this.quarter[1]);
    this.blur.uniforms.tInput.value = this.quarter[1].texture;
    this.blur.uniforms.uDir.value.set(0, 1.6 / qh);
    this.pass(renderer, this.blur, this.quarter[0]);
    // Composite to screen.
    const u = this.composite.uniforms;
    u.tSharp.value = this.sceneRT.texture;
    u.tMid.value = this.half[0].texture;
    u.tFar.value = this.quarter[0].texture;
    u.uFocus.value = p.focus;
    u.uBand.value = p.band;
    u.uFalloff.value = p.falloff;
    u.uStrength.value = p.enabled ? p.strength : 0;
    u.uSat.value = p.saturation;
    u.uContrast.value = p.contrast;
    u.uExposure.value = p.exposure;
    u.uVignette.value = p.vignette;
    u.uBloom.value = p.bloom;
    u.uTint.value.copy(p.tint);
    u.uAspect.value = w / h;
    u.uResolution.value.set(w, h);
    this.pass(renderer, this.composite, null);
  }

  dispose(): void {
    this.sceneRT.dispose();
    [...this.half, ...this.quarter].forEach((rt) => rt.dispose());
  }
}
