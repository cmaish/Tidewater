import * as THREE from 'three';
import albedoUrl from '../../src/assets/textures/albedo.webp';
import reliefUrl from '../../src/assets/textures/relief.webp';

/**
 * Material textures. The tileable surfaces (stone, render, planks, setts…) come from the painted atlases the
 * Tidewater game already ships (see scripts/textures.py): each 256² tile is cut out into its own colour map,
 * normal map and an "ORM" map (R = cavity as ambient occlusion, G = roughness factor, B = 0 metal).
 * Everything else (signs, papel picado, wood grain, earth strata, posters…) is painted here on canvases.
 */

export type Surface = 'ashlar' | 'plaster' | 'flags' | 'setts' | 'planks' | 'pantiles' | 'grass' | 'soil' | 'gravel' | 'slates';
const ORDER: Surface[] = ['ashlar', 'plaster', 'flags', 'setts', 'planks', 'pantiles', 'grass', 'soil', 'gravel', 'slates'];
const TILE = 256;

export interface SurfaceMaps {
  map: THREE.Texture;
  normalMap: THREE.Texture;
  orm: THREE.Texture;
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`could not load ${url}`));
    img.src = url;
  });
}

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d', { willReadFrequently: true })!];
}

function tex(c: HTMLCanvasElement, srgb: boolean, repeat = true): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.needsUpdate = true;
  return t;
}

/** Wet surfaces: joints and hollows hold water, so they are smoother than the tops of stones. */
const WETNESS: Partial<Record<Surface, number>> = { setts: 0.75, flags: 0.55, ashlar: 0.35, planks: 0.25, gravel: 0.4 };

export async function loadSurfaces(): Promise<Record<Surface, SurfaceMaps>> {
  const [a, r] = await Promise.all([loadImage(albedoUrl), loadImage(reliefUrl)]);
  const [, actx] = canvas(a.width, a.height);
  actx.drawImage(a, 0, 0);
  const [, rctx] = canvas(r.width, r.height);
  rctx.drawImage(r, 0, 0);
  const out = {} as Record<Surface, SurfaceMaps>;
  ORDER.forEach((name, k) => {
    const x0 = (k % 4) * TILE;
    const y0 = Math.floor(k / 4) * TILE;
    const [ac, ac2] = canvas(TILE, TILE);
    ac2.putImageData(actx.getImageData(x0, y0, TILE, TILE), 0, 0);
    const rel = rctx.getImageData(x0, y0, TILE, TILE);
    const [nc, nctx] = canvas(TILE, TILE);
    const [oc, octx] = canvas(TILE, TILE);
    const nimg = nctx.createImageData(TILE, TILE);
    const oimg = octx.createImageData(TILE, TILE);
    const wet = WETNESS[name] ?? 0;
    for (let i = 0; i < TILE * TILE; i++) {
      const nx = rel.data[i * 4] / 255 - 0.5;
      const ny = rel.data[i * 4 + 1] / 255 - 0.5;
      const cav = rel.data[i * 4 + 2] / 255;
      // Exaggerate the relief a little: at this scale the miniature surfaces read better with it.
      const x = nx * 2 * 1.25;
      const y = ny * 2 * 1.25;
      const z = Math.sqrt(Math.max(0.05, 1 - x * x - y * y));
      const l = Math.hypot(x, y, z);
      nimg.data[i * 4] = Math.round(((x / l) * 0.5 + 0.5) * 255);
      nimg.data[i * 4 + 1] = Math.round(((y / l) * 0.5 + 0.5) * 255);
      nimg.data[i * 4 + 2] = Math.round(((z / l) * 0.5 + 0.5) * 255);
      nimg.data[i * 4 + 3] = 255;
      const hollow = 1 - cav; // 0 on tops, up to ~0.65 in joints
      const rough = Math.min(1, Math.max(0.08, 0.92 - hollow * 1.6 * wet - wet * 0.25));
      oimg.data[i * 4] = Math.round(Math.min(1, 0.25 + cav * 0.75) * 255);
      oimg.data[i * 4 + 1] = Math.round(rough * 255);
      oimg.data[i * 4 + 2] = 0;
      oimg.data[i * 4 + 3] = 255;
    }
    nctx.putImageData(nimg, 0, 0);
    octx.putImageData(oimg, 0, 0);
    out[name] = { map: tex(ac, true), normalMap: tex(nc, false), orm: tex(oc, false) };
  });
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// Painted textures

/** Deterministic random numbers for painting. */
export function rng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 1_000_000) / 1_000_000;
  };
}

