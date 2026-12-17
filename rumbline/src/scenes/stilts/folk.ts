import {
  THREE,
  B,
  fisher,
  harbourChild,
  pirateCaptain,
  pose,
  propBroom,
  propTankard,
  aimAlong,
  keepUpright,
  reach,
  sailor,
  shipwright,
  smooth,
  smuggler,
  tavernFolk,
  townsfolk,
  type Figure,
  type SceneContext,
  type Sea,
  type Style,
} from '../../common';
import { find } from './boats';
import { flatten } from './merge';
import { DECK, FLOOR } from './layout';
import { awningTexture } from './paint';

/**
 * The Barnacle & Bell's people: drinkers at the three tables, a fiddler on the bench by the wall, the landlady
 * sweeping, a pipe-smoker on the east rail, a sleeper in the hammock, a man fishing off the side, the bartender, the
 * net-maker, the cook at the hearth, and a child who jumps off the net-maker's hut and climbs back up the ladder.
 */

type V3 = THREE.Vector3;
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

export interface Folk {
  group: THREE.Group;
  pickables: THREE.Object3D[];
  /** Where the pipe is (world), for a wisp of smoke; and the child's splash (undefined when there is none). */
  pipe: () => V3 | undefined;
  splash: () => V3 | undefined;
  update(t: number, dt: number): void;
}

const ease = (a: number, b: number, x: number) => smooth(a, b, x);

/** A fiddle: body along +z from the tail (origin), its top facing +y. 0.6 long. */
function fiddle(): THREE.Group {
  const g = new THREE.Group();
  const varnish = new THREE.MeshStandardMaterial({ color: 0x7a3010, roughness: 0.32 });
  const ebony = new THREE.MeshStandardMaterial({ color: 0x141210, roughness: 0.4 });
  const lower = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 8).scale(0.105, 0.032, 0.1).translate(0, 0, 0.1), varnish);
  const upper = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 8).scale(0.088, 0.03, 0.085).translate(0, 0, 0.27), varnish);
  const waist = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.1, 12).rotateX(Math.PI / 2).scale(1, 0.42, 1).translate(0, 0, 0.19), varnish);
  const neck = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.025, 0.14).translate(0, 0.012, 0.42), varnish);
  const board = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.01, 0.27).translate(0, 0.04, 0.36), ebony);
  const scroll = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.009, 6, 10).rotateY(Math.PI / 2).translate(0, 0.02, 0.51), varnish);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.012, 0.08).translate(0, 0.036, 0.05), ebony);
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.03, 0.006).translate(0, 0.045, 0.16), new THREE.MeshStandardMaterial({ color: 0xd8c098, roughness: 0.6 }));
  const chin = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 6).scale(1, 0.4, 0.8).translate(-0.04, 0.035, 0.03), ebony);
  g.add(lower, upper, waist, neck, board, scroll, tail, bridge, chin);
  g.traverse((o) => ((o as THREE.Mesh).isMesh ? ((o as THREE.Mesh).castShadow = true) : 0));
  return g;
}

/** A fiddle bow: a stick along +z from the frog (origin), 0.68 long, the hair below it. */
function bow(): THREE.Group {
  const g = new THREE.Group();
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.006, 0.68, 5).rotateX(Math.PI / 2).translate(0, 0, 0.34), new THREE.MeshStandardMaterial({ color: 0x4a2010, roughness: 0.4 }));
  const hair = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.002, 0.64).translate(0, -0.015, 0.34), new THREE.MeshStandardMaterial({ color: 0xe8e0d0, roughness: 0.7 }));
  const frog = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.022, 0.04).translate(0, -0.01, 0.02), new THREE.MeshStandardMaterial({ color: 0x141210, roughness: 0.4 }));
  g.add(stick, hair, frog);
  return g;
}

