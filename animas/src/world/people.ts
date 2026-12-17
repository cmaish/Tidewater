import * as THREE from 'three';
import { boxUp } from '../kit';
import type { Materials } from '../materials';
import { rng } from '../textures';
import { FACADE_Z, PIER, QUAY_Y, SEA_Y, SIDEWALK_Y } from './layout';
import type { Water } from './water';
import { FigureBuilder, type Paint } from '../common/figure/builder';
import { apron, dress, jacket, legStuds, rebozo, seat } from '../common/figure/clothes';
import { hat } from '../common/figure/hats';
import { bareFoot, cuff, forearmBones, hand, shinBones, shoe, SIDES, sleeve, trouserLeg, upperArmBone } from '../common/figure/limbs';
import { FigureMaterial } from '../common/figure/material';
import { B, REST, RIG } from '../common/figure/rig';
import { guitarMesh } from '../common/instruments';
import { loft, V } from '../common/figure/shapes';
import { buildSkull } from '../common/figure/skull';
import { buildHuman, childHead, type BeardStyle, type HairStyle } from '../common/figure/human';

/**
 * The townsfolk: calacas, the dressed-up skeletons of Day of the Dead folk art. Each figure is one skinned
 * mesh (one draw call): a sculpted skull with a hinged jaw, bony hands with jointed fingers, and tailored
 * clothes that bend smoothly at the joints, on a skeleton posed and animated by hand in code.
 */

export { B };

export type HatKind = 'fedora' | 'sombrero' | 'straw' | 'flowers' | 'rebozo' | 'none' | 'tricorn' | 'bicorne' | 'captain' | 'bandana' | 'knit' | 'headscarf';

export interface Style {
  /** A calaca (the default: everything below kind is how Ánimas has always dressed them) or a living person. */
  kind?: 'calaca' | 'human';
  jacket: number;
  trousers: number;
  shirt?: number;
  tie?: number;
  /** Calacas: fedora, sombrero, straw, flowers, rebozo. Humans also: tricorn, bicorne, captain, bandana, knit, headscarf. */
  hat?: HatKind;
  hatColor?: number;
  band?: number;
  dress?: number;
  ruffle?: number;
  rolled?: boolean;
  bowtie?: boolean;
  studs?: boolean;
  scale?: number;
  sugar?: number;
  /** A waistcoat (in the jacket colour) over shirt sleeves instead of a jacket. */
  vest?: boolean;
  /** An apron in this colour (long over trousers, to the knee over a skirt). */
  apron?: number;

  // --- Living people only (kind: 'human'); calacas ignore all of these. ---
  /** Skin colour (see SKIN in common/figure/crowd). */
  skin?: number;
  /** Iris colour (default: one of four browns, greys and greens by seed). */
  eyes?: number;
  hair?: HairStyle;
  hairColor?: number;
  beard?: BeardStyle;
  /** Default: the hair colour. */
  beardColor?: number;
  /** An eyepatch over the left or right eye (the figure's own left, +x). */
  patch?: 'L' | 'R';
  /** A gold ring in the right ear. */
  earring?: boolean;
  /** A scar across the left cheek. */
  scar?: boolean;
  /** A clay pipe in the mouth. */
  pipe?: boolean;
  /** Stripes across the shirt in this colour. */
  stripe?: number;
  /** A waistcoat in this colour over the shirt. */
  waistcoat?: number;
  /** A long coat in the jacket colour: a frock coat, or a soldier's coat with buff cross-belts. */
  coat?: 'frock' | 'uniform';
  /** The coat's cuffs, lapels and collar (default: the jacket colour). */
  facings?: number;
  /** A sash round the waist in place of the belt. */
  sash?: number;
  /** trousers (to the shoe), wide (flared sailor's), breeches (to the knee, with stockings), rolled (to mid-shin). */
  legs?: 'trousers' | 'wide' | 'breeches' | 'rolled';
  stockings?: number;
  /** Default: bare under wide or rolled legs, else shoes. */
  feet?: 'shoes' | 'boots' | 'bare';
  /** A shawl over the shoulders (women). */
  shawl?: number;
  cutlass?: boolean;
  pistol?: boolean;
  spyglass?: boolean;
  /** A wooden leg in place of the left or right shin. */
  peg?: 'L' | 'R';
  /** A hook in place of the left or right hand. */
  hook?: 'L' | 'R';
  /** A parrot on the left shoulder, in this colour. */
  parrot?: number;
  /** A child: smaller (scale defaults to 0.62) with a larger head for the body. */
  child?: boolean;
}

export interface Figure {
  mesh: THREE.SkinnedMesh;
  bones: THREE.Bone[];
  /** Back to the rest pose (call before posing each frame): every joint straight, fingers relaxed or holding. */
  rest(): void;
  /** Curl a hand round something it holds (0 relaxed … 1 a fist); rest() keeps it. Props hung on a hand do this. */
  hold(side: 'L' | 'R', amount?: number): void;
}

const BONE = 0xe6dcc4;
let made = 0;

function seedOf(style: Style): number {
  const s = JSON.stringify(style);
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h ^ Math.imul(++made, 2654435761)) >>> 0;
}

/** The rest pose's joint angles: arms a touch away from the sides, elbows and fingers softly bent. */
const REST_ROT: Partial<Record<B, [number, number, number]>> = {
  [B.armL]: [0, 0, 0.07],
  [B.armR]: [0, 0, -0.07],
  [B.foreL]: [-0.1, 0, 0],
  [B.foreR]: [-0.1, 0, 0],
  [B.fingersL]: [0, 0, -0.3],
  [B.tipsL]: [0, 0, -0.35],
  [B.fingersR]: [0, 0, 0.3],
  [B.tipsR]: [0, 0, 0.35],
};

