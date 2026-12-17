import * as THREE from 'three';
import { rng } from '../../common';

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function tex(c: HTMLCanvasElement, srgb = true, repeat = true): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

/**
 * Palm thatch, one course: bundles of straw laid down the slope (v runs down the roof), weathered grey-gold on
 * top, with a ragged fringe of strands at the bottom of the course (cut out by alpha).
 */
export function thatchTexture(): THREE.CanvasTexture {
  const W = 512;
  const H = 512;
  const [c, g] = canvas(W, H);
  const r = rng(77);
  g.fillStyle = '#a8865a';
  g.fillRect(0, 0, W, H);
  // Thousands of strands, slightly wavy, mostly vertical (down the slope).
  for (let i = 0; i < 5200; i++) {
    const x = r() * W;
    const y = r() * H * 0.9 - 40;
    const len = 60 + r() * 220;
    const l = 38 + r() * 36;
    const hue = 32 + r() * 12;
    const sat = 26 + r() * 22;
    g.strokeStyle = `hsla(${hue},${sat}%,${l}%,${0.35 + r() * 0.5})`;
    g.lineWidth = 0.8 + r() * 2.2;
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + (r() - 0.5) * 14, y + len / 2, x + (r() - 0.5) * 22, y + len);
    g.stroke();
  }
  // Darker gaps between bundles.
  for (let i = 0; i < 26; i++) {
    const x = r() * W;
    g.fillStyle = `rgba(40,28,14,${0.08 + r() * 0.14})`;
    g.fillRect(x, 0, 2 + r() * 4, H);
  }
  // The ragged fringe: strands hanging past the course's edge, everything below them transparent.
  const id = g.getImageData(0, 0, W, H);
  const d = id.data;
  const cut: number[] = [];
  for (let x = 0; x < W; x++) cut.push(H * 0.56 + Math.pow(r(), 1.4) * H * 0.42 + Math.sin(x * 0.37) * 8 + Math.sin(x * 0.051) * 18);
  // smooth the cut a little so strands are a few pixels wide
  for (let x = 1; x < W - 1; x++) cut[x] = cut[x] * 0.5 + (cut[x - 1] + cut[x + 1]) * 0.25;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      if (y > cut[x]) d[i + 3] = 0;
      else {
        // ends of the strands darker and frayed
        const k = Math.max(0, 1 - (cut[x] - y) / 70);
        d[i] *= 1 - k * 0.3;
        d[i + 1] *= 1 - k * 0.33;
        d[i + 2] *= 1 - k * 0.38;
        d[i + 3] = 255;
      }
    }
  g.putImageData(id, 0, 0);
  const t = tex(c);
  t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/** Old handmade bricks, irregular, with soot blackening toward the top. */
