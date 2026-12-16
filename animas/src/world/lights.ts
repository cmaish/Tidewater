import * as THREE from 'three';
import { FACADE_Z, PIER, QUAY_Y, SIDEWALK_Y } from './layout';

/** Uniforms through which water, fog and halos know where the lamps are. */
export interface FxLights {
  uLightPos: { value: THREE.Vector3[] };
  uLightCol: { value: THREE.Vector3[] };
  uBeamPos: { value: THREE.Vector3 };
  uBeamDir: { value: THREE.Vector3 };
  uBeamCol: { value: THREE.Vector3 };
  uMoonDir: { value: THREE.Vector3 };
  uMoonCol: { value: THREE.Vector3 };
  uAmbient: { value: THREE.Vector3 };
}
const SLOTS = 10;

/** Where the moon is, and so where its light comes from: high behind the town, a little west. */
export const MOON_DIR = new THREE.Vector3(-0.42, 0.62, -0.66).normalize();

/** Positions of the practical lights, shared with the props that hold them. */
export const LAMP = {
  quay: new THREE.Vector3(-2.9, QUAY_Y + 3.42, 0.0),
  pier: new THREE.Vector3(4.05, PIER.deckY + 3.02, 8.15),
  plaza: new THREE.Vector3(8.6, SIDEWALK_Y + 3.42, -2.7),
  neon: new THREE.Vector3(1.0, 8.1, FACADE_Z + 0.9),
  blade: new THREE.Vector3(5.9, 6.2, FACADE_Z + 0.5),
  ofrenda: new THREE.Vector3(7.85, SIDEWALK_Y + 1.1, -6.3),
  hotelSign: new THREE.Vector3(-3.0, 7.2, -4.4),
  festoon: new THREE.Vector3(0.8, 4.4, -1.6),
  door: new THREE.Vector3(1.0, QUAY_Y + 1.6, FACADE_Z + 0.4),
  interior: new THREE.Vector3(1.0, QUAY_Y + 2.85, -8.9),
  upper: new THREE.Vector3(-1.4, QUAY_Y + 5.4, -6.4),
};

interface Entry {
  light: THREE.Light;
  fx: number;
  base: number;
  flicker?: (t: number) => number;
  slot: number;
  offset?: THREE.Vector3;
}

export interface Lights {
  fx: FxLights;
  moon: THREE.DirectionalLight;
  /** Register a light with the effects (and optional flicker of its intensity). Returns its entry. */
  add(light: THREE.Light, fxScale: number, flicker?: (t: number) => number, fxOffset?: THREE.Vector3): void;
  update(t: number): void;
  /** Current flicker factor of a named light (for glowing materials that follow it). */
  level: Record<string, number>;
}

export interface LightQuality {
  shadows: 'high' | 'low';
  extras: boolean;
}

/** Flickering flame: a sum of incommensurate wobbles with an occasional gutter. */
export function flame(seed: number): (t: number) => number {
  return (t: number) => {
    const a = Math.sin(t * 7.3 + seed) * 0.5 + Math.sin(t * 13.1 + seed * 2.1) * 0.3 + Math.sin(t * 23.7 + seed * 3.7) * 0.2;
    const g = Math.max(0, Math.sin(t * 0.37 + seed * 5.0) - 0.93) * 6;
    return 1 + a * 0.12 - g * 0.25;
  };
}

/** Neon with a bad transformer: steady, with rare stutters. */
export function neonStutter(seed: number, rare = 0.985): (t: number) => number {
  return (t: number) => {
    const slot = Math.floor(t * 9);
    const h = fract(Math.sin(slot * 12.9898 + seed) * 43758.5453);
    const burst = fract(Math.sin(Math.floor(t * 0.35) * 78.233 + seed) * 12345.6789) > 0.55;
    if (burst && h > rare - 0.15) return h > 0.93 ? 0.08 : 0.55;
    return 1 + Math.sin(t * 120) * 0.012;
  };
}
const fract = (x: number) => x - Math.floor(x);

