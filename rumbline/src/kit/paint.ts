import * as THREE from 'three';
import { rng } from '../../../animas/src/textures';

/**
 * Painted textures for the islands, drawn in code on canvases: sand, ship's planking, sailcloth, flags, a stern
 * with its name board, netting, leaves. All original designs.
 */

export function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

export function toTexture(c: HTMLCanvasElement, repeat = true, srgb = true): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

/** A tangent-space normal map from a height canvas (grey = height), by central differences. Wraps at the edges. */
export function normalFromHeight(src: HTMLCanvasElement, strength: number): THREE.CanvasTexture {
  const w = src.width;
  const h = src.height;
  const d = src.getContext('2d')!.getImageData(0, 0, w, h).data;
  const [c, g] = canvas(w, h);
  const out = g.createImageData(w, h);
  const H = (x: number, y: number) => d[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const dx = (H(x + 1, y) - H(x - 1, y)) * strength;
      const dy = (H(x, y + 1) - H(x, y - 1)) * strength;
      const l = Math.sqrt(dx * dx + dy * dy + 1);
      const i = (y * w + x) * 4;
      out.data[i] = (-dx / l) * 127.5 + 127.5;
      out.data[i + 1] = (dy / l) * 127.5 + 127.5;
      out.data[i + 2] = (1 / l) * 127.5 + 127.5;
      out.data[i + 3] = 255;
    }
  g.putImageData(out, 0, 0);
  return toTexture(c, true, false);
}

let sandCache: { map: THREE.CanvasTexture; normal: THREE.CanvasTexture } | null = null;

/** Fine beach sand: speckled grains (shell, coral, dark mineral) and soft wind ripples. Tint it with vertex colour. */
export function sandTexture(): { map: THREE.CanvasTexture; normal: THREE.CanvasTexture } {
  if (sandCache) return sandCache;
  const S = 512;
  const r = rng(311);
  const [c, g] = canvas(S, S);
  g.fillStyle = '#c8c8c8';
  g.fillRect(0, 0, S, S);
  for (let i = 0; i < 26000; i++) {
    const v = 150 + r() * 105;
    const tint = r();
    g.fillStyle = tint < 0.04 ? `rgb(${v * 0.55},${v * 0.5},${v * 0.48})` : tint < 0.1 ? `rgb(${v},${v * 0.9},${v * 0.86})` : `rgb(${v},${v},${v})`;
    const s = r() < 0.92 ? 1 : 2;
    g.fillRect(r() * S, r() * S, s, s);
  }
  // Height: ripples across, a little wandering, plus grain.
  const [hc, hg] = canvas(S, S);
  const img = hg.createImageData(S, S);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const u = x / S;
      const v = y / S;
      const wob = Math.sin(u * Math.PI * 2 * 2 + Math.sin(v * Math.PI * 2 * 3) * 0.8) * 0.06;
      const rip = Math.pow(0.5 + 0.5 * Math.sin((v + wob) * Math.PI * 2 * 11), 1.6);
      const n = rip * 0.6 + r() * 0.4;
      const i = (y * S + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = n * 255;
      img.data[i + 3] = 255;
    }
  hg.putImageData(img, 0, 0);
  sandCache = { map: toTexture(c), normal: normalFromHeight(hc, 2.2) };
  return sandCache;
}

/**
 * Ship's planking, laid along u (the hull's length) in strakes along v (its girth): seams, staggered butt joints,
 * trenails, grain and weathering, in greys so vertex colour paints the bands (bottom, wales, topsides, stripe).
 */
