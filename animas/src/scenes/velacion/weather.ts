import { THREE, NOISE_GLSL, type SharedUniforms } from '../../common';

/**
 * Age on the cemetery's surfaces, and the candlelight on its ground.
 *
 * `weather` patches a vertex-coloured standard material so that, from where each fragment sits in the world, stone
 * grows crusts of lichen and dark runs under its ledges, limewash goes patchy and streaked, and iron rusts. All of
 * it is cheap value noise; nothing divides, takes a power or normalises a vector that could be zero.
 *
 * `Pools` lays soft warm discs on the ground round each cluster of candles. They don't add light of their own:
 * they multiply what is already there (the moon, the sky), so they brighten only what the candles would — earth,
 * petals, the foot of a stone — and keep its colour.
 */
export type Weathering = 'stone' | 'plaster' | 'iron' | 'wall';

const WEATHER_GLSL = /* glsl */ `
varying vec3 vWx;
varying vec3 vWn;
${NOISE_GLSL}
`;

export function weather(m: THREE.MeshStandardMaterial, kind: Weathering, amount = 1): THREE.MeshStandardMaterial {
  const K = { stone: 0, plaster: 1, iron: 2, wall: 3 }[kind];
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uWeather = { value: amount };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWx;\nvarying vec3 vWn;')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vWx = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vWn = mat3(modelMatrix) * objectNormal;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uWeather;\n${WEATHER_GLSL}`)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float wLich = 0.0;
        float wRust = 0.0;
        {
          float wl = dot(vWn, vWn);
          vec3 wn = wl > 1e-8 ? vWn * inversesqrt(wl) : vec3(0.0, 1.0, 0.0);
          float up = clamp(wn.y, 0.0, 1.0);
          float side = 1.0 - abs(wn.y);
          vec3 q = vWx;
          float fine = vn(q.xz * 13.0 + q.yx * 11.0 + q.zy * 9.0);
          float mid = fbm(q.xz * 4.1 + vec2(q.y * 3.3, -q.y * 2.9));
          // dark runs down vertical faces, from the rain off every ledge
          float runs = smoothstep(0.5, 0.95, vn(vec2((q.x + q.z) * 6.5, q.y * 0.7))) * smoothstep(0.3, 0.8, vn(vec2((q.x + q.z) * 2.1, q.y * 0.4 + 3.0))) * side;
          #if ${K} == 0 || ${K} == 3
            // crustose lichen: ochre and grey-green rosettes, mostly on what faces the sky
            float l = fbm(q.xz * 6.5 + vec2(q.y * 4.7, q.y * -5.3) + 3.1);
            wLich = smoothstep(${K === 3 ? '0.64, 0.74' : '0.56, 0.66'}, l) * (0.3 + 0.7 * up) * uWeather;
            vec3 lc = mix(vec3(0.66, 0.56, 0.22), vec3(0.42, 0.47, 0.36), vn(q.xz * 2.3 + q.y));
            lc = mix(lc, vec3(0.78, 0.78, 0.7), smoothstep(0.7, 0.9, vn(q.xz * 9.0 - q.y * 3.0)) * 0.6);
            diffuseColor.rgb = mix(diffuseColor.rgb, lc * (0.8 + fine * 0.3) * ${K === 3 ? '0.7' : '1.0'}, wLich * ${K === 3 ? '0.6' : '0.8'});
            // moss in the damp: on the walls' tops and the shaded feet
            #if ${K} == 3
              float moss = smoothstep(0.62, 0.8, mid) * up * uWeather;
              diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.2, 0.09), moss * 0.7);
            #endif
            diffuseColor.rgb *= 1.0 - runs * 0.35 * uWeather;
            diffuseColor.rgb *= 0.92 + fine * 0.1 + (mid - 0.5) * 0.25;
          #elif ${K} == 1
            // limewash worn through to the grey render beneath, grimy runs, a little bloom of damp
            float worn = smoothstep(0.62, 0.78, fbm(q.xy * 3.2 + q.zy * 2.6 + 7.0)) * uWeather;
            diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.72, 0.7, 0.66), worn * 0.7);
            diffuseColor.rgb *= 1.0 - runs * 0.22 * uWeather;
            diffuseColor.rgb *= 0.95 + fine * 0.06 + (mid - 0.5) * 0.18;
          #else
            // rust: blooms on the flat, runs down the bars
            wRust = smoothstep(0.48, 0.72, fbm(q.xz * 9.0 + q.y * 7.0 + 1.7));
            wRust = max(wRust, runs * 0.7) * uWeather;
            vec3 rc = mix(vec3(0.3, 0.12, 0.05), vec3(0.5, 0.24, 0.08), fine);
            diffuseColor.rgb = mix(diffuseColor.rgb, rc, wRust * 0.85);
          #endif
        }`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor + wLich * 0.12 + wRust * 0.45, 0.05, 1.0);`,
      )
      .replace(
        '#include <metalnessmap_fragment>',
        `#include <metalnessmap_fragment>
        metalnessFactor = clamp(metalnessFactor * (1.0 - wRust * 0.85), 0.0, 1.0);`,
      );
  };
  m.customProgramCacheKey = () => `velacion-weather-${kind}`;
  return m;
}

