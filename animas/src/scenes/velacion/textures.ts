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

/** A small painted photograph: a face in shadow against a pale ground, a sepia studio portrait. */
export function photoTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const g = c.getContext('2d')!;
  for (let k = 0; k < 4; k++) {
    const x = k * 128;
    const grad = g.createLinearGradient(x, 0, x, 128);
    const tone = ['#d8c8a8', '#c9b48c', '#bfb7a8', '#d6ccb8'][k];
    grad.addColorStop(0, tone);
    grad.addColorStop(1, '#7a6a52');
    g.fillStyle = grad;
    g.fillRect(x, 0, 128, 128);
    g.fillStyle = 'rgba(40,30,22,0.92)';
    // shoulders and a head
    g.beginPath();
    g.ellipse(x + 64, 128, 46, 34, 0, Math.PI, 0);
    g.fill();
    g.beginPath();
    g.ellipse(x + 64, 62, 20, 25, 0, 0, Math.PI * 2);
    g.fill();
    if (k % 2) {
      // hair up, or a hat
      g.beginPath();
      g.ellipse(x + 64, 40, 18, 9, 0, 0, Math.PI * 2);
      g.fill();
    } else {
      g.fillRect(x + 36, 36, 56, 6);
      g.fillRect(x + 48, 22, 32, 16);
    }
    g.strokeStyle = 'rgba(255,250,235,0.85)';
    g.lineWidth = 6;
    g.strokeRect(x + 4, 4, 120, 120);
  }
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
