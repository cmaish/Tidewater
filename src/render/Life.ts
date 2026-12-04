import * as THREE from 'three';
import type { Nav, NavPoint } from '../data/nav';
import type { PropDef, VillagerDef } from '../data/types';
import type { DistrictView } from './DistrictView';
import { GeoBuilder, KIND_DRY, mulberry } from './geometry';
import { P, pick } from './palette';
import type { GlobalUniforms } from './worldMaterial';

const MAX_PEOPLE = 12;
const MAX_BOATS = 8;
const MAX_LINES = 4;
const MAX_GULLS = 8;

const ACTIONS = { idle: 0, sweep: 1, fish: 2, chat: 3, sit: 4, laundry: 5, look: 6 } as const;
const SKIN = ['#e8c4a0', '#c99a74', '#8d5a3b', '#f0d2b4', '#a87452', '#d8ab84'];

/**
 * A Lambert material whose vertices are posed per object from two uniform arrays (uA, uB) and aExtra.
 * `transform` is GLSL that edits `transformed` and `objectNormal` (object space → world placement).
 */
function animatedMaterial(global: GlobalUniforms, n: number, uniforms: { uA: { value: THREE.Vector4[] }; uB: { value: THREE.Vector4[] } }, transform: string, key: string): THREE.MeshLambertMaterial {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, { uTime: global.uTime, uLantern: global.uLantern });
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute vec4 aExtra;
uniform vec4 uA[${n}];
uniform vec4 uB[${n}];
uniform float uTime;
uniform float uLantern;
varying float vGlow;
vec2 rot2(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }`,
      )
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvGlow = 0.0;\n{\n${transform}\n}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vGlow;')
      .replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight, vec3(1.0, 0.78, 0.45) * 1.8, vGlow);\n#include <opaque_fragment>');
  };
  mat.customProgramCacheKey = () => 'tw-life-' + key;
  return mat;
}

interface Walker {
  def: VillagerDef;
  index: number;
  pos: THREE.Vector3;
  yaw: number;
  yawGoal: number;
  path: NavPoint[];
  seg: number;
  segT: number;
  stop: number;
  timer: number;
  state: 'hidden' | 'appearing' | 'walking' | 'acting';
  action: number;
  phase: number;
  walkPhase: number;
  walkAmt: number;
  scale: number;
  speed: number;
  size: number;
}

interface Boat {
  prop: PropDef;
  index: number;
  from: THREE.Vector3;
  to: THREE.Vector3;
  t: number;
  active: boolean;
}

interface Gull {
  centre: THREE.Vector2;
  radius: number;
  height: number;
  speed: number;
  phase: number;
  appear: number;
}

/**
 * People, boats, laundry and gulls: the life that comes back to a district when it is restored.
 * Everything is posed in shaders from small uniform arrays, so each kind of thing is a single draw call.
 */
export class Life {
  readonly group = new THREE.Group();
  readonly walkers: Walker[] = [];
  private people: { uA: { value: THREE.Vector4[] }; uB: { value: THREE.Vector4[] } };
  private boatsU: { uA: { value: THREE.Vector4[] }; uB: { value: THREE.Vector4[] } };
  private linesU: { uA: { value: THREE.Vector4[] }; uB: { value: THREE.Vector4[] } };
  private gullsU: { uA: { value: THREE.Vector4[] }; uB: { value: THREE.Vector4[] } };
  private boats: Boat[] = [];
  private lines: { prop: PropDef; shown: number; target: number }[] = [];
  private gulls: Gull[] = [];
  private shadowMesh: THREE.Mesh;
  private keeperGlow: THREE.Points;
  private keeperGlowPos = new Float32Array(3);
  private keeper = -1;

  constructor(private view: DistrictView, global: GlobalUniforms, private nav: Nav) {
    const vec4s = (n: number) => Array.from({ length: n }, () => new THREE.Vector4(0, -100, 0, 0));
    this.people = { uA: { value: vec4s(MAX_PEOPLE) }, uB: { value: vec4s(MAX_PEOPLE) } };
    this.boatsU = { uA: { value: vec4s(MAX_BOATS) }, uB: { value: vec4s(MAX_BOATS) } };
    this.linesU = { uA: { value: vec4s(MAX_LINES) }, uB: { value: vec4s(MAX_LINES) } };
    this.gullsU = { uA: { value: vec4s(MAX_GULLS) }, uB: { value: vec4s(MAX_GULLS) } };
    const def = view.cd.def;

    // ---- People.
    const g = new GeoBuilder();
    g.kind = KIND_DRY;
    def.villagers.slice(0, MAX_PEOPLE).forEach((v, i) => {
      const rand = mulberry(i * 97 + 13);
      const size = v.id === 'pip' ? 0.74 : 1;
      this.walkers.push({
        def: v, index: i, pos: new THREE.Vector3(), yaw: 0, yawGoal: 0, path: [], seg: 0, segT: 0, stop: 0, timer: 0,
        state: 'hidden', action: 0, phase: rand() * 10, walkPhase: 0, walkAmt: 0, scale: 0,
        speed: v.role === 'keeper' ? 0.3 : v.id === 'pip' ? 0.62 : 0.42, size,
      });
      if (v.role === 'keeper') this.keeper = i;
      this.buildPerson(g, v, i, rand);
    });
    const peopleMesh = new THREE.Mesh(
      g.build(),
      animatedMaterial(global, MAX_PEOPLE, this.people, /* glsl */ `
  // uA: x, y, z, yaw. uB: walk phase, walk amount, action, scale. aExtra: index, part, pivot y, unused.
  vec4 A = uA[int(aExtra.x + 0.5)];
  vec4 B = uB[int(aExtra.x + 0.5)];
  float part = aExtra.y;
  float swing = sin(B.x) * B.y;
  float act = B.z;
  float t = uTime + aExtra.x * 1.7;
  float ang = 0.0;
  if (part > 0.5 && part < 1.5) ang = swing * 0.55;
  else if (part > 1.5 && part < 2.5) ang = -swing * 0.55;
  else if ((part > 2.5 && part < 3.5) || part > 5.5) ang = -swing * 0.45;
  else if (part > 3.5 && part < 5.5) ang = swing * 0.45;
  // Actions pose the arms (3 left, 4 right, 5 tool in the right hand, 6 lantern in the left).
  if (abs(act - 1.0) < 0.5 && part > 3.5 && part < 5.5) ang = 0.45 + 0.4 * sin(t * 3.0);
  if (abs(act - 2.0) < 0.5 && part > 3.5 && part < 5.5) ang = 1.15 + 0.04 * sin(t * 0.7);
  if (abs(act - 3.0) < 0.5 && part > 3.5 && part < 5.5) ang = 0.5 + 0.35 * sin(t * 2.3);
  if (abs(act - 5.0) < 0.5 && part > 2.5 && part < 5.5) ang = 2.5 + 0.25 * sin(t * 2.0 + part * 1.7);
  if (abs(act - 4.0) < 0.5 && part > 0.5 && part < 2.5) ang = 1.45;
  bool tool = part > 4.5 && part < 5.5;
  // The broom only shows while sweeping, the rod while fishing.
  if (tool && !(abs(act - 1.0) < 0.5 && aExtra.w < 0.5) && !(abs(act - 2.0) < 0.5 && aExtra.w > 0.5)) transformed *= 0.0;
  vec3 p = transformed;
  p.yz = vec2(aExtra.z, 0.0) + rot2(p.yz - vec2(aExtra.z, 0.0), -ang);
  objectNormal.yz = rot2(objectNormal.yz, -ang);
  // Walking bob, and sitting down.
  p.y += abs(sin(B.x)) * 0.014 * B.y;
  if (abs(act - 4.0) < 0.5) p.y -= 0.1;
  p *= B.w;
  p.xz = rot2(p.xz, -A.w);
  objectNormal.xz = rot2(objectNormal.xz, -A.w);
  transformed = p + A.xyz;
  if (part > 5.5) vGlow = uLantern * 0.85;
