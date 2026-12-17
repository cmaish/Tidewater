import * as THREE from 'three';

/**
 * Weathering for the harbour's materials, worked out in the shader from the world position so it needs no extra
 * textures: rising damp and salt bloom at the foot of rendered walls, rust on iron, wet setts and standing water
 * near the quay's edge, salt-greyed tops on old timber.
 *
 * Every expression stays finite: noise is bounded, smoothstep edges are ordered, nothing is normalized unless its
 * length is known to be well away from zero.
 */
export type Weathering = 'plaster' | 'iron' | 'setts' | 'flags' | 'timber';

export interface WeatherOpts {
  /** Height of the ground the wall stands on (rising damp is measured from here). */
  ground?: number;
  /** Setts: z of the quay's edge (the water side), wetter toward it. Flags: puddles only east of this x. */
  edgeZ?: number;
  /** Overall strength, 0..1. */
  amount?: number;
  /** Plaster: height of an iron fitting (a gallery, a balcony) that weeps rust down the wall below it. */
  rustBelow?: number;
}

const NOISE = /* glsl */ `
varying vec3 vWxPos;
float wxHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float wxNoise(vec3 x) {
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(wxHash(i), wxHash(i + vec3(1,0,0)), f.x), mix(wxHash(i + vec3(0,1,0)), wxHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(wxHash(i + vec3(0,0,1)), wxHash(i + vec3(1,0,1)), f.x), mix(wxHash(i + vec3(0,1,1)), wxHash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float wxFbm(vec3 p) { return wxNoise(p) * 0.55 + wxNoise(p * 2.13 + 7.1) * 0.3 + wxNoise(p * 4.7 + 3.3) * 0.15; }
uniform float uWxGround, uWxEdge, uWxAmount, uWxRust;
`;