/** Script neon: white tubes on transparent, to be tinted and pushed bright by the material. */
export function neonTexture(text: string, font: string, w = 1024, h = 256): THREE.CanvasTexture {
  const [c, g] = canvas(w, h);
  g.clearRect(0, 0, w, h);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = font;
  g.lineJoin = 'round';
  g.lineCap = 'round';
  g.strokeStyle = '#fff';
  g.lineWidth = h * 0.035;
  g.strokeText(text, w / 2, h * 0.52);
  const t = tex(c, true, false);
  t.generateMipmaps = true;
  return t;
}

/** The dark backing glass of a neon sign: tube shapes faintly visible, as burnt-in glass. */
export function neonBackTexture(text: string, font: string, w = 1024, h = 256): THREE.CanvasTexture {
  const [c, g] = canvas(w, h);
  g.fillStyle = '#000';
  g.fillRect(0, 0, w, h);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = font;
  g.strokeStyle = '#555';
  g.lineWidth = h * 0.06;
  g.lineJoin = 'round';
  g.strokeText(text, w / 2 + 3, h * 0.52 + 4);
  return tex(c, false, false);
}

/** Stacked block letters (for the vertical blade sign), white on black, used as an emissive mask. */
export function bladeLetters(text: string, w = 128, h = 1024): THREE.CanvasTexture {
  const [c, g] = canvas(w, h);
  g.fillStyle = '#000';
  g.fillRect(0, 0, w, h);
  const n = text.length;
  const cell = h / n;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `700 ${Math.floor(cell * 0.78)}px "Arial Narrow", "Helvetica Neue", Arial, sans-serif`;
  g.strokeStyle = '#fff';
  g.lineWidth = cell * 0.075;
  g.lineJoin = 'round';
  for (let i = 0; i < n; i++) g.strokeText(text[i], w / 2, cell * (i + 0.53));
  return tex(c, false, false);
}

/** 5×7 dot-matrix glyphs for marquee bulb signs. */
const GLYPHS: Record<string, string[]> = {
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
};

/** Marquee bulbs spelling letters on a dot grid (the hotel's vertical sign). */
export function bulbLetters(text: string, w = 128, h = 640): THREE.CanvasTexture {
  const [c, g] = canvas(w, h);
  g.fillStyle = '#000';
  g.fillRect(0, 0, w, h);
  const n = text.length;
  const cell = h / n;
  const step = Math.min(w / 6.2, cell / 8.2);
  for (let i = 0; i < n; i++) {
    const glyph = GLYPHS[text[i]];
    if (!glyph) continue;
    for (let y = 0; y < 7; y++)
      for (let x = 0; x < 5; x++) {
        if (glyph[y][x] !== '1') continue;
        const cx = w / 2 + (x - 2) * step;
        const cy = cell * i + (cell - 7 * step) / 2 + (y + 0.5) * step;
        const grd = g.createRadialGradient(cx, cy, 0, cx, cy, step * 0.42);
        grd.addColorStop(0, '#fff');
        grd.addColorStop(0.6, '#cfcfcf');
        grd.addColorStop(1, 'rgba(0,0,0,1)');
        g.fillStyle = grd;
        g.beginPath();
        g.arc(cx, cy, step * 0.42, 0, Math.PI * 2);
        g.fill();
      }
  }
  return tex(c, false, false);
}

/**
 * Papel picado: four cut-paper designs side by side (white paper, cut-outs transparent). Each flag has a
 * folded hem at the top where it hangs over the string, a lace border, and a central motif.
 */
