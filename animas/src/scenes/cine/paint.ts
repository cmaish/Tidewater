import * as THREE from 'three';
import { rng } from '../../common';

/**
 * Everything painted for Cine Lucero. Pictures that glow (the marquee's letter boards, the posters, the café's
 * steamy windows, the apartments' blinds, the lobby seen through the doors) share one atlas, so they draw as one
 * mesh; each region is a rectangle in it, and geometry maps its UVs into a region with `uvRect`.
 */

export const SERIF = '"Cormorant Garamond", Georgia, serif';
export const SCRIPT = 'Caveat, "Brush Script MT", cursive';
const SANS = '"Arial Narrow", "Liberation Sans Narrow", "DejaVu Sans Condensed", Arial, "Liberation Sans", "DejaVu Sans", sans-serif';

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function tex(c: HTMLCanvasElement, repeat = false): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** A region of the atlas, in pixels: x, y, w, h. */
export type Rect = [number, number, number, number];
export const ATLAS = 2048;

export const R = {
  boardFront: [8, 8, 2032, 250] as Rect,
  boardWest: [8, 270, 620, 250] as Rect,
  boardEast: [640, 270, 620, 250] as Rect,
  taquilla: [1272, 270, 380, 96] as Rect,
  price: [1272, 376, 250, 144] as Rect,
  cafeName: [1664, 270, 376, 110] as Rect,
  paper: [1664, 392, 240, 128] as Rect,
  posters: [0, 1, 2, 3, 4, 5].map((i) => [8 + i * 262, 536, 254, 380] as Rect),
  lobby: [1584, 536, 456, 380] as Rect,
  cafeWin: [8, 928, 560, 360] as Rect,
  cafeWin2: [580, 928, 560, 360] as Rect,
  cafeDoor: [1152, 928, 190, 360] as Rect,
  flats: [0, 1, 2, 3, 4].map((i) => [1354 + i * 138, 928, 130, 220] as Rect),
  glassBlock: [1354, 1160, 60, 128] as Rect,
  starPanel: [1424, 1160, 128, 128] as Rect,
  vitrolite: [1564, 1160, 128, 128] as Rect,
  /** Magazine covers on the kiosk (lit by the scene, not glowing). */
  mags: [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [8 + i * 100, 1300, 92, 126] as Rect),
  kioskSign: [816, 1300, 440, 74] as Rect,
  phoneSign: [816, 1384, 300, 44] as Rect,
  plateAv: [1268, 1300, 340, 70] as Rect,
  plateCalle: [1268, 1380, 340, 70] as Rect,
  /** Paper bills pasted on the side street's wall. */
  bills: [0, 1, 2, 3].map((i) => [8 + i * 210, 1440, 200, 290] as Rect),
  kioskBack: [850, 1440, 300, 200] as Rect,
  clock: [1160, 1440, 96, 96] as Rect,
  cafeMenu: [1268, 1440, 200, 130] as Rect,
  doorGlass: [1480, 1440, 120, 160] as Rect,
  phoneDial: [1612, 1300, 64, 96] as Rect,
};

/** Map a geometry's own 0..1 UVs into an atlas rectangle (in place). */
export function uvRect(g: THREE.BufferGeometry, r: Rect, flipU = false): THREE.BufferGeometry {
  const uv = g.attributes.uv as THREE.BufferAttribute;
  const [x, y, w, h] = r;
  for (let i = 0; i < uv.count; i++) {
    const u = flipU ? 1 - uv.getX(i) : uv.getX(i);
    const v = uv.getY(i);
    uv.setXY(i, (x + u * w) / ATLAS, 1 - (y + (1 - v) * h) / ATLAS);
  }
  return g;
}

/** A plane w × h (facing +z, centred) whose UVs show an atlas region. */
export function atlasPlane(w: number, h: number, r: Rect, flipU = false): THREE.BufferGeometry {
  return uvRect(new THREE.PlaneGeometry(w, h), r, flipU);
}

// ---------------------------------------------------------------------------------------------------------------

function changeableLetters(g: CanvasRenderingContext2D, r: Rect, lines: string[], seed: number): void {
  const [x0, y0, w, h] = r;
  const rnd = rng(seed);
  // The milky backlit panel: brighter in the middle where the tubes are, a little cooler at the ends.
  const grd = g.createLinearGradient(x0, 0, x0 + w, 0);
  grd.addColorStop(0, '#d9d2c0');
  grd.addColorStop(0.5, '#fff8e6');
  grd.addColorStop(1, '#d6cfbd');
  g.fillStyle = grd;
  g.fillRect(x0, y0, w, h);
  // Tube banding behind the plastic.
  for (let i = 0; i < 4; i++) {
    g.fillStyle = 'rgba(255,250,235,0.35)';
    g.fillRect(x0, y0 + h * (0.12 + i * 0.25), w, h * 0.06);
  }
  // Letter rails.
  const rows = lines.length;
  const rowH = h / rows;
  g.fillStyle = 'rgba(70,64,56,0.55)';
  for (let i = 0; i <= rows; i++) g.fillRect(x0, y0 + i * rowH - 2, w, 4);
  // The letters: black plastic, each hung on the rails by hand, never quite level.
  for (let k = 0; k < rows; k++) {
    const text = lines[k];
    const size = rowH * 0.74;
    g.font = `700 ${size}px ${SANS}`;
    const adv = Math.min(size * 0.66, (w * 0.94) / Math.max(1, text.length));
    let x = x0 + w / 2 - (adv * text.length) / 2 + adv / 2;
    for (const ch of text) {
      if (ch !== ' ') {
        g.save();
        g.translate(x + (rnd() - 0.5) * 2, y0 + k * rowH + rowH * 0.53 + (rnd() - 0.5) * 3);
        g.rotate((rnd() - 0.5) * 0.05);
        g.scale(Math.min(1, (adv * 0.92) / g.measureText(ch).width), 1);
        g.fillStyle = rnd() < 0.05 ? '#7a1418' : '#141210';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(ch, 0, 0);
        g.restore();
      }
      x += adv;
    }
  }
  // Grime along the bottom edge and in the corners.
  const dirt = g.createLinearGradient(0, y0 + h * 0.75, 0, y0 + h);
  dirt.addColorStop(0, 'rgba(60,50,40,0)');
  dirt.addColorStop(1, 'rgba(60,50,40,0.35)');
  g.fillStyle = dirt;
  g.fillRect(x0, y0, w, h);
}

function giltText(g: CanvasRenderingContext2D, r: Rect, text: string, font: string, bg: string): void {
  const [x0, y0, w, h] = r;
  g.fillStyle = bg;
  g.fillRect(x0, y0, w, h);
  g.strokeStyle = '#b8913e';
  g.lineWidth = 3;
  g.strokeRect(x0 + 6, y0 + 6, w - 12, h - 12);
  const grd = g.createLinearGradient(0, y0 + h * 0.2, 0, y0 + h * 0.8);
  grd.addColorStop(0, '#fff0b8');
  grd.addColorStop(0.5, '#d8a640');
  grd.addColorStop(1, '#8a5a1c');
  g.fillStyle = grd;
  g.font = font;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, x0 + w / 2, y0 + h / 2 + 2);
}

interface PosterSpec {
  title: string;
  sub: string;
  bg: [string, string];
  ink: string;
  accent: string;
  motif: 'moon' | 'lighthouse' | 'heart' | 'fog' | 'train' | 'profiles';
}

