import * as THREE from 'three';
import { AudioEngine } from '../audio/AudioEngine';
import { LAYER_TRANSPARENT } from '../render/PostFX';
import { loadMaterialTextures } from '../render/materialTextures';
import { Motes } from '../render/Motes';
import { Stage } from '../render/Stage';
import { GOODS } from './goods';
import { loadProgress, recordFinish, type TableProgress } from './progress';
import { Table } from './table';
import { TABLES } from './tables';
import { K, SETTLE, TiltGame } from './TiltGame';
import { TiltView } from './TiltView';
import './tilt.css';

const YAW = THREE.MathUtils.degToRad(-14);
/** Seconds between the last wheel waking and the end card. */
const END_DELAY = SETTLE;

/**
 * Prototype: tilt the whole table to slosh water through its mill wheels, keeping the goods dry. Ten tables, each
 * with its own idea. Drag anywhere (or use the arrow keys, or the phone's motion) to tilt; let go and the table
 * settles level.
 */
export function bootTilt(canvas: HTMLCanvasElement, ui: HTMLDivElement): void {
  const stage = new Stage(canvas);
  void loadMaterialTextures(stage.global).catch((e) => console.warn(e));
  const tables = TABLES.map((d) => new Table(d));
  let progress = loadProgress();
  // ?tilt=3 opens the third table.
  const asked = Number.parseInt(new URLSearchParams(location.search).get('tilt') ?? '', 10);
  let index = Number.isFinite(asked) ? THREE.MathUtils.clamp(asked - 1, 0, tables.length - 1) : 0;
  let table = tables[index];

  const span = new THREE.Vector2(Math.max(...tables.map((t) => t.width)), Math.max(...tables.map((t) => t.depth)));
  stage.initSky(new THREE.Box3(new THREE.Vector3(0, -1.5, 0), new THREE.Vector3(span.x, 3, span.y)));
  const motes = new Motes(stage.global);
  stage.scene.add(motes.points);
  const sortLayers = (root: THREE.Object3D) =>
    root.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | undefined;
      if (m && !Array.isArray(m) && m.transparent) o.layers.set(LAYER_TRANSPARENT);
    });
  sortLayers(stage.scene);

  const rig = stage.rig;
  rig.goal.yaw = rig.yaw = YAW;
  const fitZoom = () => Math.min(1.15, (0.86 * 10) / (table.width * Math.cos(YAW) + table.depth * Math.abs(Math.sin(YAW)) * 0.35));
  const frameTable = () => {
    rig.bounds.set(new THREE.Vector2(-5, -5), new THREE.Vector2(table.width + 5, table.depth + 5));
    rig.jumpTo({ x: table.width / 2, z: table.depth / 2 + 1.2, zoom: fitZoom() });
    rig.goal.yaw = rig.yaw = YAW;
    rig.tiltPivot.set(table.width / 2, 0.4, table.depth / 2);
  };
  window.addEventListener('resize', () => {
    rig.goal.zoom = fitZoom();
  });

  // A gentler tilt-shift: the whole table matters here.
  stage.post.params.band = 0.26;
  stage.post.params.strength = 0.7;
  const audio = new AudioEngine();
  audio.setEnabled(true, true);

  // ---- The table in play.
  let game!: TiltGame;
  let view!: TiltView;
  /** How far each wheel's lamps and each stack's wetness have come on screen (0..1). */
  let lampLook: number[] = [];
  let wetLook: number[] = [];
  let endTimer = -1;
  /** Input: where the player wants the water to go, in screen terms (x right, y up the screen), -1..1. */
  const drag = new THREE.Vector2();
  const keys = new THREE.Vector2();
  const motion = new THREE.Vector2();
  const pull = new THREE.Vector2();
  const scripted: { v: THREE.Vector2 | null } = { v: null };
  const skyRange = () => table.def.sky ?? [0.25, 0.9];

  const reset = () => {
    game.reset();
    lampLook.fill(0);
    wetLook.fill(0);
    endTimer = -1;
    pull.set(0, 0);
    view.resetDebris();
    view.setWindows(0);
    table.def.wheels.forEach((_, w) => view.setWheelLight(w, 0));
    table.def.stores.forEach((_, n) => view.setSackWet(n, 0));
    game.gates.forEach((_, i) => view.setGate(i, 0));
    stage.sky.target = skyRange()[0];
    stage.sky.lanternOverride = null;
    audio.setMusic(1);
    hud.end.classList.remove('show');
    refresh();
  };

  /** Swap in another table: a fresh game, view and HUD; the stage and input kept. */
  const load = (i: number) => {
    index = i;
    table = tables[i];
    if (view) {
      stage.scene.remove(view.group);
      view.dispose();
    }
    game = new TiltGame(table);
    view = new TiltView(game.sim, stage.global, table);
    stage.scene.add(view.group);
    sortLayers(view.group);
    lampLook = table.def.wheels.map(() => 0);
    wetLook = table.def.stores.map(() => 0);
    setHudTable(hud, table, i, progress);
    frameTable();
    reset();
    stage.sky.value = stage.sky.target;
  };

  // ---- HUD.
  const hud = buildHud(ui);
  hud.restart.addEventListener('click', () => {
    audio.unlock();
    audio.play('rewind');
    reset();
  });
  hud.again.addEventListener('click', () => {
    audio.play('rewind');
    reset();
  });
  hud.next.addEventListener('click', () => {
    audio.play('rewind');
    load((index + 1) % tables.length);
  });
  hud.tabs.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-table]');
    if (!b) return;
    audio.unlock();
    const i = Number(b.dataset.table);
    if (i === index) return;
    audio.play('rewind');
    load(i);
  });
  const refresh = () => {
    table.def.wheels.forEach((w, i) => {
      const f = Math.min(1, game.power[i] / w.target);
      hud.meters[i].style.setProperty('--fill', `${f * 360}deg`);
      hud.meters[i].classList.toggle('awake', game.awake[i]);
    });
    const dry = game.soaked.filter((s) => !s).length;
    hud.flour.forEach((el, n) => el.classList.toggle('wet', game.soaked[n]));
    hud.flourText.textContent = `${dry} of ${game.soaked.length} dry`;
    if (table.def.tide) {
      const { low, high } = table.def.tide;
      hud.tideFill.style.height = `${THREE.MathUtils.clamp((game.tideLevel - low) / (high - low), 0, 1) * 100}%`;
      hud.tideText.textContent = game.tideRising() ? 'Tide rising' : 'Tide falling';
    }
  };

  // ---- Input: drag anywhere to tilt; arrows or WASD; phone motion when allowed.
  let dragStart: { x: number; y: number; id: number } | null = null;
  canvas.addEventListener('pointerdown', (e) => {
    audio.unlock();
    dragStart = { x: e.clientX, y: e.clientY, id: e.pointerId };
    canvas.setPointerCapture(e.pointerId);
    hud.hint.classList.add('gone');
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!dragStart || e.pointerId !== dragStart.id) return;
    const r = Math.min(window.innerWidth, window.innerHeight) * 0.22;
    drag.set((e.clientX - dragStart.x) / r, -(e.clientY - dragStart.y) / r);
    if (drag.length() > 1) drag.normalize();
  });
  const endDrag = (e: PointerEvent) => {
    if (dragStart && e.pointerId === dragStart.id) {
      dragStart = null;
      drag.set(0, 0);
    }
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  const held = new Set<string>();
  const keyPull = () => {
    keys.set(
      (held.has('ArrowRight') || held.has('KeyD') ? 1 : 0) - (held.has('ArrowLeft') || held.has('KeyA') ? 1 : 0),
      (held.has('ArrowUp') || held.has('KeyW') ? 1 : 0) - (held.has('ArrowDown') || held.has('KeyS') ? 1 : 0),
    );
    if (keys.length() > 1) keys.normalize();
  };
  window.addEventListener('keydown', (e) => {
    held.add(e.code);
    keyPull();
    if (keys.lengthSq() > 0) hud.hint.classList.add('gone');
  });
  window.addEventListener('keyup', (e) => {
    held.delete(e.code);
    keyPull();
  });
  const DOE = (window as unknown as { DeviceOrientationEvent?: { requestPermission?: () => Promise<string> } }).DeviceOrientationEvent;
  if (DOE && 'ontouchstart' in window) {
    hud.motion.hidden = false;
    let base: number | null = null;
    let seen = false;
    hud.motion.addEventListener('click', async () => {
      audio.unlock();
      try {
        if (typeof DOE.requestPermission === 'function' && (await DOE.requestPermission()) !== 'granted') throw new Error('denied');
      } catch {
        toast(hud, 'Motion is not available here. Drag to tilt instead.');
        return;
      }
      base = null;
      window.addEventListener('deviceorientation', (e) => {
        if (e.beta == null || e.gamma == null) return;
        if (!seen) {
          seen = true;
          hud.motion.classList.add('on');
          hud.hint.classList.add('gone');
          toast(hud, 'Hold the phone how you like: that is level. Tilt to pour.');
        }
        if (base === null) base = e.beta;
        motion.set(THREE.MathUtils.clamp(e.gamma / 20, -1, 1), THREE.MathUtils.clamp((base - e.beta) / 20, -1, 1));
        if (motion.length() > 1) motion.normalize();
      });
      window.setTimeout(() => {
        if (!seen) toast(hud, 'Motion is not available here. Drag to tilt instead.');
      }, 1500);
    });
  }

  // ---- Frame.
  const right = new THREE.Vector2(Math.cos(YAW), -Math.sin(YAW));
  const away = new THREE.Vector2(-Math.sin(YAW), -Math.cos(YAW));
  const euler = new THREE.Euler();
  stage.onFrame(({ dt, time }) => {
    // Where the water should run, from screen terms to the table's x and z.
    const want = scripted.v ?? new THREE.Vector2().add(drag).add(keys).add(motion);
    if (want.length() > 1) want.normalize();
    pull.lerp(want, 1 - Math.exp(-dt * 7));
    const px = right.x * pull.x + away.x * pull.y;
    const pz = right.y * pull.x + away.y * pull.y;
    const sx = -px * K;
    const sz = -pz * K;
    rig.tilt.setFromEuler(euler.set(-Math.atan(sz), 0, Math.atan(sx)));
    hud.bubble.style.transform = `translate(${pull.x * 22}px, ${-pull.y * 22}px)`;

    const events = game.advance(dt, sx, sz);
    for (const ev of events) {
      if (ev.type === 'wake') {
        audio.play('solved');
        const count = game.awake.filter(Boolean).length;
        const [a, b] = skyRange();
        stage.sky.target = a + ((b - a) * count) / game.awake.length;
        audio.setMusic(1 + count * 0.3);
        toast(hud, `${table.def.wheels[ev.wheel].name} is turning.`);
      } else if (ev.type === 'soak') {
        audio.play('refuse');
      } else if (ev.type === 'gate') {
        audio.play('gate-open');
        toast(hud, 'A sluice gate opens.');
      } else if (ev.type === 'done') {
        endTimer = END_DELAY;
      }
    }
    // Lamps come up as wheels wake; goods darken as they soak; gates lift.
    game.awake.forEach((a, w) => {
      if (a && lampLook[w] < 1) {
        lampLook[w] = Math.min(1, lampLook[w] + dt * 0.8);
        view.setWheelLight(w, lampLook[w]);
      }
    });
    game.soaked.forEach((s, k) => {
      if (s && wetLook[k] < 1) {
        wetLook[k] = Math.min(1, wetLook[k] + dt * 1.5);
        view.setSackWet(k, wetLook[k]);
      }
    });
    game.gates.forEach((g, i) => view.setGate(i, g.t * g.t * (3 - 2 * g.t)));
    refresh();
    if (endTimer > 0) {
      endTimer -= dt;
      view.setWindows(Math.min(1, 1 - endTimer / END_DELAY));
      if (endTimer <= 0) {
        const dry = game.soaked.filter((s) => !s).length;
        const all = game.soaked.length;
        const goods = GOODS[table.def.goods];
        hud.endFlour.textContent = dry === all ? goods.all : `${goods.some} kept dry: ${dry} of ${all}.`;
        hud.end.classList.add('show');
        stage.sky.lanternOverride = 1;
        progress = recordFinish(table.def.id, dry === all);
        setHudTabs(hud, index, progress);
      }
    }

    // Sound of moving water.
    let speed = 0;
    for (const f of game.flows) speed += Math.abs(f);
    audio.setPour(Math.min(1, speed * 0.5 + pull.length() * 0.15));
    view.update(dt, time, game.flows);
    motes.update(rig.target, stage.dpr);
    audio.update(dt, { gulls: true });
  });
  document.addEventListener('visibilitychange', () => audio.suspend(document.hidden));
  load(index);
  stage.start();

  window.__tw = {
    stage,
    get game() {
      return game;
    },
    get sim() {
      return game.sim;
    },
    get view() {
      return view;
    },
    get power() {
      return game.power;
    },
    get soaked() {
      return game.soaked;
    },
    get table() {
      return index;
    },
    load,
    /** Hold a tilt from script (screen x right, y up), or null to hand back to input. */
    setPull(x: number | null, y = 0) {
      scripted.v = x === null ? null : new THREE.Vector2(x, y);
    },
    reset,
  };
}

