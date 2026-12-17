import { THREE, M, Props, rod } from '../../common';
import { LANDING, h } from './terrain';

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** A rope ladder: two ropes from `top` down to `bottom` (`width` apart, across `side`), wooden rungs every `step`. */
export function ropeLadder(P: Props, top: THREE.Vector3, bottom: THREE.Vector3, side: THREE.Vector3, width = 0.4, step = 0.3): void {
  const s = side.clone().setY(0).normalize().multiplyScalar(width / 2);
  const len = top.distanceTo(bottom);
  const n = Math.max(2, Math.floor(len / step));
  const sag = (t: number) => Math.sin(t * Math.PI) * 0.04;
  for (const k of [-1, 1]) {
    let prev = top.clone().addScaledVector(s, k);
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      const p = top.clone().lerp(bottom, t).addScaledVector(s, k * (1 - sag(t)));
      P.rope.add(rod(prev, p, 0.011), null, { color: 0x8a7656 });
      prev = p;
    }
  }
  for (let i = 1; i < n; i++) {
    const t = i / n;
    const c = top.clone().lerp(bottom, t);
    P.wood.add(rod(c.clone().addScaledVector(s, -1.05), c.clone().addScaledVector(s, 1.05), 0.018), null, { color: 0x6a5238 });
  }
}

/**
 * The hidden landing: a deck of rough planks on stilts in the mud under the cliff, with mooring posts at its
 * front, a rope ladder down to the water, and a lantern on a pole at its corner. Returns the lantern's position.
 */
export function buildLanding(P: Props): { lantern: THREE.Vector3 } {
  const { x0, x1, z0, z1, y } = LANDING;
  const T = 0.04;
  // planks across the deck (along z), a little uneven
  const n = Math.round((x1 - x0) / 0.19);
  for (let i = 0; i < n; i++) {
    const x = x0 + (i + 0.5) * ((x1 - x0) / n);
    const w = 0.16 + Math.sin(i * 4.7) * 0.015;
    const short = i % 5 === 2 ? 0.12 : 0;
    P.wood.add(new THREE.BoxGeometry(w, T, z1 - z0 - short + 0.08).translate(0, -T / 2, short / 2), M(x, y + Math.sin(i * 2.3) * 0.006, (z0 + z1) / 2, Math.sin(i * 3.1) * 0.015, 0, Math.sin(i * 5.3) * 0.02), {
      color: new THREE.Color(0x7a6448).multiplyScalar(0.75 + 0.3 * Math.abs(Math.sin(i * 1.9))),
      uv: 2,
      uvOffset: i * 0.37,
    });
  }
  // bearers under the planks, along x
  for (const z of [z0 + 0.12, (z0 + z1) / 2, z1 - 0.12]) P.wood.add(new THREE.BoxGeometry(x1 - x0 + 0.2, 0.12, 0.1).translate(0, -T - 0.06, 0), M((x0 + x1) / 2, y, z), { color: 0x5a4632, uv: 2 });
  // stilts: down into the mud; the front ones stand proud of the deck as mooring posts
  const xs = [x0 + 0.08, x0 + (x1 - x0) * 0.36, x0 + (x1 - x0) * 0.68, x1 - 0.08];
  const posts: THREE.Vector3[] = [];
  for (const x of xs)
    for (const [z, up] of [
      [z0 + 0.12, 0.0],
      [z1 - 0.06, 0.38],
    ] as const) {
      const g = Math.min(h(x, z), 0.2) - 0.3;
      const top = y + up - (up ? 0 : T + 0.12);
      P.wood.add(new THREE.CylinderGeometry(0.06, 0.07, top - g, 7).translate(0, (top - g) / 2, 0), M(x, g, z, x * 3), { color: 0x4e3e2c, uv: 2 });
      if (up) posts.push(v(x, top, z));
    }
  // cross braces between the front stilts
  for (let i = 0; i < xs.length - 1; i++) {
    const z = z1 - 0.09;
    const a = v(xs[i], y - 0.2, z);
    const b = v(xs[i + 1], Math.max(h(xs[i + 1], z), -0.3) + 0.1, z);
    P.wood.add(rod(i % 2 ? b.clone().setX(xs[i]) : a, i % 2 ? a.clone().setX(xs[i + 1]) : b, 0.035), null, { color: 0x4a3a28 });
  }
  // the rope ladder at the left end, down to the water
  ropeLadder(P, v(x0 + 0.55, y, z1 + 0.02), v(x0 + 0.58, -0.12, z1 + 0.22), v(1, 0, 0), 0.36, 0.26);
  // the lantern pole at the front right corner, a lantern hung off its arm
  const pole = v(x1 - 0.08, y, z1 - 0.06);
  P.wood.add(new THREE.CylinderGeometry(0.035, 0.045, 1.3, 6).translate(0, 0.65, 0), M(pole.x, pole.y + 0.38, pole.z), { color: 0x4e3e2c });
  P.wood.add(rod(v(pole.x, y + 1.58, pole.z), v(pole.x - 0.45, y + 1.62, pole.z + 0.05), 0.022), null, { color: 0x4e3e2c });
  const lantern = v(pole.x - 0.4, y + 1.08, pole.z + 0.05);
  P.lantern(lantern.x, lantern.y, lantern.z, { lit: true, hang: true, intensity: 3.2 });
  // odds and ends on the deck: a coil, an oar, a bucket
  P.coil(x0 + 0.35, y, z0 + 0.35, { r: 0.22 });
  P.oar(x0 + 0.25, y + 0.02, z0 + 0.7, { ry: 0.08, len: 2.2 });
  P.bucket(x1 - 0.3, y, z0 + 0.3);
  return { lantern: lantern.clone().add(v(0, 0.3, 0)) };
}