const POSTERS: PosterSpec[] = [
  { title: 'NOCHE DE ÁNIMAS', sub: 'un amor que vuelve cada año', bg: ['#1a1640', '#06051a'], ink: '#f3e2b8', accent: '#ff9d2a', motif: 'moon' },
  { title: 'LA ÚLTIMA OLA', sub: 'el puerto nunca olvida', bg: ['#0c3a40', '#020c10'], ink: '#d8f0ea', accent: '#ffe38a', motif: 'lighthouse' },
  { title: 'CORAZÓN DE CEMPASÚCHIL', sub: 'drama · canciones · flores', bg: ['#7a0e1e', '#2a0408'], ink: '#ffe6c8', accent: '#ffa21c', motif: 'heart' },
  { title: 'NIEBLA SOBRE EL MUELLE', sub: 'nadie vio nada', bg: ['#4a5462', '#14181e'], ink: '#eef0f2', accent: '#c8d2dc', motif: 'fog' },
  { title: 'EL TREN DE LAS DOCE', sub: 'no pierdas el último', bg: ['#1c1c1c', '#000000'], ink: '#f0d27a', accent: '#fff4c8', motif: 'train' },
  { title: 'AMOR DE CALAVERA', sub: 'hasta los huesos', bg: ['#c8942a', '#5a3a0a'], ink: '#1a0e04', accent: '#fff2c8', motif: 'profiles' },
];

function skull(g: CanvasRenderingContext2D, x: number, y: number, s: number, bone: string, ink: string, facing = 0): void {
  g.fillStyle = bone;
  g.beginPath();
  g.ellipse(x, y, s * 0.5, s * 0.56, 0, 0, Math.PI * 2);
  g.fill();
  g.fillRect(x - s * 0.3 + facing * s * 0.08, y + s * 0.3, s * 0.6, s * 0.32);
  g.fillStyle = ink;
  g.beginPath();
  g.ellipse(x - s * 0.19 + facing * s * 0.1, y + s * 0.02, s * 0.14, s * 0.16, 0, 0, Math.PI * 2);
  g.ellipse(x + s * 0.19 + facing * s * 0.1, y + s * 0.02, s * 0.14, s * 0.16, 0, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.moveTo(x + facing * s * 0.1, y + s * 0.18);
  g.lineTo(x - s * 0.06 + facing * s * 0.1, y + s * 0.3);
  g.lineTo(x + s * 0.06 + facing * s * 0.1, y + s * 0.3);
  g.fill();
  for (let i = -2; i <= 2; i++) g.fillRect(x + i * s * 0.1 - s * 0.02 + facing * s * 0.08, y + s * 0.42, s * 0.04, s * 0.16);
}

function poster(g: CanvasRenderingContext2D, r: Rect, p: PosterSpec, seed: number): void {
  const [x0, y0, W, H] = r;
  const rnd = rng(seed);
  g.save();
  g.beginPath();
  g.rect(x0, y0, W, H);
  g.clip();
  const bg = g.createLinearGradient(0, y0, 0, y0 + H);
  bg.addColorStop(0, p.bg[0]);
  bg.addColorStop(1, p.bg[1]);
  g.fillStyle = bg;
  g.fillRect(x0, y0, W, H);
  const cx = x0 + W / 2;
  const art = y0 + H * 0.36;
  // Sunburst rays behind every motif: the deco signature.
  g.globalAlpha = 0.16;
  g.fillStyle = p.accent;
  for (let i = 0; i < 18; i++) {
    const a0 = (i / 18) * Math.PI * 2;
    g.beginPath();
    g.moveTo(cx, art);
    g.lineTo(cx + Math.cos(a0) * W, art + Math.sin(a0) * W);
    g.lineTo(cx + Math.cos(a0 + 0.12) * W, art + Math.sin(a0 + 0.12) * W);
    g.fill();
  }
  g.globalAlpha = 1;
  switch (p.motif) {
    case 'moon': {
      g.fillStyle = p.accent;
      g.beginPath();
      g.arc(cx, art - 10, 62, 0, Math.PI * 2);
      g.fill();
      for (let i = 0; i < 40; i++) {
        g.fillStyle = `rgba(255,240,200,${0.3 + rnd() * 0.6})`;
        g.fillRect(x0 + rnd() * W, y0 + rnd() * H * 0.5, 2, 2);
      }
      // Two dancers in silhouette against the moon.
      g.fillStyle = p.bg[1];
      for (const s of [-1, 1]) {
        const bx = cx + s * 22;
        g.beginPath();
        g.arc(bx, art - 40, 11, 0, Math.PI * 2);
        g.fill();
        g.fillRect(bx - 6, art - 30, 12, 46);
        g.save();
        g.translate(bx, art - 22);
        g.rotate(s * -0.9);
        g.fillRect(-3, 0, 6, 36);
        g.restore();
        g.beginPath();
        g.moveTo(bx - 4, art + 14);
        g.lineTo(bx - 14 * s, art + 56);
        g.lineTo(bx + 4, art + 56);
        g.fill();
      }
      break;
    }
    case 'lighthouse': {
      g.fillStyle = 'rgba(255,240,180,0.35)';
      g.beginPath();
      g.moveTo(cx - 6, art - 40);
      g.lineTo(x0 - 20, art - 110);
      g.lineTo(x0 - 20, art - 40);
      g.fill();
      g.fillStyle = p.ink;
      g.beginPath();
      g.moveTo(cx - 16, art + 70);
      g.lineTo(cx - 9, art - 34);
      g.lineTo(cx + 9, art - 34);
      g.lineTo(cx + 16, art + 70);
      g.fill();
      g.fillStyle = p.accent;
      g.fillRect(cx - 8, art - 50, 16, 14);
      g.fillStyle = p.ink;
      for (let i = 0; i < 4; i++) {
        g.beginPath();
        for (let x = 0; x <= W; x += 8) g.lineTo(x0 + x, art + 74 + i * 12 + Math.sin(x * 0.08 + i) * 4);
        g.lineTo(x0 + W, art + 140);
        g.lineTo(x0, art + 140);
        g.globalAlpha = 0.25 + i * 0.15;
        g.fill();
      }
      g.globalAlpha = 1;
      break;
    }
    case 'heart': {
      for (let i = 0; i < 320; i++) {
        const t = rnd() * Math.PI * 2;
        const k = Math.sqrt(rnd());
        const hx = 16 * Math.pow(Math.sin(t), 3);
        const hy = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
        g.fillStyle = rnd() < 0.5 ? p.accent : '#ffc94a';
        g.beginPath();
        g.ellipse(cx + hx * 4.2 * k, art + hy * 4.2 * k, 5, 3, rnd() * 3, 0, Math.PI * 2);
        g.fill();
      }
      skull(g, cx, art - 4, 44, '#fff3dc', p.bg[1]);
      break;
    }
    case 'fog': {
      g.fillStyle = '#0a0c10';
      g.beginPath();
      g.ellipse(cx, art - 10, 60, 14, 0, 0, Math.PI * 2);
      g.fill();
      g.fillRect(cx - 34, art - 60, 68, 50);
      g.fillStyle = p.accent;
      g.fillRect(cx - 34, art - 24, 68, 8);
      for (let i = 0; i < 6; i++) {
        g.fillStyle = `rgba(220,228,236,${0.12 + i * 0.04})`;
        g.fillRect(x0, art + 8 + i * 16 + rnd() * 6, W, 10 + rnd() * 6);
      }
      break;
    }
    case 'train': {
      g.strokeStyle = p.ink;
      g.lineWidth = 3;
      for (const s of [-1, 1]) {
        g.beginPath();
        g.moveTo(cx + s * 6, art + 10);
        g.lineTo(cx + s * 110, y0 + H * 0.62);
        g.stroke();
      }
      for (let i = 0; i < 8; i++) {
        const y = art + 14 + i * i * 2.2;
        const half = 8 + i * i * 1.6;
        g.fillRect(cx - half, y, half * 2, 2 + i * 0.4);
      }
      const glow = g.createRadialGradient(cx, art, 2, cx, art, 70);
      glow.addColorStop(0, '#fffbe8');
      glow.addColorStop(0.2, p.accent);
      glow.addColorStop(1, 'rgba(255,220,120,0)');
      g.fillStyle = glow;
      g.beginPath();
      g.arc(cx, art, 70, 0, Math.PI * 2);
      g.fill();
      break;
    }
    case 'profiles': {
      skull(g, cx - 34, art, 64, p.accent, p.bg[0], 1);
      skull(g, cx + 34, art, 64, '#2a1a06', p.bg[0], -1);
      g.fillStyle = '#c8102e';
      g.beginPath();
      g.arc(cx, art - 56, 9, 0, Math.PI * 2);
      g.fill();
      break;
    }
  }
  // Title block.
  g.textAlign = 'center';
  g.fillStyle = p.ink;
  const words = p.title.split(' ');
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    if ((cur + ' ' + w).trim().length > 12 && cur) {
      lines.push(cur);
      cur = w;
    } else cur = (cur + ' ' + w).trim();
  }
  lines.push(cur);
  const size = lines.length > 2 ? 30 : 36;
  g.font = `600 ${size}px ${SERIF}`;
  lines.forEach((l, i) => {
    const m = g.measureText(l).width;
    g.save();
    g.translate(cx, y0 + H * 0.68 + i * (size * 0.95));
    g.scale(Math.min(1, (W - 28) / m), 1);
    g.fillText(l, 0, 0);
    g.restore();
  });
  g.font = `italic 500 17px ${SERIF}`;
  g.fillText(p.sub, cx, y0 + H - 46);
  g.fillRect(x0 + 40, y0 + H - 34, W - 80, 2);
  // Credits: too small to read, as on the real thing.
  g.globalAlpha = 0.6;
  for (let i = 0; i < 3; i++) g.fillRect(x0 + 30 + i * 6, y0 + H - 24 + i * 5, W - 60 - i * 12, 2);
  g.globalAlpha = 1;
  // Deco frame.
  g.strokeStyle = p.accent;
  g.lineWidth = 3;
  g.strokeRect(x0 + 8, y0 + 8, W - 16, H - 16);
  g.lineWidth = 1;
  g.strokeRect(x0 + 13, y0 + 13, W - 26, H - 26);
  // Damp: the paper buckles a little, the colours bleed at the bottom.
  const damp = g.createLinearGradient(0, y0 + H * 0.8, 0, y0 + H);
  damp.addColorStop(0, 'rgba(0,0,0,0)');
  damp.addColorStop(1, 'rgba(20,10,0,0.25)');
  g.fillStyle = damp;
  g.fillRect(x0, y0, W, H);
  g.restore();
}