`, 'people'),
    );
    peopleMesh.frustumCulled = false;
    peopleMesh.receiveShadow = true;
    this.group.add(peopleMesh);

    // Soft round shadows under people.
    const sg = new THREE.BufferGeometry();
    const sp: number[] = [];
    const sx: number[] = [];
    const si: number[] = [];
    this.walkers.forEach((_w, i) => {
      const b = sp.length / 3;
      for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        sp.push(x, 0, z);
        sx.push(i, 0, 0, 0);
      }
      si.push(b, b + 2, b + 1, b, b + 3, b + 2);
    });
    sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    sg.setAttribute('aExtra', new THREE.Float32BufferAttribute(sx, 4));
    sg.setIndex(si);
    this.shadowMesh = new THREE.Mesh(
      sg,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: this.people,
        vertexShader: /* glsl */ `
attribute vec4 aExtra;
uniform vec4 uA[${MAX_PEOPLE}];
uniform vec4 uB[${MAX_PEOPLE}];
varying vec2 vQ;
void main() {
  vec4 A = uA[int(aExtra.x + 0.5)];
  vec4 B = uB[int(aExtra.x + 0.5)];
  vQ = position.xz;
  vec3 p = A.xyz + vec3(position.x * 0.09, 0.006, position.z * 0.09) * B.w;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`,
        fragmentShader: /* glsl */ `
varying vec2 vQ;
void main() { gl_FragColor = vec4(0.12, 0.1, 0.1, smoothstep(1.0, 0.2, length(vQ)) * 0.28); }`,
      }),
    );
    this.shadowMesh.frustumCulled = false;
    this.shadowMesh.renderOrder = 3;
    this.group.add(this.shadowMesh);

    // The keeper's lantern glow.
    const kg = new THREE.BufferGeometry();
    kg.setAttribute('position', new THREE.BufferAttribute(this.keeperGlowPos, 3));
    this.keeperGlow = new THREE.Points(
      kg,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { uLantern: global.uLantern, uOn: { value: 0 } },
        vertexShader: /* glsl */ `
uniform float uOn;
void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_PointSize = 34.0 * uOn; }`,
        fragmentShader: /* glsl */ `