export function buildLights(scene: THREE.Scene, q: LightQuality): Lights {
  const fx: FxLights = {
    uLightPos: { value: Array.from({ length: SLOTS }, () => new THREE.Vector3(0, -500, 0)) },
    uLightCol: { value: Array.from({ length: SLOTS }, () => new THREE.Vector3()) },
    uBeamPos: { value: new THREE.Vector3() },
    uBeamDir: { value: new THREE.Vector3(1, 0, 0) },
    uBeamCol: { value: new THREE.Vector3() },
    uMoonDir: { value: MOON_DIR.clone() },
    uMoonCol: { value: new THREE.Vector3(0.55, 0.66, 0.9) },
    uAmbient: { value: new THREE.Vector3(0.05, 0.07, 0.11) },
  };
  const entries: Entry[] = [];
  const level: Record<string, number> = {};

  const add = (light: THREE.Light, fxScale: number, flicker?: (t: number) => number, offset?: THREE.Vector3) => {
    light.layers.enableAll();
    const slot = fxScale > 0 && entries.filter((e) => e.slot >= 0).length < SLOTS ? entries.filter((e) => e.slot >= 0).length : -1;
    entries.push({ light, fx: fxScale, base: light.intensity, flicker, slot, offset });
  };

  // Sky: a dim blue fill from above, almost nothing from below.
  const hemi = new THREE.HemisphereLight(0x3a4a78, 0x0a0806, 0.35);
  scene.add(hemi);
  add(hemi, 0);

  // Moonlight, from behind the town: it rims roofs and the lighthouse and throws long soft shadows seaward.
  const moon = new THREE.DirectionalLight(0x9db4ec, 0.95);
  moon.position.copy(MOON_DIR).multiplyScalar(40);
  moon.target.position.set(0, 0, 0);
  moon.castShadow = true;
  moon.shadow.mapSize.set(q.shadows === 'high' ? 2048 : 1024, q.shadows === 'high' ? 2048 : 1024);
  const sc = moon.shadow.camera;
  sc.left = -17;
  sc.right = 17;
  sc.top = 17;
  sc.bottom = -17;
  sc.near = 15;
  sc.far = 75;
  moon.shadow.bias = -0.0004;
  moon.shadow.normalBias = 0.03;
  moon.shadow.radius = 3;
  scene.add(moon, moon.target);
  add(moon, 0);

  const point = (name: string, pos: THREE.Vector3, color: number, intensity: number, fxScale: number, opts: { shadow?: boolean; distance?: number; flicker?: (t: number) => number } = {}) => {
    const l = new THREE.PointLight(color, intensity, opts.distance ?? 0, 2);
    l.position.copy(pos);
    l.name = name;
    if (opts.shadow) {
      l.castShadow = true;
      l.shadow.mapSize.set(512, 512);
      l.shadow.bias = -0.002;
      l.shadow.normalBias = 0.02;
      l.shadow.radius = 4;
      l.shadow.camera.near = 0.15;
      l.shadow.camera.far = 22;
    }
    scene.add(l);
    add(l, fxScale, opts.flicker);
    if (opts.flicker) level[name] = 1;
    return l;
  };

  // Sodium-warm street lamps.
  point('quay', LAMP.quay, 0xffb066, 11, 1, { shadow: q.shadows === 'high' });
  point('pier', LAMP.pier, 0xffb066, 9, 1);
  point('plaza', LAMP.plaza, 0xffbb70, 9, 1, { shadow: q.shadows === 'high' });
  // Neon: the pink script on the parapet and the cyan blade sign on the corner.
  point('neon', LAMP.neon, 0xff2f7d, 7, 1.2, { flicker: neonStutter(3) });
  point('blade', LAMP.blade, 0x38d4ff, 5, 1);
  // The candles on the ofrenda.
  point('ofrenda', LAMP.ofrenda, 0xff9038, 4.5, 1.2, { flicker: flame(1.7), distance: 9 });
  // Warm spill from the cantina door (the room's own light is the spot below).
  point('door', LAMP.door, 0xffa860, 2.5, 1.4, { distance: 6 });
  if (q.extras) {
    point('hotelSign', LAMP.hotelSign, 0xffd49a, 4, 0.9);
    point('festoon', LAMP.festoon, 0xffc080, 3, 0.8);
    point('upper', LAMP.upper, 0xffa860, 3, 0, { distance: 4.5 });
  }

  // The cantina's room light: a warm spot from the back of the bar, out through the windows and door onto
  // the street, with shadows, so the window bars and the awning cut the light into shapes on the setts.
  const room = new THREE.SpotLight(0xffa457, 90, 0, 1.05, 0.75, 2);
  room.position.copy(LAMP.interior);
  room.target.position.set(1.0, QUAY_Y - 0.4, -1.2);
  room.castShadow = true;
  room.shadow.mapSize.set(q.shadows === 'high' ? 1024 : 512, q.shadows === 'high' ? 1024 : 512);
  room.shadow.bias = -0.0008;
  room.shadow.normalBias = 0.02;
  room.shadow.radius = 3;
  room.shadow.camera.near = 0.5;
  room.shadow.camera.far = 25;
  scene.add(room, room.target);
  add(room, 0);

  // Shadows of the lamps and the room light change only as the townsfolk move: refresh them in turn, one every
  // frame, so the six-sided cube maps of the point lights cost a third as much. The moon (and the lighthouse's
  // sweeping spot, which manages its own) stay live.
  const staggered = scene.children
    .filter((o) => (o as THREE.PointLight | THREE.SpotLight).shadow && o.castShadow && o !== moon)
    .map((o) => (o as THREE.PointLight | THREE.SpotLight).shadow);
  for (const sh of staggered) sh.autoUpdate = false;
  let frame = 0;

  const tmp = new THREE.Vector3();
  return {
    fx,
    moon,
    add,
    level,
    update(t: number) {
      if (staggered.length) staggered[frame++ % staggered.length].needsUpdate = true;
      for (const e of entries) {
        const f = e.flicker ? e.flicker(t) : 1;
        e.light.intensity = e.base * f;
        if (e.light.name) level[e.light.name] = f;
        if (e.slot >= 0) {
          e.light.getWorldPosition(tmp);
          if (e.offset) tmp.add(e.offset);
          fx.uLightPos.value[e.slot].copy(tmp);
          const c = e.light.color;
          fx.uLightCol.value[e.slot].set(c.r, c.g, c.b).multiplyScalar(e.light.intensity * e.fx * 0.12);
        }
      }
    },
  };
}
