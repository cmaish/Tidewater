import * as THREE from 'three';

/**
 * The calaca skeleton. The first thirteen bones are the original rig every scene poses; the rest were added
 * after them (so the old numbers still hold): the jaw, wrists and two finger joints per hand, and ankles.
 * The character faces +z and its left is +x.
 */
export enum B {
  root,
  hips,
  spine,
  chest,
  head,
  armL,
  foreL,
  armR,
  foreR,
  thighL,
  shinL,
  thighR,
  shinR,
  /** Lower jaw; rotate +x to open the mouth. */
  jaw,
  /** Wrists, knuckles and the middle finger joints; curl the fingers with rotation.z (−z on the left hand, +z on the right). */
  handL,
  fingersL,
  tipsL,
  handR,
  fingersR,
  tipsR,
  /** Ankles; kept level with the ground by the figure unless a scene sets them. */
  footL,
  footR,
  /**
   * The lower half of a skirt or apron, hinged at each knee. The figure keeps it hanging as the hips hang (it undoes
   * the thigh's turn), so cloth falls from the knees when sitting and to the ground when kneeling.
   */
  hemL,
  hemR,
}

/** Rest positions of the bones relative to their parents. */
export const RIG: [number, number, number, number][] = [
  [-1, 0, 0, 0],
  [B.root, 0, 0.92, 0],
  [B.hips, 0, 0.16, 0],
  [B.spine, 0, 0.22, 0],
  [B.chest, 0, 0.13, 0],
  [B.chest, 0.19, 0.06, 0],
  [B.armL, 0, -0.28, 0],
  [B.chest, -0.19, 0.06, 0],
  [B.armR, 0, -0.28, 0],
  [B.hips, 0.095, -0.02, 0],
  [B.thighL, 0, -0.43, 0],
  [B.hips, -0.095, -0.02, 0],
  [B.thighR, 0, -0.43, 0],
  [B.head, 0, 0.125, -0.004],
  [B.foreL, 0, -0.2, 0],
  [B.handL, 0, -0.056, 0],
  [B.fingersL, 0, -0.027, 0],
  [B.foreR, 0, -0.2, 0],
  [B.handR, 0, -0.056, 0],
  [B.fingersR, 0, -0.027, 0],
  [B.shinL, 0, -0.39, 0],
  [B.shinR, 0, -0.39, 0],
  [B.thighL, 0, -0.43, 0],
  [B.thighR, 0, -0.43, 0],
];

/** Where each bone sits in the rest pose, in the figure's own space. */
export const REST: THREE.Vector3[] = (() => {
  const out: THREE.Vector3[] = [];
  RIG.forEach(([p, x, y, z], i) => {
    out[i] = new THREE.Vector3(x, y, z);
    if (p >= 0) out[i].add(out[p]);
  });
  return out;
})();
