import * as THREE from 'three';
import { reach, sitThighs, type Figure } from '../../world/people';
import { smooth } from './builder';
import { B } from './rig';

/**
 * Poses for working people, on the shared skeleton (calacas and the living alike). Each sets bones after the
 * scene has called f.rest() for the frame, and takes the time t (seconds) for its motion. Points are in the
 * figure's own space (its rest pose: feet at y 0, facing +z, its left +x); `toWorld` turns one into the scene's.
 * Poses with a prop the hands follow (an oar, a broom, a rope) return where that prop should be, so the scene can
 * place it.
 */

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** A figure's own-space point in the scene's space. */
export function toWorld(f: Figure, p: THREE.Vector3): THREE.Vector3 {
  f.mesh.updateMatrixWorld(true);
  return f.mesh.localToWorld(p.clone());
}

/** A sitting figure's seat (the underside of its thighs) is this far above its root: stand it at seatTop − SEAT·scale. */
export const SEAT = 0.835;

/** Sitting: thighs level, knees bent (π/2 = shins upright), splayed apart a little, leaning forward or back. */
export function sit(f: Figure, o: { knee?: number; splay?: number; lean?: number } = {}): void {
  const b = f.bones;
  sitThighs(b, o.knee ?? Math.PI / 2);
  const s = o.splay ?? 0.12;
  b[B.thighL].rotation.z = s;
  b[B.thighR].rotation.z = -s;
  b[B.spine].rotation.x = o.lean ?? 0.05;
}

/** A gentle stand: breathing, weight shifting, the head turning now and then. seed makes each figure its own. */
export function idle(f: Figure, t: number, seed = 0): void {
  const b = f.bones;
  const a = t + seed * 7.3;
  b[B.chest].rotation.x = 0.02 * Math.sin(a * 1.4);
  b[B.hips].rotation.z = 0.025 * Math.sin(a * 0.31);
  b[B.spine].rotation.z = -0.03 * Math.sin(a * 0.31);
  b[B.head].rotation.y = 0.45 * Math.sin(a * 0.19) * smooth(0.3, 0.8, Math.abs(Math.sin(a * 0.19)));
  b[B.head].rotation.x = 0.04 + 0.03 * Math.sin(a * 0.43);
}

/**
 * Walking in place (move the figure along +z yourself, about 1.2·stride·scale per cycle): phase in radians, one
 * full stride per 2π.
 */
export function walk(f: Figure, phase: number, o: { stride?: number } = {}): void {
  const b = f.bones;
  const s = o.stride ?? 1;
  const sw = Math.sin(phase);
  const c = Math.cos(phase);
  b[B.thighL].rotation.x = -0.36 * s * sw;
  b[B.thighR].rotation.x = 0.36 * s * sw;
  b[B.shinL].rotation.x = 0.08 + 0.6 * s * Math.max(0, c) ** 1.5;
  b[B.shinR].rotation.x = 0.08 + 0.6 * s * Math.max(0, -c) ** 1.5;
  b[B.armL].rotation.x = 0.3 * s * sw;
  b[B.armR].rotation.x = -0.3 * s * sw;
  b[B.foreL].rotation.x = -0.18 - 0.15 * Math.max(0, -sw);
  b[B.foreR].rotation.x = -0.18 - 0.15 * Math.max(0, sw);
  b[B.hips].rotation.y = 0.07 * s * sw;
  b[B.chest].rotation.y = -0.1 * s * sw;
  b[B.hips].position.y += 0.014 * s * (Math.abs(c) - 0.6);
  b[B.spine].rotation.x = 0.04;
}

/**
 * Rowing a pair of oars, sitting (stand the figure at the thwart's top − SEAT): the hands follow each oar's
 * handle; returns the handles' positions (L, R), and c, how far through the stroke it is (0 the catch … 1 the finish).
 */
