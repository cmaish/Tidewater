import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Materials } from './materials';
import { Pipeline, defaultLook, type Quality } from './pipeline';
import type { SceneContext, SceneInfo, Updatable } from './scene';
import type { AppConfig } from './app';
import { loadSurfaces, type Surface, type SurfaceMaps } from './textures';
import { buildUI, type UI } from './ui';

export type { Updatable } from './scene';

type Workaround = 'reflections' | 'lampShadows' | 'shadows' | 'sky';
/** What to switch off, in order, when a GPU draws a scene as NaN (see Diorama.checkHealth). */
const WORKAROUNDS: { id: Workaround; label: string; applies: (d: Diorama) => boolean }[] = [
  { id: 'reflections', label: 'the mirrored reflections', applies: (d) => d.pipeline.reflect },
  {
    id: 'lampShadows',
    label: 'the shadows from lamps',
    applies: (d) => {
      let any = false;
      d.scene.traverse((o) => {
        const l = o as THREE.Light & { isPointLight?: boolean; isSpotLight?: boolean };
        if ((l.isPointLight || l.isSpotLight) && l.castShadow) any = true;
      });
      return any;
    },
  },
  { id: 'shadows', label: 'all shadows', applies: (d) => d.renderer.shadowMap.enabled },
  { id: 'sky', label: 'the sky reflections', applies: (d) => !!d.scene.environment },
];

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

/** The whole model: renderer, camera and controls, the current scene's parts, the frame loop, scene switching. */
export class Diorama {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(26, 1, 1, 900);
  readonly controls: OrbitControls;
  readonly pipeline: Pipeline;
  private parts: Updatable[] = [];
  readonly pickables: THREE.Object3D[] = [];
  /** The scene showing now. */
  current: SceneInfo | null = null;
  ui: UI | null = null;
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
  private surfaces: Promise<Record<Surface, SurfaceMaps>> | null = null;
  /** Textures shared by every scene (the painted surfaces): never disposed. */
  private keep = new Set<THREE.Texture>();
  private loading: Promise<void> = Promise.resolve();
  /** How many times the GPU context has been lost. */
  private lost = 0;
  /** Problems already shown for this scene. */
  private reported = new Set<string>();
  /** When to check that the picture is made of real numbers (scene time; negative: not due). */
  private healthAt = -1;
  /** Features this GPU couldn't draw, switched off for every scene from then on. */
  private workarounds = new Set<Workaround>();

  static async start(canvas: HTMLCanvasElement, ui: HTMLDivElement, app: AppConfig): Promise<Diorama> {
    const d = new Diorama(canvas, app);
    d.ui = buildUI(d, ui);
    (window as unknown as { __animas: Diorama }).__animas = d;
    await d.open(d.sceneFromHash());
    d.start();
    window.addEventListener('hashchange', () => {
      const id = d.sceneFromHash();
      if (id !== d.current?.id) void d.open(id);
    });
    return d;
  }

