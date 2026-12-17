import * as THREE from 'three';
import { Batch, M, lathe } from '../kit';
import type { Materials } from '../materials';
import { DEPTH_GLSL, LAYER_FX, type SharedUniforms } from '../pipeline';
import { weathered } from '../scenes/puerto/weather';
import { wetShade } from './ground';
import { LIGHTHOUSE } from './layout';
import type { Lights } from './lights';

export interface Lighthouse {
  group: THREE.Group;
  pickables: THREE.Object3D[];
  update(t: number, dt: number): void;
  /** Per frame, with the camera: the lamp's glare toward the viewer. */
  aim(camera: THREE.Camera): void;
}

const BEAM_LEN = 12;

/** A soft cone of lit mist: brightest along the axis, fading with distance and where it meets surfaces. */
function beamMaterial(shared: SharedUniforms, color: THREE.Color, strength: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...shared, uColor: { value: color }, uStrength: { value: strength }, uLen: { value: BEAM_LEN } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
varying vec3 vLocal;
varying vec3 vWorld;
varying vec3 vNormalW;
void main() {
  vLocal = position;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`,
    fragmentShader: /* glsl */ `
uniform sampler2D tDepth;
uniform vec2 uResolution, uNearFar;
uniform float uTime, uInReflection, uStrength, uLen;
uniform vec3 uColor;
varying vec3 vLocal;
varying vec3 vWorld;
varying vec3 vNormalW;
${DEPTH_GLSL}
float h(vec3 p) { return fract(sin(dot(p, vec3(17.1, 31.7, 11.3))) * 43758.5453); }
float n3(vec3 p) {
  vec3 i = floor(p); vec3 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h(i), h(i + vec3(1,0,0)), f.x), mix(h(i + vec3(0,1,0)), h(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h(i + vec3(0,0,1)), h(i + vec3(1,0,1)), f.x), mix(h(i + vec3(0,1,1)), h(i + vec3(1,1,1)), f.x), f.y), f.z);
}
void main() {
  float along = clamp(vLocal.x / uLen, 0.0, 1.0);
  vec3 V = normalize(cameraPosition - vWorld);
  float facing = abs(dot(normalize(vNormalW), V));
  float core = pow(facing, 2.2);
  float fall = pow(1.0 - along, 1.6) * smoothstep(0.0, 0.04, along) / (1.0 + along * 4.0);
  float mist = 0.55 + 0.6 * n3(vWorld * 0.9 + vec3(uTime * 0.25, 0.0, uTime * 0.12)) * n3(vWorld * 2.3 - vec3(0.0, uTime * 0.2, 0.0));
  float a = core * fall * mist * uStrength;
  if (uInReflection < 0.5) {
    vec2 suv = gl_FragCoord.xy / uResolution;
    float scene = viewDist(texture2D(tDepth, suv).r, uNearFar.x, uNearFar.y);
    float me = viewDist(gl_FragCoord.z, uNearFar.x, uNearFar.y);
    a *= clamp((scene - me) / 1.2, 0.0, 1.0);
  }
  gl_FragColor = vec4(uColor * a, 1.0);
}`,
  });
}

/** The glare of the lamp itself, which swells when a beam swings toward the lens. */
function glareMaterial(shared: SharedUniforms): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...shared, uGlare: { value: 0 }, uColor: { value: new THREE.Color(1.0, 0.86, 0.62) } },
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv - 0.5;
  vec4 c = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  c.xy += position.xy;
  gl_Position = projectionMatrix * c;
}`,
    fragmentShader: /* glsl */ `
uniform float uGlare;
uniform vec3 uColor;
varying vec2 vUv;
void main() {
  float r = length(vUv) * 2.0;
  float g = exp(-r * r * 9.0) * 2.0 + exp(-r * 4.0) * 0.35;
  // faint horizontal streak, like a lens's glare on a bright point
  g += exp(-abs(vUv.y) * 90.0) * exp(-abs(vUv.x) * 5.0) * 0.4;
  gl_FragColor = vec4(uColor * g * uGlare, 1.0);
}`,
  });
}