export function papelPicadoTexture(): THREE.CanvasTexture {
  const W = 192;
  const H = 240;
  const [c, g] = canvas(W * 4, H);
  for (let k = 0; k < 4; k++) {
    g.save();
    g.translate(k * W, 0);
    g.fillStyle = '#fff';
    g.fillRect(4, 0, W - 8, H - 6);
    g.globalCompositeOperation = 'destination-out';
    // Scalloped bottom edge.
    for (let x = 4; x < W - 4; x += 16) {
      g.beginPath();
      g.arc(x + 8, H - 6, 8, Math.PI, 0);
      g.lineTo(x + 16, H);
      g.lineTo(x, H);
      g.fill();
    }
    // Lace border: a row of small diamonds and dots inside the edge.
    for (let x = 18; x < W - 14; x += 14) {
      diamond(g, x, 30, 4.5, 5.5);
      diamond(g, x, H - 32, 4.5, 5.5);
    }
    for (let y = 44; y < H - 40; y += 14) {
      diamond(g, 16, y, 4, 5);
      diamond(g, W - 16, y, 4, 5);
    }
    const cx = W / 2;
    const cy = H / 2 + 6;
    if (k === 0) {
      // A calavera: skull outline with flower eyes, cut as a silhouette with details left in paper.
      g.beginPath();
      g.ellipse(cx, cy - 12, 50, 46, 0, 0, Math.PI * 2);
      g.fill();
      g.fillRect(cx - 30, cy + 20, 60, 34);
      g.globalCompositeOperation = 'source-over';
      g.fillStyle = '#fff';
      flower(g, cx - 20, cy - 10, 15, 6);
      flower(g, cx + 20, cy - 10, 15, 6);
      g.beginPath();
      g.moveTo(cx, cy + 6);
      g.lineTo(cx - 7, cy + 18);
      g.lineTo(cx + 7, cy + 18);
      g.fill();
      for (let i = -2; i <= 2; i++) g.fillRect(cx + i * 11 - 1.5, cy + 26, 3, 24);
      g.fillRect(cx - 30, cy + 36, 60, 3);
      g.globalCompositeOperation = 'destination-out';
      g.beginPath();
      g.arc(cx - 20, cy - 10, 4, 0, Math.PI * 2);
      g.arc(cx + 20, cy - 10, 4, 0, Math.PI * 2);
      g.fill();
    } else if (k === 1) {
      // A big marigold with leaves.
      flower(g, cx, cy - 8, 52, 12);
      g.globalCompositeOperation = 'source-over';
      g.fillStyle = '#fff';
      g.beginPath();
      g.arc(cx, cy - 8, 16, 0, Math.PI * 2);
      g.fill();
      g.globalCompositeOperation = 'destination-out';
      g.beginPath();
      g.arc(cx, cy - 8, 7, 0, Math.PI * 2);
      g.fill();
      for (const s of [-1, 1]) {
        g.beginPath();
        g.ellipse(cx + s * 40, cy + 52, 22, 9, s * 0.5, 0, Math.PI * 2);
        g.fill();
      }
    } else if (k === 2) {
      // Doves and a heart.
      heart(g, cx, cy + 22, 30);
      for (const s of [-1, 1]) {
        g.beginPath();
        g.ellipse(cx + s * 38, cy - 36, 26, 12, s * -0.35, 0, Math.PI * 2);
        g.fill();
        g.beginPath();
        g.moveTo(cx + s * 30, cy - 40);
        g.lineTo(cx + s * 52, cy - 70);
        g.lineTo(cx + s * 58, cy - 44);
        g.fill();
      }
    } else {
      // Lattice: rows of diamonds and a sun.
      for (let y = 56; y < H - 50; y += 22)
        for (let x = 30 + ((y / 22) % 2) * 11; x < W - 24; x += 22) diamond(g, x, y, 7, 8);
      g.globalCompositeOperation = 'source-over';
      g.fillStyle = '#fff';
      g.beginPath();
      g.arc(cx, cy, 36, 0, Math.PI * 2);
      g.fill();
      g.globalCompositeOperation = 'destination-out';
      flower(g, cx, cy, 30, 16);
      g.globalCompositeOperation = 'source-over';
      g.fillStyle = '#fff';
      g.beginPath();
      g.arc(cx, cy, 12, 0, Math.PI * 2);
      g.fill();
      g.globalCompositeOperation = 'destination-out';
    }
    g.restore();
  }
  const t = tex(c, true, false);
  t.generateMipmaps = true;
  return t;
}

