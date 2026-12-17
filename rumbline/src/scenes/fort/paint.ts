import { THREE, canvas, toTexture } from '../../common';

/**
 * The fort's own house flag (invented): a deep teal field with a sand-gold border at the fly, a ring of gold
 * round a white three-merlon tower over two crossed rammers. Not any nation's or company's colours.
 */
export function flagTex(): THREE.CanvasTexture {
  const [c, g] = canvas(256, 160);
  g.fillStyle = '#1f5a5c';
  g.fillRect(0, 0, 256, 160);
  // a sand-gold fly border and a thin hoist band
  g.fillStyle = '#d6a64a';
  g.fillRect(226, 0, 30, 160);
  g.fillStyle = '#e8dcc0';
  g.fillRect(0, 0, 10, 160);
  // crossed rammers behind the tower
  g.strokeStyle = '#d6a64a';
  g.lineWidth = 6;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(70, 130);
  g.lineTo(166, 34);
  g.moveTo(166, 130);
  g.lineTo(70, 34);
  g.stroke();
  // the ring
  g.lineWidth = 8;
  g.beginPath();
  g.arc(118, 82, 48, 0, Math.PI * 2);
  g.stroke();
  // the tower: three merlons, a door
  g.fillStyle = '#f2ecdc';
  g.beginPath();
  g.moveTo(96, 118);
  g.lineTo(100, 66);
  g.lineTo(98, 66);
  g.lineTo(98, 52);
  g.lineTo(108, 52);
  g.lineTo(108, 60);
  g.lineTo(114, 60);
  g.lineTo(114, 52);
  g.lineTo(122, 52);
  g.lineTo(122, 60);
  g.lineTo(128, 60);
  g.lineTo(128, 52);
  g.lineTo(138, 52);
  g.lineTo(138, 66);
  g.lineTo(136, 66);
  g.lineTo(140, 118);
  g.closePath();
  g.fill();
  g.fillStyle = '#1f5a5c';
  g.beginPath();
  g.moveTo(112, 118);
  g.lineTo(112, 100);
  g.arc(118, 100, 6, Math.PI, 0);
  g.lineTo(124, 118);
  g.fill();
  // weather: a faded, frayed fly
  const grad = g.createLinearGradient(0, 0, 256, 0);
  grad.addColorStop(0, 'rgba(255,255,255,0)');
  grad.addColorStop(1, 'rgba(255,240,210,0.18)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 160);
  return toTexture(c, false);
}

/** The magazine's plaque: an invented name and date, cut in the stone. */
export function plaqueTex(): THREE.CanvasTexture {
  const [c, g] = canvas(256, 86);
  g.fillStyle = '#d9ccac';
  g.fillRect(0, 0, 256, 86);
  g.strokeStyle = '#8a7a5a';
  g.lineWidth = 4;
  g.strokeRect(6, 6, 244, 74);
  g.fillStyle = '#5a4c34';
  g.font = 'bold 26px Georgia, serif';
  g.textAlign = 'center';
  g.fillText('SALTPETRE', 128, 40);
  g.font = '18px Georgia, serif';
  g.fillText('MAGAZINE · MDCCXI', 128, 66);
  return toTexture(c, false);
}
