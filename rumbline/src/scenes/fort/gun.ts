import { THREE, B, Batch, Halos, Smoke, cannonParts, pose, reach, smooth, soldier, aimAlong, type Figure, type Materials, type Rig, type SharedUniforms, type Townsfolk } from '../../common';

/**
 * The evening gun: one gun on the south face, its crew of three and the officer who gives the word. Every 26
 * seconds it fires a blank at the sun going down: the gunner puts his linstock to the vent while the others turn
 * away with their hands over their ears; a flash lights the stone, a great white puff rolls out over the water and
 * drifts away east, the gun leaps back on its trucks; then they sponge and ram, haul it out again on the tackles,
 * and wait for the next.
 */

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
export const PERIOD = 26;
/** Shifts the cycle so the first shot comes about 8 seconds in. */
const OFFSET = 18;
const RECOIL = 1.05;

/** Where the evening gun is in its round (0 is the shot), seconds. */
export function gunPhase(t: number): number {
  return (((t + OFFSET) % PERIOD) + PERIOD) % PERIOD;
}
const MUZZLE = 0.91;

export interface EveningGun {
  group: THREE.Group;
  pickables: THREE.Object3D[];
  smoke: Smoke;
  /** 0…1 brightness of the flash this frame (the scene can brighten other things by it). */
  flash(): number;
  update(t: number, dt: number): void;
}

const ease = (x: number) => 1 - (1 - Math.min(1, Math.max(0, x))) ** 3;

function staff(len: number, r: number, color: number, head?: THREE.Object3D): THREE.Group {
  const g = new THREE.Group();
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.9, r, len, 7).translate(0, len / 2, 0), new THREE.MeshStandardMaterial({ color, roughness: 0.7 }));
  m.castShadow = true;
  g.add(m);
  if (head) {
    head.position.y = len;
    g.add(head);
  }
  return g;
}