function diamond(g: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number): void {
  g.beginPath();
  g.moveTo(x, y - ry);
  g.lineTo(x + rx, y);
  g.lineTo(x, y + ry);
  g.lineTo(x - rx, y);
  g.closePath();
  g.fill();
}

function flower(g: CanvasRenderingContext2D, x: number, y: number, r: number, petals: number): void {
  for (let i = 0; i < petals; i++) {
    const a = (i / petals) * Math.PI * 2;
    g.beginPath();
    g.ellipse(x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55, r * 0.42, r * 0.17, a, 0, Math.PI * 2);
    g.fill();
  }
}

function heart(g: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  g.beginPath();
  g.moveTo(x, y + s * 0.9);
  g.bezierCurveTo(x - s * 1.4, y - s * 0.1, x - s * 0.7, y - s * 1.1, x, y - s * 0.4);
  g.bezierCurveTo(x + s * 0.7, y - s * 1.1, x + s * 1.4, y - s * 0.1, x, y + s * 0.9);
  g.fill();
}

/** Walnut for the plinth: long grain lines with a little figure. */
export function walnutTexture(): { map: THREE.CanvasTexture; rough: THREE.CanvasTexture } {
  const W = 1024;
  const H = 256;
  const [c, g] = canvas(W, H);
  const [rc, rg] = canvas(W, H);
  const r = rng(11);
  const img = g.createImageData(W, H);
  const rimg = rg.createImageData(W, H);
  const waves: [number, number, number][] = [];
  for (let i = 0; i < 9; i++) waves.push([0.5 + r() * 5, r() * 6.28, 2 + r() * 8]);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      let off = 0;
      for (const [f, p, a] of waves) off += Math.sin((x / W) * f * Math.PI * 2 + p) * a;
      const yy = y + off;
      const ring = Math.sin(yy * 0.55 + Math.sin(yy * 0.07) * 3) * 0.5 + 0.5;
      const fine = Math.sin(yy * 3.1 + x * 0.01) * 0.5 + 0.5;
      const v = 0.55 + ring * 0.3 + fine * 0.1 + (r() - 0.5) * 0.06;
      const i = (y * W + x) * 4;
      img.data[i] = Math.min(255, 70 * v + 18);
      img.data[i + 1] = Math.min(255, 42 * v + 10);
      img.data[i + 2] = Math.min(255, 26 * v + 6);
      img.data[i + 3] = 255;
      const rr = 0.32 + ring * 0.18;
      rimg.data[i] = rimg.data[i + 1] = rimg.data[i + 2] = Math.round(rr * 255);
      rimg.data[i + 3] = 255;
    }
  g.putImageData(img, 0, 0);
  rg.putImageData(rimg, 0, 0);
  return { map: tex(c, true), rough: tex(rc, false) };
}

/**
 * The cut face of the diorama block: layered earth, rubble and rock. u runs along the cut (tiling), v from the
 * bottom of the block (0) to the quay surface (1).
 */
