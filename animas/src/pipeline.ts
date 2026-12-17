import * as THREE from 'three';

/** Layer for things drawn after the opaque scene (water, fog, beams, flames, glass), which can sample it. */
export const LAYER_FX = 1;

/**
 * Replace invalid colour (NaN, infinity, negative) with black. Some GPUs turn undefined maths in a scene shader
 * (pow of a negative, normalize of zero, reversed smoothstep edges) into NaN, and one such pixel would otherwise
 * spread through the bloom chain and black out the whole frame.
 */
const CLEAN_GLSL = /* glsl */ `
vec3 clean(vec3 c) {
  if (any(isnan(c)) || any(isinf(c)) || !(c.r + c.g + c.b < 1.0e9)) return vec3(0.0);
  return clamp(c, 0.0, 6.0e4);
}`;

const FULLSCREEN_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

/** Shared GLSL: perspective depth → positive view distance. */
export const DEPTH_GLSL = /* glsl */ `
float viewDist(float d, float n, float f) {
  float z = d * 2.0 - 1.0;
  return (2.0 * n * f) / (f + n - z * (f - n));
}`;

/** Uniforms every effect material shares (scene buffers, camera, clock). */
export interface SharedUniforms {
  tOpaque: { value: THREE.Texture | null };
  tDepth: { value: THREE.Texture | null };
  tRefl: { value: THREE.Texture | null };
  uReflMatrix: { value: THREE.Matrix4 };
  uResolution: { value: THREE.Vector2 };
  uNearFar: { value: THREE.Vector2 };
  uTime: { value: number };
  /** 1 while drawing the mirrored view for the water: effects skip their depth fades then. */
  uInReflection: { value: number };
}

export function makeShared(): SharedUniforms {
  return {
    tOpaque: { value: null },
    tDepth: { value: null },
    tRefl: { value: null },
    uReflMatrix: { value: new THREE.Matrix4() },
    uResolution: { value: new THREE.Vector2(1, 1) },
    uNearFar: { value: new THREE.Vector2(1, 1000) },
    uTime: { value: 0 },
    uInReflection: { value: 0 },
  };
}

export interface LookParams {
  exposure: number;
  /** Blur at infinity, as a fraction of the frame height (the "aperture" of the macro lens). */
  aperture: number;
  /** Distance from the camera to the plane of sharp focus. */
  focus: number;
  bloom: number;
  ao: number;
  vignette: number;
  grain: number;
  aberration: number;
  dof: boolean;
  /** Grade: tint pushed into the shadows and the highlights, how far, and the look's saturation. */
  shadowTint: [number, number, number];
  shadowAmount: number;
  highlightTint: [number, number, number];
  highlightAmount: number;
  saturation: number;
  /** Local contrast added to what is in focus (a log-luminance unsharp mask): 0 off, ~0.5 crisp. */
  sharpen: number;
  /** Film halation: a warm, wide glow under bright lights, as a share of the bloom. */
  halation: number;
  /** Small-radius ambient occlusion where things meet (feet, crates, kerbs), on top of the broad AO. */
  contact: number;
}

export const defaultLook = (): LookParams => ({
  exposure: 1.2,
  aperture: 0.075,
  focus: 40,
  bloom: 0.055,
  ao: 1,
  vignette: 0.32,
  grain: 0.035,
  aberration: 0.0016,
  dof: true,
  shadowTint: [0.86, 0.96, 1.12],
  shadowAmount: 0.55,
  highlightTint: [1.06, 1.0, 0.92],
  highlightAmount: 0.4,
  saturation: 1.18,
  sharpen: 0.55,
  halation: 0.35,
  contact: 0.7,
});

/** Quality knobs that cost GPU time. */
export interface Quality {
  /** Pixel ratio actually rendered. */
  scale: number;
  msaa: number;
  /** Largest bokeh radius in half-res pixels, and the spiral's step (bigger = fewer taps). */
  bokehRadius: number;
  bokehStep: number;
  reflScale: number;
  ao: boolean;
}

function fullscreenTriangle(): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  return g;
}

function rt(type: THREE.TextureDataType, opts: THREE.RenderTargetOptions = {}): THREE.WebGLRenderTarget {
  const t = new THREE.WebGLRenderTarget(1, 1, { type, depthBuffer: false, ...opts });
  t.texture.minFilter = THREE.LinearFilter;
  t.texture.magFilter = THREE.LinearFilter;
  t.texture.generateMipmaps = false;
  return t;
}

const BLOOM_LEVELS = 6;