interface Hud {
  district: HTMLElement;
  name: HTMLElement;
  caption: HTMLElement;
  tabs: HTMLElement;
  meterRow: HTMLElement;
  flourRow: HTMLElement;
  meters: HTMLElement[];
  flour: HTMLElement[];
  flourText: HTMLElement;
  tide: HTMLElement;
  tideFill: HTMLElement;
  tideText: HTMLElement;
  restart: HTMLButtonElement;
  motion: HTMLButtonElement;
  hint: HTMLElement;
  bubble: HTMLElement;
  toast: HTMLElement;
  end: HTMLElement;
  endTitle: HTMLElement;
  endText: HTMLElement;
  endFlour: HTMLElement;
  again: HTMLButtonElement;
  next: HTMLButtonElement;
}

function buildHud(ui: HTMLDivElement): Hud {
  ui.innerHTML = /* html */ `
<div class="hud tilt-hud">
  <div class="hud-place">
    <div class="hud-district"></div>
    <div class="hud-beat"></div>
    <div class="hud-caption show"></div>
    <div class="tilt-tabs" role="tablist"></div>
  </div>
  <button class="glass tilt-restart" aria-label="Start over">↺</button>
  <div class="tilt-bottom">
    <div class="glass tilt-panel">
      <div class="tilt-meters"></div>
      <div class="tilt-flour"><span></span><b></b></div>
    </div>
    <div class="glass tilt-tide" hidden><div class="tilt-tide-gauge"><i></i></div><span></span></div>
    <div class="glass tilt-level"><div class="tilt-bubble"></div></div>
  </div>
  <button class="glass tilt-motion" hidden>Use motion</button>
  <div class="tilt-hint">Drag anywhere to tilt the table</div>
  <div class="glass tilt-toast"></div>
  <div class="glass tilt-end">
    <h2></h2>
    <p class="tilt-end-text"></p>
    <p class="tilt-end-flour"></p>
    <div class="tilt-end-buttons">
      <button class="btn btn-main tilt-next">Next table</button>
      <button class="btn btn-quiet tilt-again">Play again</button>
    </div>
  </div>
</div>`;
  const q = <T extends HTMLElement>(s: string) => ui.querySelector(s) as T;
  return {
    district: q('.hud-district'),
    name: q('.hud-beat'),
    caption: q('.hud-caption'),
    tabs: q('.tilt-tabs'),
    meterRow: q('.tilt-meters'),
    flourRow: q('.tilt-flour span'),
    meters: [],
    flour: [],
    flourText: q('.tilt-flour b'),
    tide: q('.tilt-tide'),
    tideFill: q('.tilt-tide-gauge i'),
    tideText: q('.tilt-tide span'),
    restart: q('.tilt-restart'),
    motion: q('.tilt-motion'),
    hint: q('.tilt-hint'),
    bubble: q('.tilt-bubble'),
    toast: q('.tilt-toast'),
    end: q('.tilt-end'),
    endTitle: q('.tilt-end h2'),
    endText: q('.tilt-end-text'),
    endFlour: q('.tilt-end-flour'),
    again: q('.tilt-again'),
    next: q('.tilt-next'),
  };
}

