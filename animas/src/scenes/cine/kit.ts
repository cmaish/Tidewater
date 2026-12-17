import * as THREE from 'three';
import { Batch, M } from '../../common';

/** One batch per material: everything static in the scene is gathered into these and drawn once each. */
export interface Kit {
  /** Painted render (the cinema's cream, the apartments' brick red): tinted per vertex. */
  plaster: Batch;
  /** Dressed stone: kerbs, sills, the cinema's granite base. */
  stone: Batch;
  /** Polished chrome and nickel: trims, frames, bumpers. */
  chrome: Batch;
  /** Black iron: lamp posts, the fire escape, grates, rails. */
  iron: Batch;
  /** Matt paint, enamel, cloth, rubber, wood: tinted per vertex. */
  paint: Batch;
  /** Glossy black glass and lacquer (vitrolite, the booth's base). */
  lacquer: Batch;
  /** Glowing pictures from the atlas (letter boards, posters, windows): brightness in the vertex colour. */
  atlas: Batch;
  /** Neon tubes and lamp globes: colour × brightness in the vertex colour. */
  neon: Batch;
  /** The blade sign's neon (it stutters on its own). */
  blade: Batch;
  /** Window glass: specular only, in the effects layer. */
  glass: Batch;
  /** Printed paper and enamel from the atlas, lit by the scene (magazines, bills, street plates). */
  print: Batch;
  /** The corner block's brick. */
  brick: Batch;
  /** Streaks of grime under ledges and sills (decals). */
  grime: Batch;
  /** The apartments' rooms, seen through their windows (interior-mapped; per-window data in the vertex colour). */
  rooms: Batch;
  /** Indoors (the café's room): painted and polished things, and metal; no shadows cast, not in the street's mirror. */
  inner: Batch;
  innerMetal: Batch;
  /** Small outdoor detail (pigeons, litter, spokes): painted, casts no shadows, left out of the mirror. */
  fine: Batch;
  /** Marquee bulbs: where, their place in the chase, and which chase. */
  bulbs: { p: THREE.Vector3; seq: number; group: number }[];
}

export function newKit(): Kit {
  return {
    plaster: new Batch(),
    stone: new Batch(),
    chrome: new Batch(),
    iron: new Batch(),
    paint: new Batch(),
    lacquer: new Batch(),
    atlas: new Batch(),
    neon: new Batch(),
    blade: new Batch(),
    glass: new Batch(),
    print: new Batch(),
    brick: new Batch(),
    grime: new Batch(),
    rooms: new Batch(),
    inner: new Batch(),
    innerMetal: new Batch(),
    fine: new Batch(),
    bulbs: [],
  };
}

/** A box from (x0, y0, z0) to (x1, y1, z1). */
export function box(b: Batch, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, color: THREE.ColorRepresentation = 0xffffff, uv?: number): void {
  const g = new THREE.BoxGeometry(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0));
  b.add(g, M((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), { color, uv, uvOffset: x0 * 0.37 + z0 * 0.21 });
}

/** Round off the corners of a polyline (so a neon tube bends rather than kinks). */
export function roundCorners(pts: THREE.Vector3[], r: number): THREE.Vector3[] {
  if (pts.length < 3) return pts;
  const out = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const c = pts[i + 1];
    const ab = a.clone().sub(b);
    const cb = c.clone().sub(b);
    const la = ab.length();
    const lc = cb.length();
    if (ab.clone().normalize().dot(cb.clone().normalize()) > -0.95) {
      const p1 = b.clone().addScaledVector(ab, Math.min(r, la * 0.45) / la);
      const p2 = b.clone().addScaledVector(cb, Math.min(r, lc * 0.45) / lc);
      out.push(p1, p1.clone().add(p2).multiplyScalar(0.5).lerp(b, 0.55), p2);
    } else out.push(b);
  }
  out.push(pts[pts.length - 1]);
  return out;
}

/** Neon: a glass tube along each stroke. */
export function tube(b: Batch, pts: THREE.Vector3[], radius: number, color: THREE.Color, closed = false): void {
  const uniq = pts.filter((q, i) => i === 0 || q.distanceTo(pts[i - 1]) > 1e-4);
  const p = closed && uniq.length > 2 && uniq[0].distanceTo(uniq[uniq.length - 1]) < 1e-4 ? uniq.slice(0, -1) : uniq;
  const curve = new THREE.CatmullRomCurve3(closed ? p : roundCorners(p, radius * 3), closed, 'centripetal');
  const len = curve.getLength();
  b.add(new THREE.TubeGeometry(curve, Math.max(4, Math.ceil(len / 0.05)), radius, 6, closed), null, { color });
}

/** Points along an elliptical arc (angles in radians, counter-clockwise with y up). */
export function arc(cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, n = 12): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n;
    out.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]);
  }
  return out;
}

/** The letters of LUCERO as strokes in a unit box (x right, y up). */
export const LETTERS: Record<string, [number, number][][]> = {
  L: [
    [
      [0.2, 1],
      [0.2, 0],
      [0.85, 0],
    ],
  ],
  U: [[[0.16, 1], [0.16, 0.36], ...arc(0.5, 0.36, 0.34, 0.36, Math.PI, Math.PI * 2, 12), [0.84, 1]]],
  C: [arc(0.56, 0.5, 0.4, 0.5, Math.PI * 0.27, Math.PI * 1.73, 18)],
  E: [
    [
      [0.84, 1],
      [0.18, 1],
      [0.18, 0],
      [0.84, 0],
    ],
    [
      [0.18, 0.52],
      [0.7, 0.52],
    ],
  ],
  R: [
    [[0.18, 0], [0.18, 1], [0.5, 1], ...arc(0.5, 0.75, 0.3, 0.25, Math.PI / 2, -Math.PI / 2, 10), [0.18, 0.5]],
    [
      [0.46, 0.5],
      [0.86, 0],
    ],
  ],
  O: [arc(0.5, 0.5, 0.36, 0.5, 0, Math.PI * 2, 28)],
};