export function row(f: Figure, t: number, o: { rate?: number } = {}): { L: THREE.Vector3; R: THREE.Vector3; c: number } {
  const b = f.bones;
  const ph = t * (o.rate ?? 1.5);
  // the drive is quicker than the recovery
  const c = 0.5 - 0.5 * Math.cos(ph + 0.35 * Math.sin(ph));
  sit(f, { knee: 1.15 - 0.35 * c, splay: 0.2 });
  b[B.thighL].rotation.x = b[B.thighR].rotation.x = -Math.PI / 2 + 0.25 - 0.1 * c;
  b[B.spine].rotation.x = 0.45 - 0.65 * c;
  b[B.chest].rotation.x = 0.05;
  b[B.head].rotation.x = -0.2 + 0.45 * c;
  const y = 1.02 + 0.05 * c;
  const z = 0.5 - 0.3 * c;
  const L = V(0.15, y, z);
  const R = V(-0.15, y, z);
  reach(f, 'L', L, { elbow: V(0.6, -0.2, -1), roll: -0.4 });
  reach(f, 'R', R, { elbow: V(-0.6, -0.2, -1), roll: -0.4 });
  f.hold('L');
  f.hold('R');
  return { L, R, c };
}

/**
 * Hauling on a rope that runs from `from` (ahead, up toward its block) to `to` (behind), both in the figure's
 * space: leaning back, feet braced, the hands one before the other on the rope, heaving.
 */
export function haul(f: Figure, t: number, from: THREE.Vector3, to: THREE.Vector3): void {
  const b = f.bones;
  const heave = 0.5 + 0.5 * Math.sin(t * 1.6);
  b[B.thighL].rotation.x = -0.42 - 0.08 * heave;
  b[B.shinL].rotation.x = 0.35;
  b[B.thighR].rotation.x = 0.28;
  b[B.shinR].rotation.x = 0.12 + 0.1 * heave;
  b[B.hips].position.y -= 0.03 + 0.02 * heave;
  b[B.spine].rotation.x = -0.18 - 0.16 * heave;
  b[B.chest].rotation.x = 0.06;
  b[B.chest].rotation.y = 0.12;
  b[B.head].rotation.x = 0.18 + 0.1 * heave;
  const at = (z: number) => {
    // the point on the rope at this distance ahead of the figure
    const k = (z - to.z) / (from.z - to.z || 1);
    return to.clone().lerp(from, Math.min(1, Math.max(0, k)));
  };
  reach(f, 'L', at(0.42 - 0.12 * heave).add(V(0.015, 0, 0)), { elbow: V(0.7, -0.6, -0.3), roll: 0.4 });
  reach(f, 'R', at(0.27 - 0.12 * heave).add(V(-0.015, 0, 0)), { elbow: V(-0.7, -0.6, -0.3), roll: -0.4 });
  f.hold('L');
  f.hold('R');
}

/**
 * Carrying a load on one shoulder (a barrel, a sack, a coil of rope): the arm on that side up to steady it, the
 * head tilted away, the other arm out a little. Returns where the load's centre goes, in the chest bone's space:
 * hang it on f.bones[B.chest] there. r is the load's radius.
 */
export function shoulderLoad(f: Figure, side: 'L' | 'R', r: number, t = 0): THREE.Vector3 {
  const b = f.bones;
  const s = side === 'L' ? 1 : -1;
  const sway = Math.sin(t * 1.1) * 0.02;
  b[B.spine].rotation.z = s * (-0.07 + sway);
  b[B.chest].rotation.z = s * -0.03;
  b[B.head].rotation.z = s * -0.22;
  b[B.head].rotation.x = 0.08;
  const c = V(s * 0.13, 0.16 + r * 0.92, 0.0);
  // the hand on the far side of the load, the elbow out
  reach(f, side, V(s * (0.12 + r * 0.95), 1.43 + r * 1.05, 0.06), { elbow: V(s * 1, 0.2, 0.1), roll: 0.3 });
  b[side === 'L' ? B.armR : B.armL].rotation.z += -s * 0.18;
  b[side === 'L' ? B.foreR : B.foreL].rotation.x = -0.35;
  f.hold(side, 0.5);
  return c;
}

