import { THREE, canvas, rng, toTexture } from '../../common';

/**
 * Painted textures for the Barnacle & Bell: its sign board, palm thatch, the bar's back shelves seen through the
 * door, and the cloth of the market raft's awning.
 */

/** The tavern's sign: a weathered teal board, cream letters, a bell crusted with barnacles between two ropes. */
export function signTexture(): THREE.CanvasTexture {
  const W = 1024;
  const H = 288;
  const [c, g] = canvas(W, H);
  const r = rng(41);
  // board: planks of faded teal, salt-bleached at the edges
  const grad = g.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#2f5d5a');
  grad.addColorStop(0.5, '#295451');
  grad.addColorStop(1, '#23423f');
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);
  for (let i = 1; i < 3; i++) {
    g.fillStyle = 'rgba(10,20,18,0.55)';
    g.fillRect(0, (H / 3) * i - 2, W, 3);
  }
  for (let i = 0; i < 900; i++) {
    g.fillStyle = `rgba(${200 + r() * 40},${210 + r() * 30},${200 + r() * 30},${r() * 0.07})`;
    g.fillRect(r() * W, r() * H, 6 + r() * 70, 1 + r() * 2);
  }
  // a painted rope border
  g.strokeStyle = '#d8c48a';
  g.lineWidth = 7;
  g.setLineDash([14, 6]);
  g.strokeRect(16, 16, W - 32, H - 32);
  g.setLineDash([]);
  // the bell: gold, with barnacles round its lip
  const bx = W / 2;
  const by = 150;
  g.fillStyle = '#d6a640';
  g.beginPath();
  g.moveTo(bx - 34, by + 46);
  g.bezierCurveTo(bx - 34, by - 10, bx - 24, by - 46, bx, by - 48);
  g.bezierCurveTo(bx + 24, by - 46, bx + 34, by - 10, bx + 34, by + 46);
  g.lineTo(bx + 44, by + 56);
  g.lineTo(bx - 44, by + 56);
  g.closePath();
  g.fill();
  g.fillStyle = '#8a6420';
  g.fillRect(bx - 6, by - 62, 12, 16);
  g.beginPath();
  g.arc(bx, by + 62, 9, 0, Math.PI * 2);
  g.fill();
  for (let i = 0; i < 22; i++) {
    const x = bx - 44 + r() * 88;
    const y = by + 34 + r() * 22;
    g.fillStyle = r() < 0.5 ? '#ece4d0' : '#c8c0aa';
    g.beginPath();
    g.arc(x, y, 3 + r() * 4, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(60,50,40,0.6)';
    g.beginPath();
    g.arc(x, y, 1.4, 0, Math.PI * 2);
    g.fill();
  }
  // lettering
  g.fillStyle = '#efe2bd';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '600 92px "Cormorant Garamond", Georgia, serif';
  g.fillText('The Barnacle', bx - 252, 148);
  g.fillText('Bell', bx + 210, 148);
  g.font = '600 64px "Cormorant Garamond", Georgia, serif';
  g.fillStyle = '#d6a640';
  g.fillText('&', bx + 92, 152);
  g.font = 'italic 500 30px "Cormorant Garamond", Georgia, serif';
  g.fillStyle = '#cdbf98';
  g.fillText('rooms · rum · fresh fish', bx - 252, 222);
  g.fillText('est. on the old pilings', bx + 210, 222);
  // weather: flaking and salt
  for (let i = 0; i < 260; i++) {
    g.fillStyle = `rgba(30,50,48,${0.2 + r() * 0.5})`;
    g.fillRect(r() * W, r() * H, 2 + r() * 9, 1 + r() * 3);
  }
  const t = toTexture(c, false);
  t.anisotropy = 8;
  return t;
}

/** Palm thatch: overlapping fronds laid in courses, straw-gold, greyed and darker in the shadowed lower edges. */
export function thatchTexture(seed = 7): THREE.CanvasTexture {
  const W = 512;
  const H = 512;
  const [c, g] = canvas(W, H);
  const r = rng(seed);
  g.fillStyle = '#7a6238';
  g.fillRect(0, 0, W, H);
  const courses = 8;
  const ch = H / courses;
  for (let k = 0; k < courses; k++) {
    const y0 = k * ch;
    for (let i = 0; i < 520; i++) {
      const x = r() * W;
      const y = y0 + r() * ch * 1.25;
      const len = ch * (0.7 + r() * 0.7);
      const tone = 120 + r() * 80;
      const grey = r() * 30;
      g.strokeStyle = `rgb(${tone + 40 - grey},${tone + 10 - grey * 0.5},${tone * 0.45})`;
      g.lineWidth = 1 + r() * 2.4;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + (r() - 0.5) * 10, y + len);
      g.stroke();
    }
    // the shadowed lip of each course
    const lip = g.createLinearGradient(0, y0 + ch * 0.75, 0, y0 + ch);
    lip.addColorStop(0, 'rgba(0,0,0,0)');
    lip.addColorStop(1, 'rgba(30,20,8,0.55)');
    g.fillStyle = lip;
    g.fillRect(0, y0 + ch * 0.75, W, ch * 0.25);
  }
  return toTexture(c);
}

