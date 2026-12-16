import * as THREE from 'three';
import { DEPTH_GLSL, LAYER_FX, type SharedUniforms } from '../pipeline';
import { rng } from '../textures';
import { HALF, QUAY_Y, QUAY_Z } from './layout';
import { LAMP, type FxLights } from './lights';
import { FX_LIGHTS_GLSL } from './water';

export interface Atmosphere {
  group: THREE.Group;
  update(t: number, dt: number): void;
}

export const NOISE_GLSL = /* glsl */ `
float hh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hh(i), hh(i + vec2(1.0, 0.0)), f.x), mix(hh(i + vec2(0.0, 1.0)), hh(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) { s += a * vn(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; }
  return s;
}`;

/** Low banks of sea fog: layered sheets of drifting noise, lit by the lamps and the lighthouse beams. */
export function fogMaterial(shared: SharedUniforms, fx: FxLights, density: number, seed: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...shared, ...fx, uDensity: { value: density }, uSeed: { value: seed } },
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
varying vec3 vWorld;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`,
    fragmentShader: /* glsl */ `
uniform sampler2D tDepth;
uniform vec2 uResolution, uNearFar;
uniform float uTime, uInReflection, uDensity, uSeed;
varying vec3 vWorld;
${DEPTH_GLSL}
${FX_LIGHTS_GLSL}
${NOISE_GLSL}
void main() {
  vec2 p = vWorld.xz * 0.22 + vec2(uSeed * 13.1, uSeed * 7.7);
  vec2 drift = vec2(uTime * 0.035, uTime * 0.012);
  float n = fbm(p + drift + fbm(p * 0.7 - drift * 1.3) * 1.2);
  float d = smoothstep(0.42, 0.85, n) * uDensity;
  // Keep the fog on the model: fade it out toward the edges of the block.
  float edge = min(${HALF.toFixed(1)} - abs(vWorld.x), ${HALF.toFixed(1)} - abs(vWorld.z));
  d *= smoothstep(0.0, 2.2, edge);
  if (uInReflection < 0.5) {
    vec2 suv = gl_FragCoord.xy / uResolution;
    float scene = viewDist(texture2D(tDepth, suv).r, uNearFar.x, uNearFar.y);
    float me = viewDist(gl_FragCoord.z, uNearFar.x, uNearFar.y);
    d *= clamp((scene - me) / 0.9, 0.0, 1.0);
  }
  vec3 light = uAmbient * 1.2 + uMoonCol * 0.03 + fxPointLight(vWorld, 0.55) * 0.5 + uBeamCol * fxBeam(vWorld, 1.4) * 2.2;
  gl_FragColor = vec4(light, d);
}`,
  });
}

/** Camera-facing soft discs of light (glow in damp air round lamps, the ánimas). */
export function haloMaterial(shared: SharedUniforms): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...shared },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
attribute vec3 aOffset;
attribute vec4 aColor;
attribute float aSize;
varying vec2 vUv;
varying vec4 vColor;
varying float vDepth;
void main() {
  vUv = uv - 0.5;
  vColor = aColor;
  vec4 c = viewMatrix * vec4(aOffset, 1.0);
  vDepth = -c.z;
  c.xy += position.xy * aSize;
  gl_Position = projectionMatrix * c;
}`,
    fragmentShader: /* glsl */ `
uniform sampler2D tDepth;
uniform vec2 uResolution, uNearFar;
uniform float uInReflection;
varying vec2 vUv;
varying vec4 vColor;
varying float vDepth;
${DEPTH_GLSL}
void main() {
  float r = length(vUv) * 2.0;
  float g = exp(-r * r * 4.0) * 0.8 + exp(-r * 7.0) * 0.6;
  g *= smoothstep(1.0, 0.75, r);
  if (uInReflection < 0.5) {
    vec2 suv = gl_FragCoord.xy / uResolution;
    float scene = viewDist(texture2D(tDepth, suv).r, uNearFar.x, uNearFar.y);
    g *= clamp((scene - vDepth + 0.4) / 0.8, 0.0, 1.0);
  }
  gl_FragColor = vec4(vColor.rgb * vColor.a * g, 1.0);
}`,
  });
}

