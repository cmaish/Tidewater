import * as THREE from 'three';
import { buildEnvironment, buildPlinth, buildSky, createRig, type SceneBuild, type SceneContext, type SkyParams } from '../../common';

/** Placeholder: the plinth under an empty sky, until the scene is modelled. */
export async function build(ctx: SceneContext): Promise<SceneBuild> {
  const { renderer, scene, mats } = ctx;
  const sky: SkyParams = {
    keyDir: new THREE.Vector3(-0.5, 0.5, -0.7),
    zenith: [0.01, 0.015, 0.04],
    mid: [0.03, 0.04, 0.08],
    horizon: [0.08, 0.07, 0.1],
    below: [0.01, 0.01, 0.012],
    disc: [2.6, 2.5, 2.25],
    discRadius: 0.041,
    maria: 1,
    glowA: [0.1, 0.11, 0.16],
    glowAk: 9,
    glowB: [0.05, 0.06, 0.1],
    glowBk: 2.5,
    horizonGlow: [0, 0, 0],
    horizonFocus: 2,
    stars: 1,
    envBoost: 3,
    envGround: [0.1, 0.08, 0.06],
    envBlobs: [],
  };
  scene.environment = buildEnvironment(renderer, sky);
  scene.environmentIntensity = 0.6;
  scene.add(buildSky(sky));
  const moon = new THREE.DirectionalLight(0x9db4ec, 1.2);
  moon.position.copy(sky.keyDir).multiplyScalar(40);
  scene.add(moon, moon.target);
  const rig = createRig(scene, { keyDir: sky.keyDir, keyFx: new THREE.Vector3(0.5, 0.6, 0.85), ambientFx: new THREE.Vector3(0.05, 0.07, 0.11) }, moon);
  scene.add(new THREE.HemisphereLight(0x3a4a78, 0x0a0806, 0.4));
  const ground = new THREE.Mesh(new THREE.BoxGeometry(20, 0.2, 20), mats.surface('setts', 0x6a645c));
  ground.position.y = 0.9;
  ground.receiveShadow = true;
  scene.add(ground);
  const plinth = buildPlinth(mats, { title: 'Á N I M A S', sub: 'en construcción', edge: () => 1.0 });
  scene.add(plinth.group);
  return {
    parts: [{ update: (t) => rig.update(t) }],
    pickables: [ground, ...plinth.pickables],
    view: { target: new THREE.Vector3(0, 1.5, 0), azimuth: -0.5, polar: 1.0, distance: 48 },
  };
}
