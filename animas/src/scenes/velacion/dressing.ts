import { THREE, M, boxUp, lathe } from '../../common';
import { lancet, roseDisc } from './graves';
import type { Props } from './props';
import { ground, wornStep } from './terrain';
import { plateGeometry } from './textures';

/**
 * A family's mausoleum on the hilltop, in the gothic manner of a century ago: grey stone gone green and gold
 * with lichen, buttresses with pinnacles, a steep gable with a rose of coloured glass, a bronze door under a
 * pointed arch whose glass glows from the candles inside. Faces +z; (x, z) is the middle of its front.
 */
export function mausoleum(p: Props, x: number, z: number, ep: number): { glass: THREE.Vector3; rose: THREE.Vector3; step: THREE.Vector3 } {
  const r = p.r;
  const w = 1.6;
  const d = 1.9;
  const H = 2.05;
  const zc = z - d / 2;
  const y0 = Math.min(ground(x - w / 2, z), ground(x + w / 2, z), ground(x - w / 2, z - d), ground(x + w / 2, z - d)) - 0.05;
  const S = { color: 0x938f86 };
  const S2 = { color: 0x868278 };
  const trim = { color: 0xa49e92 };
  // plinth and two worn steps up to the door
  p.carved.add(boxUp(w + 0.3, 0.32, d + 0.3), M(x, y0 - 0.12, zc), S2);
  p.carved.add(wornStep(1.05, 0.2, 0.3, 0.015), M(x, y0 - 0.05, z + 0.3), S2);
  p.carved.add(wornStep(1.25, 0.1, 0.3, 0.015), M(x, y0 - 0.05, z + 0.58), S2);
  // the body, a base course and a cornice
  p.carved.add(boxUp(w, H, d), M(x, y0 + 0.2, zc), S);
  p.carved.add(boxUp(w + 0.08, 0.22, d + 0.08), M(x, y0 + 0.2, zc), S2);
  p.carved.add(boxUp(w + 0.12, 0.08, d + 0.12), M(x, y0 + 0.2 + H - 0.02, zc), trim);
  // buttresses at the corners, each with a pinnacle
  const pin = lathe([[0, 0], [0.09, 0], [0.09, 0.06], [0.06, 0.08], [0.06, 0.12], [0.0, 0.5]], 4);
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const bx = x + sx * (w / 2 + 0.02);
      const bz = zc + sz * (d / 2 + 0.02);
      p.carved.add(boxUp(0.24, H + 0.1, 0.24), M(bx, y0 + 0.18, bz), S);
      p.carved.add(boxUp(0.28, 0.05, 0.28), M(bx, y0 + 0.28 + H, bz), trim);
      p.carved.add(pin, M(bx, y0 + 0.33 + H, bz, Math.PI / 4), trim);
      p.carved.add(new THREE.SphereGeometry(0.035, 6, 4), M(bx, y0 + 0.85 + H, bz), trim);
    }
  // the gable: a steep triangle over the front, coped, with a rose window, and a cross on its apex
  const gh = 1.05;
  const gw = w + 0.1;
  const tri = new THREE.Shape();
  tri.moveTo(-gw / 2, 0);
  tri.lineTo(gw / 2, 0);
  tri.lineTo(0, gh);
  tri.lineTo(-gw / 2, 0);
  const gable = new THREE.ExtrudeGeometry(tri, { depth: d, bevelEnabled: false });
  gable.translate(0, 0, -d);
  p.carved.add(gable, M(x, y0 + 0.2 + H + 0.06, z), S);
  const pitch = Math.atan2(gh, gw / 2);
  const slope = Math.hypot(gh, gw / 2) + 0.1;
  for (const sx of [-1, 1]) {
    // roof slabs and the coping along the gable's edges
    p.carved.add(new THREE.BoxGeometry(slope, 0.07, d + 0.16), M(x + (sx * gw) / 4, y0 + 0.2 + H + 0.06 + gh / 2 + 0.04, zc, 0, 0, -sx * pitch), { color: 0x8a8a80 });
    p.carved.add(new THREE.BoxGeometry(slope, 0.1, 0.16), M(x + (sx * gw) / 4, y0 + 0.2 + H + 0.06 + gh / 2 + 0.06, z + 0.02, 0, 0, -sx * pitch), trim);
  }
  // crockets along the coping
  for (const sx of [-1, 1])
    for (let i = 1; i < 5; i++) {
      const u = i / 5;
      p.carved.add(new THREE.SphereGeometry(0.035, 6, 4), M(x + sx * (gw / 2) * (1 - u), y0 + 0.2 + H + 0.06 + gh * u + 0.13, z + 0.04), trim);
    }
  const apex = y0 + 0.2 + H + 0.06 + gh;
  p.carved.add(boxUp(0.06, 0.4, 0.06), M(x, apex + 0.08, z - 0.02), trim);
  p.carved.add(new THREE.BoxGeometry(0.24, 0.06, 0.06), M(x, apex + 0.36, z - 0.02), trim);
  const rose = new THREE.Vector3(x, y0 + 0.2 + H + 0.06 + 0.42, z + 0.012);
  p.carved.add(new THREE.TorusGeometry(0.22, 0.03, 5, 20), M(rose.x, rose.y, z + 0.015), trim);
  p.stained.add(roseDisc(0.2), M(rose.x, rose.y, rose.z), { color: new THREE.Color(2.2, 1.8, 1.4) });
  // the doorway: a dark pointed recess, moulded, a bronze door with a grille, glass in the arch's head
  p.carved.add(lancet(0.98, 1.82), M(x, y0 + 0.2, z + 0.004), trim);
  p.carved.add(lancet(0.78, 1.66), M(x, y0 + 0.2, z + 0.008), { color: 0x1a1612 });
  p.stained.add(lancet(0.66, 1.56), M(x, y0 + 0.22, z + 0.012), { color: new THREE.Color(2.6, 2.1, 1.7) });
  const doorH = 1.02;
  for (const sx of [-1, 1]) {
    p.gold.add(boxUp(0.33, doorH, 0.035), M(x + sx * 0.168, y0 + 0.2, z + 0.03), { color: 0x4a3a24 });
    // raised panels and a ring pull
    p.gold.add(boxUp(0.24, 0.36, 0.012), M(x + sx * 0.168, y0 + 0.3, z + 0.05), { color: 0x5a4628 });
    p.gold.add(boxUp(0.24, 0.42, 0.012), M(x + sx * 0.168, y0 + 0.74, z + 0.05), { color: 0x5a4628 });
    p.gold.add(new THREE.TorusGeometry(0.03, 0.006, 4, 10), M(x + sx * 0.05, y0 + 0.72, z + 0.06), { color: 0x8a6a38 });
  }
  // a grille of bronze bars over the glass
  for (let i = 0; i < 5; i++) p.iron.add(boxUp(0.012, 0.5, 0.012), M(x - 0.24 + i * 0.12, y0 + 0.2 + doorH, z + 0.02));
  // the family's name on a plaque in the frieze
  p.carved.add(new THREE.BoxGeometry(0.96, 0.2, 0.025), M(x, y0 + 0.2 + H - 0.16, z + 0.012), { color: 0xe2ded4 });
  p.letters.add(plateGeometry(0.92, 0.2, p.atlasRect(ep), [0.3, 0.75]), M(x, y0 + 0.2 + H - 0.16, z + 0.026));
  // a wreath of marigolds on the door, candles up the steps, urns of flowers each side
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    p.flowers.add(new THREE.Vector3(x + Math.cos(a) * 0.12, y0 + 0.2 + 0.98 + Math.sin(a) * 0.12, z + 0.08), 0.45);
  }
  for (let i = 0; i < 5; i++) {
    p.candle(x - 0.42 + i * 0.21, z + 0.42 + (i % 2) * 0.04, 0.12 + r() * 0.18, 0.024, y0 + 0.15 - 0.04);
    p.candle(x - 0.5 + i * 0.25, z + 0.7 + (i % 2) * 0.04, 0.1 + r() * 0.2, 0.024, y0 + 0.05 - 0.04);
  }
  for (const sx of [-1, 1]) {
    const ux = x + sx * (w / 2 + 0.25);
    p.carved.add(boxUp(0.22, 0.4, 0.22), M(ux, y0 - 0.05, z + 0.3), S2);
    p.carved.add(lathe([[0, 0], [0.06, 0], [0.04, 0.04], [0.11, 0.12], [0.1, 0.2], [0.12, 0.22], [0, 0.2]], 12), M(ux, y0 + 0.35, z + 0.3), trim);
    for (let k = 0; k < 7; k++) p.flowers.add(new THREE.Vector3(ux + (r() - 0.5) * 0.14, y0 + 0.62 + r() * 0.1, z + 0.3 + (r() - 0.5) * 0.14), 0.75);
    p.cirio(x + sx * 0.62, z + 0.95, undefined, 0.5);
  }
  // weeds at the plinth's foot
  for (let i = 0; i < 8; i++) {
    const side = i % 2 ? 1 : -1;
    p.tuft(x + side * (w / 2 + 0.2 + r() * 0.08), zc + (r() - 0.5) * d, undefined, 6, 0.2, 0.5);
  }
  return { glass: new THREE.Vector3(x, y0 + 1.5, z + 0.1), rose, step: new THREE.Vector3(x, y0 + 0.2, z + 0.6) };
}