function lobby(g: CanvasRenderingContext2D, r: Rect): void {
  const [x0, y0, W, H] = r;
  const wall = g.createLinearGradient(0, y0, 0, y0 + H);
  wall.addColorStop(0, '#5a1a10');
  wall.addColorStop(0.55, '#b0502a');
  wall.addColorStop(0.62, '#3a0a0c');
  wall.addColorStop(1, '#6a1016');
  g.fillStyle = wall;
  g.fillRect(x0, y0, W, H);
  // Fluted gold panels.
  for (let i = 0; i < 9; i++) {
    const x = x0 + 12 + i * (W - 24) / 9;
    const pg = g.createLinearGradient(x, 0, x + 30, 0);
    pg.addColorStop(0, 'rgba(255,200,110,0.05)');
    pg.addColorStop(0.5, 'rgba(255,210,130,0.35)');
    pg.addColorStop(1, 'rgba(255,200,110,0.05)');
    g.fillStyle = pg;
    g.fillRect(x, y0 + 30, 30, H * 0.52);
  }
  // A grand stair rising to the left, red carpet down its middle.
  for (let i = 0; i < 9; i++) {
    g.fillStyle = i % 2 ? '#2a0606' : '#3c0a0a';
    g.fillRect(x0 + 20 + i * 14, y0 + H * 0.62 - i * 16, 150 - i * 14, 16);
  }
  g.fillStyle = '#8a0c18';
  g.fillRect(x0, y0 + H * 0.66, W, H * 0.34);
  g.fillStyle = 'rgba(255,190,90,0.25)';
  g.fillRect(x0 + W * 0.35, y0 + H * 0.66, W * 0.3, H * 0.34);
  // The candy counter, glowing.
  const cc = g.createLinearGradient(0, y0 + H * 0.5, 0, y0 + H * 0.66);
  cc.addColorStop(0, '#ffe2a0');
  cc.addColorStop(1, '#c86a20');
  g.fillStyle = cc;
  g.fillRect(x0 + W * 0.6, y0 + H * 0.5, W * 0.34, H * 0.16);
  // Chandelier.
  const ch = g.createRadialGradient(x0 + W * 0.5, y0 + 50, 2, x0 + W * 0.5, y0 + 50, 90);
  ch.addColorStop(0, 'rgba(255,250,220,1)');
  ch.addColorStop(0.15, 'rgba(255,220,150,0.9)');
  ch.addColorStop(1, 'rgba(255,160,80,0)');
  g.fillStyle = ch;
  g.fillRect(x0, y0, W, H * 0.6);
}