/**
 * A lookout's platform lashed among a mangrove's branches: boards on two bearers, a rail on its open sides, braces
 * down to the trunk and a rope ladder to the mud. `c` is the centre of its deck; it faces `ry`.
 */
export function buildPlatform(P: Props, c: THREE.Vector3, ry: number, trunk: THREE.Vector3): void {
  const m = M(c.x, c.y, c.z, ry);
  const W = 1.25;
  for (let i = 0; i < 7; i++) P.wood.add(new THREE.BoxGeometry(W / 7 - 0.015, 0.035, W).translate(-W / 2 + (i + 0.5) * (W / 7), -0.0175, 0), m, { color: new THREE.Color(0x7a6448).multiplyScalar(0.8 + 0.2 * Math.sin(i * 2.1)), uv: 2 });
  for (const s of [-1, 1]) P.wood.add(new THREE.BoxGeometry(W + 0.2, 0.08, 0.08).translate(0, -0.08, s * (W / 2 - 0.1)), m, { color: 0x5a4632, uv: 2 });
  // rail on the front and right; posts at the corners
  const corner = (sx: number, sz: number, y = 0) => v(sx * W / 2, y, sz * W / 2).applyMatrix4(m);
  for (const [sx, sz] of [
    [1, 1],
    [1, -1],
    [-1, 1],
  ])
    P.wood.add(rod(corner(sx, sz, -0.05), corner(sx, sz, 0.95), 0.03), null, { color: 0x5a4632 });
  P.wood.add(rod(corner(1, 1, 0.9), corner(1, -1, 0.9), 0.025), null, { color: 0x5a4632 });
  P.wood.add(rod(corner(-1, 1, 0.9), corner(1, 1, 0.9), 0.025), null, { color: 0x5a4632 });
  P.rope.add(rod(corner(1, 1, 0.5), corner(1, -1, 0.5), 0.012), null, { color: 0x8a7656 });
  // braces from the bearers down to the trunk
  for (const s of [-1, 1]) P.wood.add(rod(v(0, -0.1, s * (W / 2 - 0.1)).applyMatrix4(m), trunk.clone().add(v(0, -0.9, 0)), 0.035), null, { color: 0x4e3e2c });
  // the ladder from the open back corner to the mud
  const top = corner(-1, -0.2, 0);
  const foot = top.clone().add(v(0, 0, 0)).setY(Math.max(h(top.x, top.z), -0.2) - 0.05);
  foot.add(v(-0.25, 0, 0).applyAxisAngle(v(0, 1, 0), ry));
  foot.y = Math.max(h(foot.x, foot.z), -0.2) - 0.05;
  ropeLadder(P, top, foot, v(0, 0, 1).applyAxisAngle(v(0, 1, 0), ry), 0.34, 0.3);
}
