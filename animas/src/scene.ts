import type * as THREE from 'three';
import type { Materials } from './materials';
import type { LookParams, Pipeline, Quality, SharedUniforms } from './pipeline';

export interface Updatable {
  update(t: number, dt: number): void;
}

/** What a scene is given to build itself with. */
export interface SceneContext {
  renderer: THREE.WebGLRenderer;
  /** The (empty) scene to fill: sky, environment, lights, the model. */
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  pipeline: Pipeline;
  shared: SharedUniforms;
  mats: Materials;
  quality: Quality;
}

/** Where the camera starts, what it orbits, and how far it may go. Azimuth 0 looks north (toward -z) from +z. */
export interface SceneView {
  target: THREE.Vector3;
  azimuth: number;
  polar: number;
  distance: number;
  minDistance?: number;
  maxDistance?: number;
  minPolar?: number;
  maxPolar?: number;
}

/** What a built scene hands back. */
export interface SceneBuild {
  /** Called every frame, in order. */
  parts: Updatable[];
  /** Meshes the lens can focus on when tapped. */
  pickables: THREE.Object3D[];
  view: SceneView;
  /** Exposure, grade, lens: whatever differs from the defaults. */
  look?: Partial<LookParams>;
  /** A horizontal mirror (water, a wet street) at this height; leave out to skip the reflection pass. */
  reflectionY?: number;
  /** Things drawn in the mirror's place (the water itself): hidden while the mirror view renders. */
  hideInReflection?: THREE.Object3D[];
}

export type SceneBuilder = (ctx: SceneContext) => Promise<SceneBuild>;

export interface SceneInfo {
  /** Its name in the address (#id). */
  id: string;
  title: string;
  subtitle: string;
  /** Shown while it builds. */
  veil: string;
  /** Reachable only by its address (a workbench, a showroom): left out of the arrows and the list. */
  hidden?: boolean;
  load(): Promise<SceneBuilder>;
}