/** Soft warm candlelight pooled on the ground: one mesh, a draped disc per cluster, each flickering. */
export class Pools {
  private P: number[] = [];
  private L: number[] = [];
  private D: number[] = [];
  private idx: number[] = [];

  /** A pool centred at (x, z), radius r, strength k (0.5 faint … 3 a blaze), its surface's height from h. */
  add(x: number, z: number, r: number, k: number, h: (x: number, z: number) => number, seed = Math.random() * 100): void {
    const n = 9;
    const base = this.P.length / 3;
    for (let j = 0; j <= n; j++)
      for (let i = 0; i <= n; i++) {
        const lx = (i / n) * 2 - 1;
        const lz = (j / n) * 2 - 1;
        const px = x + lx * r;
        const pz = z + lz * r;
        this.P.push(px, h(px, pz) + 0.012, pz);
        this.L.push(lx, lz);
        this.D.push(k, seed);
      }
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const a = base + j * (n + 1) + i;
        this.idx.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2);
      }
  }

  build(shared: SharedUniforms, color = new THREE.Color(1.0, 0.5, 0.2)): THREE.Mesh {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3));
    g.setAttribute('aLocal', new THREE.Float32BufferAttribute(this.L, 2));
    g.setAttribute('aPool', new THREE.Float32BufferAttribute(this.D, 2));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    const m = new THREE.ShaderMaterial({
      uniforms: { uTime: shared.uTime, uColor: { value: color } },
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
      blending: THREE.CustomBlending,
      blendEquation: THREE.AddEquation,
      blendSrc: THREE.DstColorFactor,
      blendDst: THREE.OneFactor,
      blendSrcAlpha: THREE.ZeroFactor,
      blendDstAlpha: THREE.OneFactor,
      vertexShader: /* glsl */ `
attribute vec2 aLocal;
attribute vec2 aPool;
varying vec2 vLocal;
varying vec2 vPool;
void main() {
  vLocal = aLocal;
  vPool = aPool;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`,
      fragmentShader: /* glsl */ `
uniform float uTime;
uniform vec3 uColor;
varying vec2 vLocal;
varying vec2 vPool;
void main() {
  float d2 = dot(vLocal, vLocal);
  float f = max(0.0, 1.0 - d2);
  f = f * f * (0.35 + 0.65 * exp(-d2 * 5.0));
  float t = uTime + vPool.y;
  float flick = 1.0 + 0.09 * sin(t * 7.3) + 0.05 * sin(t * 13.1 + 1.7) + 0.03 * sin(t * 23.7);
  gl_FragColor = vec4(uColor * (vPool.x * f * flick), 1.0);
}`,
    });
    m.customProgramCacheKey = () => 'velacion-pools';
    const mesh = new THREE.Mesh(g, m);
    mesh.renderOrder = 1;
    mesh.receiveShadow = false;
    mesh.castShadow = false;
    return mesh;
  }
}
