import * as THREE from 'three';
import { CameraRig } from '../input/CameraRig';
import { PostFX } from './PostFX';
import { Sky } from './Sky';
import { makeGlobalUniforms, type GlobalUniforms } from './worldMaterial';

/** Device pixel ratio cap: past 2 the extra pixels cost more than they show on a phone. */
export const MAX_DPR = 2;

export interface FrameInfo {
  dt: number;
  time: number;
}

/**
 * The renderer, scene, camera rig, sky and post-processing, plus the frame loop. Game code registers
 * per-frame callbacks; the stage measures FPS and drops resolution a little if the device is struggling.
 */
export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly rig = new CameraRig();
  readonly global: GlobalUniforms = makeGlobalUniforms();
  readonly post: PostFX;
  sky!: Sky;
  private callbacks: ((f: FrameInfo) => void)[] = [];
  private last = performance.now();
  private time = 0;
  private frameTimes: number[] = [];
  fps = 60;
  /** Resolution scale on top of the DPR cap; lowered automatically if frames are slow. */
  quality = 1;
  dpr = 1;
  private slowFrames = 0;
  private shadowDirty = true;
  width = 1;
  height = 1;
  /** Freeze the clock (screenshots, tests). */
  paused = false;
  /** For tests: a fixed timestep instead of wall time. */
  fixedStep: number | null = null;

  constructor(readonly canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', alpha: false, stencil: false });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.autoClear = true;
    this.post = new PostFX(this.renderer, this.global);
    window.addEventListener('resize', () => this.resize());
    window.visualViewport?.addEventListener('resize', () => this.resize());
    this.resize();
  }

  /** Create the sky once the scene's extent is known (for the shadow camera). */
  initSky(bounds: THREE.Box3): void {
    this.sky = new Sky(this.scene, this.global, bounds);
  }

  onFrame(cb: (f: FrameInfo) => void): void {
    this.callbacks.push(cb);
  }

  /** Re-render the shadow map on the next frame (call after geometry moves). */
  invalidateShadows(): void {
    this.shadowDirty = true;
  }

  resize(): void {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    this.width = w;
    this.height = h;
    this.dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR) * this.quality;
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.setSize(w, h, false);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    this.post.setSize(Math.round(w * this.dpr), Math.round(h * this.dpr));
    this.rig.setAspect(w / h);
    this.rig.apply();
  }

  start(): void {
    this.renderer.setAnimationLoop(() => this.frame());
  }

  /** One frame. Public so tests and screenshots can step the world deterministically. */
  frame(): void {
    const now = performance.now();
    let dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    if (this.fixedStep !== null) dt = this.fixedStep;
    if (this.paused) dt = 0;
    this.time += dt;
    this.global.uTime.value = this.time;
    this.measure(now);
    for (const cb of this.callbacks) cb({ dt, time: this.time });
    this.rig.update(dt, this.height);
    this.global.uPxPerUnit.value = (this.height * this.dpr) / this.rig.viewHeight();
    if (this.sky.update(dt, this.post.params)) this.shadowDirty = true;
    if (this.shadowDirty) {
      this.renderer.shadowMap.needsUpdate = true;
      this.shadowDirty = false;
    }
    this.post.render(this.renderer, this.scene, this.rig.camera);
  }

  private measure(now: number): void {
    this.frameTimes.push(now);
    while (this.frameTimes.length > 0 && now - this.frameTimes[0] > 1000) this.frameTimes.shift();
    this.fps = this.frameTimes.length;
    // Adaptive resolution: if we sit well under 50 fps for a few seconds, render fewer pixels.
    if (this.fps < 45 && this.time > 4) this.slowFrames++;
    else this.slowFrames = Math.max(0, this.slowFrames - 2);
    if (this.slowFrames > 180 && this.quality > 0.6) {
      this.quality = Math.max(0.6, this.quality - 0.15);
      this.slowFrames = 0;
      // Ambient occlusion is the first luxury to go.
      if (this.quality < 0.8) this.post.params.ao = 0;
      this.resize();
    }
  }

  /** Project a world point to CSS pixels. */
  toScreen(p: THREE.Vector3): THREE.Vector2 {
    const v = p.clone().project(this.rig.camera);
    return new THREE.Vector2(((v.x + 1) / 2) * this.width, ((1 - v.y) / 2) * this.height);
  }

  /** A world ray through a CSS pixel. */
  ray(x: number, y: number): THREE.Raycaster {
    const rc = new THREE.Raycaster();
    rc.setFromCamera(new THREE.Vector2((x / this.width) * 2 - 1, -(y / this.height) * 2 + 1), this.rig.camera);
    return rc;
  }
}
