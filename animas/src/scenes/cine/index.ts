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
import { buildCafe, buildSteamGlass } from './cafe';
import { buildCar } from './car';
import { buildCinema, NEON } from './cinema';
import { buildBlock, buildGround } from './city';
import { buildFolk } from './folk';
import { newKit } from './kit';
import { CINE_MID, CINE_X0, CINE_X1, CORNER_X, LAMP, MARQUEE, STREET_Y, WALK_Y, FACADE_Z } from './layout';
import { SCRIPT, SERIF, awningTexture, brickTextures, glowAtlas, grimeTexture, terrazzoTexture } from './paint';
import { buildRain } from './rain';
import { buildRoofs } from './roof';
import { roomsMaterial } from './rooms';
import { buildStreet, lightPools } from './street';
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

/** How bright a marquee bulb is now: each group runs its own chase. */
const CHASE_GLSL = /* glsl */ `
float chase(vec2 sq, float uTime) {
  float s = sq.x;
  float g = sq.y;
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
  // A filament warms up and cools down rather than snapping: soften toward a dim glow.
  return 0.04 + 0.96 * b;
}`;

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
${CHASE_GLSL}
void main() {
  vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vN = mat3(modelMatrix) * mat3(instanceMatrix) * normal;
  vV = cameraPosition - wp.xyz;
  vB = chase(aSeq, uTime);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`,
    fragmentShader: /* glsl */ `
varying float vB;
varying vec3 vN;
varying vec3 vV;
void main() {
  vec3 n = vN / max(length(vN), 1e-4);
  vec3 v = vV / max(length(vV), 1e-4);
  float f = max(dot(n, v), 0.0);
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

/** A soft glow round each bulb in the wet air, following its chase: the bulbs read as lights, not beads. */
function bulbGlow(bulbs: { p: THREE.Vector3; seq: number; group: number }[], uTime: { value: number }): THREE.Mesh {
  const g = new THREE.InstancedBufferGeometry();
  const quad = new THREE.PlaneGeometry(1, 1);
  g.index = quad.index;
  g.setAttribute('position', quad.attributes.position);
  g.setAttribute('uv', quad.attributes.uv);
  const a = new Float32Array(bulbs.length * 4);
  const b = new Float32Array(bulbs.length * 2);
  bulbs.forEach((bl, i) => {
    a.set([bl.p.x, bl.p.y, bl.p.z, bl.group === 1 ? 0.16 : 0.22], i * 4);
    b.set([bl.seq, bl.group], i * 2);
  });
  g.setAttribute('aPos', new THREE.InstancedBufferAttribute(a, 4));
  g.setAttribute('aSeq', new THREE.InstancedBufferAttribute(b, 2));
  g.instanceCount = bulbs.length;
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
attribute vec4 aPos;
attribute vec2 aSeq;
uniform float uTime;
varying vec2 vUv;
varying float vB;
${CHASE_GLSL}
void main() {
  vB = chase(aSeq, uTime);
  vUv = uv - 0.5;
  vec4 vp = viewMatrix * vec4(aPos.xyz, 1.0);
  vp.xy += position.xy * aPos.w;
  // Nudge toward the eye so the glow isn't cut by the bulb's own housing.
  vp.z += 0.08;
  gl_Position = projectionMatrix * vp;
}`,
    fragmentShader: /* glsl */ `
varying vec2 vUv;
varying float vB;
void main() {
  float r = length(vUv) * 2.0;
  float k = exp(-r * r * 9.0) * 0.8 + exp(-r * 4.0) * 0.12 * (1.0 - r);
  gl_FragColor = vec4(vec3(1.0, 0.68, 0.34) * max(k, 0.0) * vB * 1.4, 1.0);
}`,
  });
  const m = new THREE.Mesh(g, mat);
  m.layers.set(LAYER_FX);
  m.renderOrder = 7;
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
  // The café's light is inside its room now: it spills out through the steamed windows onto the pavement. The
  // effects see it out in front, where the rain and mist are.
  const cafe = new THREE.PointLight(0xffb060, 7, 9, 2);
  cafe.position.copy(LAMP.cafe);
  scene.add(cafe);
  rig.add(cafe, 1.0, undefined, new THREE.Vector3(0, -0.2, 2.3));
  rig.point('kiosk', LAMP.kiosk, 0xffc27a, 6, 0.9, { distance: 7 });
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
  // Effects-only: the telephone box's bulb glows in the rain round it.
  const phoneFx = new THREE.PointLight(0xfff0d0, 2.2);
  phoneFx.position.copy(LAMP.phone);
  rig.add(phoneFx, 1.0);
  const inside = buildCafe(kit);
  const street = buildStreet(kit);
  const roofs = buildRoofs(kit);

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
  add(kit.print.mesh(new THREE.MeshStandardMaterial({ map: atlasTex, vertexColors: true, roughness: 0.62, side: THREE.DoubleSide }), false, true));
  const bt = brickTextures();
  add(kit.brick.mesh(new THREE.MeshStandardMaterial({ map: bt.map, bumpMap: bt.bump, bumpScale: 2.2, roughnessMap: bt.rough, roughness: 0.95, vertexColors: true, envMapIntensity: 0.8 })));
  const grime = kit.grime.mesh(
    new THREE.MeshStandardMaterial({ color: 0x120c08, alphaMap: grimeTexture(), transparent: true, depthWrite: false, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    false,
    true,
  );
  grime.renderOrder = 1;
  add(grime, false);
  // Indoors and small detail: no shadows cast, and left out of the street's mirror.
  const unmirrored: THREE.Object3D[] = [];
  const inner = add(kit.inner.mesh(mats.plain(0xffffff, 0.45, 0, { envMapIntensity: 1.2 }), false, true));
  const innerMetal = add(kit.innerMetal.mesh(mats.plain(0xffffff, 0.22, 1.0), false, true));
  const fine = add(kit.fine.mesh(mats.plain(0xffffff, 0.7), false, true));
  unmirrored.push(inner, innerMetal, fine);
  const roomsMat = roomsMaterial(shared.uTime, new THREE.Vector2(0.82, 1.45));
  add(kit.rooms.mesh(roomsMat, false, false), false);
  const bladeMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  add(kit.blade.mesh(bladeMat, false, false), false);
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
  group.add(bulbGlow(kit.bulbs, shared.uTime));
  scene.add(group);
  scene.add(buildSteamGlass(shared, block.panes));
  scene.add(
    lightPools(shared, [
      { p: new THREE.Vector3(LAMP.phone.x, WALK_Y, LAMP.phone.z), r: 1.7, color: [0.16, 0.15, 0.12] },
      { p: new THREE.Vector3(LAMP.door.x + 0.15, WALK_Y, LAMP.door.z), r: 1.5, color: [0.2, 0.15, 0.08] },
      { p: new THREE.Vector3(LAMP.door.x + 0.7, STREET_Y, LAMP.door.z), r: 1.2, color: [0.1, 0.075, 0.04] },
    ]),
  );

  // --- Wet street, rain, steam, mist, halos. ---
  const wet = buildWetStreet(shared, rig.fx);
  scene.add(wet);
  scene.add(car.beams);
  const ROOF = WALK_Y + 7.6;
  const overflow = [
    // The cinema's gutters brim over at the wings, and the corner block's spills down its corner.
    { a: new THREE.Vector3(CINE_X0 + 0.3, ROOF, FACADE_Z + 0.14), b: new THREE.Vector3(MARQUEE.x0 - 0.2, ROOF, FACADE_Z + 0.14), n: 10, floor: WALK_Y, period: [1.35, 2.2] as [number, number] },
    { a: new THREE.Vector3(MARQUEE.x1 + 0.2, ROOF, FACADE_Z + 0.14), b: new THREE.Vector3(CINE_X1 - 0.2, ROOF, FACADE_Z + 0.14), n: 10, floor: WALK_Y, period: [1.35, 2.2] as [number, number] },
    { a: new THREE.Vector3(CORNER_X + 0.12, WALK_Y + 10.8, FACADE_Z + 0.12), b: new THREE.Vector3(CORNER_X + 0.12, WALK_Y + 10.8, FACADE_Z + 0.12), n: 26, floor: WALK_Y, period: [1.6, 2.0] as [number, number] },
  ];
  const rain = buildRain(shared, rig.fx, car.head, hi ? 5200 : 2600, [...cinema.drips, ...block.drips, ...street.drips, ...overflow]);
  scene.add(rain.group);
  const smoke = new Smoke(shared, rig.fx, 170, new THREE.Vector3(0.22, 0, 0.08));
  for (const c of inside.cups) smoke.add({ at: c, rate: 1.4, size: 0.035, life: 2.4, alpha: 0.16, rise: 0.14, grow: 3.4, color: [1.0, 0.95, 0.9] });
  smoke.add({ at: ground.manhole.clone().add(new THREE.Vector3(0, 0.05, 0)), rate: 3.2, size: 0.32, life: 6.5, alpha: 0.2, rise: 0.3, grow: 4.2, color: [1.0, 0.95, 0.9] });
  smoke.add({ at: car.exhaust, rate: 2.2, size: 0.1, life: 2.6, alpha: 0.12, rise: 0.06, grow: 5, color: [0.85, 0.85, 0.9] });
  smoke.add({ at: roofs.smoke, rate: 0.8, size: 0.3, life: 6, alpha: 0.12, rise: 0.25, color: [0.8, 0.78, 0.8] });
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
  for (const x of [2.95, 4.9]) halos.add(new THREE.Vector3(x, WALK_Y + 1.6, FACADE_Z + 0.35), [1.0, 0.7, 0.4], 0.1, 2.0);
  halos.add(LAMP.kiosk.clone(), [1.0, 0.78, 0.5], 0.22, 0.9);
  halos.add(LAMP.phone.clone().add(new THREE.Vector3(0, -0.08, 0)), [1.0, 0.95, 0.85], 0.16, 1.1);
  halos.add(LAMP.door.clone(), [1.0, 0.8, 0.5], 0.2, 0.9);
  for (const h of car.head.uHeadPos.value) halos.add(h.clone().add(new THREE.Vector3(-0.05, 0, 0)), [1.0, 0.95, 0.85], 0.55, 0.9);
  halos.add(cinema.boothLamp.clone(), [1.0, 0.8, 0.5], 0.3, 0.6);
  scene.add(halos.mesh);

  // --- Townsfolk. ---
  const folk = buildFolk(atlasTex, { cafe: inside, street });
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
          renderer.getDrawingBufferSize(size);
          rain.update(ctx.camera, size.y);
          halos.update(t);
          smoke.update(t, dt);
        },
      },
      folk,
    ],
    pickables,
    view: { target: new THREE.Vector3(-2.1, 4.0, 1.2), azimuth: 0.32, polar: 1.12, distance: 47.5, minPolar: 0.45, maxPolar: 1.42, minDistance: 16, maxDistance: 72 },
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
    hideInReflection: [wet, ...unmirrored, ...folk.indoor],
  };
}
