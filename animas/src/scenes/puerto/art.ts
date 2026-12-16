import * as THREE from 'three';
import { rng } from '../../textures';

/**
 * Painted things for the harbour, drawn once onto canvases: the signs (all invented), the faded photographs on
 * the ofrenda, curtains for the lit rooms and the shadows of the people behind them, and the mesh of a net.
 */

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d', { willReadFrequently: true })!];
}

function tex(c: HTMLCanvasElement, srgb = true, repeat = false): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.needsUpdate = true;
  return t;
}

export type Region = [number, number, number, number];

/** Remap a plane's 0..1 UVs into a region of an atlas. */
export function atlasUV(g: THREE.BufferGeometry, r: Region): THREE.BufferGeometry {
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, r[0] + uv.getX(i) * (r[2] - r[0]), r[1] + uv.getY(i) * (r[3] - r[1]));
  return g;
}

const SERIF = '"Cormorant Garamond", Georgia, serif';
const HAND = 'Caveat, "Brush Script MT", cursive';
const BLOCK = '"Arial Black", "Helvetica Neue", Arial, sans-serif';

/** Knock holes in what was just painted, so it reads as old paint flaking off a wall. */
function weatherPaint(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: () => number, amount: number): void {
  g.save();
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 260 * amount; i++) {
    g.fillStyle = `rgba(0,0,0,${0.35 + r() * 0.65})`;
    const s = 1 + r() * r() * 14;
    g.beginPath();
    g.ellipse(x + r() * w, y + r() * h, s, s * (0.4 + r()), r() * 3, 0, Math.PI * 2);
    g.fill();
  }
  // Streaks where rain ran down.
  for (let i = 0; i < 26 * amount; i++) {
    g.fillStyle = `rgba(0,0,0,${0.15 + r() * 0.3})`;
    g.fillRect(x + r() * w, y + r() * h * 0.3, 1 + r() * 3, h * (0.3 + r() * 0.7));
  }
  g.restore();
}

export interface SignAtlas {
  texture: THREE.CanvasTexture;
  regions: Record<string, Region>;
}