/**
 * One frame:
 *   1. opaque scene → HDR, MSAA, depth kept as a texture (shadow maps render here, once);
 *   2. the mirrored view for the water, at reduced resolution, clipped at the water plane;
 *   3. ambient occlusion from the opaque depth at ½ res, with a depth-aware blur;
 *   4. opaque × AO and its depth into the main target, then the effects layer on top (water, fog, beams, glass);
 *   5. depth of field: circle of confusion from depth, a ½-res scatter-as-gather bokeh (golden-angle spiral);
 *   6. bloom: a mip chain down from the bokeh image and back up with a tent filter;
 *   7. composite: sharp/blurred by circle of confusion, bloom, exposure, AgX, grade, vignette, aberration, grain.
 */
export class Pipeline {
  readonly shared = makeShared();
  look = defaultLook();
  quality: Quality;
  private opaqueRT: THREE.WebGLRenderTarget;
  private sceneRT: THREE.WebGLRenderTarget;
  private reflRT: THREE.WebGLRenderTarget;
  private aoRT: THREE.WebGLRenderTarget[];
  private cocRT: THREE.WebGLRenderTarget;
  private dofRT: THREE.WebGLRenderTarget;
  private bloomRT: THREE.WebGLRenderTarget[] = [];
  private quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private quad: THREE.Mesh;
  private mats: Record<string, THREE.ShaderMaterial> = {};
  private reflCam = new THREE.PerspectiveCamera();
  private size = new THREE.Vector2(1, 1);
  private halfType: THREE.TextureDataType;
  /** Draw calls of the last frame's scene passes. */
  readonly stats = { calls: 0, triangles: 0 };
  /** Objects hidden while the mirrored view renders (the water itself). */
  readonly hideInReflection: THREE.Object3D[] = [];
  /** Debugging: show an intermediate buffer instead of the image ('' | 'refl'). */
  debug = '';
  reflectionY = 0;
  /** Whether the scene has a mirror (water, a wet street): without one the reflection pass is skipped. */
  reflect = true;