export function plankTexture(seed = 5): THREE.CanvasTexture {
  const W = 1024;
  const H = 512;
  const r = rng(seed);
  const [c, g] = canvas(W, H);
  const strakes = 16;
  const sh = H / strakes;
  for (let s = 0; s < strakes; s++) {
    let x = -r() * 200;
    while (x < W) {
      const len = 160 + r() * 220;
      const v = 175 + r() * 50;
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.fillRect(x, s * sh, len, sh);
      // grain
      for (let k = 0; k < 10; k++) {
        const gy = s * sh + r() * sh;
        g.strokeStyle = `rgba(0,0,0,${0.03 + r() * 0.05})`;
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(x, gy);
        g.bezierCurveTo(x + len * 0.3, gy + (r() - 0.5) * 3, x + len * 0.6, gy + (r() - 0.5) * 3, x + len, gy + (r() - 0.5) * 2);
        g.stroke();
      }
      // butt joint and its trenails
      g.fillStyle = 'rgba(20,14,10,0.65)';
      g.fillRect(x + len - 1.5, s * sh, 2, sh);
      g.fillStyle = 'rgba(30,22,16,0.5)';
      for (const ty of [0.3, 0.7]) {
        g.beginPath();
        g.arc(x + len - 7, s * sh + sh * ty, 1.6, 0, Math.PI * 2);
        g.fill();
      }
      x += len;
    }
    // the seam (caulked with pitch)
    g.fillStyle = 'rgba(16,12,8,0.75)';
    g.fillRect(0, s * sh, W, 2);
  }
  // salt and wear: pale blotches, dark streaks running down from the seams
  for (let i = 0; i < 160; i++) {
    g.fillStyle = r() < 0.5 ? `rgba(255,255,255,${0.03 + r() * 0.05})` : `rgba(0,0,0,${0.03 + r() * 0.06})`;
    g.beginPath();
    g.ellipse(r() * W, r() * H, 10 + r() * 40, 3 + r() * 10, 0, 0, Math.PI * 2);
    g.fill();
  }
  return toTexture(c);
}

/** Sailcloth: vertical panels with doubled seams, a reef band, a few patches and weather stains. */
export function sailTexture(seed = 3, patched = 0.5): THREE.CanvasTexture {
  const W = 512;
  const H = 512;
  const r = rng(seed);
  const [c, g] = canvas(W, H);
  g.fillStyle = '#ece4d0';
  g.fillRect(0, 0, W, H);
  // weave
  for (let i = 0; i < 9000; i++) {
    const v = r() < 0.5 ? 255 : 200;
    g.fillStyle = `rgba(${v},${v},${v * 0.95},0.07)`;
    g.fillRect(r() * W, r() * H, 1 + r() * 3, 1);
  }
  const panels = 9;
  for (let p = 1; p < panels; p++) {
    const x = (p / panels) * W;
    g.fillStyle = 'rgba(110,96,70,0.35)';
    g.fillRect(x - 1, 0, 1.5, H);
    g.fillRect(x + 3, 0, 1, H);
  }
  // reef band with its points
  g.fillStyle = 'rgba(150,135,105,0.45)';
  g.fillRect(0, H * 0.22, W, 6);
  g.fillStyle = 'rgba(90,76,52,0.7)';
  for (let x = 12; x < W; x += 26) g.fillRect(x, H * 0.22 - 4, 2, 14);
  // patches
  for (let i = 0; i < Math.round(patched * 6); i++) {
    const x = r() * (W - 80);
    const y = H * 0.3 + r() * (H * 0.6);
    const w = 30 + r() * 50;
    const h = 24 + r() * 40;
    g.fillStyle = r() < 0.5 ? '#d8cbb0' : '#e8dcc0';
    g.fillRect(x, y, w, h);
    g.strokeStyle = 'rgba(90,76,52,0.6)';
    g.setLineDash([3, 3]);
    g.strokeRect(x + 2, y + 2, w - 4, h - 4);
    g.setLineDash([]);
  }
  // weather stains from the yard and the foot
  const grad = g.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, 'rgba(80,70,50,0.18)');
  grad.addColorStop(0.15, 'rgba(80,70,50,0)');
  grad.addColorStop(0.85, 'rgba(80,70,50,0)');
  grad.addColorStop(1, 'rgba(70,60,45,0.25)');
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);
  // bolt rope round the edge
  g.strokeStyle = 'rgba(90,76,52,0.8)';
  g.lineWidth = 6;
  g.strokeRect(0, 0, W, H);
  return toTexture(c, false);
}

/** Torn rags of sail: the cloth with ragged holes (alpha), for a wreck. */
export function ragTexture(seed = 9): THREE.CanvasTexture {
  const base = sailTexture(seed, 0.8).image as HTMLCanvasElement;
  const [c, g] = canvas(base.width, base.height);
  g.drawImage(base, 0, 0);
  const r = rng(seed + 1);
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 9; i++) {
    const x = r() * c.width;
    const y = c.height * (0.3 + r() * 0.75);
    g.beginPath();
    g.moveTo(x, y);
    for (let k = 0; k < 9; k++) g.lineTo(x + (r() - 0.5) * 220, y + (r() - 0.5) * 180);
    g.closePath();
    g.fill();
  }
  // a ragged foot
  g.beginPath();
  g.moveTo(0, c.height);
  for (let x = 0; x <= c.width; x += 16) g.lineTo(x, c.height - 40 - r() * 140);
  g.lineTo(c.width, c.height);
  g.fill();
  return toTexture(c, false);
}