function cafeWindow(g: CanvasRenderingContext2D, r: Rect, seed: number, name: boolean): void {
  const [x0, y0, W, H] = r;
  const rnd = rng(seed);
  const [sc, sg] = canvas(W, H);
  // The room: warm walls, a counter, a coffee urn, pendant globes, patrons.
  const wall = sg.createLinearGradient(0, 0, 0, H);
  wall.addColorStop(0, '#6a3010');
  wall.addColorStop(0.5, '#c87a38');
  wall.addColorStop(1, '#4a2008');
  sg.fillStyle = wall;
  sg.fillRect(0, 0, W, H);
  for (let i = 0; i < 4; i++) {
    sg.fillStyle = 'rgba(60,20,6,0.6)';
    sg.fillRect(0, H * 0.32 + i * 26, W, 4);
    for (let k = 0; k < 14; k++) {
      sg.fillStyle = rnd() < 0.5 ? '#f0e4cc' : '#8ac0b0';
      sg.fillRect(20 + rnd() * (W - 40), H * 0.32 + i * 26 - 12, 9, 12);
    }
  }
  sg.fillStyle = '#2a1206';
  sg.fillRect(0, H * 0.66, W, H * 0.34);
  sg.fillStyle = '#d89848';
  sg.fillRect(0, H * 0.66, W, 6);
  // Brass urn.
  const ux = W * (0.25 + rnd() * 0.5);
  const urn = sg.createLinearGradient(ux - 30, 0, ux + 30, 0);
  urn.addColorStop(0, '#5a3a10');
  urn.addColorStop(0.45, '#ffe2a0');
  urn.addColorStop(1, '#6a4410');
  sg.fillStyle = urn;
  sg.fillRect(ux - 30, H * 0.36, 60, H * 0.3);
  sg.beginPath();
  sg.ellipse(ux, H * 0.36, 30, 12, 0, Math.PI, 0);
  sg.fill();
  // Patrons at the counter: hats, skulls, shoulders.
  for (let i = 0; i < 3; i++) {
    const px = W * (0.12 + i * 0.32 + rnd() * 0.08);
    const py = H * 0.62;
    sg.fillStyle = '#1a0c06';
    sg.beginPath();
    sg.ellipse(px, py + 50, 44, 40, 0, Math.PI, 0);
    sg.fill();
    sg.fillStyle = '#efe2c8';
    sg.beginPath();
    sg.ellipse(px, py - 6, 20, 24, 0, 0, Math.PI * 2);
    sg.fill();
    sg.fillStyle = '#1a0c06';
    sg.beginPath();
    sg.ellipse(px - 7, py - 6, 6, 7, 0, 0, Math.PI * 2);
    sg.ellipse(px + 7, py - 6, 6, 7, 0, 0, Math.PI * 2);
    sg.fill();
    if (rnd() < 0.7) {
      sg.fillRect(px - 30, py - 26, 60, 6);
      sg.fillRect(px - 18, py - 46, 36, 22);
    }
  }
  // Pendant globes.
  for (let i = 0; i < 3; i++) {
    const gx = W * (0.18 + i * 0.32);
    sg.strokeStyle = '#2a1206';
    sg.beginPath();
    sg.moveTo(gx, 0);
    sg.lineTo(gx, 46);
    sg.stroke();
    const gl = sg.createRadialGradient(gx, 60, 2, gx, 60, 70);
    gl.addColorStop(0, '#fffbe8');
    gl.addColorStop(0.2, 'rgba(255,220,150,0.9)');
    gl.addColorStop(1, 'rgba(255,170,80,0)');
    sg.fillStyle = gl;
    sg.fillRect(gx - 70, 0, 140, 140);
  }
  // Seen through steamed glass: soft, with the condensation thick at the bottom.
  g.save();
  g.filter = 'blur(5px)';
  g.drawImage(sc, x0, y0);
  g.restore();
  const [fc, fg] = canvas(W, H);
  const fog = fg.createLinearGradient(0, 0, 0, H);
  fog.addColorStop(0, 'rgba(255,236,210,0.18)');
  fog.addColorStop(0.6, 'rgba(255,236,210,0.42)');
  fog.addColorStop(1, 'rgba(255,240,220,0.7)');
  fg.fillStyle = fog;
  fg.fillRect(0, 0, W, H);
  // Runs where drops have slid down and cleared the mist.
  fg.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 46; i++) {
    let x = rnd() * W;
    let y = rnd() * H * 0.6;
    const len = 40 + rnd() * 180;
    fg.lineWidth = 1.5 + rnd() * 2.5;
    fg.strokeStyle = 'rgba(0,0,0,0.85)';
    fg.beginPath();
    fg.moveTo(x, y);
    for (let s = 0; s < len; s += 6) {
      x += (rnd() - 0.5) * 2;
      y += 6;
      fg.lineTo(x, y);
    }
    fg.stroke();
    fg.beginPath();
    fg.arc(x, y, 2.5, 0, Math.PI * 2);
    fg.fill();
  }
  g.drawImage(fc, x0, y0);
  // Droplets beaded on the glass.
  for (let i = 0; i < 260; i++) {
    const x = x0 + rnd() * W;
    const y = y0 + rnd() * H;
    const s = 0.8 + rnd() * 2.2;
    g.fillStyle = `rgba(255,248,235,${0.25 + rnd() * 0.4})`;
    g.beginPath();
    g.arc(x, y, s, 0, Math.PI * 2);
    g.fill();
  }
  if (name) {
    // Gilt script on the glass, and a little neon in the corner.
    g.save();
    g.font = `700 76px ${SCRIPT}`;
    g.textAlign = 'center';
    const grd = g.createLinearGradient(0, y0 + 40, 0, y0 + 120);
    grd.addColorStop(0, '#fff4c0');
    grd.addColorStop(1, '#c08830');
    g.fillStyle = 'rgba(40,16,4,0.6)';
    g.fillText('Café La Gota', x0 + W / 2 + 3, y0 + 98);
    g.fillStyle = grd;
    g.fillText('Café La Gota', x0 + W / 2, y0 + 95);
    g.font = `600 22px ${SERIF}`;
    g.fillText('CAFÉ · PAN DULCE · CHOCOLATE', x0 + W / 2, y0 + 128);
    g.restore();
    g.save();
    g.font = `700 38px ${SCRIPT}`;
    g.shadowColor = '#ff5a8a';
    g.shadowBlur = 16;
    g.fillStyle = '#ffd8e6';
    g.fillText('abierto', x0 + W - 150, y0 + H - 40);
    g.restore();
  }
  // Mullion shadow.
  g.fillStyle = 'rgba(20,8,2,0.5)';
  g.fillRect(x0 + W / 2 - 3, y0, 6, H);
}

function flatWindow(g: CanvasRenderingContext2D, r: Rect, kind: number, seed: number): void {
  const [x0, y0, W, H] = r;
  const rnd = rng(seed);
  if (kind === 2 || kind === 3) {
    // Dark rooms: a deep blue-black, the faint shapes of curtains or blinds.
    g.fillStyle = '#06070a';
    g.fillRect(x0, y0, W, H);
    if (kind === 3) {
      for (let y = 0; y < H * 0.6; y += 8) {
        g.fillStyle = 'rgba(60,64,72,0.5)';
        g.fillRect(x0, y0 + y, W, 5);
      }
    } else {
      for (let x = 0; x < W; x += 12) {
        g.fillStyle = `rgba(40,30,34,${0.4 + rnd() * 0.3})`;
        g.fillRect(x0 + x, y0, 7, H);
      }
    }
    return;
  }
  const lit = g.createRadialGradient(x0 + W * 0.3, y0 + H * 0.4, 4, x0 + W * 0.5, y0 + H * 0.5, H * 0.75);
  if (kind === 4) {
    lit.addColorStop(0, '#d8ecff');
    lit.addColorStop(0.5, '#4a78b8');
    lit.addColorStop(1, '#0c1630');
  } else {
    lit.addColorStop(0, '#fff0c8');
    lit.addColorStop(0.45, '#e09048');
    lit.addColorStop(1, '#4a1c08');
  }
  g.fillStyle = lit;
  g.fillRect(x0, y0, W, H);
  if (kind === 0) {
    // Venetian blinds two-thirds down, slats tilted so the light comes through in bars.
    for (let y = 0; y < H * 0.68; y += 9) {
      g.fillStyle = 'rgba(240,215,170,0.92)';
      g.fillRect(x0, y0 + y, W, 6);
      g.fillStyle = 'rgba(120,70,30,0.8)';
      g.fillRect(x0, y0 + y + 6, W, 1);
    }
    g.fillStyle = 'rgba(90,50,20,0.9)';
    g.fillRect(x0 + W * 0.3, y0, 2, H * 0.68);
    g.fillRect(x0 + W * 0.7, y0, 2, H * 0.68);
  } else if (kind === 1) {
    // Sheer curtains, a plant on the sill, someone's shadow.
    for (let x = 0; x < W; x += 10) {
      g.fillStyle = `rgba(255,240,215,${0.15 + 0.12 * Math.sin(x * 0.4)})`;
      g.fillRect(x0 + x, y0, 6, H);
    }
    g.fillStyle = 'rgba(40,20,10,0.75)';
    g.beginPath();
    g.ellipse(x0 + W * 0.66, y0 + H * 0.42, 18, 22, 0, 0, Math.PI * 2);
    g.fill();
    g.fillRect(x0 + W * 0.66 - 26, y0 + H * 0.5, 52, H * 0.5);
    g.fillStyle = 'rgba(20,30,10,0.9)';
    for (let i = 0; i < 9; i++) {
      g.beginPath();
      g.ellipse(x0 + W * 0.22 + (rnd() - 0.5) * 30, y0 + H * 0.8 - rnd() * 40, 6, 14, rnd() * 3, 0, Math.PI * 2);
      g.fill();
    }
    g.fillRect(x0 + W * 0.12, y0 + H * 0.85, 30, H * 0.15);
  } else {
    // The television's glow on a dark room.
    g.fillStyle = 'rgba(5,10,20,0.4)';
    g.fillRect(x0, y0, W, H);
  }
  // Glazing bars.
  g.fillStyle = 'rgba(30,20,14,0.95)';
  g.fillRect(x0, y0 + H * 0.5 - 3, W, 6);
  g.fillRect(x0 + W / 2 - 3, y0, 6, H);
}

