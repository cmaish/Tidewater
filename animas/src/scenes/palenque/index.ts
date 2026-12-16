import { Flames, Halos, THREE, buildEnvironment, buildPlinth, buildSky, createRig, type SceneBuild, type SceneContext, type SkyParams } from '../../common';
import { buildAir } from './air';
import { makeDog, makeDonkey, makeHen } from './animals';
import { EAVE, HEARTH, LANTERN, RIDGE, STILLS, buildDistillery } from './distillery';
import { buildKit, makeKit } from './kit';
import { buildPeople } from './people';
import { CACTI, buildAgaves, buildCacti, buildGrass, buildMesquite, buildPebbles, buildSeedGrass, buildWall } from './plants';
import { buildProps } from './props';
import { buildBirds, makeCat } from './life';
import { FLOOR, SITE, buildTerrain, h } from './terrain';
import { MILL, buildYard } from './yard';

/**
 * Palenque de la Loma: a small mezcal distillery on a hillside of red earth and agave terraces, as the sun goes
 * down. The oven smokes, the stills drip, the donkey turns the stone wheel, and the low sun rakes long shadows
 * across the yard and lights the smoke gold.
 */

// The sun: a hand's breadth above the western hills, a little south of west (late autumn).
const SUN = new THREE.Vector3(-0.98, 0.172, 0.12).normalize();

const SKY: SkyParams = {
  keyDir: SUN,
  zenith: [0.07, 0.08, 0.22],
  mid: [0.32, 0.2, 0.34],
  horizon: [1.15, 0.5, 0.2],
  below: [0.13, 0.085, 0.1],
  disc: [70, 30, 8],
  discRadius: 0.022,
  maria: 0,
  glowA: [2.2, 0.85, 0.25],
  glowAk: 14,
  glowB: [0.42, 0.2, 0.1],
  glowBk: 2.6,
  horizonGlow: [1.3, 0.5, 0.18],
  horizonFocus: 2.4,
  stars: 0,
  envBoost: 1.1,
  envGround: [0.22, 0.11, 0.06],
  envBlobs: [{ color: 0xff8a48, intensity: 10, dir: SUN.clone(), size: 4 }],
};

