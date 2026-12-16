import * as THREE from 'three';
import {
  Halos,
  LAYER_FX,
  NOISE_GLSL,
  Smoke,
  buildEnvironment,
  buildPlinth,
  createRig,
  fogSheets,
  neonStutter,
  type SceneBuild,
  type SceneContext,
  type SkyParams,
} from '../../common';
import { buildCar } from './car';
import { buildCinema, NEON } from './cinema';
import { buildBlock, buildGround } from './city';
import { buildFolk } from './folk';
import { newKit } from './kit';
import { CINE_MID, LAMP, MARQUEE, STREET_Y, WALK_Y, FACADE_Z } from './layout';
import { SCRIPT, SERIF, awningTexture, glowAtlas, terrazzoTexture } from './paint';
import { buildRain } from './rain';
import { buildWetStreet } from './wet';

/** Overcast: no moon, low cloud lit orange from beneath by the city, a dark zenith. */
const SKY: SkyParams = {
  keyDir: new THREE.Vector3(0.35, 0.8, -0.45).normalize(),
  zenith: [0.003, 0.003, 0.005],
  mid: [0.012, 0.009, 0.011],
  horizon: [0.05, 0.03, 0.022],
  below: [0.008, 0.007, 0.007],
  disc: [0, 0, 0],
  discRadius: 0.04,
  maria: 0,
  glowA: [0, 0, 0],
  glowAk: 9,
  glowB: [0, 0, 0],
  glowBk: 2.5,
  horizonGlow: [0.07, 0.035, 0.014],
  horizonFocus: 0.6,
  stars: 0,
  envBoost: 2.5,
  envGround: [0.22, 0.12, 0.06],
  envBlobs: [
    { color: 0xffc070, intensity: 7, dir: new THREE.Vector3(-0.5, 0.25, -0.8), size: 3 },
    { color: 0xff3a6a, intensity: 5, dir: new THREE.Vector3(-0.2, 0.6, -0.75), size: 2 },
    { color: 0xffb36a, intensity: 4, dir: new THREE.Vector3(0.5, 0.2, 0.85), size: 2.5 },
    { color: 0xffb060, intensity: 3, dir: new THREE.Vector3(0.75, 0.15, -0.6), size: 2.5 },
    { color: 0x6ad8c8, intensity: 2, dir: new THREE.Vector3(0.9, 0.3, -0.2), size: 1.5 },
    { color: 0xff8a40, intensity: 2, dir: new THREE.Vector3(-0.9, 0.1, 0.3), size: 4 },
  ],
};

/** The sky as a dome: the night gradient, and a low deck of rain cloud lit from below by the town's lamps. */
function cloudSky(uTime: { value: number }): THREE.Mesh {
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime,
      uZenith: { value: new THREE.Vector3(...SKY.zenith) },
      uMid: { value: new THREE.Vector3(...SKY.mid) },
      uHorizon: { value: new THREE.Vector3(...SKY.horizon) },
      uBelow: { value: new THREE.Vector3(...SKY.below) },
      uGlow: { value: new THREE.Vector3(0.11, 0.05, 0.022) },
    },
    side: THREE.BackSide,
    depthWrite: true,
    vertexShader: /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww;
  gl_Position.z = gl_Position.w * 0.999999;
}`,
    fragmentShader: /* glsl */ `