uniform float uLantern;
void main() {
  float r = length(gl_PointCoord * 2.0 - 1.0);
  float a = (smoothstep(1.0, 0.0, r) * 0.3 + smoothstep(0.25, 0.0, r) * 0.5) * (0.25 + uLantern * 0.75);
  gl_FragColor = vec4(vec3(1.0, 0.75, 0.42) * a, a);
}`,
      }),
    );
    this.keeperGlow.frustumCulled = false;
    this.keeperGlow.renderOrder = 5;
    this.group.add(this.keeperGlow);

    // ---- Boats.
    const bg = new GeoBuilder();
    bg.kind = KIND_DRY;
    def.props.filter((p) => p.kind === 'boat' || p.kind === 'rowboat').slice(0, MAX_BOATS).forEach((prop, i) => {
      const to = new THREE.Vector3(prop.at[0], def.seaLevel, prop.at[1]);
      const from = to.clone().add(new THREE.Vector3((i % 2 ? 1 : -1) * 1.5, 0, 3.5));
      from.z = Math.min(from.z, view.cd.grid.d - 0.4);
      this.boats.push({ prop, index: i, from, to, t: 0, active: false });
      this.buildBoat(bg, prop, i);
    });
    const boatMesh = new THREE.Mesh(
      bg.build(),
      animatedMaterial(global, MAX_BOATS, this.boatsU, /* glsl */ `
  // uA: x, y, z, yaw. uB: scale, phase.
  vec4 A = uA[int(aExtra.x + 0.5)];
  vec4 B = uB[int(aExtra.x + 0.5)];
  float t = uTime + B.y;
  vec3 p = transformed * B.x;
  p.xy = rot2(p.xy, sin(t * 1.3) * 0.07);
  p.yz = rot2(p.yz, sin(t * 0.9) * 0.045);
  objectNormal.xy = rot2(objectNormal.xy, sin(t * 1.3) * 0.07);
  p.y += sin(t * 1.1) * 0.018;
  p.xz = rot2(p.xz, -A.w);
  objectNormal.xz = rot2(objectNormal.xz, -A.w);
  transformed = p + A.xyz;
`, 'boats'),
    );
    boatMesh.frustumCulled = false;
    boatMesh.receiveShadow = true;
    this.group.add(boatMesh);

    // ---- Laundry lines.
    const lg = new GeoBuilder();
    lg.kind = KIND_DRY;
    def.props.filter((p) => p.kind === 'laundry').slice(0, MAX_LINES).forEach((prop, i) => {
      this.lines.push({ prop, shown: 0, target: 0 });
      this.buildLine(lg, prop, i);
    });
    const lineMesh = new THREE.Mesh(
      lg.build(),
      animatedMaterial(global, MAX_LINES, this.linesU, /* glsl */ `
  // uA.x: how much of the line is hung (0..1). aExtra: line, position along (0..1), sway weight, phase.
  vec4 A = uA[int(aExtra.x + 0.5)];
  float shown = smoothstep(aExtra.y - 0.05, aExtra.y + 0.05, A.x * 1.1);
  if (shown < 0.01) transformed = vec3(0.0, -100.0, 0.0);
  float w = aExtra.z;
  transformed.y += (1.0 - shown) * w * 0.15;
  vec3 n = vec3(uB[int(aExtra.x + 0.5)].xy, 0.0).xzy;
  transformed += n * w * (sin(uTime * 2.1 + aExtra.w) * 0.05 + sin(uTime * 3.7 + aExtra.w * 2.0) * 0.02 + 0.03);