export function makeFigure(style: Style, mat: THREE.Material): Figure {
  const f = new FigureBuilder();
  const vary = rng(seedOf(style));
  if (style.kind === 'human') buildHuman(f, style, vary, style.child ? childHead(f) : f);
  else buildCalaca(f, style, vary);
  return rigFigure(f, style.scale ?? (style.child ? 0.62 : 1), mat);
}

function buildCalaca(f: FigureBuilder, style: Style, vary: () => number): void {
  const isDress = style.dress !== undefined;
  const boneCol = new THREE.Color(BONE).offsetHSL((vary() - 0.5) * 0.025, (vary() - 0.5) * 0.08, (vary() - 0.5) * 0.05);
  const bone: Paint = { color: boneCol, rough: 0.5 };
  const shirt: Paint = { color: style.shirt ?? 0xe8e0d0, rough: 0.78, sheen: 0.35 };
  const wool = (c: number): Paint => ({ color: c, rough: 0.84, sheen: 0.55 });

  buildSkull(f, { bone: boneCol, socket: new THREE.Color(0x140d0a), teeth: new THREE.Color(0xeee3c8), sugar: style.sugar, vary });
  const h = style.hat ?? 'none';
  if (h === 'rebozo') rebozo(f, { color: style.hatColor ?? 0x2a2420, rough: 0.82, sheen: 0.6 });
  else hat(f, h, style.hatColor ?? 0x2a2420, style.band, vary);

  if (isDress) {
    const d: Paint = { color: style.dress!, rough: 0.7, sheen: 0.5 };
    const ruffle: Paint = { color: style.ruffle ?? 0x111111, rough: 0.66, sheen: 0.55 };
    dress(f, { dress: d, ruffle, bone });
    for (const side of SIDES) {
      upperArmBone(f, side, bone);
      forearmBones(f, side, bone);
      hand(f, side, bone);
      shinBones(f, side, bone);
      shoe(f, side, { color: style.ruffle ?? 0x141012, rough: 0.3 }, { heel: 0.03, slim: 0.82, sole: 0.006 });
    }
    if (style.apron !== undefined) apron(f, { color: style.apron, rough: 0.8, sheen: 0.3 }, false);
  } else {
    const jk = wool(style.jacket);
    const tr = wool(style.trousers);
    jacket(f, { jacket: jk, shirt, tie: style.tie !== undefined ? { color: style.tie, rough: 0.45, sheen: 0.5 } : undefined, bowtie: style.bowtie, studs: style.studs, vest: style.vest, trousers: tr });
    seat(f, tr);
    for (const side of SIDES) {
      const fore = REST[side.fore];
      const sl = style.vest ? shirt : jk;
      if (style.rolled) {
        // sleeves pushed up past the elbow; bare forearms
        sleeve(f, side, sl, fore.y + 0.03, { open: false });
        f.add(loft([
          { y: fore.y + 0.065, rx: 0.046, rz: 0.049, x: fore.x },
          { y: fore.y + 0.045, rx: 0.052, rz: 0.055, x: fore.x },
          { y: fore.y + 0.022, rx: 0.05, rz: 0.053, x: fore.x },
          { y: fore.y + 0.012, rx: 0.042, rz: 0.044, x: fore.x },
        ], 12), null, sl, side.arm);
        forearmBones(f, side, bone, fore.y + 0.02);
      } else {
        sleeve(f, side, sl, REST[side.hand].y + 0.012);
        cuff(f, side, shirt);
      }
      hand(f, side, bone);
      if (style.rolled) {
        // trousers rolled to mid-shin, bare bony feet
        const k = REST[side.shin];
        trouserLeg(f, side, tr, k.y - 0.1);
        f.add(loft([
          { y: k.y - 0.07, rx: 0.06, rz: 0.064, x: k.x },
          { y: k.y - 0.095, rx: 0.065, rz: 0.069, x: k.x },
          { y: k.y - 0.125, rx: 0.06, rz: 0.064, x: k.x },
          { y: k.y - 0.13, rx: 0.05, rz: 0.052, x: k.x },
        ], 12), null, tr, side.shin);
        shinBones(f, side, bone, k.y - 0.08);
        bareFoot(f, side, bone);
      } else {
        trouserLeg(f, side, tr, 0.07);
        shoe(f, side, { color: style.studs ? 0x2a1a12 : 0x15110e, rough: 0.3 });
      }
    }
    if (style.studs) legStuds(f);
    if (style.apron !== undefined) apron(f, { color: style.apron, rough: 0.8, sheen: 0.3 }, true);
  }
}