uniform float uTime;
uniform vec3 uZenith, uMid, uHorizon, uBelow, uGlow;
varying vec3 vDir;
${NOISE_GLSL}
void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  vec3 c = mix(uHorizon, uMid, smoothstep(0.0, 0.3, h));
  c = mix(c, uZenith, smoothstep(0.3, 0.95, h));
  if (h > -0.02) {
    vec2 p = d.xz / (max(h, 0.0) + 0.12) * 1.3;
    vec2 wind = vec2(uTime * 0.012, uTime * 0.004);
    float n = fbm(p * 0.7 + wind);
    float n2 = fbm(p * 2.3 - wind * 1.7 + n);
    float cl = smoothstep(0.3, 0.72, n * 0.75 + n2 * 0.35);
    float low = exp(-max(h, 0.0) * 3.5);
    vec3 lit = uGlow * (0.25 + 0.75 * low) * (0.55 + 0.7 * n2);
    c = mix(c, lit, cl * 0.9);
    c += uGlow * 0.6 * exp(-max(h, 0.0) * 9.0);
  }
  c = mix(c, uBelow, smoothstep(0.0, -0.22, h));
  gl_FragColor = vec4(c, 1.0);
}`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 48, 24), mat);
  sky.frustumCulled = false;
  sky.renderOrder = -10;
  return sky;
}

/** The marquee's bulbs, all one instanced mesh; each knows its place in its chase. */
function bulbMesh(bulbs: { p: THREE.Vector3; seq: number; group: number }[], uTime: { value: number }): THREE.InstancedMesh {
  const geo = new THREE.SphereGeometry(0.042, 8, 4);
  const seq = new Float32Array(bulbs.length * 2);
  bulbs.forEach((b, i) => seq.set([b.seq, b.group], i * 2));
  geo.setAttribute('aSeq', new THREE.InstancedBufferAttribute(seq, 2));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime },
    vertexShader: /* glsl */ `