function glassBlock(g: CanvasRenderingContext2D, r: Rect): void {
  const [x0, y0, W, H] = r;
  g.fillStyle = '#3a2410';
  g.fillRect(x0, y0, W, H);
  const n = 4;
  const s = W / 2;
  for (let j = 0; j < H / s; j++)
    for (let i = 0; i < 2; i++) {
      const gx = x0 + i * s + 2;
      const gy = y0 + j * s + 2;
      const grd = g.createRadialGradient(gx + s * 0.4, gy + s * 0.4, 1, gx + s / 2, gy + s / 2, s * 0.7);
      grd.addColorStop(0, '#ffe8b8');
      grd.addColorStop(1, '#a86428');
      g.fillStyle = grd;
      g.fillRect(gx, gy, s - 4, s - 4);
    }
  void n;
}

function starPanel(g: CanvasRenderingContext2D, r: Rect): void {
  const [x0, y0, W, H] = r;
  g.fillStyle = '#0a0806';
  g.fillRect(x0, y0, W, H);
  const cx = x0 + W / 2;
  const cy = y0 + H / 2;
  g.fillStyle = '#ffe9b0';
  g.beginPath();
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 - Math.PI / 2;
    const rr = i % 2 ? W * 0.16 : i % 4 ? W * 0.34 : W * 0.46;
    g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
  }
  g.fill();
}

function vitrolite(g: CanvasRenderingContext2D, r: Rect): void {
  const [x0, y0, W, H] = r;
  g.fillStyle = '#050505';
  g.fillRect(x0, y0, W, H);
  g.strokeStyle = '#c8a050';
  g.lineWidth = 3;
  for (let i = 0; i < 4; i++) {
    g.beginPath();
    g.moveTo(x0, y0 + 20 + i * 8);
    g.lineTo(x0 + W, y0 + 20 + i * 8);
    g.stroke();
  }
}

function newspaper(g: CanvasRenderingContext2D, r: Rect): void {
  const [x0, y0, W, H] = r;
  g.fillStyle = '#e6dfcc';
  g.fillRect(x0, y0, W, H);
  g.fillStyle = '#16130e';
  g.font = `600 20px ${SERIF}`;
  g.textAlign = 'center';
  g.fillText('EL FAROL', x0 + W / 2, y0 + 22);
  g.fillRect(x0 + 8, y0 + 28, W - 16, 2);
  g.font = `800 26px ${SANS}`;
  g.fillText('¡LLUEVE SIN PARAR!', x0 + W / 2, y0 + 58);
  for (let c = 0; c < 4; c++)
    for (let l = 0; l < 7; l++) g.fillRect(x0 + 10 + c * ((W - 20) / 4), y0 + 72 + l * 7, (W - 20) / 4 - 8, 3);
}


// --- The front pavement's kiosk, the telephone box, enamel plates, bills on the side street. ---------------------

interface MagSpec {
  name: string;
  bg: string;
  ink: string;
  art: 'face' | 'star' | 'heart' | 'car' | 'flower' | 'mask' | 'stripes' | 'dancers';
}
const MAGS: MagSpec[] = [
  { name: 'LUNA LLENA', bg: '#1c2a6a', ink: '#ffe9a8', art: 'face' },
  { name: 'ESTRELLAS', bg: '#c8282e', ink: '#fff4e0', art: 'star' },
  { name: 'EL FAROL', bg: '#e8e0cc', ink: '#16130e', art: 'stripes' },
  { name: 'CORAZONES', bg: '#e86a8a', ink: '#2a0410', art: 'heart' },
  { name: 'MOTOR', bg: '#f0b028', ink: '#141210', art: 'car' },
  { name: 'JARDÍN', bg: '#2a7a4a', ink: '#f4f0d8', art: 'flower' },
  { name: 'LA RISA', bg: '#f4e040', ink: '#a01818', art: 'mask' },
  { name: 'BAILE', bg: '#4a1a5a', ink: '#ffd8f0', art: 'dancers' },
];

function magazine(g: CanvasRenderingContext2D, r: Rect, m: MagSpec, seed: number): void {
  const [x0, y0, W, H] = r;
  const rnd = rng(seed);
  g.save();
  g.beginPath();
  g.rect(x0, y0, W, H);
  g.clip();
  g.fillStyle = m.bg;
  g.fillRect(x0, y0, W, H);
  const cx = x0 + W / 2;
  const cy = y0 + H * 0.6;
  g.fillStyle = m.ink;
  switch (m.art) {
    case 'face':
      skull(g, cx, cy, 44, '#f2e8d0', '#1a1430');
      g.fillStyle = '#d84a6a';
      for (let i = 0; i < 5; i++) {
        g.beginPath();
        g.arc(cx - 24 + i * 12, cy - 26, 6, 0, Math.PI * 2);
        g.fill();
      }
      break;
    case 'star':
      g.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
        const rr = i % 2 ? 14 : 34;
        g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
      }
      g.fill();
      break;
    case 'stripes':
      g.font = `800 15px ${SANS}`;
      g.textAlign = 'center';
      g.fillText('¡SIGUE LA LLUVIA!', cx, y0 + 46);
      for (let c = 0; c < 3; c++) for (let l = 0; l < 8; l++) g.fillRect(x0 + 6 + c * 28, y0 + 56 + l * 8, 24, 3);
      break;
    case 'heart':
      g.beginPath();
      g.moveTo(cx, cy + 26);
      g.bezierCurveTo(cx - 44, cy - 4, cx - 20, cy - 36, cx, cy - 14);
      g.bezierCurveTo(cx + 20, cy - 36, cx + 44, cy - 4, cx, cy + 26);
      g.fill();
      break;
    case 'car':
      g.beginPath();
      g.ellipse(cx, cy, 38, 14, 0, Math.PI, 0);
      g.fill();
      g.fillRect(cx - 40, cy, 80, 10);
      g.fillStyle = m.bg;
      for (const s of [-1, 1]) {
        g.beginPath();
        g.arc(cx + s * 24, cy + 12, 8, 0, Math.PI * 2);
        g.fill();
      }
      break;
    case 'flower':
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        g.fillStyle = '#ff9a1c';
        g.beginPath();
        g.ellipse(cx + Math.cos(a) * 14, cy + Math.sin(a) * 14, 12, 6, a, 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = '#7a2a08';
      g.beginPath();
      g.arc(cx, cy, 8, 0, Math.PI * 2);
      g.fill();
      break;
    case 'mask':
      skull(g, cx, cy, 40, '#fff8e8', '#a01818', 0.4);
      break;
    case 'dancers':
      for (const s of [-1, 1]) {
        g.beginPath();
        g.arc(cx + s * 14, cy - 26, 8, 0, Math.PI * 2);
        g.fill();
        g.beginPath();
        g.moveTo(cx + s * 14, cy - 16);
        g.lineTo(cx + s * 30, cy + 30);
        g.lineTo(cx + s * 2, cy + 30);
        g.fill();
      }
      break;
  }
  // The masthead.
  g.fillStyle = m.ink;
  g.font = `800 ${m.name.length > 8 ? 15 : 19}px ${SANS}`;
  g.textAlign = 'center';
  g.textBaseline = 'top';
  g.fillText(m.name, cx, y0 + 5);
  g.fillRect(x0 + 6, y0 + 27, W - 12, 2);
  // Cover lines.
  for (let i = 0; i < 3; i++) {
    g.globalAlpha = 0.7;
    g.fillRect(x0 + 6, y0 + H - 22 + i * 6 - 10, 20 + rnd() * 40, 3);
  }
  g.globalAlpha = 1;
  g.restore();
}