export function brickTexture(): THREE.CanvasTexture {
  const W = 512;
  const H = 512;
  const [c, g] = canvas(W, H);
  const r = rng(12);
  g.fillStyle = '#4a3a30';
  g.fillRect(0, 0, W, H);
  const bh = 32;
  const bw = 96;
  for (let row = 0; row < H / bh; row++) {
    const off = (row % 2) * (bw / 2);
    for (let x = -bw; x < W + bw; x += bw) {
      const l = 30 + r() * 14;
      g.fillStyle = `hsl(${12 + r() * 10},${38 + r() * 18}%,${l}%)`;
      const jx = (r() - 0.5) * 4;
      g.fillRect(x + off + 3 + jx, row * bh + 3, bw - 6, bh - 6);
      // spalls and specks
      for (let k = 0; k < 8; k++) {
        g.fillStyle = `rgba(${r() > 0.5 ? '255,230,200' : '20,10,5'},${r() * 0.15})`;
        g.fillRect(x + off + r() * bw, row * bh + r() * bh, 2 + r() * 6, 2 + r() * 4);
      }
    }
  }
  // soot toward the top
  const grd = g.createLinearGradient(0, 0, 0, H);
  grd.addColorStop(0, 'rgba(10,6,4,0.55)');
  grd.addColorStop(0.5, 'rgba(10,6,4,0.12)');
  grd.addColorStop(1, 'rgba(10,6,4,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, W, H);
  return tex(c);
}

/** A spray of mesquite leaves: a stalk with paired feathery leaflets, cut out by alpha. */
export function mesquiteTexture(): THREE.CanvasTexture {
  const W = 256;
  const H = 256;
  const [c, g] = canvas(W, H);
  const r = rng(33);
  g.clearRect(0, 0, W, H);
  for (let s = 0; s < 5; s++) {
    const a = -Math.PI / 2 + (s - 2) * 0.42 + (r() - 0.5) * 0.2;
    const len = 90 + r() * 30;
    const x0 = W / 2;
    const y0 = H - 6;
    g.strokeStyle = 'rgba(70,60,40,1)';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(x0, y0);
    const x1 = x0 + Math.cos(a) * len;
    const y1 = y0 + Math.sin(a) * len;
    g.lineTo(x1, y1);
    g.stroke();
    for (let k = 4; k < 22; k++) {
      const t = k / 22;
      const px = x0 + (x1 - x0) * t;
      const py = y0 + (y1 - y0) * t;
      for (const side of [-1, 1]) {
        const la = a + side * (1.25 - t * 0.3);
        const ll = 10 + (1 - Math.abs(t - 0.55)) * 8;
        g.fillStyle = `hsl(${70 + r() * 20},${28 + r() * 16}%,${36 + r() * 16}%)`;
        g.beginPath();
        g.ellipse(px + Math.cos(la) * ll * 0.5, py + Math.sin(la) * ll * 0.5, ll * 0.5, 2.2, la, 0, Math.PI * 2);
        g.fill();
      }
    }
  }
  const t = tex(c, true, false);
  return t;
}

/** A faded label for the clay jugs and bottles: a hand-lettered name over a little agave. */
export function labelTexture(name: string): THREE.CanvasTexture {
  const [c, g] = canvas(256, 128);
  g.fillStyle = '#e8dcc0';
  g.fillRect(0, 0, 256, 128);
  g.strokeStyle = '#6a2a18';
  g.lineWidth = 4;
  g.strokeRect(8, 8, 240, 112);
  g.fillStyle = '#3a5a3a';
  for (let k = 0; k < 7; k++) {
    g.beginPath();
    const a = -Math.PI / 2 + (k - 3) * 0.32;
    g.moveTo(128, 96);
    g.lineTo(128 + Math.cos(a - 0.08) * 30, 96 + Math.sin(a - 0.08) * 30);
    g.lineTo(128 + Math.cos(a) * 40, 96 + Math.sin(a) * 40);
    g.fill();
  }
  g.fillStyle = '#6a2a18';
  g.font = 'italic 600 30px "Cormorant Garamond", Georgia, serif';
  g.textAlign = 'center';
  g.fillText(name, 128, 46);
  return tex(c, true, false);
}

/** Fermenting must seen from above: brown liquor under a skin of beige foam and floating fibre. */
export function foamTexture(): THREE.CanvasTexture {
  const W = 256;
  const [c, g] = canvas(W, W);
  const r = rng(91);
  g.fillStyle = '#5a3a1e';
  g.fillRect(0, 0, W, W);
  // fibre strands
  for (let i = 0; i < 260; i++) {
    g.strokeStyle = `rgba(${150 + r() * 60},${110 + r() * 50},${60 + r() * 30},${0.3 + r() * 0.4})`;
    g.lineWidth = 1 + r() * 2;
    const x = r() * W;
    const y = r() * W;
    const a = r() * 6.28;
    const l = 6 + r() * 26;
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + Math.cos(a + 0.5) * l * 0.5, y + Math.sin(a + 0.5) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l);
    g.stroke();
  }
  // foam: clusters of bubbles
  for (let k = 0; k < 40; k++) {
    const cx = r() * W;
    const cy = r() * W;
    const rad = 10 + r() * 40;
    for (let i = 0; i < rad * 3; i++) {
      const a = r() * 6.28;
      const d = Math.sqrt(r()) * rad;
      const br = 1 + r() * 4;
      const l = 62 + r() * 22;
      g.fillStyle = `hsla(36,${30 + r() * 20}%,${l}%,${0.5 + r() * 0.4})`;
      g.beginPath();
      g.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, br, 0, 6.28);
      g.fill();
      g.strokeStyle = 'rgba(80,50,20,0.35)';
      g.lineWidth = 0.6;
      g.stroke();
    }
  }
  return tex(c);
}

