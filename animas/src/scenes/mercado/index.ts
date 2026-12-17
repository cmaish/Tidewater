import { Flames, Smoke, THREE, buildEnvironment, buildPlinth, buildSky, createRig, fogSheets, rng, type SceneBuild, type SceneContext, type SkyParams } from '../../common';
import { Flora } from './flora';
import { sunMotes, sunVolume } from './fx';
import { buildHall } from './hall';
import { FLOOR, GROUND, HALL, SPOT, SUN_COLOR, SUN_DIR } from './layout';
import { buildLife } from './life';
import { paintAtlas } from './paint';
import { batches, palette, realize } from './parts';
import { buildPlaza } from './plaza';
import { buildStalls } from './stalls';
import { buildTruck } from './truck';
import { buildClutter } from './clutter';

/** Just after sunrise: lilac overhead, peach along the eastern horizon, a small fierce sun barely clear of it. */
const DAWN: SkyParams = {
  keyDir: SUN_DIR,
  zenith: [0.12, 0.15, 0.36],
  mid: [0.27, 0.29, 0.52],
  horizon: [0.74, 0.58, 0.6],
  below: [0.05, 0.045, 0.05],
  disc: [80, 62, 40],
  discRadius: 0.0105,
  maria: 0,
  glowA: [2.0, 1.15, 0.55],
  glowAk: 26,
  glowB: [0.55, 0.33, 0.2],
  glowBk: 4.5,
  horizonGlow: [1.5, 0.7, 0.32],
  horizonFocus: 2.5,
  stars: 0,
  envBoost: 1.0,
  envGround: [0.22, 0.19, 0.18],
  envBlobs: [],
};

