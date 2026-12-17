import * as THREE from 'three';
import { buildPlinth } from '../../../animas/src/common/plinth';
import type { SceneBuild, SceneContext } from '../../../animas/src/scene';
import { createRig } from '../../../animas/src/world/lights';
import { buildEnvironment, buildSky } from '../../../animas/src/world/sky';
import { TROPIC_DAY } from './skies';

/** A stand-in while a scene is being built: sand, a strip of shallow sea, a noon sun, on the plinth. */
export function placeholderScene(title: string, sub: string): (ctx: SceneContext) => Promise<SceneBuild> {
  return async ({ renderer, scene, mats }) => {
    const SKY = TROPIC_DAY;
    scene.environment = buildEnvironment(renderer, SKY);
    scene.environmentIntensity = 0.6;
    scene.add(buildSky(SKY));
    const sun = new THREE.DirectionalLight(0xfff1d8, 6);
    sun.position.copy(SKY.keyDir).multiplyScalar(45);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 20, far: 80 });
    sun.shadow.camera.updateProjectionMatrix();
    scene.add(sun);
    const rig = createRig(scene, { keyDir: SKY.keyDir, keyFx: new THREE.Vector3(1.6, 1.5, 1.3), ambientFx: new THREE.Vector3(0.2, 0.26, 0.34) }, sun);
    scene.add(new THREE.HemisphereLight(0x9cc8ff, 0xd8c8a0, 0.8));
    const plinth = buildPlinth(mats, { title, sub, edge: () => 0 });
    scene.add(plinth.group);
    const sand = new THREE.Mesh(new THREE.PlaneGeometry(20, 12).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xe8d6a8, roughness: 0.9 }));
    sand.position.set(0, 0, -4);
    sand.receiveShadow = true;
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(20, 8).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x1aa6b0, roughness: 0.15 }));
    sea.position.set(0, -0.05, 6);
    scene.add(sand, sea);
    return {
      parts: [{ update: (t: number) => rig.update(t) }],
      pickables: [sand, sea, ...plinth.pickables],
      view: { target: new THREE.Vector3(0, 0.5, 0), azimuth: 0.6, polar: 1.0, distance: 46 },
      look: { exposure: 0.75 },
    };
  };
}
