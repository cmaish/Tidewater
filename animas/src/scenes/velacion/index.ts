import {
  THREE,
  Batch,
  Halos,
  M,
  Smoke,
  buildEnvironment,
  buildPlinth,
  buildSky,
  createRig,
  fogSheets,
  flame,
  rng,
  type SceneBuild,
  type SceneContext,
  type SkyParams,
} from '../../common';
import { buildChapel, CHAPEL, TOWER } from './chapel';
import { buildFolk } from './folk';
import { familyChapel, placeGrave, type Grave, type GraveSpec } from './graves';
import { smallPapel } from './papel';
import { Props } from './props';
import { FRONT_Z, buildTerrain, distToLine, ground, terraceOf, walkZ, wallZ } from './terrain';
import { blanketTexture, epitaphAtlas, photoTexture } from './textures';

/** La Velación: midnight in a hillside cemetery, every grave dressed and lit, the families keeping vigil. */
const KEY = new THREE.Vector3(-0.62, 0.7, 0.1).normalize();

const SKY: SkyParams = {
  keyDir: KEY,
  zenith: [0.005, 0.008, 0.024],
  mid: [0.016, 0.024, 0.058],
  horizon: [0.042, 0.046, 0.082],
  below: [0.012, 0.01, 0.014],
  disc: [2.7, 2.6, 2.35],
  discRadius: 0.04,
  maria: 1,
  glowA: [0.1, 0.12, 0.17],
  glowAk: 9,
  glowB: [0.045, 0.058, 0.1],
  glowBk: 2.5,
  // the town's glow, faint, low on the far side
  horizonGlow: [0.05, 0.03, 0.015],
  horizonFocus: 1.2,
  stars: 1.2,
  envBoost: 3,
  envGround: [0.22, 0.12, 0.05],
  envBlobs: [{ color: 0xff9a50, intensity: 0.5, dir: new THREE.Vector3(0.2, -0.2, 1), size: 0.5 }],
};

