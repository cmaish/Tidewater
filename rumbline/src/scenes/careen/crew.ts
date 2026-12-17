import {
  B,
  HAIR,
  SKIN,
  THREE,
  aimAlong,
  pirateCaptain,
  pose,
  propBarrel,
  propCrate,
  reach,
  sailTexture,
  sailor,
  shipwright,
  townsfolk,
  type Figure,
  type SceneContext,
  type Style,
} from '../../common';
import type { Brig } from './brig';
import type { Camp } from './camp';
import { h } from './terrain';
import { ladle, sailDrape, scraper, spyglass, tarBrush, type PoleTool } from './tools';

/**
 * The Wager's people at work on her: two scrapers on the staging and one wading in the shallows, working the weed
 * and barnacles off her bottom with long-handled scrapers; two tarring her (one dipping his brush in the smoking
 * pot by the bow); a hand taking up on the main tackle's fall; the cook stirring the kettle under the awning; the
 * lookout on the point with his glass; the captain by the guns; a man carrying a keg up from the boat; and an old
 * hand on a crate mending a sail.
 */

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const ease = (x: number) => {
  const k = clamp01(x);
  return k * k * (3 - 2 * k);
};

/** The first seed from `start` whose style passes the test. */
function find(make: (seed: number) => Style, test: (s: Style) => boolean, start = 1): Style {
  for (let s = start; s < start + 4000; s++) {
    const st = make(s);
    if (test(st)) return st;
  }
  return make(start);
}

/** Where the scrapers work (world x, and the heights on her bottom they reach between): two from the staging, two wading. */
export const SCRAPERS = [
  { x: -6.75, lo: 1.05, hi: 1.95, staged: true },
  { x: -4.0, lo: 1.15, hi: 2.1, staged: true },
  { x: -8.9, lo: 0.45, hi: 1.25, staged: false },
  { x: -1.3, lo: 0.5, hi: 1.35, staged: false },
];

export interface Crew {
  group: THREE.Group;
  pickables: THREE.Object3D[];
  update(t: number, dt: number): void;
}

