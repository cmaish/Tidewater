import { THREE, rng } from '../../common';

/** Painted things for the canal: the boats' name arches, in bright folk lettering wreathed in flowers. */

export const NAME_FONT = '700 200px Caveat, "Brush Script MT", cursive';

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function texture(c: HTMLCanvasElement): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

/** A painted flower: petals round a centre, with a little shading so it reads as brushwork. */
function flower(g: CanvasRenderingContext2D, x: number, y: number, r: number, petals: number, col: string, mid: string, rot = 0): void {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  for (let i = 0; i < petals; i++) {
    g.rotate((Math.PI * 2) / petals);
    g.beginPath();
    g.ellipse(r * 0.55, 0, r * 0.5, r * 0.28, 0, 0, Math.PI * 2);
    g.fillStyle = col;
    g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.25)';
    g.lineWidth = Math.max(1, r * 0.06);
    g.stroke();
  }
  g.beginPath();
  g.arc(0, 0, r * 0.26, 0, Math.PI * 2);
  g.fillStyle = mid;
  g.fill();
  g.restore();
}

function leaf(g: CanvasRenderingContext2D, x: number, y: number, len: number, rot: number, col: string): void {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.beginPath();
  g.moveTo(0, 0);
  g.quadraticCurveTo(len * 0.5, -len * 0.32, len, 0);
  g.quadraticCurveTo(len * 0.5, len * 0.32, 0, 0);
  g.fillStyle = col;
  g.fill();
  g.restore();
}

export interface BoardPaint {
  name: string;
  /** Ground colour of the board, the border band, and the letters' colours in turn. */
  ground: string;
  border: string;
  letters: string[];
  seed: number;
}

/**
 * The arch over a boat's bow: the name in fat painted letters, each a different colour and spotted with tiny
 * flowers, under a garland, framed by a bright band. Painted to fill the board's bounding box (w × h), with the
 * round top of the arch in mind.
 */