export async function build(ctx: SceneContext): Promise<SceneBuild> {
  const { renderer, scene, shared, mats, quality } = ctx;
  const FONT = '"Cormorant Garamond", Georgia, serif';
  await document.fonts.load('600 60px "Cormorant Garamond"').catch(() => null);
  scene.environment = buildEnvironment(renderer, SKY);
  scene.environmentIntensity = 0.6;
  scene.add(buildSky(SKY));
  const pickables: THREE.Object3D[] = [];
  const r = rng(2024);

  // --- Moonlight, a sky fill, the rig -------------------------------------------------------------------------------
  const moon = new THREE.DirectionalLight(0xa4baf0, 2.1);
  const rig = createRig(scene, { keyDir: KEY, keyFx: new THREE.Vector3(0.5, 0.62, 0.9), ambientFx: new THREE.Vector3(0.045, 0.06, 0.1) }, moon);
  const hemi = new THREE.HemisphereLight(0x34446e, 0x0a0806, 0.42);
  scene.add(hemi);
  rig.add(hemi, 0);
  const centre = new THREE.Vector3(0, 3, 0);
  moon.position.copy(KEY).multiplyScalar(40).add(centre);
  moon.target.position.copy(centre);
  moon.castShadow = true;
  const ms = quality.ao ? 2048 : 1024;
  moon.shadow.mapSize.set(ms, ms);
  moon.shadow.bias = -0.0004;
  moon.shadow.normalBias = 0.03;
  moon.shadow.radius = 3;
  fitShadow(moon, new THREE.Box3(new THREE.Vector3(-10.6, -0.5, -10.6), new THREE.Vector3(10.6, 11.6, 10.6)));
  scene.add(moon, moon.target);
  rig.add(moon, 0);

  // --- The hill, the lettering, the props --------------------------------------------------------------------------
  const terrain = buildTerrain(mats, r);
  scene.add(terrain.group);
  const atlas = epitaphAtlas(FONT);
  const p = new Props(shared, terrain.soil, atlas.rect);

  // --- The graves, terrace by terrace -------------------------------------------------------------------------------
  const specs: GraveSpec[] = [
    { t: 0, x: -8.4, kind: 'woodcross', ep: 20, candles: 4, vases: 1 },
    { t: 0, x: -6.6, kind: 'tomb', ep: 1, paint: 0x74c0c4, arch: true, candles: 8, photo: 0, food: true, cocks: true, jars: 2 },
    { t: 0, x: -4.4, kind: 'round', ep: 0, arch: true, candles: 10, photo: 1, food: true, bottles: 2, skulls: 3, vases: 2, copal: true, papel: true },
    { t: 0, x: -2.55, kind: 'ironcross', ep: 21, jars: 3, vases: 1 },
    { t: 0, x: 1.05, kind: 'tomb', ep: 2, paint: 0xf0c4d0, candles: 6, skulls: 3, vases: 2 },
    { t: 0, x: 2.95, kind: 'stonecross', ep: 3, candles: 6, cocks: true },
    { t: 0, x: 5.0, kind: 'slab', ep: 4, fence: true, arch: true, candles: 8, photo: 2, food: true, bottles: 1, papel: true },
    { t: 0, x: 7.1, kind: 'woodcross', ep: 22, paint: 0x5a8ac8, candles: 3, vases: 1 },
    { t: 0, x: 8.85, kind: 'round', ep: 5, candles: 2 },
    { t: 1, x: -4.5, kind: 'gothic', ep: 6, candles: 6, cocks: true, vases: 1 },
    { t: 1, x: -2.7, kind: 'woodcross', ep: 23, jars: 3 },
    { t: 1, x: -0.7, kind: 'tomb', ep: 7, paint: 0xe8cc78, candles: 8, photo: 3, food: true, vases: 2, papel: true },
    { t: 1, x: 3.2, kind: 'stonecross', ep: 8, candles: 5, cocks: true },
    { t: 1, x: 5.0, kind: 'round', ep: 9, fence: true, arch: true, jars: 4, skulls: 2, vases: 1 },
    { t: 1, x: 6.9, kind: 'ironcross', ep: 24, candles: 3 },
    { t: 1, x: 8.25, kind: 'woodcross', ep: 25, paint: 0x9a4a3a, old: true },
    { t: 2, x: -7.9, kind: 'woodcross', ep: 26, candles: 2 },
    { t: 2, x: -5.7, kind: 'slab', ep: 10, candles: 8, jars: 2, photo: 0, vases: 2 },
    { t: 2, x: -3.5, kind: 'ironcross', ep: 27, candles: 4, vases: 1 },
    { t: 2, x: 1.9, kind: 'stonecross', ep: 11, candles: 4, cocks: true },
    { t: 2, x: 3.75, kind: 'tomb', ep: 12, paint: 0xe8a060, candles: 10, food: true, bottles: 2, photo: 1, vases: 2, copal: true, papel: true },
    { t: 2, x: 8.85, kind: 'woodcross', ep: 28, paint: 0x6a9a6a, old: true },
    { t: 3, x: -6.9, z: -8.6, kind: 'stonecross', ep: 13, old: true, candles: 1 },
    { t: 3, x: 5.4, z: -8.5, kind: 'round', ep: 14, old: true, candles: 2 },
    { t: 3, x: -5.5, z: -7.2, kind: 'gothic', ep: 15, candles: 3, vases: 1 },
  ];
  const graves: Grave[] = specs.map((s) => placeGrave(p, s));
  const G = (x: number, t: number) => graves.find((g) => g.spec.x === x && g.spec.t === t)!;

  // The two family chapels.
  const chapA = familyChapel(p, -7.0, wallZ(1, -7.0) + 0.3 + 1.05, 0, 0x9cc4dc, 18, 'dome');
  const chapB = familyChapel(p, 6.55, wallZ(2, 6.55) + 0.3 + 1.05, 0, 0xe4aa9c, 19, 'gable');

  // Papel picado across the paths of the middle terraces.
  p.canes(new THREE.Vector3(-2.0, ground(-2.0, 3.45), 3.45), new THREE.Vector3(0.5, ground(0.5, 3.5), 3.5), 1.7, 0.18);
  p.canes(new THREE.Vector3(-1.2, ground(-1.2, -1.55), -1.55), new THREE.Vector3(2.4, ground(2.4, -1.7), -1.7), 1.7, 0.2);
  // Buckets of flowers for sale by the gate, outside.
  for (const [x, z] of [
    [1.7, 9.35],
    [2.15, 9.5],
    [2.6, 9.3],
  ]) {
    p.iron.add(new THREE.CylinderGeometry(0.11, 0.09, 0.26, 12).translate(0, 0.13, 0), M(x, 0.58, z), { color: 0x7a8a8a });
    for (let k = 0; k < 9; k++) p.flowers.add(new THREE.Vector3(x + (r() - 0.5) * 0.18, 0.9 + r() * 0.12, z + (r() - 0.5) * 0.18), 0.9);
  }
  p.cockscomb(3.05, 9.45, 0.58, 5);

  // --- The chapel on the hilltop, the trees, the gate --------------------------------------------------------------
  const chapel = buildChapel(shared, p, terrain.stone);
  scene.add(chapel.group);
  pickables.push(...chapel.pickables);
  // incense at the chapel step
  p.burner(CHAPEL.x + 0.75, CHAPEL.front + 0.62, ground(CHAPEL.x, CHAPEL.front + 0.5) + 0.02);
  for (const s of [-1, 1]) for (let k = 0; k < 4; k++) p.candle(CHAPEL.x + s * (0.75 - k * 0.12), CHAPEL.front + 0.85 + (k % 2) * 0.06, 0.15 + r() * 0.15, 0.028);

  // --- Grass in tufts wherever nothing else is -----------------------------------------------------------------------
  const grass = new Batch();
  const blade = new THREE.BufferGeometry();
  blade.setAttribute('position', new THREE.Float32BufferAttribute([-0.012, 0, 0, 0.012, 0, 0, 0.0, 1, 0], 3));
  blade.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0.3, 1, 0, 0.3, 1, 0, 0.3, 1], 3));
  blade.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0.5, 1], 2));
  const busy: [number, number, number][] = graves.map((g) => {
    const c = g.at(0, 1.1);
    return [c.x, c.z, 1.25];
  });
  busy.push([-7.0, wallZ(1, -7.0) + 1.35, 1.6], [6.55, wallZ(2, 6.55) + 1.35, 1.6], [CHAPEL.x, CHAPEL.front - 1.4, 2.4], [TOWER.x, TOWER.z, 0.9], [-4.35, 8.0, 1.0]);
  let placed = 0;
  for (let tries = 0; tries < 6000 && placed < 650; tries++) {
    const x = -9.8 + r() * 19.6;
    const z = -9.8 + r() * 18.3;
    const t = terraceOf(x, z);
    if (t < 3 && Math.abs(z - wallZ(t, x)) < 0.35) continue;
    if (t > 0 && Math.abs(z - wallZ(t - 1, x)) < 0.4) continue;
    if (z > FRONT_Z - 0.35) continue;
    if (t < 3 && Math.abs(z - walkZ(t, x)) < 0.45) continue;
    if (terrain.lines.some((l) => distToLine(x, z, l) < 0.75)) continue;
    if (busy.some(([bx, bz, br]) => Math.hypot(x - bx, z - bz) < br)) continue;
    const y = ground(x, z);
    const n = 4 + Math.floor(r() * 5);
    const dry = r();
    for (let k = 0; k < n; k++) {
      const h = 0.1 + r() * 0.16;
      const c = new THREE.Color().setHSL(0.16 + dry * 0.08, 0.35 - dry * 0.15, 0.17 + dry * 0.12 + r() * 0.04);
      grass.add(blade, M(x + (r() - 0.5) * 0.08, y - 0.01, z + (r() - 0.5) * 0.08, r() * 6, (r() - 0.5) * 0.7, (r() - 0.5) * 0.7, 1, h, 1), { color: c });
    }
    placed++;
  }
  const grassMesh = grass.mesh(mats.plain(0xffffff, 0.9, 0, { side: THREE.DoubleSide }), false, true);
  scene.add(grassMesh);

  // --- The living ---------------------------------------------------------------------------------------------------
  const halos = new Halos(shared, 40);
  const famG = G(-4.4, 0);
  const flowerG = G(-4.5, 1);
  const candleG = G(3.75, 2);
  const prayG = G(-5.7, 2);
  const folk = buildFolk(p, halos, {
    family: famG.at(0, 2.2),
    flowers: flowerG.at(0.72, 1.15),
    candles: candleG.at(0, 2.68),
    prayer: prayG.at(0, 2.62),
  });
  scene.add(folk.group);
  pickables.push(...folk.pickables);

  // --- Everything batched into meshes --------------------------------------------------------------------------------
  terrain.finish();
  pickables.push(...terrain.pickables);
  const meshes = p.meshes(mats, atlas.map, photoTexture(), blanketTexture());
  for (const m of meshes) scene.add(m);
  pickables.push(...meshes.filter((m) => !(m as THREE.Mesh).isMesh || (m as THREE.Mesh).layers.mask === 1));
  const papel = smallPapel(p.papel, shared, p.wire);
  // the strings went into the wire batch after it was built: give them a mesh of their own
  scene.add(papel);
  pickables.push(papel);
  if (!p.wire.empty) scene.add(p.wire.mesh(mats.plain(0x141414, 0.6), false, false));

  // --- Lights: candles at the busiest graves, the lanterns, the chapel's door and nave ------------------------------
  const candleCol = 0xff8a3c;
  const clusters: [THREE.Vector3, boolean][] = [
    [G(-6.6, 0).glow, false],
    [famG.glow, true],
    [G(5.0, 0).glow, false],
    [chapA.light, false],
    [G(-0.7, 1).glow, false],
    [prayG.glow, false],
    [candleG.glow, false],
  ];
  clusters.forEach(([q, shadow], i) => {
    const l = rig.point(`candles${i}`, q.clone().setY(q.y + 0.35), candleCol, shadow ? 3.4 : 2.8, 1.15, { distance: 6, flicker: flame(i * 1.9 + 0.4), shadow, mapSize: 512 });
    if (shadow) {
      // only the family and the dog throw candle shadows (a cube of six views of everything would be dear)
      l.shadow.camera.far = 7;
      l.shadow.bias = -0.004;
      l.shadow.camera.layers.set(5);
    }
    halos.add(q.clone().setY(q.y + 0.05), [1.0, 0.55, 0.22], 0.32, 1.4, flame(i * 1.9 + 0.4));
  });
  chapel.lanterns.forEach((q, i) => {
    rig.point(`lantern${i}`, q, 0xffae60, 2.4, 1.1, { distance: 8, flicker: flame(7 + i * 3.1) });
    halos.add(q.clone(), [1.0, 0.68, 0.36], 0.3, 0.9, flame(7 + i * 3.1));
  });
  // The nave's light: a warm spot from deep inside, out through the door, its shadow cut by the doorway.
  const door = new THREE.SpotLight(0xffa458, 26, 14, 0.62, 0.7, 2);
  door.position.copy(chapel.nave);
  door.target.position.copy(chapel.doorTarget);
  door.castShadow = true;
  door.shadow.mapSize.set(quality.ao ? 1024 : 512, quality.ao ? 1024 : 512);
  door.shadow.bias = -0.0008;
  door.shadow.normalBias = 0.02;
  door.shadow.camera.near = 0.4;
  door.shadow.camera.far = 14;
  scene.add(door, door.target);
  // the doorway's shadow comes from the chapel's walls and doors alone
  door.shadow.camera.layers.set(6);
  for (const m of meshes) if (m.name === 'paint' || m.name === 'wood') m.layers.enable(6);
  folk.group.traverse((o) => {
    if (o.userData.nearCandles) o.traverse((c) => c.layers.enable(5));
  });
  rig.add(door, 0.9, flame(12.3), chapel.door.clone().sub(chapel.nave));
  rig.point('nave', chapel.altar, 0xffa050, 3.2, 0, { distance: 3.6, flicker: flame(5.5) });
  halos.add(chapel.door.clone(), [1.0, 0.62, 0.3], 0.2, 1.4, flame(12.3));
  halos.add(chapel.oculus.clone(), [1.0, 0.6, 0.3], 0.14, 0.8);
  halos.add(chapB.glow.clone(), [1.0, 0.55, 0.22], 0.22, 1.1, flame(3.3));

  // --- The air: mist lying on each terrace, copal smoke, the souls rising as motes of light ------------------------
  const fog = fogSheets(shared, rig.fx, [
    { x: 0, y: 1.1, z: 6.45, w: 20, d: 4.5, density: 0.36 },
    { x: 0, y: 2.3, z: 1.65, w: 20, d: 5.1, density: 0.32 },
    { x: 0, y: 3.48, z: -3.2, w: 20, d: 4.5, density: 0.28 },
    { x: 0, y: 4.7, z: -7.75, w: 20, d: 4.4, density: 0.2 },
  ]);
  scene.add(fog);
  const smoke = new Smoke(shared, rig.fx, 90, new THREE.Vector3(0.05, 0, 0.04));
  for (const q of p.copal) smoke.add({ at: q, rate: 2.6, size: 0.12, life: 8, alpha: 0.32, color: [1.0, 0.88, 0.74], rise: 0.2, grow: 4 });
  scene.add(smoke.mesh);
  const motes: { i: number; p: THREE.Vector3; age: number; life: number; seed: number; warm: boolean }[] = [];
  const spawn = () => {
    const g = graves[Math.floor(r() * graves.length)];
    const q = g.at((r() - 0.5) * 0.5, 0.4 + r() * 1.4);
    q.y += 0.2;
    return q;
  };
  for (let k = 0; k < 18; k++) {
    const warm = k % 3 === 0;
    motes.push({ i: halos.add(spawn(), warm ? [1.0, 0.78, 0.45] : [0.7, 0.82, 1.0], 0, 0.3), p: spawn(), age: r() * 12, life: 10 + r() * 7, seed: r() * 100, warm });
  }
  scene.add(halos.mesh);
  const airPart = {
    update(t: number, dt: number) {
      for (const m of motes) {
        m.age += dt;
        if (m.age > m.life) {
          m.age = 0;
          m.life = 10 + r() * 7;
          m.p.copy(spawn());
        }
        m.p.y += dt * 0.11;
        m.p.x += Math.sin(t * 0.4 + m.seed) * dt * 0.06;
        m.p.z += Math.cos(t * 0.31 + m.seed) * dt * 0.05;
        const u = m.age / m.life;
        const a = Math.sin(Math.PI * u) * (0.75 + 0.25 * Math.sin(t * 3 + m.seed)) * 0.6;
        halos.set(m.i, m.p, a);
      }
      halos.update(t);
      smoke.update(t, dt);
    },
  };

  // --- The plinth -----------------------------------------------------------------------------------------------------
  const plinth = buildPlinth(mats, { title: 'L A · V E L A C I Ó N', sub: 'Noche de Muertos · panteón · escala 1:87', edge: (x, z) => (z > FRONT_Z ? 0.6 : ground(x, z)), strataTint: 0xb0a490 });
  scene.add(plinth.group);
  pickables.push(...plinth.pickables);

  return {
    parts: [{ update: (t) => rig.update(t) }, chapel, folk, airPart],
    pickables,
    view: { target: new THREE.Vector3(0.0, 2.8, 0.2), azimuth: -0.36, polar: 1.1, distance: 47 },
    look: {
      exposure: 1.62,
      aperture: 0.065,
      bloom: 0.06,
      vignette: 0.36,
      shadowTint: [0.82, 0.94, 1.16],
      shadowAmount: 0.6,
      highlightTint: [1.08, 1.0, 0.9],
      highlightAmount: 0.45,
      saturation: 1.12,
    },
  };
}

/** Fit a directional light's shadow camera snugly round a box, as seen from the light. */
function fitShadow(light: THREE.DirectionalLight, box: THREE.Box3): void {
  const cam = light.shadow.camera;
  cam.position.copy(light.position);
  cam.lookAt(light.target.position);
  cam.updateMatrixWorld(true);
  const inv = cam.matrixWorld.clone().invert();
  const v = new THREE.Vector3();
  const lo = new THREE.Vector3(Infinity, Infinity, Infinity);
  const hi = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
  for (let i = 0; i < 8; i++) {
    v.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).applyMatrix4(inv);
    lo.min(v);
    hi.max(v);
  }
  cam.left = lo.x;
  cam.right = hi.x;
  cam.bottom = lo.y;
  cam.top = hi.y;
  cam.near = Math.max(0.5, -hi.z - 1);
  cam.far = -lo.z + 1;
  cam.updateProjectionMatrix();
}