export type FlagKind = 'pirate' | 'pennant' | 'house';

/**
 * Flags, all invented. 'pirate': a grinning skull wearing a knotted kerchief, over two crossed oars, on black.
 * 'pennant': a long swallow-tailed streamer, sea-green with a gold sun. 'house': a trading house's flag, a gold
 * anchor in a ring on deep blue with a cream border.
 */
export function flagTexture(kind: FlagKind): THREE.CanvasTexture {
  const W = 512;
  const H = kind === 'pennant' ? 128 : 320;
  const [c, g] = canvas(W, H);
  if (kind === 'pirate') {
    g.fillStyle = '#0e0d0c';
    g.fillRect(0, 0, W, H);
    const cx = W * 0.5;
    const cy = H * 0.42;
    g.strokeStyle = '#efe8d8';
    g.fillStyle = '#efe8d8';
    // crossed oars, blades out
    for (const s of [-1, 1]) {
      g.save();
      g.translate(cx, cy + 40);
      g.rotate(s * 0.62);
      g.fillRect(-150, -6, 300, 12);
      g.beginPath();
      g.ellipse(150, 0, 34, 16, 0, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }
    // the skull: round dome, wide cheeks, a cheeky grin
    g.beginPath();
    g.ellipse(cx, cy - 6, 62, 56, 0, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.roundRect(cx - 40, cy + 28, 80, 40, 10);
    g.fill();
    // kerchief over the crown, knotted at the side, its tails flying
    g.fillStyle = '#b82a26';
    g.beginPath();
    g.ellipse(cx, cy - 30, 66, 36, 0, Math.PI, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.moveTo(cx + 58, cy - 26);
    g.lineTo(cx + 104, cy - 46);
    g.lineTo(cx + 96, cy - 18);
    g.lineTo(cx + 110, cy - 6);
    g.lineTo(cx + 62, cy - 12);
    g.fill();
    g.fillStyle = '#efe8d8';
    for (let i = 0; i < 5; i++) {
      g.beginPath();
      g.arc(cx - 40 + i * 20, cy - 42 + (i % 2) * 6, 4, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = '#0e0d0c';
    // eyes (one winking), nose, the grin
    g.beginPath();
    g.ellipse(cx - 24, cy + 2, 15, 13, 0, 0, Math.PI * 2);
    g.fill();
    g.fillRect(cx + 10, cy + 2, 30, 6);
    g.beginPath();
    g.moveTo(cx, cy + 16);
    g.lineTo(cx - 7, cy + 28);
    g.lineTo(cx + 7, cy + 28);
    g.fill();
    g.lineWidth = 4;
    g.strokeStyle = '#0e0d0c';
    g.beginPath();
    g.arc(cx, cy + 30, 30, 0.25, Math.PI - 0.25);
    g.stroke();
    for (let i = -2; i <= 2; i++) {
      g.beginPath();
      g.moveTo(cx + i * 11, cy + 44);
      g.lineTo(cx + i * 11, cy + 62);
      g.stroke();
    }
  } else if (kind === 'pennant') {
    g.clearRect(0, 0, W, H);
    g.fillStyle = '#1f8a78';
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(W, H * 0.3);
    g.lineTo(W * 0.86, H * 0.5);
    g.lineTo(W, H * 0.7);
    g.lineTo(0, H);
    g.closePath();
    g.fill();
    g.fillStyle = '#f0c048';
    g.beginPath();
    g.arc(H * 0.55, H * 0.5, H * 0.26, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#f0c048';
    g.lineWidth = 5;
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2;
      g.beginPath();
      g.moveTo(H * 0.55 + Math.cos(a) * H * 0.31, H * 0.5 + Math.sin(a) * H * 0.31);
      g.lineTo(H * 0.55 + Math.cos(a) * H * 0.43, H * 0.5 + Math.sin(a) * H * 0.43);
      g.stroke();
    }
  } else {
    g.fillStyle = '#e8dcc0';
    g.fillRect(0, 0, W, H);
    g.fillStyle = '#1c3460';
    g.fillRect(22, 22, W - 44, H - 44);
    const cx = W / 2;
    const cy = H / 2;
    g.strokeStyle = '#e2b64a';
    g.fillStyle = '#e2b64a';
    g.lineWidth = 12;
    g.beginPath();
    g.arc(cx, cy, 96, 0, Math.PI * 2);
    g.stroke();
    g.lineWidth = 14;
    g.beginPath();
    g.moveTo(cx, cy - 62);
    g.lineTo(cx, cy + 56);
    g.stroke();
    g.beginPath();
    g.moveTo(cx - 34, cy - 34);
    g.lineTo(cx + 34, cy - 34);
    g.stroke();
    g.beginPath();
    g.arc(cx, cy - 72, 12, 0, Math.PI * 2);
    g.lineWidth = 7;
    g.stroke();
    g.lineWidth = 12;
    g.beginPath();
    g.arc(cx, cy + 6, 52, 0.25, Math.PI - 0.25);
    g.stroke();
  }
  // a little grime and fraying at the fly
  const r = rng(kind.length * 17);
  for (let i = 0; i < 400; i++) {
    g.fillStyle = `rgba(0,0,0,${r() * 0.08})`;
    g.fillRect(r() * W, r() * H, 2, 2);
  }
  return toTexture(c, false);
}

/**
 * A ship's stern: carved rail, the windows of the great cabin and its name board. Unlit, the glass is dark; lit, it
 * is cut away (alpha 0), so draw it with alphaTest and put a glow behind (buildShip does).
 */
export function sternTexture(name: string, o: { paint: string; trim: string; lit?: boolean; windows?: number }): THREE.CanvasTexture {
  const W = 512;
  const H = 512;
  const [c, g] = canvas(W, H);
  g.fillStyle = o.paint;
  g.fillRect(0, 0, W, H);
  // planks across
  for (let y = 0; y < H; y += 26) {
    g.fillStyle = 'rgba(0,0,0,0.25)';
    g.fillRect(0, y, W, 2);
  }
  // carved rail along the top and a moulding under the windows
  g.fillStyle = o.trim;
  g.fillRect(0, 0, W, 26);
  g.fillRect(0, H * 0.52, W, 16);
  for (let x = 10; x < W; x += 36) {
    g.beginPath();
    g.arc(x, 13, 8, 0, Math.PI * 2);
    g.fillStyle = 'rgba(0,0,0,0.25)';
    g.fill();
  }
  // windows
  const n = o.windows ?? 5;
  const ww = (W - 60) / n - 14;
  for (let i = 0; i < n; i++) {
    const x = 30 + i * (ww + 14) + 7;
    const y = H * 0.16;
    const h = H * 0.3;
    g.fillStyle = o.trim;
    g.fillRect(x - 6, y - 6, ww + 12, h + 12);
    // lit: the glass is cut away (alpha), so a glow set just behind the board shows through it
    if (o.lit) g.clearRect(x, y, ww, h);
    else {
      g.fillStyle = '#1a2228';
      g.fillRect(x, y, ww, h);
    }
    g.fillStyle = o.trim;
    g.fillRect(x + ww / 2 - 2, y, 4, h);
    for (let k = 1; k < 3; k++) g.fillRect(x, y + (h * k) / 3 - 2, ww, 4);
    if (!o.lit) {
      g.fillStyle = 'rgba(200,220,230,0.18)';
      g.fillRect(x + 3, y + 3, ww * 0.35, h * 0.3);
    }
  }
  // name board
  g.fillStyle = '#16100c';
  g.fillRect(W * 0.12, H * 0.66, W * 0.76, H * 0.14);
  g.fillStyle = '#e8c060';
  g.font = `600 ${Math.round(H * 0.085)}px "Cormorant Garamond", Georgia, serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(name.toUpperCase(), W / 2, H * 0.735, W * 0.72);
  // weathering streaks
  const r = rng(name.length * 31 + 7);
  for (let i = 0; i < 40; i++) {
    g.fillStyle = `rgba(0,0,0,${0.05 + r() * 0.08})`;
    g.fillRect(r() * W, H * 0.55 + r() * H * 0.2, 2 + r() * 4, 30 + r() * 120);
  }
  return toTexture(c, false);
}

/** Netting: knotted diamond mesh, transparent between the cords. */
export function netTexture(): THREE.CanvasTexture {
  const S = 256;
  const [c, g] = canvas(S, S);
  g.clearRect(0, 0, S, S);
  g.strokeStyle = '#fff';
  g.lineWidth = 3;
  const k = S / 8;
  for (let i = -8; i <= 16; i++) {
    g.beginPath();
    g.moveTo(i * k, 0);
    g.lineTo(i * k + S, S);
    g.stroke();
    g.beginPath();
    g.moveTo(i * k, 0);
    g.lineTo(i * k - S, S);
    g.stroke();
  }
  g.fillStyle = '#fff';
  for (let x = 0; x <= S; x += k / 2)
    for (let y = 0; y <= S; y += k / 2) if (((x + y) / (k / 2)) % 2 === 0) g.fillRect(x - 3, y - 3, 6, 6);
  return toTexture(c, true, true);
}

/** Leaves on transparent ground: 'banana' (a broad torn blade), 'broad' (a rounded sea-grape leaf), 'grass' (blades). */
export function leafTexture(kind: 'banana' | 'broad' | 'grass'): THREE.CanvasTexture {
  const W = kind === 'grass' ? 256 : 128;
  const H = 512;
  const [c, g] = canvas(W, H);
  const r = rng(kind.length * 13);
  g.clearRect(0, 0, W, H);
  g.fillStyle = '#fff';
  g.strokeStyle = '#fff';
  if (kind === 'banana') {
    // the blade, then tears across it from the edges
    g.beginPath();
    g.moveTo(W / 2, H);
    g.bezierCurveTo(W * 0.02, H * 0.75, W * 0.02, H * 0.15, W / 2, 0);
    g.bezierCurveTo(W * 0.98, H * 0.15, W * 0.98, H * 0.75, W / 2, H);
    g.fill();
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 7; i++) {
      const y = H * (0.15 + r() * 0.75);
      const s = r() < 0.5 ? -1 : 1;
      g.lineWidth = 2 + r() * 2;
      g.beginPath();
      g.moveTo(W / 2 + s * W * 0.5, y + 10);
      g.lineTo(W / 2 + s * W * (0.08 + r() * 0.2), y);
      g.stroke();
    }
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = 'rgba(0,0,0,0.25)';
    g.fillRect(W / 2 - 3, 0, 6, H);
    for (let y = 10; y < H; y += 7) {
      g.fillStyle = 'rgba(0,0,0,0.06)';
      g.fillRect(0, y, W, 1);
    }
  } else if (kind === 'broad') {
    g.beginPath();
    g.moveTo(W / 2, H);
    g.lineTo(W / 2 - 4, H * 0.82);
    g.bezierCurveTo(-W * 0.2, H * 0.75, -W * 0.05, H * 0.02, W / 2, H * 0.05);
    g.bezierCurveTo(W * 1.05, H * 0.02, W * 1.2, H * 0.75, W / 2 + 4, H * 0.82);
    g.closePath();
    g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.25)';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(W / 2, H * 0.82);
    g.lineTo(W / 2, H * 0.1);
    g.stroke();
    g.lineWidth = 1.5;
    for (let k = 1; k < 6; k++) {
      const y = H * (0.8 - k * 0.12);
      for (const s of [-1, 1]) {
        g.beginPath();
        g.moveTo(W / 2, y);
        g.quadraticCurveTo(W / 2 + s * W * 0.2, y - 20, W / 2 + s * W * 0.4, y - 50);
        g.stroke();
      }
    }
  } else {
    for (let i = 0; i < 28; i++) {
      const x = W * (0.15 + r() * 0.7);
      const lean = (r() - 0.5) * W * 0.6;
      const top = H * r() * 0.35;
      const w = 4 + r() * 5;
      g.beginPath();
      g.moveTo(x - w, H);
      g.quadraticCurveTo(x + lean * 0.3, H * 0.5, x + lean, top);
      g.quadraticCurveTo(x + lean * 0.3 + w * 0.5, H * 0.5, x + w, H);
      g.fill();
    }
  }
  return toTexture(c, false);
}
