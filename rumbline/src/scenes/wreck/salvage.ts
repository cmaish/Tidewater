import { THREE, B, Batch, M, Props, aimAlong, buildShip, keepUpright, pose, propCoil, propOar, reach, sailor, smuggler, type Sea, type SceneContext, type Ship, type Style, type Townsfolk, type Updatable } from '../../common';

/**
 * The salvage: a spare yard rigged on the wreck as a derrick (heeled at the mainmast's stump, its topping lift to a
 * jury pole lashed up the stump), swinging a weedy chest up out of the lagoon, over the side and down into the
 * jolly boat lying off the quarter; a hand on deck hauls on the fall through a block on the pole. In the boat one
 * holds her off the wreck with a boathook while the other keeps her in place with the oars. Forward on the
 * listing deck another hand coils down a rope.
 *
 * The cycle (40 s): the hook goes down to the chest on the bottom; it is hoisted, streaming water, and hangs
 * dripping; the derrick swings it over the boat and lowers it in; it is unhooked and stowed under the thwarts
 * while the derrick swings back for the next.
 */

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const ease = (x: number) => {
  const k = clamp01(x);
  return k * k * (3 - 2 * k);
};

const ROPE = new THREE.MeshStandardMaterial({ color: 0x9a8662, roughness: 0.92 });
const TARRED = new THREE.MeshStandardMaterial({ color: 0x3a3028, roughness: 0.8 });
const SPAR = new THREE.MeshStandardMaterial({ color: 0x7a6650, roughness: 0.82 });
const IRON = new THREE.MeshStandardMaterial({ color: 0x2e2c2a, roughness: 0.5, metalness: 0.6 });
const POLE = new THREE.MeshStandardMaterial({ color: 0xa08460, roughness: 0.7 });

/** A unit line (a rope or a pole) along +y from 0 to 1: stretch it between two points. */
function line(mat: THREE.Material, r: number, radial = 5): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 1, radial, 1).translate(0, 0.5, 0), mat);
  m.castShadow = true;
  m.frustumCulled = false;
  return m;
}
function stretch(o: THREE.Object3D, a: V3, b: V3): void {
  const d = b.clone().sub(a);
  const len = Math.max(d.length(), 1e-4);
  o.position.copy(a);
  o.quaternion.setFromUnitVectors(UP, d.multiplyScalar(1 / len));
  o.scale.set(1, len, 1);
}

/** A boathook: an ash pole along +y from its butt (origin), an iron hook and spike at the far end. */
function boathook(len: number): THREE.Group {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, len, 6).translate(0, len / 2, 0), POLE);
  const spike = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.14, 5).translate(0, len + 0.07, 0), IRON);
  const hook = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.01, 4, 8, Math.PI * 1.2).rotateY(Math.PI / 2).translate(0, len - 0.02, 0.045), IRON);
  g.add(pole, spike, hook);
  for (const m of [pole, spike, hook]) m.castShadow = true;
  return g;
}

function find(make: (seed: number) => Style, test: (s: Style) => boolean, start = 1): Style {
  for (let s = start; s < start + 5000; s++) {
    const st = make(s);
    if (test(st)) return st;
  }
  return make(start);
}

export interface Salvage {
  parts: Updatable[];
  pickables: THREE.Object3D[];
  /** Where gulls can stand (world): the jury pole's head. */
  perches: { p: V3; ry: number }[];
  boat: Ship;
}