  constructor(
    private renderer: THREE.WebGLRenderer,
    quality: Quality,
  ) {
    this.quality = quality;
    const half = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
    this.halfType = half ? THREE.HalfFloatType : THREE.UnsignedByteType;
    const T = this.halfType;
    this.opaqueRT = rt(T, { depthBuffer: true, samples: quality.msaa, depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType) });
    this.sceneRT = rt(T, { depthBuffer: true, samples: quality.msaa, depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType) });
    this.reflRT = rt(T, { depthBuffer: true });
    this.aoRT = [rt(THREE.UnsignedByteType), rt(THREE.UnsignedByteType)];
    this.cocRT = rt(T);
    this.dofRT = rt(T);
    for (let i = 0; i < BLOOM_LEVELS; i++) this.bloomRT.push(rt(T));
    this.shared.tOpaque.value = this.opaqueRT.texture;
    this.shared.tDepth.value = this.opaqueRT.depthTexture;
    this.shared.tRefl.value = this.reflRT.texture;
    this.buildMaterials();
    this.quad = new THREE.Mesh(fullscreenTriangle(), this.mats.copy);
    this.quad.frustumCulled = false;
  }

  private buildMaterials(): void {
    const S = this.shared;
    const mk = (name: string, uniforms: Record<string, THREE.IUniform>, frag: string, extra: Partial<THREE.ShaderMaterialParameters> = {}) => {
      this.mats[name] = new THREE.ShaderMaterial({
        uniforms,
        vertexShader: FULLSCREEN_VERT,
        fragmentShader: frag,
        depthTest: false,
        depthWrite: false,
        ...extra,
      });
    };

    // Ambient occlusion: Alchemy-style, a spiral of taps over a disc of fixed world radius, at ½ res.
    mk(
      'ao',
      {
        tDepth: { value: null },
        uInvProj: { value: new THREE.Matrix4() },
        uProjScale: { value: new THREE.Vector2() },
        uTexel: { value: new THREE.Vector2() },
        uRadius: { value: 0.55 },
        uContact: { value: 0.7 },
        uNearFar: S.uNearFar,
      },
      /* glsl */ `
uniform sampler2D tDepth;
uniform mat4 uInvProj;
uniform vec2 uProjScale;
uniform vec2 uTexel;
uniform float uRadius;
uniform float uContact;
varying vec2 vUv;
vec3 viewPos(vec2 uv) {
  float d = texture2D(tDepth, uv).r;
  vec4 p = uInvProj * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
  return p.xyz / p.w;
}
void main() {
  float d0 = texture2D(tDepth, vUv).r;
  if (d0 > 0.99995) { gl_FragColor = vec4(1.0); return; }
  vec3 P = viewPos(vUv);
  vec3 r = viewPos(vUv + vec2(uTexel.x, 0.0)) - P;
  vec3 l = P - viewPos(vUv - vec2(uTexel.x, 0.0));
  vec3 t = viewPos(vUv + vec2(0.0, uTexel.y)) - P;
  vec3 b = P - viewPos(vUv - vec2(0.0, uTexel.y));
  vec3 dx = abs(r.z) < abs(l.z) ? r : l;
  vec3 dy = abs(t.z) < abs(b.z) ? t : b;
  vec3 cn = cross(dx, dy);
  float cl = dot(cn, cn);
  if (!(cl > 1e-12) || cl > 1e12) { gl_FragColor = vec4(1.0); return; }
  vec3 N = cn * inversesqrt(cl);
  vec2 rad = uProjScale * uRadius / max(0.1, -P.z);
  float noise = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  float occ = 0.0;
  const int TAPS = 14;
  float R2 = uRadius * uRadius;
  for (int i = 0; i < TAPS; i++) {
    float fi = float(i);
    float a = (fi + noise) * 2.39996323;
    float rr = sqrt((fi + 0.5) / float(TAPS));
    vec2 uv = vUv + vec2(cos(a), sin(a)) * rr * rad;
    vec3 v = viewPos(uv) - P;
    float vv = dot(v, v);
    float range = 1.0 - smoothstep(R2 * 1.2, R2 * 4.0, vv);
    occ += max(0.0, dot(v, N) - 0.01 * -P.z * 0.02) / (vv + 0.003) * range;
  }
  // Contact: a few taps over a disc a quarter the size, for the creases where things meet the ground or each other.
  float occ2 = 0.0;
  float cr = uRadius * 0.25;
  float CR2 = cr * cr;
  const int CTAPS = 6;
  for (int i = 0; i < CTAPS; i++) {
    float fi = float(i);
    float a = (fi + noise) * 2.39996323 + 1.1;
    float rr = sqrt((fi + 0.5) / float(CTAPS));
    vec2 uv = vUv + vec2(cos(a), sin(a)) * rr * rad * 0.25;
    vec3 v = viewPos(uv) - P;
    float vv = dot(v, v);
    float range = 1.0 - smoothstep(CR2 * 1.2, CR2 * 4.0, vv);
    occ2 += max(0.0, dot(v, N) - 0.0002 * -P.z) / (vv + 0.0005) * range;
  }
  float ao = clamp(1.0 - occ * (uRadius * 0.9 / float(TAPS)) - occ2 * (cr * 0.9 / float(CTAPS)) * uContact, 0.0, 1.0);
  if (!(ao >= 0.0 && ao <= 1.0)) ao = 1.0;
  gl_FragColor = vec4(ao, 0.0, 0.0, 1.0);
}`,
    );
    mk(
      'aoBlur',
      { tInput: { value: null }, tDepth: { value: null }, uDir: { value: new THREE.Vector2() }, uNearFar: S.uNearFar },
      /* glsl */ `
uniform sampler2D tInput;
uniform sampler2D tDepth;
uniform vec2 uDir;
uniform vec2 uNearFar;
varying vec2 vUv;
${DEPTH_GLSL}
void main() {
  float z0 = viewDist(texture2D(tDepth, vUv).r, uNearFar.x, uNearFar.y);
  float sum = texture2D(tInput, vUv).r;
  float wsum = 1.0;
  for (int i = -4; i <= 4; i++) {
    if (i == 0) continue;
    vec2 uv = vUv + uDir * float(i);
    float z = viewDist(texture2D(tDepth, uv).r, uNearFar.x, uNearFar.y);
    float w = exp(-float(i * i) * 0.1) * (1.0 - smoothstep(0.01, 0.04, abs(z - z0) / z0));
    sum += texture2D(tInput, uv).r * w;
    wsum += w;
  }
  gl_FragColor = vec4(sum / wsum, 0.0, 0.0, 1.0);
}`,
    );
    // Opaque × AO, with its depth, into the main target. AO darkens indirect light most: bright pixels
    // (lamps, neon, lit windows) are mostly direct or emitted light, so they keep more of their value.
    mk(
      'copy',
      { tColor: { value: null }, tDepth: { value: null }, tAO: { value: null }, uAO: { value: 1 } },
      /* glsl */ `
uniform sampler2D tColor;
uniform sampler2D tDepth;
uniform sampler2D tAO;
uniform float uAO;
varying vec2 vUv;
void main() {
  vec3 c = texture2D(tColor, vUv).rgb;
  float ao = texture2D(tAO, vUv).r;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  ao = mix(ao, 1.0, smoothstep(0.6, 4.0, l) * 0.7);
  gl_FragColor = vec4(c * mix(1.0, ao, uAO), 1.0);
  gl_FragDepth = texture2D(tDepth, vUv).r;
}`,
      { depthTest: true, depthWrite: true, depthFunc: THREE.AlwaysDepth },
    );
    // Depth of field, step 1: ½-res colour with the signed circle of confusion (in ½-res pixels) in alpha.
    // Near taps win the CoC, so foreground edges keep their blur when downsampled.
    mk(
      'coc',
      {
        tColor: { value: null },
        tDepth: { value: null },
        uTexel: { value: new THREE.Vector2() },
        uFocus: { value: 40 },
        uK: { value: 30 },
        uMax: { value: 16 },
        uNearFar: S.uNearFar,
      },
      /* glsl */ `
uniform sampler2D tColor;
uniform sampler2D tDepth;
uniform vec2 uTexel;
uniform float uFocus, uK, uMax;
uniform vec2 uNearFar;
varying vec2 vUv;
${DEPTH_GLSL}
float coc(vec2 uv) {
  float z = viewDist(texture2D(tDepth, uv).r, uNearFar.x, uNearFar.y);
  return clamp(uK * (z - uFocus) / z, -uMax, uMax);
}
${CLEAN_GLSL}
void main() {
  vec2 o = uTexel * 0.5;
  vec3 c0 = clean(texture2D(tColor, vUv + vec2(-o.x, -o.y)).rgb);
  vec3 c1 = clean(texture2D(tColor, vUv + vec2(o.x, -o.y)).rgb);
  vec3 c2 = clean(texture2D(tColor, vUv + vec2(-o.x, o.y)).rgb);
  vec3 c3 = clean(texture2D(tColor, vUv + vec2(o.x, o.y)).rgb);
  // Karis weights tame single-pixel sparkles, which would otherwise pop as big bokeh discs.
  float w0 = 1.0 / (1.0 + dot(c0, vec3(0.25)));
  float w1 = 1.0 / (1.0 + dot(c1, vec3(0.25)));
  float w2 = 1.0 / (1.0 + dot(c2, vec3(0.25)));
  float w3 = 1.0 / (1.0 + dot(c3, vec3(0.25)));
  vec3 c = (c0 * w0 + c1 * w1 + c2 * w2 + c3 * w3) / (w0 + w1 + w2 + w3);
  float k0 = coc(vUv + vec2(-o.x, -o.y));
  float k1 = coc(vUv + vec2(o.x, -o.y));
  float k2 = coc(vUv + vec2(-o.x, o.y));
  float k3 = coc(vUv + vec2(o.x, o.y));
  float kmin = min(min(k0, k1), min(k2, k3));
  float k = kmin < 0.0 ? kmin : 0.25 * (k0 + k1 + k2 + k3);
  gl_FragColor = vec4(c, k);
}`,
    );
    // Step 2: scatter-as-gather bokeh over a golden-angle spiral. A tap counts if its own blur disc reaches
    // this pixel; taps behind the centre may not blur over it by more than the centre's own disc allows.
    // Alpha carries how blurred the result is, including foreground blur spilling over a sharp pixel.
    mk(
      'bokeh',
      { tInput: { value: null }, uTexel: { value: new THREE.Vector2() }, uMax: { value: 16 }, uStep: { value: 1.2 } },
      /* glsl */ `
uniform sampler2D tInput;
uniform vec2 uTexel;
uniform float uMax, uStep;
varying vec2 vUv;
void main() {
  vec4 c0 = texture2D(tInput, vUv);
  float cc = abs(c0.a);
  vec3 col = c0.rgb;
  float tot = 1.0;
  float spill = cc;
  float radius = uStep;
  float ang = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) * 6.2831853;
  for (int i = 0; i < 400; i++) {
    if (radius >= uMax) break;
    vec2 tc = vUv + vec2(cos(ang), sin(ang)) * uTexel * radius;
    vec4 s = texture2D(tInput, tc);
    float sc = abs(s.a);
    if (s.a > c0.a) sc = min(sc, cc * 2.0);
    float m = smoothstep(radius - 0.5, radius + 0.5, sc);
    col += mix(col / tot, s.rgb, m);
    tot += 1.0;
    if (s.a < c0.a) spill = max(spill, m * sc);
    ang += 2.39996323;
    radius += uStep / radius;
  }
  gl_FragColor = vec4(col / tot, spill);
}`,
    );
    // Bloom: a 13-tap downsample (with Karis weighting on the first level), and a 9-tap tent upsample.
    mk(
      'bloomDown',
      { tInput: { value: null }, uTexel: { value: new THREE.Vector2() }, uKaris: { value: 0 } },
      /* glsl */ `
uniform sampler2D tInput;
uniform vec2 uTexel;
uniform float uKaris;
varying vec2 vUv;
vec3 t(vec2 o) { return texture2D(tInput, vUv + o * uTexel).rgb; }
float kw(vec3 c) { return mix(1.0, 1.0 / (1.0 + dot(c, vec3(0.2126, 0.7152, 0.0722))), uKaris); }
void main() {
  vec3 a = t(vec2(-2.0, 2.0)), b = t(vec2(0.0, 2.0)), c = t(vec2(2.0, 2.0));
  vec3 d = t(vec2(-2.0, 0.0)), e = t(vec2(0.0, 0.0)), f = t(vec2(2.0, 0.0));
  vec3 g = t(vec2(-2.0, -2.0)), h = t(vec2(0.0, -2.0)), i = t(vec2(2.0, -2.0));
  vec3 j = t(vec2(-1.0, 1.0)), k = t(vec2(1.0, 1.0)), l = t(vec2(-1.0, -1.0)), m = t(vec2(1.0, -1.0));
  vec3 g0 = (a + b + d + e) * 0.25, g1 = (b + c + e + f) * 0.25, g2 = (d + e + g + h) * 0.25, g3 = (e + f + h + i) * 0.25;
  vec3 g4 = (j + k + l + m) * 0.25;
  float w0 = kw(g0) * 0.125, w1 = kw(g1) * 0.125, w2 = kw(g2) * 0.125, w3 = kw(g3) * 0.125, w4 = kw(g4) * 0.5;
  vec3 o = (g0 * w0 + g1 * w1 + g2 * w2 + g3 * w3 + g4 * w4) / (w0 + w1 + w2 + w3 + w4);
  gl_FragColor = vec4(o, 1.0);
}`,
    );
    mk(
      'bloomUp',
      { tInput: { value: null }, uTexel: { value: new THREE.Vector2() }, uWeight: { value: 1 } },
      /* glsl */ `
uniform sampler2D tInput;
uniform vec2 uTexel;
uniform float uWeight;
varying vec2 vUv;
vec3 t(vec2 o) { return texture2D(tInput, vUv + o * uTexel).rgb; }
void main() {
  vec3 c = t(vec2(0.0)) * 4.0;
  c += (t(vec2(-1.0, 0.0)) + t(vec2(1.0, 0.0)) + t(vec2(0.0, -1.0)) + t(vec2(0.0, 1.0))) * 2.0;
  c += t(vec2(-1.0, -1.0)) + t(vec2(1.0, -1.0)) + t(vec2(-1.0, 1.0)) + t(vec2(1.0, 1.0));
  gl_FragColor = vec4(c / 16.0 * uWeight, 1.0);
}`,
      { blending: THREE.AdditiveBlending, transparent: true },
    );
    mk(
      'final',
      {
        tSharp: { value: null },
        tDepth: { value: null },
        tDof: { value: null },
        tBloom: { value: null },
        tBloomWide: { value: null },
        uSharpen: { value: 0.55 },
        uHalation: { value: 0.35 },
        uFocus: { value: 40 },
        uK: { value: 60 },
        uMaxFull: { value: 32 },
        uDofOn: { value: 1 },
        uBloom: { value: 0.05 },
        uExposure: { value: 1 },
        uVignette: { value: 0.3 },
        uGrain: { value: 0.03 },
        uAberration: { value: 0.0015 },
        uShadowTint: { value: new THREE.Vector3(0.86, 0.96, 1.12) },
        uHighTint: { value: new THREE.Vector3(1.06, 1.0, 0.92) },
        uShadowAmt: { value: 0.55 },
        uHighAmt: { value: 0.4 },
        uSaturation: { value: 1.18 },
        uTime: S.uTime,
        uNearFar: S.uNearFar,
        uResolution: S.uResolution,
      },
      /* glsl */ `
uniform sampler2D tSharp, tDepth, tDof, tBloom, tBloomWide;
uniform float uSharpen, uHalation;
uniform float uFocus, uK, uMaxFull, uDofOn, uBloom, uExposure, uVignette, uGrain, uAberration, uTime;
uniform vec3 uShadowTint, uHighTint;
uniform float uShadowAmt, uHighAmt, uSaturation;
uniform vec2 uNearFar, uResolution;
varying vec2 vUv;
${DEPTH_GLSL}

// AgX (Troy Sobotka's view transform; polynomial fit by Benjamin Wrensch), with a gently punchy look.
vec3 agxContrast(vec3 x) {
  vec3 x2 = x * x;
  vec3 x4 = x2 * x2;
  return 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232;
}
vec3 agx(vec3 v) {
  const mat3 m = mat3(0.842479062253094, 0.0423282422610123, 0.0423756549057051,
                      0.0784335999999992, 0.878468636469772, 0.0784336,
                      0.0792237451477643, 0.0791661274605434, 0.879142973793104);
  const mat3 mi = mat3(1.19687900512017, -0.0528968517574562, -0.0529716355144438,
                       -0.0980208811401368, 1.15190312990417, -0.0980434501171241,
                       -0.0990297440797205, -0.0989611768448433, 1.15107367264116);
  const float lo = -12.47393, hi = 4.026069;
  v = m * max(v, vec3(1e-10));
  v = clamp(log2(v), lo, hi);
  v = (v - lo) / (hi - lo);
  v = agxContrast(v);
  // Look: a touch more contrast and saturation than the neutral base.
  float luma = dot(v, vec3(0.2126, 0.7152, 0.0722));
  v = pow(max(v, vec3(0.0)), vec3(1.12));
  v = luma + uSaturation * (v - luma);
  return clamp(mi * v, 0.0, 1.0);
}
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

${CLEAN_GLSL}
vec3 sampleScene(vec2 uv, float t) {
  return mix(clean(texture2D(tSharp, uv).rgb), clean(texture2D(tDof, uv).rgb), t);
}
float lum(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
// Log luminance of the sharp image: sharpening in log space lifts edges by a ratio, so lamps don't ring.
float logLum(vec2 uv) { return log2(lum(clean(texture2D(tSharp, uv).rgb)) + 0.002); }

void main() {
  vec2 uv = vUv;
  float z = viewDist(texture2D(tDepth, uv).r, uNearFar.x, uNearFar.y);
  float coc = abs(clamp(uK * (z - uFocus) / z, -uMaxFull, uMaxFull));
  vec4 dof = texture2D(tDof, uv);
  float blur = (dof.a == dof.a ? max(coc, dof.a * 2.0) : coc) * uDofOn;
  float t = smoothstep(0.8, 2.6, blur);
  // Lateral chromatic aberration grows toward the corners, as with a real lens.
  vec2 q = uv - 0.5;
  vec2 ca = q * dot(q, q) * uAberration * 4.0;
  vec3 c;
  c.r = sampleScene(uv - ca, t).r;
  c.g = sampleScene(uv, t).g;
  c.b = sampleScene(uv + ca, t).b;
  // Micro-contrast where the lens is sharp, as a macro lens resolves the grain of paint and wood.
  if (uSharpen > 0.0 && t < 0.99) {
    vec2 px = 1.0 / uResolution;
    float l0 = logLum(uv);
    float ln = 0.25 * (logLum(uv + vec2(px.x, 0.0)) + logLum(uv - vec2(px.x, 0.0)) + logLum(uv + vec2(0.0, px.y)) + logLum(uv - vec2(0.0, px.y)));
    c *= exp2(clamp((l0 - ln) * uSharpen, -0.4, 0.4) * (1.0 - t));
  }
  c += clean(texture2D(tBloom, uv).rgb) * uBloom;
  // Halation: light scattered back through the film base glows warm and wide around bright sources.
  c += vec3(1.0, 0.4, 0.18) * lum(clean(texture2D(tBloomWide, uv).rgb)) * uBloom * uHalation;
  c *= uExposure;
  c = agx(c);
  // Grade: tint the shadows and the highlights (for the night: cool shadows, warm highlights, like film).
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(c, c * uShadowTint, (1.0 - smoothstep(0.0, 0.45, l)) * uShadowAmt);
  c = mix(c, c * uHighTint, smoothstep(0.45, 1.0, l) * uHighAmt);
  // Vignette, shaped like a lens's natural falloff.
  vec2 vq = q * vec2(uResolution.x / uResolution.y, 1.0);
  float v = 1.0 - dot(vq, vq) * 1.15;
  c *= mix(1.0, clamp(v * v, 0.0, 1.0), uVignette * 2.0);
  // Film grain (stronger in the mid-tones), then dither.
  float g = hash(uv * uResolution + fract(uTime * 7.31) * 113.0) - 0.5;
  c += g * uGrain * (0.35 + l * (1.0 - l) * 2.4);
  c += (hash(uv * uResolution * 1.37 + 7.0) - 0.5) / 255.0;
  gl_FragColor = vec4(c, 1.0);
}`,
    );
  }

  /**
   * Share of a patch in the middle of the last frame's HDR image that isn't a finite number (NaN or infinity),
   * read straight from the GPU. 0 if this browser can't read the image back.
   */
  invalidShare(): number {
    if (this.halfType !== THREE.HalfFloatType) return 0;
    const rt = this.sceneRT;
    const w = Math.min(192, rt.width);
    const h = Math.min(120, rt.height);
    const buf = new Uint16Array(w * h * 4);
    try {
      this.renderer.readRenderTargetPixels(rt, Math.floor((rt.width - w) / 2), Math.floor((rt.height - h) / 2), w, h, buf);
    } catch {
      return 0;
    }
    let bad = 0;
    for (let i = 0; i < w * h * 4; i += 4)
      if ((buf[i] & 0x7c00) === 0x7c00 || (buf[i + 1] & 0x7c00) === 0x7c00 || (buf[i + 2] & 0x7c00) === 0x7c00) bad++;
    return bad / (w * h);
  }

  setSize(cssW: number, cssH: number): void {
    const s = this.quality.scale;
    const w = Math.max(2, Math.round(cssW * s));
    const h = Math.max(2, Math.round(cssH * s));
    this.size.set(w, h);
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(w, h, false);
    this.opaqueRT.setSize(w, h);
    this.sceneRT.setSize(w, h);
    const r = this.quality.reflScale;
    this.reflRT.setSize(Math.max(2, Math.round(w * r)), Math.max(2, Math.round(h * r)));
    const hw = Math.max(2, Math.round(w / 2));
    const hh = Math.max(2, Math.round(h / 2));
    this.aoRT.forEach((t) => t.setSize(hw, hh));
    this.cocRT.setSize(hw, hh);
    this.dofRT.setSize(hw, hh);
    let bw = hw;
    let bh = hh;
    for (const b of this.bloomRT) {
      bw = Math.max(2, Math.round(bw / 2));
      bh = Math.max(2, Math.round(bh / 2));
      b.setSize(bw, bh);
    }
    this.shared.uResolution.value.set(w, h);
  }

  /** Rebuild the multisampled targets after a change of MSAA level. */
  setMSAA(samples: number): void {
    this.quality.msaa = samples;
    this.opaqueRT.samples = samples;
    this.sceneRT.samples = samples;
    this.opaqueRT.dispose();
    this.sceneRT.dispose();
  }

  private pass(name: string, target: THREE.WebGLRenderTarget | null): void {
    this.quad.material = this.mats[name];
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.quad, this.quadCam);
  }

  /** The mirrored camera for the water (as three's Reflector builds it), with an oblique near plane at the water. */
  private updateReflectionCamera(camera: THREE.PerspectiveCamera): void {
    const y = this.reflectionY;
    const rc = this.reflCam;
    const camPos = new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld);
    const dir = new THREE.Vector3(0, 0, -1).transformDirection(camera.matrixWorld);
    const target = camPos.clone().add(dir);
    const up = new THREE.Vector3(0, 1, 0).transformDirection(camera.matrixWorld);
    camPos.y = 2 * y - camPos.y;
    target.y = 2 * y - target.y;
    up.y = -up.y;
    rc.position.copy(camPos);
    rc.up.copy(up);
    rc.lookAt(target);
    rc.near = camera.near;
    rc.far = camera.far;
    rc.fov = camera.fov;
    rc.aspect = camera.aspect;
    rc.updateMatrixWorld();
    rc.updateProjectionMatrix();
    const m = this.shared.uReflMatrix.value;
    m.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
    m.multiply(rc.projectionMatrix);
    m.multiply(rc.matrixWorldInverse);
    // Oblique near plane: clip everything under the water (a hair below it, so posts meet their reflections).
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(y - 0.02));
    plane.applyMatrix4(rc.matrixWorldInverse);
    const clip = new THREE.Vector4(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const p = rc.projectionMatrix.elements;
    const q = new THREE.Vector4(
      (Math.sign(clip.x) + p[8]) / p[0],
      (Math.sign(clip.y) + p[9]) / p[5],
      -1,
      (1 + p[10]) / p[14],
    );
    clip.multiplyScalar(2 / clip.dot(q));
    p[2] = clip.x;
    p[6] = clip.y;
    p[10] = clip.z + 1;
    p[14] = clip.w;
    rc.projectionMatrixInverse.copy(rc.projectionMatrix).invert();
    rc.layers.enable(0);
    rc.layers.enable(LAYER_FX);
  }

  render(scene: THREE.Scene, camera: THREE.PerspectiveCamera): void {
    const r = this.renderer;
    const L = this.look;
    const Q = this.quality;
    const S = this.shared;
    const [w, h] = [this.size.x, this.size.y];
    S.uNearFar.value.set(camera.near, camera.far);
    let calls = 0;
    let tris = 0;
    const count = () => {
      calls += r.info.render.calls;
      tris += r.info.render.triangles;
    };

    // 1. Opaque scene (the shadow maps render with it).
    r.shadowMap.needsUpdate = true;
    camera.layers.set(0);
    r.setRenderTarget(this.opaqueRT);
    r.clear();
    r.render(scene, camera);
    count();

    // 2. Mirrored view for the water.
    if (this.reflect) {
      this.updateReflectionCamera(camera);
      for (const o of this.hideInReflection) o.visible = false;
      S.uInReflection.value = 1;
      r.setRenderTarget(this.reflRT);
      r.clear();
      r.render(scene, this.reflCam);
      count();
      S.uInReflection.value = 0;
      for (const o of this.hideInReflection) o.visible = true;
    }

    // 3. Ambient occlusion.
    const hw = this.aoRT[0].width;
    const hh = this.aoRT[0].height;
    const ao = this.mats.ao.uniforms;
    if (Q.ao && L.ao > 0) {
      ao.tDepth.value = this.opaqueRT.depthTexture;
      ao.uInvProj.value.copy(camera.projectionMatrixInverse);
      const pe = camera.projectionMatrix.elements;
      ao.uProjScale.value.set(pe[0] * 0.5, pe[5] * 0.5);
      ao.uTexel.value.set(1 / hw, 1 / hh);
      ao.uContact.value = L.contact;
      this.pass('ao', this.aoRT[0]);
      const ab = this.mats.aoBlur.uniforms;
      ab.tDepth.value = this.opaqueRT.depthTexture;
      ab.tInput.value = this.aoRT[0].texture;
      ab.uDir.value.set(1 / hw, 0);
      this.pass('aoBlur', this.aoRT[1]);
      ab.tInput.value = this.aoRT[1].texture;
      ab.uDir.value.set(0, 1 / hh);
      this.pass('aoBlur', this.aoRT[0]);
    }

    // 4. Opaque × AO, then the effects layer.
    const cp = this.mats.copy.uniforms;
    cp.tColor.value = this.opaqueRT.texture;
    cp.tDepth.value = this.opaqueRT.depthTexture;
    cp.tAO.value = this.aoRT[0].texture;
    cp.uAO.value = Q.ao ? L.ao : 0;
    this.pass('copy', this.sceneRT);
    camera.layers.set(LAYER_FX);
    r.autoClear = false;
    r.render(scene, camera);
    r.autoClear = true;
    count();
    camera.layers.set(0);
    this.stats.calls = calls;
    this.stats.triangles = tris;

    // 5. Depth of field.
    const K = L.aperture * h; // full-res pixels of blur at infinity
    const maxHalf = Q.bokehRadius;
    const cu = this.mats.coc.uniforms;
    cu.tColor.value = this.sceneRT.texture;
    cu.tDepth.value = this.sceneRT.depthTexture;
    cu.uTexel.value.set(1 / w, 1 / h);
    cu.uFocus.value = L.focus;
    cu.uK.value = L.dof ? K / 2 : 0;
    cu.uMax.value = maxHalf;
    this.pass('coc', this.cocRT);
    const bu = this.mats.bokeh.uniforms;
    bu.tInput.value = this.cocRT.texture;
    bu.uTexel.value.set(1 / hw, 1 / hh);
    bu.uMax.value = L.dof ? maxHalf : 0.5;
    bu.uStep.value = Q.bokehStep;
    this.pass('bokeh', this.dofRT);

    // 6. Bloom.
    const bd = this.mats.bloomDown.uniforms;
    let src: THREE.WebGLRenderTarget = this.dofRT;
    for (let i = 0; i < BLOOM_LEVELS; i++) {
      bd.tInput.value = src.texture;
      bd.uTexel.value.set(1 / src.width, 1 / src.height);
      bd.uKaris.value = i === 0 ? 1 : 0;
      this.pass('bloomDown', this.bloomRT[i]);
      src = this.bloomRT[i];
    }
    const bup = this.mats.bloomUp.uniforms;
    for (let i = BLOOM_LEVELS - 1; i > 0; i--) {
      const from = this.bloomRT[i];
      bup.tInput.value = from.texture;
      bup.uTexel.value.set(1 / from.width, 1 / from.height);
      bup.uWeight.value = 0.9;
      r.autoClear = false;
      this.pass('bloomUp', this.bloomRT[i - 1]);
      r.autoClear = true;
    }

    // 7. Composite to the screen.
    const f = this.mats.final.uniforms;
    f.tSharp.value = this.sceneRT.texture;
    f.tDepth.value = this.sceneRT.depthTexture;
    f.tDof.value = this.dofRT.texture;
    f.tBloom.value = this.bloomRT[0].texture;
    f.tBloomWide.value = this.bloomRT[2].texture;
    f.uSharpen.value = L.sharpen;
    f.uHalation.value = L.halation;
    f.uFocus.value = L.focus;
    f.uK.value = L.dof ? K : 0;
    f.uMaxFull.value = maxHalf * 2;
    f.uDofOn.value = L.dof ? 1 : 0;
    f.uBloom.value = L.bloom;
    f.uExposure.value = L.exposure;
    f.uVignette.value = L.vignette;
    f.uGrain.value = L.grain;
    f.uAberration.value = L.aberration;
    f.uShadowTint.value.set(...L.shadowTint);
    f.uHighTint.value.set(...L.highlightTint);
    f.uShadowAmt.value = L.shadowAmount;
    f.uHighAmt.value = L.highlightAmount;
    f.uSaturation.value = L.saturation;
    if (this.debug === 'refl') {
      f.tSharp.value = f.tDof.value = this.reflRT.texture;
      f.uDofOn.value = f.uK.value = f.uBloom.value = f.uSharpen.value = 0;
    }
    this.pass('final', null);
  }
}
