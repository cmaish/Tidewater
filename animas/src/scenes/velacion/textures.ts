import { THREE } from '../../common';

/**
 * The cemetery's lettering, all invented: names, dates and a line for each headstone, and the family names over
 * the two chapels' doors, painted into one atlas of cells as dark carved letters on clear ground.
 */
export interface Epitaph {
  lines: string[];
  /** Big first line (a name) or all small (a plaque). */
  style?: 'stone' | 'plaque' | 'tin';
}

export const EPITAPHS: Epitaph[] = [
  { lines: ['TEÓDULO', 'ARIZMENDI PAZ', '1888 – 1951', 'Q. E. P. D.'] },
  { lines: ['REFUGIO', 'YBARROLA DE CÁZARES', '1902 – 1968', 'siempre en nuestro corazón'] },
  { lines: ['ANGELITO', 'MIRELES OCARANZA', '1930 – 1937'] },
  { lines: ['HERMELINDA', 'SAUCEDA RUVALCABA', '1915 – 1979', 'descanse en paz'] },
  { lines: ['JACINTO', 'BOCANEGRA ULLOA', '1874 – 1940', 'recuerdo de sus hijos'] },
  { lines: ['CELERINA', 'TAPIA ECHAURI', '1921 – 1984'] },
  { lines: ['NICANOR', 'ZUBIETA', '1899 – 1963', 'te extrañamos'] },
  { lines: ['AMPARO', 'LAZCANO VDA. DE TREJO', '1908 – 1990'] },
  { lines: ['BALTAZAR', 'CIENFUEGOS AMAYA', '1867 – 1929'] },
  { lines: ['CONSUELO', 'ARREORTÚA', '1940 – 1958', 'flor del valle'] },
  { lines: ['SEVERIANO', 'URQUIDI MATA', '1912 – 1976', 'Q. E. P. D.'] },
  { lines: ['EUSTOLIA', 'BARRAGÁN OYERVIDES', '1896 – 1970'] },
  { lines: ['PASCUAL Y FIDENCIA', 'OCHOA', '1890 – 1961 · 1894 – 1966', 'juntos para siempre'] },
  { lines: ['TRÁNSITO', 'GALINDO REY', '1925 – 1983'] },
  { lines: ['ISAURO', 'MENCHACA LIRA', '1903 – 1955'] },
  { lines: ['GUADALUPE', 'ITURBE SOLÍS', '1919 – 1987', 'madre querida'] },
  { lines: ['ROSENDO', 'ALCARAZ', '1881 – 1932'] },
  { lines: ['MACRINA', 'VILLASEÑOR TOVAR', '1910 – 1974'] },
  { lines: ['FAMILIA', 'ALDRETE LUCIO'], style: 'plaque' },
  { lines: ['FAMILIA', 'QUIRARTE YBARROLA'], style: 'plaque' },
  { lines: ['EPIFANIO', 'NEGRETE', '1906 – 1949'], style: 'tin' },
  { lines: ['LEOCADIA', 'ROMO', '1888 – 1946'], style: 'tin' },
  { lines: ['FELIPE', 'DE JESÚS ARVIZU', '1934 – 1934'], style: 'tin' },
  { lines: ['HERMANOS', 'SALCIDO', '1920 · 1922'], style: 'tin' },
  { lines: ['JUVENTINO', 'ORNELAS', '1915 – 1951'], style: 'tin' },
  { lines: ['CRESCENCIA', 'PADILLA', '1899 – 1960'], style: 'tin' },
  { lines: ['RUFINO', 'ESPARZA', '1928 – 1970'], style: 'tin' },
  { lines: ['TOMASA', 'LEDEZMA', '1901 – 1944'], style: 'tin' },
  { lines: ['ABUNDIO', 'CERVERA', '1911 – 1972'], style: 'tin' },
  { lines: ['NATIVIDAD', 'OLMOS', '1930 – 1931'], style: 'tin' },
  { lines: ['FAMILIA', 'OSORNIO BRISEÑO'], style: 'plaque' },
  { lines: ['CORNELIO', 'VALDIVIA ARAUJO', '1879 – 1938', 'su esposa e hijos'] },
];

