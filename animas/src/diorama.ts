import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Materials } from './materials';
import { LAYER_FX, Pipeline, type Quality } from './pipeline';
import { loadSurfaces } from './textures';
import { buildAtmosphere } from './world/atmosphere';
import { buildBuildings } from './world/buildings';
import { buildFiesta } from './world/fiesta';
import { buildGround } from './world/ground';
import { buildHarbour } from './world/harbour';
import { buildLighthouse } from './world/lighthouse';
import { buildLights } from './world/lights';
import { buildPeople } from './world/people';
import { buildEnvironment, buildSky } from './world/sky';
import { buildWater } from './world/water';
import { buildUI } from './ui';

export interface Updatable {
  update(t: number, dt: number): void;
}

const NEON_FONT = '700 200px Caveat, "Brush Script MT", cursive';

function pickQuality(): Quality {
  const coarse = matchMedia('(pointer: coarse)').matches;
  const small = Math.min(screen.width, screen.height) < 900;
  const mobile = coarse && small;
  const dpr = window.devicePixelRatio || 1;
  const q = new URLSearchParams(location.search).get('q');
  if (q === 'low' || (mobile && q !== 'high'))
    return { scale: Math.min(dpr, 1.5), msaa: 2, bokehRadius: 12, bokehStep: 1.6, reflScale: 0.35, ao: false };
  return { scale: Math.min(dpr, 1.6), msaa: 4, bokehRadius: 16, bokehStep: 1.2, reflScale: 0.5, ao: true };
}

/** The whole model: renderer, camera and controls, the world's parts, the frame loop. */
export class Diorama {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(26, 1, 1, 900);
  readonly controls: OrbitControls;
  readonly pipeline: Pipeline;
  private parts: Updatable[] = [];
  readonly pickables: THREE.Object3D[] = [];
  time = 0;
  paused = false;
  /** World point the lens is focused on (null: the orbit target). */
  focusPoint: THREE.Vector3 | null = null;
  private focusDist = 40;
  private last = performance.now();
  private frames: number[] = [];
  fps = 60;
  private slow = 0;
  autoOrbit = true;
  private idleSince = 0;

  static async start(canvas: HTMLCanvasElement, ui: HTMLDivElement): Promise<Diorama> {
    const veil = document.createElement('div');
    veil.className = 'veil';
    veil.innerHTML = '<span>lighting the candles…</span>';
    ui.appendChild(veil);
    const d = new Diorama(canvas);
    await d.build();
    buildUI(d, ui);
    d.start();
    requestAnimationFrame(() => {
      veil.style.opacity = '0';
      setTimeout(() => veil.remove(), 1800);
    });
    (window as unknown as { __animas: Diorama }).__animas = d;
    return d;
  }

