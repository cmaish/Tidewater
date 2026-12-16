import { THREE, B, Halos, M, lathe, sitThighs, townsfolk, type Figure, type Townsfolk } from '../../common';
import type { Props } from './props';
import { ground, walkZ } from './terrain';

/**
 * The living at the vigil, all calacas: a family on a blanket at their grave, a woman dressing a grave with
 * marigolds, a man lighting a row of candles, an old woman at prayer, two children with sugar skulls, three
 * musicians strolling the middle terrace, and a dog that goes where it likes.
 */
export interface Spots {
  /** Family's grave foot, the marigold grave, the candle grave, the prayer grave (local helpers from the graves). */
  family: THREE.Vector3;
  flowers: THREE.Vector3;
  candles: THREE.Vector3;
  prayer: THREE.Vector3;
}

const HAND = new THREE.Vector3(0, -0.25, 0.02);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export function buildFolk(p: Props, halos: Halos, s: Spots): Townsfolk {
  const folk = townsfolk();
  const { attach, animate } = folk;
  const r = p.r;
  const sitAt = (f: Figure, x: number, z: number, drop: number, scale = 1) => {
    f.mesh.position.set(x, ground(x, z) - drop * scale, z);
  };
  const instrumentMat = (c: number, rough = 0.4) => new THREE.MeshStandardMaterial({ color: c, roughness: rough });
  const wood = instrumentMat(0x9a6030, 0.35);
  const dark = instrumentMat(0x2a1a10, 0.5);

  // --- The family: mother and father sitting on a blanket at the foot of the grave, their child with a skull -----
  {
    const g = s.family;
    // the blanket, draped over the lumpy ground
    const bw = 1.5;
    const bd = 1.0;
    const bg = new THREE.PlaneGeometry(bw, bd, 10, 7).rotateX(-Math.PI / 2);
    const pos = bg.attributes.position as THREE.BufferAttribute;
    const cx = g.x + 0.05;
    const cz = g.z + 0.95;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i) + cx;
      const z = pos.getZ(i) + cz;
      pos.setXYZ(i, x, ground(x, z) + 0.018 + Math.sin(x * 9) * Math.sin(z * 7) * 0.006, z);
    }
    bg.computeVertexNormals();
    p.blankets.add(bg, null, { color: 0xffffff });
    // a basket and a pot of coffee on the blanket
    p.wood.add(lathe([[0, 0], [0.13, 0], [0.16, 0.13], [0.15, 0.14], [0, 0.12]], 12), M(cx + 0.55, ground(cx + 0.55, cz - 0.2) + 0.02, cz - 0.2), { color: 0xb08a50 });
    for (let k = 0; k < 4; k++) p.flowers.add(new THREE.Vector3(cx + 0.55 + (r() - 0.5) * 0.12, ground(cx + 0.55, cz - 0.2) + 0.17, cz - 0.2 + (r() - 0.5) * 0.12), 0.8);
    p.ceramic.add(lathe([[0, 0], [0.06, 0], [0.08, 0.08], [0.05, 0.16], [0.03, 0.17], [0, 0.17]], 10), M(cx - 0.62, ground(cx - 0.62, cz + 0.2) + 0.02, cz + 0.2), { color: 0x8a3a22 });
    p.offering(cx + 0.05, ground(cx + 0.05, cz + 0.3) + 0.022, cz + 0.3, 0.4);

    const mother = folk.figure({ jacket: 0, trousers: 0, dress: 0x6a1a3a, ruffle: 0x1a1218, hat: 'rebozo', hatColor: 0x2a2a44, sugar: 0xe0287a, scale: 0.95 }, 0, 0, 0, 0);
    sitAt(mother, cx - 0.4, cz - 0.05, 0.8, 0.95);
    mother.mesh.rotation.y = Math.PI + 0.25;
    const father = folk.figure({ jacket: 0x3a3228, trousers: 0x2a2420, shirt: 0xe8e0d0, hat: 'straw', hatColor: 0xc8aa70, band: 0x2a1a12 }, 0, 0, 0, 0);
    sitAt(father, cx + 0.35, cz + 0.05, 0.8);
    father.mesh.rotation.y = Math.PI - 0.35;
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.02, 0.06, 8), new THREE.MeshStandardMaterial({ color: 0xa0522d, roughness: 0.6 }));
    cup.position.copy(HAND).add(new THREE.Vector3(0, -0.02, 0.02));
    attach(father.bones[B.foreR], cup);
    const child = folk.figure({ jacket: 0x2a6a8a, trousers: 0x3a3228, shirt: 0xe8e0d0, hat: 'none', sugar: 0x2ec4d0, scale: 0.6 }, 0, 0, 0, 0);
    sitAt(child, cx - 0.02, cz + 0.32, 0.8, 0.6);
    child.mesh.rotation.y = Math.PI + 0.05;
    const skull = sugarSkull(0xff2e88);
    skull.position.copy(HAND).add(new THREE.Vector3(0, -0.05, 0.04));
    attach(child.bones[B.foreR], skull);
    for (const f of [mother, father, child]) f.mesh.userData.nearCandles = true;

    animate((t) => {
      // mother: legs folded to one side; now and then she leans to straighten a candle
      {
        const b = mother.bones;
        mother.rest();
        sitThighs(b, 2.3);
        b[B.thighL].rotation.y = 0.5;
        b[B.thighR].rotation.y = 0.35;
        b[B.thighL].rotation.z = 0.15;
        const c = t % 13;
        const reach = c > 8 ? Math.sin(((c - 8) / 5) * Math.PI) : 0;
        b[B.spine].rotation.x = 0.15 + reach * 0.5;
        b[B.chest].rotation.x = 0.05 + reach * 0.2;
        b[B.armR].rotation.set(-0.3 - reach * 1.0, 0, -0.1);
        b[B.foreR].rotation.set(-0.9 + reach * 0.6, 0, 0.3);
        b[B.armL].rotation.set(-0.35, 0, -0.15);
        b[B.foreL].rotation.set(-1.0, 0, -0.4);
        b[B.head].rotation.set(0.15 + reach * 0.1, Math.sin(t * 0.3) * 0.2 - 0.2, 0.08);
      }
      // father: knees up, leaning back on one hand, a cup of coffee to his jaw now and then, talking
      {
        const b = father.bones;
        father.rest();
        sitThighs(b, 1.6);
        b[B.thighL].rotation.x = -1.15;
        b[B.thighR].rotation.x = -1.25;
        b[B.thighL].rotation.z = 0.12;
        b[B.thighR].rotation.z = -0.12;
        b[B.spine].rotation.x = -0.12;
        b[B.armL].rotation.set(0.55, 0, 0.35);
        b[B.foreL].rotation.set(-0.2, 0, 0);
        const c = (t + 4) % 9;
        const sip = c < 2.6 ? Math.sin((c / 2.6) * Math.PI) : 0;
        b[B.armR].rotation.set(-0.7 - sip * 0.5, 0, -0.25);
        b[B.foreR].rotation.set(-1.2 - sip * 0.9, 0, 0.4 + sip * 0.25);
        b[B.head].rotation.set(-0.05 - sip * 0.25, Math.sin(t * 0.21 + 1) * 0.35 + 0.25, 0);
      }
      // child: holds the skull up to look at it, turns it, swings it about
      {
        const b = child.bones;
        child.rest();
        sitThighs(b, 0.5);
        b[B.thighL].rotation.z = 0.25;
        b[B.thighR].rotation.z = -0.25;
        const lift = 0.5 + 0.5 * Math.sin(t * 0.8);
        b[B.armR].rotation.set(-0.9 - lift * 0.8, 0, -0.1);
        b[B.foreR].rotation.set(-0.9 - lift * 0.3, Math.sin(t * 1.7) * 0.5, 0.2);
        b[B.armL].rotation.set(-0.4, 0, 0.2);
        b[B.foreL].rotation.set(-0.6, 0, 0);
        b[B.head].rotation.set(0.25 - lift * 0.4, Math.sin(t * 0.9) * 0.2, Math.sin(t * 1.3) * 0.12);
        b[B.shinL].rotation.x = 0.5 + Math.max(0, Math.sin(t * 3.1)) * 0.25;
        b[B.shinR].rotation.x = 0.5 + Math.max(0, Math.sin(t * 3.1 + 2)) * 0.25;
      }
    });
  }

  // --- A child skipping along the bottom walk with a sugar skull held high --------------------------------------
  {
    const f = folk.figure({ jacket: 0, trousers: 0, dress: 0xe8b020, ruffle: 0x8a1a2a, hat: 'flowers', hatColor: 0x2a1a20, sugar: 0x8e44ff, scale: 0.58 }, 0, 0, 0, 0);
    const skull = sugarSkull(0x2ecc71);
    skull.position.copy(HAND).add(new THREE.Vector3(0, -0.05, 0.04));
    attach(f.bones[B.foreL], skull);
    let u = 0;
    let heading = Math.PI / 2;
    animate((t, dt) => {
      // back and forth between x = 1.8 and 7.6, pausing at each end to look round
      const period = 26;
      const ph = (t % period) / period;
      const go = ph < 0.4 ? ph / 0.4 : ph < 0.5 ? 1 : ph < 0.9 ? 1 - (ph - 0.5) / 0.4 : 0;
      const moving = (ph < 0.4 || (ph >= 0.5 && ph < 0.9)) ? 1 : 0;
      const x = 1.8 + go * 5.8;
      const z = walkZ(0, x) + 0.15;
      const want = moving ? (ph < 0.5 ? Math.PI / 2 : -Math.PI / 2) : Math.PI * 0.85;
      heading += wrap(want - heading) * Math.min(1, dt * 5);
      u += dt * moving * 6.5;
      const skip = Math.abs(Math.sin(u)) * 0.08 * moving;
      f.mesh.position.set(x, ground(x, z) + skip, z);
      f.mesh.rotation.y = heading;
      const b = f.bones;
      f.rest();
      const sw = Math.sin(u) * moving;
      b[B.thighL].rotation.x = sw * 0.55;
      b[B.thighR].rotation.x = -sw * 0.55;
      b[B.shinL].rotation.x = Math.max(0, Math.sin(u - 0.6)) * 0.8 * moving;
      b[B.shinR].rotation.x = Math.max(0, -Math.sin(u - 0.6)) * 0.8 * moving;
      // skull held up high in the left hand; the right arm swings
      b[B.armL].rotation.set(-2.5 + Math.sin(t * 2) * 0.15, 0, 0.25);
      b[B.foreL].rotation.set(-0.3, 0, 0);
      b[B.armR].rotation.set(-sw * 0.6, 0, -0.15);
      b[B.foreR].rotation.set(-0.4, 0, 0);
      b[B.head].rotation.set(-0.2, moving ? 0 : Math.sin(t * 0.8) * 0.6, 0);
    });
  }

  // --- The musicians: guitar, violin and a big bass guitar, strolling the middle terrace in file -----------------
  {
    const guitarist = folk.figure({ jacket: 0x141414, trousers: 0x141414, tie: 0x9a1a1a, hat: 'sombrero', hatColor: 0x161616, band: 0x7a6a50, studs: true, sugar: 0x2ec4d0 }, 0, 0, 0, 0);
    const violinist = folk.figure({ jacket: 0x141414, trousers: 0x141414, tie: 0x9a1a1a, hat: 'sombrero', hatColor: 0x161616, band: 0x7a6a50, studs: true, sugar: 0xffd200 }, 0, 0, 0, 0);
    const bassist = folk.figure({ jacket: 0x141414, trousers: 0x141414, tie: 0x9a1a1a, hat: 'sombrero', hatColor: 0x161616, band: 0x7a6a50, studs: true, sugar: 0xff2e88, scale: 1.06 }, 0, 0, 0, 0);
    const guitar = stringed(wood, dark, 1);
    guitar.position.set(-0.02, -0.12, 0.17);
    guitar.rotation.set(0, 0, 1.15);
    attach(guitarist.bones[B.spine], guitar);
    const bass = stringed(instrumentMat(0x6a3a1a, 0.38), dark, 1.5);
    bass.position.set(-0.03, -0.2, 0.24);
    bass.rotation.set(0, 0, 1.05);
    attach(bassist.bones[B.spine], bass);
    const violin = fiddle(wood, dark);
    violin.position.set(0.1, 0.14, 0.12);
    violin.rotation.set(1.25, 0.55, 0.15);
    attach(violinist.bones[B.chest], violin);
    const bow = new THREE.Group();
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.62, 4).rotateZ(Math.PI / 2), dark);
    stick.position.x = -0.18;
    bow.add(stick);
    bow.position.copy(HAND);
    attach(violinist.bones[B.foreR], bow);

    // a route along the walk, ping-pong, with stops to play to a grave
    const x0 = -7.6;
    const x1 = 7.8;
    const len = x1 - x0;
    const stops = [-4.4, 3.3, -0.8, 5.1];
    let u = 0;
    let dir = 1;
    let wait = 4;
    let lastStop = NaN;
    let phase = 0;
    const heads = [0, 0, 0].map(() => Math.PI / 2);
    const band = [guitarist, violinist, bassist];
    animate((t, dt) => {
      if (wait > 0) wait -= dt;
      else {
        u += dir * dt * 0.28;
        phase += dt * 0.28 * 5.2;
        if (u > len) {
          u = len;
          dir = -1;
          wait = 3;
        } else if (u < 0) {
          u = 0;
          dir = 1;
          wait = 3;
        }
        // a stop whenever the leader reaches one of the graves they play to
        for (const sx of stops) {
          const lx = x0 + u;
          if (Math.abs(lx - sx) < 0.05 && lastStop !== sx) {
            lastStop = sx;
            wait = 9;
          }
        }
      }
      const walking = wait <= 0;
      band.forEach((f, i) => {
        const x = x0 + Math.min(len, Math.max(0, u - dir * i * 0.85));
        const z = walkZ(1, x) + (i === 1 ? 0.18 : 0) - (i === 2 ? 0.1 : 0);
        const want = walking ? (dir > 0 ? Math.PI / 2 : -Math.PI / 2) : Math.PI + (i - 1) * 0.2;
        heads[i] += wrap(want - heads[i]) * Math.min(1, dt * 3);
        const step = walking ? phase - i * 1.3 : 0;
        f.mesh.position.set(x, ground(x, z) + (walking ? Math.abs(Math.sin(step)) * 0.02 : 0), z);
        f.mesh.rotation.y = heads[i];
        const b = f.bones;
        f.rest();
        if (walking) {
          const sw = Math.sin(step);
          b[B.thighL].rotation.x = sw * 0.32;
          b[B.thighR].rotation.x = -sw * 0.32;
          b[B.shinL].rotation.x = Math.max(0, Math.sin(step - 0.6)) * 0.5;
          b[B.shinR].rotation.x = Math.max(0, -Math.sin(step - 0.6)) * 0.5;
        } else {
          // keep time with a foot
          b[B.shinR].rotation.x = Math.max(0, Math.sin(t * 2.1 * Math.PI)) * 0.12;
        }
        const beat = t * 2.1 * Math.PI + i;
        b[B.head].rotation.set(0.1 + Math.sin(beat) * 0.04, 0, Math.sin(t * 0.5 + i) * 0.08);
        if (i === 0) {
          b[B.spine].rotation.x = 0.06;
          b[B.armL].rotation.set(-0.85, 0, 0.75);
          b[B.foreL].rotation.set(-1.5, 0, 0.1);
          b[B.armR].rotation.set(-0.55, 0, -0.45);
          b[B.foreR].rotation.set(-1.35 + Math.sin(beat * 2) * 0.12, 0, -0.75 + Math.sin(beat * 2) * 0.1);
        } else if (i === 1) {
          // fiddle under the chin, the left arm out along the neck, the bow arm sawing
          b[B.head].rotation.set(0.2, 0.25, -0.35);
          b[B.armL].rotation.set(-1.35, 0, 0.55);
          b[B.foreL].rotation.set(-0.55, 0, -0.35);
          const bowing = Math.sin(t * 2.1 * Math.PI * 0.5);
          b[B.armR].rotation.set(-0.95, 0, -0.55 - bowing * 0.22);
          b[B.foreR].rotation.set(-1.25 + bowing * 0.25, 0, 0.6);
        } else {
          b[B.spine].rotation.x = -0.05;
          b[B.armL].rotation.set(-0.7, 0, 0.95);
          b[B.foreL].rotation.set(-1.4, 0, 0.25);
          b[B.armR].rotation.set(-0.45, 0, -0.35);
          b[B.foreR].rotation.set(-1.15 + Math.sin(beat) * 0.15, 0, -0.9);
        }
      });
    });
  }

  // --- A woman dressing a grave with marigolds from her basket ---------------------------------------------------
  {
    const g = s.flowers;
    const f = folk.figure({ jacket: 0, trousers: 0, dress: 0x1a4a6a, ruffle: 0x6a1a22, hat: 'rebozo', hatColor: 0x8a1a2a, sugar: 0xff8a00 }, g.x, ground(g.x, g.z), g.z, -Math.PI / 2);
    const basket = g.clone().add(new THREE.Vector3(0.15, 0, 0.55));
    p.wood.add(lathe([[0, 0], [0.12, 0], [0.16, 0.16], [0.15, 0.17], [0, 0.15]], 12), M(basket.x, ground(basket.x, basket.z) - 0.01, basket.z), { color: 0xa88450 });
    for (let k = 0; k < 9; k++) p.flowers.add(new THREE.Vector3(basket.x + (r() - 0.5) * 0.18, ground(basket.x, basket.z) + 0.19 + r() * 0.04, basket.z + (r() - 0.5) * 0.18), 0.85);
    const bloom = new THREE.Mesh(new THREE.IcosahedronGeometry(0.07, 1), new THREE.MeshStandardMaterial({ color: 0xff8a10, roughness: 0.85 }));
    bloom.position.copy(HAND).add(new THREE.Vector3(0, -0.04, 0.03));
    attach(f.bones[B.foreR], bloom);
    animate((t) => {
      const b = f.bones;
      f.rest();
      // a slow cycle: stoop to the basket, straighten and turn, stoop to lay the flower on the grave
      const c = (t % 10) / 10;
      const toBasket = c < 0.5;
      const k = Math.sin((toBasket ? c / 0.5 : (c - 0.5) / 0.5) * Math.PI);
      f.mesh.rotation.y = -Math.PI / 2 + (toBasket ? 0.9 : -0.1) * Math.min(1, k * 3);
      bloom.visible = !toBasket || c > 0.3;
      b[B.spine].rotation.x = 0.25 + k * 0.55;
      b[B.chest].rotation.x = 0.1 + k * 0.25;
      b[B.thighL].rotation.x = -k * 0.35;
      b[B.thighR].rotation.x = -k * 0.25;
      b[B.shinL].rotation.x = k * 0.5;
      b[B.shinR].rotation.x = k * 0.4;
      b[B.armR].rotation.set(-0.4 - k * 0.9, 0, -0.1);
      b[B.foreR].rotation.set(-0.3 - k * 0.2, 0, 0.1);
      b[B.armL].rotation.set(-0.2 - k * 0.4, 0, -0.05);
      b[B.foreL].rotation.set(-0.9, 0, -0.3);
      b[B.head].rotation.set(0.25 + k * 0.1, 0, 0);
    });
  }

  // --- A man on one knee, lighting the candles along a grave one by one ---------------------------------------------
  {
    const g = s.candles;
    const f = folk.figure({ jacket: 0x5a4a38, trousers: 0x2e2a26, shirt: 0xe8e0d0, hat: 'fedora', hatColor: 0x2a2420, band: 0x111111, rolled: true }, g.x, 0, g.z, Math.PI);
    const match = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 4), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.55, 0.15).multiplyScalar(12) }));
    match.position.copy(HAND).add(new THREE.Vector3(0, -0.06, 0.03));
    attach(f.bones[B.foreR], match);
    const hp = new THREE.Vector3();
    const halo = halos.add(new THREE.Vector3(0, -50, 0), [1.0, 0.62, 0.25], 0.5, 0.35);
    animate((t) => {
      const b = f.bones;
      f.rest();
      // he works along the row: shuffles a little, reaches, the match glows
      const c = (t % 24) / 24;
      const x = g.x - 0.4 + c * 0.8;
      f.mesh.position.set(x, ground(x, g.z) - 0.42, g.z);
      b[B.thighL].rotation.set(-1.45, 0, 0.1);
      b[B.shinL].rotation.x = 1.45;
      b[B.thighR].rotation.set(-0.1, 0, -0.05);
      b[B.shinR].rotation.x = 1.5;
      const reach = 0.5 + 0.5 * Math.sin(t * 1.3);
      b[B.spine].rotation.x = 0.35 + reach * 0.15;
      b[B.chest].rotation.x = 0.15;
      b[B.armR].rotation.set(-0.9 - reach * 0.35, 0, -0.1);
      b[B.foreR].rotation.set(-0.5 - (1 - reach) * 0.4, 0, 0.2);
      b[B.armL].rotation.set(-0.4, 0, 0.15);
      b[B.foreL].rotation.set(-1.1, 0, -0.3);
      b[B.head].rotation.set(0.45, 0, 0);
      match.getWorldPosition(hp);
      halos.set(halo, hp, 0.35 + Math.sin(t * 17) * 0.05);
    });
  }

  // --- An old woman kneeling at a grave, hands together, praying ---------------------------------------------------
  {
    const g = s.prayer;
    const f = folk.figure({ jacket: 0, trousers: 0, dress: 0x141216, ruffle: 0x2a2a30, hat: 'rebozo', hatColor: 0x1a1a22, scale: 0.92 }, g.x, ground(g.x, g.z) - 0.42 * 0.92, g.z, Math.PI + 0.1);
    const beads = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.005, 4, 16), new THREE.MeshStandardMaterial({ color: 0x3a2a40, roughness: 0.4 }));
    beads.position.copy(HAND).add(new THREE.Vector3(0, -0.08, 0.02));
    attach(f.bones[B.foreL], beads);
    animate((t) => {
      const b = f.bones;
      f.rest();
      b[B.thighL].rotation.x = -0.12;
      b[B.thighR].rotation.x = -0.12;
      b[B.shinL].rotation.x = 1.5;
      b[B.shinR].rotation.x = 1.5;
      b[B.spine].rotation.x = 0.12 + Math.sin(t * 0.6) * 0.03;
      b[B.chest].rotation.x = 0.1;
      b[B.armL].rotation.set(-0.35, 0, -0.28);
      b[B.foreL].rotation.set(-1.75, 0, -0.55);
      b[B.armR].rotation.set(-0.35, 0, 0.28);
      b[B.foreR].rotation.set(-1.75, 0, 0.55);
      b[B.head].rotation.set(0.5 + Math.sin(t * 0.6) * 0.04, 0, 0);
    });
  }

  // --- The dog: trots between the graves on the bottom terrace, stops to sniff, wags ------------------------------
  {
    const dog = makeDog();
    dog.group.userData.nearCandles = true;
    folk.group.add(dog.group);
    folk.pickables.push(dog.body);
    const route = [
      [-1.6, 7.3],
      [0.4, 7.9],
      [2.6, 7.1],
      [3.5, 6.55],
      [1.2, 6.9],
      [-0.9, 8.0],
      [-2.7, 7.25],
      [-1.5, 6.75],
    ].map(([x, z]) => new THREE.Vector3(x, 0, z));
    const pauses = [3, 1, 4, 5, 0.5, 2, 4, 2];
    let leg = 0;
    let u = 0;
    let wait = 2;
    let heading = 0;
    let step = 0;
    const pos = route[0].clone();
    animate((t, dt) => {
      let moving = false;
      if (wait > 0) wait -= dt;
      else {
        const a = route[leg];
        const c = route[(leg + 1) % route.length];
        u += (dt * 0.55) / a.distanceTo(c);
        if (u >= 1) {
          u = 0;
          leg = (leg + 1) % route.length;
          wait = pauses[leg];
        }
        pos.copy(a).lerp(c, Math.min(1, u));
        heading += wrap(Math.atan2(c.x - a.x, c.z - a.z) - heading) * Math.min(1, dt * 4);
        moving = true;
        step += dt * 9;
      }
      dog.group.position.set(pos.x, ground(pos.x, pos.z), pos.z);
      dog.group.rotation.y = heading;
      dog.pose(t, moving ? step : -1, moving ? 0 : 0.5 + 0.5 * Math.sin(t * 0.7));
    });
  }

  return folk;
}