/** A small sepia photograph in a frame: a figure in a hat before a field (for the offering). */
export function photoTexture(): THREE.CanvasTexture {
  const [c, g] = canvas(96, 128);
  g.fillStyle = '#3a2416';
  g.fillRect(0, 0, 96, 128);
  const grd = g.createLinearGradient(0, 10, 0, 118);
  grd.addColorStop(0, '#d8c4a0');
  grd.addColorStop(1, '#8a6a48');
  g.fillStyle = grd;
  g.fillRect(10, 10, 76, 108);
  g.fillStyle = '#5a4030';
  g.beginPath();
  g.ellipse(48, 52, 13, 15, 0, 0, Math.PI * 2);
  g.fill();
  g.fillRect(20, 36, 56, 5);
  g.beginPath();
  g.moveTo(26, 118);
  g.quadraticCurveTo(48, 60, 70, 118);
  g.fill();
  return tex(c, true, false);
}

/**
 * The board over the gate: weathered planks, the name hand-lettered in oxblood with a mustard shadow, a line of
 * smaller lettering under it, and a painted agave either side.
 */
export function signTexture(): THREE.CanvasTexture {
  const W = 1024;
  const H = 256;
  const [c, g] = canvas(W, H);
  const r = rng(907);
  // planks: three boards, grain, gaps
  for (let k = 0; k < 3; k++) {
    const y0 = (k * H) / 3;
    g.fillStyle = `hsl(${30 + r() * 6},${22 + r() * 8}%,${58 + r() * 8}%)`;
    g.fillRect(0, y0, W, H / 3);
    for (let i = 0; i < 90; i++) {
      g.strokeStyle = `hsla(28,30%,${30 + r() * 25}%,${0.12 + r() * 0.2})`;
      g.lineWidth = 0.6 + r() * 1.6;
      const y = y0 + r() * (H / 3);
      g.beginPath();
      g.moveTo(0, y);
      g.bezierCurveTo(W * 0.3, y + (r() - 0.5) * 8, W * 0.7, y + (r() - 0.5) * 8, W, y + (r() - 0.5) * 6);
      g.stroke();
    }
    g.fillStyle = 'rgba(40,24,12,0.7)';
    g.fillRect(0, y0, W, 3);
  }
  // whitewash, mostly worn away
  for (let i = 0; i < 220; i++) {
    g.fillStyle = `rgba(236,226,206,${0.05 + r() * 0.12})`;
    g.fillRect(r() * W, r() * H, 20 + r() * 120, 4 + r() * 18);
  }
  // the lettering
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '600 104px "Cormorant Garamond", Georgia, serif';
  g.fillStyle = 'rgba(196,140,40,0.9)';
  g.fillText('PALENQUE DE LA LOMA', W / 2 + 4, H * 0.42 + 4);
  g.fillStyle = '#6a1a16';
  g.fillText('PALENQUE DE LA LOMA', W / 2, H * 0.42);
  g.font = 'italic 500 40px "Cormorant Garamond", Georgia, serif';
  g.fillStyle = '#3a2a1e';
  g.fillText('mezcal de olla y cobre  ·  hecho a mano', W / 2, H * 0.8);
  // painted agaves at either end
  for (const cx of [62, W - 62]) {
    for (let i = 0; i < 9; i++) {
      const a = -Math.PI / 2 + (i - 4) * 0.32;
      g.strokeStyle = '#3a5a50';
      g.lineWidth = 9 - Math.abs(i - 4);
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(cx, H * 0.78);
      g.quadraticCurveTo(cx + Math.cos(a) * 30, H * 0.78 + Math.sin(a) * 40, cx + Math.cos(a) * 52, H * 0.78 + Math.sin(a) * 92);
      g.stroke();
    }
  }
  // flaking and dirt
  const id = g.getImageData(0, 0, W, H);
  const d = id.data;
  for (let i = 0; i < d.length; i += 4) {
    const x = (i / 4) % W;
    const y = Math.floor(i / 4 / W);
    const n = Math.sin(x * 0.071 + y * 0.13) * Math.sin(x * 0.023 - y * 0.05) + (r() - 0.5) * 0.3;
    if (n > 0.62) {
      d[i] = d[i] * 0.55 + 70;
      d[i + 1] = d[i + 1] * 0.55 + 50;
      d[i + 2] = d[i + 2] * 0.55 + 34;
    }
    const k = 0.86 + 0.14 * Math.sin(y * 0.02) + (r() - 0.5) * 0.06;
    d[i] *= k;
    d[i + 1] *= k;
    d[i + 2] *= k;
  }
  g.putImageData(id, 0, 0);
  return tex(c, true, false);
}