/** Every sign, board and photograph in one 1024² sheet. */
export function signAtlas(): SignAtlas {
  const S = 1024;
  const [c, g] = canvas(S, S);
  const r = rng(717);
  const regions: Record<string, Region> = {};
  const reg = (name: string, x: number, y: number, w: number, h: number) => {
    // canvas y runs down; texture v runs up
    regions[name] = [x / S, 1 - (y + h) / S, (x + w) / S, 1 - y / S];
  };
  g.clearRect(0, 0, S, S);
  g.textAlign = 'center';
  g.textBaseline = 'middle';

  // --- Chalkboard menu by the cantina door: 256×320 ------------------------------------------------------------
  {
    const x = 0;
    const y = 0;
    const w = 256;
    const h = 320;
    g.fillStyle = '#5a3a22';
    g.fillRect(x, y, w, h);
    g.fillStyle = '#1d2220';
    g.fillRect(x + 14, y + 14, w - 28, h - 28);
    for (let i = 0; i < 90; i++) {
      g.fillStyle = `rgba(220,225,215,${r() * 0.05})`;
      g.beginPath();
      g.ellipse(x + 20 + r() * (w - 40), y + 20 + r() * (h - 40), 8 + r() * 30, 4 + r() * 10, r() * 3, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = 'rgba(238,236,226,0.92)';
    g.font = `700 54px ${HAND}`;
    g.fillText('Hoy', x + w / 2, y + 52);
    g.fillRect(x + 70, y + 80, w - 140, 2);
    g.font = `600 30px ${HAND}`;
    const lines = ['caldo de mar', 'pulpo al carbón', 'tamales · 2', 'mezcal de la casa'];
    lines.forEach((l, i) => g.fillText(l, x + w / 2, y + 112 + i * 34));
    g.fillStyle = 'rgba(255,170,60,0.95)';
    g.font = `700 32px ${HAND}`;
    g.fillText('¡música a las 9!', x + w / 2, y + 262);
    // A chalk marigold in the corner.
    g.strokeStyle = 'rgba(255,190,60,0.85)';
    g.lineWidth = 2;
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * Math.PI * 2;
      g.beginPath();
      g.ellipse(x + 210 + Math.cos(a) * 9, y + 290 + Math.sin(a) * 9, 7, 4, a, 0, Math.PI * 2);
      g.stroke();
    }
    reg('menu', x, y, w, h);
  }

  // --- Enamel pier sign: 256×96 -------------------------------------------------------------------------------
  {
    const x = 256;
    const y = 0;
    const w = 256;
    const h = 96;
    g.fillStyle = '#e9e3d2';
    g.beginPath();
    g.roundRect(x + 2, y + 2, w - 4, h - 4, 14);
    g.fill();
    g.fillStyle = '#1c3f73';
    g.beginPath();
    g.roundRect(x + 10, y + 10, w - 20, h - 20, 10);
    g.fill();
    g.fillStyle = '#efe9d8';
    g.font = `700 48px ${SERIF}`;
    g.fillText('MUELLE  3', x + w / 2, y + h / 2 + 2);
    // Chips in the enamel, rust showing.
    for (let i = 0; i < 14; i++) {
      g.fillStyle = r() < 0.5 ? '#2a1a12' : '#6a3a1e';
      g.beginPath();
      g.arc(x + 6 + r() * (w - 12), y + (r() < 0.5 ? 6 + r() * 10 : h - 8 - r() * 10), 1.5 + r() * 4, 0, Math.PI * 2);
      g.fill();
    }
    reg('muelle', x, y, w, h);
  }

  // --- Tin sign by the hotel door: 256×96 ----------------------------------------------------------------------
  {
    const x = 256;
    const y = 96;
    const w = 256;
    const h = 96;
    g.fillStyle = '#7a1d22';
    g.fillRect(x, y, w, h);
    g.strokeStyle = '#e8d8b0';
    g.lineWidth = 4;
    g.strokeRect(x + 7, y + 7, w - 14, h - 14);
    g.fillStyle = '#f0e2bc';
    g.font = `700 40px ${SERIF}`;
    g.fillText('HAY CUARTOS', x + w / 2, y + 42);
    g.font = `600 22px ${SERIF}`;
    g.fillText('por noche · con vista al mar', x + w / 2, y + 72);
    weatherPaint(g, x, y, w, h, r, 0.15);
    reg('cuartos', x, y, w, h);
  }

  // --- Fish board on the east quay: 256×128 --------------------------------------------------------------------
  {
    const x = 512;
    const y = 0;
    const w = 256;
    const h = 128;
    g.fillStyle = '#d8d2c0';
    g.fillRect(x, y, w, h);
    for (let k = 0; k < 6; k++) {
      g.fillStyle = `rgba(90,70,50,${0.08 + r() * 0.08})`;
      g.fillRect(x, y + k * 22, w, 2);
    }
    g.fillStyle = '#1e4a6a';
    g.font = `700 40px ${BLOCK}`;
    g.fillText('PESCA', x + w / 2 - 30, y + 38);
    g.fillStyle = '#a02424';
    g.font = `700 30px ${HAND}`;
    g.fillText('del día', x + w / 2 + 78, y + 44);
    // A painted fish.
    g.fillStyle = '#2a6a8a';
    g.beginPath();
    g.ellipse(x + 112, y + 92, 58, 17, 0, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.moveTo(x + 168, y + 92);
    g.lineTo(x + 196, y + 74);
    g.lineTo(x + 196, y + 110);
    g.fill();
    g.fillStyle = '#efe8d8';
    g.beginPath();
    g.arc(x + 72, y + 88, 4, 0, Math.PI * 2);
    g.fill();
    weatherPaint(g, x, y, w, h, r, 0.2);
    reg('pesca', x, y, w, h);
  }

  // --- Boat name, painted on the bow: 512×64, transparent ------------------------------------------------------
  {
    const x = 512;
    const y = 128;
    const w = 512;
    const h = 64;
    g.fillStyle = '#efe6cf';
    g.font = `italic 700 44px ${SERIF}`;
    g.fillText('Rosa del Alba', x + w / 2, y + h / 2 + 2);
    reg('boat', x, y, w, h);
  }

  // --- Ghost sign for the hotel's east wall, above the cantina roof: 1024×200 ----------------------------------
  {
    const x = 0;
    const y = 400;
    const w = 1024;
    const h = 200;
    g.fillStyle = '#8a2a20';
    g.fillRect(x, y, w, h);
    g.fillStyle = '#e8d6a8';
    g.fillRect(x + 10, y + 10, w - 20, 6);
    g.fillRect(x + 10, y + h - 16, w - 20, 6);
    g.font = `900 92px ${BLOCK}`;
    g.fillText('REFRESCOS', x + 380, y + 84);
    g.font = `italic 700 64px ${SERIF}`;
    g.fillText('La Gaviota', x + 380, y + 152);
    // A gull in a circle, the brand's mark.
    g.beginPath();
    g.arc(x + 850, y + 100, 70, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#8a2a20';
    g.lineWidth = 10;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(x + 800, y + 96);
    g.quadraticCurveTo(x + 826, y + 70, x + 850, y + 104);
    g.quadraticCurveTo(x + 874, y + 70, x + 900, y + 96);
    g.stroke();
    weatherPaint(g, x, y, w, h, r, 1.2);
    reg('ghost', x, y, w, h);
  }

  // --- Ghost lettering for the hotel's west wall: 1024×120 ----------------------------------------------------
  {
    const x = 0;
    const y = 600;
    const w = 1024;
    const h = 120;
    g.fillStyle = '#efe2c4';
    g.font = `700 78px ${SERIF}`;
    g.fillText('HOTEL  BRISA  ·  BAÑOS', x + w / 2, y + h / 2 + 4);
    weatherPaint(g, x, y, w, h, r, 0.9);
    reg('hotelWest', x, y, w, h);
  }

  // --- Faded photographs for the ofrenda: four 128×160 portraits -----------------------------------------------
  for (let k = 0; k < 4; k++) {
    const x = k * 128;
    const y = 192;
    const w = 128;
    const h = 160;
    const tone = [
      ['#d9c7a0', '#6a5236'],
      ['#cfc3aa', '#4a4038'],
      ['#e0cfa8', '#5a3a28'],
      ['#c8c0ae', '#3a3a3a'],
    ][k];
    g.fillStyle = tone[0];
    g.fillRect(x, y, w, h);
    const grd = g.createRadialGradient(x + w / 2, y + h * 0.45, 10, x + w / 2, y + h * 0.45, w * 0.75);
    grd.addColorStop(0, 'rgba(255,250,235,0.35)');
    grd.addColorStop(1, 'rgba(60,40,20,0.45)');
    g.fillStyle = grd;
    g.fillRect(x, y, w, h);
    g.fillStyle = tone[1];
    g.globalAlpha = 0.8;
    if (k === 3) {
      // Not a person: the harbour, long ago — a boat under sail on a flat sea.
      g.fillRect(x + 8, y + 104, w - 16, 3);
      g.beginPath();
      g.moveTo(x + 50, y + 100);
      g.lineTo(x + 66, y + 40);
      g.lineTo(x + 84, y + 100);
      g.fill();
      g.fillRect(x + 40, y + 100, 56, 8);
    } else {
      // Head and shoulders, softly out of focus; one with a hat, one a couple.
      const heads = k === 2 ? [x + 46, x + 84] : [x + w / 2];
      for (const hx of heads) {
        g.beginPath();
        g.ellipse(hx, y + 66, 17, 21, 0, 0, Math.PI * 2);
        g.fill();
        g.beginPath();
        g.ellipse(hx, y + 140, 34, 42, 0, Math.PI, 0);
        g.fill();
        g.fillRect(hx - 34, y + 138, 68, 22);
      }
      if (k === 1) {
        g.fillRect(x + w / 2 - 30, y + 44, 60, 6);
        g.fillRect(x + w / 2 - 17, y + 26, 34, 20);
      }
    }
    g.globalAlpha = 1;
    // Silvered edges and foxing.
    for (let i = 0; i < 40; i++) {
      g.fillStyle = `rgba(110,80,40,${r() * 0.15})`;
      g.beginPath();
      g.arc(x + r() * w, y + r() * h, 2 + r() * 9, 0, Math.PI * 2);
      g.fill();
    }
    g.strokeStyle = 'rgba(250,245,230,0.9)';
    g.lineWidth = 7;
    g.strokeRect(x + 3.5, y + 3.5, w - 7, h - 7);
    reg(`photo${k}`, x, y, w, h);
  }

  // --- A deco clock face for the back bar: 128×128 --------------------------------------------------------------
  {
    const x = 512;
    const y = 192;
    const w = 128;
    const cx = x + w / 2;
    const cy = y + w / 2;
    g.fillStyle = '#f4e6c4';
    g.beginPath();
    g.arc(cx, cy, 60, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#2a2018';
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      g.fillRect(cx + Math.sin(a) * 48 - 2, cy - Math.cos(a) * 48 - (k % 3 ? 3 : 7), 4, k % 3 ? 6 : 14);
    }
    g.lineCap = 'round';
    g.strokeStyle = '#2a2018';
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(cx, cy);
    g.lineTo(cx + 22, cy - 16);
    g.stroke();
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(cx, cy);
    g.lineTo(cx - 6, cy - 44);
    g.stroke();
    reg('clock', x, y, w, w);
  }

  // --- A small framed seascape for the cantina's walls: 128×96 --------------------------------------------------
  {
    const x = 640;
    const y = 192;
    const w = 128;
    const h = 96;
    const grd = g.createLinearGradient(0, y, 0, y + h);
    grd.addColorStop(0, '#d8a060');
    grd.addColorStop(0.55, '#7a5a6a');
    grd.addColorStop(0.56, '#2a4a5a');
    grd.addColorStop(1, '#1a2a34');
    g.fillStyle = grd;
    g.fillRect(x, y, w, h);
    g.fillStyle = '#f0d8a0';
    g.beginPath();
    g.arc(x + 88, y + 46, 9, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#b08a3a';
    g.lineWidth = 8;
    g.strokeRect(x + 4, y + 4, w - 8, h - 8);
    reg('seascape', x, y, w, h);
  }

  const t = tex(c, true, false);
  return { texture: t, regions };
}

/** Curtains for the lit rooms: gathered cotton with a lace edge; four variants side by side (u 0..1 → 4 panels). */
export function curtainTexture(): THREE.CanvasTexture {
  const W = 512;
  const H = 256;
  const [c, g] = canvas(W, H);
  const r = rng(404);
  const tones = ['#f0e2c8', '#d9b0a0', '#c8d0b8', '#e8d090'];
  for (let k = 0; k < 4; k++) {
    const x0 = k * 128;
    g.fillStyle = tones[k];
    g.fillRect(x0, 0, 128, H);
    // Folds: light and dark vertical bands of uneven width.
    let x = x0;
    while (x < x0 + 128) {
      const w = 6 + r() * 12;
      const grd = g.createLinearGradient(x, 0, x + w, 0);
      grd.addColorStop(0, 'rgba(0,0,0,0.28)');
      grd.addColorStop(0.5, 'rgba(255,255,255,0.12)');
      grd.addColorStop(1, 'rgba(0,0,0,0.28)');
      g.fillStyle = grd;
      g.fillRect(x, 0, w, H);
      x += w;
    }
    // Pattern: a sprig motif on two of them.
    if (k % 2 === 1) {
      for (let i = 0; i < 40; i++) {
        g.fillStyle = 'rgba(120,40,40,0.25)';
        g.beginPath();
        g.arc(x0 + r() * 128, r() * H, 2 + r() * 2, 0, Math.PI * 2);
        g.fill();
      }
    }
    // Lace hem.
    g.fillStyle = 'rgba(255,255,250,0.55)';
    for (let lx = x0; lx < x0 + 128; lx += 8) {
      g.beginPath();
      g.arc(lx + 4, H - 10, 4, 0, Math.PI * 2);
      g.fill();
    }
  }
  return tex(c, true, false);
}

/**
 * The shadows of people in lit rooms, thrown onto the far wall: four poses side by side (u 0..1 → 4 panels),
 * alpha = shadow.
 */
export function silhouetteTexture(): THREE.CanvasTexture {
  const W = 512;
  const H = 256;
  const [c, g] = canvas(W, H);
  g.clearRect(0, 0, W, H);
  g.fillStyle = '#fff';
  const body = (cx: number, top: number, s: number, lean = 0, hat = false) => {
    g.save();
    g.translate(cx, top);
    g.rotate(lean);
    g.scale(s, s);
    // round skull, jaw, neck, shoulders and a long coat
    g.beginPath();
    g.ellipse(0, 22, 15, 17, 0, 0, Math.PI * 2);
    g.fill();
    g.fillRect(-9, 32, 18, 12);
    g.fillRect(-4, 42, 8, 10);
    g.beginPath();
    g.moveTo(-28, 56);
    g.quadraticCurveTo(0, 46, 28, 56);
    g.lineTo(24, 160);
    g.lineTo(-24, 160);
    g.closePath();
    g.fill();
    if (hat) {
      g.fillRect(-26, 8, 52, 5);
      g.beginPath();
      g.ellipse(0, 4, 15, 10, 0, Math.PI, 0);
      g.fill();
    }
    g.restore();
  };
  // 0: someone at the window, in a hat.
  body(64, 50, 1.15, 0, true);
  // 1: a couple dancing close.
  body(240, 52, 1.1, 0.12);
  body(270, 46, 1.15, -0.1, true);
  g.beginPath();
  g.ellipse(255, 112, 20, 12, 0, 0, Math.PI * 2);
  g.fill();
  // 2: someone reading in a chair: a seated figure with a raised paper.
  g.save();
  g.translate(384, 60);
  g.beginPath();
  g.ellipse(-6, 40, 15, 17, 0, 0, Math.PI * 2);
  g.fill();
  g.fillRect(-30, 60, 46, 80);
  g.fillRect(-30, 130, 90, 22);
  g.fillRect(44, 130, 16, 60);
  g.fillRect(-42, 40, 8, 160);
  g.fillRect(-42, 120, 100, 10);
  g.fillRect(10, 30, 40, 50);
  g.restore();
  // 3: someone combing their hair before a mirror, arm raised.
  body(448, 56, 1.12, -0.05);
  g.save();
  g.translate(448, 120);
  g.rotate(-2.4);
  g.fillRect(0, -6, 60, 12);
  g.restore();
  // soften the edges (shadows from a lamp are not sharp)
  const img = g.getImageData(0, 0, W, H);
  const out = g.createImageData(W, H);
  const R = 3;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      let s = 0;
      let n = 0;
      for (let dy = -R; dy <= R; dy += 1)
        for (let dx = -R; dx <= R; dx += 2) {
          const xx = Math.min(W - 1, Math.max(0, x + dx));
          const yy = Math.min(H - 1, Math.max(0, y + dy));
          s += img.data[(yy * W + xx) * 4 + 3];
          n++;
        }
      const i = (y * W + x) * 4;
      out.data[i] = out.data[i + 1] = out.data[i + 2] = 255;
      out.data[i + 3] = s / n;
    }
  g.putImageData(out, 0, 0);
  return tex(c, false, false);
}

/** Fishing net: knotted mesh on transparent, tiling. */
export function netTexture(): THREE.CanvasTexture {
  const W = 128;
  const [c, g] = canvas(W, W);
  g.clearRect(0, 0, W, W);
  g.strokeStyle = '#ffffff';
  g.lineWidth = 2.2;
  const n = 8;
  const s = W / n;
  // a diamond mesh
  for (let i = -n; i <= n * 2; i++) {
    g.beginPath();
    g.moveTo(i * s, 0);
    g.lineTo(i * s + W, W);
    g.stroke();
    g.beginPath();
    g.moveTo(i * s, 0);
    g.lineTo(i * s - W, W);
    g.stroke();
  }
  g.fillStyle = '#ffffff';
  for (let i = 0; i <= n; i++)
    for (let j = 0; j <= n; j++) {
      g.beginPath();
      g.arc(i * s, j * s, 2.4, 0, Math.PI * 2);
      g.fill();
      g.beginPath();
      g.arc(i * s + s / 2, j * s + s / 2, 2.4, 0, Math.PI * 2);
      g.fill();
    }
  return tex(c, false, true);
}