/** A guitar (or, scaled up and deeper, a big bass guitar): a waisted body, a sound hole, neck and head. */
function stringed(body: THREE.Material, dark: THREE.Material, s: number): THREE.Group {
  const g = new THREE.Group();
  const b = new THREE.Mesh(lathe([[0, 0], [0.13, 0.01], [0.16, 0.1], [0.11, 0.2], [0.13, 0.3], [0.1, 0.38], [0, 0.39]], 16).scale(s, s, 0.35 * (s > 1 ? 1.7 : 1)), body);
  b.rotation.x = Math.PI / 2;
  const hole = new THREE.Mesh(new THREE.CircleGeometry(0.04 * s, 12), new THREE.MeshBasicMaterial({ color: 0x0a0604 }));
  hole.position.set(0, 0.23 * s, 0.045 * (s > 1 ? 1.7 : 1) * s);
  const neck = new THREE.Mesh(new THREE.BoxGeometry(0.04 * s, 0.42 * (s > 1 ? 0.75 : 1), 0.025), dark);
  neck.position.set(0, 0.39 * s + 0.21 * (s > 1 ? 0.75 : 1), 0.02);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.055 * s, 0.1, 0.02), dark);
  head.position.set(0, neck.position.y + 0.25 * (s > 1 ? 0.75 : 1), 0.01);
  head.rotation.x = -0.25;
  // b's lathe runs along its local y; turn the whole so the body lies on the belly, neck up and left
  b.rotation.x = 0;
  const inner = new THREE.Group();
  inner.add(b, hole, neck, head);
  g.add(inner);
  return g;
}