`, 'lines'),
    );
    lineMesh.frustumCulled = false;
    this.group.add(lineMesh);

    // ---- Gulls.
    const gg = new GeoBuilder();
    gg.kind = KIND_DRY;
    for (let i = 0; i < MAX_GULLS; i++) this.buildGull(gg, i);
    const gullMesh = new THREE.Mesh(
      gg.build(),
      animatedMaterial(global, MAX_GULLS, this.gullsU, /* glsl */ `
  // uA: x, y, z, heading. uB: scale, flap phase. aExtra: index, wing weight (|x| along the wing).
  vec4 A = uA[int(aExtra.x + 0.5)];
  vec4 B = uB[int(aExtra.x + 0.5)];
  vec3 p = transformed;
  float flap = sin(uTime * 7.0 + B.y) * 0.5 + 0.15;
  p.y += aExtra.y * flap * 0.9;
  p *= B.x;
  p.xz = rot2(p.xz, -A.w);
  objectNormal.xz = rot2(objectNormal.xz, -A.w);
  transformed = p + A.xyz;
`, 'gulls'),
    );
    gullMesh.frustumCulled = false;
    this.group.add(gullMesh);
    view.group.add(this.group);
  }

  private buildPerson(g: GeoBuilder, v: VillagerDef, i: number, rand: () => number): void {
    const coat = new THREE.Color(v.coat);
    const trousers = new THREE.Color(pick(['#4a4a52', '#5a4a3e', '#3e4a56', '#6b5a48'], rand()));
    const skin = pick(SKIN, rand());
    const s = v.id === 'pip' ? 0.74 : 1;
    const part = (p: number, pivot: number, w = 0) => (g.extra = [i, p, pivot * s, w]);
    g.setMatrix(new THREE.Matrix4().makeScale(s, s, s));
    // Legs (pivot at the hip).
    part(1, 0.12);
    g.box(-0.045, 0, -0.018, -0.012, 0.125, 0.018, trousers);
    part(2, 0.12);
    g.box(0.012, 0, -0.018, 0.045, 0.125, 0.018, trousers);
    // Body: a coat flaring a little at the hem.
    part(0, 0);
    g.cylinder(0, 0.1, 0, 0.058, 0.16, coat, 8, coat, 0.044);
    g.cylinder(0, 0.255, 0, 0.022, 0.025, skin, 6);
    g.blob(0, 0.3, 0, 0.042, skin, 1, 0.02, i + 3);
    if (v.hat) {
      g.cylinder(0, 0.325, 0, 0.058, 0.01, v.hat, 10);
      g.cylinder(0, 0.33, 0, 0.036, 0.045, v.hat, 10);
    } else {
      g.blob(0, 0.318, -0.008, 0.04, pick(['#3b2a20', '#6b4a2e', '#b38a5a', '#2a2422', '#8a8a8a'], rand()), 1, 0.02, i + 7);
    }
    // Arms (pivot at the shoulder).
    part(3, 0.245);
    g.box(-0.08, 0.13, -0.016, -0.05, 0.25, 0.016, coat.clone().multiplyScalar(0.92));
    g.blob(-0.065, 0.125, 0, 0.016, skin, 1, 0, 1);
    part(4, 0.245);
    g.box(0.05, 0.13, -0.016, 0.08, 0.25, 0.016, coat.clone().multiplyScalar(0.92));
    g.blob(0.065, 0.125, 0, 0.016, skin, 1, 0, 2);
    // Tools in the right hand: a broom for sweepers, a rod for whoever fishes.
    const acts = new Set(v.routine.map((r) => r.action));
    if (acts.has('sweep')) {
      part(5, 0.245, 0);
      g.box(0.06, -0.02, 0.02, 0.072, 0.18, 0.032, P.wood);
      g.box(0.035, -0.04, 0.0, 0.1, 0.0, 0.05, '#c8a85a');
    }
    if (acts.has('fish')) {
      part(5, 0.245, 1);
      g.box(0.06, 0.11, 0.0, 0.07, 0.125, 0.6, P.woodDark);
      g.box(0.064, -0.4, 0.595, 0.066, 0.12, 0.6, '#e8e8e8');
    }
    // The keeper carries a lantern.
    if (v.role === 'keeper') {
      part(6, 0.245);
      g.box(-0.08, 0.06, -0.02, -0.04, 0.11, 0.02, P.lantern);
      g.box(-0.084, 0.11, -0.024, -0.036, 0.12, 0.024, P.iron);
    }
    g.setMatrix(null);
    g.extra = [0, 0, 0, 0];
  }

  private buildBoat(g: GeoBuilder, prop: PropDef, i: number): void {
    g.extra = [i, 0, 0, 0];
    const hull = new THREE.Color(prop.colour ?? pick(P.hull, i * 0.37));
    const row = prop.kind === 'rowboat';
    const L = row ? 0.32 : 0.5;
    const B = row ? 0.13 : 0.18;
    const top = 0.07;
    const bot = -0.07;
    const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    // Hull: a pointed bow at +z, square transom at -z.
    const bowT = v(0, top + 0.03, L);
    const bowB = v(0, bot + 0.04, L * 0.86);
    const sL = [v(-B, top, L * 0.35), v(-B, top, -L * 0.8), v(-B * 0.8, top, -L)];
    const sR = [v(B, top, L * 0.35), v(B, top, -L * 0.8), v(B * 0.8, top, -L)];
    const kL = [v(-B * 0.55, bot, L * 0.3), v(-B * 0.6, bot, -L * 0.8), v(-B * 0.5, bot + 0.02, -L)];
    const kR = [v(B * 0.55, bot, L * 0.3), v(B * 0.6, bot, -L * 0.8), v(B * 0.5, bot + 0.02, -L)];
    const dark = hull.clone().multiplyScalar(0.75);
    // Sides.
    g.quad(sL[0], kL[0], kL[1], sL[1], hull);
    g.quad(kR[0], sR[0], sR[1], kR[1], hull);
    g.quad(sL[1], kL[1], kL[2], sL[2], hull);
    g.quad(kR[1], sR[1], sR[2], kR[2], hull);
    g.tri(bowT, bowB, kL[0], hull);
    g.tri(bowT, kL[0], sL[0], hull);
    g.tri(bowB, bowT, kR[0], hull);
    g.tri(kR[0], bowT, sR[0], hull);
    // Bottom and transom.
    g.quad(kL[0], bowB, kR[0], kR[0], dark);
    g.quad(kL[1], kL[0], kR[0], kR[1], dark);
    g.quad(kL[2], kL[1], kR[1], kR[2], dark);
    g.quad(sR[2], sL[2], kL[2], kR[2], dark);
    // Deck boards and a rim.
    const deck = new THREE.Color('#b08b66');
    g.quad(sL[1], sR[1], sR[0], sL[0], deck);
    g.quad(sL[2], sR[2], sR[1], sL[1], deck);
    g.tri(sL[0], sR[0], bowT, deck);
    g.box(-B - 0.012, top, -L * 0.8, -B + 0.012, top + 0.02, L * 0.35, '#f1ead8');
    g.box(B - 0.012, top, -L * 0.8, B + 0.012, top + 0.02, L * 0.35, '#f1ead8');
    if (row) {
      g.box(-B, top + 0.01, -0.03, B, top + 0.03, 0.03, P.wood);
      g.box(-B - 0.18, top + 0.02, -0.01, -B + 0.02, top + 0.035, 0.01, P.wood);
      g.box(B - 0.02, top + 0.02, -0.01, B + 0.18, top + 0.035, 0.01, P.wood);
      return;
    }
    // A little wheelhouse, a mast and a furled-out sail.
    g.box(-0.1, top, -0.42, 0.1, top + 0.16, -0.2, '#f1ead8', { top: P.slate[1] });
    g.box(-0.012, top, 0.05, 0.012, top + 0.72, 0.074, '#e8dcc8');
    const sail = new THREE.Color(pick(['#f4efe6', '#e8c9a0', '#c97f5f'], i * 0.41));
    g.tri(v(0, top + 0.7, 0.07), v(0, top + 0.12, 0.08), v(0, top + 0.12, -0.3), sail);
    g.tri(v(0, top + 0.12, 0.08), v(0, top + 0.7, 0.07), v(0, top + 0.12, -0.3), sail);
    g.box(-0.01, top + 0.1, -0.32, 0.01, top + 0.12, 0.08, P.woodDark);
  }

  private buildLine(g: GeoBuilder, prop: PropDef, i: number): void {
    const a = new THREE.Vector3(prop.at[0], 0, prop.at[1]);
    const b = new THREE.Vector3((prop.to ?? prop.at)[0], 0, (prop.to ?? prop.at)[1]);
    const ground = this.nav.heightAt(a.x, a.z);
    const h = ground + (prop.height ?? 0.6);
    a.y = h;
    b.y = h;
    const along = b.clone().sub(a);
    const len = along.length();
    along.normalize();
    const n = new THREE.Vector3(-along.z, 0, along.x);
    this.linesU.uB.value[i].set(n.x, n.z, 0, 0);
    // Posts and the line itself (never move).
    g.extra = [i, -1, 0, 0];
    for (const p of [a, b]) g.box(p.x - 0.015, ground, p.z - 0.015, p.x + 0.015, h + 0.04, p.z + 0.015, P.wood);
    const sag = (t: number) => h - Math.sin(t * Math.PI) * 0.05;
    const segs = 8;
    for (let k = 0; k < segs; k++) {
      const p0 = a.clone().addScaledVector(along, (len * k) / segs);
      const p1 = a.clone().addScaledVector(along, (len * (k + 1)) / segs);
      p0.y = sag(k / segs);
      p1.y = sag((k + 1) / segs);
      g.quad({ x: p0.x, y: p0.y - 0.004, z: p0.z }, { x: p1.x, y: p1.y - 0.004, z: p1.z }, { x: p1.x, y: p1.y + 0.004, z: p1.z }, { x: p0.x, y: p0.y + 0.004, z: p0.z }, '#e8e4dc');
    }
    // Washing: each piece hangs from the line and sways by how far below it a vertex is.
    const count = Math.max(2, Math.floor(len / 0.2));
    const rand = mulberry(i * 31 + 5);
    for (let k = 0; k < count; k++) {
      const t = (k + 0.5) / count;
      const c = a.clone().addScaledVector(along, len * t);
      const top = sag(t) - 0.005;
      const w = 0.06 + rand() * 0.04;
      const d = 0.1 + rand() * 0.1;
      const col = pick(P.cloth, rand());
      const ph = rand() * 6.28;
      const l = c.clone().addScaledVector(along, -w);
      const r = c.clone().addScaledVector(along, w);
      const tl = { x: l.x, y: top, z: l.z };
      const tr = { x: r.x, y: top, z: r.z };
      const bl = { x: l.x, y: top - d, z: l.z };
      const br = { x: r.x, y: top - d, z: r.z };
      // Two-sided cloth: draw both faces with the right per-vertex weights.
      this.clothQuad(g, i, t, ph, tl, tr, br, bl, col);
      this.clothQuad(g, i, t, ph, tr, tl, bl, br, col);
    }
    g.extra = [0, 0, 0, 0];
  }

  private clothQuad(g: GeoBuilder, line: number, t: number, ph: number, a: THREE.Vector3Like, b: THREE.Vector3Like, c: THREE.Vector3Like, d: THREE.Vector3Like, col: string): void {
    // GeoBuilder applies one `extra` per call, so build the quad as two triangles with weights set per triangle
    // vertex: the top edge (a, b) has weight 0, the bottom edge (c, d) weight 1. Approximate with a mid-weight
    // strip: top half weight 0..0.5, bottom half 0.5..1.
    const mid = (p: THREE.Vector3Like, q: THREE.Vector3Like) => ({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2, z: (p.z + q.z) / 2 });
    const ad = mid(a, d);
    const bc = mid(b, c);
    g.extra = [line, t, 0.15, ph];
    g.quad(ad, bc, b, a, col);
    g.extra = [line, t, 0.75, ph];
    g.quad(d, c, bc, ad, col);
  }

  private buildGull(g: GeoBuilder, i: number): void {
    const white = '#f4f2ee';
    const grey = '#b9bec4';
    g.extra = [i, 0, 0, 0];
    g.box(-0.025, -0.02, -0.07, 0.025, 0.02, 0.08, white);
    g.box(-0.012, -0.008, 0.07, 0.012, 0.006, 0.1, '#e8b84a');
    // Wings: inner and outer panels on each side, the outer ones flap more.
    for (const s of [-1, 1]) {
      g.extra = [i, 0.35, 0, 0];
      g.quad({ x: 0, y: 0.01, z: 0.04 }, { x: 0, y: 0.01, z: -0.04 }, { x: s * 0.12, y: 0.01, z: -0.03 }, { x: s * 0.12, y: 0.01, z: 0.035 }, s > 0 ? grey : grey);
      g.quad({ x: s * 0.12, y: 0.01, z: 0.035 }, { x: s * 0.12, y: 0.01, z: -0.03 }, { x: 0, y: 0.01, z: -0.04 }, { x: 0, y: 0.01, z: 0.04 }, white);
      g.extra = [i, 1, 0, 0];
      g.quad({ x: s * 0.12, y: 0.01, z: 0.035 }, { x: s * 0.12, y: 0.01, z: -0.03 }, { x: s * 0.24, y: 0.01, z: -0.05 }, { x: s * 0.24, y: 0.01, z: -0.01 }, '#5a5e66');
      g.quad({ x: s * 0.24, y: 0.01, z: -0.01 }, { x: s * 0.24, y: 0.01, z: -0.05 }, { x: s * 0.12, y: 0.01, z: -0.03 }, { x: s * 0.12, y: 0.01, z: 0.035 }, white);
    }
    g.extra = [0, 0, 0, 0];
  }

  // ---- Choreography.

  /** Bring villagers in (by id, or all of them). With `instant`, they are already about their routines. */
  arrive(ids: string[] | 'all', instant = false): void {
    for (const w of this.walkers) {
      if (ids !== 'all' && !ids.includes(w.def.id)) continue;
      if (w.state !== 'hidden') continue;
      const [x, z] = this.view.cd.def.waypoints[w.def.enter];
      w.pos.set(x, this.nav.heightAt(x, z), z);
      w.stop = 0;
      if (instant) {
        // Start somewhere along the routine so the town looks lived in, not lined up.
        w.stop = w.index % w.def.routine.length;
        const [sx, sz] = this.view.cd.def.waypoints[w.def.routine[w.stop].at];
        w.pos.set(sx, this.nav.heightAt(sx, sz), sz);
        w.scale = 1;
        this.act(w);
        w.timer *= Math.random();
      } else {
        w.state = 'appearing';
        w.scale = 0;
        w.timer = 0.7 + w.index * 0.45;
      }
    }
  }

  boatsHome(instant = false): void {
    for (const b of this.boats) {
      b.active = true;
      if (instant) b.t = 1;
    }
  }

  hangLaundry(instant = false): void {
    for (const l of this.lines) {
      l.target = 1;
      if (instant) l.shown = 1;
    }
  }

  setGulls(count: number, instant = false): void {
    const { w, d } = this.view.cd.grid;
    const rand = mulberry(77);
    while (this.gulls.length < Math.min(count, MAX_GULLS)) {
      const k = this.gulls.length;
      this.gulls.push({
        centre: new THREE.Vector2(w * (0.25 + rand() * 0.5), d * (0.55 + rand() * 0.35)),
        radius: 2 + rand() * 3,
        height: 9 + rand() * 2.5,
        speed: (0.18 + rand() * 0.12) * (k % 2 ? 1 : -1),
        phase: rand() * 6.28,
        appear: instant ? 1 : -k * 0.8,
      });
    }
  }

  private pathTo(w: Walker, at: string): boolean {
    const [x, z] = this.view.cd.def.waypoints[at];
    const path = this.nav.path([w.pos.x, w.pos.z], [x, z]);
    if (!path || path.length < 2) return false;
    w.path = path;
    w.seg = 0;
    w.segT = 0;
    w.state = 'walking';
    return true;
  }

  private act(w: Walker): void {
    const step = w.def.routine[w.stop];
    w.state = 'acting';
    w.action = ACTIONS[step.action];
    w.timer = step.seconds;
    // Fishermen face the water; everyone else turns a little to look about.
    if (step.action === 'fish') w.yawGoal = 0;
  }

  update(dt: number, time: number): void {
    for (const w of this.walkers) {
      if (w.state === 'hidden') continue;
      if (w.state === 'appearing') {
        w.timer -= dt;
        if (w.timer < 0.6) w.scale = Math.min(1, w.scale + dt * 1.8);
        if (w.timer <= 0 && !this.pathTo(w, w.def.routine[0].at)) this.act(w);
      } else if (w.state === 'walking') {
        let move = w.speed * dt;
        while (move > 0 && w.seg < w.path.length - 1) {
          const a = w.path[w.seg];
          const b = w.path[w.seg + 1];
          const len = Math.max(1e-4, Math.hypot(b.x - a.x, b.z - a.z));
          const left = (1 - w.segT) * len;
          const stepLen = Math.min(move, left);
          w.segT += stepLen / len;
          move -= stepLen;
          w.pos.set(a.x + (b.x - a.x) * w.segT, a.y + (b.y - a.y) * w.segT, a.z + (b.z - a.z) * w.segT);
          if (len > 0.02) w.yawGoal = Math.atan2(b.x - a.x, b.z - a.z);
          if (w.segT >= 1 - 1e-6) {
            w.seg++;
            w.segT = 0;
          }
        }
        w.walkPhase += dt * w.speed * 26;
        w.walkAmt = Math.min(1, w.walkAmt + dt * 4);
        if (w.seg >= w.path.length - 1) this.act(w);
      } else if (w.state === 'acting') {
        w.walkAmt = Math.max(0, w.walkAmt - dt * 4);
        w.timer -= dt;
        if (w.action === ACTIONS.look) w.yawGoal += Math.sin(time * 0.6 + w.index) * dt * 0.8;
        if (w.timer <= 0) {
          w.stop = (w.stop + 1) % w.def.routine.length;
          w.action = 0;
          if (!this.pathTo(w, w.def.routine[w.stop].at)) this.act(w);
        }
      }
      let dy = w.yawGoal - w.yaw;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      w.yaw += dy * Math.min(1, dt * 6);
      // A little hop as they arrive.
      const hop = w.state === 'appearing' ? Math.sin(Math.min(1, w.scale) * Math.PI) * 0.05 : 0;
      this.people.uA.value[w.index].set(w.pos.x, w.pos.y + hop, w.pos.z, w.yaw);
      this.people.uB.value[w.index].set(w.walkPhase, w.walkAmt, w.state === 'acting' ? w.action : 0, w.scale * w.size);
    }
    if (this.keeper >= 0) {
      const k = this.walkers[this.keeper];
      const on = k.state === 'hidden' ? 0 : k.scale;
      (this.keeperGlow.material as THREE.ShaderMaterial).uniforms.uOn.value = on;
      const off = new THREE.Vector3(-0.06, 0.09, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), k.yaw);
      this.keeperGlowPos.set([k.pos.x + off.x, k.pos.y + off.y, k.pos.z + off.z]);
      (this.keeperGlow.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    }
    for (const b of this.boats) {
      if (!b.active) continue;
      b.t = Math.min(1, b.t + dt / (7 + b.index * 1.3));
      const e = 1 - Math.pow(1 - b.t, 3);
      const p = b.from.clone().lerp(b.to, e);
      const dir = b.to.clone().sub(b.from);
      const travelYaw = Math.atan2(dir.x, dir.z);
      const restYaw = b.prop.angle ?? 0;
      const yaw = travelYaw + (restYaw - travelYaw) * Math.max(0, (b.t - 0.6) / 0.4);
      this.boatsU.uA.value[b.index].set(p.x, p.y, p.z, yaw);
      this.boatsU.uB.value[b.index].set(Math.min(1, b.t * 5), b.index * 1.9, 0, 0);
    }
    for (let i = 0; i < this.lines.length; i++) {
      const l = this.lines[i];
      l.shown += Math.sign(l.target - l.shown) * Math.min(Math.abs(l.target - l.shown), dt / 4);
      this.linesU.uA.value[i].x = l.shown;
    }
    this.gulls.forEach((gl, i) => {
      gl.appear = Math.min(1, gl.appear + dt * 0.5);
      const a = gl.phase + time * gl.speed;
      const x = gl.centre.x + Math.cos(a) * gl.radius;
      const z = gl.centre.y + Math.sin(a) * gl.radius;
      const y = gl.height + Math.sin(time * 0.5 + i) * 0.4 + (1 - Math.max(0, gl.appear)) * 6;
      const heading = Math.atan2(-Math.sin(a) * gl.speed, Math.cos(a) * gl.speed);
      this.gullsU.uA.value[i].set(x, y, z, heading);
      this.gullsU.uB.value[i].set(gl.appear > 0 ? 1.3 : 0, i * 2.3, 0, 0);
    });
  }
}