  constructor(readonly canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false, powerPreference: 'high-performance' });
    if (!this.renderer.capabilities.isWebGL2) throw new Error('WebGL 2 is not available');
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.pipeline = new Pipeline(this.renderer, pickQuality());
    this.controls = new OrbitControls(this.camera, canvas);
    const c = this.controls;
    c.target.set(0.6, 2.2, 0.2);
    c.enableDamping = true;
    c.dampingFactor = 0.06;
    c.rotateSpeed = 0.55;
    c.zoomSpeed = 0.7;
    c.enablePan = false;
    c.minDistance = 24;
    c.maxDistance = 78;
    c.minPolarAngle = 0.32;
    c.maxPolarAngle = 1.36;
    c.autoRotateSpeed = 0.35;
    this.setView(-0.58, 1.0, 50);
    c.addEventListener('start', () => {
      this.idleSince = -1;
      canvas.classList.add('dragging');
    });
    c.addEventListener('end', () => {
      this.idleSince = this.time;
      canvas.classList.remove('dragging');
    });
    window.addEventListener('resize', () => this.resize());
    window.visualViewport?.addEventListener('resize', () => this.resize());
    this.resize();
  }

  /** Put the camera at an azimuth (0 = looking north from the sea), a polar angle from straight down, a distance. */
  setView(azimuth: number, polar: number, distance: number): void {
    const t = this.controls.target;
    this.camera.position.set(
      t.x + Math.sin(azimuth) * Math.sin(polar) * distance,
      t.y + Math.cos(polar) * distance,
      t.z + Math.cos(azimuth) * Math.sin(polar) * distance,
    );
    this.camera.lookAt(t);
    this.controls.update();
  }

  private async build(): Promise<void> {
    const [surfaces] = await Promise.all([loadSurfaces(), document.fonts.load(NEON_FONT).catch(() => null), document.fonts.load('600 60px "Cormorant Garamond"').catch(() => null)]);
    const mats = new Materials(surfaces);
    const scene = this.scene;
    const quality = this.pipeline.quality;
    scene.environment = buildEnvironment(this.renderer);
    scene.environmentIntensity = 0.55;
    scene.add(buildSky());

    const lights = buildLights(scene, { shadows: quality.ao ? 'high' : 'low', extras: quality.ao });
    const shared = this.pipeline.shared;
    const fx = lights.fx;

    const ground = buildGround(mats);
    scene.add(ground.group);
    this.pickables.push(...ground.pickables);

    const water = buildWater(shared, fx);
    scene.add(water.surface, water.sides);
    this.pipeline.hideInReflection.push(water.surface, water.sides);

    const buildings = buildBuildings(mats, lights, NEON_FONT);
    scene.add(buildings.group);
    this.pickables.push(...buildings.pickables);

    const harbour = buildHarbour(mats, lights, water);
    scene.add(harbour.group);
    this.pickables.push(...harbour.pickables);

    const lighthouse = buildLighthouse(mats, lights, shared);
    scene.add(lighthouse.group);
    this.pickables.push(...lighthouse.pickables);

    const fiesta = buildFiesta(mats, lights, shared);
    scene.add(fiesta.group);
    this.pickables.push(...fiesta.pickables);

    const people = buildPeople(mats, buildings.spots, harbour.spots, water);
    scene.add(people.group);
    this.pickables.push(...people.pickables);

    const atmosphere = buildAtmosphere(shared, fx, buildings.spots, fiesta.spots);
    scene.add(atmosphere.group);

    this.parts.push(
      { update: (t) => lights.update(t) },
      { update: () => lighthouse.aim(this.camera) },
      { update: (t) => ground.update(t) },
      buildings,
      harbour,
      lighthouse,
      fiesta,
      people,
      atmosphere,
    );
    void LAYER_FX;
    // Compile everything up front so the first frames don't stutter.
    this.renderer.compile(scene, this.camera);
  }

  start(): void {
    this.renderer.setAnimationLoop(() => this.frame());
  }

  resize(): void {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    this.camera.aspect = w / h;
    // On a tall phone screen, widen the lens a little so the model still fits across.
    this.camera.fov = w / h < 0.8 ? 26 / Math.max(0.55, (w / h) / 0.8) : 26;
    this.camera.updateProjectionMatrix();
    this.pipeline.setSize(w, h);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
  }

  /** Focus the lens on whatever is under a screen point (CSS pixels). Returns false if nothing was hit. */
  focusAt(x: number, y: number): boolean {
    const rc = new THREE.Raycaster();
    rc.setFromCamera(new THREE.Vector2((x / window.innerWidth) * 2 - 1, -(y / window.innerHeight) * 2 + 1), this.camera);
    rc.layers.set(0);
    const hit = rc.intersectObjects(this.pickables, false)[0];
    if (!hit) return false;
    this.focusPoint = hit.point.clone();
    return true;
  }

  frame(): void {
    const now = performance.now();
    let dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    if (this.paused) dt = 0;
    this.time += dt;
    const t = this.time;
    this.measure(now);
    // Resume the slow orbit a while after the last touch.
    if (this.idleSince >= 0 && t - this.idleSince > 9) this.controls.autoRotate = this.autoOrbit;
    else this.controls.autoRotate = false;
    if (this.idleSince === -1) this.controls.autoRotate = false;
    this.controls.update(dt);
    this.pipeline.shared.uTime.value = t;
    for (const p of this.parts) p.update(t, dt);
    // Focus: the tapped point (projected on the view axis), or the orbit target. Eased like a lens ring.
    const fwd = new THREE.Vector3();
    this.camera.getWorldDirection(fwd);
    const target = this.focusPoint ?? this.controls.target;
    const want = Math.max(5, target.clone().sub(this.camera.position).dot(fwd));
    this.focusDist += (want - this.focusDist) * Math.min(1, dt * 4 + (this.time < 0.2 ? 1 : 0));
    this.pipeline.look.focus = this.focusDist;
    this.pipeline.render(this.scene, this.camera);
  }

  private measure(now: number): void {
    this.frames.push(now);
    while (this.frames.length && now - this.frames[0] > 1000) this.frames.shift();
    this.fps = this.frames.length;
    // If the device can't keep up, render fewer pixels (then drop AO) rather than stutter.
    if (this.time > 5 && this.fps < 40) this.slow++;
    else this.slow = Math.max(0, this.slow - 2);
    const q = this.pipeline.quality;
    if (this.slow > 150 && q.scale > 0.7 && !new URLSearchParams(location.search).has('fixed')) {
      q.scale = Math.max(0.7, q.scale * 0.85);
      if (q.scale < 1.1) q.ao = false;
      this.slow = 0;
      this.resize();
    }
  }
}