  sceneFromHash(): string {
    const id = location.hash.replace(/^#/, '');
    return this.app.scenes.some((s) => s.id === id) ? id : this.app.defaultScene;
  }

  constructor(
    readonly canvas: HTMLCanvasElement,
    readonly app: AppConfig,
  ) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false, powerPreference: 'high-performance' });
    if (!this.renderer.capabilities.isWebGL2) throw new Error('WebGL 2 is not available');
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    // A shader this GPU won't compile leaves its objects invisible: say so (once per scene) rather than fail silently.
    this.renderer.debug.onShaderError = (gl, program, vs, fs) => {
      const log = (gl.getProgramInfoLog(program) || gl.getShaderInfoLog(fs) || gl.getShaderInfoLog(vs) || '').trim();
      console.error('Shader error', log);
      this.report(`A shader would not compile on this device: ${log.split('\n')[0] || 'no details'}`);
    };
    this.pipeline = new Pipeline(this.renderer, pickQuality());
    this.controls = new OrbitControls(this.camera, canvas);
    const c = this.controls;
    c.enableDamping = true;
    c.dampingFactor = 0.06;
    c.rotateSpeed = 0.55;
    c.zoomSpeed = 0.7;
    c.enablePan = false;
    c.autoRotateSpeed = 0.35;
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
    // If the browser takes the GPU away (memory pressure, a driver reset, a backgrounded tab), say so instead of
    // leaving a black frame, and rebuild the scene when it comes back: lighter, if it has happened before.
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.lost++;
      console.warn('WebGL context lost');
      this.ui?.veil('the lights went out · relighting…');
    });
    canvas.addEventListener('webglcontextrestored', () => {
      if (this.lost > 1) {
        const q = this.pipeline.quality;
        q.scale = Math.max(0.75, q.scale * 0.75);
        q.ao = false;
        q.reflScale = Math.min(q.reflScale, 0.35);
      }
      this.resize();
      const id = this.current?.id ?? this.sceneFromHash();
      this.current = null;
      void this.open(id);
    });
    this.resize();
  }

  /** Put the camera at an azimuth (0 = looking north from the front), a polar angle from straight down, a distance. */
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

  /** Open a scene by id: veil the view, take the old scene apart, build the new one, lift the veil. */
  open(id: string): Promise<void> {
    this.loading = this.loading.then(() => this.load(id)).catch((e) => {
      console.error(e);
      this.ui?.fail(e);
    });
    return this.loading;
  }

  private async load(id: string): Promise<void> {
    const scenes = this.app.scenes;
    const info = scenes.find((s) => s.id === id) ?? scenes.find((s) => s.id === this.app.defaultScene) ?? scenes[0];
    if (this.current?.id === info.id) return;
    this.ui?.veil(info.veil);
    // Let the veil paint before the (blocking) build.
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const [builder, surfaces] = await Promise.all([info.load(), this.loadSurfaces()]);
    this.clear();
    const ctx: SceneContext = {
      renderer: this.renderer,
      scene: this.scene,
      camera: this.camera,
      pipeline: this.pipeline,
      shared: this.pipeline.shared,
      mats: new Materials(surfaces),
      quality: this.pipeline.quality,
    };
    const built = await builder(ctx);
    this.current = info;
    this.parts = built.parts;
    this.pickables.push(...built.pickables);
    // Lens and grade, mirror, camera.
    const p = this.pipeline;
    const lens = { aperture: p.look.aperture, dof: p.look.dof };
    p.look = { ...defaultLook(), ...built.look, ...(this.time > 0 ? lens : {}) };
    p.reflect = built.reflectionY !== undefined;
    p.reflectionY = built.reflectionY ?? 0;
    p.hideInReflection.length = 0;
    p.hideInReflection.push(...(built.hideInReflection ?? []));
    const v = built.view;
    const c = this.controls;
    c.target.copy(v.target);
    c.minDistance = v.minDistance ?? 24;
    c.maxDistance = v.maxDistance ?? 78;
    c.minPolarAngle = v.minPolar ?? 0.32;
    c.maxPolarAngle = v.maxPolar ?? 1.36;
    this.setView(v.azimuth, v.polar, v.distance);
    this.focusPoint = null;
    this.focusDist = v.distance;
    this.idleSince = this.time;
    if (location.hash.replace(/^#/, '') !== info.id) history.replaceState(null, '', `#${info.id}`);
    // Compile everything up front, in the background where the GPU allows it, so the first frames don't stutter
    // and a slow driver doesn't freeze the page (or trip the browser's GPU watchdog) while the veil is up.
    this.reported.clear();
    if (this.renderer.extensions.has('KHR_parallel_shader_compile'))
      await this.renderer.compileAsync(this.scene, this.camera).catch((e) => {
        console.error(e);
        this.renderer.compile(this.scene, this.camera);
      });
    else this.renderer.compile(this.scene, this.camera);
    this.applyWorkarounds();
    this.ui?.show(info);
    this.healthAt = this.time + 0.75;
  }

  private loadSurfaces(): Promise<Record<Surface, SurfaceMaps>> {
    if (!this.surfaces)
      this.surfaces = loadSurfaces().then((s) => {
        for (const m of Object.values(s)) for (const t of Object.values(m)) if ((t as THREE.Texture)?.isTexture) this.keep.add(t as THREE.Texture);
        return s;
      });
    return this.surfaces;
  }

  /** Take the current scene apart and free its GPU memory (everything but the shared painted surfaces). */
  private clear(): void {
    const textures = new Set<THREE.Texture>();
    const materials = new Set<THREE.Material>();
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      if (m.material) for (const mat of Array.isArray(m.material) ? m.material : [m.material]) materials.add(mat);
      const l = o as THREE.DirectionalLight;
      if (l.isLight && l.shadow?.map) l.shadow.dispose();
      const sk = o as THREE.SkinnedMesh;
      if (sk.isSkinnedMesh) sk.skeleton.dispose();
      // Instanced meshes own their per-instance buffers, which only their own dispose() frees.
      const im = o as THREE.InstancedMesh;
      if (im.isInstancedMesh) im.dispose();
    });
    for (const mat of materials) {
      for (const v of Object.values(mat)) if ((v as THREE.Texture)?.isTexture) textures.add(v as THREE.Texture);
      const u = (mat as THREE.ShaderMaterial).uniforms;
      if (u)
        for (const k of Object.keys(u)) {
          const v = u[k]?.value as unknown;
          for (const t of Array.isArray(v) ? v : [v]) if ((t as THREE.Texture)?.isTexture) textures.add(t as THREE.Texture);
        }
      mat.dispose();
    }
    if (this.scene.environment) textures.add(this.scene.environment);
    for (const t of textures) if (!this.keep.has(t) && t !== this.pipeline.shared.tDepth.value && t !== this.pipeline.shared.tOpaque.value && t !== this.pipeline.shared.tRefl.value) t.dispose();
    this.scene.clear();
    this.scene.environment = null;
    this.scene.background = null;
    this.parts = [];
    this.pickables.length = 0;
  }

  start(): void {
    this.renderer.setAnimationLoop(() => this.frame());
  }

  resize(): void {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    this.camera.aspect = w / h;
    // On a tall phone screen, widen the lens a little so the model still fits across.
    this.camera.fov = w / h < 0.8 ? 26 / Math.max(0.55, w / h / 0.8) : 26;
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

  /** Tell the viewer about a problem once per scene (and log it). */
  report(text: string): void {
    if (this.reported.has(text)) return;
    this.reported.add(text);
    this.ui?.note(text);
  }

  frame(): void {
    try {
      this.step();
    } catch (e) {
      console.error(e);
      this.report(`Something went wrong drawing this scene: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  private step(): void {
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
    // One broken animation shouldn't stop the whole model drawing: drop it and carry on.
    for (let i = 0; i < this.parts.length; i++) {
      try {
        this.parts[i].update(t, dt);
      } catch (e) {
        console.error(e);
        this.report(`An animation in this scene failed and was stopped: ${e instanceof Error ? e.message : String(e)}`);
        this.parts.splice(i--, 1);
      }
    }
    // Focus: the tapped point (projected on the view axis), or the orbit target. Eased like a lens ring.
    const fwd = new THREE.Vector3();
    this.camera.getWorldDirection(fwd);
    const target = this.focusPoint ?? this.controls.target;
    const want = Math.max(5, target.clone().sub(this.camera.position).dot(fwd));
    this.focusDist += (want - this.focusDist) * Math.min(1, dt * 4 + (this.time < 0.2 ? 1 : 0));
    this.pipeline.look.focus = this.focusDist;
    this.pipeline.render(this.scene, this.camera);
    if (this.healthAt >= 0 && this.time >= this.healthAt) this.checkHealth();
  }

  /**
   * Some GPUs turn part of the lighting into NaN, which draws as black. Read a patch of the image back; if much of it
   * isn't a number, switch off the likeliest culprits one at a time (reflections, lamp shadows, all shadows, the
   * sky's reflections) until it is, and say what this GPU couldn't do.
   */
  private checkHealth(): void {
    this.healthAt = -1;
    const bad = this.pipeline.invalidShare();
    if (bad < 0.02) {
      if (this.tried.length) this.report(`This GPU (${this.gpuName()}) drew parts of this scene as black, so ${this.tried.join(', then ')} ${this.tried.length > 1 ? 'are' : 'is'} turned off.`);
      this.tried.length = 0;
      return;
    }
    const next = WORKAROUNDS.find((w) => !this.workarounds.has(w.id) && w.applies(this));
    if (!next) {
      this.report(`This GPU (${this.gpuName()}) draws ${Math.round(bad * 100)}% of this scene as black, and turning features off didn't help.`);
      this.tried.length = 0;
      return;
    }
    console.warn(`${Math.round(bad * 100)}% of the image is not a number; turning off ${next.label}`);
    this.workarounds.add(next.id);
    this.tried.push(next.label);
    this.applyWorkarounds();
    this.healthAt = this.time + 0.5;
  }
  private tried: string[] = [];

  private applyWorkarounds(): void {
    const w = this.workarounds;
    if (w.has('reflections')) this.pipeline.reflect = false;
    let recompile = false;
    if (w.has('lampShadows'))
      this.scene.traverse((o) => {
        const l = o as THREE.Light & { isPointLight?: boolean; isSpotLight?: boolean };
        if ((l.isPointLight || l.isSpotLight) && l.castShadow) {
          l.castShadow = false;
          recompile = true;
        }
      });
    if (w.has('shadows') && this.renderer.shadowMap.enabled) {
      this.renderer.shadowMap.enabled = false;
      recompile = true;
    }
    if (w.has('sky') && this.scene.environment) {
      this.scene.environment = null;
      recompile = true;
    }
    if (recompile)
      this.scene.traverse((o) => {
        const m = (o as THREE.Mesh).material;
        if (m) for (const x of Array.isArray(m) ? m : [m]) x.needsUpdate = true;
      });
  }

  gpuName(): string {
    const gl = this.renderer.getContext();
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    return String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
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
