import * as THREE from 'three';
import type { CompiledDistrict } from '../data/compile';
import { edgeCentre, edgeKey, type DioramaBuild } from './Diorama';
import { GeoBuilder, KIND_SURFACE } from './geometry';
import { P } from './palette';
import { MAX_GATES, makeWorldMaterial, type DistrictUniforms, type GateUniforms, type GlobalUniforms } from './worldMaterial';

export interface GateVisual {
  /** Connection index in the puzzle. */
  conn: number;
  id: string;
  /** Where a tap should land (top of the gate, world space). */
  anchor: THREE.Vector3;
  /** Centre of the opening at sill height, and the direction from a to b. */
  mouth: THREE.Vector3;
  normal: THREE.Vector3;
  width: number;
  sill: number;
  top: number;
  lift: number;
  /** Animated 0 (closed) .. 1 (open). */
  shown: number;
  target: number;
  wheel: number;
  highlight: number;
  shimmer: number;
  isGate: boolean;
}

/**
 * Sluice gates (posts, lintel, panel, hand wheel) and weir lips, all in one mesh.
 * Panels and wheels are animated per gate through the uGate uniform array.
 */
export class Gates {
  readonly mesh: THREE.Mesh;
  readonly gates: GateVisual[] = [];
  readonly uniforms: GateUniforms;
  readonly markers: THREE.Points;
  private markerPos: Float32Array;
  private markerState: Float32Array;

