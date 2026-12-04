import * as THREE from 'three';
import type { GlobalUniforms } from './worldMaterial';

/** Layer for transparent things (water, spray, glows): drawn after the opaque scene, which they can sample. */
export const LAYER_TRANSPARENT = 1;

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
  /** Ambient occlusion strength (0 = off). */
  ao: number;
}

export const defaultPost = (): PostParams => ({
  focus: 0.5,
  band: 0.18,
  falloff: 0.32,
  strength: 1,
  saturation: 1.18,
  contrast: 1.1,
  exposure: 1.0,
  vignette: 0.22,
  bloom: 0.2,
  tint: new THREE.Color(1, 1, 1),
  enabled: true,
  ao: 0.85,
});

/**
 * The frame, kept cheap enough for phones:
 *   1. opaque scene (MSAA, depth resolved to a texture);
 *   2. ambient occlusion from that depth at ½ res, then a depth-aware blur;
 *   3. copy colour × AO and depth into the main target, then draw the transparent layer (water, spray) on top:
 *      the water samples the opaque colour and depth for refraction, absorption and reflections;
 *   4. tilt-shift: ½-res blur (2 passes) → ¼-res blur (2 passes) → composite.
 * The composite mixes sharp → mid → far blur by distance from the focus band, then grades, adds a little bloom
 * from the ¼-res buffer, a vignette and dither, and converts to sRGB.
 */