export function buildSalvage(ctx: SceneContext, wreck: Ship, sea: Sea, folk: Townsfolk, h: (x: number, z: number) => number): Salvage {
  const { scene } = ctx;
  const parts: Updatable[] = [];
  const pickables: THREE.Object3D[] = [];
  const perches: { p: V3; ry: number }[] = [];
  const add = (...o: THREE.Object3D[]) => {
    scene.add(...o);
    pickables.push(...o);
  };

  wreck.group.updateMatrixWorld(true);
  const W = (x: number, y: number, z: number) => wreck.body.localToWorld(V(x, y, z));
  const Wv = (p: V3) => wreck.body.localToWorld(p.clone());
  const ry = wreck.group.rotation.y;
  /** The wreck's way (bow) and her port side (toward the lagoon and the boat), in the world. */
  const e = V(Math.cos(ry), 0, -Math.sin(ry));
  const n = V(Math.sin(ry), 0, Math.cos(ry));
  const C = wreck.group.position.clone();
  const deck = (x: number, z: number) => wreck.deckY(x) + 0.05 * (1 - Math.min(1, (z / 2.3) ** 2));

  // --- the derrick (in the wreck's own units, before her scale) ---------------------------------------------------
  const heelB = V(0.62, wreck.deckY(0.62) + 0.35, 0.55);
  const R = 6.0;
  const tipY = 5.5;
  const tipB = (phi: number) => V(heelB.x - R * Math.sin(phi), tipY, heelB.z + R * Math.cos(phi));
  const juryFoot = V(0.32, wreck.deckY(0.32) - 0.05, -0.4);
  const juryHead = V(0.27, 7.7, -0.4);
  const leadB = V(0.32, 3.55, -0.28);

  // the boat lies off the quarter, her stern sheets under the derrick's head when it's swung aft
  const boatPerp = 3.95;
  const perp = (p: V3) => p.clone().sub(C).dot(n);
  let lo = 0;
  let hi = 1.45;
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2;
    if (perp(Wv(tipB(mid))) > boatPerp) lo = mid;
    else hi = mid;
  }
  const phi2 = (lo + hi) / 2;
  const tip2 = Wv(tipB(phi2));
  const spot = -1.62; // the chest's place in the boat (her own x), between the stern thwart and the transom
  const boat = buildShip(ctx, { kind: 'jolly', oars: 'none', hull: 0x3a5a6a, stripe: 0xd8c8a0, seed: 12 });
  boat.group.position.set(tip2.x, 0, tip2.z).addScaledVector(e, -spot);
  boat.group.rotation.y = ry;
  scene.add(boat.group);
  pickables.push(...boat.pickables);
  parts.push(boat);
  boat.group.updateMatrixWorld(true);
  const Bt = (x: number, y: number, z: number) => boat.body.localToWorld(V(x, y, z));
  const Btv = (p: V3) => boat.body.localToWorld(p.clone());
  const boatDeck = (x: number) => boat.deckY(x);

  // the jury pole lashed up the mainmast's stump, its head a perch; the boom (a spare yard); blocks
  const jury = line(SPAR, 0.075, 8);
  stretch(jury, Wv(juryFoot), Wv(juryHead));
  const lashings = new Batch();
  for (const y of [2.2, 3.1, 4.1, 4.9]) {
    const p = W(0.3, y, -0.2);
    lashings.add(new THREE.TorusGeometry(0.16, 0.022, 4, 12).rotateX(Math.PI / 2), M(p.x, p.y, p.z, ry), { color: 0x8a7650 });
  }
  const blockG = new THREE.SphereGeometry(0.09, 8, 6).scale(0.7, 1.1, 0.55);
  const leadW = Wv(leadB);
  lashings.add(blockG, M(leadW.x, leadW.y, leadW.z, ry), { color: 0x3a2818 });
  const heelW = Wv(heelB);
  lashings.add(new THREE.CylinderGeometry(0.1, 0.12, 0.16, 8), M(heelW.x, heelW.y - 0.12, heelW.z, ry), { color: 0x2a2622 });
  const lashMesh = lashings.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), true, true);
  add(jury, lashMesh);
  const juryTop = Wv(juryHead);
  perches.push({ p: juryTop.clone().add(V(0, 0.04, 0)), ry: ry + 1.2 });

  const boom = line(SPAR, 0.07, 8);
  const tipBlock = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6).scale(0.7, 1.2, 0.55), new THREE.MeshStandardMaterial({ color: 0x3a2818, roughness: 0.6 }));
  tipBlock.castShadow = true;
  const lift = line(TARRED, 0.014);
  const guy = line(ROPE, 0.012);
  const fallA = line(ROPE, 0.014); // tip block down to the lead block on the pole
  const fallB = line(ROPE, 0.014); // lead block aft to the hauler's hands
  const tail = line(ROPE, 0.014); // behind him to the coil on deck
  const whip = line(ROPE, 0.016); // the hoisting rope from the tip block to the hook
  add(boom, tipBlock, lift, guy, fallA, fallB, tail, whip);
  const guyEnd = W(3.4, wreck.deckY(3.4) + 1.05, 2.15);

  // the hook, with a ring; the chest in its sling
  const hook = new THREE.Group();
  const hk = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.014, 5, 10, Math.PI * 1.45).rotateZ(-Math.PI * 0.95), IRON);
  hk.position.y = -0.05;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.01, 4, 10), IRON);
  ring.position.y = 0.04;
  hook.add(hk, ring);
  hk.castShadow = true;
  scene.add(hook);

  const CS = 0.7;
  const CH = 0.42 * CS + 0.1; // the chest's height to the top of its lid
  const SLING = 0.42; // from the lid to the hook
  const cp = new Props(ctx, 23);
  cp.chest(0, 0, 0, { open: false, s: CS, color: 0x4a3c2c });
  const chest = cp.build();
  {
    // the sling's four legs from the corners to the hook; weed trailing off it; barnacles
    const b = new Batch();
    const top = V(0, CH + SLING, 0);
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        const c = V(sx * 0.26, CH - 0.06, sz * 0.16);
        const d = top.clone().sub(c);
        const g = new THREE.CylinderGeometry(0.011, 0.011, d.length(), 5).translate(0, d.length() / 2, 0);
        g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.clone().normalize()));
        b.add(g.translate(c.x, c.y, c.z), null, { color: 0x8a7a58 });
      }
    for (const sx of [-1, 1]) b.add(new THREE.BoxGeometry(0.58, 0.022, 0.03), M(0, 0.06, sx * 0.17), { color: 0x8a7a58 });
    for (let k = 0; k < 7; k++) {
      const x = -0.24 + k * 0.08;
      const z = (k % 2 ? 1 : -1) * 0.175;
      const len = 0.12 + (k % 3) * 0.07;
      b.add(new THREE.BoxGeometry(0.025, len, 0.006).translate(0, -len / 2, 0), M(x, 0.12 + (k % 2) * 0.08, z, 0, 0, (k % 3 - 1) * 0.2), { color: k % 3 ? 0x3a5a2a : 0x5a6a2a });
    }
    for (let k = 0; k < 14; k++) b.add(new THREE.SphereGeometry(0.014, 5, 3), M(-0.26 + ((k * 37) % 52) / 100, 0.04 + ((k * 13) % 20) / 100, (k % 2 ? 1 : -1) * 0.172), { color: 0xc8c0b0 });
    const extra = b.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }), true, true);
    chest.add(extra);
  }
  chest.rotation.y = ry;
  add(chest);

  // drops of water falling from it
  const NDROP = 30;
  const drops = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.014, 6, 4),
    new THREE.MeshStandardMaterial({ color: 0xd8eef4, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.75 }),
    NDROP,
  );
  drops.frustumCulled = false;
  scene.add(drops);
  const dropOff = Array.from({ length: NDROP }, (_, i) => ({
    x: (((i * 0.618) % 1) - 0.5) * 0.56,
    z: (((i * 0.382 + 0.2) % 1) - 0.5) * 0.32,
    per: 0.42 + ((i * 0.27) % 1) * 0.3,
    ph: (i * 0.731) % 1,
    k: (i * 0.553) % 1,
  }));
  const dm = new THREE.Matrix4();
  const dq = new THREE.Quaternion();

  // where the chest lies on the bottom, and the boat's stern sheets
  const tip0 = Wv(tipB(0));
  const bedY = h(tip0.x, tip0.z) - 0.04;
  // the chest's bottom above the water, hoisted (clear of the boat's gunwale, a hand's breadth under the block)
  const HANG = Math.min(1.15, tip0.y - 0.16 - 0.4 - CH - SLING);
  const ropeLen = tip0.y - 0.16 - (HANG + CH + SLING);
  const spotW = () => Bt(spot, boatDeck(spot), 0);

  interface Frame {
    phi: number;
    hook: V3;
    chest: V3 | null;
    hauling: boolean;
    sinceUp: number;
    swing: number;
  }
  const T = 40;
  const st: Frame = { phi: 0, hook: V(), chest: V(), hauling: false, sinceUp: -1, swing: 0 };
  const frame = (t: number): Frame => {
    const u = ((t % T) + T) % T;
    const tip = (phi: number) => Wv(tipB(phi));
    st.hauling = false;
    st.swing = 0;
    st.sinceUp = -1;
    const onBed = V(tip0.x, bedY, tip0.z);
    if (u < 5) {
      // the hook goes down to the chest, which the diver has dug out of the sand
      st.phi = 0;
      const k = ease(u / 3.2);
      st.chest = onBed.clone().add(V(0, -0.45 * (1 - ease(u / 2.5)), 0));
      st.hook = V(tip0.x, tip0.y - 0.16 - 1.2 + (bedY + CH + SLING - (tip0.y - 0.16 - 1.2)) * k, tip0.z);
    } else if (u < 17) {
      // hoisted, hand over hand
      st.phi = 0;
      st.hauling = true;
      const y = bedY + (HANG - bedY) * ease((u - 5) / 12);
      st.chest = V(tip0.x, y, tip0.z);
      st.hook = st.chest.clone().add(V(0, CH + SLING, 0));
    } else if (u < 32) {
      // hanging, swung over the boat, lowered in
      st.phi = phi2 * ease((u - 21) / 6);
      const tp = tip(st.phi);
      const down = ease((u - 27) / 5);
      const hung = tp.y - 0.16 - ropeLen - SLING - CH;
      const s = spotW();
      const y = hung + (s.y - hung) * down;
      st.chest = V(tp.x, y, tp.z);
      st.swing = 0.07 * Math.sin(u * 2.1) * Math.exp(-Math.max(0, u - 17) * 0.25) + 0.05 * Math.sin(u * 1.7) * Math.min(1, Math.max(0, u - 21) / 2) * (1 - down);
      st.hook = st.chest.clone().add(V(0, CH + SLING, 0));
    } else {
      // in the boat; unhooked; stowed down under the thwarts; the derrick swings back
      const s = spotW();
      const stow = ease((u - 37) / 2.6);
      st.chest = u < 39.6 ? s.clone().add(V(0, -0.42 * stow, 0)) : null;
      st.phi = phi2 * (1 - ease((u - 35) / 5));
      const tp = tip(st.phi);
      const free = ease((u - 34.5) / 2.0);
      const onChest = s.y + CH + SLING;
      st.hook = V(tp.x, onChest + (tp.y - 0.16 - 1.2 - onChest) * free, tp.z);
    }
    if (st.chest) {
      // how long since it came out of the water (it drips less and less)
      const up = 5 + 12 * 0.62; // roughly when its bottom clears the surface
      st.sinceUp = u > up && u < 32 ? u - up : -1;
    }
    return st;
  };

  // --- the figures ---------------------------------------------------------------------------------------------------
  // the hauler on deck, aft of the pole, facing forward along the fall
  const haulerB = V(-1.75, 0, -0.82);
  haulerB.y = deck(haulerB.x, haulerB.z);
  const haulerW = Wv(haulerB);
  const hauler = folk.figure(find(sailor, (s) => s.hat === 'bandana' && s.rolled === true && s.peg === undefined, 30), haulerW.x, haulerW.y, haulerW.z, Math.atan2(e.x, e.z));
  const coilW = W(-2.75, deck(-2.75, -0.7), -0.7);
  const coil = propCoil(0.24, 5);
  coil.position.copy(coilW);
  add(coil);

  // forward, a hand coiling down a rope, facing the lagoon
  const coilerB = V(3.9, 0, -0.75);
  coilerB.y = deck(coilerB.x, coilerB.z);
  const coilerW = Wv(coilerB);
  const coiler = folk.figure(find(sailor, (s) => s.hat === 'knit' && s.peg === undefined && s.stripe !== undefined, 50), coilerW.x, coilerW.y, coilerW.z, Math.atan2(n.x, n.z) + 0.35);
  const hank = new THREE.Group();
  for (let k = 0; k < 5; k++) {
    const r = 0.15 + k * 0.008;
    const loop = new THREE.Mesh(new THREE.TorusGeometry(r, 0.013, 5, 18), ROPE);
    loop.position.set(0, -r + 0.02, (k - 2) * 0.012);
    loop.rotation.z = (k - 2) * 0.08;
    loop.castShadow = true;
    hank.add(loop);
  }
  const hankHolder = new THREE.Group();
  hankHolder.add(hank);
  folk.attach(coiler.bones[B.handL], hankHolder);
  const feed = line(ROPE, 0.013);
  const lying = W(2.2, deck(2.2, 1.0), 1.0);
  const lyingRope = line(ROPE, 0.013);
  add(feed, lyingRope);
  stretch(lyingRope, lying, W(0.9, wreck.deckY(0.9) + 0.95, 2.1));

  // in the boat: the oarsman on the middle thwart (facing aft, as oarsmen do), the bowman with the boathook
  const thwartTop = 0.42 * 0.55 + 0.0175;
  const rower = folk.figure(find(sailor, (s) => s.hat === 'straw' && s.peg === undefined, 70), -0.21, thwartTop - pose.SEAT, 0, -Math.PI / 2);
  boat.body.add(rower.mesh);
  const oars = [propOar(2.3), propOar(2.3)];
  scene.add(...oars);
  const locks = [V(0.21, 0.44, -0.76), V(0.21, 0.44, 0.76)];
  const bowX = 1.2;
  const bowman = folk.figure(find(smuggler, (s) => s.hat === 'headscarf' || s.hat === 'bandana', 90), bowX, boatDeck(bowX), 0.05, Math.PI);
  boat.body.add(bowman.mesh);
  // a stretcher for the oarsman's feet: an inclined board his soles slide up as his legs straighten through the drive
  const ankleAt = (t: number) => {
    rower.rest();
    pose.row(rower, t, { rate: 1.3 });
    rower.mesh.updateMatrix();
    boat.group.updateMatrixWorld(true);
    const p = V();
    rower.bones[B.footL].getWorldPosition(p);
    return rower.mesh.worldToLocal(p);
  };
  const ank0 = ankleAt(0);
  const ank1 = ankleAt(Math.PI / 1.3);
  const incline = Math.atan2(ank1.y - ank0.y, ank1.z - ank0.z);
  {
    const along = V(0, Math.sin(incline), Math.cos(incline));
    const normal = V(0, Math.cos(incline), -Math.sin(incline));
    // the sole under the ankle, the foot tipped to lie along the board
    const off = V(0, -0.08 * Math.cos(incline), 0.08 * Math.sin(incline));
    const mid = ank0.clone().add(ank1).multiplyScalar(0.5).add(off).addScaledVector(along, 0.04).addScaledVector(normal, -0.014).setX(0);
    const wood = new THREE.MeshStandardMaterial({ color: 0x6a5038, roughness: 0.85 });
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.028, ank0.distanceTo(ank1) + 0.34), wood);
    board.position.copy(mid);
    board.rotation.x = -incline;
    // the chock under its raised end, down to the bottom boards
    const hi = mid.clone().addScaledVector(along, (ank0.distanceTo(ank1) + 0.34) / 2 - 0.05).addScaledVector(normal, -0.014);
    const st = new THREE.Group();
    st.add(board);
    st.position.copy(rower.mesh.position);
    st.quaternion.copy(rower.mesh.quaternion);
    st.scale.copy(rower.mesh.scale);
    const hiB = hi.clone().applyMatrix4(rower.mesh.matrix);
    const ch = Math.max(0.02, (hiB.y - boatDeck(hiB.x)) / rower.mesh.scale.y);
    const chock = new THREE.Mesh(new THREE.BoxGeometry(0.42, ch, 0.05), wood);
    chock.position.set(hi.x, hi.y - ch / 2, hi.z);
    st.add(chock);
    for (const m of [board, chock]) {
      m.castShadow = true;
      m.receiveShadow = true;
    }
    boat.body.add(st);
  }
  const hookPole = boathook(2.6);
  scene.add(hookPole);
  // where the bowman's boathook bites: the wreck's side, in her channels
  const bowW = Bt(bowX, 0, 0);
  const bowInWreck = wreck.body.worldToLocal(bowW.clone());
  const biteB = V(bowInWreck.x, 2.25, wreck.halfBeam(bowInWreck.x, 2.25) + 0.04);
  const biteW = Wv(biteB);

  // --- the frame -----------------------------------------------------------------------------------------------------
  const tmp = V();
  let haulT = 0;
  parts.push({
    update(t: number, dt: number) {
      const f = frame(t);
      const tipW = Wv(tipB(f.phi));
      stretch(boom, heelW, tipW);
      tipBlock.position.copy(tipW).add(V(0, -0.06, 0));
      stretch(lift, juryTop, tipW);
      stretch(guy, tipW, guyEnd);
      stretch(fallA, tipW, leadW);
      stretch(whip, tipW.clone().add(V(0, -0.14, 0)), f.hook.clone().add(V(0, 0.07, 0)));
      hook.position.copy(f.hook);
      hook.rotation.y = ry + f.phi;
      if (f.chest) {
        chest.visible = true;
        chest.position.copy(f.chest);
        chest.rotation.set(0, ry, f.swing);
      } else chest.visible = false;

      // drips while it hangs out of the water
      const wet = f.sinceUp >= 0 && f.chest ? Math.exp(-f.sinceUp / 7) : 0;
      for (let i = 0; i < NDROP; i++) {
        const d = dropOff[i];
        let s = 0;
        if (f.chest && d.k < wet * 1.1) {
          const a = ((t / d.per + d.ph) % 1) * d.per;
          tmp.set(d.x, 0, d.z).applyAxisAngle(UP, ry).add(f.chest);
          tmp.y = f.chest.y - 4.9 * a * a;
          if (tmp.y > sea.y + 0.01) s = 1;
          dq.setFromAxisAngle(UP, 0);
          dm.compose(tmp, dq, V(s, s * (1 + a * 9), s));
        } else dm.makeScale(0, 0, 0);
        drops.setMatrixAt(i, dm);
      }
      drops.instanceMatrix.needsUpdate = true;
      // rings where it breaks the surface and where it drips; the boat; the bowman's pole
      const rip = sea.ripples;
      const bottom = f.chest ? f.chest.y : -9;
      const breaking = f.chest && bottom < 0.1 && bottom + CH > -0.1 ? 1.4 : 0;
      rip[0].set(f.chest ? f.chest.x : 0, f.chest ? f.chest.z : 0, 0, f.chest ? Math.max(breaking, wet * 0.45) : 0);
      rip[1].set(boat.group.position.x, boat.group.position.z, 1.3, 0.35);

      // the hauler: heaving while it comes up, else holding the fall
      if (f.hauling) haulT += dt;
      hauler.rest();
      hauler.mesh.updateMatrixWorld(true);
      const from = hauler.mesh.worldToLocal(leadW.clone());
      const to = hauler.mesh.worldToLocal(haulerW.clone().addScaledVector(e, -0.85).add(V(0, 0.72, 0)));
      pose.haul(hauler, haulT * 1.0, from, to);
      if (!f.hauling) pose.idle(hauler, t, 3);
      const toW = haulerW.clone().addScaledVector(e, -0.85).add(V(0, 0.72, 0));
      stretch(fallB, leadW, toW);
      stretch(tail, toW, coilW.clone().add(V(0, 0.04, 0)));

      // the coiler: the left hand holds the hank, the right brings up the rope in loops
      coiler.rest();
      const w = t * 1.9;
      coiler.bones[B.spine].rotation.x = 0.18;
      coiler.bones[B.head].rotation.x = 0.3;
      coiler.bones[B.thighL].rotation.x = -0.12;
      coiler.bones[B.shinL].rotation.x = 0.2;
      reach(coiler, 'L', V(0.12, 1.02, 0.34), { elbow: V(0.8, -0.6, -0.2), roll: 0.3 });
      reach(coiler, 'R', V(-0.08 + 0.05 * Math.sin(w), 1.0 + 0.13 * Math.cos(w), 0.36 + 0.06 * Math.sin(w)), { elbow: V(-0.8, -0.6, -0.2), roll: -0.3 });
      coiler.hold('L');
      coiler.hold('R');
      keepUpright(hankHolder, 0, 0);
      coiler.mesh.updateMatrixWorld(true);
      const rh = coiler.mesh.localToWorld(V(-0.08 + 0.05 * Math.sin(w), 1.0 + 0.13 * Math.cos(w), 0.36 + 0.06 * Math.sin(w)));
      stretch(feed, lying, rh);

      // the oarsman, holding her in place with short, easy strokes
      rower.rest();
      const hs = pose.row(rower, t * 0.55, { rate: 1.3 });
      // his feet flat on the stretcher
      for (const [fk, tk, sk] of [[B.footL, B.thighL, B.shinL], [B.footR, B.thighR, B.shinR]] as const) {
        const fb = rower.bones[fk];
        fb.userData.posed = true;
        fb.rotation.set(-incline - (rower.bones[tk].rotation.x + rower.bones[sk].rotation.x), 0, 0);
      }
      rower.mesh.updateMatrixWorld(true);
      const hR = rower.mesh.localToWorld(hs.R.clone());
      const hL = rower.mesh.localToWorld(hs.L.clone());
      // the blades dip as the hands rise through the stroke (the looms pivot in the rowlocks)
      const dip = V(0, 0.1 + 0.12 * Math.sin(Math.PI * hs.c), 0);
      const lockL = Btv(locks[1]).sub(dip);
      aimAlong(oars[0], hR, Btv(locks[0]).sub(dip), 'z');
      aimAlong(oars[1], hL, lockL, 'z');
      const blade = hL.clone().addScaledVector(lockL.clone().sub(hL).normalize(), 2.06);
      rip[2].set(blade.x, blade.z, 2.1, blade.y < 0.15 ? 0.45 : 0);

      // the bowman: both hands on the boathook, its hook in the wreck's channels
      bowman.rest();
      bowman.mesh.updateMatrixWorld(true);
      const bite = bowman.mesh.worldToLocal(biteW.clone());
      const sh = V(0, 1.3, 0.05);
      const dir = bite.clone().sub(sh).normalize();
      const gL = sh.clone().addScaledVector(dir, 0.5).add(V(0.04, -0.12, 0));
      const gR = sh.clone().addScaledVector(dir, 0.18).add(V(-0.08, -0.2, 0));
      bowman.bones[B.spine].rotation.x = 0.12;
      bowman.bones[B.thighR].rotation.x = 0.18;
      bowman.bones[B.thighL].rotation.x = -0.22;
      bowman.bones[B.shinL].rotation.x = 0.16;
      bowman.bones[B.head].rotation.x = -0.15 + 0.05 * Math.sin(t * 0.7);
      reach(bowman, 'L', gL, { elbow: V(0.7, -0.6, -0.3), roll: 0.3 });
      reach(bowman, 'R', gR, { elbow: V(-0.7, -0.6, -0.3), roll: -0.3 });
      bowman.hold('L');
      bowman.hold('R');
      bowman.mesh.updateMatrixWorld(true);
      const gRw = bowman.mesh.localToWorld(gR.clone());
      const dW = biteW.clone().sub(gRw).normalize();
      const butt = gRw.clone().addScaledVector(dW, -0.35);
      aimAlong(hookPole, butt, biteW, 'y');
      hookPole.scale.set(1, butt.distanceTo(biteW) / 2.6, 1);
    },
  });

  return { parts, pickables, perches, boat };
}