/** What each kind does to colour (after color_fragment), roughness, metalness and the normal. */
const BODY: Record<Weathering, { color: string; rough?: string; metal?: string; normal?: string }> = {
  plaster: {
    color: /* glsl */ `
      float wxH = vWxPos.y - uWxGround;
      float wxN = wxFbm(vWxPos * vec3(1.6, 2.2, 1.6));
      float wxEdge = 0.45 + wxN * 0.7;
      float wxDamp = 1.0 - smoothstep(wxEdge - 0.3, wxEdge + 0.04, wxH);
      float wxSalt = smoothstep(wxEdge - 0.05, wxEdge + 0.01, wxH) * (1.0 - smoothstep(wxEdge + 0.01, wxEdge + 0.16, wxH));
      // dirt washed down the wall from ledges: thin vertical runs, stronger high up and at the foot
      float wxRun = wxNoise(vec3((vWxPos.x + vWxPos.z) * 7.0, vWxPos.y * 0.35, 1.7));
      float wxStreak = smoothstep(0.62, 0.92, wxRun) * (0.4 + 0.6 * wxNoise(vWxPos * 0.7));
      float wxBlot = smoothstep(0.55, 0.85, wxFbm(vWxPos * 0.9 + 11.0)) * 0.5;
      float wxA = uWxAmount;
      diffuseColor.rgb *= 1.0 - wxA * (wxDamp * 0.42 + wxStreak * 0.22 + wxBlot * 0.18);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78, 0.76, 0.7) * (0.6 + 0.4 * wxN), wxSalt * 0.35 * wxA);
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.8, 0.92, 0.82), wxDamp * 0.35 * wxA);
      // rust weeping down from iron fixed into the wall: thin runs that fade with distance below it
      float wxDrop = uWxRust - vWxPos.y;
      float wxRustOn = step(0.001, uWxRust) * step(0.0, wxDrop) * (1.0 - smoothstep(0.0, 2.6, wxDrop));
      float wxRunR = wxNoise(vec3((vWxPos.x - vWxPos.z) * 13.0, vWxPos.y * 0.5, 4.2));
      float wxRustRun = smoothstep(0.55, 0.85, wxRunR) * wxRustOn * (0.55 + 0.45 * wxNoise(vWxPos * 3.0));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.2, 0.09) * (0.7 + 0.3 * wxN), wxRustRun * 0.6 * wxA);
    `,
    rough: /* glsl */ `roughnessFactor = mix(roughnessFactor, 0.62, wxDamp * 0.6 * wxA);`,
  },
  iron: {
    color: /* glsl */ `
      float wxN = wxFbm(vWxPos * 5.0) * 0.7 + wxNoise(vWxPos * 23.0) * 0.3;
      float wxRust = smoothstep(0.42, 0.7, wxN) * uWxAmount;
      // weeping rust runs below the worst patches
      wxRust = max(wxRust, smoothstep(0.7, 0.95, wxNoise(vec3(vWxPos.x * 31.0, vWxPos.y * 3.0, vWxPos.z * 31.0))) * 0.5 * uWxAmount);
      vec3 wxRustCol = mix(vec3(0.24, 0.085, 0.03), vec3(0.42, 0.2, 0.07), wxNoise(vWxPos * 41.0));
      diffuseColor.rgb = mix(diffuseColor.rgb, wxRustCol, wxRust);
    `,
    rough: /* glsl */ `roughnessFactor = mix(roughnessFactor, 0.88, wxRust);`,
    metal: /* glsl */ `metalnessFactor = mix(metalnessFactor, 0.15, wxRust);`,
  },
  setts: {
    color: /* glsl */ `
      float wxNear = smoothstep(uWxEdge - 2.4, uWxEdge - 0.2, vWxPos.z);
      float wxP = wxFbm(vec3(vWxPos.xz * 1.45, 3.0)) + wxNoise(vec3(vWxPos.xz * 4.3, 9.0)) * 0.1;
      float wxPuddle = smoothstep(0.67, 0.71, wxP + wxNear * 0.05) * uWxAmount;
      float wxWet = clamp(max(wxNear * 0.85, wxPuddle) * uWxAmount + 0.15, 0.0, 1.0);
      diffuseColor.rgb *= 1.0 - wxWet * 0.42;
      diffuseColor.rgb *= 1.0 - wxPuddle * 0.55;
    `,
    rough: /* glsl */ `roughnessFactor = mix(roughnessFactor, 0.3, wxWet * 0.7); roughnessFactor = mix(roughnessFactor, 0.045, wxPuddle);`,
    normal: /* glsl */ `
      {
        vec3 wxNN = mix(normal, nonPerturbedNormal, wxPuddle);
        normal = wxNN * inversesqrt(max(dot(wxNN, wxNN), 1e-6));
      }
    `,
  },
  flags: {
    color: /* glsl */ `
      float wxP = wxFbm(vec3(vWxPos.xz * 1.7, 5.0)) + wxNoise(vec3(vWxPos.xz * 4.7, 2.0)) * 0.1;
      float wxPuddle = smoothstep(0.68, 0.72, wxP) * smoothstep(uWxEdge, uWxEdge + 0.8, vWxPos.x) * uWxAmount;
      float wxWet = clamp(wxPuddle + 0.12, 0.0, 1.0);
      diffuseColor.rgb *= 1.0 - wxWet * 0.35;
      diffuseColor.rgb *= 1.0 - wxPuddle * 0.5;
    `,
    rough: /* glsl */ `roughnessFactor = mix(roughnessFactor, 0.05, wxPuddle);`,
    normal: /* glsl */ `
      {
        vec3 wxNN = mix(normal, nonPerturbedNormal, wxPuddle);
        normal = wxNN * inversesqrt(max(dot(wxNN, wxNN), 1e-6));
      }
    `,
  },
  timber: {
    color: /* glsl */ `
      // salt-bleached where the sun and spray reach (tops), darker and greener low down
      float wxUp = clamp(vWxNormalY, 0.0, 1.0);
      float wxN = wxFbm(vWxPos * vec3(0.6, 3.0, 0.6) * 4.0);
      float wxL = dot(diffuseColor.rgb, vec3(0.3, 0.5, 0.2));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(wxL) * vec3(1.05, 1.03, 1.0) * 1.25, wxUp * (0.35 + wxN * 0.35) * uWxAmount);
      float wxLow = 1.0 - smoothstep(0.15, 0.7, vWxPos.y);
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.55, 0.68, 0.5), wxLow * 0.8 * uWxAmount);
    `,
  },
};

/**
 * A weathered copy of `base` (the original, which may be shared through the material cache, is left alone).
 */
export function weathered(base: THREE.MeshStandardMaterial, kind: Weathering, o: WeatherOpts = {}): THREE.MeshStandardMaterial {
  const m = base.clone();
  const body = BODY[kind];
  const uniforms = {
    uWxGround: { value: o.ground ?? 0 },
    uWxEdge: { value: o.edgeZ ?? 0 },
    uWxAmount: { value: o.amount ?? 1 },
    uWxRust: { value: o.rustBelow ?? 0 },
  };
  const needsNormalY = kind === 'timber';
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWxPos;${needsNormalY ? '\nvarying float vWxNormalY;' : ''}`)
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vWxPos = (modelMatrix * vec4(transformed, 1.0)).xyz;${needsNormalY ? '\n        vWxNormalY = (modelMatrix * vec4(objectNormal, 0.0)).y;' : ''}`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${NOISE}${needsNormalY ? '\nvarying float vWxNormalY;' : ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${body.color}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${body.rough ?? ''}`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n${body.metal ?? ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${body.normal ?? ''}`);
  };
  m.customProgramCacheKey = () => `puerto-wx-${kind}`;
  return m;
}