export function buildEveningGun(o: { mats: Materials; shared: SharedUniforms; rig: Rig; halos: Halos; folk: Townsfolk; at: { p: THREE.Vector3; ry: number } }): EveningGun {
  const { mats, shared, rig, halos, folk } = o;
  const group = new THREE.Group();
  const pickables: THREE.Object3D[] = [];

  // the gun's own frame (it doesn't move) and the gun itself (it recoils along −z of the frame)
  const frame = new THREE.Object3D();
  frame.position.copy(o.at.p);
  frame.rotation.y = o.at.ry;
  frame.updateMatrixWorld(true);
  const gl = (x: number, y: number, z: number) => frame.localToWorld(V(x, y, z));
  const gun = new THREE.Group();
  gun.position.copy(o.at.p);
  gun.rotation.y = o.at.ry;
  group.add(gun);
  {
    const wood = new Batch();
    const iron = new Batch();
    cannonParts(wood, iron, new THREE.Matrix4(), { carriage: true, elev: 0.03, s: 1.12 });
    const w = wood.mesh(mats.surface('planks', 0xffffff, { roughness: 0.8 }), true, true);
    const i = iron.mesh(mats.plain(0xffffff, 0.45, 0.65), true, true);
    gun.add(w, i);
    pickables.push(w, i);
  }
  const MZ = MUZZLE * 1.12;
  const AXIS = 0.45 * 1.12 + 0.02;

  // the muzzle flame: a short bright cone that shows for a tenth of a second
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.85, 10, 1, true).rotateX(-Math.PI / 2).translate(0, 0, 0.42), mats.glow(0xffb45a, 14));
  flame.position.set(0, AXIS, MZ);
  flame.visible = false;
  gun.add(flame);
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 8), mats.glow(0xffe0a0, 20));
  core.position.set(0, AXIS, MZ + 0.15);
  core.visible = false;
  gun.add(core);

  // the light of it: a point light at the muzzle that lives only while the flash does
  let flashLevel = 0;
  const flashAt = gl(0, AXIS, MZ + 0.7);
  rig.point('evening-gun', flashAt, 0xffb870, 140, 1.6, { flicker: () => flashLevel, distance: 22 });
  halos.add(flashAt.clone(), [1.0, 0.72, 0.42], 1.2, 3.2, () => flashLevel);

  // the smoke: big white puffs thrown out of the muzzle along the line of fire, then drifting east on the breeze
  const smoke = new Smoke(shared, rig.fx, 70, V(0.32, 0.03, 0.04));
  const dir = new THREE.Vector3(0, 0.04, 1).applyAxisAngle(V(0, 1, 0), o.at.ry).normalize();
  const muzzleWorld = gl(0, AXIS, MZ);
  let since = 99;
  smoke.add({
    at: () => (since < 0.6 ? muzzleWorld.clone().addScaledVector(dir, 0.4 + since * 4.5).add(V(Math.sin(since * 40) * 0.25, since * 0.5, Math.cos(since * 31) * 0.25)) : undefined),
    rate: 80,
    size: 1.0,
    life: 10,
    alpha: 0.9,
    color: [1.45, 1.22, 1.0],
    rise: 0.14,
    grow: 5.0,
  });
  // the touch-hole's own little jet of smoke straight up
  smoke.add({ at: () => (since < 0.3 ? gl(0, AXIS + 0.2, -0.4 * 1.12 - RECOIL * ease(since / 0.22)) : undefined), rate: 30, size: 0.18, life: 4, alpha: 0.7, color: [0.9, 0.9, 0.9], rise: 0.6, grow: 3 });
  group.add(smoke.mesh);

  // --- The crew ---------------------------------------------------------------------------------------------------
  const wood = 0x8a6a48;
  // the linstock: a staff with a forked iron head that holds the smouldering match
  const matchTip = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), mats.glow(0xff7a2a, 10));
  const fork = new THREE.Group();
  const forkIron = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.008, 4, 10, Math.PI).rotateZ(Math.PI), mats.plain(0x2a2622, 0.5, 0.7));
  forkIron.position.y = 0.02;
  matchTip.position.set(0.04, 0.03, 0);
  fork.add(forkIron, matchTip);
  const linstock = staff(1.05, 0.018, wood, fork);
  group.add(linstock);
  // the rammer: a long staff with a wooden head
  const rammerHead = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.22, 12).translate(0, 0.11, 0), new THREE.MeshStandardMaterial({ color: 0x6a4a30, roughness: 0.8 }));
  rammerHead.castShadow = true;
  const rammer = staff(1.8, 0.022, wood, rammerHead);
  group.add(rammer);
  // the spyglass: brass and leather, drawn out to its full length
  const glass = new THREE.Group();
  {
    const brass = new THREE.MeshStandardMaterial({ color: 0xc8a048, roughness: 0.3, metalness: 0.9 });
    const leather = new THREE.MeshStandardMaterial({ color: 0x3a2618, roughness: 0.7 });
    const seg = (r: number, z0: number, z1: number, m: THREE.Material) => {
      const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, z1 - z0, 10).rotateX(Math.PI / 2).translate(0, 0, (z0 + z1) / 2), m);
      c.castShadow = true;
      glass.add(c);
    };
    seg(0.016, 0, 0.12, brass);
    seg(0.021, 0.12, 0.24, brass);
    seg(0.028, 0.24, 0.44, leather);
    seg(0.032, 0.42, 0.46, brass);
  }
  group.add(glass);
  // a sponge bucket beside the gun
  {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.12, 0.28, 12).translate(0, 0.14, 0), new THREE.MeshStandardMaterial({ color: 0x5a4028, roughness: 0.8 }));
    b.position.copy(gl(-0.95, 0, 0.3));
    b.castShadow = true;
    group.add(b);
  }

  const place = (style: ReturnType<typeof soldier>, x: number, z: number, ryLocal: number): Figure => {
    const p = gl(x, 0, z);
    return folk.figure(style, p.x, p.y, p.z, o.at.ry + ryLocal);
  };
  const gunner = place(soldier(21), -0.82, -0.55, Math.PI / 2);
  const loader = place(soldier(22), 0.5, 0.0, -Math.PI / 2);
  const mate = place(soldier(23), -0.78, 0.18, Math.PI / 2);
  // the officer, at the parapet beside the gun, facing the sunset
  const offP = gl(-0.3, 0, -2.1);
  const officer = folk.figure(soldier(30, true), offP.x, offP.y, offP.z, -1.2);

  const cyc = gunPhase;
  const recoilAt = (u: number) => (u < 0.22 ? RECOIL * ease(u / 0.22) : u < 10 ? RECOIL : u < 15 ? RECOIL * (1 - smooth(10, 15, u)) : 0);
  const toFig = (f: Figure, p: THREE.Vector3) => f.mesh.worldToLocal(p.clone());
  const toW = (f: Figure, p: THREE.Vector3) => f.mesh.localToWorld(p.clone());
  // the sponge-and-ram strokes, the tackle haul, the turn-away before the shot and the flinch after it
  const ramming = (u: number) => smooth(2.4, 3.2, u) * (1 - smooth(9.0, 9.8, u));
  const hauling = (u: number) => smooth(9.6, 10.2, u) * (1 - smooth(15, 15.6, u));
  const brace = (u: number) => smooth(23.4, 24.2, u) + (u < 2.5 ? 1 - smooth(1.2, 2.5, u) : 0);
  const flinch = (u: number) => (u < 2 ? Math.exp(-u * 3) * smooth(0, 0.06, u) : 0);

  // tackle ropes for running out: ring bolts in the parapet's face, ropes to the men's hands
  const ropeMat = new THREE.MeshStandardMaterial({ color: 0xb8a078, roughness: 0.9 });
  const ropes = [0, 1].map(() => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1, 5).translate(0, 0.5, 0), ropeMat);
    m.castShadow = true;
    group.add(m);
    return m;
  });
  const rings = [gl(0.62, 0.35, 0.42), gl(-0.62, 0.35, 0.42)];
  const rope = (m: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3, on: boolean) => {
    m.visible = on;
    if (!on) return;
    m.position.copy(a);
    const d = b.clone().sub(a);
    m.scale.set(1, d.length(), 1);
    m.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize());
  };

  folk.animate((t) => {
    const u = cyc(t);
    since = u;
    flashLevel = u < 0.5 ? Math.exp(-u * 13) * smooth(0, 0.015, u) : 0;
    flame.visible = u < 0.12;
    core.visible = u < 0.09;
    if (flame.visible) flame.scale.setScalar(0.6 + u * 6);
    const rec = recoilAt(u);
    gun.position.copy(gl(0, 0, -rec));
    (matchTip.material as THREE.MeshStandardMaterial).emissiveIntensity = 8 + 6 * Math.max(0, Math.sin(t * 2.7)) ** 6;

    const vent = gl(0, AXIS + 0.15, -0.42 * 1.12 - rec);

    // the gunner: linstock upright at his side, then out at arm's length to the vent, his face turned away
    {
      const f = gunner;
      f.rest();
      pose.idle(f, t, 1);
      f.mesh.updateMatrixWorld(true);
      const k = smooth(22.6, 24.6, u) * (u > 20 ? 1 : 0) + (u < 2 ? 1 - smooth(0.25, 1.6, u) : 0);
      const b = f.bones;
      b[B.spine].rotation.x = 0.1 * k - 0.12 * flinch(u);
      b[B.chest].rotation.y = 0.15 * k;
      b[B.head].rotation.y = -0.6 * k;
      b[B.head].rotation.x = 0.1 * k;
      // rest: grip by the hip, butt on the stone; firing: the tip on the vent
      const restGrip = V(-0.24, 0.98, 0.12);
      const restButt = V(-0.26, 0.02, 0.14);
      const ventF = toFig(f, vent);
      const fireGrip = V(-0.14, 1.12, 0.32);
      const grip = restGrip.clone().lerp(fireGrip, k);
      const tipDir = ventF.clone().sub(fireGrip).normalize();
      const butt = restButt.clone().lerp(fireGrip.clone().addScaledVector(tipDir, -0.25), k);
      reach(f, 'R', grip, { elbow: V(-0.8, -0.4, -0.3), roll: -0.2 });
      f.hold('R');
      b[B.armL].rotation.z = 0.12;
      b[B.armL].rotation.x = 0.4 * k;
      const gw = toW(f, grip);
      const bw = toW(f, butt);
      aimAlong(linstock, bw, bw.clone().add(gw.clone().sub(bw).normalize().multiplyScalar(1)), 'y');
    }

    // the loader: rammer stood against the parapet; then sponging and ramming at the muzzle; then on the tackle
    {
      const f = loader;
      f.rest();
      const r = ramming(u);
      const hl = hauling(u);
      const br = brace(u);
      const fl = flinch(u);
      if (hl > 0.01) {
        f.mesh.rotation.y = o.at.ry + THREE.MathUtils.lerp(-Math.PI / 2, -0.15, hl);
        f.mesh.position.copy(gl(THREE.MathUtils.lerp(0.5, 0.72, hl), 0, THREE.MathUtils.lerp(0.0, -0.45, hl)));
        f.mesh.updateMatrixWorld(true);
        const from = toFig(f, rings[0]);
        const to = V(-0.1, 0.5, -1.2);
        pose.haul(f, t, from, to);
        rope(ropes[0], rings[0], toW(f, V(-0.02, 0.95, 0.0)), true);
      } else {
        const rr = ramming(u);
        f.mesh.rotation.y = o.at.ry - Math.PI / 2;
        f.mesh.position.copy(gl(THREE.MathUtils.lerp(0.5, 0.45, rr), 0, THREE.MathUtils.lerp(0.0, 0.22, rr)));
        f.mesh.updateMatrixWorld(true);
        rope(ropes[0], rings[0], rings[0], false);
        pose.idle(f, t, 2);
        const b = f.bones;
        if (r > 0.01) {
          const stroke = 0.5 + 0.5 * Math.sin((u - 3) * 2.6);
          const depth = 0.25 + 0.35 * stroke;
          b[B.spine].rotation.x = 0.55 * r;
          b[B.chest].rotation.x = 0.3 * r;
          b[B.head].rotation.x = -0.35 * r;
          b[B.thighL].rotation.x = -0.45 * r;
          b[B.shinL].rotation.x = 0.55 * r;
          b[B.thighR].rotation.x = -0.15 * r;
          b[B.shinR].rotation.x = 0.35 * r;
          b[B.hips].position.y -= 0.1 * r;
          const head = gl(0, AXIS, MZ - rec - depth);
          const end = gl(0, AXIS + 0.02, MZ - rec - depth + 1.8);
          aimAlong(rammer, end, head, 'y');
          // rammer staff is along y from `end` to `head`; the hands grip it near the muzzle
          const h1 = gl(0, AXIS, MZ - rec - depth + 0.68);
          const h2 = gl(0, AXIS, MZ - rec - depth + 0.95);
          reach(f, 'R', toFig(f, h1), { elbow: V(-0.6, -0.6, -0.4), roll: -0.3 });
          reach(f, 'L', toFig(f, h2), { elbow: V(0.6, -0.6, -0.4), roll: 0.3 });
          f.hold('L');
          f.hold('R');
        } else {
          // the rammer leans on the parapet's inner face
          aimAlong(rammer, gl(1.02, 0.02, 0.22), gl(1.06, 1.82, 0.46), 'y');
          b[B.spine].rotation.x = -0.1 * fl - 0.1 * br;
          b[B.head].rotation.y = 0.7 * br;
          b[B.head].rotation.x = 0.25 * br;
          b[B.spine].rotation.z = 0.12 * br;
          if (br > 0.02) {
            reach(f, 'L', V(0.15, 1.65, 0.0).lerp(V(0.25, 0.9, 0.05), 1 - br), { elbow: V(1, 0.7, -0.1), roll: 0.2 });
            reach(f, 'R', V(-0.15, 1.65, 0.0).lerp(V(-0.25, 0.9, 0.05), 1 - br), { elbow: V(-1, 0.7, -0.1), roll: -0.2 });
          }
        }
      }
    }

    // the mate: a hand on the sponge bucket, then the other tackle, then turned away from the shot
    {
      const f = mate;
      f.rest();
      const hl = hauling(u);
      const br = brace(u);
      const fl = flinch(u);
      if (hl > 0.01) {
        f.mesh.rotation.y = o.at.ry + THREE.MathUtils.lerp(Math.PI / 2, 0.15, hl);
        f.mesh.position.copy(gl(-0.78, 0, THREE.MathUtils.lerp(0.18, -0.4, hl)));
        f.mesh.updateMatrixWorld(true);
        const from = toFig(f, rings[1]);
        pose.haul(f, t + 0.4, from, V(0.1, 0.5, -1.2));
        rope(ropes[1], rings[1], toW(f, V(0.02, 0.95, 0.0)), true);
      } else {
        f.mesh.rotation.y = o.at.ry + Math.PI / 2;
        f.mesh.position.copy(gl(-0.78, 0, 0.18));
        f.mesh.updateMatrixWorld(true);
        rope(ropes[1], rings[1], rings[1], false);
        pose.idle(f, t, 3);
        const b = f.bones;
        const look = ramming(u);
        b[B.head].rotation.x = 0.2 * look;
        b[B.spine].rotation.x = -0.1 * fl - 0.08 * br;
        b[B.head].rotation.y = -0.8 * br;
        b[B.spine].rotation.z = -0.1 * br;
        if (br > 0.02) {
          reach(f, 'L', V(0.15, 1.65, 0.0).lerp(V(0.25, 0.9, 0.05), 1 - br), { elbow: V(1, 0.7, -0.1), roll: 0.2 });
          reach(f, 'R', V(-0.15, 1.65, 0.0).lerp(V(-0.25, 0.9, 0.05), 1 - br), { elbow: V(-1, 0.7, -0.1), roll: -0.2 });
        } else {
          b[B.armL].rotation.z = 0.08;
          b[B.armR].rotation.z = -0.08;
        }
      }
    }

    // the officer: the glass to his eye watching the sun touch the sea, then his sword arm up for the word
    {
      const f = officer;
      f.rest();
      pose.idle(f, t, 4);
      const b = f.bones;
      const up = smooth(12.5, 13.5, u) * (1 - smooth(21.2, 22.0, u));
      const order = smooth(22.2, 22.8, u) * (u > 20 ? 1 : 0) + (u < 0.6 ? 1 - smooth(0.2, 0.6, u) : 0);
      b[B.head].rotation.y *= 1 - up;
      b[B.head].rotation.x = 0.04 * (1 - up) - 0.03 * up;
      b[B.spine].rotation.x = -0.05 * flinch(u);
      f.mesh.updateMatrixWorld(true);
      if (up > 0.01) {
        const eye = V(-0.035, 1.6, 0.13);
        const far = V(-0.035, 1.6 - 0.02, 0.58);
        const e = V(-0.18, 1.18, 0.12).lerp(eye, up);
        const fz = V(-0.2, 1.0, 0.3).lerp(far, up);
        reach(f, 'R', e.clone().lerp(fz, 0.25), { elbow: V(-1, -0.4, 0.1), roll: -0.2 });
        reach(f, 'L', e.clone().lerp(fz, 0.75), { elbow: V(0.8, -0.6, 0.1), roll: 0.2 });
        f.hold('L');
        f.hold('R');
        aimAlong(glass, toW(f, e), toW(f, fz), 'z');
      } else {
        // the glass tucked under the left arm, the right arm raised for the order
        const a = V(0.24, 1.08, 0.08);
        const c = V(0.2, 1.22, -0.26);
        aimAlong(glass, toW(f, c), toW(f, a), 'z');
        reach(f, 'L', V(0.22, 1.02, 0.1), { elbow: V(1, -0.3, -0.2), roll: 0.3 });
        f.hold('L');
        if (order > 0.01) reach(f, 'R', V(-0.32, 1.25, 0.2).lerp(V(-0.4, 1.95, 0.22), order), { elbow: V(-1, 0, -0.3), roll: -0.4 });
        else b[B.armR].rotation.z = -0.1;
      }
    }
  });

  return {
    group,
    pickables,
    smoke,
    flash: () => flashLevel,
    update(t, dt) {
      smoke.update(t, dt);
    },
  };
}