function enamelPlate(g: CanvasRenderingContext2D, r: Rect, text: string): void {
  const [x0, y0, W, H] = r;
  g.fillStyle = '#123a7a';
  g.fillRect(x0, y0, W, H);
  g.strokeStyle = '#f2f0e8';
  g.lineWidth = 5;
  g.strokeRect(x0 + 6, y0 + 6, W - 12, H - 12);
  g.fillStyle = '#f2f0e8';
  g.font = `700 ${Math.round(H * 0.46)}px ${SANS}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, x0 + W / 2, y0 + H / 2 + 2);
  // Chips in the enamel, rust weeping from the screws.
  const rnd = rng(x0 + y0);
  for (let i = 0; i < 14; i++) {
    g.fillStyle = `rgba(30,26,20,${0.4 + rnd() * 0.5})`;
    g.beginPath();
    g.arc(x0 + rnd() * W, y0 + (rnd() < 0.5 ? rnd() * 10 : H - rnd() * 10), 1 + rnd() * 3, 0, Math.PI * 2);
    g.fill();
  }
  for (const sx of [x0 + 14, x0 + W - 14]) {
    g.fillStyle = '#5a5248';
    g.beginPath();
    g.arc(sx, y0 + H / 2, 4, 0, Math.PI * 2);
    g.fill();
    const run = g.createLinearGradient(0, y0 + H / 2, 0, y0 + H);
    run.addColorStop(0, 'rgba(120,60,20,0.7)');
    run.addColorStop(1, 'rgba(120,60,20,0)');
    g.fillStyle = run;
    g.fillRect(sx - 2, y0 + H / 2, 4, H / 2);
  }
}

interface BillSpec {
  lines: [string, number, string][];
  bg: string;
  art?: 'skull' | 'ring' | 'bottle' | 'fan';
}
const BILLS: BillSpec[] = [
  { bg: '#e8d8b0', lines: [['GRAN BAILE', 34, '#9a1a14'], ['DE ÁNIMAS', 30, '#9a1a14'], ['SALÓN AZUL', 18, '#1a2a5a'], ['SÁBADO · 9 P.M.', 16, '#1a1a1a']], art: 'fan' },
  { bg: '#f0e6c8', lines: [['ELIXIR DEL', 22, '#1a3a2a'], ['DR. MÁRMOL', 30, '#1a3a2a'], ['para huesos', 17, '#5a2a10'], ['cansados', 17, '#5a2a10']], art: 'bottle' },
  { bg: '#d8402a', lines: [['LUCHA', 40, '#f8e8b0'], ['ESTA NOCHE', 20, '#1a0a04'], ['ARENA DEL', 18, '#f8e8b0'], ['ESTE', 26, '#f8e8b0']], art: 'ring' },
  { bg: '#e4dcc4', lines: [['CIRCO', 38, '#1a1a6a'], ['HERMANOS', 22, '#a01818'], ['LUNA', 36, '#a01818'], ['¡ÚLTIMA SEMANA!', 14, '#1a1a1a']], art: 'skull' },
];

function bill(g: CanvasRenderingContext2D, r: Rect, b: BillSpec, seed: number): void {
  const [x0, y0, W, H] = r;
  const rnd = rng(seed);
  g.save();
  g.beginPath();
  g.rect(x0, y0, W, H);
  g.clip();
  g.fillStyle = b.bg;
  g.fillRect(x0, y0, W, H);
  g.strokeStyle = 'rgba(30,20,10,0.6)';
  g.lineWidth = 3;
  g.strokeRect(x0 + 8, y0 + 8, W - 16, H - 16);
  let y = y0 + 22;
  g.textAlign = 'center';
  g.textBaseline = 'top';
  for (const [text, size, col] of b.lines) {
    g.fillStyle = col;
    g.font = `800 ${size}px ${SANS}`;
    g.fillText(text, x0 + W / 2, y);
    y += size + 6;
  }
  const cx = x0 + W / 2;
  const cy = y + (y0 + H - y) / 2;
  g.fillStyle = '#1a1a1a';
  if (b.art === 'skull') skull(g, cx, cy - 6, 54, '#f4ecd8', '#1a1a1a');
  else if (b.art === 'ring') {
    g.strokeStyle = '#1a0a04';
    g.lineWidth = 3;
    for (let i = 0; i < 3; i++) g.strokeRect(cx - 50, cy - 20 + i * 12, 100, 1);
    skull(g, cx - 22, cy - 26, 26, '#f8e8b0', '#1a0a04');
    skull(g, cx + 22, cy - 26, 26, '#f8e8b0', '#1a0a04', -0.6);
  } else if (b.art === 'bottle') {
    g.fillStyle = '#2a5a3a';
    g.fillRect(cx - 16, cy - 20, 32, 48);
    g.fillRect(cx - 6, cy - 38, 12, 20);
    g.fillStyle = '#f0e6c8';
    g.fillRect(cx - 12, cy - 4, 24, 18);
  } else if (b.art === 'fan') {
    g.fillStyle = '#1a2a5a';
    for (let i = 0; i < 7; i++) {
      g.save();
      g.translate(cx, cy + 24);
      g.rotate(-1.0 + i * 0.33);
      g.fillRect(-4, -54, 8, 54);
      g.restore();
    }
  }
  // Paste wrinkles, rain runs, a torn corner, the layer underneath showing through.
  for (let i = 0; i < 6; i++) {
    g.fillStyle = 'rgba(255,255,255,0.12)';
    g.fillRect(x0, y0 + rnd() * H, W, 2);
  }
  for (let i = 0; i < 18; i++) {
    const x = x0 + rnd() * W;
    const top = y0 + rnd() * H * 0.5;
    const run = g.createLinearGradient(0, top, 0, y0 + H);
    run.addColorStop(0, 'rgba(60,40,20,0)');
    run.addColorStop(0.3, 'rgba(60,40,20,0.25)');
    run.addColorStop(1, 'rgba(60,40,20,0.05)');
    g.fillStyle = run;
    g.fillRect(x, top, 2 + rnd() * 4, H);
  }
  const corner = rnd() < 0.5;
  g.fillStyle = '#3a2a20';
  g.beginPath();
  if (corner) {
    g.moveTo(x0 + W, y0 + H);
    g.lineTo(x0 + W - 40 - rnd() * 30, y0 + H);
    g.lineTo(x0 + W - 10, y0 + H - 30);
    g.lineTo(x0 + W, y0 + H - 60 - rnd() * 30);
  } else {
    g.moveTo(x0, y0);
    g.lineTo(x0 + 50 + rnd() * 20, y0);
    g.lineTo(x0 + 18, y0 + 24);
    g.lineTo(x0, y0 + 46);
  }
  g.fill();
  const dirt = g.createLinearGradient(0, y0 + H * 0.6, 0, y0 + H);
  dirt.addColorStop(0, 'rgba(40,30,20,0)');
  dirt.addColorStop(1, 'rgba(40,30,20,0.45)');
  g.fillStyle = dirt;
  g.fillRect(x0, y0, W, H);
  g.restore();
}

function kioskBack(g: CanvasRenderingContext2D, r: Rect): void {
  const [x0, y0, W, H] = r;
  const rnd = rng(901);
  const wall = g.createRadialGradient(x0 + W / 2, y0 + 10, 4, x0 + W / 2, y0 + H / 2, W * 0.7);
  wall.addColorStop(0, '#ffe2a8');
  wall.addColorStop(0.5, '#b06a2a');
  wall.addColorStop(1, '#3a1a08');
  g.fillStyle = wall;
  g.fillRect(x0, y0, W, H);
  // Shelves of magazines and cigarettes, sweets in jars.
  for (let s = 0; s < 4; s++) {
    const sy = y0 + 30 + s * 44;
    g.fillStyle = '#2a1206';
    g.fillRect(x0, sy + 34, W, 5);
    let x = x0 + 4;
    while (x < x0 + W - 10) {
      const w = 8 + rnd() * 18;
      const h = 18 + rnd() * 16;
      const hue = [8, 30, 45, 200, 350, 120][Math.floor(rnd() * 6)] + rnd() * 20;
      g.fillStyle = `hsl(${hue},${22 + rnd() * 25}%,${28 + rnd() * 30}%)`;
      g.fillRect(x, sy + 34 - h, w - 2, h);
      x += w;
    }
  }
}

function clockFace(g: CanvasRenderingContext2D, r: Rect): void {
  const [x0, y0, W, H] = r;
  const cx = x0 + W / 2;
  const cy = y0 + H / 2;
  g.fillStyle = '#1a1410';
  g.fillRect(x0, y0, W, H);
  g.fillStyle = '#f4ecd8';
  g.beginPath();
  g.arc(cx, cy, W * 0.44, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#1a1410';
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    g.fillRect(cx + Math.cos(a) * W * 0.36 - 2, cy + Math.sin(a) * W * 0.36 - 2, 4, 4);
  }
  g.lineWidth = 4;
  g.strokeStyle = '#1a1410';
  g.beginPath();
  g.moveTo(cx, cy);
  g.lineTo(cx + W * 0.2, cy - W * 0.2);
  g.moveTo(cx, cy);
  g.lineTo(cx - W * 0.06, cy - W * 0.33);
  g.stroke();
}

function cafeMenu(g: CanvasRenderingContext2D, r: Rect): void {
  const [x0, y0, W, H] = r;
  g.fillStyle = '#141a14';
  g.fillRect(x0, y0, W, H);
  g.strokeStyle = '#8a6a30';
  g.lineWidth = 6;
  g.strokeRect(x0 + 3, y0 + 3, W - 6, H - 6);
  g.fillStyle = '#f0ece0';
  g.font = `700 22px ${SCRIPT}`;
  g.textAlign = 'center';
  g.fillText('Hoy', x0 + W / 2, y0 + 28);
  g.font = `600 13px ${SANS}`;
  g.textAlign = 'left';
  const items = ['café de olla  .20', 'chocolate  .25', 'pan de muerto  .15', 'tamal  .30', 'atole  .15'];
  items.forEach((t, i) => g.fillText(t, x0 + 14, y0 + 50 + i * 16));
}

function doorGlass(g: CanvasRenderingContext2D, r: Rect): void {
  const [x0, y0, W, H] = r;
  const lit = g.createLinearGradient(0, y0, 0, y0 + H);
  lit.addColorStop(0, '#ffd890');
  lit.addColorStop(1, '#a8601c');
  g.fillStyle = lit;
  g.fillRect(x0, y0, W, H);
  g.fillStyle = 'rgba(255,240,220,0.35)';
  g.fillRect(x0, y0, W, H);
  g.fillStyle = '#1a1006';
  g.fillRect(x0 + W / 2 - 3, y0, 6, H);
  g.fillRect(x0, y0 + H / 2 - 3, W, 6);
}

function phoneDial(g: CanvasRenderingContext2D, r: Rect): void {
  const [x0, y0, W, H] = r;
  g.fillStyle = '#101010';
  g.fillRect(x0, y0, W, H);
  g.fillStyle = '#d8d0c0';
  g.beginPath();
  g.arc(x0 + W / 2, y0 + H * 0.4, W * 0.32, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#101010';
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 1.6 + 0.6;
    g.beginPath();
    g.arc(x0 + W / 2 + Math.cos(a) * W * 0.22, y0 + H * 0.4 + Math.sin(a) * W * 0.22, 3, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = '#b89a50';
  g.fillRect(x0 + 10, y0 + H * 0.78, W - 20, 6);
}

/** The atlas of glowing pictures. */
export function glowAtlas(): THREE.CanvasTexture {
  const [c, g] = canvas(ATLAS, ATLAS);
  g.fillStyle = '#000';
  g.fillRect(0, 0, ATLAS, ATLAS);
  changeableLetters(g, R.boardFront, ['NOCHE DE ÁNIMAS', 'FUNCIÓN DE MEDIANOCHE · 11:45'], 11);
  changeableLetters(g, R.boardWest, ['ESTRENO', 'LA SOMBRA DEL FARO'], 12);
  changeableLetters(g, R.boardEast, ['HOY Y MAÑANA', 'AMOR DE CALAVERA'], 13);
  giltText(g, R.taquilla, 'TAQUILLA', `600 58px ${SERIF}`, '#080604');
  giltText(g, R.price, 'ENTRADA $1.50', `600 34px ${SERIF}`, '#080604');
  giltText(g, R.cafeName, 'CAFÉ LA GOTA', `600 52px ${SERIF}`, '#06100c');
  newspaper(g, R.paper);
  POSTERS.forEach((p, i) => poster(g, R.posters[i], p, 300 + i * 7));
  lobby(g, R.lobby);
  cafeWindow(g, R.cafeWin, 51, true);
  cafeWindow(g, R.cafeWin2, 52, false);
  cafeWindow(g, R.cafeDoor, 53, false);
  R.flats.forEach((r, i) => flatWindow(g, r, i, 70 + i));
  glassBlock(g, R.glassBlock);
  starPanel(g, R.starPanel);
  vitrolite(g, R.vitrolite);
  MAGS.forEach((m, i) => magazine(g, R.mags[i], m, 500 + i));
  giltText(g, R.kioskSign, 'PRENSA · REVISTAS', `700 40px ${SANS}`, '#0e2418');
  {
    const [x0, y0, w, h] = R.phoneSign;
    g.fillStyle = '#0e3a38';
    g.fillRect(x0, y0, w, h);
    g.fillStyle = '#f4ecd8';
    g.font = `800 32px ${SANS}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('TELÉFONO', x0 + w / 2, y0 + h / 2 + 1);
  }
  enamelPlate(g, R.plateAv, 'AV. DE LAS LUCES');
  enamelPlate(g, R.plateCalle, 'CALLE DEL ROCÍO');
  BILLS.forEach((b, i) => bill(g, R.bills[i], b, 610 + i));
  kioskBack(g, R.kioskBack);
  clockFace(g, R.clock);
  cafeMenu(g, R.cafeMenu);
  doorGlass(g, R.doorGlass);
  phoneDial(g, R.phoneDial);
  const t = tex(c);
  return t;
}

