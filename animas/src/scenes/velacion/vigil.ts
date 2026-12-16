import { THREE, B, Batch, Halos, M, Smoke, lathe, rng, sitThighs, type Townsfolk } from '../../common';
import { stringed } from './folk';
import type { Props } from './props';
import { ground, walkZ } from './terrain';

/**
 * More of the living: a second family at their grave — the grandfather on a stool with his guitar, the
 * grandmother cradling a candle in a jar, a small girl waving a sparkler that spits stars — a flower seller at the
 * gate with her arms full of marigolds, and a man walking the middle terrace with a smoking clay censer.
 */
export interface VigilSpots {
  /** Foot of the second family's grave (on the walk), and which way the grave lies from it (yaw toward it). */
  family: THREE.Vector3;
  /** Where the flower seller stands, outside the gate. */
  seller: THREE.Vector3;
}

const HAND = new THREE.Vector3(0, -0.25, 0.02);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export interface Vigil {
  /** Where the sparkler's tip is now (for its light). */
  spark: THREE.Vector3;
}

export function buildVigil(folk: Townsfolk, p: Props, halos: Halos, smoke: Smoke, s: VigilSpots): Vigil {
  const { attach, animate } = folk;
  const r = rng(5150);
  const wood = new THREE.MeshStandardMaterial({ color: 0xa06a34, roughness: 0.35 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x2a1a10, roughness: 0.5 });
  // one vertex-coloured material for the small things they hold, each merged into a single mesh
  const held = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
  const one = (b: Batch) => new THREE.Mesh(b.geometry(), held);

  // --- The second family -------------------------------------------------------------------------------------------
  const cx = s.family.x;
  const cz = s.family.z;
  {
    const bw = 1.4;
    const bd = 0.9;
    const bg = new THREE.PlaneGeometry(bw, bd, 10, 7).rotateX(-Math.PI / 2);
    const pos = bg.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i) + cx - 0.15;
      const z = pos.getZ(i) + cz;
      pos.setXYZ(i, x, ground(x, z) + 0.018 + Math.sin(x * 8) * Math.sin(z * 9) * 0.006, z);
    }
    bg.computeVertexNormals();
    const uv = bg.attributes.uv as THREE.BufferAttribute;
    // the other half of the weave, so the two blankets differ
    for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * 0.5 + 0.5);
    p.blankets.add(bg, null, { color: 0xd8c8f0 });
    // a thermos of coffee, a basket of bread under a cloth, a bottle
    const bx = cx - 0.55;
    p.wood.add(lathe([[0, 0], [0.12, 0], [0.15, 0.12], [0.14, 0.13], [0, 0.11]], 12), M(bx, ground(bx, cz - 0.15) + 0.02, cz - 0.15), { color: 0xb08a50 });
    p.linen(bx, ground(bx, cz - 0.15) + 0.13, cz - 0.15, 0.6, 0.26, 0.26);
    p.iron.add(new THREE.CylinderGeometry(0.035, 0.035, 0.22, 10).translate(0, 0.11, 0), M(cx - 0.3, ground(cx - 0.3, cz + 0.25) + 0.02, cz + 0.25), { color: 0x2a6a4a });
    p.bottle(cx - 0.12, cz + 0.32, ground(cx - 0.12, cz + 0.32) + 0.02, 1);
    p.drinks(cx + 0.05, ground(cx + 0.05, cz + 0.28) + 0.02, cz + 0.28, 0.3);
  }
  // a stool for the grandfather
  const stoolX = cx + 0.78;
  const stoolZ = cz + 0.1;
  const sy = ground(stoolX, stoolZ);
  p.wood.add(new THREE.CylinderGeometry(0.16, 0.16, 0.04, 14), M(stoolX, sy + 0.4, stoolZ), { color: 0x7a5232 });
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + 0.4;
    p.wood.add(new THREE.CylinderGeometry(0.014, 0.018, 0.42, 5).translate(0, 0.21, 0), M(stoolX + Math.cos(a) * 0.1, sy - 0.01, stoolZ + Math.sin(a) * 0.1, 0, Math.cos(a) * 0.12, -Math.sin(a) * 0.12), { color: 0x5a3a22 });
  }
  const grandpa = folk.figure({ jacket: 0x4a3a2e, trousers: 0x2a2622, shirt: 0xe8e2d4, hat: 'straw', hatColor: 0xcaa870, band: 0x5a1a12, sugar: 0xffd200 }, stoolX, sy + 0.46 - 0.92, stoolZ, Math.PI - 0.5);
  const guitar = stringed(wood, dark, 1);
  guitar.position.set(-0.2, -0.07, 0.19);
  guitar.rotation.set(0.1, 0, -1.2);
  attach(grandpa.bones[B.spine], guitar);
  const grandma = folk.figure({ jacket: 0, trousers: 0, dress: 0x2a3a5a, ruffle: 0x6a1a22, hat: 'rebozo', hatColor: 0x5a2a3a, sugar: 0x2ec4d0, scale: 0.93 }, cx - 0.05, ground(cx - 0.05, cz) - 0.8 * 0.93, cz, Math.PI + 0.2);
  const jar = new THREE.Group();
  jar.add(new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.035, 0.13, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.9, 0.12, 0.1).multiplyScalar(2.2) })));
  jar.position.copy(HAND).add(new THREE.Vector3(0.03, -0.05, 0.05));
  attach(grandma.bones[B.foreR], jar);
  const jarHalo = halos.add(new THREE.Vector3(0, -50, 0), [1.0, 0.35, 0.2], 0.4, 0.5);
  // she stands at the blanket's end, turned to her grandparents and the grave, half toward the gate
  const girl = folk.figure({ jacket: 0, trousers: 0, dress: 0xd04a7a, ruffle: 0xf0e0c0, hat: 'flowers', hatColor: 0x3a1a20, sugar: 0xff8a00, scale: 0.55 }, cx - 0.95, ground(cx - 0.95, cz + 0.3), cz + 0.3, Math.PI / 2 - 0.35);
  // the sparkler: a wire in her hand, a tip that burns and throws stars
  const stick = new THREE.Group();
  const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.3, 4).translate(0, -0.15, 0), new THREE.MeshStandardMaterial({ color: 0x3a3a3a, roughness: 0.4, metalness: 0.6 }));
  stick.add(wire);
  const tipMark = new THREE.Object3D();
  tipMark.position.y = -0.3;
  stick.add(tipMark);
  stick.position.copy(HAND);
  stick.rotation.x = -0.5;
  attach(girl.bones[B.foreR], stick);

  const spark = new THREE.Vector3(0, -50, 0);
  const core = halos.add(new THREE.Vector3(0, -50, 0), [1.0, 0.85, 0.6], 0.6, 0.3);
  const glowBig = halos.add(new THREE.Vector3(0, -50, 0), [1.0, 0.7, 0.4], 0.2, 1.1);
  const stars = Array.from({ length: 12 }, () => ({ i: halos.add(new THREE.Vector3(0, -50, 0), [1.0, 0.8, 0.5], 0, 0.045), p: new THREE.Vector3(), v: new THREE.Vector3(), age: r() * 0.4, life: 0.25 + r() * 0.2 }));
  const jp = new THREE.Vector3();

  animate((t, dt) => {
    // grandfather: on his stool, guitar across his knee, strumming, singing to them, nodding the beat
    {
      const b = grandpa.bones;
      grandpa.rest();
      sitThighs(b, 1.45);
      b[B.thighL].rotation.z = 0.15;
      b[B.thighR].rotation.z = -0.12;
      b[B.thighL].rotation.y = 0.1;
      b[B.spine].rotation.x = 0.12;
      const beat = t * 2.0 * Math.PI;
      b[B.armL].rotation.set(-0.75, 0, 0.5);
      b[B.foreL].rotation.set(-1.15, 0, 0.2);
      b[B.armR].rotation.set(-0.45, 0, -0.15);
      b[B.foreR].rotation.set(-1.3 + Math.sin(beat * 2) * 0.14, 0, 0.45 + Math.sin(beat * 2) * 0.08);
      b[B.head].rotation.set(-0.1 + Math.sin(beat) * 0.05, -0.25 + Math.sin(t * 0.3) * 0.2, Math.sin(t * 0.7) * 0.06);
      b[B.shinR].rotation.x = 1.45 - Math.max(0, Math.sin(beat)) * 0.1;
    }
    // grandmother: legs folded to one side, the jar in both hands in her lap, rocking a little to the song
    {
      const b = grandma.bones;
      grandma.rest();
      sitThighs(b, 2.3);
      b[B.thighL].rotation.y = -0.45;
      b[B.thighR].rotation.y = -0.3;
      b[B.thighR].rotation.z = -0.15;
      b[B.spine].rotation.x = 0.12 + Math.sin(t * 1.0) * 0.03;
      b[B.spine].rotation.z = Math.sin(t * 1.0) * 0.04;
      b[B.armR].rotation.set(-0.35, 0, 0.12);
      b[B.foreR].rotation.set(-1.2, 0, -0.5);
      b[B.armL].rotation.set(-0.35, 0, -0.12);
      b[B.foreL].rotation.set(-1.2, 0, 0.5);
      b[B.head].rotation.set(0.25, 0.15 + Math.sin(t * 0.25) * 0.15, Math.sin(t * 1.0) * 0.05);
      jar.getWorldPosition(jp);
      halos.set(jarHalo, jp, 0.32 + Math.sin(t * 9 + 1) * 0.04);
    }
    // the girl: draws slow loops in the air with the sparkler, watching it
    {
      const b = girl.bones;
      girl.rest();
      const a = t * 1.6;
      b[B.armR].rotation.set(-1.7 + Math.sin(a) * 0.45, 0, -0.25 + Math.cos(a) * 0.35);
      b[B.foreR].rotation.set(-0.35 + Math.cos(a) * 0.15, 0, 0);
      b[B.armL].rotation.set(-0.3, 0, 0.25);
      b[B.foreL].rotation.set(-0.8, 0, 0);
      b[B.spine].rotation.y = -0.15;
      b[B.head].rotation.set(-0.15 + Math.sin(a) * 0.12, -0.25 + Math.cos(a) * 0.2, 0);
      b[B.thighL].rotation.x = Math.max(0, Math.sin(t * 0.8)) * 0.12;
      b[B.shinL].rotation.x = Math.max(0, Math.sin(t * 0.8)) * 0.2;
      girl.mesh.updateMatrixWorld(true);
      tipMark.getWorldPosition(spark);
      halos.set(core, spark, 0.45 + r() * 0.35);
      halos.set(glowBig, spark, 0.14 + r() * 0.06);
      for (const st of stars) {
        st.age += dt;
        if (st.age > st.life) {
          st.age = 0;
          st.life = 0.2 + r() * 0.25;
          st.p.copy(spark);
          st.v.set(r() - 0.5, r() - 0.3, r() - 0.5).normalize().multiplyScalar(0.5 + r() * 0.9);
        }
        st.v.y -= dt * 1.5;
        st.p.addScaledVector(st.v, dt);
        halos.set(st.i, st.p, (1 - st.age / st.life) * 0.9);
      }
    }
  });

  // --- The flower seller at the gate --------------------------------------------------------------------------------
  {
    const q = s.seller;
    const seller = folk.figure({ jacket: 0, trousers: 0, dress: 0x3a5a3a, ruffle: 0xe8dcc0, hat: 'rebozo', hatColor: 0x8a2a1a, sugar: 0xff2e88 }, q.x, q.y, q.z, -0.55);
    // an armful of marigolds, cradled in the left arm
    const bloom = new THREE.IcosahedronGeometry(0.06, 1);
    const af = new Batch();
    for (let k = 0; k < 9; k++) af.add(bloom, M((r() - 0.5) * 0.12, 0.05 + r() * 0.08, (r() - 0.5) * 0.1 + 0.08), { color: new THREE.Color().setHSL(0.07 + r() * 0.04, 0.95, 0.45) });
    for (let k = 0; k < 4; k++) af.add(new THREE.CylinderGeometry(0.006, 0.006, 0.17, 4).translate(0, -0.03, 0), M((k - 1.5) * 0.025, 0.02, 0.06, 0, 0.5 + k * 0.08, (k - 1.5) * 0.1), { color: 0x3a5a22 });
    const armful = one(af);
    armful.position.copy(HAND).add(new THREE.Vector3(-0.02, 0.05, 0.06));
    armful.rotation.set(0.3, 0, -0.9);
    attach(seller.bones[B.foreL], armful);
    // a single bunch held out in the right hand now and then
    const bb = new Batch();
    for (let k = 0; k < 3; k++) bb.add(bloom, M((k - 1) * 0.05, -0.06 - (k % 2) * 0.03, 0.04, 0, 0, 0, 0.8), { color: 0xff8a10 });
    const bunch = one(bb);
    bunch.position.copy(HAND);
    attach(seller.bones[B.foreR], bunch);
    // a crate of bunches beside her
    const kx = q.x + 0.45;
    const kz = q.z - 0.1;
    const ky = q.y;
    p.wood.add(new THREE.BoxGeometry(0.4, 0.22, 0.3).translate(0, 0.11, 0), M(kx, ky, kz, 0.3), { color: 0x9a7a4a });
    for (let k = 0; k < 10; k++) p.flowers.add(new THREE.Vector3(kx + (r() - 0.5) * 0.3, ky + 0.25 + r() * 0.06, kz + (r() - 0.5) * 0.2), 0.8);
    animate((t) => {
      const b = seller.bones;
      seller.rest();
      const c = (t % 11) / 11;
      const offer = c > 0.55 && c < 0.85 ? Math.sin(((c - 0.55) / 0.3) * Math.PI) : 0;
      bunch.visible = true;
      b[B.armL].rotation.set(-0.5, 0, -0.2);
      b[B.foreL].rotation.set(-1.4, 0, -0.75);
      b[B.armR].rotation.set(-0.25 - offer * 1.05, 0, -0.1 - offer * 0.2);
      b[B.foreR].rotation.set(-0.5 - offer * 0.3, 0, 0.1);
      b[B.spine].rotation.y = 0.15 * Math.sin(t * 0.3);
      b[B.head].rotation.set(0.05, Math.sin(t * 0.37) * 0.5 - offer * 0.3, Math.sin(t * 0.21) * 0.05);
      // weight on one hip
      b[B.hips].rotation.z = 0.04;
      b[B.thighR].rotation.x = -0.08;
      b[B.shinR].rotation.x = 0.16;
    });
  }

  // --- A man with a censer of copal, walking the middle terrace -----------------------------------------------------
  {
    const man = folk.figure({ jacket: 0x2a3440, trousers: 0x24221e, shirt: 0xd8d0c0, hat: 'fedora', hatColor: 0x3a3430, band: 0x1a1a1a }, 0, 0, 0, 0);
    const cb = new Batch();
    cb.add(lathe([[0, 0], [0.03, 0], [0.025, 0.03], [0.06, 0.05], [0.075, 0.09], [0.07, 0.095], [0, 0.08]], 12), null, { color: 0x9a5a34 });
    cb.add(new THREE.CylinderGeometry(0.012, 0.014, 0.16, 6).rotateZ(Math.PI / 2).translate(0.1, 0.05, 0), null, { color: 0x8a4a2a });
    const censer = new THREE.Group();
    const embers = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.4, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.32, 0.06).multiplyScalar(5) }));
    embers.position.y = 0.075;
    censer.add(one(cb), embers);
    const holder = new THREE.Group();
    holder.add(censer);
    censer.position.set(-0.17, -0.08, 0);
    censer.scale.setScalar(1.25);
    holder.position.copy(HAND);
    attach(man.bones[B.foreR], holder);
      const mouth = new THREE.Vector3(0, -50, 0);
    smoke.add({ at: () => mouth, rate: 4, size: 0.1, life: 7, alpha: 0.42, color: [1.45, 1.25, 1.05], rise: 0.16, grow: 4.5 });
    const ember = halos.add(new THREE.Vector3(0, -50, 0), [1.0, 0.45, 0.15], 0.35, 0.35);
    const x0 = -4.8;
    const x1 = 2.4;
    const stops = [-3.5, 1.9, -2.2];
    let x = 0.5;
    let dir = -1;
    let wait = 0;
    let lastStop = NaN;
    let heading = -Math.PI / 2;
    let step = 0;
    animate((t, dt) => {
      if (wait > 0) wait -= dt;
      else {
        x += dir * dt * 0.3;
        step += dt * 5.4;
        if (x < x0 || x > x1) {
          x = Math.min(x1, Math.max(x0, x));
          dir = -dir;
          wait = 2;
        }
        for (const sx of stops)
          if (Math.abs(x - sx) < 0.03 && lastStop !== sx) {
            lastStop = sx;
            wait = 7;
          }
      }
      const walking = wait <= 0;
      const z = walkZ(2, x) + 0.1;
      // at a stop he turns to the grave (uphill, -z) and swings the censer over it
      const want = walking ? (dir > 0 ? Math.PI / 2 : -Math.PI / 2) : Math.PI;
      heading += wrap(want - heading) * Math.min(1, dt * 3);
      man.mesh.position.set(x, ground(x, z) + (walking ? Math.abs(Math.sin(step)) * 0.015 : 0), z);
      man.mesh.rotation.y = heading;
      const b = man.bones;
      man.rest();
      if (walking) {
        const sw = Math.sin(step);
        b[B.thighL].rotation.x = sw * 0.3;
        b[B.thighR].rotation.x = -sw * 0.3;
        b[B.shinL].rotation.x = Math.max(0, Math.sin(step - 0.6)) * 0.45;
        b[B.shinR].rotation.x = Math.max(0, -Math.sin(step - 0.6)) * 0.45;
        b[B.armL].rotation.set(-sw * 0.3, 0, 0.08);
        b[B.foreL].rotation.set(-0.3, 0, 0);
      } else {
        b[B.armL].rotation.set(-0.25, 0, 0.1);
        b[B.foreL].rotation.set(-1.2, 0, -0.4);
      }
      // the censer arm: held out a little, swung gently forward and back, harder at a stop
      const swing = Math.sin(t * (walking ? 2.4 : 1.6)) * (walking ? 0.15 : 0.45);
      b[B.armR].rotation.set(-0.45 + swing, 0, -0.38);
      b[B.foreR].rotation.set(-0.55 + swing * 0.3, 0, 0);
      holder.rotation.x = -swing * 0.5 + 0.55;
      b[B.head].rotation.set(walking ? 0.05 : 0.3, 0, 0);
      b[B.spine].rotation.x = walking ? 0.04 : 0.12;
      man.mesh.updateMatrixWorld(true);
      embers.getWorldPosition(mouth);
      halos.set(ember, mouth, 0.3 + Math.sin(t * 6) * 0.05);
      mouth.y += 0.03;
    });
  }

  return { spark };
}