/** The row of table buttons: the current one ringed, finished ones filled, finished-dry ones gilded. */
function setHudTabs(hud: Hud, index: number, progress: Record<string, TableProgress>): void {
  hud.tabs.innerHTML = TABLES.map((t, i) => {
    const p = progress[t.id];
    const cls = ['glass', i === index ? 'on' : '', p?.done ? 'done' : '', p?.dry ? 'dry' : ''].filter(Boolean).join(' ');
    const state = p?.dry ? ', finished with everything dry' : p?.done ? ', finished' : '';
    return `<button class="${cls}" data-table="${i}" role="tab" aria-selected="${i === index}" aria-label="${t.name}${state}" title="${t.name}">${i + 1}</button>`;
  }).join('');
}

/** Point the HUD at a table: its names, a meter per wheel, an icon per stack of goods, the end card's words. */
function setHudTable(hud: Hud, table: Table, index: number, progress: Record<string, TableProgress>): void {
  const { def } = table;
  hud.district.textContent = `Tilt the table · ${index + 1} of ${TABLES.length}`;
  hud.name.textContent = def.name;
  hud.caption.textContent = def.caption;
  setHudTabs(hud, index, progress);
  hud.meterRow.innerHTML = def.wheels.map((w) => `<div class="tilt-meter" title="${w.name}"><span></span></div>`).join('');
  hud.meters = [...hud.meterRow.querySelectorAll<HTMLElement>('.tilt-meter')];
  hud.flourRow.innerHTML = def.stores.map(() => `<i class="${def.goods}"></i>`).join('');
  hud.flour = [...hud.flourRow.querySelectorAll<HTMLElement>('i')];
  hud.tide.hidden = !def.tide;
  hud.endTitle.textContent = def.endTitle;
  hud.endText.textContent = def.endText;
  hud.next.textContent = index + 1 < TABLES.length ? 'Next table' : 'Back to the first table';
  hud.end.classList.remove('show');
}

let toastTimer = 0;
function toast(hud: Hud, text: string): void {
  hud.toast.textContent = text;
  hud.toast.classList.add('show');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => hud.toast.classList.remove('show'), 3200);
}