export const ATLAS_COLS = 8;
export const ATLAS_ROWS = 4;
const CELL = 256;

/** The atlas, and the uv rectangle of cell i as [u0, v0, u1, v1]. */
export function epitaphAtlas(font: string): { map: THREE.CanvasTexture; rect: (i: number) => [number, number, number, number] } {
  const c = document.createElement('canvas');
  c.width = ATLAS_COLS * CELL;
  c.height = ATLAS_ROWS * CELL;
  const g = c.getContext('2d')!;
  g.clearRect(0, 0, c.width, c.height);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  EPITAPHS.forEach((e, i) => {
    const cx = (i % ATLAS_COLS) * CELL + CELL / 2;
    const cy = Math.floor(i / ATLAS_COLS) * CELL;
    const style = e.style ?? 'stone';
    // carved: a dark letter with a faint pale lower lip, as the light catches the cut
    const draw = (txt: string, y: number, size: number, weight = 600) => {
      g.font = `${weight} ${size}px ${font}`;
      const w = g.measureText(txt).width;
      const sx = Math.min(1, (CELL - 26) / Math.max(1, w));
      g.save();
      g.translate(cx, cy + y);
      g.scale(sx, 1);
      g.fillStyle = style === 'tin' ? 'rgba(250,248,240,0.95)' : 'rgba(210,200,185,0.55)';
      g.fillText(txt, 0, 1.5);
      g.fillStyle = style === 'tin' ? 'rgba(20,24,30,1)' : 'rgba(22,18,14,1)';
      g.fillText(txt, 0, 0);
      g.restore();
    };
    if (style === 'plaque') {
      draw(e.lines[0], 104, 34, 600);
      draw(e.lines[1], 146, 40, 700);
      return;
    }
    if (style === 'tin') {
      // a tin plate: painted white with black hand lettering, a thin border
      g.fillStyle = 'rgba(236,232,220,1)';
      g.fillRect(cx - 118, cy + 50, 236, 156);
      g.strokeStyle = 'rgba(40,40,40,0.9)';
      g.lineWidth = 4;
      g.strokeRect(cx - 110, cy + 58, 220, 140);
      draw(e.lines[0], 92, 34, 700);
      draw(e.lines[1], 134, 30, 600);
      draw(e.lines[2], 174, 24, 500);
      return;
    }
    // a small cross at the top, then the name, the surnames, the dates and a line
    g.fillStyle = 'rgba(22,18,14,1)';
    g.fillRect(cx - 3, cy + 14, 6, 34);
    g.fillRect(cx - 12, cy + 23, 24, 6);
    const [a, b, d, l] = e.lines;
    draw(a, 76, a.length > 12 ? 26 : 34, 700);
    draw(b, 114, 24, 600);
    draw(d, 152, 24, 500);
    if (l) draw(l, 196, l.length > 16 ? 19 : 22, 500);
  });
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  map.generateMipmaps = true;
  return {
    map,
    rect: (i) => {
      const col = i % ATLAS_COLS;
      const row = Math.floor(i / ATLAS_COLS);
      return [col / ATLAS_COLS, 1 - (row + 1) / ATLAS_ROWS, (col + 1) / ATLAS_COLS, 1 - row / ATLAS_ROWS];
    },
  };
}

/** A face plate for the atlas: a w × h quad facing +z, its uvs set to cell i (optionally a horizontal band of it). */
export function plateGeometry(w: number, h: number, rect: [number, number, number, number], band: [number, number] = [0, 1]): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(w, h);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  const [u0, v0, u1, v1] = rect;
  const vb0 = v0 + (v1 - v0) * band[0];
  const vb1 = v0 + (v1 - v0) * band[1];
  for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + (u1 - u0) * uv.getX(i), vb0 + (vb1 - vb0) * uv.getY(i));
  return g;
}

