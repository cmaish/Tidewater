import { B, THREE, sitThighs, townsfolk, type Figure, type Townsfolk } from '../../common';
import { BENCH, HEARTH, SHELF, STILLS } from './distillery';
import { FLOOR, HARVEST, HARVESTER, SITE, h } from './terrain';
import { CHOP, MILL } from './yard';
import { WALL_TOP, WALL_Z } from './plants';

/**
 * The people of the palenque, all calacas in work clothes: the woodsman splitting hearts, the stoker kneeling at
 * a firebox, the master tasting the new spirit, an old man dozing on the bench, a woman tending the offering,
 * the miller walking behind his donkey, a boy on the wall, a harvester trimming an agave out on the terraces with
 * his coa, and the carter resting on the tail of his cart.
 */

const ease = (x: number) => x * x * (3 - 2 * x);
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const seg = (u: number, a: number, b: number) => clamp01((u - a) / (b - a));

function stick(len: number, rad: number, color: number, mat: THREE.Material): THREE.Mesh {
  return new THREE.Mesh(colored(new THREE.CylinderGeometry(rad, rad * 0.8, len, 6).translate(0, -len / 2, 0), color), mat);
}

function colored(g: THREE.BufferGeometry, c: number): THREE.BufferGeometry {
  const col = new THREE.Color(c);
  const n = g.attributes.position.count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([col.r, col.g, col.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}

export interface People {
  folk: Townsfolk;
  /** The miller's place round the mill, set by the mill's angle. */
  dust: () => THREE.Vector3 | undefined;
  update(t: number, dt: number, theta: number): void;
}

export function buildPeople(cart: { seat: THREE.Vector3; yaw: number }): People {
  const folk = townsfolk();
  const propMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0 });
  const mk = (g: THREE.BufferGeometry, c: number) => new THREE.Mesh(colored(g, c), propMat);
  let theta = 0;

  // --- The woodsman, splitting raw hearts with a heavy axe.
  const chopY = h(CHOP.x + 0.62, CHOP.z);
  const wood = folk.figure({ jacket: 0xe2dacb, trousers: 0xc8bfa8, hat: 'straw', hatColor: 0xc8a868, rolled: true }, CHOP.x + 0.66, chopY, CHOP.z, -Math.PI / 2);
  {
    const axe = new THREE.Group();
    const handle = mk(new THREE.CylinderGeometry(0.016, 0.02, 0.78, 6).translate(0, -0.33, 0), 0xa88458);
    const head = mk(new THREE.BoxGeometry(0.035, 0.1, 0.17).translate(0, -0.68, -0.05), 0x3a3836);
    const edge = mk(new THREE.BoxGeometry(0.02, 0.13, 0.03).translate(0, -0.68, -0.14), 0x9a9894);
    axe.add(handle, head, edge);
    axe.position.set(0, -0.27, 0.02);
    folk.attach(wood.bones[B.foreR], axe);
  }
  let lastU = 0;
  let impact = false;
  folk.animate((t) => {
    const f = wood;
    const b = f.bones;
    f.rest();
    const u = ((t + 0.4) / 2.7) % 1;
    impact = lastU < 0.6 && u >= 0.6;
    lastU = u;
    let arm: number;
    let sp: number;
    let knee = 0;
    if (u < 0.4) {
      const k = ease(seg(u, 0, 0.4));
      arm = -0.85 - k * 1.95;
      sp = 0.42 - k * 0.55;
    } else if (u < 0.52) {
      arm = -2.8 - seg(u, 0.4, 0.52) * 0.08;
      sp = -0.13;
    } else if (u < 0.6) {
      const k = seg(u, 0.52, 0.6);
      arm = -2.88 + k * k * 2.1;
      sp = -0.13 + k * k * 0.65;
      knee = k;
    } else {
      const k = seg(u, 0.6, 1);
      arm = -0.78 - ease(k) * 0.07;
      sp = 0.52 - ease(k) * 0.1;
      knee = 1 - ease(k);
    }
    b[B.armR].rotation.set(arm, 0, 0.3);
    b[B.armL].rotation.set(arm, 0, -0.3);
    b[B.foreR].rotation.set(-0.2, 0, 0.05);
    b[B.foreL].rotation.set(-0.2, 0, -0.05);
    b[B.spine].rotation.x = sp;
    b[B.chest].rotation.x = sp * 0.4;
    b[B.head].rotation.x = 0.2 + Math.max(0, sp) * 0.4;
    // feet apart, knees giving as the axe lands
    b[B.thighL].rotation.set(-0.15 - knee * 0.25, 0, 0.12);
    b[B.thighR].rotation.set(0.2 - knee * 0.25, 0, -0.12);
    b[B.shinL].rotation.x = 0.1 + knee * 0.4;
    b[B.shinR].rotation.x = 0.05 + knee * 0.4;
    b[B.root].position.y = -knee * 0.06;
  });
  const dustAt = new THREE.Vector3(CHOP.x + 0.05, chopY + 0.2, CHOP.z);

  // --- The stoker, kneeling at the west firebox, feeding it with a long stick.
  const sx = STILLS[0].x;
  const stoker = folk.figure({ jacket: 0x8a3a28, trousers: 0x3a3a48, hat: 'straw', hatColor: 0xb89860 }, sx + 0.05, FLOOR, HEARTH.z1 + 0.82, Math.PI);
  {
    const s = stick(1.05, 0.016, 0x6a5038, propMat);
    s.position.set(0, -0.26, 0.02);
    s.geometry.translate(0, 0.25, 0);
    folk.attach(stoker.bones[B.foreR], s);
  }
  folk.animate((t) => {
    const b = stoker.bones;
    stoker.rest();
    // kneeling: right knee down, left foot planted
    b[B.root].position.y = -0.45;
    b[B.thighL].rotation.x = -1.55;
    b[B.shinL].rotation.x = 1.6;
    b[B.thighR].rotation.x = -0.15;
    b[B.shinR].rotation.x = 1.75;
    const u = (t / 4.2) % 1;
    const push = u < 0.25 ? Math.sin((u / 0.25) * Math.PI) : 0;
    b[B.spine].rotation.x = 0.35 + push * 0.18;
    b[B.armR].rotation.set(-1.0 - push * 0.35, 0, 0.1);
    b[B.foreR].rotation.set(-0.35 + push * 0.25, 0, 0);
    b[B.armL].rotation.set(-0.5, 0, -0.15);
    b[B.foreL].rotation.set(-1.1, 0, 0);
    b[B.head].rotation.x = 0.25 + 0.05 * Math.sin(t * 0.5);
  });

  // --- The master, by the condenser, tasting the new spirit from a gourd cup.
  const master = folk.figure({ jacket: 0x46525e, trousers: 0x4a3a2a, hat: 'fedora', hatColor: 0x9a8a62, band: 0x3a2a1a }, 2.5, FLOOR, -5.35, 0.55);
  {
    const cup = mk(new THREE.SphereGeometry(0.06, 12, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), 0x6a1a14);
    cup.position.set(0, -0.3, 0.05);
    cup.rotation.x = Math.PI;
    folk.attach(master.bones[B.foreR], cup);
  }
  folk.animate((t) => {
    const b = master.bones;
    master.rest();
    const u = (t / 7.5) % 1;
    const sip = u > 0.55 && u < 0.85 ? Math.sin(seg(u, 0.55, 0.85) * Math.PI) : 0;
    const lift = ease(clamp01(sip * 1.6));
    b[B.armR].rotation.set(-0.35 - lift * 0.55, 0, 0.12);
    b[B.foreR].rotation.set(-1.25 - lift * 1.0, 0, -0.1);
    b[B.head].rotation.x = 0.15 - lift * 0.35;
    b[B.head].rotation.y = u < 0.5 ? Math.sin(t * 0.6) * 0.25 : 0;
    b[B.armL].rotation.set(0.05, 0, 0.45);
    b[B.foreL].rotation.set(-1.3, 0.3, 0);
    b[B.spine].rotation.x = -0.04;
    b[B.thighL].rotation.z = 0.06;
    b[B.thighR].rotation.z = -0.06;
  });

  // --- The old man dozing on the bench in the last of the sun.
  const by = h(BENCH.x, BENCH.z);
  const old = folk.figure({ jacket: 0x5a4a3a, trousers: 0xd0c6b0, hat: 'sombrero', hatColor: 0xb89660, band: 0x5a2a1a }, BENCH.x + 0.25, by, BENCH.z - 0.08, 0.05);
  let jerk = 0;
  folk.animate((t, dt) => {
    const b = old.bones;
    old.rest();
    b[B.root].position.y = 0.47 + 0.05 - 0.92;
    sitThighs(b, Math.PI / 2 - 0.15);
    b[B.thighL].rotation.z = 0.1;
    b[B.thighR].rotation.z = -0.1;
    const breath = Math.sin(t * 1.3);
    if ((t % 17) < dt) jerk = 1;
    jerk = Math.max(0, jerk - dt * 0.35);
    b[B.spine].rotation.x = 0.28 + breath * 0.015 - jerk * 0.1;
    b[B.chest].rotation.x = 0.1 + breath * 0.02;
    b[B.head].rotation.x = 0.55 - jerk * 0.5 + breath * 0.02;
    b[B.armL].rotation.set(-0.55, 0, 0.12);
    b[B.foreL].rotation.set(-0.7, 0, 0);
    b[B.armR].rotation.set(-0.55, 0, -0.12);
    b[B.foreR].rotation.set(-0.7, 0, 0);
  });

  // --- A woman at the offering, setting out marigolds.
  const woman = folk.figure({ jacket: 0xd8c8b0, trousers: 0, dress: 0x2a3e5e, ruffle: 0x6a2a3a, hat: 'rebozo', hatColor: 0x6a2a3a, scale: 0.95 }, SHELF.x + 0.42, FLOOR, SHELF.z + 0.58, -2.45);
  folk.animate((t) => {
    const b = woman.bones;
    woman.rest();
    const u = (t / 9) % 1;
    const reach = u > 0.2 && u < 0.5 ? Math.sin(seg(u, 0.2, 0.5) * Math.PI) : 0;
    b[B.armR].rotation.set(-0.5 - reach * 0.7, 0, -0.2);
    b[B.foreR].rotation.set(-1.3 + reach * 0.6, 0, 0);
    b[B.armL].rotation.set(-0.45, 0, 0.25);
    b[B.foreL].rotation.set(-1.4, 0, 0);
    b[B.spine].rotation.x = 0.1 + reach * 0.12;
    b[B.head].rotation.x = 0.35 + 0.05 * Math.sin(t * 0.4);
  });

  // --- The miller, walking behind the donkey with a switch.
  const miller = folk.figure({ jacket: 0xd4ccbc, trousers: 0x6a5a48, hat: 'straw', hatColor: 0xc0a060 }, SITE.mill.x, SITE.mill.y, SITE.mill.z, 0);
  {
    const s = stick(0.9, 0.009, 0x7a6040, propMat);
    s.position.set(0, -0.27, 0.02);
    s.rotation.x = -0.6;
    s.geometry.translate(0, 0.12, 0);
    folk.attach(miller.bones[B.foreR], s);
  }
  let walk = 0;
  const MR = MILL.path + 0.32;
  folk.animate((t, dt) => {
    const b = miller.bones;
    miller.rest();
    const a = theta - 0.42;
    const x = SITE.mill.x + Math.cos(a) * MR;
    const z = SITE.mill.z + Math.sin(a) * MR;
    walk += dt * 5.6;
    const sw = Math.sin(walk);
    miller.mesh.position.set(x, h(x, z) + Math.abs(Math.cos(walk)) * 0.015, z);
    miller.mesh.rotation.y = -a;
    b[B.thighL].rotation.x = sw * 0.32;
    b[B.thighR].rotation.x = -sw * 0.32;
    b[B.shinL].rotation.x = Math.max(0, -Math.sin(walk - 0.6)) * 0.5;
    b[B.shinR].rotation.x = Math.max(0, Math.sin(walk - 0.6)) * 0.5;
    b[B.armL].rotation.x = sw * 0.25;
    const flick = (t % 6.5) < 0.6 ? Math.sin(((t % 6.5) / 0.6) * Math.PI) : 0;
    b[B.armR].rotation.set(-0.5 - flick * 0.9, 0, -0.1);
    b[B.foreR].rotation.set(-0.6 + flick * 0.3, 0, 0);
    b[B.spine].rotation.x = 0.08;
    b[B.head].rotation.y = 0.25 + Math.sin(t * 0.3) * 0.2;
  });

  // --- A boy sitting on the wall, swinging his legs, watching the donkey go round.
  const kx = 0.9;
  const ky = h(kx, WALL_Z);
  const boy = folk.figure({ jacket: 0xc04a2a, trousers: 0x3a4a6a, hat: 'none', scale: 0.64 }, kx, ky, WALL_Z - 0.06, 0.25);
  folk.animate((t) => {
    const b = boy.bones;
    boy.rest();
    b[B.root].position.y = (WALL_TOP + 0.06) / 0.64 - 0.92;
    sitThighs(b, Math.PI / 2);
    b[B.shinL].rotation.x = Math.PI / 2 - 0.2 + 0.45 * Math.sin(t * 2.6);
    b[B.shinR].rotation.x = Math.PI / 2 - 0.2 + 0.45 * Math.sin(t * 2.6 + 2.2);
    b[B.armL].rotation.set(0.25, 0, 0.35);
    b[B.foreL].rotation.set(-0.3, 0, 0);
    b[B.armR].rotation.set(0.25, 0, -0.35);
    b[B.foreR].rotation.set(-0.3, 0, 0);
    b[B.spine].rotation.x = 0.1;
    // watch the donkey: turn toward the mill
    const dx = SITE.mill.x + Math.cos(theta) * MILL.path - kx;
    const dz = SITE.mill.z + Math.sin(theta) * MILL.path - WALL_Z;
    const want = Math.atan2(dx, dz) - 0.25;
    const look = Math.max(-1.2, Math.min(1.2, Math.atan2(Math.sin(want), Math.cos(want))));
    b[B.head].rotation.y = look * 0.6;
    b[B.chest].rotation.y = look * 0.3;
  });

  // --- The harvester, out on the second terrace, trimming the leaves off an agave with his coa.
  const harv = folk.figure(
    { jacket: 0xb8b0a0, trousers: 0x5a5040, hat: 'straw', hatColor: 0xd0b070, band: 0x6a2a1a, rolled: true },
    HARVESTER.x,
    HARVESTER.y,
    HARVESTER.z,
    Math.atan2(HARVEST.x - HARVESTER.x, HARVEST.z - HARVESTER.z),
  );
  {
    // the coa: a long handle with a round flat blade, held two-handed low down
    const coa = new THREE.Group();
    const handle = mk(new THREE.CylinderGeometry(0.014, 0.016, 1.5, 6).translate(0, -0.5, 0), 0xa88a5e);
    const blade = mk(new THREE.CylinderGeometry(0.09, 0.09, 0.006, 12).scale(1, 1, 0.8).translate(0, -1.28, 0.02), 0x8a8682);
    coa.add(handle, blade);
    coa.position.set(0, -0.27, 0.03);
    folk.attach(harv.bones[B.foreR], coa);
  }
  folk.animate((t) => {
    const b = harv.bones;
    harv.rest();
    const u = (t / 1.9) % 1;
    // lift … strike … recover
    const lift = u < 0.45 ? ease(seg(u, 0, 0.45)) : u < 0.58 ? 1 - ease(seg(u, 0.45, 0.58)) : 0;
    b[B.spine].rotation.x = 0.55 - lift * 0.25;
    b[B.chest].rotation.x = 0.15;
    b[B.head].rotation.x = 0.25;
    b[B.armR].rotation.set(-0.7 - lift * 0.8, 0, 0.15);
    b[B.foreR].rotation.set(-0.25 - lift * 0.3, 0, 0);
    b[B.armL].rotation.set(-0.9 - lift * 0.7, 0, -0.25);
    b[B.foreL].rotation.set(-0.5, 0, 0);
    b[B.thighL].rotation.set(-0.35, 0, 0.1);
    b[B.shinL].rotation.x = 0.45;
    b[B.thighR].rotation.set(0.15, 0, -0.08);
    b[B.shinR].rotation.x = 0.2;
    b[B.root].position.y = -0.06;
  });

  // --- The carter, sitting on the tail of his cart, hat pushed back, a drink in his hand.
  const carter = folk.figure({ jacket: 0x6a7a5a, trousers: 0x3a3428, shirt: 0xd8d0c0, hat: 'sombrero', hatColor: 0xc8aa70, band: 0x2a1a10 }, cart.seat.x, cart.seat.y, cart.seat.z, cart.yaw + Math.PI);
  {
    const cup = mk(new THREE.CylinderGeometry(0.03, 0.025, 0.07, 10).translate(0, -0.035, 0), 0x9a5a3a);
    cup.position.set(0, -0.3, 0.04);
    folk.attach(carter.bones[B.foreR], cup);
  }
  folk.animate((t) => {
    const b = carter.bones;
    carter.rest();
    b[B.root].position.y = -0.92 + 0.02;
    sitThighs(b, Math.PI / 2 - 0.05);
    b[B.thighL].rotation.z = 0.12;
    b[B.thighR].rotation.z = -0.1;
    b[B.shinL].rotation.x = Math.PI / 2 - 0.3 + 0.12 * Math.sin(t * 0.9);
    b[B.shinR].rotation.x = Math.PI / 2 - 0.1;
    const u = (t / 8.5) % 1;
    const sip = u > 0.6 && u < 0.82 ? Math.sin(seg(u, 0.6, 0.82) * Math.PI) : 0;
    b[B.spine].rotation.x = 0.12 - sip * 0.06;
    b[B.armR].rotation.set(-0.35 - sip * 0.5, 0, 0.18);
    b[B.foreR].rotation.set(-1.1 - sip * 0.9, 0, 0);
    b[B.armL].rotation.set(0.2, 0, 0.35);
    b[B.foreL].rotation.set(-0.4, 0, 0);
    b[B.head].rotation.x = -0.1 - sip * 0.3;
    b[B.head].rotation.y = 0.35 * Math.sin(t * 0.21);
  });

  const figures: Figure[] = [wood, stoker, master, old, woman, miller, boy, harv, carter];
  void figures;
  return {
    folk,
    dust: () => (impact ? dustAt : undefined),
    update(t, dt, th) {
      theta = th;
      folk.update(t, dt);
    },
  };
}
