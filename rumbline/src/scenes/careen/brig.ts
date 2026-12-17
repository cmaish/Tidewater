import { THREE, buildShip, type Rig, type SceneContext, type Ship } from '../../common';
import { h } from './terrain';

/**
 * The brig Tolerable Wager, hauled down on her starboard bilge in the shallows at the back of the cove: guns out of
 * her and sails unbent, her foul bottom (weed and barnacles to the turn of the bilge) turned up to the morning sun.
 * Her masts lean over the beach; a heaving tackle from each masthead is made fast round a palm on the berm.
 */
export interface Brig {
  group: THREE.Group;
  ship: Ship;
  pickables: THREE.Object3D[];
  /** World masthead points (fore, main). */
  heads: THREE.Vector3[];
  /** Where each tackle is made fast ashore (the foot of a palm), one per masthead. */
  anchors: THREE.Vector3[];
  /** For gulls. */
  perches: THREE.Vector3[];
  /** The hull's surface, found by looking toward -z from a point on the seaward side (null if it misses). */
  hullAt(x: number, y: number, zFrom?: number): THREE.Vector3 | null;
  update(t: number): void;
}

/** Where she lies: amidships, her heading (bow toward +x, a little north), and how far she is hove down. */
export const BRIG = { x: -3.75, z: 2.35, ry: 0.1, heel: 1.0, keelY: 0.42 };

export function buildBrig(ctx: SceneContext, _rig: Rig): Brig {
  const ship = buildShip(ctx, {
    kind: 'brig',
    name: 'Tolerable Wager',
    hull: 0x2a2622,
    stripe: 0xc8a650,
    trim: 0x8a2a1e,
    bottom: 0xcdb994,
    sails: 'bare',
    guns: false,
    flag: 'pirate',
    float: false,
    heel: BRIG.heel,
    fouled: 0.3,
    seed: 41,
  });
  const g = ship.group;
  g.position.set(BRIG.x, 0, BRIG.z);
  g.rotation.y = BRIG.ry;
  g.updateMatrixWorld(true);
  // Lay her down on her bilge in the hollow at the back of the cove: her lee side in the water, her keel just clear.
  const keel = ship.body.localToWorld(new THREE.Vector3(0, -ship.draft, 0));
  g.position.y = BRIG.keelY - keel.y;
  g.updateMatrixWorld(true);

  const heads = ship.mastheads.map((p) => ship.body.localToWorld(p.clone()));
  // each tackle runs down and back to a palm on the berm behind
  const anchors = heads.map((p, i) => {
    const x = p.x + 0.9 + i * 0.5;
    const z = -9.0 - i * 0.35;
    return new THREE.Vector3(x, h(x, z), z);
  });
  const perches = heads.map((p) => p.clone().add(new THREE.Vector3(0, 0.22, 0)));

  const ray = new THREE.Raycaster();
  const hullAt = (x: number, y: number, zFrom = 6): THREE.Vector3 | null => {
    ray.set(new THREE.Vector3(x, y, zFrom), new THREE.Vector3(0, 0, -1));
    ray.far = 12;
    const hit = ray.intersectObjects(ship.pickables, false)[0];
    return hit ? hit.point.clone() : null;
  };

  return {
    group: g,
    ship,
    pickables: ship.pickables,
    heads,
    anchors,
    perches,
    hullAt,
    update: (t) => ship.update(t),
  };
}
