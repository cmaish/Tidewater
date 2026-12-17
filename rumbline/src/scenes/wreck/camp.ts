import { THREE, Batch, M, Props, buildRocks, lamp, lathe, rod, sailTexture, type Rig, type Halos } from '../../common';
import { h } from './terrain';

/**
 * The salvagers' camp on the cay: a lean-to of old sailcloth on a ridge pole between two forked sticks, its back
 * pegged down to the sand; a ring of stones with the fire in it and a coffee pot on a flat stone; two bedrolls and
 * a blanket; and laid out on a tarpaulin what the reef has given back so far: the ship's bell, a little swivel
 * gun, a chest of coins, bottles, a lantern, a pewter plate or two.
 */
export interface Camp {
  group: THREE.Group;
  pickables: THREE.Object3D[];
  /** Where the fire burns (for the smoke and the cook), and where the coffee pot stands. */
  fire: THREE.Vector3;
  pot: THREE.Vector3;
  /** The ridge pole's west end (a parrot perches there). */
  perch: THREE.Vector3;
  light(rig: Rig, halos: Halos): void;
}

export function buildCamp(P: Props): Camp {
  const group = new THREE.Group();
  const pickables: THREE.Object3D[] = [];
  const at = (x: number, z: number, dy = 0) => new THREE.Vector3(x, h(x, z) + dy, z);

  // --- the lean-to, its open side to the fire (facing south-west, toward the camera and the wreck)
  const c = at(6.0, 4.15);
  const ry = 2.85;
  const toW = (lx: number, ly: number, lz: number) => new THREE.Vector3(lx, ly, lz).applyAxisAngle(new THREE.Vector3(0, 1, 0), ry).add(c);
  const wood = 0x6a5034;
  const span = 2.3;
  const ridgeH = 1.45;
  // forked sticks and the ridge pole
  const fork = (lx: number) => {
    const foot = toW(lx, 0, 0);
    foot.y = h(foot.x, foot.z) - 0.1;
    const top = toW(lx, ridgeH + 0.05, 0);
    P.wood.add(rod(foot, top, 0.045, 0.04, 6), null, { color: wood });
    // the fork's two tines
    P.wood.add(rod(top.clone().add(new THREE.Vector3(0, -0.12, 0)), toW(lx + 0.08, ridgeH + 0.2, 0.04), 0.025, 0.02, 5), null, { color: wood });
    P.wood.add(rod(top.clone().add(new THREE.Vector3(0, -0.12, 0)), toW(lx - 0.07, ridgeH + 0.19, -0.04), 0.025, 0.02, 5), null, { color: wood });
  };
  fork(-span / 2);
  fork(span / 2);
  P.wood.add(rod(toW(-span / 2 - 0.25, ridgeH + 0.07, 0), toW(span / 2 + 0.2, ridgeH + 0.07, 0), 0.04, 0.04, 6), null, { color: 0x5a4028 });
  // the cloth: from over the ridge pole down to the sand behind, sagging between, with a short flap in front
  {
    const nx = 14;
    const ny = 8;
    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    const back = 1.25;
    for (let j = 0; j <= ny; j++) {
      const v = j / ny;
      for (let i = 0; i <= nx; i++) {
        const u = i / nx;
        const lx = (u - 0.5) * (span + 0.5);
        // from 0.25 in front of the ridge (a little flap), over it, down to the pegs behind
        const lz = -0.25 + v * (back + 0.25);
        let ly = v < 0.14 ? ridgeH + 0.08 - (0.14 - v) * 1.6 : ridgeH + 0.08 - (lz / back) * (ridgeH - 0.02);
        ly -= Math.sin(Math.PI * u) * Math.sin(Math.PI * Math.min(1, v * 1.1)) * 0.12;
        const p = toW(lx, 0, lz);
        const ground = h(p.x, p.z);
        p.y = Math.max(ground + 0.03, c.y + ly);
        pos.push(p.x, p.y, p.z);
        uv.push(u * 1.6, v * 1.1);
      }
    }
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const a = j * (nx + 1) + i;
        idx.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    const tex = sailTexture(41, 0.9);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    const cloth = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: tex, color: 0xd8c8a8, roughness: 0.95, side: THREE.DoubleSide }));
    cloth.castShadow = cloth.receiveShadow = true;
    group.add(cloth);
    pickables.push(cloth);
    // pegs and guy lines at the back corners
    for (const s of [-1, 1]) {
      const peg = toW(s * (span / 2 + 0.25), 0, back + 0.25);
      peg.y = h(peg.x, peg.z);
      P.wood.add(rod(peg.clone().add(new THREE.Vector3(0, -0.1, 0)), peg.clone().add(new THREE.Vector3(0, 0.18, 0)), 0.02, 0.015, 4), null, { color: 0x8a6a48 });
    }
  }

  // --- under the lean-to: two bedrolls and a blanket thrown open, a sea chest as a table
  const blanket = new Batch();
  for (const [lx, lz, col] of [
    [-0.55, 0.65, 0x6a3a2a],
    [0.5, 0.75, 0x3a4a5a],
  ] as const) {
    const p = toW(lx, 0, lz);
    p.y = h(p.x, p.z) + 0.1;
    blanket.add(new THREE.CapsuleGeometry(0.11, 0.62, 4, 10).rotateZ(Math.PI / 2), M(p.x, p.y, p.z, ry + 0.08), { color: col });
    // the rope round it
    for (const k of [-0.2, 0.2]) blanket.add(new THREE.TorusGeometry(0.115, 0.012, 4, 12).rotateY(Math.PI / 2), M(p.x + Math.cos(ry) * k, p.y, p.z - Math.sin(ry) * k, ry + 0.08), { color: 0x8a7050 });
  }
  {
    // a blanket spread on the sand, rumpled
    const p = toW(0.1, 0, 0.2);
    const g = new THREE.PlaneGeometry(1.1, 0.75, 10, 7).rotateX(-Math.PI / 2);
    const pp = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pp.count; i++) {
      const wx = p.x + pp.getX(i) * Math.cos(ry) + pp.getZ(i) * Math.sin(ry);
      const wz = p.z - pp.getX(i) * Math.sin(ry) + pp.getZ(i) * Math.cos(ry);
      pp.setY(i, h(wx, wz) - p.y + 0.025 + Math.sin(pp.getX(i) * 9) * Math.cos(pp.getZ(i) * 7) * 0.02);
    }
    g.computeVertexNormals();
    blanket.add(g, M(p.x, p.y, p.z, ry), { color: 0x9a3a2a, shade: (q, _n, c) => c.multiplyScalar(Math.sin(q.x * 18) > 0.6 ? 0.7 : 1) });
  }
  const blankets = blanket.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), true, true);
  group.add(blankets);

  // --- the fire: a ring of stones, charred ends, the flames; a coffee pot on a flat stone at its edge
  const fire = at(5.62, 5.3);
  const stones: Parameters<typeof buildRocks>[0] = [];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const x = fire.x + Math.cos(a) * 0.36;
    const z = fire.z + Math.sin(a) * 0.36;
    stones.push({ x, y: h(x, z) + 0.02, z, r: 0.1 + (i % 3) * 0.02, sy: 0.7, kind: 'granite', seed: 30 + i });
  }
  const flat = { x: fire.x + 0.55, z: fire.z - 0.12 };
  stones.push({ x: flat.x, y: h(flat.x, flat.z) + 0.02, z: flat.z, r: 0.16, sy: 0.4, kind: 'granite', seed: 49 });
  const ring = buildRocks(stones, 0);
  group.add(ring);
  for (let i = 0; i < 5; i++) {
    const a = i * 1.26;
    const p0 = fire.clone().add(new THREE.Vector3(Math.cos(a) * 0.3, 0.03, Math.sin(a) * 0.3));
    const p1 = fire.clone().add(new THREE.Vector3(Math.cos(a) * 0.04, 0.12, Math.sin(a) * 0.04));
    P.wood.add(rod(p0, p1, 0.035, 0.03, 5), null, { color: i % 2 ? 0x2a1a10 : 0x3a2414 });
  }
  P.glow.add(new THREE.SphereGeometry(0.16, 10, 6).scale(1, 0.3, 1), M(fire.x, fire.y + 0.04, fire.z), { color: 0xff7a2a });
  P.flames.add(fire.clone().add(new THREE.Vector3(0, 0.16, 0)), 3.4);
  P.flames.add(fire.clone().add(new THREE.Vector3(0.06, 0.12, -0.04)), 2.4);
  P.flames.add(fire.clone().add(new THREE.Vector3(-0.07, 0.11, 0.05)), 2.0);
  // the coffee pot: a tapered tin pot with a lid, a spout and a bail handle, blackened at the bottom
  const pot = new THREE.Vector3(flat.x, h(flat.x, flat.z) + 0.08, flat.z);
  P.iron.add(lathe([[0, 0], [0.075, 0], [0.07, 0.12], [0.05, 0.17], [0.03, 0.18], [0.03, 0.2], [0.0, 0.21]], 14), M(pot.x, pot.y, pot.z), { color: 0x4a4a48, shade: (p, _n, c) => c.multiplyScalar(p.y < pot.y + 0.04 ? 0.35 : 1) });
  P.iron.add(new THREE.CylinderGeometry(0.008, 0.015, 0.11, 5).rotateZ(-0.9), M(pot.x + 0.08, pot.y + 0.09, pot.z), { color: 0x4a4a48 });
  P.iron.add(new THREE.TorusGeometry(0.06, 0.004, 4, 12, Math.PI), M(pot.x, pot.y + 0.17, pot.z, 0.5), { color: 0x2a2a28 });
  // tin cups by it
  for (const [dx, dz] of [
    [0.2, -0.12],
    [0.26, 0.1],
  ])
    P.iron.add(new THREE.CylinderGeometry(0.03, 0.026, 0.06, 10, 1, true), M(pot.x + dx, h(pot.x + dx, pot.z + dz) + 0.03, pot.z + dz), { color: 0x8a8a86 });

  // --- the salvage, laid out on a tarpaulin west of the lean-to
  const tarp = at(3.45, 3.95);
  P.cloth.add(new THREE.PlaneGeometry(2.3, 1.5, 6, 4).rotateX(-Math.PI / 2), M(tarp.x, tarp.y + 0.03, tarp.z, 0.25), { color: 0x6a6650 });
  // the ship's bell: bronze, green with the sea, on a short gallows of driftwood
  {
    const bp = new THREE.Vector3(tarp.x - 0.65, tarp.y, tarp.z - 0.35);
    P.wood.add(rod(bp.clone().add(new THREE.Vector3(-0.3, 0, 0)), bp.clone().add(new THREE.Vector3(-0.3, 0.75, 0)), 0.035, 0.03, 5), null, { color: 0x9a8a72 });
    P.wood.add(rod(bp.clone().add(new THREE.Vector3(0.3, 0, 0)), bp.clone().add(new THREE.Vector3(0.3, 0.75, 0)), 0.035, 0.03, 5), null, { color: 0x9a8a72 });
    P.wood.add(rod(bp.clone().add(new THREE.Vector3(-0.38, 0.75, 0)), bp.clone().add(new THREE.Vector3(0.38, 0.75, 0)), 0.035, 0.035, 5), null, { color: 0x9a8a72 });
    P.gold.add(lathe([[0.0, 0.0], [0.17, 0.0], [0.16, 0.03], [0.12, 0.12], [0.1, 0.26], [0.085, 0.3], [0.03, 0.33], [0.0, 0.33]], 18), M(bp.x, bp.y + 0.33, bp.z), {
      color: 0xa0782e,
      shade: (p, _n, cc) => cc.lerp(new THREE.Color(0x4a8a6a), Math.max(0, Math.min(0.75, (p.y - bp.y - 0.33) * -4 + Math.sin(p.x * 40) * 0.2 + 0.2))),
    });
    P.iron.add(new THREE.SphereGeometry(0.035, 8, 6), M(bp.x, bp.y + 0.3, bp.z), { color: 0x3a3a38 });
    P.iron.add(new THREE.TorusGeometry(0.035, 0.01, 4, 10), M(bp.x, bp.y + 0.7, bp.z), { color: 0x3a3a38 });
  }
  P.cannon(tarp.x + 0.15, tarp.y + 0.02, tarp.z - 0.2, { carriage: false, ry: 1.9, s: 0.55, color: 0x4a5a48 });
  P.chest(tarp.x + 0.75, tarp.y + 0.03, tarp.z + 0.1, { open: true, coins: true, ry: -0.5, s: 0.85 });
  for (let i = 0; i < 5; i++) P.bottle(tarp.x - 0.4 + i * 0.13, tarp.y + 0.03, tarp.z + 0.45 + (i % 2) * 0.06, { lying: i % 3 === 0, ry: i * 0.7, color: [0x2a5a3a, 0x3a4a2a, 0x5a3a1a][i % 3] });
  P.lantern(tarp.x - 0.15, tarp.y + 0.03, tarp.z + 0.5, { lit: false, s: 0.9 });
  P.anchor(tarp.x - 1.6, tarp.y, tarp.z + 0.6, { lying: true, ry: 0.4, s: 0.55 });
  // pewter plates in a stack
  for (let i = 0; i < 4; i++) P.iron.add(new THREE.CylinderGeometry(0.11, 0.09, 0.012, 14), M(tarp.x + 0.35, tarp.y + 0.04 + i * 0.013, tarp.z + 0.55, 0, (i - 2) * 0.03), { color: 0x9a9890 });
  // the salvagers' own things: a water keg, a bucket, a coil, oars against the palm
  P.keg(6.75, h(6.75, 3.75), 3.75, { ry: 0.4 });
  P.bucket(4.75, h(4.75, 5.15), 5.15);
  P.coil(6.85, h(6.85, 4.95), 4.95, { r: 0.26 });
  P.sack(7.25, h(7.25, 4.3), 4.3, { ry: 0.6 });
  P.sack(7.05, h(7.05, 4.62), 4.62, { ry: 2.1, s: 0.85 });

  const perch = toW(-span / 2 - 0.2, ridgeH + 0.12, 0);
  const fireLight = fire.clone().add(new THREE.Vector3(0, 0.3, 0));
  return {
    group,
    pickables: [...pickables, blankets, ring],
    fire,
    pot,
    perch,
    light(rig, halos) {
      lamp(rig, fireLight, { intensity: 5, halos, halo: 1.3, haloStrength: 0.22, color: 0xff9a4a });
    },
  };
}
