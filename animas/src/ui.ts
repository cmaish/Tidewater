import type { Diorama } from './diorama';
import type { SceneInfo } from './scene';

const ICONS = {
  orbit: '<svg viewBox="0 0 24 24"><ellipse cx="12" cy="12" rx="9" ry="4"/><path d="M17.5 8.6 20 8l-.4 2.6"/><circle cx="12" cy="12" r="1.6"/></svg>',
  lens: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3.2"/><path d="M12 3.5v5.3M20.2 9.5l-5 1.6M17.3 19l-3.1-4.3M6.7 19l3.1-4.3M3.8 9.5l5 1.6"/></svg>',
  full: '<svg viewBox="0 0 24 24"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',
  scenes: '<svg viewBox="0 0 24 24"><rect x="3.5" y="3.5" width="7" height="7" rx="1.2"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.2"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.2"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.2"/></svg>',
  prev: '<svg viewBox="0 0 24 24"><path d="M14.5 5 8 12l6.5 7"/></svg>',
  next: '<svg viewBox="0 0 24 24"><path d="M9.5 5 16 12l-6.5 7"/></svg>',
};

/** Lens settings the lens button cycles through: deep miniature, gentle, and pin-sharp. */
const APERTURES = [
  { a: 0.075, label: 'Tilt-shift: strong' },
  { a: 0.04, label: 'Tilt-shift: gentle' },
  { a: 0, label: 'Tilt-shift: off' },
];

export interface UI {
  /** Cover the view while a scene builds. */
  veil(text: string): void;
  /** A scene is ready: name it and lift the veil. */
  show(info: SceneInfo): void;
  fail(e: unknown): void;
  /** A problem that doesn't stop the scene (a shader this GPU rejects, an error in an animation): tell the viewer. */
  note(text: string): void;
}

export function buildUI(d: Diorama, ui: HTMLDivElement): UI {
  const title = document.createElement('div');
  title.className = 'title';
  title.innerHTML = '<h1></h1><p></p>';
  ui.appendChild(title);
  const h1 = title.querySelector('h1')!;
  const sub = title.querySelector('p')!;

  const veilEl = document.createElement('div');
  veilEl.className = 'veil';
  veilEl.innerHTML = '<span></span>';
  ui.appendChild(veilEl);
  const veilText = veilEl.querySelector('span')!;

  const coarse = matchMedia('(pointer: coarse)').matches;
  const hint = document.createElement('div');
  hint.className = 'hint';
  hint.textContent = coarse ? 'Drag to turn the model · pinch to zoom · tap to focus' : 'Drag to turn the model · scroll to zoom · click to focus · ← → for other scenes';
  let hintGone = false;
  const dropHint = () => {
    if (hintGone) return;
    hintGone = true;
    hint.style.opacity = '0';
    setTimeout(() => hint.remove(), 1200);
  };

  const go = (step: number) => {
    const listed = d.app.scenes.filter((s) => !s.hidden);
    const i = listed.findIndex((s) => s.id === d.current?.id);
    const next = listed[(i + step + listed.length) % listed.length];
    location.hash = next.id;
  };

  // The scene strip: previous and next beside the title, and a list of all six.
  const nav = document.createElement('div');
  nav.className = 'nav';
  const navButton = (icon: string, label: string, onClick: () => void) => {
    const b = document.createElement('button');
    b.innerHTML = icon;
    b.title = label;
    b.setAttribute('aria-label', label);
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      onClick();
    });
    nav.appendChild(b);
    return b;
  };
  navButton(ICONS.prev, 'Previous scene', () => go(-1));
  const listButton = navButton(ICONS.scenes, 'All scenes', () => toggleList());
  navButton(ICONS.next, 'Next scene', () => go(1));
  title.appendChild(nav);

  const list = document.createElement('nav');
  list.className = 'scenes';
  list.setAttribute('aria-label', 'Scenes');
  list.hidden = true;
  list.innerHTML = d.app.scenes.filter((s) => !s.hidden).map((s, i) => `<a href="#${s.id}" data-id="${s.id}"><b>${i + 1}</b><span><strong>${s.title}</strong><em>${s.subtitle}</em></span></a>`).join('');
  ui.appendChild(list);
  const toggleList = (open = list.hidden) => {
    list.hidden = !open;
    listButton.setAttribute('aria-expanded', String(open));
  };
  list.addEventListener('click', () => toggleList(false));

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
    toggleList(false);
    title.style.opacity = '0.5';
  });
  canvas.addEventListener('pointerup', (e) => {
    title.style.opacity = '';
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
    if (e.key === 'ArrowRight') go(1);
    if (e.key === 'ArrowLeft') go(-1);
    if (e.key === 'Escape') toggleList(false);
  });

  let first = true;
  return {
    veil(text) {
      veilText.textContent = text;
      veilEl.style.transition = first ? 'none' : 'opacity 0.5s ease';
      veilEl.style.opacity = '1';
      veilEl.style.pointerEvents = 'auto';
    },
    show(info) {
      h1.textContent = info.title;
      sub.textContent = info.subtitle;
      document.title = `${info.title} · ${d.app.name}`;
      for (const a of list.querySelectorAll('a')) a.setAttribute('aria-current', String(a.dataset.id === info.id));
      requestAnimationFrame(() => {
        veilEl.style.transition = 'opacity 1.6s ease';
        veilEl.style.opacity = '0';
        veilEl.style.pointerEvents = 'none';
      });
      if (first) {
        first = false;
        ui.appendChild(hint);
        setTimeout(dropHint, 9000);
      }
    },
    fail(e) {
      veilText.textContent = `This scene could not be built: ${e instanceof Error ? e.message : String(e)}`;
    },
    note(text) {
      let el = ui.querySelector<HTMLDivElement>('.note');
      if (!el) {
        el = document.createElement('div');
        el.className = 'note';
        el.setAttribute('role', 'status');
        el.title = 'Dismiss';
        el.addEventListener('click', () => el!.remove());
        ui.appendChild(el);
      }
      if (el.childElementCount >= 3) return;
      const line = document.createElement('p');
      line.textContent = text.length > 300 ? text.slice(0, 300) + '…' : text;
      el.appendChild(line);
    },
  };
}
