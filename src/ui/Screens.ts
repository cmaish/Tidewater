import type { Letter } from '../story/letters';
import type { Settings } from '../game/Progress';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent?: HTMLElement, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  parent?.appendChild(e);
  return e;
}

/** Fade an overlay in or out; resolves when the transition is done. */
function fade(e: HTMLElement, on: boolean): Promise<void> {
  return new Promise((resolve) => {
    if (on) {
      e.hidden = false;
      requestAnimationFrame(() => requestAnimationFrame(() => e.classList.add('show')));
      window.setTimeout(resolve, 900);
    } else {
      e.classList.remove('show');
      window.setTimeout(() => {
        e.hidden = true;
        resolve();
      }, 900);
    }
  });
}

/** The title card over the slowly turning diorama. */
export class TitleScreen {
  readonly root: HTMLDivElement;
  private begin: HTMLButtonElement;
  private fresh: HTMLButtonElement;

  constructor(parent: HTMLElement, opts: { hasProgress: boolean; finished: boolean; onBegin: (fresh: boolean) => void }) {
    this.root = el('div', 'screen title-screen', parent);
    this.root.hidden = true;
    const card = el('div', 'title-card', this.root);
    el('div', 'title-kicker', card, 'Saltmere, after the flood');
    el('h1', 'title-name', card, 'Tidewater');
    el('p', 'title-line', card, 'A quiet puzzle about letting the sea back out of a small town, one gate at a time.');
    const buttons = el('div', 'title-buttons', this.root);
    this.begin = el('button', 'btn btn-main', buttons, opts.finished ? 'Return to the harbour' : opts.hasProgress ? 'Continue' : 'Begin');
    this.fresh = el('button', 'btn btn-quiet', buttons, 'Start over');
    this.fresh.hidden = !opts.hasProgress;
    this.begin.addEventListener('click', () => opts.onBegin(false));
    this.fresh.addEventListener('click', () => {
      if (this.fresh.dataset.armed) opts.onBegin(true);
      else {
        this.fresh.dataset.armed = '1';
        this.fresh.textContent = 'Tap again to start over';
      }
    });
    el('div', 'title-foot', this.root, 'Best with sound · no timers, no scores');
  }

  show(): Promise<void> {
    return fade(this.root, true);
  }

  hide(): Promise<void> {
    return fade(this.root, false);
  }
}

/** Settings and a way to start the district again. */
export class Menu {
  readonly root: HTMLDivElement;

  constructor(parent: HTMLElement, settings: Settings, h: { onChange: (s: Settings) => void; onRestart: () => void; onClose?: () => void }) {
    this.root = el('div', 'screen menu-screen', parent);
    this.root.hidden = true;
    const card = el('div', 'menu-card', this.root);
    el('h2', 'menu-title', card, 'Tidewater');
    const toggle = (label: string, key: keyof Settings) => {
      const row = el('label', 'menu-row', card);
      el('span', '', row, label);
      const input = el('input', '', row);
      input.type = 'checkbox';
      input.checked = settings[key];
      input.addEventListener('change', () => {
        settings[key] = input.checked;
        h.onChange(settings);
      });
    };
    toggle('Sound', 'sound');
    toggle('Music', 'music');
    toggle('Vibration', 'haptics');
    const restart = el('button', 'btn btn-quiet menu-restart', card, 'Start Harbour Steps again');
    restart.addEventListener('click', () => {
      if (restart.dataset.armed) h.onRestart();
      else {
        restart.dataset.armed = '1';
        restart.textContent = 'Tap again: the water comes back';
      }
    });
    el('p', 'menu-note', card, 'To keep Tidewater, add it to your home screen. It plays offline.');
    const close = el('button', 'btn btn-main', card, 'Back to the harbour');
    close.addEventListener('click', () => {
      this.hide();
      h.onClose?.();
    });
    this.root.addEventListener('click', (e) => {
      if (e.target === this.root) this.hide();
    });
  }

  show(): void {
    void fade(this.root, true);
  }

  hide(): void {
    void fade(this.root, false);
  }
}

/** A letter on paper, in the writer's hand. */
export class LetterView {
  readonly root: HTMLDivElement;
  private paper: HTMLDivElement;
  private found: HTMLDivElement;
  private resolve: (() => void) | null = null;

  constructor(parent: HTMLElement) {
    this.root = el('div', 'screen letter-screen', parent);
    this.root.hidden = true;
    this.found = el('div', 'letter-found', this.root);
    this.paper = el('div', 'letter-paper', this.root);
    const fold = el('button', 'btn btn-quiet letter-fold', this.root, 'Fold it away');
    fold.addEventListener('click', () => this.close());
  }

  open(letter: Letter): Promise<void> {
    this.found.textContent = letter.found;
    this.paper.innerHTML = '';
    letter.lines.forEach((line, i) => {
      const p = el('p', 'letter-line', this.paper, line);
      p.style.transitionDelay = `${0.6 + i * 0.9}s`;
    });
    const sig = el('p', 'letter-sig', this.paper, letter.signature);
    sig.style.transitionDelay = `${0.6 + letter.lines.length * 0.9}s`;
    void fade(this.root, true);
    return new Promise((r) => (this.resolve = r));
  }

  close(): void {
    void fade(this.root, false).then(() => {
      this.resolve?.();
      this.resolve = null;
    });
  }
}

/** The soft ending for this milestone. */
export class EndCard {
  readonly root: HTMLDivElement;

  constructor(parent: HTMLElement, onStay: () => void) {
    this.root = el('div', 'screen end-screen', parent);
    this.root.hidden = true;
    const card = el('div', 'end-card', this.root);
    el('div', 'end-kicker', card, 'Harbour Steps is home again');
    el('h2', 'end-title', card, 'To be continued');
    el('p', 'end-line', card, 'Up the valley, Mill Row is still under water.');
    const stay = el('button', 'btn btn-main', card, 'Stay a while');
    stay.addEventListener('click', () => {
      void fade(this.root, false);
      onStay();
    });
  }

  show(): void {
    void fade(this.root, true);
  }
}
