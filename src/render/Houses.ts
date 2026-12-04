import * as THREE from 'three';
import type { DioramaBuild } from './Diorama';
import { GeoBuilder, KIND_BLOOM, KIND_SURFACE } from './geometry';
import { P } from './palette';
import { MAX_HOUSES, makeWorldMaterial, type DistrictUniforms, type GlobalUniforms, type HouseUniforms } from './worldMaterial';

export interface HouseState {
  id: string;
  /** Shutters: 0 closed, 1 folded back against the wall. */
  shutters: number;
  shuttersTarget: number;
  /** Lamplight in the windows (0..1) once the house is lived in again. */
  light: number;
  lightTarget: number;
  lit: boolean;
  /** Stagger so a row of houses doesn't move in lockstep. */
  delay: number;
}

/**
 * The parts of houses that move or glow: window frames and panes, painted shutters on hinges, and soft
 * halos for street lamps and lit windows at dusk.
 */
export class Houses {
  readonly mesh: THREE.Mesh;
  readonly glows: THREE.Points;
  readonly uniforms: HouseUniforms;
  readonly states: HouseState[];
  private glowUniforms: { uPixel: { value: number }; uScale: { value: number } };

  constructor(dio: DioramaBuild, global: GlobalUniforms, district: DistrictUniforms) {
    if (dio.houses.length > MAX_HOUSES) throw new Error(`more than ${MAX_HOUSES} houses`);
    this.uniforms = { uHouse: { value: Array.from({ length: MAX_HOUSES }, () => new THREE.Vector4()) } };
    this.states = dio.houses.map((h, i) => ({
      id: h.def.id,
      shutters: 0,
      shuttersTarget: 0,
      light: 0,
      lightTarget: 0,
      lit: !!h.def.lit,
      delay: (i * 0.37) % 1.1,
    }));
    const g = new GeoBuilder();
    const frameCol = new THREE.Color('#f6f1e7');
    for (const win of dio.windows) {
      const house = dio.houses[win.house];
      const n = win.normal;
      const t = new THREE.Vector3(n.z, 0, -n.x);
      const { pos, w, h } = win;
      // A box in window space: s along the wall, y up, d out from the wall.
      const slab = (s0: number, s1: number, y0: number, y1: number, d0: number, d1: number, col: THREE.ColorRepresentation) => {
        const a = pos.clone().addScaledVector(t, s0).addScaledVector(n, d0);
        const b = pos.clone().addScaledVector(t, s1).addScaledVector(n, d1);
        g.box(Math.min(a.x, b.x), pos.y + y0, Math.min(a.z, b.z), Math.max(a.x, b.x), pos.y + y1, Math.max(a.z, b.z), col);
      };
      g.kind = KIND_SURFACE;
      g.ground = -100;
      g.extra = [win.house, 0, 0, 0];
      // Frame and sill.
      slab(-w / 2 - 0.028, w / 2 + 0.028, -h / 2 - 0.028, h / 2 + 0.028, -0.004, 0.008, frameCol);
      slab(-w / 2 - 0.03, w / 2 + 0.03, -h / 2 - 0.035, -h / 2 - 0.015, -0.004, 0.03, frameCol);
      // Pane (glows at dusk), with a glazing bar.
      g.extra = [win.house, 2, 0, 0];
      slab(-w / 2, w / 2, -h / 2, h / 2, 0.006, 0.008, P.window);
      g.extra = [win.house, 0, 0, 0];
      slab(-0.006, 0.006, -h / 2, h / 2, 0.008, 0.011, frameCol);
      slab(-w / 2, w / 2, -0.006, 0.006, 0.008, 0.011, frameCol);
      // Shutters, hinged at the outer edges of the frame.
      g.kind = KIND_BLOOM;
      const col = new THREE.Color(house.def.shutters);
      const slat = col.clone().multiplyScalar(0.86);
      for (const side of [-1, 1]) {
        const hinge = pos.clone().addScaledVector(t, side * (w / 2 + 0.02)).addScaledVector(n, 0.02);
        // Which way round is "outward" for this shutter: its free edge must swing away from the wall first.
        const toFree = t.clone().multiplyScalar(-side);
        const sign = Math.sign(-toFree.z * n.x + toFree.x * n.z) || 1;
        g.extra = [win.house, sign, hinge.x, hinge.z];
        const s0 = side < 0 ? -w / 2 - 0.02 : 0.002;
        const s1 = side < 0 ? -0.002 : w / 2 + 0.02;
        slab(s0, s1, -h / 2 - 0.015, h / 2 + 0.015, 0.012, 0.026, col);
        // Two slats for a louvred look.
        for (const yy of [-h / 4, h / 4]) slab(s0 + 0.01, s1 - 0.01, yy - 0.012, yy + 0.012, 0.026, 0.03, slat);
      }
    }
    g.extra = [0, 0, 0, 0];
    this.mesh = new THREE.Mesh(g.build(), makeWorldMaterial(global, district, { houses: this.uniforms }));
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = true;

    // Halos: street lamps and lit windows, drawn as soft additive points.
    const pts: number[] = [];
    const kind: number[] = [];
    for (const l of dio.lamps) {
      pts.push(l.x, l.y, l.z);
      kind.push(-1);
    }
    for (const win of dio.windows) {
      if (!dio.houses[win.house].def.lit) continue;
      const p = win.pos.clone().addScaledVector(win.normal, 0.05);
      pts.push(p.x, p.y, p.z);
      kind.push(win.house);
    }
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    pg.setAttribute('aHouse', new THREE.Float32BufferAttribute(kind, 1));
    this.glowUniforms = { uPixel: { value: 1 }, uScale: { value: 1 } };
    this.glows = new THREE.Points(
      pg,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { ...this.glowUniforms, uLantern: global.uLantern, uTime: global.uTime, ...this.uniforms },
        vertexShader: /* glsl */ `
attribute float aHouse;
uniform float uPixel;
uniform float uScale;
uniform float uLantern;
uniform float uTime;
uniform vec4 uHouse[${MAX_HOUSES}];
varying float vA;
void main() {
  // Street lamps keep a faint glow by day (they're the town's landmarks); full at dusk.
  float on = aHouse < -0.5 ? max(uLantern, 0.26) : uHouse[int(aHouse + 0.5)].y;
  float fl = 0.9 + 0.1 * sin(uTime * 5.0 + position.x * 11.0 + position.z * 7.0);
  vA = on * fl * (aHouse < -0.5 ? 1.0 : 0.55);
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = vA > 0.01 ? uPixel * uScale * (aHouse < -0.5 ? 54.0 : 26.0) : 0.0;
}`,
        fragmentShader: /* glsl */ `
varying float vA;
void main() {
  float r = length(gl_PointCoord * 2.0 - 1.0);
  float a = (smoothstep(1.0, 0.0, r) * 0.35 + smoothstep(0.25, 0.0, r) * 0.6) * vA;
  gl_FragColor = vec4(vec3(1.0, 0.74, 0.42) * a, a);
}`,
      }),
    );
    this.glows.frustumCulled = false;
    this.glows.renderOrder = 5;
  }

  /** Throw a house's shutters open (or closed). */
  setShutters(id: string | 'all', open: boolean, instant = false): void {
    for (const s of this.states) {
      if (id !== 'all' && s.id !== id) continue;
      s.shuttersTarget = open ? 1 : 0;
      if (instant) s.shutters = s.shuttersTarget;
    }
  }

  /** Light (or darken) a house's windows. Only houses marked `lit` ever glow. */
  setLight(id: string | 'all', on: boolean, instant = false): void {
    for (const s of this.states) {
      if (id !== 'all' && s.id !== id) continue;
      s.lightTarget = on && s.lit ? 1 : 0;
      if (instant) s.light = s.lightTarget;
    }
  }

  update(dt: number, pixelRatio: number, zoom: number, lantern: number): void {
    this.states.forEach((s, i) => {
      if (s.delay > 0 && (s.shutters !== s.shuttersTarget || s.light !== s.lightTarget)) {
        s.delay -= dt;
        return;
      }
      s.shutters += Math.sign(s.shuttersTarget - s.shutters) * Math.min(Math.abs(s.shuttersTarget - s.shutters), dt * 0.9);
      s.light += Math.sign(s.lightTarget - s.light) * Math.min(Math.abs(s.lightTarget - s.light), dt * 0.7);
      const k = s.shutters;
      // Ease out with a little overshoot, like a shutter swung back against its hook.
      const eased = k <= 0 ? 0 : k >= 1 ? 1 : 1 - Math.pow(1 - k, 3) + Math.sin(k * Math.PI) * 0.06;
      this.uniforms.uHouse.value[i].set(eased, s.light * lantern, 0, 0);
    });
    this.glowUniforms.uPixel.value = pixelRatio;
    this.glowUniforms.uScale.value = Math.min(1.6, Math.max(0.5, zoom));
  }
}
