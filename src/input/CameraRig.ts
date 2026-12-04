import * as THREE from 'three';
import type { CameraFocus } from '../data/types';

/** Visible world height at zoom 1 (landscape). */
export const CAMERA_VIEW_HEIGHT = 14;
/** Visible world width at zoom 1, at least (portrait phones are width-limited). */
export const CAMERA_VIEW_WIDTH = 10;
export const PITCH = THREE.MathUtils.degToRad(38);
export const BASE_YAW = THREE.MathUtils.degToRad(-32);
export const ZOOM_MIN = 0.3;
export const ZOOM_MAX = 3.2;
const tmpQ = new THREE.Quaternion();

/**
 * Orthographic camera on a turntable: a target on the table, a zoom, and a yaw that snaps to four angles.
 * Input writes the `goal`; `update` eases the live values toward it.
 */
export class CameraRig {
  readonly camera: THREE.OrthographicCamera;
  readonly target = new THREE.Vector3(8, 3, 10);
  zoom = 1.4;
  yaw = BASE_YAW;
  goal = { target: new THREE.Vector3(8, 3, 10), zoom: 1.4, yaw: BASE_YAW };
  /** Pan bounds on the table (x and z). */
  bounds = new THREE.Box2(new THREE.Vector2(-2, -2), new THREE.Vector2(18, 28));
  private aspect = 1;
  private velocity = new THREE.Vector2();
  private flight: { from: { t: THREE.Vector3; z: number; y: number }; to: { t: THREE.Vector3; z: number; y: number }; time: number; duration: number } | null = null;
  /** True while the player's fingers are on the table. */
  holding = false;
  /** Gentle idle drift for the title screen. */
  drift = 0;
  /** How the table is tilted (identity for level), and the point it tilts about. */
  readonly tilt = new THREE.Quaternion();
  readonly tiltPivot = new THREE.Vector3();