/** A fiddle: a small waisted body, a neck with a scroll, and its chin rest. */
function fiddle(body: THREE.Material, dark: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const b = new THREE.Mesh(lathe([[0, 0], [0.085, 0.01], [0.1, 0.07], [0.065, 0.15], [0.085, 0.23], [0.07, 0.29], [0, 0.3]], 14).scale(1, 1, 0.28), body);
  const neck = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.2, 0.02), dark);
  neck.position.set(0, 0.39, 0.015);
  const scroll = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.008, 5, 10), dark);
  scroll.rotation.y = Math.PI / 2;
  scroll.position.set(0, 0.5, 0.015);
  g.add(b, neck, scroll);
  return g;
}

/** A sugar skull to hold. */
function sugarSkull(c: number): THREE.Group {
  const g = new THREE.Group();
  const sugar = new THREE.MeshStandardMaterial({ color: 0xf4efe6, roughness: 0.5 });
  const icing = new THREE.MeshStandardMaterial({ color: c, roughness: 0.4 });
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 10), sugar);
  head.scale.set(1, 0.92, 1.05);
  g.add(head);
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), icing);
    eye.position.set(s * 0.022, 0.005, 0.045);
    g.add(eye);
  }
  const brow = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.006, 4, 12, Math.PI), icing);
  brow.position.set(0, 0.03, 0.045);
  g.add(brow);
  return g;
}