/** The back bar: shelves of bottles in amber, green and clear glass, a barrel or two, a mirror catching the lamp. */
export function barTexture(): THREE.CanvasTexture {
  const W = 512;
  const H = 256;
  const [c, g] = canvas(W, H);
  const r = rng(5);
  g.fillStyle = '#3a2618';
  g.fillRect(0, 0, W, H);
  // planks
  for (let x = 0; x < W; x += 32) {
    g.fillStyle = `rgba(0,0,0,${0.15 + r() * 0.2})`;
    g.fillRect(x, 0, 2, H);
  }
  // a mirror
  const mg = g.createLinearGradient(180, 20, 330, 110);
  mg.addColorStop(0, '#d8b880');
  mg.addColorStop(1, '#6a5038');
  g.fillStyle = mg;
  g.fillRect(186, 18, 140, 84);
  g.strokeStyle = '#a07a3a';
  g.lineWidth = 6;
  g.strokeRect(186, 18, 140, 84);
  // shelves with bottles
  const glass = ['#7a4a14', '#3a6a2a', '#b8c8a0', '#8a2a18', '#5a3a10', '#2a4a3a'];
  for (const sy of [118, 176, 232]) {
    g.fillStyle = '#5a3c22';
    g.fillRect(0, sy, W, 8);
    for (let x = 8; x < W - 8; ) {
      const bw = 10 + r() * 10;
      const bh = 26 + r() * 22;
      g.fillStyle = glass[Math.floor(r() * glass.length)];
      g.fillRect(x, sy - bh, bw, bh - 8);
      g.fillRect(x + bw * 0.3, sy - bh - 8, bw * 0.4, 10);
      g.fillStyle = 'rgba(255,230,170,0.5)';
      g.fillRect(x + 2, sy - bh + 4, 2, bh - 16);
      x += bw + 4 + r() * 10;
    }
  }
  return toTexture(c, false);
}

/** Striped awning cloth for the market raft. */
export function awningTexture(): THREE.CanvasTexture {
  const [c, g] = canvas(256, 64);
  for (let i = 0; i < 8; i++) {
    g.fillStyle = i % 2 ? '#e8dcc0' : '#c8503a';
    g.fillRect(i * 32, 0, 32, 64);
  }
  g.fillStyle = 'rgba(80,40,20,0.18)';
  for (let i = 0; i < 40; i++) g.fillRect(Math.random() * 256, Math.random() * 64, 12, 2);
  return toTexture(c);
}

/** The ragged eaves of the thatch: straw ends hanging in a fringe, cut out against the air (alpha). */
export function fringeTexture(seed = 9): THREE.CanvasTexture {
  const W = 512;
  const H = 128;
  const [c, g] = canvas(W, H);
  const r = rng(seed);
  g.clearRect(0, 0, W, H);
  // a solid band at the top, then strands of every length hanging from it
  g.fillStyle = '#6a5636';
  g.fillRect(0, 0, W, H * 0.35);
  for (let i = 0; i < 1400; i++) {
    const x = r() * W;
    const len = H * (0.35 + r() * 0.6);
    const tone = 110 + r() * 80;
    g.strokeStyle = `rgb(${tone + 30},${tone + 8},${tone * 0.5})`;
    g.lineWidth = 1 + r() * 2.2;
    g.beginPath();
    g.moveTo(x, r() * H * 0.3);
    g.lineTo(x + (r() - 0.5) * 8, len);
    g.stroke();
  }
  // shade toward the top (under the eaves' overhang above)
  const sh = g.createLinearGradient(0, 0, 0, H);
  sh.addColorStop(0, 'rgba(20,14,6,0.45)');
  sh.addColorStop(0.5, 'rgba(20,14,6,0)');
  g.globalCompositeOperation = 'source-atop';
  g.fillStyle = sh;
  g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'source-over';
  const t = toTexture(c);
  t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}
