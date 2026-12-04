import * as THREE from 'three';
import type { CompiledDistrict } from '../data/compile';
import { edgeCentre, edgeKey, type DioramaBuild } from './Diorama';
import { GeoBuilder, KIND_SURFACE, hash2 } from './geometry';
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
  private markerSize: Float32Array;
  private ringCentre: THREE.Vector3[] = [];
  private ringRadius: number[] = [];
  private markerUniforms = { uPixel: { value: 1 } };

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
        this.ringCentre.push(mouth.clone());
        this.ringRadius.push(0);
        this.gates.push({ conn, id: c.id, anchor: mouth.clone(), mouth, normal, width, sill: c.sill, top, lift: 0, shown: 1, target: 1, wheel: 0, highlight: 0, shimmer: 0, isGate });
        return;
      }
      const lift = top - c.sill + 0.06;
      // The panel slides up through the lintel when open, like a guillotine.
      const postTop = top + 0.42;
      // Frame (static): two stout timber posts and a double lintel high enough to take the raised panel.
      g.extra = [index, 0, 0, 0];
      g.ground = -100;
      const post = new THREE.Color(P.gatePost);
      const postCap = post.clone().multiplyScalar(1.2);
      boxE(-hw - 0.11, -hw, info.bottom, postTop + 0.04, -0.1, 0.1, post, postCap);
      boxE(hw, hw + 0.11, info.bottom, postTop + 0.04, -0.1, 0.1, post, postCap);
      boxE(-hw - 0.15, hw + 0.15, postTop - 0.03, postTop + 0.05, -0.11, 0.11, post.clone().multiplyScalar(0.85), postCap);
      boxE(-hw - 0.13, hw + 0.13, top + 0.02, top + 0.08, -0.105, 0.105, post.clone().multiplyScalar(0.9), postCap);
      // Iron caps on the posts.
      boxE(-hw - 0.12, -hw - 0.0, postTop + 0.04, postTop + 0.07, -0.11, 0.11, P.iron);
      boxE(hw, hw + 0.12, postTop + 0.04, postTop + 0.07, -0.11, 0.11, P.iron);
      // Panel (lifts): vertical planks with iron straps, and the threaded rod.
      g.extra = [index, 1, 0, 0];
      const panelCol = new THREE.Color(P.gate);
      const planks = Math.max(3, Math.round(width / 0.13));
      for (let k = 0; k < planks; k++) {
        const a = -hw + 0.005 + ((width - 0.01) * k) / planks;
        const b = -hw + 0.005 + ((width - 0.01) * (k + 1)) / planks - 0.008;
        const pc = panelCol.clone().multiplyScalar(0.9 + hash2(conn, k, 5) * 0.2);
        boxE(a, b, c.sill - 0.03, top + 0.03, -0.035, 0.035, pc, pc.clone().multiplyScalar(1.15));
      }
      boxE(-hw + 0.005, hw - 0.005, c.sill - 0.03, top + 0.03, -0.028, 0.028, panelCol.clone().multiplyScalar(0.6));
      for (const yy of [c.sill + (top - c.sill) * 0.2, c.sill + (top - c.sill) * 0.75]) boxE(-hw + 0.01, hw - 0.01, yy, yy + 0.04, -0.045, 0.045, P.iron);
      boxE(-0.02, 0.02, top + 0.03, postTop + 0.06, -0.02, 0.02, '#8c8f96');
      // Hand wheel standing on the lintel, facing along the channel; it spins in its own plane.
      const wx = e.cx;
      const wz = e.cz;
      const r = Math.min(0.27, width * 0.4);
      const wy = postTop + 0.07 + r + 0.03;
      // Pivot for the shader: along-edge coordinate and height; the sign of w says which axis the edge runs on.
      g.extra = [index, 2, ax ? wx : wz, ax ? wy : -wy];
      const segs = 14;
      const rim = new THREE.Color(P.gateWheel);
      const inPlane = (s: number, yy: number) => (ax ? new THREE.Vector3(wx + s, yy, wz) : new THREE.Vector3(wx, yy, wz + s));
      for (let k = 0; k < segs; k++) {
        const a0 = (k / segs) * Math.PI * 2;
        const a1 = ((k + 1) / segs) * Math.PI * 2;
        const p0 = inPlane(Math.cos(a0) * r, wy + Math.sin(a0) * r);
        const p1 = inPlane(Math.cos(a1) * r, wy + Math.sin(a1) * r);
        const mid = p0.clone().add(p1).multiplyScalar(0.5);
        const len = p0.distanceTo(p1) + 0.012;
        const ang = (a0 + a1) / 2 + Math.PI / 2;
        const m = new THREE.Matrix4().makeTranslation(mid.x, mid.y, mid.z);
        if (ax) m.multiply(new THREE.Matrix4().makeRotationZ(ang));
        else m.multiply(new THREE.Matrix4().makeRotationY(Math.PI / 2)).multiply(new THREE.Matrix4().makeRotationZ(-ang));
        g.setMatrix(m);
        g.box(-len / 2, -0.026, -0.03, len / 2, 0.026, 0.03, rim);
      }
      for (let k = 0; k < 4; k++) {
        const ang = (k * Math.PI) / 4;
        const m = new THREE.Matrix4().makeTranslation(wx, wy, wz);
        if (ax) m.multiply(new THREE.Matrix4().makeRotationZ(ang));
        else m.multiply(new THREE.Matrix4().makeRotationY(Math.PI / 2)).multiply(new THREE.Matrix4().makeRotationZ(ang));
        g.setMatrix(m);
        g.box(-r, -0.014, -0.014, r, 0.014, 0.014, rim.clone().multiplyScalar(0.85));
      }
      // Handles on the rim.
      for (let k = 0; k < 4; k++) {
        const ang = (k * Math.PI) / 2 + Math.PI / 4;
        const p0 = inPlane(Math.cos(ang) * (r + 0.05), wy + Math.sin(ang) * (r + 0.05));
        const m = new THREE.Matrix4().makeTranslation(p0.x, p0.y, p0.z);
        if (ax) m.multiply(new THREE.Matrix4().makeRotationZ(ang));
        else m.multiply(new THREE.Matrix4().makeRotationY(Math.PI / 2)).multiply(new THREE.Matrix4().makeRotationZ(ang));
        g.setMatrix(m);
        g.box(-0.045, -0.017, -0.017, 0.045, 0.017, 0.017, P.woodDark);
      }
      g.setMatrix(null);
      g.blob(wx, wy, wz, 0.05, P.brass, 1, 0.05, 3);
      // Gearbox on the lintel (static).
      g.extra = [index, 0, 0, 0];
      boxE(-0.07, 0.07, postTop + 0.05, postTop + 0.13, -0.07, 0.07, P.iron);
      boxE(-0.03, 0.03, postTop + 0.13, wy, -0.03, 0.03, P.iron);
      g.extra = [0, 0, 0, 0];
      const anchor = new THREE.Vector3(wx, (c.sill + postTop) / 2 + 0.2, wz);
      this.ringCentre.push(new THREE.Vector3(wx, (Math.max(c.sill, info.bottom) + wy + r) / 2, wz));
      this.ringRadius.push(Math.max(0.7, (wy + r - Math.max(c.sill, info.bottom)) * 0.54, width * 0.8));
      this.gates.push({
        conn, id: c.id, anchor, mouth, normal, width, sill: c.sill, top, lift,
        shown: c.open ? 1 : 0, target: c.open ? 1 : 0, wheel: 0, highlight: 0, shimmer: 0, isGate,
      });
    });
    const mat = makeWorldMaterial(global, district, { gates: this.uniforms });
    this.mesh = new THREE.Mesh(g.build(), mat);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;

    // A ring of soft light around each playable gate: faint while it can be turned, sparkling when it is the hint.
    const n = this.gates.length;
    this.markerPos = new Float32Array(n * 3);
    this.markerState = new Float32Array(n * 2);
    this.markerSize = new Float32Array(n);
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(this.markerPos, 3));
    pg.setAttribute('aState', new THREE.BufferAttribute(this.markerState, 2));
    pg.setAttribute('aSize', new THREE.BufferAttribute(this.markerSize, 1));
    pg.boundingSphere = new THREE.Sphere(new THREE.Vector3(cd.grid.w / 2, 3, cd.grid.d / 2), 100);
    this.markers = new THREE.Points(
      pg,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        depthTest: false,
        blending: THREE.AdditiveBlending,
        uniforms: { uTime: global.uTime, uUnit: global.uPxPerUnit, ...this.markerUniforms },
        vertexShader: /* glsl */ `
attribute vec2 aState;
attribute float aSize;
uniform float uPixel;
uniform float uUnit;
varying vec2 vState;
void main() {
  vState = aState;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = (aState.x + aState.y) > 0.001 ? min(aSize * 2.0 * uUnit * (1.0 + aState.y * 0.08), 250.0 * uPixel) : 0.0;
}`,
        fragmentShader: /* glsl */ `
uniform float uTime;
varying vec2 vState;
void main() {
  vec2 q = gl_PointCoord * 2.0 - 1.0;
  q.y = -q.y;
  float r = length(q);
  if (r > 1.0) discard;
  float ang = atan(q.y, q.x);
  // Dots around the ring, slowly turning: each a bright core in a small glow.
  float k = (ang / 6.28318 + 0.5) * 22.0 + uTime * 0.5;
  float id = floor(k);
  float du = (fract(k) - 0.5) * 0.2856 * 0.86;
  float dr = r - 0.86;
  float dotD = length(vec2(du, dr));
  float tw = 0.6 + 0.4 * sin(uTime * 3.0 + id * 2.3);
  float dots = (smoothstep(0.045, 0.012, dotD) + smoothstep(0.11, 0.0, dotD) * 0.35) * tw;
  float halo = smoothstep(0.1, 0.0, abs(dr)) * 0.22;
  // Larger four-point sparkles chasing round for the hint.
  float k2 = (ang / 6.28318 + 0.5) * 5.0 - uTime * 0.35;
  vec2 sq = vec2((fract(k2) - 0.5) * 1.08, dr);
  float star = smoothstep(0.012, 0.0, abs(sq.x) * abs(sq.y) * 6.0) * smoothstep(0.16, 0.0, length(sq));
  float sp = (star + smoothstep(0.06, 0.0, length(sq))) * (0.65 + 0.35 * sin(uTime * 5.0));
  float inner = smoothstep(0.95, 0.3, r) * 0.08;
  float a = (dots * 0.6 + halo * 0.5) * vState.x + (dots * 1.3 + halo + sp * 1.5 + inner) * vState.y;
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
      const rc = this.ringCentre[k];
      this.markerPos[k * 3] = rc.x;
      this.markerPos[k * 3 + 1] = rc.y;
      this.markerPos[k * 3 + 2] = rc.z;
      this.markerSize[k] = this.ringRadius[k];
      this.markerState[k * 2] = gv.highlight;
      this.markerState[k * 2 + 1] = gv.shimmer;
      gi++;
    });
    (this.markers.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    (this.markers.geometry.getAttribute('aState') as THREE.BufferAttribute).needsUpdate = true;
    (this.markers.geometry.getAttribute('aSize') as THREE.BufferAttribute).needsUpdate = true;
    this.markerUniforms.uPixel.value = pixelRatio;
  }
}