export function strataTexture(): THREE.CanvasTexture {
  const W = 512;
  const H = 512;
  const [c, g] = canvas(W, H);
  const r = rng(5);
  // Bands, from the top down: topsoil, clay, sand, gravel and stones, bedrock.
  const bands: [number, string][] = [
    [0.0, '#3a2c22'],
    [0.06, '#5a4232'],
    [0.2, '#7a5b3f'],
    [0.38, '#9a7a55'],
    [0.5, '#6e5a48'],
    [0.66, '#4d4640'],
    [0.82, '#3b3936'],
    [1.0, '#2f2e2c'],
  ];
  const grd = g.createLinearGradient(0, 0, 0, H);
  for (const [t, col] of bands) grd.addColorStop(t, col);
  g.fillStyle = grd;
  g.fillRect(0, 0, W, H);
  // Wavy band boundaries.
  for (let b = 1; b < bands.length - 1; b++) {
    const y0 = bands[b][0] * H;
    g.strokeStyle = 'rgba(20,14,10,0.35)';
    g.lineWidth = 2 + r() * 3;
    g.beginPath();
    for (let x = 0; x <= W; x += 8) {
      const y = y0 + Math.sin((x / W) * Math.PI * 2 * 3 + b) * 5 + Math.sin((x / W) * Math.PI * 2 * 7 + b * 2) * 2;
      if (x === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.stroke();
  }
  // Stones: more and bigger further down; rocks in the bedrock.
  for (let i = 0; i < 900; i++) {
    const y = Math.pow(r(), 0.7) * H;
    const x = r() * W;
    const depth = y / H;
    const s = 1 + r() * (2 + depth * 9);
    const l = 60 + r() * 70 - depth * 30;
    g.fillStyle = `rgba(${l + 10},${l + 4},${l - 4},${0.5 + r() * 0.4})`;
    g.beginPath();
    g.ellipse(x, y, s * (1 + r() * 0.6), s, r() * 3, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(0,0,0,0.25)';
    g.beginPath();
    g.ellipse(x + s * 0.2, y + s * 0.3, s * 0.9, s * 0.6, 0, 0, Math.PI * 2);
    g.fill();
  }
  // Roots near the top.
  g.strokeStyle = 'rgba(30,20,14,0.6)';
  for (let i = 0; i < 40; i++) {
    let x = r() * W;
    let y = r() * H * 0.05;
    g.lineWidth = 0.6 + r() * 1.2;
    g.beginPath();
    g.moveTo(x, y);
    for (let k = 0; k < 8; k++) {
      x += (r() - 0.5) * 10;
      y += r() * 9;
      g.lineTo(x, y);
    }
    g.stroke();
  }
  // Grain noise.
  const img = g.getImageData(0, 0, W, H);
  for (let i = 0; i < W * H; i++) {
    const n = (r() - 0.5) * 22;
    img.data[i * 4] += n;
    img.data[i * 4 + 1] += n;
    img.data[i * 4 + 2] += n;
  }
  g.putImageData(img, 0, 0);
  const t = tex(c, true);
  t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/** The back bar seen through the cantina windows: shelves of bottles, a mirror, framed photographs. */
export function barWallTexture(): THREE.CanvasTexture {
  const W = 1024;
  const H = 512;
  const [c, g] = canvas(W, H);
  const r = rng(21);
  // Wallpaper: deep green damask stripes.
  g.fillStyle = '#4a3a24';
  g.fillRect(0, 0, W, H);
  for (let x = 0; x < W; x += 32) {
    g.fillStyle = x % 64 === 0 ? 'rgba(120,90,50,0.35)' : 'rgba(40,30,18,0.3)';
    g.fillRect(x, 0, 16, H);
  }
  // Mirror behind the bar with a warm reflection.
  const mg = g.createLinearGradient(0, 120, 0, 300);
  mg.addColorStop(0, '#8a7a5e');
  mg.addColorStop(1, '#4b3f2c');
  g.fillStyle = mg;
  g.fillRect(260, 110, 500, 190);
  g.strokeStyle = '#c9a25a';
  g.lineWidth = 8;
  g.strokeRect(260, 110, 500, 190);
  // Shelves with bottles.
  for (const sy of [180, 260]) {
    g.fillStyle = '#2a1a10';
    g.fillRect(250, sy, 520, 10);
    for (let x = 270; x < 750; x += 14 + r() * 10) {
      const h = 34 + r() * 30;
      const hue = [
        [60, 120, 50],
        [150, 90, 30],
        [200, 170, 90],
        [90, 40, 30],
        [40, 70, 90],
        [220, 210, 190],
      ][Math.floor(r() * 6)];
      g.fillStyle = `rgb(${hue[0]},${hue[1]},${hue[2]})`;
      g.fillRect(x, sy - h, 9, h);
      g.fillRect(x + 2.5, sy - h - 12, 4, 12);
      g.fillStyle = 'rgba(255,240,200,0.55)';
      g.fillRect(x + 1.5, sy - h + 4, 2, h - 8);
    }
  }
  // Framed photographs and a calendar.
  for (const [x, y, w, h] of [
    [60, 120, 90, 120],
    [170, 150, 60, 80],
    [820, 110, 120, 90],
    [850, 230, 70, 90],
  ]) {
    g.fillStyle = '#c4a46a';
    g.fillRect(x - 6, y - 6, w + 12, h + 12);
    g.fillStyle = '#d8cdb5';
    g.fillRect(x, y, w, h);
    g.fillStyle = 'rgba(60,45,30,0.75)';
    g.beginPath();
    g.ellipse(x + w / 2, y + h * 0.42, w * 0.18, h * 0.2, 0, 0, Math.PI * 2);
    g.fill();
    g.fillRect(x + w * 0.25, y + h * 0.62, w * 0.5, h * 0.38);
  }
  // Wainscot and the bar counter top.
  g.fillStyle = '#3a2414';
  g.fillRect(0, 360, W, 152);
  for (let x = 0; x < W; x += 64) {
    g.strokeStyle = 'rgba(0,0,0,0.4)';
    g.lineWidth = 3;
    g.strokeRect(x + 6, 372, 52, 128);
  }
  return tex(c, true, false);
}

/** Upper-floor rooms: a lamp-lit wall with a picture and a curtain. */
export function roomWallTexture(seed: number, tone: string): THREE.CanvasTexture {
  const W = 256;
  const H = 256;
  const [c, g] = canvas(W, H);
  const r = rng(seed);
  g.fillStyle = tone;
  g.fillRect(0, 0, W, H);
  for (let i = 0; i < 400; i++) {
    g.fillStyle = `rgba(0,0,0,${r() * 0.06})`;
    g.fillRect(r() * W, r() * H, 3, 3);
  }
  g.fillStyle = '#7a5a30';
  g.fillRect(40 + r() * 80, 60, 60, 46);
  g.fillStyle = '#c9b48a';
  g.fillRect(46 + 0, 66, 48, 34);
  const grd = g.createLinearGradient(0, H, 0, 0);
  grd.addColorStop(0, 'rgba(0,0,0,0.5)');
  grd.addColorStop(0.5, 'rgba(0,0,0,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, W, H);
  return tex(c, true, false);
}

/** Half-lowered slatted blinds: dark slats with light between them (alpha = slat). */
export function blindsTexture(): THREE.CanvasTexture {
  const [c, g] = canvas(64, 256);
  g.clearRect(0, 0, 64, 256);
  for (let y = 0; y < 256; y += 10) {
    g.fillStyle = 'rgba(230,215,180,1)';
    g.fillRect(0, y, 64, 7);
    g.fillStyle = 'rgba(160,140,110,1)';
    g.fillRect(0, y + 6, 64, 1);
  }
  g.fillStyle = 'rgba(80,60,40,1)';
  g.fillRect(14, 0, 2, 256);
  g.fillRect(48, 0, 2, 256);
  const t = tex(c, true);
  return t;
}

/** A dance poster pasted on the hotel wall, a little torn and faded. */
export function posterTexture(seed: number, title: string, sub: string, ink: string, paper: string): THREE.CanvasTexture {
  const W = 256;
  const H = 360;
  const [c, g] = canvas(W, H);
  const r = rng(seed);
  g.fillStyle = paper;
  g.fillRect(0, 0, W, H);
  g.fillStyle = ink;
  g.fillRect(14, 14, W - 28, 150);
  // A dancing skeleton silhouette in paper colour on the ink panel.
  g.fillStyle = paper;
  g.beginPath();
  g.arc(W / 2, 54, 20, 0, Math.PI * 2);
  g.fill();
  g.fillRect(W / 2 - 6, 72, 12, 52);
  g.save();
  g.translate(W / 2, 84);
  g.rotate(-0.9);
  g.fillRect(0, -3, 50, 6);
  g.restore();
  g.save();
  g.translate(W / 2, 84);
  g.rotate(-2.3);
  g.fillRect(0, -3, 46, 6);
  g.restore();
  g.save();
  g.translate(W / 2, 122);
  g.rotate(1.1);
  g.fillRect(0, -3, 44, 6);
  g.restore();
  g.save();
  g.translate(W / 2, 122);
  g.rotate(2.2);
  g.fillRect(0, -3, 40, 6);
  g.restore();
  g.fillStyle = ink;
  g.beginPath();
  g.arc(W / 2 - 7, 50, 5, 0, Math.PI * 2);
  g.arc(W / 2 + 7, 50, 5, 0, Math.PI * 2);
  g.fill();
  g.textAlign = 'center';
  g.fillStyle = ink;
  g.font = '700 46px "Cormorant Garamond", Georgia, serif';
  g.fillText(title, W / 2, 218);
  g.font = '600 22px "Cormorant Garamond", Georgia, serif';
  g.fillText(sub, W / 2, 254);
  g.fillRect(40, 272, W - 80, 3);
  g.font = '500 17px "Cormorant Garamond", Georgia, serif';
  g.fillText('orquesta · baile · ofrendas', W / 2, 300);
  // Age: stains, fading, a torn corner.
  for (let i = 0; i < 30; i++) {
    g.fillStyle = `rgba(120,90,50,${r() * 0.12})`;
    g.beginPath();
    g.arc(r() * W, r() * H, 6 + r() * 30, 0, Math.PI * 2);
    g.fill();
  }
  g.globalCompositeOperation = 'destination-out';
  g.beginPath();
  g.moveTo(W, H);
  g.lineTo(W - 70, H);
  g.lineTo(W - 40, H - 30);
  g.lineTo(W - 30, H - 70);
  g.lineTo(W, H - 90);
  g.fill();
  const t = tex(c, true, false);
  return t;
}

/** The engraved brass plate on the plinth. */
export function plateTexture(title = 'Á N I M A S', sub = 'La Última Ola · Noche de Muertos · escala 1:87'): THREE.CanvasTexture {
  const W = 1024;
  const H = 160;
  const [c, g] = canvas(W, H);
  const grd = g.createLinearGradient(0, 0, W, H);
  grd.addColorStop(0, '#9c7a3c');
  grd.addColorStop(0.5, '#d4b26a');
  grd.addColorStop(1, '#8a6a30');
  g.fillStyle = grd;
  g.fillRect(0, 0, W, H);
  // Brushed lines.
  const r = rng(3);
  for (let i = 0; i < 400; i++) {
    g.strokeStyle = `rgba(255,240,200,${r() * 0.08})`;
    g.beginPath();
    const y = r() * H;
    g.moveTo(0, y);
    g.lineTo(W, y + (r() - 0.5) * 4);
    g.stroke();
  }
  g.strokeStyle = 'rgba(50,35,10,0.7)';
  g.lineWidth = 3;
  g.strokeRect(14, 14, W - 28, H - 28);
  g.textAlign = 'center';
  g.fillStyle = 'rgba(40,26,8,0.85)';
  g.font = '600 64px "Cormorant Garamond", Georgia, serif';
  g.fillText(title, W / 2, 82);
  g.font = 'italic 500 30px "Cormorant Garamond", Georgia, serif';
  g.fillText(sub, W / 2, 128);
  return tex(c, true, false);
}

/** A soft round sprite (for smoke, halos and particles). */
export function softSprite(): THREE.CanvasTexture {
  const [c, g] = canvas(128, 128);
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.35, 'rgba(255,255,255,0.45)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  return tex(c, false, false);
}

/** A palm frond seen flat: a rib with leaflets, white on transparent. */
export function frondTexture(): THREE.CanvasTexture {
  const W = 128;
  const H = 512;
  const [c, g] = canvas(W, H);
  const r = rng(9);
  g.clearRect(0, 0, W, H);
  g.strokeStyle = '#fff';
  g.lineCap = 'round';
  g.lineWidth = 5;
  g.beginPath();
  g.moveTo(W / 2, H);
  g.lineTo(W / 2, 0);
  g.stroke();
  for (let y = 8; y < H - 20; y += 9) {
    const t = y / H;
    const len = (W / 2 - 4) * Math.sin(Math.min(1, (1 - t) * 1.25) * Math.PI * 0.95) * (0.8 + r() * 0.2);
    g.lineWidth = 3.2;
    for (const s of [-1, 1]) {
      g.beginPath();
      g.moveTo(W / 2, y + 6);
      g.quadraticCurveTo(W / 2 + s * len * 0.5, y + 2, W / 2 + s * len, y + 14 + r() * 6);
      g.stroke();
    }
  }
  const t = tex(c, true, false);
  return t;
}

/** The face of the moon on the backdrop. */
export function moonTexture(): THREE.CanvasTexture {
  const S = 256;
  const [c, g] = canvas(S, S);
  const r = rng(77);
  g.fillStyle = '#d9d4c4';
  g.fillRect(0, 0, S, S);
  for (let i = 0; i < 14; i++) {
    g.fillStyle = `rgba(110,110,105,${0.2 + r() * 0.25})`;
    g.beginPath();
    g.ellipse(r() * S, r() * S, 15 + r() * 45, 12 + r() * 35, r() * 3, 0, Math.PI * 2);
    g.fill();
  }
  for (let i = 0; i < 120; i++) {
    const x = r() * S;
    const y = r() * S;
    const s = 1 + r() * 6;
    g.strokeStyle = 'rgba(90,90,85,0.35)';
    g.lineWidth = 1;
    g.beginPath();
    g.arc(x, y, s, 0, Math.PI * 2);
    g.stroke();
  }
  return tex(c, true, false);
}

/** Black-and-white cantina floor tiles, a little worn. */
export function checkerTexture(): THREE.CanvasTexture {
  const S = 256;
  const [c, g] = canvas(S, S);
  const r = rng(13);
  const n = 8;
  const s = S / n;
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const dark = (x + y) % 2 === 0;
      const v = dark ? 40 + r() * 15 : 205 + r() * 25;
      g.fillStyle = `rgb(${v},${v * 0.97},${v * 0.9})`;
      g.fillRect(x * s, y * s, s, s);
    }
  g.strokeStyle = 'rgba(60,50,40,0.6)';
  g.lineWidth = 1.5;
  for (let i = 0; i <= n; i++) {
    g.beginPath();
    g.moveTo(i * s, 0);
    g.lineTo(i * s, S);
    g.moveTo(0, i * s);
    g.lineTo(S, i * s);
    g.stroke();
  }
  return tex(c, true);
}

/** Talavera-style glazed tiles for the cantina's base band: cobalt and white with a yellow centre. */
export function tileTexture(): THREE.CanvasTexture {
  const S = 256;
  const [c, g] = canvas(S, S);
  const n = 4;
  const s = S / n;
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const cx = x * s + s / 2;
      const cy = y * s + s / 2;
      g.fillStyle = '#e9e2d0';
      g.fillRect(x * s, y * s, s, s);
      g.fillStyle = '#1f3f8a';
      for (let k = 0; k < 4; k++) {
        const a = (k * Math.PI) / 2;
        g.beginPath();
        g.ellipse(cx + Math.cos(a) * s * 0.26, cy + Math.sin(a) * s * 0.26, s * 0.2, s * 0.09, a, 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = '#e0a21c';
      g.beginPath();
      g.arc(cx, cy, s * 0.11, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#1f3f8a';
      for (const [ox, oy] of [
        [0, 0],
        [s, 0],
        [0, s],
        [s, s],
      ]) {
        g.beginPath();
        g.arc(x * s + ox, y * s + oy, s * 0.12, 0, Math.PI * 2);
        g.fill();
      }
      g.strokeStyle = 'rgba(80,70,60,0.5)';
      g.lineWidth = 2;
      g.strokeRect(x * s, y * s, s, s);
    }
  return tex(c, true);
}