/**
 * The cinema's entrance floor: polished terrazzo, a sunburst fanning from the doors in rose, black and cream
 * with brass strips between the rays, and the name inlaid in brass along the pavement's edge.
 * Spans x0..x1 (w) by z0..z1 (d); the burst's centre is at (cu, cv) in 0..1 of that rectangle.
 */
export function terrazzoTexture(w: number, d: number): THREE.CanvasTexture {
  const W = 1536;
  const H = Math.round((W * d) / w);
  const [c, g] = canvas(W, H);
  const rnd = rng(77);
  g.fillStyle = '#d8cfbf';
  g.fillRect(0, 0, W, H);
  const cx = W / 2;
  const cy = 0;
  const rays = 15;
  const cols = ['#a8545a', '#1e1a18', '#e6dccb'];
  for (let i = 0; i < rays; i++) {
    const a0 = (i / rays) * Math.PI;
    const a1 = ((i + 1) / rays) * Math.PI;
    g.fillStyle = cols[i % 3];
    g.beginPath();
    g.moveTo(cx, cy);
    g.arc(cx, cy, W * 0.62, a0, a1);
    g.fill();
  }
  // Bands round the burst.
  g.lineWidth = 26;
  g.strokeStyle = '#1e1a18';
  g.beginPath();
  g.arc(cx, cy, H * 0.64, 0, Math.PI);
  g.stroke();
  g.lineWidth = 6;
  g.strokeStyle = '#c69a48';
  g.beginPath();
  g.arc(cx, cy, H * 0.64 - 18, 0, Math.PI);
  g.arc(cx, cy, H * 0.64 + 18, Math.PI, 0, true);
  g.stroke();
  for (let i = 0; i <= rays; i++) {
    const a = (i / rays) * Math.PI;
    g.beginPath();
    g.moveTo(cx, cy);
    g.lineTo(cx + Math.cos(a) * W, cy + Math.sin(a) * W);
    g.lineWidth = 3;
    g.stroke();
  }
  // Brass name along the front.
  g.font = `600 ${Math.round(H * 0.14)}px ${SERIF}`;
  g.textAlign = 'center';
  g.fillStyle = '#c69a48';
  g.fillText('L U C E R O', cx, H * 0.9);
  // Chips of marble in the matrix.
  for (let i = 0; i < 26000; i++) {
    const x = rnd() * W;
    const y = rnd() * H;
    const s = 0.6 + rnd() * 2.4;
    const k = rnd();
    g.fillStyle = k < 0.3 ? 'rgba(255,255,250,0.55)' : k < 0.6 ? 'rgba(40,36,32,0.45)' : k < 0.8 ? 'rgba(180,120,110,0.45)' : 'rgba(120,130,120,0.4)';
    g.fillRect(x, y, s, s * (0.6 + rnd() * 0.8));
  }
  // Border strip.
  g.strokeStyle = '#1e1a18';
  g.lineWidth = 18;
  g.strokeRect(0, 0, W, H);
  return tex(c);
}