export async function build(ctx: SceneContext): Promise<SceneBuild> {
  const { renderer, scene, shared, mats, quality } = ctx;
  await document.fonts.load('600 60px "Cormorant Garamond"').catch(() => null);
  scene.environment = buildEnvironment(renderer, SKY);
  scene.environmentIntensity = 0.5;
  scene.add(buildSky(SKY));

  // --- Light: the low orange sun (the only shadowed key), the lavender sky, the warm bounce off the red earth,
  // and a faint cool afterglow from the east.
  const sun = new THREE.DirectionalLight(new THREE.Color(1.0, 0.58, 0.3), 9.5);
  const target = new THREE.Vector3(0.5, 1.6, 0);
  sun.position.copy(target).addScaledVector(SUN, 45);
  sun.target.position.copy(target);
  sun.castShadow = true;
  const sm = quality.ao ? 2048 : 1024;
  sun.shadow.mapSize.set(sm, sm);
  const sc = sun.shadow.camera;
  sc.left = -12.6;
  sc.right = 12.6;
  sc.top = 6.8;
  sc.bottom = -2.8;
  sc.near = 30;
  sc.far = 62;
  sc.updateProjectionMatrix();
  sun.shadow.bias = -0.0016;
  sun.shadow.normalBias = 0.05;
  sun.shadow.radius = 2;
  scene.add(sun, sun.target);
  const rig = createRig(scene, { keyDir: SUN, keyFx: new THREE.Vector3(1.5, 0.78, 0.36), ambientFx: new THREE.Vector3(0.075, 0.062, 0.1) }, sun);
  scene.add(new THREE.HemisphereLight(0x7c84c8, 0x8a5038, 0.55));
  const east = new THREE.DirectionalLight(0x9aa2e0, 0.28);
  east.position.set(30, 14, 8);
  scene.add(east);

  const pickables: THREE.Object3D[] = [];
  const kit = makeKit();
  const flames = new Flames(shared);

  // --- The ground, the works, the plants.
  const terrain = buildTerrain(mats);
  scene.add(terrain);
  pickables.push(terrain);

  const distillery = buildDistillery(kit, rig, flames);
  scene.add(distillery.group, ...distillery.lights);
  pickables.push(...distillery.pickables);

  const props = buildProps(kit, rig, flames);
  scene.add(props.group);
  pickables.push(...props.pickables);

  const yard = buildYard(kit, mats, rig, props.pinas);
  scene.add(yard.group);
  pickables.push(...yard.pickables);

  buildWall(kit.stone);
  const agaves = buildAgaves();
  scene.add(agaves);
  pickables.push(...agaves.children);
  const cacti = buildCacti();
  scene.add(cacti);
  pickables.push(cacti);
  const leaves = buildMesquite(kit.wood);
  scene.add(leaves);
  pickables.push(leaves);
  const grass = buildGrass();
  scene.add(grass);
  scene.add(buildSeedGrass());
  scene.add(buildPebbles());

  // --- Everyone, and the animals.
  const people = buildPeople(props.cart);
  scene.add(people.folk.group);
  pickables.push(...people.folk.pickables);

  const animalMat = mats.plain(0xffffff, 0.82);
  const donkey = makeDonkey(animalMat);
  donkey.root.scale.setScalar(1.04);
  scene.add(donkey.root);
  pickables.push(donkey.root);
  const dog = makeDog(animalMat);
  dog.root.position.set(-0.15, h(-0.15, -2.4), -2.4);
  dog.root.rotation.y = 0.95;
  scene.add(dog.root);
  // the cat asleep on the barrel by the shed's east end
  const cat = makeCat(animalMat);
  cat.root.position.set(5.75, FLOOR + 0.785, -4.05);
  cat.root.rotation.y = 2.2;
  scene.add(cat.root);
  const birds = buildBirds();
  scene.add(birds.mesh);
  const S = SITE.shed;
  const avoid = (x: number, z: number) =>
    Math.hypot(x - SITE.pit.x, z - SITE.pit.z) < 2.15 ||
    Math.hypot(x - SITE.mill.x, z - SITE.mill.z) < 3.4 ||
    Math.hypot(x - SITE.cart.x, (z - SITE.cart.z) * 0.7) < 1.7 ||
    Math.hypot(x + 2.85, z - 2.05) < 1.0 ||
    Math.hypot(x - 3.25, z + 2.3) < 0.85 ||
    Math.hypot(x - 0.55, z + 0.95) < 0.85 ||
    Math.hypot(x + 2.25, z + 0.35) < 0.8 ||
    Math.hypot(x - SITE.heap.x, z - SITE.heap.z) < 1.45 ||
    (x > S.x0 - 0.2 && x < S.x1 + 0.2 && z > S.z0 - 0.2 && z < S.z1 + 0.2) ||
    Math.abs(x) > 9.4 ||
    Math.abs(z) > 8.7;
  const hens = [
    [2.4, -0.9, 0x8a3a1a],
    [1.2, -1.9, 0xe8e2d4],
    [0.9, 4.6, 0x22201e],
    [3.6, 6.9, 0xc8945a],
    [-1.9, 1.0, 0x9a948a],
    [4.6, 4.2, 0x5a2a18],
    [2.3, 7.6, 0xe8e2d4],
  ].map(([x, z, c], i) => {
    const hen = makeHen(animalMat, c, new THREE.Vector3(x, 0, z), h, 31 + i * 17, avoid);
    scene.add(hen.root);
    return hen;
  });

  // --- The kit's batches, the flames.
  const built = buildKit(kit, mats);
  terrain.castShadow = false;
  for (const m of built.meshes) {
    scene.add(m);
    pickables.push(m);
  }
  scene.add(flames.build());

  // --- The air: haze, smoke, motes.
  const air = buildAir(shared, rig.fx, { box: new THREE.Vector4(S.x0 - 0.8, S.x1 + 0.8, S.z0 - 0.6, S.z1 + 0.6), y: new THREE.Vector2(EAVE, RIDGE) });
  scene.add(air.group);
  const smoke = air.smoke;
  yard.vents.forEach((v, i) =>
    smoke.add(
      i === 0
        ? { at: v, rate: 2.8, size: 0.42, life: 13, alpha: 0.55, color: [0.95, 0.92, 0.92], rise: 0.38, grow: 3.8 }
        : { at: v, rate: 0.5, size: 0.16, life: 6, alpha: 0.32, color: [0.9, 0.88, 0.9], rise: 0.22, grow: 3.8 },
    ),
  );
  for (const s of distillery.smokes) {
    if (s.kind === 'mouth') smoke.add({ at: s.at, rate: 0.55, size: 0.13, life: 3.8, alpha: 0.28, color: [0.85, 0.85, 0.9], rise: 0.32 });
    else if (s.kind === 'pot') smoke.add({ at: s.at, rate: 0.4, size: 0.1, life: 3.0, alpha: 0.22, color: [1, 1, 1], rise: 0.3 });
    else smoke.add({ at: s.at, rate: 0.5, size: 0.3, life: 9, alpha: 0.2, color: [0.92, 0.9, 0.92], rise: 0.25 });
  }
  smoke.add({ at: people.dust, rate: 160, size: 0.09, life: 1.6, alpha: 0.4, color: [1.15, 0.95, 0.75], rise: 0.12, grow: 4 });
  // the fires have been going for hours: start with the air already full of smoke
  for (let i = 0; i < 240; i++) smoke.update(i * 0.05, 0.05);

  // Glows in the smoky air round the fires and the lantern.
  const halos = new Halos(shared, 8);
  const fireFl = (s: number) => (t: number) => 0.8 + 0.12 * Math.sin(t * 7.3 + s) + 0.08 * Math.sin(t * 13.1 + s * 2);
  STILLS.forEach((s, i) => halos.add(new THREE.Vector3(s.x, FLOOR + 0.25, HEARTH.z1 + 0.25), [1.0, 0.45, 0.15], 0.3, 1.1, fireFl(i * 3)));
  halos.add(LANTERN.clone(), [1.0, 0.62, 0.3], 0.35, 1.0, (t) => 0.95 + 0.04 * Math.sin(t * 11));
  props.lanterns.forEach((p, i) => halos.add(p.clone(), [1.0, 0.62, 0.3], 0.3, 0.9, (t) => 0.94 + 0.04 * Math.sin(t * (10 + i * 1.7))));
  halos.add(yard.vents[0].clone().add(new THREE.Vector3(0, 0.15, 0)), [1.0, 0.4, 0.12], 0.22, 1.5, fireFl(7));
  scene.add(halos.mesh);

  // --- The plinth.
  const plinth = buildPlinth(mats, {
    title: 'P A L E N Q U E · D E · L A · L O M A',
    sub: 'Mezcal artesanal · atardecer · escala 1:87',
    edge: (x, z) => h(x, z),
    strataTint: 0xc8866a,
  });
  scene.add(plinth.group);
  pickables.push(...plinth.pickables);

  void CACTI;
  void FLOOR;
  return {
    parts: [
      { update: (t) => rig.update(t) },
      {
        update: (t) => {
          built.glow.userData.level.value = 0.85 + 0.1 * Math.sin(t * 3.1) + 0.05 * Math.sin(t * 7.7);
        },
      },
      distillery,
      props,
      {
        update: (t, dt) => {
          yard.update(t, dt);
          const th = yard.theta.value;
          const a = th - 0.02;
          const x = SITE.mill.x + Math.cos(a) * MILL.path;
          const z = SITE.mill.z + Math.sin(a) * MILL.path;
          donkey.root.position.set(x, h(x, z), z);
          donkey.root.rotation.y = -a;
          donkey.step(dt, 0.15 * MILL.path);
          people.update(t, dt, th);
          dog.update(t, dt);
          cat.update(t, dt);
          birds.update(t, dt);
          for (const hen of hens) hen.update(t, dt);
        },
      },
      air,
      halos,
    ],
    pickables,
    view: { target: new THREE.Vector3(2.2, 2.1, 0.0), azimuth: 0.5, polar: 0.92, distance: 46, maxPolar: 1.42 },
    look: {
      exposure: 0.95,
      bloom: 0.075,
      vignette: 0.32,
      shadowTint: [0.84, 0.9, 1.16],
      shadowAmount: 0.5,
      highlightTint: [1.1, 0.98, 0.84],
      highlightAmount: 0.45,
      saturation: 1.1,
    },
  };
}
