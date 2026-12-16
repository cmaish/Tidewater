import * as THREE from 'three';
import { makeFigure, type Figure, type Style } from '../world/people';

/** A scene's townsfolk: one shared material, placing figures, hanging props on their bones, their animations. */
export interface Townsfolk {
  group: THREE.Group;
  pickables: THREE.Object3D[];
  /** The figures' shared vertex-coloured material. */
  mat: THREE.MeshStandardMaterial;
  /** Make a figure, stand it at (x, y, z) turned by ry (0 faces +z), and add it. */
  figure(style: Style, x: number, y: number, z: number, ry: number): Figure;
  /** Hang a prop on a bone (it moves with it and casts shadows). */
  attach(bone: THREE.Bone, obj: THREE.Object3D): void;
  /** A per-frame pose or movement. */
  animate(fn: (t: number, dt: number) => void): void;
  update(t: number, dt: number): void;
}

export function townsfolk(): Townsfolk {
  const group = new THREE.Group();
  const pickables: THREE.Object3D[] = [];
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0 });
  const anims: ((t: number, dt: number) => void)[] = [];
  return {
    group,
    pickables,
    mat,
    figure(style, x, y, z, ry) {
      const f = makeFigure(style, mat);
      f.mesh.position.set(x, y, z);
      f.mesh.rotation.y = ry;
      group.add(f.mesh);
      pickables.push(f.mesh);
      return f;
    },
    attach(bone, obj) {
      bone.add(obj);
      obj.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) o.castShadow = true;
      });
    },
    animate(fn) {
      anims.push(fn);
    },
    update(t, dt) {
      for (const a of anims) a(t, dt);
    },
  };
}
