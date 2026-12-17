import { THREE, Greenery, smooth, type SharedUniforms } from '../../common';
import { COVE, POINT, h } from './terrain';

/**
 * The green round the cove: coconut palms along the berm (two of them stout ones with the brig's tackles round
 * them), sea-grape and scrub on the dune, bananas behind, beach grass thinning out toward the sand, and a few
 * tough palms and shrubs on the rocky point.
 */
export function buildGreen(shared: SharedUniforms, anchors: THREE.Vector3[]): { group: THREE.Group; pickables: THREE.Object3D[] } {
  const G = new Greenery(shared, [0.9, 0.4], 0.8);
  // the tackle palms: thick, upright, leaning a little toward the brig as they take the strain
  anchors.forEach((a, i) => G.palm(a.x, a.y, a.z, { height: 6.8 + i * 0.6, lean: [0.15, 0.35], fronds: 14, seed: 50 + i }));
  // along the berm, round the back of the cove
  const berm: [number, number, number, [number, number]][] = [
    [-9.1, -3.6, 6.2, [0.9, 0.7]],
    [-8.2, -6.4, 7.4, [0.4, 0.5]],
    [-5.0, -8.8, 6.0, [-0.3, 0.6]],
    [-1.6, -6.2, 5.4, [0.2, 1.1]],
    [1.0, -8.9, 7.6, [0.5, 0.2]],
    [2.0, -7.2, 6.2, [-0.6, 0.9]],
    [6.4, -7.9, 6.9, [-0.3, 0.4]],
    [8.6, -5.4, 5.8, [-1.0, 0.6]],
    [9.2, -8.8, 7.2, [-0.2, 0.2]],
    [9.3, -0.9, 5.0, [-0.9, 0.5]],
    [-9.3, 1.6, 5.6, [1.3, 0.4]],
  ];
  berm.forEach(([x, z, ht, lean], i) => G.palm(x, h(x, z), z, { height: ht, lean, seed: 70 + i, dead: 2 + (i % 3) }));
  // the point: one short palm bent away by the trade wind (kept low and to the side, clear of the view of the camp)
  G.palm(POINT.x + 1.9, h(POINT.x + 1.9, POINT.z - 1.7), POINT.z - 1.7, { height: 3.0, lean: [1.2, -0.5], seed: 90, fronds: 10 });

  // sea-grape and scrub along the top of the beach
  const scrub: [number, number, number][] = [
    [-7.4, -2.6, 1.2],
    [-3.6, -4.9, 1.0],
    [0.4, -4.6, 1.3],
    [5.0, -5.1, 1.1],
    [7.6, -3.1, 1.0],
    [9.0, -1.6, 0.9],
    [-9.2, -0.6, 0.9],
  ];
  scrub.forEach(([x, z, s], i) => G.seaGrape(x, h(x, z), z, { size: s, seed: 110 + i }));
  const shrubs: [number, number, number, number?][] = [
    [-6.2, -7.6, 1.2, 0xe23a5a],
    [2.2, -7.4, 1.1],
    [4.8, -8.9, 1.3, 0xf0b030],
    [-2.8, -9.0, 1.0],
    [8.0, -9.4, 1.0, 0xe23a5a],
    [POINT.x - 0.4, POINT.z - 0.9, 0.7],
    [POINT.x + 1.2, POINT.z + 0.6, 0.6],
  ];
  shrubs.forEach(([x, z, s, fl], i) => G.shrub(x, h(x, z), z, { size: s, flowers: fl, seed: 130 + i }));
  G.banana(-7.0, h(-7.0, -8.7), -8.7, { height: 2.6, fruit: true, seed: 150 });
  G.banana(5.6, h(5.6, -9.3), -9.3, { height: 2.4, seed: 151 });
  G.banana(-0.4, h(-0.4, -9.4), -9.4, { height: 2.2, seed: 152 });

  // beach grass, thick on the berm and thinning onto the sand; none in the camp
  const ex = (x: number, z: number) => Math.hypot((x - COVE.x) / COVE.rx, (z - COVE.z) / COVE.rz);
  G.grassField({ x0: -10, x1: 10, z0: -10, z1: 3 }, 220, h, (x, z) => {
    const k = ex(x, z);
    const camp = x > 1.2 && x < 8 && z > -5.2 && z < -0.2 ? 0.15 : 1;
    return smooth(1.28, 1.5, k) * camp;
  });
  const group = G.build();
  return { group, pickables: G.pickables };
}