export class PostFX {
  /** Opaque scene colour, with its depth in `depthTexture`. */
  readonly opaqueRT: THREE.WebGLRenderTarget;
  /** Opaque × AO, then the transparent layer on top. */
  readonly sceneRT: THREE.WebGLRenderTarget;
  private aoRT = [new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false }), new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false })];
  private ao: THREE.ShaderMaterial;
  private aoBlur: THREE.ShaderMaterial;
  private copy: THREE.ShaderMaterial;
  private invProj = new THREE.Matrix4();
  /** Debug: show a raw buffer instead of the frame ('depth', 'ao' or 'opaque'). */
  debugView: '' | 'depth' | 'ao' | 'opaque' = '';
  private show = new THREE.ShaderMaterial({
    uniforms: { tInput: { value: null }, uMode: { value: 0 } },
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: /* glsl */ `
uniform sampler2D tInput;
uniform int uMode;
varying vec2 vUv;
void main() {
  vec4 t = texture2D(tInput, vUv);
  vec3 c = uMode == 0 ? vec3(fract(t.r * 400.0 / 4.0)) : uMode == 1 ? t.rrr : pow(t.rgb, vec3(1.0 / 2.2));
  gl_FragColor = vec4(c, 1.0);
}`,
    depthTest: false,
    depthWrite: false,
  });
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

  constructor(
    renderer: THREE.WebGLRenderer,
    private global: GlobalUniforms,
  ) {
    const halfFloat = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
    const type = halfFloat ? THREE.HalfFloatType : THREE.UnsignedByteType;
    const depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);
    this.opaqueRT = new THREE.WebGLRenderTarget(1, 1, { type, samples: 4, depthBuffer: true, depthTexture });
    this.opaqueRT.texture.minFilter = this.opaqueRT.texture.magFilter = THREE.LinearFilter;
    this.sceneRT = new THREE.WebGLRenderTarget(1, 1, { type, samples: 4, depthBuffer: true });
    for (const rt of this.aoRT) rt.texture.minFilter = rt.texture.magFilter = THREE.LinearFilter;
    global.tOpaque.value = this.opaqueRT.texture;
    global.tDepth.value = depthTexture;
    global.tAO.value = this.aoRT[0].texture;
    this.ao = new THREE.ShaderMaterial({
      uniforms: {
        tDepth: { value: depthTexture },
        uInvProj: { value: this.invProj },
        uTexel: { value: new THREE.Vector2() },
        uRadius: { value: new THREE.Vector2() },
        uWorldRadius: { value: 0.32 },
      },
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: /* glsl */ `
uniform sampler2D tDepth;
uniform mat4 uInvProj;
uniform vec2 uTexel;
uniform vec2 uRadius;
uniform float uWorldRadius;
varying vec2 vUv;

vec3 viewPos(vec2 uv) {
  float d = texture2D(tDepth, uv).r;
  vec4 p = uInvProj * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
  return p.xyz / p.w;
}

void main() {
  float d0 = texture2D(tDepth, vUv).r;
  if (d0 > 0.99999) { gl_FragColor = vec4(1.0); return; }
  vec3 P = viewPos(vUv);
  // Normal from whichever neighbours are on the same surface (the smaller step), so silhouettes stay clean.
  vec3 r = viewPos(vUv + vec2(uTexel.x, 0.0)) - P;
  vec3 l = P - viewPos(vUv - vec2(uTexel.x, 0.0));
  vec3 t = viewPos(vUv + vec2(0.0, uTexel.y)) - P;
  vec3 b = P - viewPos(vUv - vec2(0.0, uTexel.y));
  vec3 dx = abs(r.z) < abs(l.z) ? r : l;
  vec3 dy = abs(t.z) < abs(b.z) ? t : b;
  vec3 N = normalize(cross(dx, dy));
  // Alchemy AO over a spiral of taps in a disc of fixed world size, rotated per pixel.
  float noise = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  float occ = 0.0;
  const int TAPS = 12;
  for (int i = 0; i < TAPS; i++) {
    float fi = float(i);
    float a = (fi + noise) * 2.39996323;
    float rr = sqrt((fi + 0.5) / float(TAPS));
    vec2 uv = vUv + vec2(cos(a), sin(a)) * rr * uRadius;
    vec3 v = viewPos(uv) - P;
    float vv = dot(v, v);
    float range = 1.0 - smoothstep(uWorldRadius * uWorldRadius * 1.5, uWorldRadius * uWorldRadius * 5.0, vv);
    occ += max(0.0, dot(v, N) - 0.025) / (vv + 0.004) * range;
  }
  float ao = clamp(1.0 - occ * (uWorldRadius * 0.75 / float(TAPS)), 0.0, 1.0);
  gl_FragColor = vec4(ao * ao, 0.0, 0.0, 1.0);
}`,
      depthTest: false,
      depthWrite: false,
    });
    this.aoBlur = new THREE.ShaderMaterial({
      uniforms: { tInput: { value: null }, tDepth: { value: depthTexture }, uDir: { value: new THREE.Vector2() }, uDepthRange: { value: 400 } },
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: /* glsl */ `
uniform sampler2D tInput;
uniform sampler2D tDepth;
uniform vec2 uDir;
uniform float uDepthRange;
varying vec2 vUv;
void main() {
  // Orthographic depth is linear: scale it to world units.
  float z0 = texture2D(tDepth, vUv).r * uDepthRange;
  float sum = texture2D(tInput, vUv).r;
  float wsum = 1.0;
  for (int i = -3; i <= 3; i++) {
    if (i == 0) continue;
    vec2 uv = vUv + uDir * float(i);
    float z = texture2D(tDepth, uv).r * uDepthRange;
    // Only blur across samples at about the same depth.
    float w = exp(-float(i * i) * 0.12) * (1.0 - smoothstep(0.04, 0.18, abs(z - z0)));
    sum += texture2D(tInput, uv).r * w;
    wsum += w;
  }
  gl_FragColor = vec4(sum / wsum, 0.0, 0.0, 1.0);
}`,
      depthTest: false,
      depthWrite: false,
    });
    this.copy = new THREE.ShaderMaterial({
      uniforms: { tColor: { value: this.opaqueRT.texture }, tDepth: { value: depthTexture }, tAO: { value: this.aoRT[0].texture }, uAO: { value: 1 } },
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: /* glsl */ `
uniform sampler2D tColor;
uniform sampler2D tDepth;
uniform sampler2D tAO;
uniform float uAO;
varying vec2 vUv;
void main() {
  vec3 c = texture2D(tColor, vUv).rgb;
  float ao = mix(1.0, texture2D(tAO, vUv).r, uAO);
  gl_FragColor = vec4(c * ao, 1.0);
  gl_FragDepth = texture2D(tDepth, vUv).r;
}`,
      depthTest: true,
      depthWrite: true,
      depthFunc: THREE.AlwaysDepth,
    });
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
    this.opaqueRT.setSize(width, height);
    this.sceneRT.setSize(width, height);
    this.global.uResolution.value.set(width, height);
    const hw = Math.max(1, Math.round(width / 2));
    const hh = Math.max(1, Math.round(height / 2));
    const qw = Math.max(1, Math.round(width / 4));
    const qh = Math.max(1, Math.round(height / 4));
    this.half.forEach((rt) => rt.setSize(hw, hh));
    this.aoRT.forEach((rt) => rt.setSize(hw, hh));
    this.quarter.forEach((rt) => rt.setSize(qw, qh));
  }

  private pass(renderer: THREE.WebGLRenderer, mat: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget | null): void {
    this.quad.material = mat;
    renderer.setRenderTarget(target);
    renderer.render(this.quad, this.camera);
  }

  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.OrthographicCamera): void {
    const p = this.params;
    const [w, h] = [this.size.x, this.size.y];
    const g = this.global;
    g.uCamNearFar.value.set(camera.near, camera.far);
    // 1. Opaque layer.
    camera.layers.set(0);
    renderer.setRenderTarget(this.opaqueRT);
    renderer.clear();
    renderer.render(scene, camera);
    let calls = renderer.info.render.calls;
    let triangles = renderer.info.render.triangles;
    // 2. AO at ½ res.
    const hw = this.half[0].width;
    const hh = this.half[0].height;
    if (p.ao > 0) {
      this.invProj.copy(camera.projectionMatrixInverse);
      const viewH = camera.top - camera.bottom;
      const R = this.ao.uniforms.uWorldRadius.value as number;
      this.ao.uniforms.uRadius.value.set(((R / viewH) * h) / w, R / viewH);
      this.ao.uniforms.uTexel.value.set(1 / hw, 1 / hh);
      this.pass(renderer, this.ao, this.aoRT[0]);
      this.aoBlur.uniforms.uDepthRange.value = camera.far - camera.near;
      this.aoBlur.uniforms.tInput.value = this.aoRT[0].texture;
      this.aoBlur.uniforms.uDir.value.set(1 / hw, 0);
      this.pass(renderer, this.aoBlur, this.aoRT[1]);
      this.aoBlur.uniforms.tInput.value = this.aoRT[1].texture;
      this.aoBlur.uniforms.uDir.value.set(0, 1 / hh);
      this.pass(renderer, this.aoBlur, this.aoRT[0]);
    }
    this.copy.uniforms.uAO.value = p.ao;
    g.uAOAmount.value = p.ao;
    // 3. Opaque × AO and its depth into the main target, then the transparent layer over it.
    this.pass(renderer, this.copy, this.sceneRT);
    camera.layers.set(LAYER_TRANSPARENT);
    renderer.autoClear = false;
    renderer.render(scene, camera);
    renderer.autoClear = true;
    camera.layers.set(0);
    calls += renderer.info.render.calls;
    triangles += renderer.info.render.triangles;
    this.stats.calls = calls;
    this.stats.triangles = triangles;
    if (this.debugView) {
      const mode = ['depth', 'ao', 'opaque'].indexOf(this.debugView);
      this.show.uniforms.uMode.value = mode;
      this.show.uniforms.tInput.value = [this.opaqueRT.depthTexture, this.aoRT[0].texture, this.opaqueRT.texture][mode];
      this.pass(renderer, this.show, null);
      return;
    }
    // 4. Tilt-shift: ½ res
    this.down.uniforms.tInput.value = this.sceneRT.texture;
    this.down.uniforms.uTexel.value.set(1 / w, 1 / h);
    this.pass(renderer, this.down, this.half[0]);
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
    this.opaqueRT.dispose();
    this.sceneRT.dispose();
    this.aoRT.forEach((rt) => rt.dispose());
    [...this.half, ...this.quarter].forEach((rt) => rt.dispose());
  }
}