/**
 * Climbing the ratlines (shrouds rigged as a ladder): the net runs `gap` ahead of the figure, its rungs `rung`
 * apart starting at the figure's feet (stand the figure on a rung). One knee up on the next rung, the hands on two
 * rungs higher up; every few seconds the hands swap.
 */
export function climb(f: Figure, t: number, o: { gap?: number; rung?: number } = {}): void {
  const b = f.bones;
  const gap = o.gap ?? 0.2;
  const rung = o.rung ?? 0.33;
  const k = smooth(0.2, 0.8, 0.5 + 0.5 * Math.sin(t * 0.8));
  const up = (a: number, bb: number) => a + (bb - a) * k;
  // leaning into the net, looking up the shrouds
  b[B.spine].rotation.x = 0.2;
  b[B.chest].rotation.x = 0.06;
  b[B.head].rotation.x = -0.45;
  b[B.thighL].rotation.x = up(-1.25, -0.25);
  b[B.shinL].rotation.x = up(1.45, 0.45);
  b[B.thighR].rotation.x = up(-0.25, -1.25);
  b[B.shinR].rotation.x = up(0.45, 1.45);
  b[B.hips].position.y -= 0.02 + 0.03 * Math.sin(k * Math.PI);
  b[B.hips].position.z -= 0.03;
  const hiL = up(5, 4) * rung;
  const hiR = up(4, 5) * rung;
  reach(f, 'L', V(0.11, hiL, gap), { elbow: V(1, -0.6, -0.4), roll: 0.6 });
  reach(f, 'R', V(-0.11, hiR, gap), { elbow: V(-1, -0.6, -0.4), roll: 0.6 });
  f.hold('L');
  f.hold('R');
}

/**
 * Drinking from a cup or tankard held in one hand (hang it on that hand's bone): now and then it goes up to the
 * mouth and the head tips back. sitting: the cup rests on the knee between drinks.
 */
export function drink(f: Figure, t: number, side: 'L' | 'R' = 'R', o: { sitting?: boolean; every?: number } = {}): void {
  const b = f.bones;
  const s = side === 'L' ? 1 : -1;
  const every = o.every ?? 6;
  const u = (t % every) / every;
  const d = smooth(0.0, 0.18, u) * smooth(0.55, 0.4, u);
  const rest = o.sitting ? V(s * 0.16, 1.0, 0.33) : V(s * 0.17, 1.06, 0.2);
  const lip = V(s * 0.05, 1.52, 0.2);
  b[B.head].rotation.x = 0.05 - 0.38 * d;
  b[B.spine].rotation.x = (o.sitting ? 0.06 : 0) - 0.08 * d;
  reach(f, side, rest.clone().lerp(lip, d), { elbow: V(s * 0.8, -1, -0.2), roll: -0.25 - 1.4 * d });
  f.hold(side, 0.85);
}

/**
 * Sweeping with a broom held across the body: returns its handle's top and the head of bristles on the ground,
 * in the figure's space, for the scene to place the broom (the hands are on the handle).
 */
export function sweep(f: Figure, t: number): { top: THREE.Vector3; foot: THREE.Vector3 } {
  const b = f.bones;
  const sw = Math.sin(t * 2.2);
  b[B.spine].rotation.x = 0.22;
  b[B.chest].rotation.y = -0.18 * sw;
  b[B.hips].rotation.y = 0.06 * sw;
  b[B.head].rotation.x = 0.35;
  b[B.thighL].rotation.x = -0.15;
  b[B.shinL].rotation.x = 0.15;
  b[B.thighR].rotation.x = 0.1;
  const foot = V(0.28 * sw - 0.05, 0.0, 0.58);
  const top = V(-0.04 + 0.05 * sw, 1.22, 0.06);
  const on = (k: number) => top.clone().lerp(foot, k);
  reach(f, 'L', on(0.12), { elbow: V(1, -0.4, -0.2), roll: 0.4 });
  reach(f, 'R', on(0.4), { elbow: V(-1, -0.6, -0.3), roll: -0.3 });
  f.hold('L');
  f.hold('R');
  return { top, foot };
}