/** Mercado del Alba: the flower market as it opens, the low sun slanting into the iron-and-glass hall. */
export async function build(ctx: SceneContext): Promise<SceneBuild> {
  const { renderer, scene, shared, mats, quality } = ctx;
  scene.environment = buildEnvironment(renderer, DAWN);
  scene.environmentIntensity = 1.0;
  scene.add(buildSky(DAWN));

  // The sun: the one key light, its shadow camera fitted round the block (and the table it throws onto).
  const target = new THREE.Vector3(-1, 3, -1);
  const sun = new THREE.DirectionalLight(SUN_COLOR, 11.0);
  sun.position.copy(target).addScaledVector(SUN_DIR, 45);
  sun.target.position.copy(target);
  sun.castShadow = true;
  const size = quality.ao ? 2048 : 1024;
  sun.shadow.mapSize.set(size, size);
  sun.shadow.bias = -0.0003;
  sun.shadow.normalBias = 0.02;
  {
    const cam = new THREE.PerspectiveCamera();
    cam.position.copy(sun.position);
    cam.lookAt(target);
    cam.updateMatrixWorld();
    const inv = cam.matrixWorldInverse;
    const lo = new THREE.Vector3(Infinity, Infinity, Infinity);
    const hi = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
    for (const x of [-10.8, 10.8]) for (const y of [-4.1, 11.6]) for (const z of [-10.8, 10.8]) {
      const p = new THREE.Vector3(x, y, z).applyMatrix4(inv);
      lo.min(p);
      hi.max(p);
    }
    const sc = sun.shadow.camera;
    sc.left = lo.x - 0.2;
    sc.right = hi.x + 0.2;
    sc.bottom = lo.y - 0.2;
    sc.top = hi.y + 0.2;
    sc.near = Math.max(0.5, -hi.z - 1);
    sc.far = -lo.z + 60;
    sc.updateProjectionMatrix();
  }
  scene.add(sun, sun.target);
  sun.layers.enableAll();
  const rig = createRig(scene, { keyDir: SUN_DIR, keyFx: target.clone().addScaledVector(SUN_DIR, 18), ambientFx: new THREE.Vector3(0.15, 0.18, 0.3) }, sun);

  const pickables: THREE.Object3D[] = [];
  const model = new THREE.Group();
  scene.add(model);

  // --- Everything static ------------------------------------------------------------------------------------------
  const atlas = paintAtlas(rng(1911));
  const B = batches();
  const P = palette(mats, atlas.texture);
  const F = new Flora();
  const hall = buildHall(B, atlas);
  model.add(hall.group);
  const stalls = buildStalls(B, F, atlas);
  model.add(stalls.group);
  const truckRy = 0.1;
  const truck = buildTruck(B, F, atlas, SPOT.truckRear, truckRy);
  const plaza = buildPlaza(B, F, atlas, shared);
  model.add(plaza.group);
  const clutter = buildClutter(B, F, atlas);
  model.add(clutter.group);
  realize(B, P, model, pickables);
  for (const m of F.build()) {
    model.add(m);
    pickables.push(m);
  }

  const plinth = buildPlinth(mats, { title: 'M E R C A D O · D E L · A L B A', sub: 'Mercado de flores · amanecer · escala 1:87', edge: () => GROUND });
  scene.add(plinth.group);
  pickables.push(...plinth.pickables);

  // --- The night's bulbs still on inside; the atole brazier --------------------------------------------------------
  const warm = 0xffb066;
  rig.point('bulbsA', new THREE.Vector3(-1.55, 4.35, -3.3), warm, 3.2, 1, { distance: 9 });
  rig.point('bulbsB', new THREE.Vector3(-6.45, 4.35, -3.6), warm, 3.2, 1, { distance: 9 });
  rig.point('bulbsC', new THREE.Vector3(-4.0, 4.35, -7.1), warm, 3.2, 1, { distance: 9 });
  const flick = (s: number) => (t: number) => 1 + Math.sin(t * 7.1 + s) * 0.06 + Math.sin(t * 13.7 + s * 2) * 0.04;
  rig.point('brazier', plaza.brazier.clone().add(new THREE.Vector3(0, 0.1, 0.25)), 0xff7a30, 0.9, 2, { distance: 3, flicker: flick(1) });
  const flames = new Flames(shared);
  flames.add(plaza.brazier.clone().add(new THREE.Vector3(-0.15, 0.03, 0.2)), 0.35);
  flames.add(plaza.brazier.clone().add(new THREE.Vector3(0.2, 0.03, 0.18)), 0.3);
  model.add(flames.build());

  // --- People, pigeons, a dog -----------------------------------------------------------------------------------
  const life = buildLife({ truckTail: truck.tail, loaderStand: truck.loaderStand, truckRy, perches: plaza.perches });
  model.add(life.group);
  pickables.push(...life.pickables);

  // --- The air: sunlit dust in the hall, haze on the plaza, motes, low mist, steam ----------------------------------
  const sunTint = SUN_COLOR.clone();
  const hallAir = sunVolume(shared, sun, {
    min: new THREE.Vector3(HALL.x0 + 0.16, FLOOR, HALL.z0 + 0.16),
    max: new THREE.Vector3(HALL.x1 - 0.16, 10.0, HALL.z1 + 0.05),
    softLo: new THREE.Vector3(0.0, 0.25, 0.0),
    softHi: new THREE.Vector3(0.0, 0.4, 0.3),
    steps: quality.ao ? 56 : 32,
    density: 1.15,
    color: sunTint.clone().multiplyScalar(2.6),
    hall: true,
    gobo: true,
    lowY: 3.0,
    lowK: 0.4,
  });
  const plazaAir = sunVolume(shared, sun, {
    min: new THREE.Vector3(-10, GROUND, -10),
    max: new THREE.Vector3(10, 4.2, 10),
    softLo: new THREE.Vector3(1.0, 0.0, 1.0),
    softHi: new THREE.Vector3(1.0, 2.4, 1.0),
    exclude: { min: new THREE.Vector3(HALL.x0 + 0.1, -5, HALL.z0 + 0.1), max: new THREE.Vector3(HALL.x1 - 0.1, 20, HALL.z1 - 0.05) },
    steps: quality.ao ? 28 : 18,
    density: 0.016,
    color: sunTint.clone().multiplyScalar(2.6),
    lowY: 1.9,
    lowK: 1.6,
  });
  const motes = sunMotes(shared, sun, {
    count: 700,
    min: new THREE.Vector3(HALL.x0 + 0.3, FLOOR + 0.2, HALL.z0 + 0.3),
    max: new THREE.Vector3(HALL.x1 - 0.3, 7.5, HALL.z1 + 0.6),
    size: 0.045,
    color: new THREE.Color(1.0, 0.78, 0.52).multiplyScalar(4),
  });
  model.add(hallAir.mesh, plazaAir.mesh, motes.mesh);
  const fog = fogSheets(shared, rig.fx, [
    { x: 4.5, y: 1.1, z: 4.5, w: 11, d: 11, density: 0.055 },
    { x: -3.5, y: 1.3, z: 5.5, w: 12, d: 8, density: 0.045 },
    { x: 6.0, y: 1.5, z: -2.5, w: 8, d: 8, density: 0.04 },
  ]);
  model.add(fog);
  const steam = new Smoke(shared, rig.fx, 70, new THREE.Vector3(0.05, 0, 0.03));
  for (const p of plaza.steam) steam.add({ at: p, rate: 2.4, size: 0.1, life: 4.2, alpha: 0.32, color: [2.0, 1.6, 1.2], rise: 0.32, grow: 3.4 });
  model.add(steam.mesh);

  return {
    parts: [
      { update: (t) => rig.update(t) },
      { update: () => (hallAir.update(), plazaAir.update(), motes.update()) },
      { update: (t) => (hall.update(t), clutter.update(t)) },
      plaza,
      life,
      steam,
    ],
    pickables,
    view: { target: new THREE.Vector3(-1.6, 2.2, -1.6), azimuth: 0.42, polar: 1.02, distance: 47 },
    look: {
      exposure: 0.6,
      shadowTint: [0.84, 0.91, 1.17],
      shadowAmount: 0.6,
      highlightTint: [1.1, 1.0, 0.86],
      highlightAmount: 0.5,
      saturation: 1.12,
      bloom: 0.05,
    },
  };
}
