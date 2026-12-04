import type { CameraRig } from './CameraRig';

export interface GestureHandlers {
  /** A short, still touch or click. Coordinates in CSS pixels. Return true if it hit something. */
  onTap: (x: number, y: number) => boolean;
  /** Any touch at all (used to wake audio and dismiss hints). */
  onAnyInput?: () => void;
  /** Long-press with three fingers, or a quick five taps in the top-left corner: the hidden debug toggle. */
  onSecret?: () => void;
}

interface Pointer {
  id: number;
  x: number;
  y: number;
  startX: number;
  startY: number;
  startT: number;
}

const TAP_MOVE = 12;
const TAP_TIME = 420;

/**
 * Turns pointer events into camera gestures: one finger pans (with a little inertia), two fingers pinch to zoom,
 * twist to rotate (snapping to four angles on release) and pan together. Mouse: drag pans, wheel zooms,
 * right-drag rotates. Keys: arrows/WASD pan, +/- zoom, Q/E rotate.
 */
export class Gestures {
  private pointers = new Map<number, Pointer>();
  private twoStart: { dist: number; angle: number; mx: number; my: number } | null = null;
  private rotating = false;
  private lastMove = { t: 0, vx: 0, vy: 0 };
  private cornerTaps: number[] = [];
  private multiTouchUsed = false;
  enabled = true;

  constructor(private el: HTMLElement, private rig: CameraRig, private h: GestureHandlers) {
    el.addEventListener('pointerdown', this.down);
    el.addEventListener('pointermove', this.move);
    el.addEventListener('pointerup', this.up);
    el.addEventListener('pointercancel', this.up);
    el.addEventListener('wheel', this.wheel, { passive: false });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('keydown', this.key);
  }

  private get height(): number {
    return this.el.clientHeight || window.innerHeight;
  }

  private down = (e: PointerEvent) => {
    this.h.onAnyInput?.();
    if (!this.enabled) return;
    this.el.setPointerCapture(e.pointerId);
    const p: Pointer = { id: e.pointerId, x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY, startT: performance.now() };
    this.pointers.set(e.pointerId, p);
    this.rig.holding = true;
    this.rig.fling(0, 0);
    this.rotating = e.pointerType === 'mouse' && e.button === 2;
    if (this.pointers.size === 2) this.startTwo();
    if (this.pointers.size >= 2) this.multiTouchUsed = true;
    if (this.pointers.size === 3) {
      const t = performance.now();
      setTimeout(() => {
        if (this.pointers.size >= 3 && [...this.pointers.values()].every((q) => q.startT <= t + 50)) this.h.onSecret?.();
      }, 900);
    }
  };

  private startTwo(): void {
    const [a, b] = [...this.pointers.values()];
    this.twoStart = {
      dist: Math.hypot(b.x - a.x, b.y - a.y),
      angle: Math.atan2(b.y - a.y, b.x - a.x),
      mx: (a.x + b.x) / 2,
      my: (a.y + b.y) / 2,
    };
  }

  private move = (e: PointerEvent) => {
    const p = this.pointers.get(e.pointerId);
    if (!p || !this.enabled) return;
    const dx = e.clientX - p.x;
    const dy = e.clientY - p.y;
    p.x = e.clientX;
    p.y = e.clientY;
    if (this.pointers.size === 1) {
      if (this.rotating) {
        this.rig.rotateBy(-dx * 0.008);
        return;
      }
      const moved = Math.hypot(p.x - p.startX, p.y - p.startY);
      if (moved < TAP_MOVE && performance.now() - p.startT < TAP_TIME) return;
      this.rig.pan(dx, dy, this.height);
      const now = performance.now();
      const dt = Math.max(1, now - this.lastMove.t);
      this.lastMove = { t: now, vx: (dx / dt) * 1000, vy: (dy / dt) * 1000 };
    } else if (this.pointers.size === 2 && this.twoStart) {
      const [a, b] = [...this.pointers.values()];
      const dist = Math.hypot(b.x - a.x, b.y - a.y);
      const angle = Math.atan2(b.y - a.y, b.x - a.x);
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      if (this.twoStart.dist > 10) this.rig.zoomBy(dist / this.twoStart.dist);
      let da = angle - this.twoStart.angle;
      if (da > Math.PI) da -= Math.PI * 2;
      if (da < -Math.PI) da += Math.PI * 2;
      this.rig.rotateBy(-da);
      this.rig.pan(mx - this.twoStart.mx, my - this.twoStart.my, this.height);
      this.twoStart = { dist, angle, mx, my };
    }
  };

  private up = (e: PointerEvent) => {
    const p = this.pointers.get(e.pointerId);
    this.pointers.delete(e.pointerId);
    if (!p) return;
    const wasRotating = this.rotating;
    if (this.pointers.size === 0) {
      this.rig.holding = false;
      this.rotating = false;
      const moved = Math.hypot(p.x - p.startX, p.y - p.startY);
      const quick = performance.now() - p.startT < TAP_TIME;
      if (!this.multiTouchUsed && !wasRotating && moved < TAP_MOVE && quick) {
        this.secretCorner(p.x, p.y);
        this.h.onTap(p.x, p.y);
      } else if (!this.multiTouchUsed && performance.now() - this.lastMove.t < 80) {
        this.rig.fling(this.lastMove.vx, this.lastMove.vy);
      }
      this.rig.snapYaw();
      this.multiTouchUsed = false;
      this.twoStart = null;
    } else if (this.pointers.size === 1) {
      this.twoStart = null;
      this.rig.snapYaw();
      const [q] = [...this.pointers.values()];
      q.startX = q.x - 100; // a remaining finger is never a tap
    } else if (this.pointers.size === 2) {
      this.startTwo();
    }
  };

  private secretCorner(x: number, y: number): void {
    if (x > 70 || y > 70) {
      this.cornerTaps = [];
      return;
    }
    const now = performance.now();
    this.cornerTaps = this.cornerTaps.filter((t) => now - t < 2500);
    this.cornerTaps.push(now);
    if (this.cornerTaps.length >= 5) {
      this.cornerTaps = [];
      this.h.onSecret?.();
    }
  }

  private wheel = (e: WheelEvent) => {
    e.preventDefault();
    if (!this.enabled) return;
    if (e.ctrlKey) this.rig.zoomBy(Math.exp(-e.deltaY * 0.01));
    else this.rig.zoomBy(Math.exp(-e.deltaY * 0.0015));
  };

  private key = (e: KeyboardEvent) => {
    if (!this.enabled || e.target instanceof HTMLInputElement) return;
    const step = 40;
    switch (e.key) {
      case 'ArrowLeft':
      case 'a':
        this.rig.pan(step, 0, this.height);
        break;
      case 'ArrowRight':
      case 'd':
        this.rig.pan(-step, 0, this.height);
        break;
      case 'ArrowUp':
      case 'w':
        this.rig.pan(0, step, this.height);
        break;
      case 'ArrowDown':
      case 's':
        this.rig.pan(0, -step, this.height);
        break;
      case '+':
      case '=':
        this.rig.zoomBy(1.15);
        break;
      case '-':
        this.rig.zoomBy(1 / 1.15);
        break;
      case 'q':
        this.rig.rotateBy(Math.PI / 2);
        this.rig.snapYaw();
        break;
      case 'e':
        this.rig.rotateBy(-Math.PI / 2);
        this.rig.snapYaw();
        break;
    }
  };
}