export function nameBoardTexture(p: BoardPaint): THREE.CanvasTexture {
  const W = 1024;
  const H = 512;
  const [c, g] = canvas(W, H);
  const r = rng(p.seed);
  // The arch outline (the mesh is cut to the same shape: straight sides, a round top).
  const arch = (inset: number) => {
    g.beginPath();
    const rx = W / 2 - inset;
    const ry = H * 0.42 - inset * 0.6;
    g.moveTo(inset, H - inset);
    g.lineTo(inset, H * 0.42 + inset * 0.2);
    g.ellipse(W / 2, H * 0.42 + inset * 0.2, rx, ry, 0, Math.PI, 0);
    g.lineTo(W - inset, H - inset);
    g.closePath();
  };
  g.fillStyle = p.ground;
  g.fillRect(0, 0, W, H);
  // Brush streaks in the ground colour.
  for (let i = 0; i < 260; i++) {
    g.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '0,0,0'},${0.03 + r() * 0.04})`;
    g.fillRect(r() * W, r() * H, 40 + r() * 140, 2 + r() * 3);
  }
  // Border bands.
  arch(14);
  g.lineWidth = 22;
  g.strokeStyle = p.border;
  g.stroke();
  arch(40);
  g.lineWidth = 6;
  g.strokeStyle = 'rgba(255,255,255,0.85)';
  g.stroke();
  // A garland of flowers and leaves along the inside of the arch.
  const flowerCols = ['#ff4f8b', '#ffd23a', '#ffffff', '#ff8a1e', '#b34dff', '#3ad0e0', '#ff3a3a'];
  for (let i = 0; i <= 26; i++) {
    const a = Math.PI + (i / 26) * Math.PI;
    const x = W / 2 + Math.cos(a) * (W / 2 - 78);
    const y = H * 0.42 + 8 + Math.sin(a) * (H * 0.42 - 52);
    leaf(g, x, y, 34, a + 1.2 + r(), '#2f8a3a');
    leaf(g, x, y, 30, a - 1.6 - r(), '#1f6a2e');
  }
  for (let i = 0; i <= 13; i++) {
    const a = Math.PI + ((i + 0.5) / 14) * Math.PI;
    const x = W / 2 + Math.cos(a) * (W / 2 - 78);
    const y = H * 0.42 + 8 + Math.sin(a) * (H * 0.42 - 52);
    flower(g, x, y, 20 + r() * 8, 5 + Math.floor(r() * 3), flowerCols[i % flowerCols.length], i % 2 ? '#ffd23a' : '#8a1a1a', r() * 3);
  }
  // Corner posies.
  for (const [x, dir] of [
    [70, 1],
    [W - 70, -1],
  ] as const) {
    for (let k = 0; k < 5; k++) leaf(g, x, H - 60, 40, -Math.PI / 2 + dir * (k - 2) * 0.45, k % 2 ? '#2f8a3a' : '#1f6a2e');
    flower(g, x, H - 92, 26, 6, '#ff4f8b', '#ffd23a');
    flower(g, x + dir * 34, H - 66, 20, 5, '#ffd23a', '#c0392b');
    flower(g, x - dir * 18, H - 50, 16, 5, '#ffffff', '#ff8a1e');
  }

  // The name: letters set on a slight arc, each its own colour, then dotted with flowers inside the letter.
  const [lc, lg] = canvas(W, H);
  const font = p.name.length > 7 ? 150 : 178;
  lg.font = `700 ${font}px Caveat, "Brush Script MT", cursive`;
  lg.textBaseline = 'alphabetic';
  const letters = [...p.name];
  const widths = letters.map((ch) => lg.measureText(ch).width * 0.96);
  const total = widths.reduce((a, b) => a + b, 0);
  let x = W / 2 - total / 2;
  const base = H * 0.73;
  const placed: { ch: string; x: number; y: number; rot: number; col: string }[] = [];
  letters.forEach((ch, i) => {
    const cx = x + widths[i] / 2;
    const k = (cx - W / 2) / (W / 2);
    placed.push({ ch, x: cx, y: base + k * k * 40, rot: k * 0.16, col: p.letters[i % p.letters.length] });
    x += widths[i];
  });
  const drawLetters = (gg: CanvasRenderingContext2D, fill: (pl: (typeof placed)[number]) => void) => {
    for (const pl of placed) {
      gg.save();
      gg.translate(pl.x, pl.y);
      gg.rotate(pl.rot);
      gg.textAlign = 'center';
      fill(pl);
      gg.restore();
    }
  };
  // Shadow and outline on the board.
  g.font = lg.font;
  g.lineJoin = 'round';
  drawLetters(g, (pl) => {
    g.fillStyle = 'rgba(0,0,0,0.45)';
    g.fillText(pl.ch, 6, 8);
    g.lineWidth = 16;
    g.strokeStyle = '#1a1010';
    g.strokeText(pl.ch, 0, 0);
  });
  // Colour, then flowers painted only inside the letters.
  drawLetters(lg, (pl) => {
    lg.fillStyle = pl.col;
    lg.fillText(pl.ch, 0, 0);
  });
  lg.globalCompositeOperation = 'source-atop';
  for (let i = 0; i < 160; i++) {
    const fx = W * 0.08 + r() * W * 0.84;
    const fy = H * 0.4 + r() * H * 0.45;
    flower(lg, fx, fy, 6 + r() * 6, 5, r() < 0.5 ? 'rgba(255,255,255,0.85)' : 'rgba(255,240,120,0.8)', 'rgba(200,40,60,0.9)', r() * 3);
  }
  // A light edge on each letter.
  lg.globalCompositeOperation = 'source-atop';
  lg.fillStyle = 'rgba(255,255,255,0.22)';
  lg.fillRect(0, 0, W, H * 0.55);
  g.drawImage(lc, 0, 0);
  drawLetters(g, (pl) => {
    g.lineWidth = 3;
    g.strokeStyle = 'rgba(255,255,255,0.7)';
    g.strokeText(pl.ch, -2, -2);
  });
  // Weathering: a few chips and a grime gradient at the foot.
  const grad = g.createLinearGradient(0, H * 0.7, 0, H);
  grad.addColorStop(0, 'rgba(20,10,0,0)');
  grad.addColorStop(1, 'rgba(20,10,0,0.25)');
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);
  for (let i = 0; i < 70; i++) {
    g.fillStyle = `rgba(230,220,200,${0.15 + r() * 0.2})`;
    g.fillRect(r() * W, r() * H, 2 + r() * 5, 1 + r() * 3);
  }
  return texture(c);
}

/** A strip of painted flowers on a coloured band, for the hulls' sides (u along the boat, v across the band). */
export function hullBandTexture(ground: string, seed: number): THREE.CanvasTexture {
  const W = 1024;
  const H = 128;
  const [c, g] = canvas(W, H);
  const r = rng(seed);
  g.fillStyle = ground;
  g.fillRect(0, 0, W, H);
  g.fillStyle = 'rgba(255,255,255,0.85)';
  g.fillRect(0, 6, W, 6);
  g.fillRect(0, H - 12, W, 6);
  const cols = ['#ff4f8b', '#ffd23a', '#ffffff', '#ff8a1e', '#3ad0e0'];
  for (let i = 0; i < 18; i++) {
    const x = (i + 0.5) * (W / 18);
    for (let k = 0; k < 4; k++) leaf(g, x, H / 2, 26, k * (Math.PI / 2) + 0.6, '#2a7a34');
    flower(g, x, H / 2, 22, 6, cols[i % cols.length], '#c0392b', r() * 3);
    flower(g, x + W / 36, H / 2 + (r() - 0.5) * 20, 9, 5, cols[(i + 2) % cols.length], '#ffd23a', r() * 3);
  }
  const t = texture(c);
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

/**
 * A punt's painted planking, worn by poles and landings: the hull colour in brushed coats over plank seams, chips
 * showing primer and bare wood along the gunwale and the ends, scuffs, and below the waterline a ragged band of
 * green weed over dark tar. u runs stern to bow; v goes down one side (0 … 1/3), across the bottom and up the other.
 */
export function hullWearTexture(paintCol: string, seed: number): THREE.CanvasTexture {
  const W = 1024;
  const H = 256;
  const [c, g] = canvas(W, H);
  const r = rng(seed * 7 + 3);
  g.fillStyle = paintCol;
  g.fillRect(0, 0, W, H);
  // Brush strokes along the planks, a shade lighter and darker.
  for (let i = 0; i < 900; i++) {
    const y = r() * H;
    const x = r() * W;
    g.fillStyle = r() < 0.5 ? `rgba(255,255,255,${0.025 + r() * 0.04})` : `rgba(0,0,0,${0.03 + r() * 0.05})`;
    g.fillRect(x, y, 30 + r() * 120, 1 + r() * 2);
  }
  // The sides' planks: seams with a highlight under each.
  const side = (v0: number, v1: number) => {
    for (let k = 1; k < 5; k++) {
      const y = (v0 + ((v1 - v0) * k) / 5) * H;
      g.fillStyle = 'rgba(0,0,0,0.35)';
      g.fillRect(0, y, W, 1.4);
      g.fillStyle = 'rgba(255,255,255,0.08)';
      g.fillRect(0, y + 1.5, W, 1);
    }
  };
  side(0, 1 / 3);
  side(2 / 3, 1);
  // Under the water: tar, and weed thickening toward the bottom, with a ragged waterline.
  const wl = 0.238;
  for (const [a, b, down] of [
    [wl, 1 - wl, true],
  ] as const) {
    void down;
    const grad = g.createLinearGradient(0, a * H, 0, b * H);
    grad.addColorStop(0, 'rgba(32,40,24,0.92)');
    grad.addColorStop(0.15, 'rgba(22,26,18,0.97)');
    grad.addColorStop(0.85, 'rgba(22,26,18,0.97)');
    grad.addColorStop(1, 'rgba(32,40,24,0.92)');
    g.fillStyle = grad;
    g.fillRect(0, a * H, W, (b - a) * H);
  }
  for (let x = 0; x < W; x += 3) {
    for (const [y0, dir] of [
      [wl * H, -1],
      [(1 - wl) * H, 1],
    ] as const) {
      const h = 2 + r() * 6 + Math.sin(x * 0.05 + seed) * 2;
      g.fillStyle = `rgba(${40 + r() * 30},${60 + r() * 30},${30 + r() * 15},${0.5 + r() * 0.3})`;
      g.fillRect(x, dir < 0 ? y0 - h : y0, 3, h);
    }
  }
  // Chips and scuffs: thickest at the gunwales, the ends, and where the boat rubs the landing.
  const chip = (x: number, y: number, s: number) => {
    g.beginPath();
    const n = 5 + Math.floor(r() * 4);
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2;
      const rr = s * (0.5 + r() * 0.7);
      const px = x + Math.cos(a) * rr * 1.8;
      const py = y + Math.sin(a) * rr;
      if (k === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    }
    g.closePath();
    g.fillStyle = r() < 0.6 ? `rgba(${150 + r() * 40},${120 + r() * 30},${80 + r() * 20},0.9)` : 'rgba(225,215,190,0.85)';
    g.fill();
  };
  for (let i = 0; i < 260; i++) {
    const edge = r();
    let x = r() * W;
    let y: number;
    if (edge < 0.45) y = r() < 0.5 ? r() * 0.05 * H : H - r() * 0.05 * H;
    else if (edge < 0.7) {
      x = r() < 0.5 ? r() * 0.06 * W : W - r() * 0.06 * W;
      y = r() < 0.5 ? r() * wl * H : H - r() * wl * H;
    } else y = r() < 0.5 ? r() * wl * H : H - r() * wl * H;
    chip(x, y, 1 + r() * 3.5);
  }
  for (let i = 0; i < 60; i++) {
    g.strokeStyle = `rgba(20,14,10,${0.15 + r() * 0.2})`;
    g.lineWidth = 0.6 + r();
    g.beginPath();
    const x = r() * W;
    const y = r() < 0.5 ? r() * wl * H : H - r() * wl * H;
    g.moveTo(x, y);
    g.lineTo(x + 10 + r() * 40, y + (r() - 0.5) * 4);
    g.stroke();
  }
  return texture(c);
}

/** A paper flower's colours (tissue paper, as for altars and boats). */
export const PAPER = [0xff4f8b, 0xffd23a, 0xffffff, 0xff8a1e, 0x3ad0e0, 0xb04ad8, 0x6ad04a, 0xe8203a];