export function buildFolk(ctx: SceneContext, spots: Record<string, V3>, sea: Sea): Folk {
  const { mats } = ctx;
  const pewter = mats.plain(0xffffff, 0.38, 0.75);
  const woodMat = mats.plain(0xffffff, 0.55);
  /** A tankard as one mesh. */
  const tankard = () => flatten(propTankard(), pewter);
  const folk = townsfolk();
  const group = new THREE.Group();
  group.add(folk.group);
  const props = new THREE.Group();
  group.add(props);
  const seatY = (p: V3, s = 1) => p.y - pose.SEAT * s;

  /** A drinker on a seat, facing ry, a tankard in the right hand, drinking every few seconds. */
  const drinker = (style: Style, seat: V3, ry: number, k: number, o: { every?: number; laugh?: boolean; lean?: number } = {}) => {
    const f = folk.figure(style, seat.x, seatY(seat), seat.z, ry);
    const mug = tankard();
    mug.position.set(0, -0.055, 0.01);
    folk.attach(f.bones[B.handR], mug);
    const every = o.every ?? 7 + k;
    folk.animate((t) => {
      f.rest();
      pose.sit(f, { lean: o.lean ?? 0.1, knee: 1.5 });
      pose.idle(f, t, k);
      const tt = t + k * 2.3;
      pose.drink(f, tt, 'R', { sitting: true, every });
      const u = (tt % every) / every;
      keepUpright(mug, -1.3 * ease(0.1, 0.2, u) * ease(0.5, 0.4, u), ry);
      // the other forearm on the table
      reach(f, 'L', v(0.16, 1.0, 0.42), { roll: 0.5 });
      if (o.laugh) {
        // now and then a laugh: head back, shoulders shaking
        const l = ease(0.62, 0.68, u) * ease(0.9, 0.8, u);
        f.bones[B.head].rotation.x -= 0.35 * l;
        f.bones[B.chest].rotation.x -= 0.12 * l + 0.03 * l * Math.sin(t * 18);
        f.bones[B.jaw].rotation.x = 0.25 * l;
      }
    });
    return f;
  };

  // --- table A (west): two hands off a ship ----------------------------------------------------------------------------
  const toward = (from: V3, to: V3) => Math.atan2(to.x - from.x, to.z - from.z);
  drinker(find(sailor, (s) => s.hat === 'tricorn' && s.waistcoat !== undefined, 600), spots.seatA1, toward(spots.seatA1, spots.tableA), 1);
  drinker(find(smuggler, (s) => s.coat === undefined && s.hat === 'bandana', 620), spots.seatA2, toward(spots.seatA2, spots.tableA), 2, { laugh: true });
  // --- table B (east): a captain, a fisher and a woman of the town ------------------------------------------------------
  drinker(find(fisher, (s) => s.dress === undefined && s.hat === 'straw', 640), spots.seatB1, 0, 3);
  drinker(find(pirateCaptain, (s) => s.hat === 'captain' && s.beard === 'full' && !s.peg, 660), spots.seatB2, 0, 4, { laugh: true });
  drinker(find(tavernFolk, (s) => s.dress !== undefined && s.hat === 'headscarf', 680), spots.seatB3, Math.PI, 5, { lean: 0.15 });
  // --- table C: a shipwright, and a mate standing by him ------------------------------------------------------------------
  drinker(find(shipwright, (s) => s.apron === undefined && s.hat === 'knit', 700), spots.seatC, toward(spots.seatC, spots.tableC), 6);
  {
    const p = v(spots.tableC.x + 0.35, FLOOR, spots.tableC.z + 0.62);
    const ry = toward(p, spots.tableC) + 0.3;
    const f = folk.figure(find(sailor, (s) => s.hat === 'bandana' && s.stripe !== undefined, 720), p.x, p.y, p.z, ry);
    const mug = tankard();
    mug.position.set(0, -0.055, 0.01);
    folk.attach(f.bones[B.handR], mug);
    folk.animate((t) => {
      f.rest();
      pose.idle(f, t, 7);
      pose.drink(f, t + 2, 'R', { every: 8 });
      const u = ((t + 2) % 8) / 8;
      keepUpright(mug, -1.4 * ease(0.1, 0.18, u) * ease(0.5, 0.4, u), ry);
      // left hand on his hip
      reach(f, 'L', v(0.2, 0.98, 0.02), { elbow: v(1, 0, -0.3) });
    });
  }

  // --- the fiddler, on the bench by the wall -------------------------------------------------------------------------------
  {
    const seat = spots.bench;
    const f = folk.figure(find(sailor, (s) => s.hat === 'knit' && s.waistcoat !== undefined && s.beard !== 'none', 740), seat.x, seatY(seat), seat.z, 0.15);
    const fd = flatten(fiddle(), mats.plain(0xffffff, 0.32));
    const bw = flatten(bow(), woodMat, false);
    f.mesh.add(fd, bw);
    // the fiddle under the chin, along the left arm, its top rolled toward the bow
    const tailP = v(0.09, 1.29, 0.07);
    const axis = v(0.55, -0.04, 0.84).normalize();
    const up = v(-0.22, 1, 0);
    const yA = up.clone().addScaledVector(axis, -up.dot(axis)).normalize();
    const xA = new THREE.Vector3().crossVectors(yA, axis);
    fd.matrix.makeBasis(xA, yA, axis).setPosition(tailP);
    fd.matrix.decompose(fd.position, fd.quaternion, fd.scale);
    const neckP = tailP.clone().addScaledVector(axis, 0.44).addScaledVector(yA, -0.02);
    const contact = tailP.clone().addScaledVector(axis, 0.2).addScaledVector(yA, 0.05);
    const tip = new THREE.Vector3();
    folk.animate((t) => {
      f.rest();
      pose.sit(f, { knee: 1.45, lean: 0.02 });
      // tapping the right foot to the tune
      f.bones[B.shinR].rotation.x = 1.45 - 0.12 * Math.max(0, Math.sin(t * 8.4));
      f.bones[B.head].rotation.z = -0.22;
      f.bones[B.head].rotation.y = 0.35;
      f.bones[B.head].rotation.x = 0.18;
      f.bones[B.chest].rotation.y = 0.08 * Math.sin(t * 2.1);
      reach(f, 'L', neckP, { elbow: v(0.1, -1, 0.15), roll: 1.2 });
      // the bow: long strokes, a quick one now and then
      const s = 0.5 + 0.5 * Math.sin(t * 4.2 + 0.6 * Math.sin(t * 1.3));
      const k = 0.1 + 0.42 * s;
      const hand = contact.clone().addScaledVector(xA, -k).addScaledVector(yA, 0.03);
      reach(f, 'R', hand, { elbow: v(-1, -0.4, -0.2), roll: -0.3 });
      f.hold('R', 0.6);
      f.hold('L', 0.5);
      tip.copy(hand).addScaledVector(xA, 0.68);
      aimAlong(bw, hand, tip, 'z');
      bw.rotateZ(Math.PI / 2);
    });
  }

  // --- the landlady, sweeping by the porch --------------------------------------------------------------------------------
  {
    const f = folk.figure(find(tavernFolk, (s) => s.dress !== undefined && s.hat === 'headscarf' && s.shawl === undefined, 760), 1.9, FLOOR, 0.75, 0.9);
    const broom = flatten(propBroom(1.15), mats.plain(0xffffff, 0.8, 0, { side: THREE.DoubleSide }));
    props.add(broom);
    folk.animate((t) => {
      f.rest();
      // working slowly along the boards and back
      const d = 0.6 * Math.sin(t * 0.09);
      f.mesh.position.x = 1.75 + d;
      f.mesh.rotation.y = 0.9 + 0.5 * Math.sin(t * 0.09 + 1.2);
      const b = pose.sweep(f, t);
      aimAlong(broom, f.mesh.localToWorld(b.foot.clone()), f.mesh.localToWorld(b.top.clone()), 'y');
    });
  }

  // --- the pipe-smoker, leaning on the east rail -----------------------------------------------------------------------------
  let pipeHead: Figure | null = null;
  {
    const f = folk.figure({ ...find(fisher, (s) => s.dress === undefined && s.hat === 'bandana', 780), pipe: true }, DECK.x1 - 0.42, FLOOR, -1.55, Math.PI / 2);
    pipeHead = f;
    folk.animate((t) => {
      f.rest();
      pose.idle(f, t, 11);
      f.bones[B.spine].rotation.x = 0.38;
      f.bones[B.head].rotation.x -= 0.25;
      reach(f, 'L', v(0.12, 1.08, 0.36), { roll: 0.5 });
      // the right hand to the pipe now and then
      const u = (t % 11) / 11;
      const p = ease(0.1, 0.18, u) * ease(0.45, 0.37, u);
      reach(f, 'R', v(-0.12 + 0.1 * p, 1.08 + 0.42 * p, 0.36 - 0.12 * p), { roll: 0.5 - 0.6 * p, elbow: v(-1, -0.6, -0.1) });
    });
  }

  // --- the sleeper in the hammock, west deck ------------------------------------------------------------------------------------
  const hammock = new THREE.Group();
  {
    const x = -2.55;
    const z0 = -4.35;
    const z1 = -1.55;
    const top = FLOOR + 1.35;
    hammock.position.set(x, top, (z0 + z1) / 2);
    group.add(hammock);
    const posts = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ color: 0x5a4632, roughness: 0.8 });
    for (const z of [z0 - 0.12, z1 + 0.12]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 1.6, 7).translate(x, FLOOR + 0.8, z), wood);
      p.castShadow = p.receiveShadow = true;
      posts.add(p);
    }
    group.add(posts);
    // the cloth: a sling sagging between the ends, gathered to points
    const L = z1 - z0;
    const geo = new THREE.PlaneGeometry(1, 1, 18, 6);
    const ap = geo.attributes.position;
    for (let i = 0; i < ap.count; i++) {
      const u = ap.getX(i) + 0.5;
      const w = ap.getY(i) * 2;
      const span = Math.sin(Math.PI * Math.min(1, Math.max(0, (u - 0.12) / 0.76)));
      const zz = -L / 2 + u * L;
      const sag = 0.78 * Math.sin(Math.PI * u) ** 0.8;
      ap.setXYZ(i, w * 0.46 * span, -sag + w * w * 0.26 * span, zz);
    }
    geo.computeVertexNormals();
    const stripes = awningTexture();
    stripes.rotation = Math.PI / 2;
    stripes.repeat.set(1, 0.6);
    const cloth = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: stripes, color: 0xc8b8a0, roughness: 0.9, side: THREE.DoubleSide }));
    cloth.castShadow = cloth.receiveShadow = true;
    hammock.add(cloth);
    for (const s of [-1, 1]) {
      const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.2, 4).rotateX(Math.PI / 2).translate(0, 0, (s * (L + 0.2)) / 2), new THREE.MeshStandardMaterial({ color: 0xb8a27a }));
      hammock.add(rope);
    }
    // the sleeper: on his back, head to the north, hat over his face
    const f = folk.figure(find(sailor, (s) => s.hat === 'tricorn' && s.beard !== 'none', 800), 0, 0, 0, 0);
    hammock.add(f.mesh);
    f.mesh.position.set(0, -0.74, 0.85);
    f.mesh.rotation.set(-Math.PI / 2 + 0.12, 0, 0);
    folk.animate((t) => {
      f.rest();
      f.bones[B.thighL].rotation.x = -0.35;
      f.bones[B.thighR].rotation.x = -0.25;
      f.bones[B.shinL].rotation.x = 0.3;
      f.bones[B.shinR].rotation.x = 0.15;
      f.bones[B.spine].rotation.x = 0.28;
      f.bones[B.chest].rotation.x = 0.05 + 0.03 * Math.sin(t * 1.1);
      f.bones[B.head].rotation.x = 0.35;
      // hands folded on his chest
      reach(f, 'L', v(0.05, 1.18, 0.16), { roll: 0.3 });
      reach(f, 'R', v(-0.05, 1.22, 0.17), { roll: 0.3 });
      hammock.rotation.z = 0.07 * Math.sin(t * 0.75);
    });
  }

  // --- the fisherman on the east edge, legs over the side --------------------------------------------------------------------
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 12 }, () => new THREE.Vector3())), new THREE.LineBasicMaterial({ color: 0xd8d0c0, transparent: true, opacity: 0.6 }));
  line.frustumCulled = false;
  group.add(line);
  const float = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshStandardMaterial({ color: 0xd83a2a, roughness: 0.5 }));
  group.add(float);
  {
    const seat = v(DECK.x1 + 0.08, FLOOR, 0.95);
    const f = folk.figure(find(fisher, (s) => s.dress === undefined && s.hat === 'straw' && s.beard !== 'none', 820), seat.x, seatY(seat), seat.z, Math.PI / 2);
    const rodG = new THREE.Group();
    const rodM = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.016, 2.6, 5).translate(0, 1.3, 0), new THREE.MeshStandardMaterial({ color: 0x8a6a3a, roughness: 0.6 }));
    rodM.castShadow = true;
    rodG.add(rodM);
    f.mesh.add(rodG);
    const butt = v(-0.02, 0.98, 0.22);
    const tipL = new THREE.Vector3();
    const pts = Array.from({ length: 12 }, () => new THREE.Vector3());
    const fl = v(7.9, 0, 1.6);
    folk.animate((t) => {
      f.rest();
      pose.sit(f, { knee: 1.35, splay: 0.18, lean: 0.12 });
      f.bones[B.shinL].rotation.x = 1.35 + 0.18 * Math.sin(t * 0.7);
      f.bones[B.shinR].rotation.x = 1.35 + 0.18 * Math.sin(t * 0.7 + 2.5);
      // a bite every so often: the rod lifts
      const u = (t % 17) / 17;
      const bite = ease(0.7, 0.74, u) * ease(0.86, 0.78, u);
      const dir = v(0.08, 0.55 + 0.35 * bite + 0.03 * Math.sin(t * 0.9), 0.85).normalize();
      aimAlong(rodG, butt, butt.clone().add(dir), 'y');
      reach(f, 'R', butt.clone().addScaledVector(dir, 0.04), { roll: 0.4 });
      reach(f, 'L', butt.clone().addScaledVector(dir, 0.36), { roll: 0.6, elbow: v(0.8, -1, 0) });
      f.hold('L');
      f.hold('R');
      f.bones[B.head].rotation.x = 0.25;
      tipL.copy(butt).addScaledVector(dir, 2.6);
      const tipW = f.mesh.localToWorld(tipL.clone());
      const by = -0.01 + 0.012 * Math.sin(t * 2.3) - 0.06 * ease(0.68, 0.72, u) * ease(0.8, 0.74, u);
      float.position.set(fl.x + 0.05 * Math.sin(t * 0.4), by, fl.z);
      for (let i = 0; i < pts.length; i++) {
        const k = i / (pts.length - 1);
        pts[i].lerpVectors(tipW, float.position, k);
        pts[i].y -= Math.sin(Math.PI * k) * 0.25 * (1 - bite);
      }
      (line.geometry as THREE.BufferGeometry).setFromPoints(pts);
      sea.ripples[3].set(float.position.x, float.position.z, 0.6, 0.2 + 0.6 * bite);
    });
  }

  // --- the bartender, polishing a tankard -------------------------------------------------------------------------------------
  {
    const p = spots.bartender;
    const f = folk.figure(find(tavernFolk, (s) => s.dress === undefined && s.hair === 'bald', 840), p.x, p.y, p.z, 0);
    const mug = tankard();
    mug.position.set(0, -0.055, 0.01);
    folk.attach(f.bones[B.handL], mug);
    folk.animate((t) => {
      f.rest();
      pose.idle(f, t, 13);
      const a = t * 3.2;
      reach(f, 'L', v(0.06, 1.15, 0.36), { roll: 0.6 });
      reach(f, 'R', v(0.04 + 0.04 * Math.cos(a), 1.18 + 0.04 * Math.sin(a), 0.4), { roll: 0.2 });
      keepUpright(mug, 0, 0);
    });
  }

  // --- the net-maker on his stool ----------------------------------------------------------------------------------------------
  {
    const p = spots.netStool;
    const f = folk.figure(find(fisher, (s) => s.dress === undefined && s.hat === 'none' && s.beard !== 'none', 860), p.x + 0.05, FLOOR + 0.4 - pose.SEAT, p.z - 0.05, -Math.PI / 2);
    folk.animate((t) => {
      f.rest();
      pose.sit(f, { knee: 1.6, splay: 0.3, lean: 0.32 });
      f.bones[B.head].rotation.x = 0.45;
      const a = t * 2.6;
      reach(f, 'L', v(0.1, 0.88, 0.42), { roll: 0.4 });
      reach(f, 'R', v(-0.08 + 0.06 * Math.sin(a), 0.92 + 0.05 * Math.max(0, Math.sin(a * 0.5)), 0.44 + 0.04 * Math.cos(a)), { roll: 0.2 });
    });
  }

  // --- the cook at the hearth, stirring the pot ----------------------------------------------------------------------------------
  {
    const p = spots.cook;
    const f = folk.figure(find(tavernFolk, (s) => s.dress === undefined && s.apron !== undefined && s.hat === 'knit', 880), p.x, p.y, p.z, Math.PI);
    const ladle = new THREE.Group();
    const lm = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.012, 0.75, 5).translate(0, 0.375, 0), new THREE.MeshStandardMaterial({ color: 0x6a4a2a, roughness: 0.7 }));
    lm.castShadow = true;
    ladle.add(lm);
    props.add(ladle);
    const pot = spots.pot;
    const local = new THREE.Vector3();
    folk.animate((t) => {
      f.rest();
      pose.idle(f, t, 17);
      f.bones[B.spine].rotation.x = 0.22;
      f.bones[B.head].rotation.x = 0.4;
      f.mesh.updateMatrixWorld(true);
      local.copy(pot);
      f.mesh.worldToLocal(local);
      const a = t * 1.7;
      const hand = local.clone().add(v(0.07 * Math.cos(a), 0.42, 0.07 * Math.sin(a)));
      reach(f, 'R', hand, { roll: 0.3, elbow: v(-1, -0.5, -0.3) });
      reach(f, 'L', v(0.2, 0.98, 0.04), { elbow: v(1, 0, -0.3) });
      f.hold('R', 0.9);
      const hw = f.mesh.localToWorld(hand.clone().add(v(0, 0.08, 0)));
      const bottom = pot.clone().add(v(0.05 * Math.cos(a), -0.12, 0.05 * Math.sin(a)));
      aimAlong(ladle, bottom, hw, 'y');
    });
  }

  // --- the child: off the net-maker's platform, a swim, and back up the ladder -----------------------------------------------------
  let splashAt: V3 | undefined;
  {
    const st = find(harbourChild, (s) => s.dress === undefined && s.hat === 'none', 900);
    const sc = st.scale ?? 0.62;
    const from = spots.jumpFrom.clone();
    const lad = spots.hutLadder.clone();
    const f = folk.figure(st, from.x, from.y, from.z, 0);
    const entry = v(from.x + 0.1, 0, from.z + 1.0);
    const climbZ = lad.z + 0.2 * sc;
    const climbBottom = -0.72;
    const SWIM_Y = -0.62;
    folk.animate((t) => {
      f.rest();
      const T = 18;
      const u = t % T;
      const m = f.mesh;
      const bn = f.bones;
      m.rotation.set(0, 0, 0);
      splashAt = undefined;
      if (u < 2.5) {
        // at the edge, swinging the arms, working up to it
        m.position.copy(from);
        m.rotation.y = 0;
        const sw = Math.sin(u * 5);
        bn[B.armL].rotation.x = -0.5 * sw * ease(1.2, 2.2, u);
        bn[B.armR].rotation.x = -0.5 * sw * ease(1.2, 2.2, u);
        bn[B.spine].rotation.x = 0.25 * ease(1.6, 2.4, u);
        bn[B.thighL].rotation.x = bn[B.thighR].rotation.x = -0.4 * ease(1.8, 2.45, u);
        bn[B.shinL].rotation.x = bn[B.shinR].rotation.x = 0.8 * ease(1.8, 2.45, u);
        m.position.y -= 0.08 * ease(1.8, 2.45, u);
      } else if (u < 3.35) {
        // the leap: a cannonball, knees hugged
        const k = (u - 2.5) / 0.85;
        const tt = u - 2.5;
        m.position.set(from.x + (entry.x - from.x) * k, from.y + 2.0 * tt - 4.9 * tt * tt, from.z + (entry.z - from.z) * k);
        m.rotation.x = 0.4 * k;
        const tuck = ease(0, 0.3, k);
        bn[B.thighL].rotation.x = bn[B.thighR].rotation.x = -1.7 * tuck;
        bn[B.shinL].rotation.x = bn[B.shinR].rotation.x = 2.2 * tuck;
        bn[B.spine].rotation.x = 0.4 * tuck;
        reach(f, 'L', v(0.1, 0.62, 0.42), { roll: 0.3 });
        reach(f, 'R', v(-0.1, 0.62, 0.42), { roll: 0.3 });
        if (k > 0.85) splashAt = entry.clone();
      } else if (u < 4.0) {
        // under
        m.position.set(entry.x, -1.15, entry.z);
        if (u < 3.7) splashAt = entry.clone();
      } else if (u < 8.0) {
        // a dog-paddle to the ladder
        const k = ease(4.0, 8.0, u);
        const p = entry.clone().lerp(v(lad.x, 0, climbZ + 0.25), k);
        m.position.set(p.x, SWIM_Y + 0.03 * Math.sin(u * 6), p.z);
        const dx = lad.x - entry.x;
        const dz = climbZ + 0.25 - entry.z;
        m.rotation.y = Math.atan2(dx, dz);
        m.rotation.x = 0.55;
        const a = u * 6;
        reach(f, 'L', v(0.15, 1.25 + 0.06 * Math.sin(a), 0.35 + 0.15 * Math.cos(a)), { roll: -0.8 });
        reach(f, 'R', v(-0.15, 1.25 + 0.06 * Math.sin(a + Math.PI), 0.35 + 0.15 * Math.cos(a + Math.PI)), { roll: -0.8 });
        bn[B.thighL].rotation.x = -0.5 + 0.4 * Math.sin(a);
        bn[B.thighR].rotation.x = -0.5 - 0.4 * Math.sin(a);
        bn[B.head].rotation.x = -0.5;
        sea.ripples[2].set(p.x, p.z, 0.3, 0.6);
      } else if (u < 14.0) {
        // up the ladder, facing it
        const k = (u - 8.0) / 6.0;
        m.position.set(lad.x, climbBottom + (FLOOR - 0.33 - climbBottom) * k, climbZ);
        m.rotation.y = Math.PI;
        pose.climb(f, u * 2.2, { gap: 0.2, rung: 0.3 / sc });
        if (k < 0.3) sea.ripples[2].set(lad.x, climbZ, 0.3, 0.5 * (1 - k / 0.3));
      } else if (u < 15.0) {
        // over the top, onto the boards
        const k = ease(14.0, 15.0, u);
        m.position.set(lad.x, FLOOR - 0.33 + 0.33 * k, climbZ - 0.45 * k);
        m.rotation.y = Math.PI;
        bn[B.thighL].rotation.x = -1.2 * (1 - k);
        bn[B.shinL].rotation.x = 1.3 * (1 - k);
        bn[B.spine].rotation.x = 0.4 * (1 - k);
      } else if (u < 16.6) {
        // a trot back to the edge
        const k = ease(15.0, 16.6, u);
        const a = v(lad.x, FLOOR, climbZ - 0.45);
        m.position.copy(a.lerp(from, k));
        m.rotation.y = Math.atan2(from.x - lad.x, from.z - (climbZ - 0.45));
        pose.walk(f, u * 9, { stride: 0.8 });
      } else {
        // turning to the water again
        m.position.copy(from);
        const k = ease(16.6, 17.4, u);
        m.rotation.y = Math.atan2(from.x - lad.x, from.z - (climbZ - 0.45)) * (1 - k);
        pose.idle(f, t, 19);
      }
      if (u > 4.0 && u < 8.0) return;
      if (!(u > 8.0 && u < 8.0 + 6.0 * 0.3)) sea.ripples[2].w = Math.max(0, sea.ripples[2].w - 0.02);
      if (splashAt) sea.ripples[2].set(entry.x, entry.z, 0.0, 1.0);
    });
  }

  return {
    group,
    pickables: folk.pickables,
    pipe: () => {
      if (!pipeHead) return undefined;
      const b = pipeHead.bones[B.head];
      b.updateWorldMatrix(true, false);
      return b.localToWorld(v(-0.05, 0.03, 0.22));
    },
    splash: () => splashAt,
    update(t, dt) {
      folk.update(t, dt);
    },
  };
}
