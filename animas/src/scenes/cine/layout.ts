import * as THREE from 'three';

/**
 * Cine Lucero, in plan: a boulevard of wet setts with tram rails runs east–west across the middle of the block;
 * the cinema and the café's apartment block stand along its north side, a side street turns north at the east
 * corner, and a strip of pavement runs along the front edge.
 */
export const HALF = 10;
/** Top of the setts in the roadway. */
export const STREET_Y = 0.9;
/** Top of the pavement (a kerb's height above the road). */
export const WALK_Y = 1.06;
/** Kerb lines: the back pavement's edge, the front pavement's edge, the side street's west kerb. */
export const BACK_KERB = 0.3;
export const FRONT_KERB = 7.2;
export const SIDE_KERB = 7.6;
/** Building fronts along the boulevard. */
export const FACADE_Z = -3.5;
/** The cinema spans x0..x1; the café block x1..corner. */
export const CINE_X0 = -9.7;
export const CINE_X1 = 1.5;
export const CAFE_X0 = 1.75;
export const CORNER_X = 7.0;
export const BACK_Z = -9.8;
/** The cinema's centre line (the blade sign, the booth, the doors). */
export const CINE_MID = -4.1;
/** The marquee canopy: its span, how far it reaches out, its underside and top. */
export const MARQUEE = { x0: -8.1, x1: -0.1, z0: FACADE_Z, z1: -0.85, y0: WALK_Y + 3.0, y1: WALK_Y + 4.35 };
/** The café's awning. */
export const AWNING = { x0: 2.0, x1: 6.6, z1: -2.1, y: WALK_Y + 2.75 };
/** The café's room behind its windows (inside faces of its walls, floor to ceiling). */
export const CAFE_ROOM = { x0: CAFE_X0 + 0.14, x1: CORNER_X - 0.14, z0: FACADE_Z - 2.6, z1: FACADE_Z, y0: WALK_Y, y1: WALK_Y + 2.3 };
/** The newspaper kiosk on the front pavement (its centre; the hatch faces +z), and the telephone box. */
export const KIOSK = new THREE.Vector3(-4.3, WALK_Y, 8.45);
export const PHONE = new THREE.Vector3(-7.6, WALK_Y, 9.4);
/** The café's back door on the side street, with crates and a rain barrel. */
export const BACK_DOOR = new THREE.Vector3(CORNER_X, WALK_Y, -7.15);

/** Is (x, z) on the roadway (setts), as opposed to pavement? */
export function onRoad(x: number, z: number): boolean {
  if (z > BACK_KERB && z < FRONT_KERB) return true;
  return x > SIDE_KERB && z <= BACK_KERB;
}

/** Height of the ground at (x, z): road or pavement. */
export function groundY(x: number, z: number): number {
  return onRoad(x, z) ? STREET_Y : WALK_Y;
}

/** Positions of the practical lights, shared by the props that hold them and the halos round them. */
export const LAMP = {
  west: new THREE.Vector3(-6.4, WALK_Y + 4.1, 8.45),
  east: new THREE.Vector3(3.6, WALK_Y + 4.1, 8.45),
  corner: new THREE.Vector3(7.25, WALK_Y + 4.1, 0.05),
  marquee: new THREE.Vector3(CINE_MID, MARQUEE.y0 + 0.75, -0.2),
  soffit: new THREE.Vector3(CINE_MID, MARQUEE.y0 - 0.05, -2.2),
  blade: new THREE.Vector3(CINE_MID, WALK_Y + 8.8, -2.3),
  cafe: new THREE.Vector3(4.4, WALK_Y + 1.95, FACADE_Z - 1.25),
  kiosk: new THREE.Vector3(-4.3, WALK_Y + 2.12, 9.12),
  phone: new THREE.Vector3(-7.6, WALK_Y + 2.12, 9.4),
  door: new THREE.Vector3(CORNER_X + 0.2, WALK_Y + 2.55, -7.15),
  cup: new THREE.Vector3(CORNER_X + 0.55, WALK_Y + 3.9, -3.0),
  lobby: new THREE.Vector3(CINE_MID, WALK_Y + 2.4, -5.2),
};
