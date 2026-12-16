import * as THREE from 'three';

type Hook = (shader: THREE.WebGLProgramParametersWithUniforms, renderer: THREE.WebGLRenderer) => void;

/**
 * The calacas' material: a standard lit material whose roughness, metalness, cloth fuzz and baked shade come from
 * each vertex (the figMat attribute the figure builder writes), so bone, felt, leather, silk and silver can share
 * one draw call. Everything it reads is checked, so a bad value falls back to the plain material instead of
 * turning a pixel black.
 *
 * A scene may still give it its own onBeforeCompile and customProgramCacheKey (the market does, to darken the hall):
 * they are kept and run after this material's own changes, rather than replacing them.
 */
export class FigureMaterial extends THREE.MeshStandardMaterial {
  constructor(params: THREE.MeshStandardMaterialParameters = {}) {
    super({ vertexColors: true, roughness: 0.72, metalness: 0, ...params });
    let user: Hook | null = null;
    let userKey: (() => string) | null = null;
    const self = this;
    const own: Hook = function (shader, renderer) {
      patch(shader);
      if (user) user.call(self, shader, renderer);
    };
    Object.defineProperty(this, 'onBeforeCompile', {
      configurable: true,
      get: () => own,
      set: (fn: Hook | null) => {
        if (fn !== own) user = fn;
      },
    });
    Object.defineProperty(this, 'customProgramCacheKey', {
      configurable: true,
      get: () => () => `calaca-2|${userKey ? userKey.call(self) : user ? user.toString() : ''}`,
      set: (fn: (() => string) | null) => {
        userKey = fn;
      },
    });
  }
}

const VERT_HEAD = /* glsl */ `
attribute vec4 figMat;
varying vec4 vFigMat;
`;

const FRAG_HEAD = /* glsl */ `
varying vec4 vFigMat;
vec4 figSurface() {
  // A mesh without the attribute reads (0, 0, 0, 1): plain roughness, no metal, no fuzz, open.
  vec4 f = vFigMat;
  if ( any( isnan( f ) ) || any( isinf( f ) ) ) f = vec4( 0.0, 0.0, 0.0, 1.0 );
  return clamp( f, 0.0, 1.0 );
}
`;

function patch(s: THREE.WebGLProgramParametersWithUniforms): void {
  s.vertexShader = s.vertexShader
    .replace('#include <common>', `#include <common>\n${VERT_HEAD}`)
    .replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvFigMat = figMat;');
  s.fragmentShader = s.fragmentShader
    .replace('#include <common>', `#include <common>\n${FRAG_HEAD}`)
    .replace(
      '#include <roughnessmap_fragment>',
      `#include <roughnessmap_fragment>
	vec4 figS = figSurface();
	if ( figS.x > 0.0 ) roughnessFactor = max( figS.x, 0.04 );`,
    )
    .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n\tmetalnessFactor = max( metalnessFactor, figS.y );')
    .replace(
      '#include <normal_fragment_maps>',
      `#include <normal_fragment_maps>
	{
		// Cloth fuzz: fibres catch more light where the surface turns away from the eye.
		float figL = length( vViewPosition );
		if ( figS.z > 0.0 && figL > 1e-5 ) {
			float nv = abs( dot( normal, vViewPosition / figL ) );
			if ( ! ( isnan( nv ) || isinf( nv ) ) ) {
				float g = 1.0 - clamp( nv, 0.0, 1.0 );
				diffuseColor.rgb *= 1.0 + figS.z * 0.75 * g * g * g;
			}
		}
	}`,
    )
    .replace(
      '#include <aomap_fragment>',
      `reflectedLight.indirectDiffuse *= figS.w;
	reflectedLight.indirectSpecular *= mix( 1.0, figS.w, 0.7 );
	#include <aomap_fragment>`,
    );
}
