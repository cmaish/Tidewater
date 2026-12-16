import { THREE } from '../../common';

/** The plaza's cobbles and the market hall's floor (a step up). */
export const GROUND = 1.0;
export const FLOOR = 1.15;

/** The hall: walls at x0/x1 (west/east) and z0/z1 (back/front); eaves and ridge heights; the ridge runs along z. */
export const HALL = { x0: -9.0, x1: 1.0, z0: -9.4, z1: -0.8, eave: 6.1, ridge: 9.55, ridgeX: -4.0 };
/** Roof height over x (the inside of the glass). */
export const roofY = (x: number) => HALL.eave + (HALL.ridge - HALL.eave) * (1 - Math.abs(x - HALL.ridgeX) / ((HALL.x1 - HALL.x0) / 2));

/** The column lines (and trusses) along the hall, front to back. */
export const BAY_Z = [-0.8, -2.52, -4.24, -5.96, -7.68, -9.4];
/** The bay with the delivery door on the east side. */
export const DOOR_BAY = 1;
/** The delivery door's opening along z (front and back jambs). */
export const DOOR_Z = { zf: BAY_Z[DOOR_BAY] - 0.1, zb: BAY_Z[DOOR_BAY + 1] + 0.1 };

/** Toward the sun: just risen in the east, a little south (about 11.6° up). */
export const SUN_DIR = new THREE.Vector3(0.95, 0.2, -0.22).normalize();
export const SUN_COLOR = new THREE.Color(1.0, 0.7, 0.45);

/** Where things stand (shared between the builders and the townsfolk). */
export const SPOT = {
  fountain: new THREE.Vector3(4.7, GROUND, 3.7),
  truckRear: new THREE.Vector3(-6.7, GROUND, 1.7),
  atole: new THREE.Vector3(2.75, GROUND, 0.9),
  dog: new THREE.Vector3(6.45, GROUND, 4.35),
  cart: new THREE.Vector3(-1.7, GROUND, 1.75),
  tree: new THREE.Vector3(-8.7, GROUND, 8.5),
};

export const HALL_GLSL = /* glsl */ `
float hallRoof(float x) { return ${HALL.eave.toFixed(3)} + ${(HALL.ridge - HALL.eave).toFixed(3)} * (1.0 - abs(x - (${HALL.ridgeX.toFixed(3)})) / ${((HALL.x1 - HALL.x0) / 2).toFixed(3)}); }
/** 1 well inside the hall (under the roof, within the walls), 0 outside. */
float hallInside(vec3 p) {
  float ix = smoothstep(${(HALL.x0 - 0.12).toFixed(3)}, ${(HALL.x0 + 0.12).toFixed(3)}, p.x) * (1.0 - smoothstep(${(HALL.x1 - 0.12).toFixed(3)}, ${(HALL.x1 + 0.12).toFixed(3)}, p.x));
  float iz = smoothstep(${(HALL.z0 - 0.12).toFixed(3)}, ${(HALL.z0 + 0.12).toFixed(3)}, p.z) * (1.0 - smoothstep(${(HALL.z1 - 0.15).toFixed(3)}, ${(HALL.z1 + 0.25).toFixed(3)}, p.z));
  float iy = 1.0 - smoothstep(hallRoof(p.x) - 0.1, hallRoof(p.x) + 0.04, p.y);
  return ix * iz * iy;
}
`;