/** Awning canvas: green and cream stripes, the valance scalloped and lettered. */
export function awningTexture(): THREE.CanvasTexture {
  const [c, g] = canvas(512, 256);
  for (let i = 0; i < 16; i++) {
    g.fillStyle = i % 2 ? '#e8dcc0' : '#1f4a36';
    g.fillRect(i * 32, 0, 32, 256);
  }
  const shade = g.createLinearGradient(0, 0, 0, 256);
  shade.addColorStop(0, 'rgba(0,0,0,0.25)');
  shade.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = shade;
  g.fillRect(0, 0, 512, 256);
  const t = tex(c, true);
  return t;
}

/**
 * Brick for the corner block, one metre square per tile: stretcher bond in thirteen courses, each brick its own
 * shade of fired red, the mortar raked back, soot and lime bloom; with a bump map from the same layout.
 */
export function brickTextures(): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture; rough: THREE.CanvasTexture } {
  const W = 512;
  const H = 520;
  const courses = 13;
  const ch = H / courses;
  const bw = W / 4;
  const [c, g] = canvas(W, H);
  const [bc, bg] = canvas(W, H);
  const [rc, rg] = canvas(W, H);
  const rnd = rng(4242);
  g.fillStyle = '#6a6258';
  g.fillRect(0, 0, W, H);
  bg.fillStyle = '#202020';
  bg.fillRect(0, 0, W, H);
  rg.fillStyle = '#f0f0f0';
  rg.fillRect(0, 0, W, H);
  const m = 5;
  for (let k = 0; k < courses; k++) {
    const off = k % 2 ? bw / 2 : 0;
    for (let i = -1; i < 5; i++) {
      const x = i * bw + off;
      const y = k * ch;
      const t = rnd();
      const r = 120 + t * 50 + (rnd() < 0.08 ? -50 : 0);
      const gg = 52 + t * 22 + rnd() * 10;
      const b = 38 + t * 14;
      g.fillStyle = `rgb(${r | 0},${gg | 0},${b | 0})`;
      g.fillRect(x + m / 2, y + m / 2, bw - m, ch - m);
      // Firing marks and pits.
      for (let s = 0; s < 14; s++) {
        g.fillStyle = `rgba(${rnd() < 0.5 ? '40,16,8' : '200,120,90'},${0.08 + rnd() * 0.18})`;
        g.fillRect(x + m / 2 + rnd() * (bw - m - 6), y + m / 2 + rnd() * (ch - m - 4), 2 + rnd() * 8, 1 + rnd() * 3);
      }
      if (rnd() < 0.12) {
        g.fillStyle = 'rgba(20,10,6,0.35)';
        g.fillRect(x + m / 2, y + m / 2, bw - m, ch - m);
      }
      const lift = 170 + rnd() * 60;
      bg.fillStyle = `rgb(${lift | 0},${lift | 0},${lift | 0})`;
      bg.fillRect(x + m / 2 + 1, y + m / 2 + 1, bw - m - 2, ch - m - 2);
      const ro = 150 + rnd() * 60;
      rg.fillStyle = `rgb(${ro | 0},${ro | 0},${ro | 0})`;
      rg.fillRect(x + m / 2, y + m / 2, bw - m, ch - m);
    }
  }
  // Lime bloom and soot, loosely.
  for (let i = 0; i < 40; i++) {
    const x = rnd() * W;
    const y = rnd() * H;
    const rad = 20 + rnd() * 60;
    const gr = g.createRadialGradient(x, y, 1, x, y, rad);
    const lime = rnd() < 0.4;
    gr.addColorStop(0, lime ? 'rgba(220,210,190,0.12)' : 'rgba(20,14,10,0.16)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  const map = tex(c, true);
  const bump = new THREE.CanvasTexture(bc);
  bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
  const rough = new THREE.CanvasTexture(rc);
  rough.wrapS = rough.wrapT = THREE.RepeatWrapping;
  return { map, bump, rough };
}

/** Grime: dark streaks run down from ledges and sills by the rain. Alpha in the green channel. */
export function grimeTexture(): THREE.CanvasTexture {
  const W = 256;
  const H = 256;
  const [c, g] = canvas(W, H);
  const rnd = rng(1313);
  g.fillStyle = '#000';
  g.fillRect(0, 0, W, H);
  const top = g.createLinearGradient(0, 0, 0, 40);
  top.addColorStop(0, 'rgba(255,255,255,0.75)');
  top.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = top;
  g.fillRect(0, 0, W, 40);
  for (let i = 0; i < 120; i++) {
    const x = rnd() * W;
    const w = 1 + rnd() * 7;
    const len = H * (0.2 + rnd() * 0.8);
    const a = 0.15 + rnd() * 0.45;
    const gr = g.createLinearGradient(0, 0, 0, len);
    gr.addColorStop(0, `rgba(255,255,255,${a})`);
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(x, 0, w, len);
  }
  // Soft at the sides, so a decal has no hard edge.
  const side = g.createLinearGradient(0, 0, W, 0);
  side.addColorStop(0, 'rgba(0,0,0,1)');
  side.addColorStop(0.15, 'rgba(0,0,0,0)');
  side.addColorStop(0.85, 'rgba(0,0,0,0)');
  side.addColorStop(1, 'rgba(0,0,0,1)');
  g.globalCompositeOperation = 'destination-out';
  g.fillStyle = side;
  g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'source-over';
  const t = new THREE.CanvasTexture(c);
  return t;
}