attribute vec2 aSeq;
uniform float uTime;
varying float vB;
varying vec3 vN;
varying vec3 vV;
void main() {
  vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
  vV = normalize(cameraPosition - wp.xyz);
  float s = aSeq.x;
  float g = aSeq.y;
  float b;
  if (g < 0.5) {
    // The marquee: a three-step chase running round it, and every twenty seconds a burst of flashing.
    float ph = fract((s - uTime * 5.0) / 3.0);
    b = smoothstep(0.0, 0.1, ph) * (1.0 - smoothstep(0.3, 0.42, ph));
    float cyc = mod(uTime, 20.0);
    if (cyc > 16.5) b = step(0.5, fract(uTime * 2.2));
  } else if (g < 1.5) {
    b = 0.85 + 0.15 * sin(uTime * 2.0 + s * 1.7);
  } else if (g < 2.5) {
    // Up the blade sign.
    float ph = fract((s - uTime * 8.0) / 5.0);
    b = smoothstep(0.0, 0.08, ph) * (1.0 - smoothstep(0.35, 0.5, ph));
  } else {
    b = 0.45 + 0.55 * step(0.5, fract(s * 0.5 + floor(uTime * 1.4) * 0.5));
  }
  vB = b;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`,
    fragmentShader: /* glsl */ `
varying float vB;
varying vec3 vN;
varying vec3 vV;
void main() {
  float f = max(dot(normalize(vN), normalize(vV)), 0.0);
  vec3 on = vec3(10.0, 6.4, 2.8) * (0.45 + 0.75 * f * f);
  vec3 off = vec3(0.22, 0.08, 0.025) + vec3(0.3, 0.26, 0.2) * pow(f, 12.0) * 0.4;
  gl_FragColor = vec4(mix(off, on, vB), 1.0);
}`,
  });
  const m = new THREE.InstancedMesh(geo, mat, bulbs.length);
  const mx = new THREE.Matrix4();
  bulbs.forEach((b, i) => m.setMatrixAt(i, mx.makeTranslation(b.p.x, b.p.y, b.p.z)));
  m.instanceMatrix.needsUpdate = true;
  m.computeBoundingSphere();
  m.frustumCulled = false;
  return m;
}

/** Cine Lucero: rain on the boulevard, and the late show. */
export async function build(ctx: SceneContext): Promise<SceneBuild> {
  const { renderer, scene, shared, mats, quality } = ctx;
  await Promise.all([document.fonts.load(`700 60px ${SCRIPT}`).catch(() => null), document.fonts.load(`600 60px ${SERIF}`).catch(() => null)]);
  const hi = quality.ao;

  scene.environment = buildEnvironment(renderer, SKY);
  scene.environmentIntensity = 0.5;
  scene.add(cloudSky(shared.uTime));

  // --- Light: a dim cool glow from the overcast, and everything else from the street. ---
  const key = new THREE.DirectionalLight(0x8aa0c8, 0.3);
  key.position.copy(SKY.keyDir).multiplyScalar(40);
  key.castShadow = true;
  key.shadow.mapSize.set(hi ? 2048 : 1024, hi ? 2048 : 1024);
  const sc = key.shadow.camera;
  sc.left = -16;
  sc.right = 16;
  sc.top = 16;
  sc.bottom = -16;
  sc.near = 15;
  sc.far = 75;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.03;
  key.shadow.radius = 4;
  scene.add(key, key.target);
  const rig = createRig(scene, { keyDir: SKY.keyDir, keyFx: new THREE.Vector3(0.12, 0.14, 0.2), ambientFx: new THREE.Vector3(0.05, 0.04, 0.045) }, key);
  rig.add(key, 0);
  const hemi = new THREE.HemisphereLight(0x2a3450, 0x1c120a, 0.42);
  scene.add(hemi);
  rig.add(hemi, 0);

  const soffit = new THREE.SpotLight(0xffc98a, 60, 0, 1.2, 0.6, 2);
  soffit.position.copy(LAMP.soffit);
  soffit.target.position.set(LAMP.soffit.x, WALK_Y, LAMP.soffit.z + 0.3);
  soffit.castShadow = true;
  soffit.shadow.mapSize.set(1024, 1024);
  soffit.shadow.bias = -0.0008;
  soffit.shadow.normalBias = 0.02;
  soffit.shadow.radius = 3;
  soffit.shadow.camera.near = 0.3;
  soffit.shadow.camera.far = 10;
  scene.add(soffit, soffit.target);
  rig.add(soffit, 0.55);
  const flood = new THREE.SpotLight(0xffd2a0, 70, 0, 0.42, 0.75, 2);
  flood.position.set(CINE_MID, MARQUEE.y1 + 0.35, MARQUEE.z1 + 0.6);
  flood.target.position.set(CINE_MID, WALK_Y + 9.2, FACADE_Z);
  scene.add(flood, flood.target);
  rig.add(flood, 0);
  rig.point('marquee', LAMP.marquee, 0xffc070, 26, 1.4);
  rig.point('blade', LAMP.blade, 0xff3a6a, 14, 1.1, { flicker: neonStutter(7) });
  rig.point('cafe', LAMP.cafe, 0xffb060, 9, 1.0);
  // The west lamp throws the long shadows across the front pavement: a spot aimed down, so one map, not six.
  const west = new THREE.SpotLight(0xffb36a, 10, 0, 1.3, 0.55, 2);
  west.name = 'west';
  west.position.copy(LAMP.west);
  west.target.position.set(LAMP.west.x, WALK_Y, LAMP.west.z);
  west.castShadow = true;
  west.shadow.mapSize.set(hi ? 1024 : 512, hi ? 1024 : 512);
  west.shadow.bias = -0.001;
  west.shadow.normalBias = 0.02;
  west.shadow.radius = 4;
  west.shadow.camera.near = 0.3;
  west.shadow.camera.far = 12;
  scene.add(west, west.target);
  rig.add(west, 1.0);
  rig.point('east', LAMP.east, 0xffb36a, 10, 1.0);
  rig.point('corner', LAMP.corner, 0xc8e0ff, 9, 1.0);
  // Effects-only light: the neon cup and the booth's lamp glow in the wet air but light nothing.
  const cupFx = new THREE.PointLight(0x40ffd0, 3);
  cupFx.position.copy(LAMP.cup);
  rig.add(cupFx, 1.2);

  // --- The town. ---
  const kit = newKit();
  const cinema = buildCinema(kit);
  const ground = buildGround(kit);
  const block = buildBlock(kit);
  const car = buildCar(kit, shared);
  for (const l of car.lights) scene.add(l, l.target);
  const boothFx = new THREE.PointLight(0xffc080, 2.5);
  boothFx.position.copy(cinema.boothLamp);
  rig.add(boothFx, 1.0);

  const atlasTex = glowAtlas();
  const group = new THREE.Group();
  const pickables: THREE.Object3D[] = [];
  const add = (m: THREE.Mesh, pick = true) => {
    group.add(m);
    if (pick) pickables.push(m);
    return m;
  };
  const surf = (kind: 'gravel' | 'setts' | 'flags' | 'plaster' | 'ashlar', o: Parameters<typeof mats.surface>[2] = {}) => mats.surface(kind, 0xffffff, o);
  add(ground.asphalt.mesh(mats.surface('gravel', 0x2e2d2c, { normalScale: 0.6, roughness: 0.75 }), false, true));
  add(ground.setts.mesh(mats.surface('setts', 0x5e5852, { roughness: 0.85 }), false, true));
  add(ground.flags.mesh(mats.surface('flags', 0x7a766e, { roughness: 0.8 }), false, true));
  add(kit.plaster.mesh(surf('plaster', { roughness: 0.92 })));
  add(kit.stone.mesh(surf('ashlar', { roughness: 0.7 })));
  add(kit.chrome.mesh(mats.plain(0xe8e8e8, 0.16, 1.0)));
  add(kit.iron.mesh(mats.iron));
  add(kit.paint.mesh(mats.plain(0xffffff, 0.55)));
  add(kit.lacquer.mesh(mats.plain(0xffffff, 0.12, 0, { envMapIntensity: 1.6 })));
  add(kit.atlas.mesh(new THREE.MeshBasicMaterial({ map: atlasTex, vertexColors: true }), false, false));
  add(kit.neon.mesh(new THREE.MeshBasicMaterial({ vertexColors: true }), false, false), false);
  const bladeMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  add(kit.blade.mesh(bladeMat, false, false), false);
  const tvMat = new THREE.MeshBasicMaterial({ map: atlasTex, vertexColors: true });
  add(block.tv.mesh(tvMat, false, false), false);
  const carMat = new THREE.MeshPhysicalMaterial({ color: 0x123c3a, metalness: 0.35, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.05, vertexColors: true, envMapIntensity: 1.3 });
  const carMesh = add(new THREE.Mesh(car.paint, carMat));
  carMesh.castShadow = carMesh.receiveShadow = true;
  const awnTex = awningTexture();
  const awning = add(new THREE.Mesh(block.awning, new THREE.MeshStandardMaterial({ map: awnTex, roughness: 0.6, side: THREE.DoubleSide, vertexColors: true })));
  awning.castShadow = awning.receiveShadow = true;
  const [tx0, tz0, tx1, tz1] = cinema.terrazzo;
  const terrazzo = add(
    new THREE.Mesh(
      new THREE.PlaneGeometry(tx1 - tx0, tz1 - tz0).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ map: terrazzoTexture(tx1 - tx0, tz1 - tz0), roughness: 0.22, metalness: 0, envMapIntensity: 1.2 }),
    ),
  );
  terrazzo.position.set((tx0 + tx1) / 2, WALK_Y + 0.006, (tz0 + tz1) / 2);
  terrazzo.receiveShadow = true;
  const glass = new THREE.Mesh(
    kit.glass.geometry(),
    new THREE.MeshStandardMaterial({ color: 0x000000, roughness: 0.05, metalness: 0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, envMapIntensity: 2.4, side: THREE.DoubleSide }),
  );
  glass.layers.set(LAYER_FX);
  glass.renderOrder = 2;
  group.add(glass);
  const bulbs = bulbMesh(kit.bulbs, shared.uTime);
  group.add(bulbs);
  scene.add(group);

  // --- Wet street, rain, steam, mist, halos. ---
  const wet = buildWetStreet(shared, rig.fx);
  scene.add(wet);
  scene.add(car.beams);
  const rain = buildRain(shared, rig.fx, car.head, hi ? 5200 : 2600, [...cinema.drips, ...block.drips]);
  scene.add(rain.group);
  const smoke = new Smoke(shared, rig.fx, 110, new THREE.Vector3(0.22, 0, 0.08));
  smoke.add({ at: ground.manhole.clone().add(new THREE.Vector3(0, 0.05, 0)), rate: 3.2, size: 0.32, life: 6.5, alpha: 0.2, rise: 0.3, grow: 4.2, color: [1.0, 0.95, 0.9] });
  smoke.add({ at: car.exhaust, rate: 2.2, size: 0.1, life: 2.6, alpha: 0.12, rise: 0.06, grow: 5, color: [0.85, 0.85, 0.9] });
  smoke.add({ at: new THREE.Vector3(2.4, WALK_Y + 12.4, -9.2), rate: 0.8, size: 0.3, life: 6, alpha: 0.12, rise: 0.25, color: [0.8, 0.78, 0.8] });
  scene.add(smoke.mesh);
  scene.add(
    fogSheets(shared, rig.fx, [
      { x: 0, y: STREET_Y + 0.5, z: 3.8, w: 20, d: 7.2, density: 0.05 },
      { x: 0, y: STREET_Y + 2.6, z: 1.5, w: 20, d: 14, density: 0.035 },
    ]),
  );
  const halos = new Halos(shared, 32);
  const warm: [number, number, number] = [1.0, 0.72, 0.42];
  for (const p of [LAMP.west, LAMP.east]) halos.add(p.clone(), warm, 0.35, 1.7);
  halos.add(LAMP.corner.clone(), [0.75, 0.88, 1.0], 0.3, 1.6);
  for (const x of [-7.2, -5.3, -2.9, -1.0]) halos.add(new THREE.Vector3(x, (MARQUEE.y0 + MARQUEE.y1) / 2, MARQUEE.z1 + 0.25), [1.0, 0.78, 0.5], 0.22, 2.4);
  const bladeLevel = () => rig.level.blade ?? 1;
  for (const y of [7.6, 9.6, 11.6]) halos.add(new THREE.Vector3(CINE_MID, y, -2.6), [1.0, 0.25, 0.45], 0.28, 2.2, bladeLevel);
  halos.add(new THREE.Vector3(CINE_MID, WALK_Y + 12.22, -2.65), [1.0, 0.8, 0.45], 0.4, 1.3);
  halos.add(LAMP.cup.clone(), [0.3, 1.0, 0.85], 0.28, 1.2);
  for (const x of [2.95, 4.9]) halos.add(new THREE.Vector3(x, WALK_Y + 1.6, FACADE_Z + 0.35), [1.0, 0.7, 0.4], 0.12, 2.2);
  for (const h of car.head.uHeadPos.value) halos.add(h.clone().add(new THREE.Vector3(-0.05, 0, 0)), [1.0, 0.95, 0.85], 0.55, 0.9);
  halos.add(cinema.boothLamp.clone(), [1.0, 0.8, 0.5], 0.3, 0.6);
  scene.add(halos.mesh);

  // --- Townsfolk. ---
  const folk = buildFolk(atlasTex);
  scene.add(folk.group);
  pickables.push(...folk.pickables);

  // --- The plinth. ---
  const plinth = buildPlinth(mats, { title: 'C I N E · L U C E R O', sub: 'Función de medianoche · lluvia · escala 1:87', edge: () => STREET_Y - 0.28 });
  scene.add(plinth.group);
  pickables.push(...plinth.pickables);

  const bladeBase = NEON.red.clone();
  void bladeBase;
  const size = new THREE.Vector2();
  return {
    parts: [
      { update: (t) => rig.update(t) },
      {
        update: (t, dt) => {
          const b = rig.level.blade ?? 1;
          bladeMat.color.setScalar(b < 0.3 ? 0.06 : b);
          const tv = 0.6 + 0.4 * Math.sin(t * 11) * Math.sin(t * 3.7 + 1) + (Math.sin(t * 0.9) > 0.8 ? 0.4 : 0);
          tvMat.color.setRGB(tv * 0.9, tv, tv * 1.15);
          renderer.getDrawingBufferSize(size);
          rain.update(ctx.camera, size.y);
          halos.update(t);
          smoke.update(t, dt);
        },
      },
      folk,
    ],
    pickables,
    view: { target: new THREE.Vector3(-2.3, 4.6, 0.2), azimuth: 0.32, polar: 1.17, distance: 44, minPolar: 0.45, maxPolar: 1.42, minDistance: 16, maxDistance: 72 },
    look: {
      exposure: 1.45,
      bloom: 0.075,
      vignette: 0.38,
      grain: 0.04,
      shadowTint: [0.8, 0.93, 1.18],
      shadowAmount: 0.6,
      highlightTint: [1.08, 1.0, 0.88],
      highlightAmount: 0.45,
      saturation: 1.12,
    },
    reflectionY: STREET_Y,
    hideInReflection: [wet],
  };
}