/** A thin village dog: body, head and ears, a tail, four legs that swing. */
function makeDog(): { group: THREE.Group; body: THREE.Mesh; pose(t: number, step: number, sniff: number): void } {
  const coat = new THREE.MeshStandardMaterial({ color: 0x9a7048, roughness: 0.85 });
  const pale = new THREE.MeshStandardMaterial({ color: 0xc8a882, roughness: 0.85 });
  const nose = new THREE.MeshStandardMaterial({ color: 0x141010, roughness: 0.4 });
  const group = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.3, 4, 10).rotateX(Math.PI / 2), coat);
  body.position.set(0, 0.42, -0.02);
  body.scale.set(0.85, 1.0, 1);
  const chest = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 8), coat);
  chest.position.set(0, 0.42, 0.15);
  chest.scale.set(0.85, 1.1, 1);
  const neck = new THREE.Group();
  neck.position.set(0, 0.48, 0.22);
  const neckM = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.12, 3, 8), coat);
  neckM.position.set(0, 0.07, 0.04);
  neckM.rotation.x = 0.5;
  const headM = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 8), coat);
  headM.position.set(0, 0.17, 0.09);
  const snout = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.09, 3, 8).rotateX(Math.PI / 2), pale);
  snout.position.set(0, 0.15, 0.19);
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 4), nose);
  tip.position.set(0, 0.16, 0.25);
  const ears = [-1, 1].map((s) => {
    const e = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.1, 4), coat);
    e.position.set(s * 0.045, 0.26, 0.07);
    e.rotation.z = -s * 0.35;
    return e;
  });
  neck.add(neckM, headM, snout, tip, ...ears);
  const tail = new THREE.Group();
  tail.position.set(0, 0.47, -0.22);
  const tailM = new THREE.Mesh(new THREE.CapsuleGeometry(0.02, 0.2, 3, 6), coat);
  tailM.position.y = 0.11;
  tail.add(tailM);
  tail.rotation.x = -0.6;
  const legs = [
    [0.06, 0.16],
    [-0.06, 0.16],
    [0.06, -0.17],
    [-0.06, -0.17],
  ].map(([x, z]) => {
    const l = new THREE.Group();
    l.position.set(x, 0.38, z);
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.028, 0.3, 3, 6), z > 0 ? pale : coat);
    m.position.y = -0.18;
    l.add(m);
    group.add(l);
    return l;
  });
  group.add(body, chest, neck, tail);
  group.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return {
    group,
    body,
    pose(t, step, sniff) {
      const walking = step >= 0;
      legs.forEach((l, i) => {
        const ph = step + (i === 0 || i === 3 ? 0 : Math.PI);
        l.rotation.x = walking ? Math.sin(ph) * 0.5 : 0;
      });
      body.position.y = 0.42 + (walking ? Math.abs(Math.sin(step)) * 0.012 : 0);
      neck.rotation.x = walking ? 0.15 : 0.15 + sniff * 0.9;
      neck.rotation.y = walking ? Math.sin(t * 0.7) * 0.15 : Math.sin(t * 0.9) * 0.3 * (1 - sniff);
      tail.rotation.z = Math.sin(t * (walking ? 9 : 13)) * 0.45;
      tail.rotation.x = -0.6 - (walking ? 0 : 0.3);
    },
  };
}