  constructor(cd: CompiledDistrict, dio: DioramaBuild, global: GlobalUniforms, district: DistrictUniforms) {
    const g = new GeoBuilder();
    this.uniforms = { uGate: { value: Array.from({ length: MAX_GATES }, () => new THREE.Vector4()) } };
    let gi = 0;
    cd.def.connections.forEach((c, conn) => {
      const key = edgeKey(c.at[0], c.at[1], c.side);
      const e = edgeCentre(c.at[0], c.at[1], c.side);
      const info = dio.edges.get(key) ?? { top: c.sill + 0.5, bottom: c.sill - 0.5 };
      const width = c.width ?? (c.kind === 'gate' ? 0.7 : 1);
      // Normal from a to b: the 'at' cell may belong to either side.
      const atBasin = cd.grid.basin[c.at[1] * cd.grid.w + c.at[0]];
      const aIndex = cd.puzzle.basins.findIndex((b) => b.id === c.a);
      const sign = atBasin === aIndex ? 1 : -1;
      const normal = new THREE.Vector3(e.nx * sign, 0, e.nz * sign);
      const mouth = new THREE.Vector3(e.cx, c.sill, e.cz);
      const top = info.top;
      const isGate = c.kind === 'gate';
      const index = isGate ? gi++ : -1;
      const ax = e.alongX;
      // Helpers in "edge space": s along the edge, n across it.
      const boxE = (s0: number, s1: number, y0: number, y1: number, n0: number, n1: number, col: THREE.ColorRepresentation, top?: THREE.ColorRepresentation) => {
        if (ax) g.box(e.cx + s0, y0, e.cz + n0, e.cx + s1, y1, e.cz + n1, col, { top });
        else g.box(e.cx + n0, y0, e.cz + s0, e.cx + n1, y1, e.cz + s1, col, { top });
      };
      g.kind = KIND_SURFACE;
      g.ground = top;
      const hw = width / 2;
      if (!isGate) {
        // Weir: a dressed stone lip at the sill.
        g.extra = [0, 0, 0, 0];
        boxE(-hw, hw, c.sill - 0.06, c.sill, -0.1, 0.1, P.stoneCap);
        this.gates.push({ conn, id: c.id, anchor: mouth.clone(), mouth, normal, width, sill: c.sill, top, lift: 0, shown: 1, target: 1, wheel: 0, highlight: 0, shimmer: 0, isGate });
        return;
      }
      const lift = top - c.sill + 0.06;
      // The panel slides up through the lintel when open, like a guillotine.
      const postTop = top + 0.34;
      // Frame (static): two posts and a lintel high enough to take the raised panel.
      g.extra = [index, 0, 0, 0];
      const post = new THREE.Color(P.wood).multiplyScalar(0.95);
      boxE(-hw - 0.09, -hw, info.bottom, postTop, -0.09, 0.09, post, P.woodDark);
      boxE(hw, hw + 0.09, info.bottom, postTop, -0.09, 0.09, post, P.woodDark);
      boxE(-hw - 0.12, hw + 0.12, postTop, postTop + 0.08, -0.1, 0.1, P.woodDark, P.wood);
      // Panel (lifts): painted planks with iron straps, and the threaded rod.
      g.extra = [index, 1, 0, 0];
      const panelCol = new THREE.Color(P.gate);
      boxE(-hw + 0.005, hw - 0.005, c.sill - 0.03, top + 0.03, -0.035, 0.035, panelCol, panelCol.clone().multiplyScalar(1.15));
      for (const yy of [c.sill + (top - c.sill) * 0.25, c.sill + (top - c.sill) * 0.72]) boxE(-hw + 0.01, hw - 0.01, yy, yy + 0.035, -0.045, 0.045, P.iron);
      boxE(-0.018, 0.018, top + 0.03, postTop + 0.02, -0.018, 0.018, '#8c8f96');
      // Hand wheel on the lintel (spins).
      const wx = e.cx;
      const wz = e.cz;
      g.extra = [index, 2, wx, wz];
      const wy = postTop + 0.16;
      g.setMatrix(null);
      const r = Math.min(0.24, width * 0.36);
      const segs = 10;
      for (let k = 0; k < segs; k++) {
        const a0 = (k / segs) * Math.PI * 2;
        const a1 = ((k + 1) / segs) * Math.PI * 2;
        const p0 = new THREE.Vector3(wx + Math.cos(a0) * r, wy, wz + Math.sin(a0) * r);
        const p1 = new THREE.Vector3(wx + Math.cos(a1) * r, wy, wz + Math.sin(a1) * r);
        const mid = p0.clone().add(p1).multiplyScalar(0.5);
        const len = p0.distanceTo(p1) + 0.02;
        const m = new THREE.Matrix4().makeTranslation(mid.x, mid.y, mid.z).multiply(new THREE.Matrix4().makeRotationY(-Math.atan2(p1.z - p0.z, p1.x - p0.x)));
        g.setMatrix(m);
        g.box(-len / 2, -0.025, -0.025, len / 2, 0.025, 0.025, P.gateWheel);
      }
      for (let k = 0; k < 3; k++) {
        const m = new THREE.Matrix4().makeTranslation(wx, wy, wz).multiply(new THREE.Matrix4().makeRotationY((k * Math.PI) / 3));
        g.setMatrix(m);
        g.box(-r, -0.015, -0.015, r, 0.015, 0.015, P.gateWheel);
      }
      g.setMatrix(null);
      g.cylinder(wx, postTop + 0.08, wz, 0.035, 0.1, P.iron, 6);
      g.blob(wx, wy + 0.02, wz, 0.045, '#8b5a24', 1, 0.05, 3);
      g.extra = [0, 0, 0, 0];
      const anchor = new THREE.Vector3(wx, (c.sill + postTop) / 2 + 0.2, wz);
      this.gates.push({
        conn, id: c.id, anchor, mouth, normal, width, sill: c.sill, top, lift,
        shown: c.open ? 1 : 0, target: c.open ? 1 : 0, wheel: 0, highlight: 0, shimmer: 0, isGate,
      });
    });
    const mat = makeWorldMaterial(global, district, { gates: this.uniforms });
    this.mesh = new THREE.Mesh(g.build(), mat);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;

    // Soft glowing markers above playable gates.
    const n = this.gates.length;
    this.markerPos = new Float32Array(n * 3);
    this.markerState = new Float32Array(n * 2);
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(this.markerPos, 3));
    pg.setAttribute('aState', new THREE.BufferAttribute(this.markerState, 2));
    pg.boundingSphere = new THREE.Sphere(new THREE.Vector3(cd.grid.w / 2, 3, cd.grid.d / 2), 100);
    this.markers = new THREE.Points(
      pg,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { uTime: global.uTime, uPixel: { value: 1 } },
        vertexShader: /* glsl */ `
attribute vec2 aState;
uniform float uPixel;
varying vec2 vState;
void main() {
  vState = aState;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = (aState.x + aState.y) > 0.001 ? uPixel * (38.0 + aState.y * 26.0) : 0.0;
}`,
        fragmentShader: /* glsl */ `
uniform float uTime;
varying vec2 vState;
void main() {
  vec2 q = gl_PointCoord * 2.0 - 1.0;
  float r = length(q);
  float pulse = 0.5 + 0.5 * sin(uTime * 2.2);
  float ring = smoothstep(0.62 + pulse * 0.1, 0.72 + pulse * 0.1, r) * smoothstep(1.0, 0.82, r);
  float core = smoothstep(0.5, 0.0, r) * 0.25;
  float a = (ring * 0.55 + core) * vState.x;
  // The hint shimmer: a brighter ring with sparkles turning around it.
  float ang = atan(q.y, q.x);
  float sp = pow(max(0.0, sin(ang * 5.0 + uTime * 3.0)), 8.0) * smoothstep(1.0, 0.7, r) * smoothstep(0.45, 0.7, r);
  a += (ring * 0.9 + sp * 1.2 + core) * vState.y;
  gl_FragColor = vec4(vec3(1.0, 0.86, 0.58) * a, a);
}`,
      }),
    );
    this.markers.frustumCulled = false;
    this.markers.renderOrder = 6;
  }

  /** Set the logical state; the panel animates toward it. */
  setOpen(conn: number, open: boolean, instant = false): void {
    const gv = this.gates.find((x) => x.conn === conn);
    if (!gv || !gv.isGate) return;
    gv.target = open ? 1 : 0;
    if (instant) gv.shown = gv.target;
  }

  /** True while any panel is still moving. */
  get moving(): boolean {
    return this.gates.some((gv) => gv.isGate && Math.abs(gv.shown - gv.target) > 0.002);
  }

  update(dt: number, pixelRatio: number): void {
    let gi = 0;
    this.gates.forEach((gv, k) => {
      if (!gv.isGate) {
        this.markerState[k * 2] = 0;
        this.markerState[k * 2 + 1] = 0;
        return;
      }
      const before = gv.shown;
      const speed = 1.4;
      if (gv.shown < gv.target) gv.shown = Math.min(gv.target, gv.shown + dt * speed);
      else if (gv.shown > gv.target) gv.shown = Math.max(gv.target, gv.shown - dt * speed);
      const eased = gv.shown * gv.shown * (3 - 2 * gv.shown);
      gv.wheel += (gv.shown - before) * Math.PI * 4;
      this.uniforms.uGate.value[gi].set(eased * gv.lift, gv.wheel, gv.highlight * 0.25, gv.shimmer * 0.6);
      this.markerPos[k * 3] = gv.anchor.x;
      this.markerPos[k * 3 + 1] = gv.anchor.y + 0.95;
      this.markerPos[k * 3 + 2] = gv.anchor.z;
      this.markerState[k * 2] = gv.highlight;
      this.markerState[k * 2 + 1] = gv.shimmer;
      gi++;
    });
    (this.markers.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    (this.markers.geometry.getAttribute('aState') as THREE.BufferAttribute).needsUpdate = true;
    (this.markers.material as THREE.ShaderMaterial).uniforms.uPixel.value = pixelRatio;
  }
}