/** Instanced billboards: positions, colours and sizes updated from the CPU. */
export class Sprites {
  readonly mesh: THREE.Mesh;
  readonly offset: Float32Array;
  readonly color: Float32Array;
  readonly size: Float32Array;
  constructor(readonly count: number, material: THREE.ShaderMaterial) {
    const g = new THREE.InstancedBufferGeometry();
    const quad = new THREE.PlaneGeometry(1, 1);
    g.index = quad.index;
    g.setAttribute('position', quad.attributes.position);
    g.setAttribute('uv', quad.attributes.uv);
    this.offset = new Float32Array(count * 3);
    this.color = new Float32Array(count * 4);
    this.size = new Float32Array(count);
    g.setAttribute('aOffset', new THREE.InstancedBufferAttribute(this.offset, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aColor', new THREE.InstancedBufferAttribute(this.color, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSize', new THREE.InstancedBufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.instanceCount = count;
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.frustumCulled = false;
    this.mesh.layers.set(LAYER_FX);
  }
  set(i: number, p: THREE.Vector3, c: THREE.Color | [number, number, number], a: number, s: number): void {
    this.offset.set([p.x, p.y, p.z], i * 3);
    if (Array.isArray(c)) this.color.set([c[0], c[1], c[2], a], i * 4);
    else this.color.set([c.r, c.g, c.b, a], i * 4);
    this.size[i] = s;
  }
  commit(): void {
    const g = this.mesh.geometry;
    (g.attributes.aOffset as THREE.BufferAttribute).needsUpdate = true;
    (g.attributes.aColor as THREE.BufferAttribute).needsUpdate = true;
    (g.attributes.aSize as THREE.BufferAttribute).needsUpdate = true;
  }
}

/** Smoke puffs: soft noisy discs, normally blended, lit faintly by the lamps. */
export function smokeMaterial(shared: SharedUniforms, fx: FxLights): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...shared, ...fx },
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
attribute vec3 aOffset;
attribute vec4 aColor;
attribute float aSize;
varying vec2 vUv;
varying vec4 vColor;
varying vec3 vWorld;
varying float vDepth;
void main() {
  vUv = uv;
  vColor = aColor;
  vWorld = aOffset;
  vec4 c = viewMatrix * vec4(aOffset, 1.0);
  vDepth = -c.z;
  float a = aColor.a * 6.0 + aOffset.y;
  vec2 q = position.xy;
  q = mat2(cos(a), -sin(a), sin(a), cos(a)) * q;
  c.xy += q * aSize;
  gl_Position = projectionMatrix * c;
}`,
    fragmentShader: /* glsl */ `
uniform sampler2D tDepth;
uniform vec2 uResolution, uNearFar;
uniform float uTime, uInReflection;
varying vec2 vUv;
varying vec4 vColor;
varying vec3 vWorld;
varying float vDepth;
${DEPTH_GLSL}
${FX_LIGHTS_GLSL}
${NOISE_GLSL}
void main() {
  vec2 p = vUv - 0.5;
  float r = length(p) * 2.0;
  float n = fbm(vUv * 3.0 + vColor.a * 17.0 + uTime * 0.05);
  float a = smoothstep(1.0, 0.2, r + (n - 0.5) * 0.9) * vColor.a;
  if (uInReflection < 0.5) {
    vec2 suv = gl_FragCoord.xy / uResolution;
    float scene = viewDist(texture2D(tDepth, suv).r, uNearFar.x, uNearFar.y);
    a *= clamp((scene - vDepth) / 0.4, 0.0, 1.0);
  }
  vec3 light = uAmbient * 3.0 + fxPointLight(vWorld, 0.5) * 0.4 + uBeamCol * fxBeam(vWorld, 1.4) * 2.0;
  gl_FragColor = vec4(light * vColor.rgb, a * 0.55);
}`,
  });
}

interface Puff {
  p: THREE.Vector3;
  v: THREE.Vector3;
  age: number;
  life: number;
  size: number;
  seed: number;
  src: number;
}

export function buildAtmosphere(shared: SharedUniforms, fx: FxLights, town: Record<string, THREE.Vector3>, fiesta: Record<string, THREE.Vector3>): Atmosphere {
  const group = new THREE.Group();
  const r = rng(808);

  // Fog sheets: three thin layers low over the harbour, one wisp over the street.
  const fogs: [number, number, number, number, number, number][] = [
    [0, 0.22, (QUAY_Z + HALF) / 2, HALF * 2, HALF - QUAY_Z, 0.42],
    [0, 0.55, (QUAY_Z + HALF) / 2 + 0.5, HALF * 2, HALF - QUAY_Z, 0.3],
    [0, 0.95, (QUAY_Z + HALF) / 2 + 1, HALF * 2, HALF - QUAY_Z + 1, 0.2],
    [0, QUAY_Y + 0.35, -1.3, HALF * 2, 4.6, 0.2],
    [0, QUAY_Y + 1.6, 0.5, HALF * 2, 8, 0.1],
  ];
  fogs.forEach(([x, y, z, w, d, dens], i) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), fogMaterial(shared, fx, dens, i * 1.37));
    m.position.set(x, y, z);
    m.layers.set(LAYER_FX);
    m.renderOrder = 3 + i * 0.01;
    m.frustumCulled = false;
    group.add(m);
  });

  // Halos round the lamps and signs.
  const halo = new Sprites(16, haloMaterial(shared));
  halo.mesh.renderOrder = 10;
  group.add(halo.mesh);
  const halos: [THREE.Vector3, [number, number, number], number, number, string?][] = [
    [LAMP.quay, [1.0, 0.62, 0.32], 0.55, 2.6],
    [LAMP.pier, [1.0, 0.62, 0.32], 0.55, 2.6],
    [LAMP.plaza, [1.0, 0.66, 0.36], 0.5, 2.4],
    [LAMP.neon.clone().add(new THREE.Vector3(0, 0.25, -0.4)), [1.0, 0.18, 0.45], 0.42, 5.0, 'neon'],
    [LAMP.blade, [0.25, 0.75, 1.0], 0.35, 3.6],
    [LAMP.ofrenda.clone().add(new THREE.Vector3(0, 0.2, 0.3)), [1.0, 0.5, 0.18], 0.35, 3.2, 'ofrenda'],
    [LAMP.hotelSign, [1.0, 0.8, 0.5], 0.28, 4.2],
    [new THREE.Vector3(-3.7, 4.3, -4.4), [1.0, 0.6, 0.3], 0.18, 3.5],
    [new THREE.Vector3(-0.4, 5.25, 0.0), [1.0, 0.65, 0.35], 0.16, 4.0],
    [new THREE.Vector3(2.0, 5.25, 0.0), [1.0, 0.65, 0.35], 0.16, 4.0],
    [new THREE.Vector3(1.0, 3.9, -3.4), [1.0, 0.6, 0.3], 0.16, 4.0],
  ];
  halos.forEach(([p, c, a, s], i) => halo.set(i, p, c, a, s));
  // the rest are the ánimas (set per frame)
  halo.commit();

  // Ánimas: faint warm motes that rise from the altar and the candles and wander off over the water.
  const ANIMAS = 5;
  const motes = Array.from({ length: ANIMAS }, (_, i) => ({ seed: i * 7.3 + r() * 3, life: 14 + r() * 8, phase: r() }));
  const ofrenda = fiesta.ofrenda ?? new THREE.Vector3(7.95, 1.1, -6.9);

  // Smoke: chimneys, the copal burner, the smoker's cigar.
  const sources: [THREE.Vector3 | (() => THREE.Vector3 | undefined), number, number, number, number][] = [
    [town.chimneyCantina ?? new THREE.Vector3(4.6, 9.05, -8.9), 0.65, 0.5, 7, 0.75],
    [town.chimneyHotel ?? new THREE.Vector3(-5.0, 12.6, -9.3), 0.6, 0.45, 7, 0.7],
    [fiesta.copal ?? new THREE.Vector3(8.5, 1.4, -6.3), 1.8, 0.12, 6, 0.9],
    ...(fiesta.incense ? [[fiesta.incense, 1.1, 0.06, 5, 0.6] as [THREE.Vector3, number, number, number, number]] : []),
    [() => town.cigar, 0.9, 0.05, 4, 0.55],
  ];
  const MAX_PUFFS = 110;
  const smoke = new Sprites(MAX_PUFFS, smokeMaterial(shared, fx));
  smoke.mesh.renderOrder = 4;
  group.add(smoke.mesh);
  const puffs: Puff[] = [];
  const emitAcc = sources.map(() => 0);
  const wind = new THREE.Vector3(0.18, 0, 0.1);

  // Marigold petals adrift in the air.
  const PETALS = 70;
  const petalG = new THREE.CircleGeometry(0.03, 5).scale(1, 0.6, 1);
  const petalMat = new THREE.MeshStandardMaterial({ color: 0xffffff, side: THREE.DoubleSide, roughness: 0.7 });
  const petals = new THREE.InstancedMesh(petalG, petalMat, PETALS);
  petals.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const pstate = Array.from({ length: PETALS }, () => ({
    p: new THREE.Vector3(-HALF + r() * HALF * 2, 1.2 + r() * 6, -HALF + r() * HALF * 2),
    spin: new THREE.Vector3(r() * 6, r() * 6, r() * 6),
    w: new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(4),
    fall: 0.12 + r() * 0.15,
  }));
  pstate.forEach((_, i) => petals.setColorAt(i, new THREE.Color().setHSL(0.06 + r() * 0.05, 0.95, 0.42 + r() * 0.1)));
  petals.castShadow = false;
  petals.frustumCulled = false;
  group.add(petals);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const one = new THREE.Vector3(1, 1, 1);

  const tmp = new THREE.Vector3();
  return {
    group,
    update(t: number, dt: number) {
      // Halo flicker follows the lights it surrounds.
      halos.forEach(([p, c, a, s, name], i) => {
        let k = 1;
        if (name === 'neon') k = (fx.uLightCol.value[3]?.length() ?? 1) > 0.05 ? 1 : 0.2;
        if (name === 'ofrenda') k = 0.85 + Math.sin(t * 9.1) * 0.08 + Math.sin(t * 14.3) * 0.06;
        halo.set(i, p, c, a * k, s);
      });
      motes.forEach((m, k) => {
        const u = ((t / m.life + m.phase) % 1 + 1) % 1;
        tmp.set(
          ofrenda.x - u * 7.5 + Math.sin(t * 0.4 + m.seed) * 0.6,
          ofrenda.y + 1.2 + u * 4.5 + Math.sin(t * 0.7 + m.seed * 2) * 0.25,
          ofrenda.z + u * 9.0 + Math.cos(t * 0.3 + m.seed) * 0.8,
        );
        const fade = Math.sin(u * Math.PI);
        halo.set(halos.length + k, tmp, [1.0, 0.78, 0.45], fade * (0.55 + 0.25 * Math.sin(t * 3 + m.seed)), 0.32);
      });
      halo.commit();

      // Smoke.
      sources.forEach(([src, rate, size, life, alpha], k) => {
        const p = typeof src === 'function' ? src() : src;
        if (!p || p.lengthSq() === 0) return;
        emitAcc[k] += dt * rate;
        while (emitAcc[k] > 1 && puffs.length < MAX_PUFFS) {
          emitAcc[k] -= 1;
          puffs.push({
            p: p.clone().add(new THREE.Vector3((r() - 0.5) * 0.05, 0, (r() - 0.5) * 0.05)),
            v: new THREE.Vector3((r() - 0.5) * 0.05, 0.28 + r() * 0.12, (r() - 0.5) * 0.05),
            age: 0,
            life: life * (0.8 + r() * 0.4),
            size,
            seed: r(),
            src: alpha,
          });
        }
        if (emitAcc[k] > 1) emitAcc[k] = 1;
      });
      for (let i = puffs.length - 1; i >= 0; i--) {
        const pf = puffs[i];
        pf.age += dt;
        if (pf.age > pf.life) {
          puffs.splice(i, 1);
          continue;
        }
        pf.v.y *= 1 - dt * 0.12;
        pf.p.addScaledVector(pf.v, dt).addScaledVector(wind, dt * Math.min(1, pf.age * 0.5));
        pf.p.x += Math.sin(t * 0.8 + pf.seed * 10) * dt * 0.05;
      }
      for (let i = 0; i < MAX_PUFFS; i++) {
        const pf = puffs[i];
        if (!pf) {
          smoke.set(i, tmp.set(0, -100, 0), [0, 0, 0], 0, 0);
          continue;
        }
        const u = pf.age / pf.life;
        const a = Math.sin(Math.min(1, u * 4) * Math.PI * 0.5) * (1 - u) * pf.src;
        smoke.set(i, pf.p, [0.9, 0.92, 1.0], a, pf.size * (0.6 + u * 3.2));
        // seed rides in the alpha channel's fraction for the shader's rotation; keep alpha in range
        smoke.color[i * 4 + 3] = Math.max(0.001, a);
      }
      smoke.commit();

      // Petals on the breeze.
      pstate.forEach((s, i) => {
        s.p.x += (0.35 + Math.sin(t * 0.3 + i) * 0.15) * dt;
        s.p.z += (0.12 + Math.cos(t * 0.23 + i * 2) * 0.1) * dt;
        s.p.y -= s.fall * dt * (0.6 + 0.4 * Math.sin(t * 2 + i));
        s.spin.addScaledVector(s.w, dt);
        const ground = s.p.z < QUAY_Z ? QUAY_Y : 0;
        if (s.p.y < ground + 0.05 || s.p.x > HALF || s.p.z > HALF) {
          s.p.set(-HALF + r() * HALF * 1.6, 5 + r() * 4, -HALF + r() * HALF * 1.8);
        }
        e.set(s.spin.x, s.spin.y, s.spin.z);
        q.setFromEuler(e);
        m4.compose(s.p, q, one);
        petals.setMatrixAt(i, m4);
      });
      petals.instanceMatrix.needsUpdate = true;
    },
  };
}