export function buildCrew(_ctx: SceneContext, brig: Brig, camp: Camp): Crew {
  const folk = townsfolk();
  const group = new THREE.Group();
  const tools = new THREE.Group();
  group.add(folk.group, tools);
  const local = (f: Figure, p: THREE.Vector3) => f.mesh.worldToLocal(p.clone());
  const world = (f: Figure, p: THREE.Vector3) => f.mesh.localToWorld(p.clone());
  const facing = (from: THREE.Vector3, to: THREE.Vector3) => Math.atan2(to.x - from.x, to.z - from.z);

  /** A patch of the hull, sampled once (raycasts are dear): lo/hi heights × three stations along her. */
  function patch(x: number, ylo: number, yhi: number, span = 0.5) {
    const grid: THREE.Vector3[][] = [];
    for (const dx of [-span, 0, span]) {
      const col: THREE.Vector3[] = [];
      for (const y of [ylo, yhi]) {
        const p = brig.hullAt(x + dx, y) ?? V(x + dx, y, 2.4);
        p.z += 0.025;
        col.push(p);
      }
      grid.push(col);
    }
    /** u: -1 … 1 along her, v: 0 (low) … 1 (high). */
    return (u: number, v: number) => {
      const k = Math.min(1.999, Math.max(0, u + 1));
      const i = Math.floor(k);
      const f = k - i;
      const a = grid[i][0].clone().lerp(grid[i + 1][0], f);
      const b = grid[i][1].clone().lerp(grid[i + 1][1], f);
      return a.lerp(b, v);
    };
  }

  /**
   * Working a pole tool against something: the tool's end on `head` (world), the right hand at `grip` (figure
   * space, by the hip), the left hand `lead` further up the pole toward the head; the pole runs on `over` past the
   * right hand.
   */
  function poleWork(f: Figure, tool: PoleTool, head: THREE.Vector3, grip: THREE.Vector3, lead = 0.42, over = 0.22) {
    f.mesh.updateMatrixWorld(true);
    const H = local(f, head);
    const d = grip.clone().sub(H).normalize();
    const front = grip.clone().addScaledVector(d, -lead);
    reach(f, 'R', grip.clone().add(V(0, -0.02, 0)), { elbow: V(-0.7, -0.5, -0.6), roll: -0.4 });
    reach(f, 'L', front.clone().add(V(0, -0.02, 0)), { elbow: V(0.8, -0.7, -0.1), roll: 0.4 });
    f.hold('L');
    f.hold('R');
    const butt = world(f, grip.clone().addScaledVector(d, over));
    aimAlong(tool.group, head, butt, 'y');
    tool.setLength(head.distanceTo(butt));
  }

  /** Braced for pushing: left foot forward, leaning in by `lean`. */
  function brace(f: Figure, lean: number, look = -0.2) {
    const b = f.bones;
    b[B.thighL].rotation.x = -0.32;
    b[B.shinL].rotation.x = 0.3;
    b[B.thighR].rotation.x = 0.18;
    b[B.shinR].rotation.x = 0.08;
    b[B.hips].position.y -= 0.03;
    b[B.spine].rotation.x = lean;
    b[B.head].rotation.x = look;
  }

  // --- scrapers: two on the staging, two wading -------------------------------------------------------------------------
  const st = camp.spots.stage;
  const looks = [
    find(sailor, (s) => s.hat === 'knit' && s.rolled === true && s.feet === 'bare', 11),
    find(sailor, (s) => s.hat === 'bandana' && s.stripe !== undefined && s.feet === 'bare', 31),
    find(sailor, (s) => s.hat === 'none' && s.legs === 'rolled' && s.beard !== 'none', 51),
    find(sailor, (s) => s.hat === 'none' && s.hair === 'tied' && s.legs === 'wide', 61),
  ];
  const scrapers = SCRAPERS.map((w, i) => ({ ...w, z: w.staged ? st.z + 0.03 * i : 0, y: w.staged ? st.y + 0.05 + 0.03 * i : 0, style: looks[i] }));
  scrapers.forEach((w, i) => {
    const surf = patch(w.x, w.lo, w.hi, 0.45);
    if (!w.staged) {
      // wading: stand off the hull at a pole's length
      const mid = surf(0, 0.5);
      w.z = mid.z + 1.25;
      w.y = h(w.x, w.z);
    }
    const f = folk.figure(w.style, w.x, w.y, w.z, Math.PI + 0.05 * (i - 1));
    const tool = scraper();
    tools.add(tool.group);
    const rate = 2.1 + i * 0.35;
    const ph = i * 2.1;
    folk.animate((t) => {
      f.rest();
      const a = t * rate + ph;
      // the push up the bottom (quick) and the draw back (slower)
      const s = 0.5 - 0.5 * Math.cos(a + 0.35 * Math.sin(a));
      const u = 0.75 * Math.sin(t * 0.17 + ph);
      brace(f, 0.1 + 0.14 * s, -0.28 - 0.1 * s);
      f.bones[B.chest].rotation.y = 0.12 * u;
      poleWork(f, tool, surf(u, 0.15 + 0.7 * s), V(-0.13, 0.97 + 0.05 * s, 0.12 + 0.2 * s));
    });
  });

  // --- tarring by the bow: one on the hull, one dipping at the pot --------------------------------------------------------
  const pot = camp.spots.tarPot;
  {
    const x = pot.x - 2.0;
    const surf = patch(x, 0.55, 1.35, 0.35);
    const mid = surf(0, 0.5);
    const z = mid.z + 1.05;
    const f = folk.figure(find(shipwright, (s) => s.apron === undefined && s.hat !== 'none' && s.hat !== undefined, 7), x, h(x, z), z, Math.PI - 0.1);
    const tool = tarBrush();
    tools.add(tool.group);
    folk.animate((t) => {
      f.rest();
      const s = 0.5 + 0.5 * Math.sin(t * 2.6);
      const u = 0.8 * Math.sin(t * 0.3);
      brace(f, 0.12 + 0.08 * s, -0.22);
      poleWork(f, tool, surf(u, 0.2 + 0.6 * s), V(-0.12, 1.0 + 0.04 * s, 0.16 + 0.12 * s), 0.38, 0.45);
    });
  }
  {
    const x = pot.x - 0.3;
    const z = pot.z + 0.8;
    const at = V(x, h(x, z), z);
    const surf = patch(pot.x - 1.7, 0.7, 1.5, 0.3);
    const dip = pot.clone().add(V(0, 0.5, 0));
    const toPot = facing(at, pot);
    const toHull = facing(at, surf(0, 0.5));
    const f = folk.figure(find(sailor, (s) => s.hat === 'straw' && s.feet === 'bare', 71), at.x, at.y, at.z, toHull);
    const tool = tarBrush();
    tools.add(tool.group);
    folk.animate((t) => {
      f.rest();
      // a 9 s round: turn to the pot, dip, turn back, brush
      const c = t % 9;
      const turn = ease(c / 1.1) * (1 - ease((c - 2.6) / 1.1));
      let dyaw = toPot - toHull;
      dyaw = Math.atan2(Math.sin(dyaw), Math.cos(dyaw));
      f.mesh.rotation.y = toHull + dyaw * turn;
      const s = 0.5 + 0.5 * Math.sin(t * 2.4);
      const onHull = surf(0.6 * Math.sin(t * 0.4), 0.25 + 0.55 * s);
      const dipAt = dip.clone().add(V(0, 0.05 * Math.sin(c * 6), 0));
      const head = onHull.lerp(dipAt, turn).add(V(0, 0.35 * Math.sin(Math.PI * clamp01(turn)) * (c < 2 || c > 2.6 ? 1 : 0), 0));
      brace(f, 0.14 + 0.18 * turn, -0.2 + 0.55 * turn);
      poleWork(f, tool, head, V(-0.12, 1.0, 0.16), 0.36, 0.4);
    });
  }

  // --- on the main tackle's fall ----------------------------------------------------------------------------------------
  {
    const { from, to } = camp.spots.fall;
    const dir = from.clone().sub(to);
    dir.y = 0;
    dir.normalize();
    const at = to.clone().addScaledVector(dir, -0.36);
    at.y = h(at.x, at.z);
    const tail = to.clone().addScaledVector(from.clone().sub(to).normalize(), -1.2);
    const f = folk.figure(find(sailor, (s) => s.stripe !== undefined && s.hat === 'knit' && s.rolled === true, 91), at.x, at.y, at.z, facing(at, from));
    folk.animate((t) => {
      f.rest();
      f.mesh.updateMatrixWorld(true);
      pose.haul(f, t, local(f, from), local(f, tail));
    });
  }

  // --- the cook at the kettle ----------------------------------------------------------------------------------------------
  {
    const k = camp.spots.kettle;
    const at = V(k.x + 0.05, 0, k.z - 0.66);
    at.y = h(at.x, at.z);
    const cook: Style = {
      kind: 'human',
      skin: SKIN.dark[1],
      hair: 'bald',
      hairColor: HAIR.grey,
      beard: 'full',
      beardColor: HAIR.grey,
      earring: true,
      jacket: 0x3a2a1e,
      trousers: 0x5a5446,
      shirt: 0xe8e0d0,
      rolled: true,
      apron: 0xd8d0bc,
      legs: 'rolled',
      feet: 'bare',
      hat: 'headscarf',
      hatColor: 0xc8501e,
      peg: 'L',
    };
    const f = folk.figure(cook, at.x, at.y, at.z, 0.05);
    const tool = ladle();
    tools.add(tool.group);
    folk.animate((t) => {
      f.rest();
      pose.idle(f, t, 3);
      const b = f.bones;
      b[B.spine].rotation.x = 0.16;
      b[B.head].rotation.x = 0.3;
      // stirring round the pot, now and then lifting the ladle to taste
      const a = t * 1.7;
      const taste = ease((((t % 14) - 10) / 0.8)) * (1 - ease(((t % 14) - 12.2) / 0.8));
      const bowl = k.clone().add(V(0.1 * Math.cos(a), 0.47 + 0.55 * taste, 0.1 * Math.sin(a) - 0.04 - 0.15 * taste));
      f.mesh.updateMatrixWorld(true);
      const B0 = local(f, bowl);
      const dirUp = V(-0.12, 1.12, 0.14).sub(B0).normalize();
      const hand = B0.clone().addScaledVector(dirUp, 0.62);
      reach(f, 'R', hand, { elbow: V(-0.8, -0.6, -0.2), roll: -0.3 });
      f.hold('R');
      // the other hand on the hip
      reach(f, 'L', V(0.19, 0.98, 0.03), { elbow: V(1, 0.1, -0.4), roll: 0.8 });
      const butt = world(f, hand.clone().addScaledVector(dirUp, 0.12));
      aimAlong(tool.group, bowl, butt, 'y');
      tool.setLength(bowl.distanceTo(butt));
    });
  }

  // --- the lookout on the point ------------------------------------------------------------------------------------------
  {
    const at = camp.spots.lookout.clone();
    const f = folk.figure(find(sailor, (s) => s.hat === 'knit' && s.stripe === undefined && s.waistcoat !== undefined, 111), at.x, at.y, at.z, 0.6);
    const glass = spyglass();
    tools.add(glass);
    const eye = V(0.034, 1.632, 0.1);
    const along = V(0, 0.05, 1).normalize();
    folk.animate((t) => {
      f.rest();
      // sweeping the horizon, and now and then lowering the glass
      f.mesh.rotation.y = 0.6 + 0.35 * Math.sin(t * 0.11);
      const low = ease((((t % 20) - 15) / 0.9)) * (1 - ease(((t % 20) - 18.3) / 0.9));
      const b = f.bones;
      b[B.thighL].rotation.x = -0.12;
      b[B.thighR].rotation.x = 0.1;
      b[B.head].rotation.y = 0.25 * low;
      const e = eye.clone().lerp(V(0.06, 1.12, 0.32), low);
      const d = along.clone().lerp(V(0.3, -0.6, 0.6).normalize(), low).normalize();
      reach(f, 'R', e.clone().addScaledVector(d, 0.1).add(V(0, -0.035, 0)), { elbow: V(-1, -0.7, 0.1), roll: -0.6 });
      reach(f, 'L', e.clone().addScaledVector(d, 0.36).add(V(0, -0.04, 0)), { elbow: V(0.8, -1, 0.3), roll: 0.6 });
      f.hold('L');
      f.hold('R');
      f.mesh.updateMatrixWorld(true);
      aimAlong(glass, world(f, e), world(f, e.clone().add(d)), 'z');
    });
  }

  // --- the captain by the guns ---------------------------------------------------------------------------------------------
  {
    const at = V(2.35, 0, -0.75);
    at.y = h(at.x, at.z);
    const f = folk.figure(find(pirateCaptain, (s) => s.hat === 'captain' && s.parrot === undefined && !s.peg && !s.hook, 131), at.x, at.y, at.z, -1.05);
    folk.animate((t) => {
      f.rest();
      pose.idle(f, t, 5);
      // a hand on the hip; every so often the other points at her, giving orders
      reach(f, 'L', V(0.19, 0.99, 0.02), { elbow: V(1, 0.1, -0.4), roll: 0.8 });
      const p = ease((((t % 16) - 9) / 0.7)) * (1 - ease(((t % 16) - 12.5) / 0.7));
      if (p > 0.001) {
        reach(f, 'R', V(-0.3, 0.96, 0.08).lerp(V(-0.22, 1.5, 0.55), p), { elbow: V(-1, -0.4, -0.3), roll: -0.2 });
        f.bones[B.head].rotation.y = 0.2 * p;
      }
    });
  }

  // --- a keg up from the boat to the stores, and back for another -----------------------------------------------------------
  {
    const A = V(5.35, 0, 2.2);
    const Bp = V(5.25, 0, -3.0);
    const len = A.distanceTo(Bp);
    const speed = 0.85;
    const leg = len / speed;
    const f = folk.figure(find(sailor, (s) => s.hat === 'bandana' && s.legs === 'wide' && s.stripe === undefined, 151), A.x, h(A.x, A.z), A.z, facing(A, Bp));
    const keg = propBarrel(0.15, 0.42);
    keg.rotation.x = Math.PI / 2;
    folk.attach(f.bones[B.chest], keg);
    folk.animate((t) => {
      f.rest();
      // there with the keg, a pause to set it down, back empty-handed, a pause to take up another
      const T = 2 * leg + 3;
      const c = t % T;
      let k: number;
      let carrying: boolean;
      let moving = true;
      if (c < leg) {
        k = c / leg;
        carrying = true;
      } else if (c < leg + 1.5) {
        k = 1;
        carrying = false;
        moving = false;
      } else if (c < 2 * leg + 1.5) {
        k = 1 - (c - leg - 1.5) / leg;
        carrying = false;
      } else {
        k = 0;
        carrying = true;
        moving = false;
      }
      const p = A.clone().lerp(Bp, k);
      f.mesh.position.set(p.x, h(p.x, p.z), p.z);
      const back = c >= leg + 1.5 && c < 2 * leg + 1.5;
      f.mesh.rotation.y = back ? facing(Bp, A) : facing(A, Bp);
      if (moving) pose.walk(f, (t * speed * 2 * Math.PI) / 1.2, { stride: 0.95 });
      else pose.idle(f, t, 8);
      keg.visible = carrying;
      if (carrying) {
        const cpos = pose.shoulderLoad(f, 'R', 0.16, t);
        keg.position.copy(cpos);
      }
    });
  }

  // --- the old hand mending a sail by the heap ------------------------------------------------------------------------------
  {
    const seat = V(7.15, 0, -1.25);
    seat.y = h(seat.x, seat.z);
    const crate = propCrate(0.5, 0.42, 0.42);
    crate.position.copy(seat);
    crate.rotation.y = -0.4;
    group.add(crate);
    const ry = -0.55;
    const f = folk.figure(find(sailor, (s) => s.hat === 'tricorn' && s.beard === 'full', 171), seat.x, seat.y + 0.42 - pose.SEAT, seat.z, ry);
    // the sail drawn from the heap across his knees
    f.mesh.updateMatrixWorld(true);
    const lapL = world(f, V(0.24, pose.SEAT + 0.1, 0.42));
    const lapR = world(f, V(-0.24, pose.SEAT + 0.1, 0.42));
    const sp = camp.spots.sail;
    const drape = sailDrape(sp.clone().add(V(-0.7, 0.22, 0.6)), sp.clone().add(V(-0.1, 0.25, 0.75)), lapL, lapR, sailTexture());
    group.add(drape);
    folk.animate((t) => {
      f.rest();
      pose.sit(f, { knee: 1.45, splay: 0.16, lean: 0.24 });
      const b = f.bones;
      b[B.head].rotation.x = 0.42;
      // the needle hand draws the thread out and up, the other holds the seam
      const c = (t * 0.55) % 1;
      const pull = Math.sin(Math.PI * clamp01(c / 0.6));
      reach(f, 'L', V(0.06, pose.SEAT + 0.14, 0.42), { elbow: V(1, -0.6, -0.2), roll: 0.3 });
      reach(f, 'R', V(-0.08 - 0.2 * pull, pose.SEAT + 0.15 + 0.22 * pull, 0.4 - 0.05 * pull), { elbow: V(-1, -0.4, -0.3), roll: -0.5 });
      f.hold('L', 0.7);
      f.hold('R', 0.8);
    });
  }

  return {
    group,
    pickables: folk.pickables,
    update: (t, dt) => folk.update(t, dt),
  };
}