export function buildLighthouse(mats: Materials, lights: Lights, shared: SharedUniforms): Lighthouse {
  const group = new THREE.Group();
  const pickables: THREE.Object3D[] = [];
  const L = LIGHTHOUSE;
  const base = 1.05;
  const white = new Batch();
  const metal = new Batch();
  const roofB = new Batch();
  const dark = new Batch();
  const glow = new Batch();

  // Concrete pad on the rock, with steps down to a landing.
  white.add(new THREE.CylinderGeometry(1.45, 1.6, 0.9, 28), M(L.x, base - 0.45, L.z), { uv: 0.8, shade: wetShade, color: 0xa8a295 });
  for (let i = 0; i < 5; i++) white.add(new THREE.BoxGeometry(0.7, 0.16, 0.32), M(L.x - 1.55 - i * 0.05, base - 0.16 - i * 0.18, L.z - 0.9 + i * 0.32, 0.5), { uv: 0.8, shade: wetShade, color: 0xa8a295 });

  // The tower: a whitewashed taper with two terracotta bands, corbelled out under the gallery.
  const towerH = 6.6;
  const prof: [number, number][] = [
    [0.0, 0],
    [1.02, 0],
    [1.02, 0.28],
    [0.94, 0.34],
  ];
  // Rows every half metre, plus a pair hugging each edge of the painted bands so the bands come out crisp.
  const rows = new Set<number>();
  for (let i = 1; i <= 12; i++) rows.add(0.34 + ((towerH - 0.6) * i) / 12);
  for (const e of [2.3, 3.0, 4.4, 5.1]) rows.add(e - 0.015).add(e + 0.015);
  for (const y of [...rows].sort((p, q) => p - q)) prof.push([0.94 - 0.18 * ((y - 0.34) / (towerH - 0.6)), y]);
  prof.push([0.84, towerH - 0.18], [0.96, towerH - 0.06], [1.04, towerH]);
  prof.push([0.0, towerH]);
  white.add(lathe(prof, 40), M(L.x, base, L.z), {
    uv: 0.5,
    shade: (p, _n, c) => {
      const y = p.y - base;
      const band = (y > 2.3 && y < 3.0) || (y > 4.4 && y < 5.1);
      if (band) c.set(0xa3362a);
      // Weathering: rust streaks below the gallery, grime at the foot.
      c.multiplyScalar(1 - Math.max(0, 1 - y / 1.4) * 0.25);
    },
  });
  // Gallery floor and railing.
  const gy = base + towerH;
  metal.add(new THREE.CylinderGeometry(1.15, 1.15, 0.08, 36), M(L.x, gy + 0.04, L.z), { color: 0x2a2a2a });
  for (let k = 0; k < 24; k++) {
    const a = (k / 24) * Math.PI * 2;
    metal.add(new THREE.CylinderGeometry(0.014, 0.014, 0.6, 4), M(L.x + Math.cos(a) * 1.1, gy + 0.38, L.z + Math.sin(a) * 1.1));
  }
  for (const y of [0.4, 0.68]) metal.add(new THREE.TorusGeometry(1.1, 0.02, 4, 48).rotateX(Math.PI / 2), M(L.x, gy + y, L.z));
  // Lantern room: a low iron wall, glazing with astragals, and a domed roof.
  metal.add(new THREE.CylinderGeometry(0.66, 0.68, 0.4, 16), M(L.x, gy + 0.28, L.z), { color: 0x7a1d1a });
  const lr0 = gy + 0.48;
  const lrH = 1.0;
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2;
    metal.add(new THREE.BoxGeometry(0.035, lrH, 0.035), M(L.x + Math.cos(a) * 0.62, lr0 + lrH / 2, L.z + Math.sin(a) * 0.62, -a), { color: 0x222222 });
    // diagonal astragals
    metal.add(new THREE.BoxGeometry(0.02, lrH * 1.05, 0.02), M(L.x + Math.cos(a + 0.31) * 0.6, lr0 + lrH / 2, L.z + Math.sin(a + 0.31) * 0.6, -a - 0.31, 0, 0.55), { color: 0x222222 });
  }
  metal.add(new THREE.TorusGeometry(0.62, 0.025, 4, 30).rotateX(Math.PI / 2), M(L.x, lr0 + lrH, L.z), { color: 0x222222 });
  roofB.add(
    lathe(
      [
        [0.0, 0],
        [0.76, 0],
        [0.74, 0.05],
        [0.6, 0.22],
        [0.42, 0.4],
        [0.2, 0.55],
        [0.09, 0.62],
        [0.0, 0.64],
      ],
      28,
    ),
    M(L.x, lr0 + lrH, L.z),
  );
  roofB.add(new THREE.SphereGeometry(0.11, 14, 10), M(L.x, lr0 + lrH + 0.72, L.z));
  metal.add(new THREE.CylinderGeometry(0.012, 0.012, 0.7, 4), M(L.x, lr0 + lrH + 1.05, L.z), { color: 0x333333 });
  // Door and windows, facing the pier. The tower's radius at a height above the base (it tapers from 0.94).
  const radius = (y: number) => 0.94 - 0.18 * Math.max(0, (y - 0.34) / (towerH - 0.6));
  const tilt = Math.atan2(0.18, towerH - 0.6);
  {
    // A ledged plank door in a dressed-stone surround, under a little hood, with iron strap hinges.
    const dy = 0.95;
    const r = radius(dy);
    const dx = L.x - r;
    const at = (out: number, y: number, z: number, rz = -tilt) => M(dx - out, base + y, L.z + z, 0, 0, rz);
    for (let k = 0; k < 5; k++)
      dark.add(new THREE.BoxGeometry(0.05, 1.24, 0.112), at(0.035, dy - 0.02, -0.232 + k * 0.116), { color: [0x2d4a45, 0x30504a, 0x2a4641, 0x2f4d47, 0x2c4843][k] });
    for (const y of [0.55, 1.35]) dark.add(new THREE.BoxGeometry(0.02, 0.045, 0.5), at(0.068, y, -0.04), { color: 0x1c1a18 });
    for (const y of [0.55, 1.35]) dark.add(new THREE.CylinderGeometry(0.018, 0.018, 0.07, 6), at(0.07, y, 0.235), { color: 0x1c1a18 });
    dark.add(new THREE.SphereGeometry(0.022, 8, 6), at(0.08, 0.95, -0.2), { color: 0x9a7a3a });
    // surround: jambs, a lintel with a keystone, and a hood over it all
    for (const z of [-0.36, 0.36]) white.add(new THREE.BoxGeometry(0.24, 1.42, 0.12), at(0.0, dy + 0.02, z), { uv: 1.4, color: 0xcfc8b8 });
    white.add(new THREE.BoxGeometry(0.24, 0.16, 0.86), at(0.0, dy + 0.78, 0), { uv: 1.4, color: 0xcfc8b8 });
    white.add(new THREE.BoxGeometry(0.15, 0.2, 0.12), at(0.065, dy + 0.79, 0), { uv: 1.4, color: 0xd8d2c4 });
    white.add(new THREE.BoxGeometry(0.22, 0.05, 1.0), at(0.06, dy + 0.9, 0, 0.15 - tilt), { uv: 1.4, color: 0xbdb6a6 });
    // a worn step at the threshold
    white.add(new THREE.BoxGeometry(0.3, 0.07, 0.8), M(dx - 0.1, base + 0.035, L.z), { uv: 1.4, shade: wetShade, color: 0xa8a295 });
  }
  for (const [y, a, lit] of [
    [2.0, Math.PI * 0.9, 0],
    [3.8, Math.PI * 1.4, 1],
    [5.5, Math.PI * 0.6, 0],
  ] as const) {
    const rr = radius(y);
    const px = (out: number) => L.x + Math.cos(a) * (rr + out);
    const pz = (out: number) => L.z + Math.sin(a) * (rr + out);
    // glass (lit from inside, or dark), a frame with a glazing bar, a stone sill and a plain lintel
    if (lit) glow.add(new THREE.BoxGeometry(0.04, 0.42, 0.26), M(px(0), base + y, pz(0), -a, 0, 0), { color: 0xffb870 });
    else dark.add(new THREE.BoxGeometry(0.04, 0.42, 0.26), M(px(0), base + y, pz(0), -a), { color: 0x15181c });
    for (const z of [-0.14, 0.14]) dark.add(new THREE.BoxGeometry(0.05, 0.46, 0.03), M(px(0.01) - Math.sin(a) * z, base + y, pz(0.01) + Math.cos(a) * z, -a), { color: 0x2d4a45 });
    for (const dy of [-0.22, 0, 0.22]) dark.add(new THREE.BoxGeometry(0.05, 0.025, 0.28), M(px(0.012), base + y + dy, pz(0.012), -a), { color: 0x2d4a45 });
    white.add(new THREE.BoxGeometry(0.12, 0.05, 0.38), M(px(0.04), base + y - 0.25, pz(0.04), -a), { uv: 1.4, color: 0xcfc8b8 });
    white.add(new THREE.BoxGeometry(0.06, 0.07, 0.36), M(px(0.02), base + y + 0.26, pz(0.02), -a), { uv: 1.4, color: 0xd8d2c4 });
  }

  const meshes: [Batch, THREE.Material][] = [
    // Whitewash that the salt air has had its way with: damp at the foot, runs of grime, rust weeping from the gallery.
    [white, weathered(mats.surface('plaster', 0xe6e1d6, { roughness: 1, normalScale: 0.6 }), 'plaster', { ground: base, amount: 0.75, rustBelow: base + towerH - 0.05 })],
    [metal, mats.plain(0xffffff, 0.5, 0.6)],
    [roofB, mats.plain(0x5d8a7c, 0.5, 0.75)],
    [dark, mats.plain(0xffffff, 0.6)],
    [glow, new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(2.4, 1.9, 1.4) })],
  ];
  for (const [b, m] of meshes) {
    const mesh = b.mesh(m, true, true);
    group.add(mesh);
    pickables.push(mesh);
  }

  // Glazing (reflections only) and the lamp: a Fresnel lens drum with a hot core.
  const glass = new THREE.Mesh(
    new THREE.CylinderGeometry(0.61, 0.61, lrH, 20, 1, true),
    new THREE.MeshStandardMaterial({ color: 0x000000, roughness: 0.05, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, envMapIntensity: 1.6, side: THREE.DoubleSide }),
  );
  glass.position.set(L.x, lr0 + lrH / 2, L.z);
  glass.layers.set(LAYER_FX);
  glass.renderOrder = 6;
  group.add(glass);
  const lampY = lr0 + lrH * 0.48;
  const lensMat = new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0xffe2b0, emissiveIntensity: 6, roughness: 0.2, metalness: 0.2 });
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.6, 16), lensMat);
  lens.position.set(L.x, lampY, L.z);
  group.add(lens);
  for (const y of [-0.16, 0, 0.16]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.018, 4, 20).rotateX(Math.PI / 2), mats.plain(0x8a7040, 0.3, 1));
    ring.position.set(L.x, lampY + y, L.z);
    group.add(ring);
  }
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.9, 0.7).multiplyScalar(40) }));
  core.position.set(L.x, lampY, L.z);
  group.add(core);

  // The rotating optic: two beams (one each way), and a narrow spot that sweeps the harbour and the town.
  const rotor = new THREE.Group();
  rotor.position.set(L.x, lampY, L.z);
  group.add(rotor);
  const beamColor = new THREE.Color(1.0, 0.88, 0.66);
  const coneG = new THREE.ConeGeometry(1.5, BEAM_LEN, 32, 1, true);
  coneG.translate(0, -BEAM_LEN / 2, 0);
  coneG.rotateZ(Math.PI / 2);
  const beamMat = beamMaterial(shared, beamColor, 0.62);
  for (const s of [0, Math.PI]) {
    const beam = new THREE.Mesh(coneG, beamMat);
    beam.rotation.y = s;
    beam.rotation.z = -0.05;
    beam.layers.set(LAYER_FX);
    beam.renderOrder = 8;
    beam.frustumCulled = false;
    rotor.add(beam);
  }
  const spot = new THREE.SpotLight(0xffe6bd, 520, 0, 0.085, 0.55, 2);
  spot.position.set(0, 0, 0);
  spot.target.position.set(10, -0.6, 0);
  spot.castShadow = true;
  spot.shadow.mapSize.set(1024, 1024);
  spot.shadow.camera.near = 0.8;
  spot.shadow.camera.far = 45;
  spot.shadow.bias = -0.0005;
  spot.shadow.radius = 2;
  rotor.add(spot, spot.target);
  lights.add(spot, 0);
  const glare = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.2), glareMaterial(shared));
  glare.position.set(L.x, lampY, L.z);
  glare.layers.set(LAYER_FX);
  glare.renderOrder = 9;
  glare.frustumCulled = false;
  group.add(glare);

  const dir = new THREE.Vector3();
  const toCam = new THREE.Vector3();
  const fx = lights.fx;
  const glareU = (glare.material as THREE.ShaderMaterial).uniforms;
  return {
    group,
    pickables,
    update(t: number) {
      // One turn every 14 seconds.
      const a = -t * ((Math.PI * 2) / 14) + 2.2;
      rotor.rotation.y = a;
      dir.set(Math.cos(a), -0.05, -Math.sin(a)).normalize();
      fx.uBeamPos.value.set(L.x, lampY, L.z);
      fx.uBeamDir.value.copy(dir);
      fx.uBeamCol.value.set(beamColor.r, beamColor.g, beamColor.b).multiplyScalar(0.5);
    },
    aim(camera: THREE.Camera) {
      // Glare when either beam swings toward the lens.
      toCam.copy(camera.position).sub(glare.position).normalize();
      const d = Math.abs(dir.dot(toCam));
      glareU.uGlare.value = 0.15 + Math.pow(d, 40) * 5 + Math.pow(d, 6) * 0.6;
      lensMat.emissiveIntensity = 6 + Math.pow(d, 20) * 30;
    },
  };
}