function rigFigure(f: FigureBuilder, scale: number, mat: THREE.Material): Figure {
  // The skeleton.
  const bones: THREE.Bone[] = [];
  RIG.forEach(([parent, x, y, z], i) => {
    const b = new THREE.Bone();
    b.position.set(x, y, z);
    b.name = B[i];
    bones.push(b);
    if (parent >= 0) bones[parent].add(b);
  });
  const g = f.build();
  const mesh = new THREE.SkinnedMesh(g, mat);
  mesh.add(bones[0]);
  mesh.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(bones));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.userData.triangles = f.triangles;
  mesh.scale.setScalar(scale);
  const restPos = bones.map((b) => b.position.clone());
  const grip = { L: 0, R: 0 };
  const rest = () => {
    bones.forEach((b, i) => {
      const r = REST_ROT[i as B];
      if (r) b.rotation.set(r[0], r[1], r[2]);
      else b.rotation.set(0, 0, 0);
      b.position.copy(restPos[i]);
    });
    bones[B.fingersL].rotation.z = -(0.3 + 1.05 * grip.L);
    bones[B.tipsL].rotation.z = -(0.35 + 0.95 * grip.L);
    bones[B.fingersR].rotation.z = 0.3 + 1.05 * grip.R;
    bones[B.tipsR].rotation.z = 0.35 + 0.95 * grip.R;
  };
  const figure: Figure = {
    mesh,
    bones,
    rest,
    hold(side, amount = 1) {
      grip[side] = Math.min(1, Math.max(0, amount));
      const fl = bones[side === 'L' ? B.fingersL : B.fingersR];
      const tl = bones[side === 'L' ? B.tipsL : B.tipsR];
      const sg = side === 'L' ? -1 : 1;
      fl.rotation.z = sg * (0.3 + 1.05 * grip[side]);
      tl.rotation.z = sg * (0.35 + 0.95 * grip[side]);
    },
  };
  // A prop hung on a forearm or hand closes that hand round it.
  for (const [b, side] of [
    [B.foreL, 'L'],
    [B.handL, 'L'],
    [B.fingersL, 'L'],
    [B.foreR, 'R'],
    [B.handR, 'R'],
    [B.fingersR, 'R'],
  ] as const) {
    const hb = bones[b];
    hb.userData.grip = () => figure.hold(side);
    hb.userData.figure = figure;
  }
  rest();
  // Feet stay flat to the ground as the legs swing, unless a scene has turned them itself.
  const footL = bones[B.footL];
  const footR = bones[B.footR];
  const hemL = bones[B.hemL];
  const hemR = bones[B.hemR];
  const base = mesh.updateMatrixWorld;
  mesh.updateMatrixWorld = function (force?: boolean) {
    for (const [foot, thigh, shin] of [
      [footL, bones[B.thighL], bones[B.shinL]],
      [footR, bones[B.thighR], bones[B.shinR]],
    ] as const) {
      if (foot.userData.posed) continue;
      const lean = thigh.rotation.x + shin.rotation.x;
      const level = Number.isFinite(lean) ? Math.max(-0.6, Math.min(0.6, -lean)) * 0.85 : 0;
      foot.rotation.set(level, 0, 0);
    }
    // Skirts and aprons hang from the knees as the hips hang, whatever the thighs do.
    hemL.quaternion.copy(bones[B.thighL].quaternion).invert();
    hemR.quaternion.copy(bones[B.thighR].quaternion).invert();
    base.call(this, force);
  };
  return figure;
}

/** Hang a prop on a figure's bone (it moves with it and casts shadows); a hand closes round what it holds. */
export function hangOn(bone: THREE.Bone, obj: THREE.Object3D): void {
  bone.add(obj);
  obj.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) o.castShadow = true;
  });
  const grip = bone.userData.grip as (() => void) | undefined;
  if (grip) grip();
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _basis = new THREE.Matrix4();
const UPPER = REST[B.armL].y - REST[B.foreL].y;
const LOWER = REST[B.foreL].y - REST[B.handL].y + 0.05;

/**
 * Put a hand where it should be: turns the upper arm and forearm so the palm lands on `target` (a point in the
 * figure's own space, as its rest pose measures it). `elbow` is the way the elbow points (figure space; default
 * out and back), `roll` turns the wrist (positive turns the palm up). Call after posing the spine and chest.
 */
export function reach(f: Figure, side: 'L' | 'R', target: THREE.Vector3, o: { elbow?: THREE.Vector3; roll?: number } = {}): void {
  const s = side === 'L' ? 1 : -1;
  const arm = f.bones[side === 'L' ? B.armL : B.armR];
  const fore = f.bones[side === 'L' ? B.foreL : B.foreR];
  const hand = f.bones[side === 'L' ? B.handL : B.handR];
  const chest = f.bones[B.chest];
  // Work in the chest's space: the target, the shoulder, and the way the elbow should point.
  f.bones[B.root].updateMatrixWorld(true);
  const toChest = _m.copy(chest.matrixWorld).invert().multiply(f.mesh.matrixWorld);
  const t = target.clone().applyMatrix4(toChest);
  const pole = (o.elbow ?? V(s * 0.6, -0.3, -0.75)).clone().transformDirection(toChest);
  const sh = arm.position.clone();
  const d = t.clone().sub(sh);
  const dist = Math.min(Math.max(d.length(), 0.06), UPPER + LOWER - 1e-3);
  if (!Number.isFinite(dist)) return;
  const dh = d.normalize();
  // the elbow's angle from the law of cosines, bent toward the pole
  const cosA = Math.min(1, Math.max(-1, (UPPER * UPPER + dist * dist - LOWER * LOWER) / (2 * UPPER * dist)));
  const sinA = Math.sqrt(1 - cosA * cosA);
  const side2 = pole.clone().addScaledVector(dh, -pole.dot(dh));
  if (side2.lengthSq() < 1e-8) side2.set(0, -1, 0).addScaledVector(dh, dh.y);
  side2.normalize();
  const u = dh.clone().multiplyScalar(cosA).addScaledVector(side2, sinA).normalize();
  const elbowP = sh.clone().addScaledVector(u, UPPER);
  const v = sh.clone().addScaledVector(dh, dist).sub(elbowP).normalize();
  // The upper arm's frame: +y back up the arm, +z the way the forearm folds, +x across.
  const Y = u.clone().negate();
  let Z = v.clone().addScaledVector(u, -v.dot(u));
  if (Z.lengthSq() < 1e-6) Z = side2.clone().negate();
  Z.normalize();
  const X = new THREE.Vector3().crossVectors(Y, Z).normalize();
  Z.crossVectors(X, Y).normalize();
  _basis.makeBasis(X, Y, Z);
  arm.quaternion.setFromRotationMatrix(_basis);
  const bend = Math.acos(Math.min(1, Math.max(-1, u.dot(v))));
  fore.quaternion.copy(_q.setFromAxisAngle(V(1, 0, 0), -bend));
  hand.rotation.set(0, s * (o.roll ?? 0), 0);
}

