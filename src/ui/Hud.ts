const ICON_REWIND = `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M14 17c3-4.5 7.6-7 12.6-7C34.6 10 41 16.4 41 24.4S34.6 38.8 26.6 38.8c-5.4 0-10-2.9-12.5-7.3" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/><path d="M8.5 9.5l3.8 10.6 10.4-4.2" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const ICON_HINT = `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 7c.9 6.6 3 9.9 9.6 11.2C27 19.4 24.9 22.7 24 29.4c-.9-6.7-3-10-9.6-11.2C21 16.9 23.1 13.6 24 7z" fill="currentColor"/><path d="M35 27c.5 3.4 1.6 5 5 5.7-3.4.6-4.5 2.3-5 5.7-.5-3.4-1.6-5.1-5-5.7 3.4-.7 4.5-2.3 5-5.7z" fill="currentColor" opacity=".75"/><path d="M14 30c.4 2.6 1.2 3.9 3.8 4.4-2.6.5-3.4 1.8-3.8 4.4-.4-2.6-1.2-3.9-3.8-4.4 2.6-.5 3.4-1.8 3.8-4.4z" fill="currentColor" opacity=".55"/></svg>`;
const ICON_MENU = `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M13 17h22M13 24h22M13 31h22" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>`;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent?: HTMLElement, html?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.className = cls;
  if (html !== undefined) e.innerHTML = html;
  parent?.appendChild(e);
  return e;
}

export interface HudHandlers {
  onRewind: () => void;
  onHint: () => void;
  onMenu: () => void;
}

/**
 * The quiet layer over the diorama: where you are, what this beat is about, and two big buttons (rewind, hint).
 * Nothing counts or times you.
 */
export class Hud {
  readonly root: HTMLDivElement;
  private place: HTMLDivElement;
  private district: HTMLDivElement;
  private beatName: HTMLDivElement;
  private caption: HTMLDivElement;
  private dots: HTMLDivElement;
  private rewindBtn: HTMLButtonElement;
  private hintBtn: HTMLButtonElement;
  private toastEl: HTMLDivElement;
  private toastTimer = 0;
  private captionTimer = 0;

  constructor(parent: HTMLElement, h: HudHandlers) {
    this.root = el('div', 'hud', parent);
    this.place = el('div', 'hud-place', this.root);
    this.district = el('div', 'hud-district', this.place);
    this.beatName = el('div', 'hud-beat', this.place);
    this.caption = el('div', 'hud-caption', this.place);
    this.dots = el('div', 'hud-dots', this.place);
    const menu = el('button', 'hud-menu glass', this.root, ICON_MENU);
    menu.setAttribute('aria-label', 'Menu');
    menu.addEventListener('click', h.onMenu);
    const bar = el('div', 'hud-bar', this.root);
    this.rewindBtn = el('button', 'hud-btn hud-rewind glass', bar, ICON_REWIND + '<span>Rewind</span>');
    this.rewindBtn.setAttribute('aria-label', 'Rewind one move');
    this.hintBtn = el('button', 'hud-btn hud-hint glass', bar, ICON_HINT + '<span>Hint</span>');
    this.hintBtn.setAttribute('aria-label', 'Show a hint');
    this.rewindBtn.addEventListener('click', () => {
      this.press(this.rewindBtn);
      h.onRewind();
    });
    this.hintBtn.addEventListener('click', () => {
      this.press(this.hintBtn);
      h.onHint();
    });
    this.toastEl = el('div', 'hud-toast glass', this.root);
  }

  private press(b: HTMLElement): void {
    b.classList.remove('pressed');
    void b.offsetWidth;
    b.classList.add('pressed');
  }

  setDistrict(name: string): void {
    this.district.textContent = name;
  }

  /** Show the beat's name and its one-line idea; the caption fades after a while so the diorama has the screen. */
  setBeat(name: string, caption: string, index: number, count: number, banked: number): void {
    this.beatName.textContent = name;
    this.caption.textContent = caption;
    this.caption.classList.add('show');
    window.clearTimeout(this.captionTimer);
    this.captionTimer = window.setTimeout(() => this.caption.classList.remove('show'), 9000);
    this.dots.innerHTML = '';
    for (let i = 0; i < count; i++) el('span', i < banked ? 'done' : i === index ? 'now' : '', this.dots);
  }

  /** Bring the caption back (e.g. after a hint). */
  showCaption(): void {
    this.caption.classList.add('show');
    window.clearTimeout(this.captionTimer);
    this.captionTimer = window.setTimeout(() => this.caption.classList.remove('show'), 7000);
  }

  setRewind(enabled: boolean): void {
    this.rewindBtn.disabled = !enabled;
  }

  setHint(enabled: boolean): void {
    this.hintBtn.disabled = !enabled;
  }

  /** Draw the eye to the rewind button (when the beat can't be finished from here). */
  nudgeRewind(on: boolean): void {
    this.rewindBtn.classList.toggle('nudge', on);
  }

  toast(text: string, seconds = 3.2): void {
    this.toastEl.textContent = text;
    this.toastEl.classList.add('show');
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toastEl.classList.remove('show'), seconds * 1000);
  }

  show(on: boolean): void {
    this.root.classList.toggle('hidden', !on);
  }
}
