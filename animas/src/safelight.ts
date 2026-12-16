import * as THREE from 'three';

/**
 * Makes three.js's lit materials tolerate one bad light. Some GPUs turn an edge case in a light, its shadow or the
 * sky reflection into NaN (not a number); since every light is summed into the same pixel, one such term turns
 * every surface it touches black, leaving only the unlit bulbs and neon. Here each term is checked on its own: a
 * direct light that comes out invalid is skipped for that pixel, and invalid sky light counts as none, so the
 * surface stays lit by everything else. Must run before any material compiles.
 */
export function installSafeLighting(): void {
  const C = THREE.ShaderChunk as unknown as Record<string, string>;
  if (C.common.includes('safeLight(')) return;
  C.common += /* glsl */ `
bool safeOk( const in vec3 v ) { return !( any( isnan( v ) ) || any( isinf( v ) ) ); }
vec3 safeLight( const in vec3 v ) { return safeOk( v ) ? min( v, vec3( 6.0e4 ) ) : vec3( 0.0 ); }
`;

  // Direct lights (directional, point, spot): keep what came before if this light's result isn't a number.
  const direct = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
  const guarded = `{
		ReflectedLight safeBefore = reflectedLight;
		#ifdef USE_CLEARCOAT
		vec3 safeCc = clearcoatSpecularDirect;
		#endif
		#ifdef USE_SHEEN
		vec3 safeSheen = sheenSpecularDirect;
		#endif
		directLight.color = safeLight( directLight.color );
		${direct}
		if ( ! safeOk( reflectedLight.directDiffuse + reflectedLight.directSpecular ) ) reflectedLight = safeBefore;
		#ifdef USE_CLEARCOAT
		if ( ! safeOk( clearcoatSpecularDirect ) ) clearcoatSpecularDirect = safeCc;
		#endif
		#ifdef USE_SHEEN
		if ( ! safeOk( sheenSpecularDirect ) ) sheenSpecularDirect = safeSheen;
		#endif
	}`;
  const begin = C.lights_fragment_begin;
  const patchedBegin = begin
    .split(direct)
    .join(guarded)
    .replace('irradiance += getLightProbeIrradiance( lightProbe, geometryNormal );', 'irradiance += safeLight( getLightProbeIrradiance( lightProbe, geometryNormal ) );')
    .replace('irradiance += getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal );', 'irradiance += safeLight( getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal ) );');

  // Image-based light from the sky map.
  const maps = C.lights_fragment_maps;
  const patchedMaps = maps
    .replace('iblIrradiance += getIBLIrradiance( geometryNormal );', 'iblIrradiance += safeLight( getIBLIrradiance( geometryNormal ) );')
    .replace('radiance += iblRadiance;', 'radiance += safeLight( iblRadiance );')
    .replace(
      'clearcoatRadiance += getIBLRadiance( geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness );',
      'clearcoatRadiance += safeLight( getIBLRadiance( geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness ) );',
    );

  // If three.js changes these chunks, leave them alone rather than half-patch them.
  if (patchedBegin.split('safeBefore').length - 1 < 1 || patchedMaps === maps) {
    console.warn('safe lighting: shader chunks changed, not patched');
    return;
  }
  C.lights_fragment_begin = patchedBegin;
  C.lights_fragment_maps = patchedMaps;
}