  constructor() {
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 400);
  }

  setAspect(aspect: number): void {
    this.aspect = aspect;
  }

  /** World units per screen pixel at the current zoom, for a viewport of the given CSS height. */
  worldPerPixel(viewportHeight: number): number {
    return this.viewHeight() / viewportHeight;
  }

  /** Height of the visible world slice: fixed in landscape, stretched in portrait so the width never drops below CAMERA_VIEW_WIDTH. */
  viewHeight(zoom = this.zoom): number {
    const h = CAMERA_VIEW_HEIGHT / zoom;
    const minW = CAMERA_VIEW_WIDTH / zoom;
    return h * this.aspect < minW ? minW / this.aspect : h;
  }

  /** Drag by screen pixels (positive dx = finger moved right). */
  pan(dx: number, dy: number, viewportHeight: number): void {
    this.flight = null;
    const wpp = this.worldPerPixel(viewportHeight);
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const up = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    this.goal.target.addScaledVector(right, -dx * wpp);
    this.goal.target.addScaledVector(up, (dy * wpp) / Math.sin(PITCH));
    this.clampGoal();
  }

  fling(vx: number, vy: number): void {
    this.velocity.set(vx, vy);
  }

  zoomBy(factor: number): void {
    this.flight = null;
    this.goal.zoom = THREE.MathUtils.clamp(this.goal.zoom * factor, ZOOM_MIN, ZOOM_MAX);
  }

  rotateBy(radians: number): void {
    this.flight = null;
    this.goal.yaw += radians;
  }

  /** Snap the yaw goal to the nearest of the four allowed angles. */
  snapYaw(): void {
    const k = Math.round((this.goal.yaw - BASE_YAW) / (Math.PI / 2));
    this.goal.yaw = BASE_YAW + k * (Math.PI / 2);
  }

  /** Quarter turns from the default view, 0..3. */
  get turn(): number {
    const k = Math.round((this.goal.yaw - BASE_YAW) / (Math.PI / 2));
    return ((k % 4) + 4) % 4;
  }

  /** Smoothly fly to a focus (used for beat changes and the finale). */
  flyTo(f: CameraFocus, duration = 1.8, origin: [number, number] = [0, 0]): void {
    const to = new THREE.Vector3(f.x + origin[0], this.goal.target.y, f.z + origin[1]);
    let yaw = this.goal.yaw;
    if (f.turn !== undefined) {
      const current = this.turn;
      let delta = f.turn - current;
      if (delta > 2) delta -= 4;
      if (delta < -2) delta += 4;
      yaw = this.goal.yaw + delta * (Math.PI / 2);
    }
    this.flight = {
      from: { t: this.target.clone(), z: this.zoom, y: this.yaw },
      to: { t: to, z: f.zoom, y: yaw },
      time: 0,
      duration,
    };
    this.goal.target.copy(to);
    this.goal.zoom = f.zoom;
    this.goal.yaw = yaw;
    this.velocity.set(0, 0);
  }

  jumpTo(f: CameraFocus, origin: [number, number] = [0, 0]): void {
    this.flight = null;
    this.goal.target.set(f.x + origin[0], this.goal.target.y, f.z + origin[1]);
    this.goal.zoom = f.zoom;
    this.target.copy(this.goal.target);
    this.zoom = f.zoom;
    this.apply();
  }

  get flying(): boolean {
    return this.flight !== null;
  }

  private clampGoal(): void {
    this.goal.target.x = THREE.MathUtils.clamp(this.goal.target.x, this.bounds.min.x, this.bounds.max.x);
    this.goal.target.z = THREE.MathUtils.clamp(this.goal.target.z, this.bounds.min.y, this.bounds.max.y);
  }

  update(dt: number, viewportHeight: number): void {
    if (this.flight) {
      const f = this.flight;
      f.time += dt;
      const k = Math.min(1, f.time / f.duration);
      const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      this.target.lerpVectors(f.from.t, f.to.t, e);
      // Zoom out a little mid-flight for longer moves: feels like stepping back to look.
      const dist = f.from.t.distanceTo(f.to.t);
      const dip = Math.sin(Math.PI * e) * Math.min(0.25, dist * 0.02);
      this.zoom = THREE.MathUtils.lerp(f.from.z, f.to.z, e) * (1 - dip);
      this.yaw = THREE.MathUtils.lerp(f.from.y, f.to.y, e);
      if (k >= 1) this.flight = null;
    } else {
      if (!this.holding && this.velocity.lengthSq() > 0.01) {
        this.pan(this.velocity.x * dt, this.velocity.y * dt, viewportHeight);
        this.velocity.multiplyScalar(Math.exp(-dt * 5));
      }
      if (this.drift) this.goal.yaw += dt * this.drift;
      const s = 1 - Math.exp(-dt * 12);
      this.target.lerp(this.goal.target, s);
      this.zoom += (this.goal.zoom - this.zoom) * s;
      this.yaw += (this.goal.yaw - this.yaw) * (1 - Math.exp(-dt * 9));
    }
    this.apply();
  }

  apply(): void {
    const cam = this.camera;
    const h = this.viewHeight();
    cam.top = h / 2;
    cam.bottom = -h / 2;
    cam.left = (-h / 2) * this.aspect;
    cam.right = (h / 2) * this.aspect;
    const dist = 80;
    const dir = new THREE.Vector3(Math.sin(this.yaw) * Math.cos(PITCH), Math.sin(PITCH), Math.cos(this.yaw) * Math.cos(PITCH));
    cam.position.copy(this.target).addScaledVector(dir, dist);
    cam.up.set(0, 1, 0);
    cam.lookAt(this.target);
    if (this.tilt.w < 0.999999) {
      // Tilting the table is drawn by swinging the camera the opposite way around the table's centre.
      const inv = tmpQ.copy(this.tilt).invert();
      cam.position.sub(this.tiltPivot).applyQuaternion(inv).add(this.tiltPivot);
      cam.quaternion.premultiply(inv);
    }
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
  }
}