/**
 * Eight small framed pictures, none of anyone in particular: sepia silhouettes in oval mounts, a hand-tinted view
 * of hills and a house, a pressed flower, a couple in shadow, a holy card of rays. Cells of 128 px in one strip.
 */
export function photoTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 128;
  const g = c.getContext('2d')!;
  const sil = (x: number, cx: number, cy: number, s: number, hat: number) => {
    g.beginPath();
    g.ellipse(x + cx, cy + 66 * s, 44 * s, 32 * s, 0, Math.PI, 0);
    g.fill();
    g.beginPath();
    g.ellipse(x + cx, cy, 19 * s, 24 * s, 0, 0, Math.PI * 2);
    g.fill();
    if (hat === 1) {
      g.fillRect(x + cx - 28 * s, cy - 24 * s, 56 * s, 6 * s);
      g.fillRect(x + cx - 16 * s, cy - 38 * s, 32 * s, 16 * s);
    } else if (hat === 2) {
      g.beginPath();
      g.ellipse(x + cx, cy - 20 * s, 18 * s, 9 * s, 0, 0, Math.PI * 2);
      g.fill();
    }
  };
  for (let k = 0; k < 8; k++) {
    const x = k * 128;
    g.save();
    g.beginPath();
    g.rect(x, 0, 128, 128);
    g.clip();
    const tone = ['#d8c8a8', '#c9b48c', '#bfb7a8', '#d6ccb8', '#cfc0a0', '#b8c4c0', '#e4d8c0', '#d0b890'][k];
    const grad = g.createLinearGradient(x, 0, x, 128);
    grad.addColorStop(0, tone);
    grad.addColorStop(1, '#7a6a52');
    g.fillStyle = grad;
    g.fillRect(x, 0, 128, 128);
    g.fillStyle = 'rgba(40,30,22,0.92)';
    if (k < 4) sil(x, 64, 62, 1, k % 3);
    else if (k === 4) {
      // a view: hills, a white house, a hand-tinted sky
      g.fillStyle = '#9ab0b8';
      g.fillRect(x, 0, 128, 70);
      g.fillStyle = '#6a7a48';
      g.beginPath();
      g.moveTo(x, 80);
      g.quadraticCurveTo(x + 40, 40, x + 80, 70);
      g.quadraticCurveTo(x + 110, 55, x + 128, 64);
      g.lineTo(x + 128, 128);
      g.lineTo(x, 128);
      g.fill();
      g.fillStyle = '#ece4d2';
      g.fillRect(x + 50, 74, 26, 18);
      g.fillStyle = '#8a3a22';
      g.beginPath();
      g.moveTo(x + 46, 75);
      g.lineTo(x + 63, 62);
      g.lineTo(x + 80, 75);
      g.fill();
    } else if (k === 5) {
      // two in shadow, side by side
      sil(x, 44, 66, 0.8, 2);
      sil(x, 86, 60, 0.85, 1);
    } else if (k === 6) {
      // a pressed flower on card
      g.strokeStyle = 'rgba(70,90,40,0.9)';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(x + 64, 118);
      g.quadraticCurveTo(x + 58, 80, x + 66, 46);
      g.stroke();
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        g.fillStyle = 'rgba(200,110,30,0.85)';
        g.beginPath();
        g.ellipse(x + 66 + Math.cos(a) * 12, 42 + Math.sin(a) * 12, 9, 5, a, 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = 'rgba(150,60,20,0.9)';
      g.beginPath();
      g.arc(x + 66, 42, 7, 0, Math.PI * 2);
      g.fill();
    } else {
      // a holy card: rays from a bright centre
      const rg = g.createRadialGradient(x + 64, 60, 4, x + 64, 60, 70);
      rg.addColorStop(0, '#fff4d0');
      rg.addColorStop(1, '#c08a40');
      g.fillStyle = rg;
      g.fillRect(x, 0, 128, 128);
      g.strokeStyle = 'rgba(255,240,200,0.6)';
      g.lineWidth = 2;
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        g.beginPath();
        g.moveTo(x + 64, 60);
        g.lineTo(x + 64 + Math.cos(a) * 90, 60 + Math.sin(a) * 90);
        g.stroke();
      }
      g.fillStyle = 'rgba(120,30,40,0.9)';
      g.beginPath();
      g.moveTo(x + 64, 40);
      g.bezierCurveTo(x + 40, 20, x + 30, 60, x + 64, 84);
      g.bezierCurveTo(x + 98, 60, x + 88, 20, x + 64, 40);
      g.fill();
    }
    // the mount: an oval window on the even ones, a white deckle border on the rest
    if (k % 2 === 0) {
      g.fillStyle = 'rgba(236,228,210,1)';
      g.beginPath();
      g.rect(x, 0, 128, 128);
      g.ellipse(x + 64, 64, 46, 56, 0, 0, Math.PI * 2, true);
      g.fill('evenodd');
    } else {
      g.strokeStyle = 'rgba(255,250,235,0.85)';
      g.lineWidth = 8;
      g.strokeRect(x + 4, 4, 120, 120);
    }
    // age: foxing spots and a darker edge
    for (let i = 0; i < 30; i++) {
      g.fillStyle = `rgba(120,90,50,${0.05 + Math.random() * 0.12})`;
      g.beginPath();
      g.arc(x + Math.random() * 128, Math.random() * 128, 1 + Math.random() * 3, 0, Math.PI * 2);
      g.fill();
    }
    const edge = g.createRadialGradient(x + 64, 64, 40, x + 64, 64, 92);
    edge.addColorStop(0, 'rgba(0,0,0,0)');
    edge.addColorStop(1, 'rgba(60,40,20,0.35)');
    g.fillStyle = edge;
    g.fillRect(x, 0, 128, 128);
    g.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/**
 * Embroidered altar linen: white cotton with a faint weave, a border of cross-stitch flowers and vines in bright
 * thread, and a scalloped crocheted edge (cut out by alpha). Tiled once across each cloth.
 */
export function clothTexture(): THREE.CanvasTexture {
  const S = 512;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const g = c.getContext('2d')!;
  g.fillStyle = '#f1ece0';
  g.fillRect(0, 0, S, S);
  for (let i = 0; i < S; i += 2) {
    g.fillStyle = `rgba(150,140,120,${0.03 + (i % 4 ? 0.02 : 0)})`;
    g.fillRect(i, 0, 1, S);
    g.fillRect(0, i, S, 1);
  }
  // cross-stitch: each stitch an x of two short strokes on a 6 px grid
  const st = 6;
  const stitch = (gx: number, gy: number, col: string) => {
    g.strokeStyle = col;
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(gx * st + 1, gy * st + 1);
    g.lineTo(gx * st + st - 1, gy * st + st - 1);
    g.moveTo(gx * st + st - 1, gy * st + 1);
    g.lineTo(gx * st + 1, gy * st + st - 1);
    g.stroke();
  };
  const n = S / st;
  const flower = (cx: number, cy: number, petal: string, eye: string) => {
    for (const [dx, dy] of [[0, -2], [0, 2], [-2, 0], [2, 0], [-1, -1], [1, -1], [-1, 1], [1, 1], [0, -1], [0, 1], [-1, 0], [1, 0]]) stitch(cx + dx, cy + dy, petal);
    stitch(cx, cy, eye);
  };
  const cols = ['#c8202e', '#e0508a', '#f0a020', '#2a6ab0', '#7a3aa0'];
  const band = 7;
  for (let i = 0; i < n; i++) {
    // a green vine wandering along each side
    const w = Math.round(Math.sin(i * 0.5) * 1.2);
    for (const [x, y] of [[i, band + w], [i, n - 1 - band - w], [band + w, i], [n - 1 - band - w, i]]) stitch(x, y, '#3a7a3a');
  }
  let k = 0;
  for (let i = 4; i < n - 4; i += 7) {
    for (const [x, y] of [[i, band - 3], [i, n - 1 - band + 3], [band - 3, i], [n - 1 - band + 3, i]]) {
      flower(x, y, cols[k % cols.length], '#f0d020');
      k++;
    }
  }
  // a corner rose in each corner, larger
  for (const [x, y] of [[band + 6, band + 6], [n - band - 7, band + 6], [band + 6, n - band - 7], [n - band - 7, n - band - 7]]) {
    flower(x, y, '#c8202e', '#7a1018');
    for (const [dx, dy] of [[-3, 0], [3, 0], [0, -3], [0, 3]]) stitch(x + dx, y + dy, '#3a7a3a');
  }
  // scalloped crochet edge: punch the outside of each scallop clear, a row of holes inside it
  g.globalCompositeOperation = 'destination-out';
  const sc = 16;
  for (let i = 0; i < S; i += sc * 2) {
    for (const [x, y, a0] of [[i + sc, 0, 0], [i + sc, S, Math.PI], [0, i + sc, -Math.PI / 2], [S, i + sc, Math.PI / 2]] as [number, number, number][]) {
      g.beginPath();
      g.moveTo(x, y);
      g.arc(x, y, sc * 0.55, a0, a0 + Math.PI);
      g.fill();
    }
  }
  for (let i = 0; i < S; i += 10) {
    for (const [x, y] of [[i, 14], [i, S - 14], [14, i], [S - 14, i]]) {
      g.beginPath();
      g.arc(x, y, 2.2, 0, Math.PI * 2);
      g.fill();
    }
  }
  g.globalCompositeOperation = 'source-over';
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/**
 * Stained glass, lit from within: a tall lancet (a stem of marigolds rising through blue, under a pointed arch of
 * amber), or a rose (petals of ruby and cobalt round a gold eye). Lead lines dark; the outside is black (no light).
 */
export function stainedGlass(kind: 'lancet' | 'rose'): THREE.CanvasTexture {
  const W = 256;
  const H = kind === 'lancet' ? 512 : 256;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  g.fillStyle = '#000';
  g.fillRect(0, 0, W, H);
  const lead = '#0c0a08';
  const pane = (path: () => void, col: string) => {
    g.beginPath();
    path();
    g.fillStyle = col;
    g.fill();
    g.strokeStyle = lead;
    g.lineWidth = 4;
    g.stroke();
  };
  // slight unevenness in every pane, as old glass has
  const mottle = () => {
    for (let i = 0; i < 900; i++) {
      g.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '0,0,0'},${Math.random() * 0.1})`;
      g.fillRect(Math.random() * W, Math.random() * H, 3 + Math.random() * 6, 3 + Math.random() * 6);
    }
  };
  if (kind === 'rose') {
    const cx = W / 2;
    const cy = H / 2;
    const R = W / 2 - 4;
    pane(() => g.arc(cx, cy, R, 0, Math.PI * 2), '#1a3a8a');
    const N = 12;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      const b = ((i + 1) / N) * Math.PI * 2;
      pane(() => {
        g.moveTo(cx + Math.cos(a) * R * 0.32, cy + Math.sin(a) * R * 0.32);
        g.lineTo(cx + Math.cos(a) * R * 0.98, cy + Math.sin(a) * R * 0.98);
        g.arc(cx, cy, R * 0.98, a, b);
        g.lineTo(cx + Math.cos(b) * R * 0.32, cy + Math.sin(b) * R * 0.32);
        g.closePath();
      }, i % 2 ? '#a8142a' : '#2050b8');
      const m = (a + b) / 2;
      pane(() => g.arc(cx + Math.cos(m) * R * 0.7, cy + Math.sin(m) * R * 0.7, R * 0.12, 0, Math.PI * 2), i % 2 ? '#f0b020' : '#2a8a4a');
    }
    pane(() => g.arc(cx, cy, R * 0.32, 0, Math.PI * 2), '#f4c040');
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      pane(() => g.ellipse(cx + Math.cos(a) * R * 0.18, cy + Math.sin(a) * R * 0.18, R * 0.1, R * 0.05, a, 0, Math.PI * 2), '#e06a10');
    }
    pane(() => g.arc(cx, cy, R * 0.08, 0, Math.PI * 2), '#7a1018');
  } else {
    const arch = () => {
      g.moveTo(4, H - 4);
      g.lineTo(4, H * 0.32);
      g.quadraticCurveTo(4, 30, W / 2, 4);
      g.quadraticCurveTo(W - 4, 30, W - 4, H * 0.32);
      g.lineTo(W - 4, H - 4);
      g.closePath();
    };
    pane(arch, '#1c3c90');
    // a border of small panes up both sides
    for (let y = H * 0.3; y < H - 20; y += 26) {
      for (const x of [6, W - 30]) pane(() => g.rect(x, y, 24, 24), (Math.floor(y / 26) % 2 ? '#a8142a' : '#f0b020'));
    }
    // the stem, leaves and three blooms of marigold rising up the middle
    g.strokeStyle = '#2a7a3a';
    g.lineWidth = 12;
    g.beginPath();
    g.moveTo(W / 2, H - 8);
    g.bezierCurveTo(W / 2 - 20, H * 0.7, W / 2 + 20, H * 0.5, W / 2, H * 0.28);
    g.stroke();
    for (const [x, y, a] of [[W / 2 - 34, H * 0.72, -0.6], [W / 2 + 34, H * 0.6, 0.6], [W / 2 - 30, H * 0.48, -0.5]] as [number, number, number][])
      pane(() => g.ellipse(x, y, 30, 12, a, 0, Math.PI * 2), '#3a9a4a');
    for (const [x, y, r] of [[W / 2, H * 0.24, 40], [W / 2 - 44, H * 0.4, 26], [W / 2 + 46, H * 0.44, 26]] as [number, number, number][]) {
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        pane(() => g.ellipse(x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55, r * 0.45, r * 0.25, a, 0, Math.PI * 2), i % 2 ? '#f08a10' : '#f4b020');
      }
      pane(() => g.arc(x, y, r * 0.32, 0, Math.PI * 2), '#c84a10');
    }
    // the arch's head in amber, a little star in it
    pane(() => {
      g.moveTo(20, H * 0.3);
      g.quadraticCurveTo(20, 40, W / 2, 16);
      g.quadraticCurveTo(W - 20, 40, W - 20, H * 0.3);
      g.quadraticCurveTo(W / 2, H * 0.2, 20, H * 0.3);
    }, 'rgba(240,170,40,0.55)');
    pane(arch, 'rgba(0,0,0,0)');
  }
  mottle();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** A woven blanket: stripes of colour with a thin dark line between, a fringe of lighter warp at the ends. */
export function blanketTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d')!;
  const bands = ['#8a1c2c', '#d8a030', '#1c5a6a', '#e8dcc0', '#8a1c2c', '#2a2430', '#c8502a', '#e8dcc0'];
  let y = 0;
  let k = 0;
  while (y < 256) {
    const h = 10 + ((k * 37) % 23);
    g.fillStyle = bands[k % bands.length];
    g.fillRect(0, y, 256, h);
    g.fillStyle = 'rgba(20,14,10,0.5)';
    g.fillRect(0, y + h - 2, 256, 2);
    y += h;
    k++;
  }
  // weave
  for (let i = 0; i < 4000; i++) {
    g.fillStyle = `rgba(255,255,255,${Math.random() * 0.06})`;
    g.fillRect(Math.random() * 256, Math.random() * 256, 2, 1);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
