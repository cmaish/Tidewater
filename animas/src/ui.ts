import type { Diorama } from './diorama';

const ICONS = {
  orbit: '<svg viewBox="0 0 24 24"><ellipse cx="12" cy="12" rx="9" ry="4"/><path d="M17.5 8.6 20 8l-.4 2.6"/><circle cx="12" cy="12" r="1.6"/></svg>',
  lens: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3.2"/><path d="M12 3.5v5.3M20.2 9.5l-5 1.6M17.3 19l-3.1-4.3M6.7 19l3.1-4.3M3.8 9.5l5 1.6"/></svg>',
  full: '<svg viewBox="0 0 24 24"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',
};

/** Lens settings the lens button cycles through: deep miniature, gentle, and pin-sharp. */
const APERTURES = [
  { a: 0.075, label: 'Tilt-shift: strong' },
  { a: 0.04, label: 'Tilt-shift: gentle' },
  { a: 0, label: 'Tilt-shift: off' },
];

export function buildUI(d: Diorama, ui: HTMLDivElement): void {
  const title = document.createElement('div');
  title.className = 'title';
  title.innerHTML = '<h1>Ánimas</h1><p>a tiny harbour on the Night of the Dead</p>';
  ui.appendChild(title);

  const coarse = matchMedia('(pointer: coarse)').matches;
  const hint = document.createElement('div');
  hint.className = 'hint';
  hint.textContent = coarse ? 'Drag to turn the model · pinch to zoom · tap to focus' : 'Drag to turn the model · scroll to zoom · click to focus';
  ui.appendChild(hint);
  let hintGone = false;
  const dropHint = () => {
    if (hintGone) return;
    hintGone = true;
    hint.style.opacity = '0';
    setTimeout(() => hint.remove(), 1200);
  };
  setTimeout(dropHint, 9000);

  const tools = document.createElement('div');
  tools.className = 'tools';
  const button = (icon: string, label: string, onClick: (b: HTMLButtonElement) => void, pressed?: boolean) => {
    const b = document.createElement('button');
    b.innerHTML = icon;
    b.title = label;
    b.setAttribute('aria-label', label);
    if (pressed !== undefined) b.setAttribute('aria-pressed', String(pressed));
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      onClick(b);
    });
    tools.appendChild(b);
    return b;
  };
  button(
    ICONS.orbit,
    'Slow orbit',
    (b) => {
      d.autoOrbit = !d.autoOrbit;
      d.controls.autoRotate = d.autoOrbit;
      b.setAttribute('aria-pressed', String(d.autoOrbit));
    },
    true,
  );
  let ap = 0;
  button(ICONS.lens, APERTURES[0].label, (b) => {
    ap = (ap + 1) % APERTURES.length;
    const a = APERTURES[ap];
    d.pipeline.look.aperture = a.a;
    d.pipeline.look.dof = a.a > 0;
    b.title = a.label;
    b.setAttribute('aria-label', a.label);
    toast(a.label);
  });
  if (document.fullscreenEnabled)
    button(ICONS.full, 'Full screen', () => {
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      else document.documentElement.requestFullscreen().catch(() => {});
    });
  ui.appendChild(tools);

  const toast = (text: string) => {
    hint.remove();
    hintGone = true;
    const t = document.createElement('div');
    t.className = 'hint';
    t.textContent = text;
    ui.appendChild(t);
    setTimeout(() => (t.style.opacity = '0'), 1400);
    setTimeout(() => t.remove(), 2600);
  };

  // Tap (or click) without dragging: focus the lens there. Double-tap: back to the middle of the model.
  const canvas = d.canvas;
  let down: { x: number; y: number; t: number } | null = null;
  let lastTap = 0;
  canvas.addEventListener('pointerdown', (e) => {
    down = { x: e.clientX, y: e.clientY, t: performance.now() };
    dropHint();
    title.style.opacity = '0.5';
  });
  canvas.addEventListener('pointerup', (e) => {
    if (!down) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    const quick = performance.now() - down.t < 400;
    down = null;
    if (moved > 6 || !quick) return;
    const now = performance.now();
    if (now - lastTap < 320) {
      d.focusPoint = null;
      ring(window.innerWidth / 2, window.innerHeight / 2);
      lastTap = 0;
      return;
    }
    lastTap = now;
    if (d.focusAt(e.clientX, e.clientY)) ring(e.clientX, e.clientY);
  });
  const ring = (x: number, y: number) => {
    const r = document.createElement('div');
    r.className = 'focus-ring';
    r.style.left = `${x}px`;
    r.style.top = `${y}px`;
    ui.appendChild(r);
    setTimeout(() => r.remove(), 1000);
  };
  window.addEventListener('keydown', (e) => {
    if (e.key === 'h') ui.style.opacity = ui.style.opacity === '0' ? '1' : '0';
  });
}
