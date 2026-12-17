import { THREE } from '../../common';

const SERIF = '"Cormorant Garamond", Georgia, "DejaVu Serif", serif';
const SANS = 'Carlito, "Arial Narrow", Arial, "DejaVu Sans", sans-serif';
const CHALK = 'Caveat, "Comic Sans MS", "Segoe Print", cursive';

/** A region of the atlas, in UV space (v up). */
export interface Region {
  u0: number;
  v0: number;
  u1: number;
  v1: number;
  /** Width / height of the painted region. */
  aspect: number;
}

export interface Atlas {
  texture: THREE.CanvasTexture;
  name: Region;
  clock: Region;
  dial: Region;
  signs: Record<string, Region>;
  slates: Region[];
  street: Region;
  truck: Region;
  door: Region;
}

const W = 2048;
const H = 2048;

function region(x: number, y: number, w: number, h: number): Region {
  return { u0: x / W, u1: (x + w) / W, v0: 1 - (y + h) / H, v1: 1 - y / H, aspect: w / h };
}

/** Speckle and chips: old enamel and painted wood are never clean. */
function wear(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, n: number, colors: string[], r: () => number): void {
  for (let i = 0; i < n; i++) {
    g.fillStyle = colors[Math.floor(r() * colors.length)];
    g.globalAlpha = 0.25 + r() * 0.6;
    const cx = x + r() * w;
    const cy = y + (r() < 0.6 ? (r() < 0.5 ? r() * h * 0.15 : h - r() * h * 0.15) : r() * h);
    g.beginPath();
    g.ellipse(cx, cy, 1 + r() * 4, 1 + r() * 3, r() * 3, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
}

function fitText(g: CanvasRenderingContext2D, text: string, font: (px: number) => string, maxW: number, px: number): number {
  let p = px;
  g.font = font(p);
  while (g.measureText(text).width > maxW && p > 8) {
    p -= 2;
    g.font = font(p);
  }
  return p;
}

/** An enamel sign: rounded plate, a border line, letters, the odd chip down to the black iron. */
function enamel(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, text: string, sub: string, bg: string, ink: string, line: string, r: () => number): void {
  g.save();
  g.fillStyle = '#1b1a18';
  g.fillRect(x, y, w, h);
  const pad = 6;
  g.fillStyle = bg;
  g.beginPath();
  g.roundRect(x + pad, y + pad, w - pad * 2, h - pad * 2, 18);
  g.fill();
  g.strokeStyle = line;
  g.lineWidth = 5;
  g.beginPath();
  g.roundRect(x + 18, y + 16, w - 36, h - 32, 10);
  g.stroke();
  g.fillStyle = ink;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const main = sub ? h * 0.42 : h * 0.55;
  fitText(g, text, (p) => `700 ${p}px ${SANS}`, w - 70, main);
  g.fillText(text, x + w / 2, y + (sub ? h * 0.42 : h * 0.52));
  if (sub) {
    fitText(g, sub, (p) => `600 ${p}px ${SANS}`, w - 110, h * 0.17);
    g.fillText(sub, x + w / 2, y + h * 0.76);
  }
  // A highlight across the glaze, then chips.
  const grd = g.createLinearGradient(x, y, x, y + h);
  grd.addColorStop(0, 'rgba(255,255,255,0.10)');
  grd.addColorStop(0.5, 'rgba(255,255,255,0)');
  grd.addColorStop(1, 'rgba(0,0,0,0.12)');
  g.fillStyle = grd;
  g.fillRect(x, y, w, h);
  wear(g, x + 4, y + 4, w - 8, h - 8, 26, ['#1b1a18', '#3a2a1c', '#5a3a22'], r);
  g.restore();
}

function slate(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, lines: [string, string][], r: () => number): void {
  g.save();
  g.fillStyle = '#6b4a2c';
  g.fillRect(x, y, w, h);
  g.fillStyle = '#1d2220';
  g.fillRect(x + 10, y + 10, w - 20, h - 20);
  // smeared chalk dust
  for (let i = 0; i < 40; i++) {
    g.fillStyle = `rgba(220,220,210,${0.02 + r() * 0.04})`;
    g.beginPath();
    g.ellipse(x + 10 + r() * (w - 20), y + 10 + r() * (h - 20), 10 + r() * 40, 4 + r() * 10, r() * 3, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = '#ecebe2';
  g.textBaseline = 'middle';
  const lh = (h - 30) / lines.length;
  lines.forEach(([a, b], i) => {
    const cy = y + 18 + lh * (i + 0.5);
    g.textAlign = 'left';
    g.font = `700 ${Math.floor(lh * 0.62)}px ${CHALK}`;
    g.fillText(a, x + 22, cy);
    g.textAlign = 'right';
    g.fillStyle = i === 0 ? '#ffd36a' : '#ecebe2';
    g.fillText(b, x + w - 22, cy);
    g.fillStyle = '#ecebe2';
  });
  g.restore();
}

/** Everything painted in the market on one texture, so all its signs draw as one. */
export function paintAtlas(rng: () => number): Atlas {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  g.fillStyle = '#222';
  g.fillRect(0, 0, W, H);
  const r = rng;

  // The hall's name, in raised cast letters on a green-painted iron board with gilt lines.
  {
    const [x, y, w, h] = [0, 0, 1536, 192];
    const grd = g.createLinearGradient(0, y, 0, y + h);
    grd.addColorStop(0, '#1f3a30');
    grd.addColorStop(1, '#14271f');
    g.fillStyle = grd;
    g.fillRect(x, y, w, h);
    g.strokeStyle = '#c9a24a';
    g.lineWidth = 6;
    g.strokeRect(x + 14, y + 14, w - 28, h - 28);
    g.lineWidth = 2;
    g.strokeRect(x + 26, y + 26, w - 52, h - 52);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const text = 'MERCADO  DEL  ALBA';
    fitText(g, text, (p) => `700 ${p}px ${SERIF}`, w - 260, 118);
    g.fillStyle = '#0b1410';
    g.fillText(text, x + w / 2 + 3, y + h / 2 + 6);
    g.fillStyle = '#e8cf86';
    g.fillText(text, x + w / 2, y + h / 2 + 2);
    g.font = `600 40px ${SERIF}`;
    g.fillText('· MCMXI ·', x + 110, y + h / 2 + 2);
    g.fillText('· FLORES ·', x + w - 116, y + h / 2 + 2);
    wear(g, x, y, w, h, 60, ['#0b1410', '#4a3a24'], r);
  }

  // The clock: a white enamel dial with Roman hours and a sunburst centre.
  {
    const [x, y, s] = [1536, 0, 256];
    const cx = x + s / 2;
    const cy = y + s / 2;
    g.fillStyle = '#1b1a18';
    g.fillRect(x, y, s, s);
    g.fillStyle = '#f1ead8';
    g.beginPath();
    g.arc(cx, cy, s * 0.47, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#1b1a18';
    g.lineWidth = 3;
    g.beginPath();
    g.arc(cx, cy, s * 0.42, 0, Math.PI * 2);
    g.stroke();
    const numerals = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
    g.fillStyle = '#1b1a18';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `700 22px ${SERIF}`;
    numerals.forEach((n, i) => {
      const a = (i / 12) * Math.PI * 2;
      g.save();
      g.translate(cx + Math.sin(a) * s * 0.34, cy - Math.cos(a) * s * 0.34);
      g.rotate(a);
      g.fillText(n, 0, 0);
      g.restore();
    });
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * Math.PI * 2;
      const r0 = s * (i % 5 === 0 ? 0.4 : 0.415);
      g.lineWidth = i % 5 === 0 ? 3 : 1.5;
      g.beginPath();
      g.moveTo(cx + Math.sin(a) * r0, cy - Math.cos(a) * r0);
      g.lineTo(cx + Math.sin(a) * s * 0.43, cy - Math.cos(a) * s * 0.43);
      g.stroke();
    }
    g.fillStyle = '#c9a24a';
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      g.beginPath();
      g.moveTo(cx, cy);
      g.lineTo(cx + Math.sin(a - 0.08) * s * 0.12, cy - Math.cos(a - 0.08) * s * 0.12);
      g.lineTo(cx + Math.sin(a + 0.08) * s * 0.12, cy - Math.cos(a + 0.08) * s * 0.12);
      g.fill();
    }
    g.font = `600 14px ${SERIF}`;
    g.fillStyle = '#1b1a18';
    g.fillText('ALBA', cx, cy + s * 0.2);
  }

  // A scale's dial.
  {
    const [x, y, s] = [1792, 0, 128];
    const cx = x + s / 2;
    const cy = y + s / 2;
    g.fillStyle = '#c8c3b6';
    g.fillRect(x, y, s, s);
    g.fillStyle = '#f4f0e4';
    g.beginPath();
    g.arc(cx, cy, s * 0.46, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#222';
    for (let i = 0; i < 40; i++) {
      const a = -Math.PI * 0.8 + (i / 39) * Math.PI * 1.6;
      g.lineWidth = i % 5 === 0 ? 2 : 1;
      const r0 = s * (i % 5 === 0 ? 0.33 : 0.37);
      g.beginPath();
      g.moveTo(cx + Math.sin(a) * r0, cy - Math.cos(a) * r0);
      g.lineTo(cx + Math.sin(a) * s * 0.42, cy - Math.cos(a) * s * 0.42);
      g.stroke();
    }
    g.fillStyle = '#b02a20';
    g.font = `700 13px ${SANS}`;
    g.textAlign = 'center';
    g.fillText('10 kg', cx, cy + s * 0.24);
    g.strokeStyle = '#b02a20';
    g.lineWidth = 2.5;
    g.beginPath();
    g.moveTo(cx, cy);
    g.lineTo(cx + s * 0.28, cy - s * 0.18);
    g.stroke();
  }

  // Stall signs (512 × 128 slots, two columns).
  const specs: [string, string, string, string, string, string][] = [
    ['rosaura', 'FLORES ROSAURA', 'puesto 3 · desde 1952', '#1f4fa0', '#f4efe2', '#d8382e'],
    ['garza', 'LA GARZA BLANCA', 'nube · statice · gladiola', '#1f6b45', '#f6f1e4', '#f6f1e4'],
    ['cempoal', 'EL CEMPOAL DORADO', 'cempasúchil por mayoreo', '#e3a724', '#3a2412', '#3a2412'],
    ['talamantes', 'HNOS. TALAMANTES', 'flor de temporada', '#b8312a', '#fbf3e0', '#fbf3e0'],
    ['nube', 'NUBE MORADA', 'puesto 9', '#5b2f86', '#f7d75a', '#f7d75a'],
    ['rocio', 'FLORERÍA EL ROCÍO', 'arreglos · coronas', '#f1ece0', '#1e4c8c', '#1e4c8c'],
    ['atole', 'ATOLES LA DESVELADA', 'champurrado · tamales', '#7a1f1c', '#fbe8c0', '#e8b23a'],
    ['truck', 'HUERTAS EL CERRILLO', 'fletes · flor de corte', '#e7dcc2', '#2c4a63', '#a3352a'],
    ['door', 'ENTRADA DE CARGA', 'no estacionarse', '#f3efe3', '#a3352a', '#a3352a'],
    ['mayoreo', 'MAYOREO Y MENUDEO', '', '#264f8a', '#f6f0df', '#f6f0df'],
  ];
  const signs: Record<string, Region> = {};
  specs.forEach(([key, text, sub, bg, ink, line], i) => {
    const x = (i % 2) * 512;
    const y = 256 + Math.floor(i / 2) * 128;
    enamel(g, x, y, 512, 128, text, sub, bg, ink, line, r);
    signs[key] = region(x, y, 512, 128);
  });

  // Price slates (chalk).
  const slateLines: [string, string][][] = [
    [
      ['Cempasúchil', '$30 manojo'],
      ['Mano de león', '$25'],
      ['Nube', '$40'],
    ],
    [
      ['Statice', '$35'],
      ['Gladiola', '$60 doc.'],
      ['Terciopelo', '$20'],
    ],
    [
      ['Atole', '$15'],
      ['Champurrado', '$18'],
      ['Tamal', '$20'],
    ],
  ];
  const slates = slateLines.map((lines, i) => {
    const x = 1024 + (i % 2) * 320;
    const y = 256 + Math.floor(i / 2) * 224;
    slate(g, x, y, 320, 224, lines, r);
    return region(x, y, 320, 224);
  });

  // A street plate on the corner house: white enamel, blue letters.
  {
    const [x, y, w, h] = [1024, 736, 512, 128];
    enamel(g, x, y, w, h, 'CALLE DE LAS GARZAS', '', '#f3efe3', '#203f7a', '#203f7a', r);
  }
  const street = region(1024, 736, 512, 128);

  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return { texture, name: region(0, 0, 1536, 192), clock: region(1536, 0, 256, 256), dial: region(1792, 0, 128, 128), signs, slates, street, truck: signs.truck, door: signs.door };
}

/** A flat panel mapped to an atlas region: width w, centred, facing +z (and its mirror on the back if asked). */
export function panel(rg: Region, w: number, h = w / rg.aspect, twoSided = false): THREE.BufferGeometry {
  const make = (back: boolean) => {
    const p = new THREE.PlaneGeometry(w, h);
    const uv = p.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, rg.u0 + uv.getX(i) * (rg.u1 - rg.u0), rg.v0 + uv.getY(i) * (rg.v1 - rg.v0));
    if (back) p.rotateY(Math.PI).translate(0, 0, -0.004);
    return p;
  };
  if (!twoSided) return make(false);
  const a = make(false).toNonIndexed();
  const b = make(true).toNonIndexed();
  const merged = new THREE.BufferGeometry();
  for (const k of ['position', 'normal', 'uv']) {
    const A = a.attributes[k] as THREE.BufferAttribute;
    const B = b.attributes[k] as THREE.BufferAttribute;
    const arr = new Float32Array(A.array.length + B.array.length);
    arr.set(A.array as Float32Array);
    arr.set(B.array as Float32Array, A.array.length);
    merged.setAttribute(k, new THREE.BufferAttribute(arr, A.itemSize));
  }
  return merged;
}
