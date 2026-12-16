import {
  THREE,
  B,
  Flames,
  Halos,
  buildEnvironment,
  buildPlinth,
  buildSky,
  createRig,
  fogSheets,
  sitThighs,
  townsfolk,
  type SceneBuild,
  type SceneContext,
  type SkyParams,
  type WaterRegion,
} from '../../common';
import { buildBanks } from './banks';
import { buildBoats } from './boats';
import { buildBridge } from './bridge';
import { buildFloaters } from './floaters';
import { buildHouse } from './house';
import { BRIDGE_X, HALF, LAYER_BRIDGE, LAYER_LANDING, WY, WZ0, WZ1, bed, edgeS, ground, nearLamp } from './layout';
import { NAME_FONT } from './paint';
import { buildCanalWater } from './water';

/**
 * Canal de las Flores: painted pleasure boats on a garden canal at the blue hour. The sun is just down behind the
 * willows in the west, the sky still rose and amber there, and the lanterns are being lit along the water.
 */
export async function build(ctx: SceneContext): Promise<SceneBuild> {
  const { renderer, scene, shared, mats, quality } = ctx;
  await document.fonts.load(NAME_FONT).catch(() => null);

  // --- Sky and light: afterglow low in the west, a deepening blue overhead, the first stars. -----------------
  const sunDir = new THREE.Vector3(-0.9, -0.05, -0.42).normalize();
  const sky: SkyParams = {
    keyDir: sunDir,
    zenith: [0.035, 0.06, 0.17],
    mid: [0.14, 0.16, 0.34],
    horizon: [0.5, 0.3, 0.34],
    below: [0.012, 0.014, 0.026],
    disc: [0, 0, 0],
    discRadius: 0.02,
    maria: 0,
    glowA: [2.2, 0.9, 0.24],
    glowAk: 3.6,
    glowB: [1.4, 0.72, 0.38],
    glowBk: 1.6,
    horizonGlow: [1.6, 0.62, 0.2],
    horizonFocus: 3,
    stars: 0.35,
    envBoost: 0.9,
    envGround: [0.08, 0.065, 0.05],
    envBlobs: [
      { color: 0xff9050, intensity: 3.5, dir: new THREE.Vector3(-0.9, 0.06, -0.42), size: 3.2 },
      { color: 0xff7a9a, intensity: 1.4, dir: new THREE.Vector3(-0.5, 0.3, -0.7), size: 4 },
      { color: 0x5a78d0, intensity: 1.0, dir: new THREE.Vector3(0.7, 0.5, 0.5), size: 5 },
    ],
  };
  scene.environment = buildEnvironment(renderer, sky);
  scene.environmentIntensity = 0.5;
  scene.add(buildSky(sky));

  const keyDir = new THREE.Vector3(-0.86, 0.3, -0.4).normalize();
  const key = new THREE.DirectionalLight(0xffae88, 1.5);
  key.position.copy(keyDir).multiplyScalar(40);
  key.target.position.set(0, 0, 0);
  key.castShadow = true;
  const ms = quality.ao ? 2048 : 1024;
  key.shadow.mapSize.set(ms, ms);
  const sc = key.shadow.camera;
  sc.left = -16;
  sc.right = 16;
  sc.top = 14;
  sc.bottom = -14;
  sc.near = 15;
  sc.far = 75;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.03;
  key.shadow.radius = 4;
  scene.add(key, key.target);
  const rig = createRig(scene, { keyDir, keyFx: new THREE.Vector3(0.55, 0.36, 0.3), ambientFx: new THREE.Vector3(0.1, 0.12, 0.2) }, key);
  rig.add(key, 0);
  const hemi = new THREE.HemisphereLight(0x5c7ad8, 0x1c140e, 0.8);
  scene.add(hemi);
  rig.add(hemi, 0);
  const fx = rig.fx;

  const pickables: THREE.Object3D[] = [];
  const halos = new Halos(shared, 32);
  const flames = new Flames(shared);

  // --- Land, water, house, bridge. -------------------------------------------------------------------------------
  const banks = buildBanks(mats, shared);
  scene.add(banks.group);
  pickables.push(...banks.pickables);

  const region: WaterRegion = {
    x0: -HALF,
    x1: HALF,
    z0: WZ0,
    z1: WZ1,
    y: WY,
    bed,
    faces: [
      [HALF, WZ1, HALF, WZ0, 1, 0, 60],
      [-HALF, WZ0, -HALF, WZ1, -1, 0, 60],
    ],
    absorb: [1.5, 0.95, 1.25],
    scatter: [0.12, 0.2, 0.11],
  };
  const water = buildCanalWater(shared, fx, region);
  scene.add(water.surface, water.sides);

  const plinth = buildPlinth(mats, {
    title: 'C A N A L  ·  D E  ·  L A S  ·  F L O R E S',
    sub: 'Trajineras al anochecer · escala 1:87',
    edge: ground,
    strataTint: 0xa8988a,
  });
  scene.add(plinth.group);
  pickables.push(...plinth.pickables);
  // The display table: keep the afterglow from glazing it orange at grazing angles; a dark blue room.
  {
    const table = plinth.group.children[0] as THREE.Mesh;
    const tm = (table.material as THREE.MeshStandardMaterial).clone();
    tm.envMapIntensity = 0.15;
    tm.color.set(0x06080e);
    table.material = tm;
  }

  const house = buildHouse(mats, shared, rig, flames, halos);
  scene.add(house.group);
  pickables.push(...house.pickables);

  const bridge = buildBridge(mats, shared, rig, halos, banks.willows);
  scene.add(bridge.group);
  pickables.push(...bridge.pickables);

  // --- People: the boats' crews and guests, and a few on shore. -------------------------------------------------
  const folk = townsfolk();
  scene.add(folk.group);
  const boats = buildBoats(mats, shared, rig, halos, water, folk, house.spots.cleats);
  scene.add(boats.group);
  pickables.push(...boats.pickables);
  nearLamp(boats.moored, LAYER_LANDING);

  // The grandmother by the ofrenda.
  {
    const c = house.spots.chair;
    const f = folk.figure({ jacket: 0, trousers: 0, dress: 0x1c1a22, ruffle: 0x3a2040, hat: 'rebozo', hatColor: 0x3a2a5a, scale: 0.9 }, c.x, c.y + 0.46 - 0.86 * 0.9, c.z, house.spots.chairRy);
    folk.animate((t) => {
      const b = f.bones;
      f.rest();
      sitThighs(b);
      b[B.spine].rotation.x = 0.18;
      b[B.armL].rotation.set(-0.5, 0, -0.1);
      b[B.foreL].rotation.set(-1.2, 0, -0.6);
      b[B.armR].rotation.set(-0.5, 0, 0.1);
      b[B.foreR].rotation.set(-1.25 + Math.sin(t * 3.1) * 0.05, 0, 0.6);
      b[B.head].rotation.x = 0.15 + Math.sin(t * 0.3) * 0.05;
      b[B.head].rotation.y = -0.3 + Math.sin(t * 0.17) * 0.25;
    });
    nearLamp(f.mesh, LAYER_LANDING);
  }
  // A man on the landing, hat in hand, waiting to step aboard.
  {
    const p = house.spots.waiting;
    const f = folk.figure({ jacket: 0x3a2a22, trousers: 0x2a2420, shirt: 0xf0e8d8, tie: 0x9a1a1a, hat: 'none' }, p.x, p.y, p.z, 0.25);
    const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.1, 14), mats.plain(0x5a4a38, 0.7, 0, { vertexColors: false }));
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.01, 18), hat.material);
    brim.position.y = -0.04;
    hat.add(brim);
    hat.position.set(0, -0.28, 0.06);
    hat.rotation.x = Math.PI / 2;
    folk.attach(f.bones[B.foreL], hat);
    folk.animate((t) => {
      const b = f.bones;
      f.rest();
      b[B.armL].rotation.set(-0.5, 0, 0.1);
      b[B.foreL].rotation.set(-1.1, 0, -0.3);
      b[B.armR].rotation.set(0.05, 0, -0.08);
      b[B.head].rotation.y = Math.sin(t * 0.23) * 0.5;
      b[B.head].rotation.x = 0.12;
      b[B.hips].rotation.z = Math.sin(t * 0.4) * 0.03;
    });
    nearLamp(f.mesh, LAYER_LANDING);
  }
  // A couple on the bridge, leaning on the parapet to watch the boats.
  {
    const zc = 0.2;
    const z0 = zc - 1.35;
    const xs = BRIDGE_X + bridge.width / 2 - 0.5;
    const he = folk.figure({ jacket: 0xd5c8aa, trousers: 0xcfc2a4, tie: 0x8a1a2a, hat: 'fedora', hatColor: 0x3a2a1a, band: 0x1a1210 }, xs, bridge.deck(z0), z0, Math.PI / 2);
    const she = folk.figure({ jacket: 0, trousers: 0, dress: 0xb0185a, ruffle: 0x14101a, hat: 'flowers', hatColor: 0x1e141e, sugar: 0xe0287a, scale: 0.95 }, xs, bridge.deck(z0 + 0.5), z0 + 0.5, Math.PI / 2 + 0.15);
    folk.animate((t) => {
      for (const [f, k] of [
        [he, 0],
        [she, 1],
      ] as const) {
        const b = f.bones;
        f.rest();
        b[B.spine].rotation.x = 0.32;
        b[B.chest].rotation.x = 0.1;
        b[B.armR].rotation.set(-1.1, 0, -0.2);
        b[B.foreR].rotation.set(-0.7, 0, 0.5);
        b[B.armL].rotation.set(-1.1, 0, 0.2);
        b[B.foreL].rotation.set(-0.7, 0, -0.5);
        b[B.thighL].rotation.x = 0.08;
        b[B.thighR].rotation.x = -0.12;
        b[B.head].rotation.x = -0.2;
        b[B.head].rotation.y = (k ? -0.35 : 0.3) + Math.sin(t * 0.2 + k) * 0.15;
      }
      // her head on his shoulder now and then
      she.bones[B.head].rotation.z = -0.12 * Math.max(0, Math.sin(t * 0.11));
    });
    nearLamp(he.mesh, LAYER_BRIDGE);
    nearLamp(she.mesh, LAYER_BRIDGE);
  }
  // A gardener in the south beds, cutting marigolds into a basket.
  {
    const x = 3.2;
    const z = edgeS(3.2) + 2.1;
    const f = folk.figure({ jacket: 0xe8e2d0, trousers: 0x5a4a3a, rolled: true, hat: 'straw', hatColor: 0xc8b078 }, x, ground(x, z) - 0.02, z, 2.6);
    const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.15, 0.22, 12).translate(0, 0.11, 0), mats.plain(0x9a7a4a, 0.85, 0, { vertexColors: false }));
    basket.position.set(x + 0.35, ground(x + 0.35, z - 0.25) - 0.02, z - 0.25);
    basket.castShadow = true;
    scene.add(basket);
    const heap = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 8).scale(1, 0.4, 1), mats.plain(0xff7a00, 0.85, 0, { vertexColors: false }));
    heap.position.set(basket.position.x, basket.position.y + 0.22, basket.position.z);
    scene.add(heap);
    folk.animate((t) => {
      const b = f.bones;
      f.rest();
      const cut = Math.sin(t * 0.8) * 0.5 + 0.5;
      b[B.hips].rotation.x = 0.0;
      b[B.spine].rotation.x = 0.55 + cut * 0.25;
      b[B.chest].rotation.x = 0.25;
      b[B.thighL].rotation.x = -0.35;
      b[B.shinL].rotation.x = 0.55;
      b[B.thighR].rotation.x = 0.2;
      b[B.shinR].rotation.x = 0.35;
      b[B.armR].rotation.set(-0.9 - cut * 0.3, 0, -0.1);
      b[B.foreR].rotation.set(-0.3 + Math.sin(t * 4) * 0.15, 0, 0);
      b[B.armL].rotation.set(-0.7, 0, 0.2);
      b[B.foreL].rotation.set(-0.5, 0, 0);
      b[B.head].rotation.x = 0.2;
    });
    f.mesh.position.y -= 0.12;
  }
  pickables.push(...folk.pickables);

  // --- Things afloat, and the air: mist on the water, halos round the lamps. --------------------------------
  const floaters = buildFloaters(mats, shared, flames, halos);
  scene.add(floaters.group);
  scene.add(flames.build());
  scene.add(halos.mesh);
  scene.add(
    fogSheets(shared, fx, [
      { x: -2, y: 0.12, z: 0.2, w: 22, d: 8.5, density: 0.1 },
      { x: -5, y: 0.45, z: 0.2, w: 12, d: 7, density: 0.08 },
      { x: 0, y: 0.7, z: 7.0, w: 20, d: 5, density: 0.08 },
      { x: 4, y: 0.66, z: -6.5, w: 12, d: 6, density: 0.07 },
    ]),
  );

  return {
    parts: [
      { update: (t) => rig.update(t) },
      boats,
      { update: (t, dt) => folk.update(t, dt) },
      floaters,
      { update: (t) => halos.update(t) },
    ],
    pickables,
    view: { target: new THREE.Vector3(-0.6, 1.1, 0.2), azimuth: 1.22, polar: 1.13, distance: 42 },
    look: {
      exposure: 1.55,
      aperture: 0.058,
      bloom: 0.07,
      vignette: 0.36,
      saturation: 1.12,
      shadowTint: [0.8, 0.92, 1.18],
      shadowAmount: 0.6,
      highlightTint: [1.1, 0.98, 0.86],
      highlightAmount: 0.45,
    },
    reflectionY: WY,
    hideInReflection: [water.surface, water.sides, ...banks.noMirror],
  };
}