export interface People {
  group: THREE.Group;
  pickables: THREE.Object3D[];
  update(t: number, dt: number): void;
}

export const sitThighs = (b: THREE.Bone[], knee = Math.PI / 2) => {
  b[B.thighL].rotation.x = -Math.PI / 2;
  b[B.thighR].rotation.x = -Math.PI / 2;
  b[B.shinL].rotation.x = knee;
  b[B.shinR].rotation.x = knee;
};

export function buildPeople(mats: Materials, town: Record<string, THREE.Vector3>, harbour: Record<string, THREE.Vector3>, water: Water): People {
  const group = new THREE.Group();
  const pickables: THREE.Object3D[] = [];
  const mat = new FigureMaterial();
  const anims: ((t: number, dt: number) => void)[] = [];
  const place = (f: Figure, x: number, y: number, z: number, ry: number) => {
    f.mesh.position.set(x, y, z);
    f.mesh.rotation.y = ry;
    group.add(f.mesh);
    pickables.push(f.mesh);
  };
  const attach = hangOn;

  // --- The guitarist, on a crate by the cantina door, in a studded black suit and a wide sombrero. ----------------
  {
    const f = makeFigure({ jacket: 0x161616, trousers: 0x161616, tie: 0x9a1a1a, hat: 'sombrero', hatColor: 0x1a1a1a, band: 0xbdbdbd, studs: true, sugar: 0x1aa0c8 }, mat);
    const x = -0.55;
    const z = FACADE_Z + 0.48;
    place(f, x, SIDEWALK_Y - 0.44, z, 0.25);
    const crate = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.44, 0.36).translate(0, 0.22, 0), mats.surface('planks', 0x8a6a48, { roughness: 0.8 }));
    crate.position.set(x, SIDEWALK_Y, z - 0.05);
    crate.rotation.y = 0.25;
    crate.castShadow = crate.receiveShadow = true;
    group.add(crate);
    // The guitar, built standing up (body at the bottom, soundboard to +z), then laid across his lap.
    const guitar = new THREE.Group();
    guitar.add(guitarMesh(1, 0xb0743a));
    const neckDir = V(0.8, 0.58, 0.16).normalize();
    const face = V(-0.12, 0.22, 0.97);
    face.addScaledVector(neckDir, -face.dot(neckDir)).normalize();
    guitar.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(neckDir, face), neckDir, face));
    guitar.position.copy(V(-0.06, 0.03, 0.21).addScaledVector(neckDir, -0.17));
    attach(f.bones[B.spine], guitar);
    const fret = V(0.01, 0.6, -0.028);
    const sound = V(0.0, 0.25, 0.07);
    const tmp = new THREE.Vector3();
    const inFigure = (p: THREE.Vector3) => f.mesh.worldToLocal(guitar.localToWorld(tmp.copy(p))).divideScalar(1);
    anims.push((t) => {
      const b = f.bones;
      f.rest();
      sitThighs(b);
      b[B.thighL].rotation.y = 0.25;
      b[B.thighR].rotation.y = -0.2;
      b[B.spine].rotation.x = 0.12;
      b[B.chest].rotation.x = 0.06;
      const beat = t * 2.1 * Math.PI;
      b[B.head].rotation.x = 0.12 + Math.sin(beat) * 0.06;
      b[B.head].rotation.z = Math.sin(t * 0.5) * 0.08;
      // left hand round the neck, sliding between chords; right hand strumming over the soundhole
      f.mesh.updateMatrixWorld(true);
      const chord = Math.floor(t / 2.85) % 3;
      reach(f, 'L', inFigure(fret.clone().setY(0.56 + chord * 0.045)), { elbow: V(0.3, -1, -0.2), roll: 0.35 });
      const strum = Math.sin(beat * 2);
      reach(f, 'R', inFigure(sound.clone().add(V(strum * 0.035, strum * 0.01, 0))), { elbow: V(-0.4, -0.2, -1), roll: -0.25 });
      b[B.handR].rotation.x = strum * 0.25;
      // a foot keeps time
      b[B.shinR].rotation.x = Math.PI / 2 - Math.max(0, Math.sin(beat)) * 0.12;
      // and he sings: the jaw opens on the phrases, rests between verses
      const verse = Math.sin(t * 0.21) > -0.3 ? 1 : 0;
      b[B.jaw].rotation.x = verse * (0.05 + 0.13 * Math.max(0, Math.sin(beat * 0.5)) * (0.6 + 0.4 * Math.sin(t * 1.7)));
      // fingers pressing the frets, a loose strumming hand
      f.hold('L', 0.75);
      f.hold('R', 0.3);
    });
  }

  // --- A couple dancing slowly in the street under the papel picado. -----------------------------------------------
  {
    const he = makeFigure({ jacket: 0x2c4034, trousers: 0x263a2e, shirt: 0xe4dccb, tie: 0x8a1a2a, hat: 'fedora', hatColor: 0x2a2018, band: 0x7a1a20 }, mat);
    const she = makeFigure({ jacket: 0, trousers: 0, dress: 0xb0185a, ruffle: 0x14101a, hat: 'flowers', hatColor: 0x1e141e, sugar: 0xe0287a, scale: 0.95 }, mat);
    const center = new THREE.Vector3(-3.9, QUAY_Y, -1.35);
    group.add(he.mesh, she.mesh);
    pickables.push(he.mesh, she.mesh);
    const w = new THREE.Vector3();
    const hisPoint = (p: THREE.Vector3) => he.mesh.localToWorld(w.copy(p));
    anims.push((t) => {
      const turn = t * 0.55;
      const step = t * Math.PI * 2 * 0.95;
      for (const [f, side] of [
        [he, 0],
        [she, Math.PI],
      ] as const) {
        const a = turn + side;
        const x = center.x + Math.cos(a) * 0.17;
        const z = center.z + Math.sin(a) * 0.17;
        f.mesh.position.set(x, center.y + Math.abs(Math.sin(step)) * 0.02, z);
        // face the partner
        f.mesh.rotation.y = Math.atan2(center.x - x, center.z - z);
        const b = f.bones;
        f.rest();
        const sw = Math.sin(step + side);
        b[B.thighL].rotation.x = sw * 0.2;
        b[B.thighR].rotation.x = -sw * 0.2;
        b[B.shinL].rotation.x = Math.max(0, -sw) * 0.32;
        b[B.shinR].rotation.x = Math.max(0, sw) * 0.32;
        b[B.hips].rotation.y = Math.sin(step) * 0.08;
        b[B.spine].rotation.z = Math.sin(step) * 0.04;
        // heads turned cheek to cheek, looking past each other's shoulder
        b[B.head].rotation.set(side ? 0.08 : -0.02, side ? -0.35 : 0.35, 0.12 * (side ? -1 : 1));
        if (side) b[B.hips].rotation.z = Math.sin(step * 0.5) * 0.05;
      }
      he.mesh.updateMatrixWorld(true);
      she.mesh.updateMatrixWorld(true);
      // His left hand holds hers out to the side; his right hand is on her back; hers rests on his shoulder.
      const held = hisPoint(V(0.3, 1.3, 0.2));
      reach(he, 'L', V(0.3, 1.3, 0.2), { elbow: V(0.5, -1, -0.3), roll: 0.2 });
      reach(she, 'R', she.mesh.worldToLocal(held.clone()), { elbow: V(-0.5, -1, -0.3), roll: 0.2 });
      reach(he, 'R', he.mesh.worldToLocal(she.mesh.localToWorld(w.set(0.07, 1.2, -0.05))), { elbow: V(-1, -0.5, 0) });
      reach(she, 'L', she.mesh.worldToLocal(hisPoint(V(-0.16, 1.41, 0.05))), { elbow: V(1, -0.6, 0), roll: -0.3 });
      he.hold('L', 0.65);
      she.hold('R', 0.65);
      he.hold('R', 0.15);
      she.hold('L', 0.4);
    });
  }

  // --- The fisherman, at the end of the pier, legs over the water, line out. ---------------------------------------
  {
    const f = makeFigure({ jacket: 0x4d6a86, trousers: 0x5a4a38, hat: 'straw', hatColor: 0xc4aa72, rolled: true }, mat);
    const s = harbour.fisher ?? new THREE.Vector3(PIER.headX0, PIER.deckY, 7.85);
    place(f, s.x + 0.16, s.y - 0.88, s.z, -Math.PI / 2);
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.014, 2.3, 5).translate(0, 1.15, 0), new THREE.MeshStandardMaterial({ color: 0x5a4024, roughness: 0.6 }));
    rod.position.set(0, 0, 0);
    rod.rotation.x = 0.0;
    const rodHolder = new THREE.Group();
    rodHolder.position.set(0, -0.255, 0.012);
    rodHolder.add(rod);
    attach(f.bones[B.foreR], rodHolder);
    const tip = new THREE.Object3D();
    tip.position.set(0, 2.3, 0);
    rod.add(tip);
    const float = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), new THREE.MeshStandardMaterial({ color: 0xd02a20, roughness: 0.4 }));
    const floatTop = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 6), new THREE.MeshStandardMaterial({ color: 0xf0f0f0, roughness: 0.4 }));
    floatTop.position.y = 0.03;
    float.add(floatTop);
    group.add(float);
    const floatHome = new THREE.Vector3(s.x - 2.35, SEA_Y, s.z + 0.35);
    const lineG = new THREE.BufferGeometry().setFromPoints(Array.from({ length: 12 }, () => new THREE.Vector3()));
    const line = new THREE.Line(lineG, new THREE.LineBasicMaterial({ color: 0x8a8478, transparent: true, opacity: 0.28 }));
    line.frustumCulled = false;
    group.add(line);
    const tipW = new THREE.Vector3();
    const rq = new THREE.Quaternion();
    const mq = new THREE.Quaternion();
    const rTilt = new THREE.Quaternion();
    const rodAim = new THREE.Euler();
    anims.push((t) => {
      const b = f.bones;
      f.rest();
      sitThighs(b);
      b[B.shinL].rotation.x = Math.PI / 2 + Math.sin(t * 0.8) * 0.15;
      b[B.shinR].rotation.x = Math.PI / 2 + Math.sin(t * 0.8 + 2) * 0.15;
      b[B.spine].rotation.x = 0.22;
      b[B.head].rotation.x = 0.15;
      b[B.head].rotation.y = Math.sin(t * 0.13) * 0.3;
      // A nibble every so often: the float dips and the rod lifts.
      const cycle = t % 11;
      const bite = cycle > 8 && cycle < 9.2 ? Math.sin((cycle - 8) * Math.PI * 4) * 0.5 + 0.5 : 0;
      const lift = cycle > 9.2 && cycle < 10.4 ? Math.sin(((cycle - 9.2) / 1.2) * Math.PI) : 0;
      reach(f, 'R', V(-0.1, 1.08 + lift * 0.1, 0.3 + lift * 0.04), { elbow: V(-0.6, -0.8, -0.2), roll: 0.1 });
      reach(f, 'L', V(0.12, 0.98, 0.3), { elbow: V(0.6, -0.8, -0.2), roll: 0.3 });
      // the rod points out over the water, rising on the strike, whatever the wrist is doing
      f.mesh.updateMatrixWorld(true);
      rodHolder.parent!.getWorldQuaternion(rq).invert();
      rodHolder.quaternion.copy(rq).multiply(f.mesh.getWorldQuaternion(mq)).multiply(rTilt.setFromEuler(rodAim.set(0.82 - lift * 0.3, 0.12, 0)));
      float.position.set(floatHome.x + Math.sin(t * 0.3) * 0.08, SEA_Y + 0.01 + Math.sin(t * 1.7) * 0.012 - bite * 0.05 + lift * 0.06, floatHome.z + Math.cos(t * 0.27) * 0.08);
      water.ripples[0].set(float.position.x, float.position.z, 0, 0.5 + bite * 1.2);
      // The line: a sagging curve from the rod tip to the float.
      tip.getWorldPosition(tipW);
      const pos = lineG.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < 12; i++) {
        const u = i / 11;
        const p = tipW.clone().lerp(float.position, u);
        p.y -= Math.sin(u * Math.PI) * (0.35 - lift * 0.25) * (1 - u * 0.3);
        pos.setXYZ(i, p.x, p.y, p.z);
      }
      pos.needsUpdate = true;
    });
  }

  // --- The smoker, leaning on the quay lamp in a navy pinstripe suit. -----------------------------------------------
  {
    const f = makeFigure({ jacket: 0x232a3c, trousers: 0x232a3c, tie: 0xb08a2a, hat: 'fedora', hatColor: 0x16161c, band: 0x6a1a1a }, mat);
    const s = harbour.smoker ?? new THREE.Vector3(-2.6, QUAY_Y, 0);
    place(f, s.x + 0.06, s.y, s.z + 0.02, 0.35);
    const ember = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 4), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.35, 0.08).multiplyScalar(8) }));
    const cigar = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.07, 5).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x5a3a20 }));
    cigar.position.set(0, -0.285, 0.03);
    ember.position.set(0, -0.285, 0.066);
    const hand = new THREE.Group();
    hand.add(cigar, ember);
    attach(f.bones[B.foreL], hand);
    town.cigar = new THREE.Vector3();
    anims.push((t) => {
      const b = f.bones;
      f.rest();
      // leaning on the post with the right shoulder, ankles crossed
      b[B.hips].rotation.z = 0.1;
      b[B.spine].rotation.z = 0.05;
      b[B.thighL].rotation.set(0.0, 0, -0.18);
      b[B.thighR].rotation.set(0.0, 0, 0.05);
      b[B.shinL].rotation.z = 0.12;
      // right hand in his trouser pocket
      reach(f, 'R', V(-0.16, 0.9, 0.06), { elbow: V(-1, 0, -0.4), roll: -0.4 });
      // a slow draw on the cigar every seven seconds
      const c = t % 7;
      const up = c < 2.4 ? Math.sin((c / 2.4) * Math.PI) : 0;
      b[B.head].rotation.set(-0.05 + up * 0.05, 0.35 * (1 - up) + Math.sin(t * 0.21) * 0.25 * (1 - up), 0);
      const low = V(0.17, 1.07, 0.16);
      const lips = V(0.035, 1.47, 0.16);
      reach(f, 'L', low.lerp(lips, up), { elbow: V(0.8, -0.6, 0.1), roll: 0.3 + up * 0.5 });
      b[B.jaw].rotation.x = up * 0.06;
      (ember.material as THREE.MeshBasicMaterial).color.setRGB(1, 0.35, 0.08).multiplyScalar(4 + up * 18);
      ember.getWorldPosition(town.cigar);
    });
  }

  // --- The waiter, between the door and the tables, tray held high. ----------------------------------------------
  {
    const f = makeFigure({ jacket: 0x17161a, trousers: 0x141414, shirt: 0xb9c6d2, tie: 0x6a141c, bowtie: true, vest: true, apron: 0xe2dccd }, mat);
    group.add(f.mesh);
    pickables.push(f.mesh);
    const tray = new THREE.Group();
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.012, 18), new THREE.MeshStandardMaterial({ color: 0xc0c0c0, metalness: 0.9, roughness: 0.3 }));
    const glassA = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.02, 0.09, 8), new THREE.MeshStandardMaterial({ color: 0xffd27a, roughness: 0.1, emissive: 0x3a2000 }));
    glassA.position.set(0.05, 0.05, 0.02);
    const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.2, 8), new THREE.MeshStandardMaterial({ color: 0x2a4a2a, roughness: 0.15 }));
    bottle.position.set(-0.06, 0.1, -0.02);
    tray.add(disc, glassA, bottle);
    tray.position.set(-0.02, -0.034, 0.0);
    attach(f.bones[B.handL], tray);
    const tq = new THREE.Quaternion();
    const wq = new THREE.Quaternion();
    const door = town.door ?? new THREE.Vector3(1.0, SIDEWALK_Y, FACADE_Z + 0.2);
    const route = [
      new THREE.Vector3(door.x, SIDEWALK_Y, FACADE_Z + 0.35),
      new THREE.Vector3(door.x - 0.4, SIDEWALK_Y, -3.55),
      new THREE.Vector3(-1.45, SIDEWALK_Y, -3.45),
      new THREE.Vector3(door.x - 0.4, SIDEWALK_Y, -3.55),
      new THREE.Vector3(door.x, SIDEWALK_Y, FACADE_Z + 0.35),
      new THREE.Vector3(2.35, SIDEWALK_Y, -3.45),
    ];
    const pauses = [2.5, 0, 3.5, 0, 2.0, 3.5];
    let leg = 0;
    let u = 0;
    let wait = 1;
    let heading = Math.PI;
    let walkPhase = 0;
    const pos = route[0].clone();
    anims.push((_t, dt) => {
      const b = f.bones;
      f.rest();
      let moving = false;
      if (wait > 0) wait -= dt;
      else {
        const a = route[leg];
        const c = route[(leg + 1) % route.length];
        const len = a.distanceTo(c);
        u += (dt * 0.65) / Math.max(0.01, len);
        if (u >= 1) {
          u = 0;
          leg = (leg + 1) % route.length;
          wait = pauses[leg];
        }
        pos.copy(a).lerp(c, Math.min(1, u));
        const want = Math.atan2(c.x - a.x, c.z - a.z);
        let d = want - heading;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        heading += d * Math.min(1, dt * 8);
        moving = true;
      }
      if (!moving) {
        // face the table (or the door) while pausing
        const want = leg === 2 ? Math.atan2(-2.0 - pos.x, -3.75 - pos.z) : leg === 5 ? Math.atan2(2.9 - pos.x, -3.8 - pos.z) : Math.PI;
        let d = want - heading;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        heading += d * Math.min(1, dt * 4);
      }
      walkPhase += dt * (moving ? 7.5 : 0);
      const sw = moving ? Math.sin(walkPhase) : 0;
      f.mesh.position.set(pos.x, pos.y + Math.abs(Math.cos(walkPhase)) * 0.02 * (moving ? 1 : 0), pos.z);
      f.mesh.rotation.y = heading;
      b[B.thighL].rotation.x = sw * 0.4;
      b[B.thighR].rotation.x = -sw * 0.4;
      b[B.shinL].rotation.x = Math.max(0, -Math.sin(walkPhase - 0.6)) * 0.6 * (moving ? 1 : 0);
      b[B.shinR].rotation.x = Math.max(0, Math.sin(walkPhase - 0.6)) * 0.6 * (moving ? 1 : 0);
      b[B.armR].rotation.x = sw * 0.35;
      b[B.foreR].rotation.x = -0.2;
      b[B.spine].rotation.x = moving ? 0.04 : wait > 0.5 && (leg === 2 || leg === 5) ? 0.25 : 0;
      // the tray up on his palm at shoulder height, kept level however he moves
      reach(f, 'L', V(0.3, 1.36 + sw * 0.01, 0.12), { elbow: V(0.4, -1, -0.2), roll: 1.45 });
      f.mesh.updateMatrixWorld(true);
      tray.parent!.getWorldQuaternion(tq).invert();
      tray.quaternion.copy(tq).multiply(f.mesh.getWorldQuaternion(wq));
      b[B.head].rotation.y = moving ? 0 : Math.sin(_t * 0.7) * 0.3;
    });
  }

  // --- A patron at the first café table, taking a drink now and then. ---------------------------------------------
  {
    const f = makeFigure({ jacket: 0x5a3a28, trousers: 0x4a3020, shirt: 0xd8d0c0, tie: 0x2a4a6a, hat: 'none' }, mat);
    const c = town.chairA ?? new THREE.Vector3(-1.5, SIDEWALK_Y + 0.48, -3.6);
    const tbl = town.tableA ?? new THREE.Vector3(-2.0, SIDEWALK_Y + 0.78, -3.75);
    const face = Math.atan2(tbl.x - c.x, tbl.z - c.z);
    place(f, c.x, c.y - 0.92 + 0.02, c.z, face);
    const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.022, 0.1, 8), new THREE.MeshStandardMaterial({ color: 0xc87a30, roughness: 0.1, emissive: 0x2a1000 }));
    glass.position.set(0, -0.255, 0.03);
    attach(f.bones[B.foreR], glass);
    anims.push((t) => {
      const b = f.bones;
      f.rest();
      sitThighs(b);
      b[B.thighL].rotation.y = 0.12;
      b[B.thighR].rotation.y = -0.12;
      const c2 = (t + 3) % 9;
      const sip = c2 < 2.5 ? Math.sin((c2 / 2.5) * Math.PI) : 0;
      b[B.head].rotation.set(-sip * 0.25 + 0.05, (Math.sin(t * 0.3) * 0.5 + 0.2) * (1 - sip), 0);
      b[B.spine].rotation.x = 0.1;
      reach(f, 'R', V(-0.1, 1.2, 0.36).lerp(V(-0.02, 1.43, 0.17), sip), { elbow: V(-1, -0.6, -0.2), roll: 0.1 });
      reach(f, 'L', V(0.12, 1.2, 0.3), { elbow: V(1, -0.6, -0.2), roll: 0.9 });
      b[B.jaw].rotation.x = sip * 0.12;
    });
  }

  // --- A mourner at the ofrenda, under a dark rebozo, with a bunch of marigolds. ----------------------------------
  {
    const f = makeFigure({ jacket: 0, trousers: 0, dress: 0x1c1a22, ruffle: 0x3a2040, hat: 'rebozo', hatColor: 0x3a2040, scale: 0.93 }, mat);
    place(f, 7.75, SIDEWALK_Y, -5.75, Math.PI + 0.1);
    const bunch = new THREE.Group();
    const r = rng(9);
    for (let k = 0; k < 6; k++) {
      const fl = new THREE.Mesh(new THREE.IcosahedronGeometry(0.04, 1), new THREE.MeshStandardMaterial({ color: new THREE.Color().setHSL(0.08, 0.95, 0.45), roughness: 0.8 }));
      fl.position.set((r() - 0.5) * 0.06, -0.24 + r() * 0.05, 0.04 + (r() - 0.5) * 0.05);
      bunch.add(fl);
    }
    attach(f.bones[B.foreL], bunch);
    anims.push((t) => {
      const b = f.bones;
      f.rest();
      b[B.head].rotation.x = 0.35 + Math.sin(t * 0.4) * 0.03;
      b[B.chest].rotation.x = 0.08 + Math.sin(t * 0.9) * 0.015;
      reach(f, 'L', V(0.035, 1.13, 0.17), { elbow: V(0.7, -1, 0), roll: -0.2 });
      reach(f, 'R', V(-0.03, 1.1, 0.165), { elbow: V(-0.7, -1, 0), roll: -0.2 });
      f.hold('R', 0.7);
    });
  }

  // --- The bartender behind the bar, polishing a glass. -----------------------------------------------------------
  {
    const f = makeFigure({ jacket: 0x1a1a1a, trousers: 0x1a1a1a, shirt: 0xf0ece4, tie: 0x8a1a1a, bowtie: true, rolled: true }, mat);
    const s = town.bartender ?? new THREE.Vector3(1.6, SIDEWALK_Y, -8.75);
    place(f, s.x, s.y, s.z, 0);
    const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.024, 0.1, 10), new THREE.MeshStandardMaterial({ color: 0xd8e4e0, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.55 }));
    glass.position.set(-0.025, -0.045, 0.012);
    attach(f.bones[B.handL], glass);
    const cloth = new THREE.Mesh(new THREE.SphereGeometry(0.035, 7, 5).scale(1, 0.7, 1.2), new THREE.MeshStandardMaterial({ color: 0xe8e2d4, roughness: 0.9 }));
    cloth.position.set(0.02, -0.045, 0.01);
    attach(f.bones[B.handR], cloth);
    const gw = new THREE.Vector3();
    anims.push((t) => {
      const b = f.bones;
      f.rest();
      const a = t * 3.2;
      b[B.head].rotation.set(0.25, Math.sin(t * 0.25) * 0.5, 0);
      reach(f, 'L', V(0.05, 1.18, 0.25), { elbow: V(0.8, -1, -0.2), roll: 1.2 });
      f.mesh.updateMatrixWorld(true);
      f.mesh.worldToLocal(glass.getWorldPosition(gw));
      reach(f, 'R', gw.add(V(-0.05 + Math.cos(a) * 0.02, 0.06 + Math.sin(a) * 0.015, 0.01)), { elbow: V(-0.8, -1, -0.2), roll: -0.6 });
    });
  }

  // --- A black cat on the barrel, tail curling. -----------------------------------------------------------------------
  {
    const s = harbour.catBarrel ?? new THREE.Vector3(-7.45, QUAY_Y + 0.72, -2.4);
    const cat = new THREE.Group();
    const fur = new THREE.MeshStandardMaterial({ color: 0x0c0b0b, roughness: 0.8 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 10).scale(0.85, 1.15, 1.1), fur);
    body.position.set(0, 0.1, 0);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 10), fur);
    head.position.set(0, 0.24, 0.05);
    for (const sx of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.05, 4), fur);
      ear.position.set(sx * 0.03, 0.045, -0.005);
      ear.rotation.z = -sx * 0.25;
      head.add(ear);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.009, 6, 4), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.7, 1.0, 0.25).multiplyScalar(2.5) }));
      eye.position.set(sx * 0.022, 0.01, 0.05);
      head.add(eye);
    }
    const tail = new THREE.Group();
    tail.position.set(0, 0.04, -0.09);
    const segs: THREE.Object3D[] = [];
    let parent: THREE.Object3D = tail;
    for (let k = 0; k < 7; k++) {
      const seg = new THREE.Mesh(new THREE.CapsuleGeometry(0.012, 0.035, 2, 5), fur);
      seg.position.y = k === 0 ? 0 : 0.045;
      seg.rotation.x = -0.3;
      parent.add(seg);
      segs.push(seg);
      parent = seg;
    }
    tail.rotation.x = -1.2;
    cat.add(body, head, tail);
    cat.position.copy(s);
    cat.rotation.y = 0.8;
    cat.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.castShadow = true;
    });
    group.add(cat);
    anims.push((t) => {
      segs.forEach((sg, k) => {
        sg.rotation.z = Math.sin(t * 1.3 - k * 0.6) * 0.25;
      });
      head.rotation.y = Math.sin(t * 0.37) * 0.6 + (Math.sin(t * 0.11) > 0.8 ? 0.6 : 0);
    });
  }

  void boxUp;
  return {
    group,
    pickables,
    update(t: number, dt: number) {
      for (const a of anims) a(t, dt);
    },
  };
}
