import { M, THREE, lathe, rng } from '../../common';
import { BAY_Z, DOOR_BAY, FLOOR, GROUND, HALL, roofY } from './layout';
import { panel, type Atlas, type Region } from './paint';
import { beam, quad, ringGeo, rod, type Batches } from './parts';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const { x0, x1, z0, z1, eave, ridgeX } = HALL;
const HALF = (x1 - x0) / 2;
/** The lantern along the ridge: its half-width and the height of its sides. */
export const LANTERN = { half: 0.6, top: 9.92, cap: 10.36 };
/** The segmental arch of each truss: springs at the column tops, centre far below. */
const ARCH = { spring: 5.5, rise: 2.4 };
const ARCH_R = (HALF * HALF + ARCH.rise * ARCH.rise) / (2 * ARCH.rise);
const ARCH_CY = ARCH.spring + ARCH.rise - ARCH_R;
const archY = (dx: number) => ARCH_CY + Math.sqrt(Math.max(0, ARCH_R * ARCH_R - dx * dx));

/** A disc mapped to a square atlas region (the clock). */
function disc(rg: Region, r: number, seg = 40): THREE.BufferGeometry {
  const g = new THREE.CircleGeometry(r, seg);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, rg.u0 + uv.getX(i) * (rg.u1 - rg.u0), rg.v0 + uv.getY(i) * (rg.v1 - rg.v0));
  return g;
}

export interface Hall {
  group: THREE.Group;
  update(t: number): void;
}

/**
 * The market hall: cast-iron columns and arched trusses painted bottle green, brick and stone, a pitched glass roof
 * with a louvred lantern along the ridge. The sun side of the roof is whitewashed, as the flower sellers keep it,
 * with a few panes broken or propped open; the far side is clear. The east wall has tall arched windows; the front is
 * open under a frieze with the name and a sunburst gable round the clock.
 */
export function buildHall(B: Batches, atlas: Atlas): Hall {
  const group = new THREE.Group();
  const r = rng(1909);

  // --- Floor, kerb, corner piers ---------------------------------------------------------------------------------
  B.floor.add(new THREE.BoxGeometry(x1 - x0 + 0.3, FLOOR - 0.85, z1 - z0 + 0.55), M((x0 + x1) / 2, (FLOOR + 0.85) / 2, (z0 + z1) / 2 + 0.12), { uv: 0.9 });
  B.stone.add(new THREE.BoxGeometry(x1 - x0 + 0.9, FLOOR - GROUND + 0.02, 0.24), M((x0 + x1) / 2, (FLOOR + GROUND) / 2, z1 + 0.42), { uv: 1.4 });
  for (const [px, pz] of [
    [x0, z1],
    [x1, z1],
    [x0, z0],
    [x1, z0],
  ]) {
    B.stone.add(new THREE.BoxGeometry(0.72, eave + 0.3 - GROUND, 0.72), M(px, (eave + 0.3 + GROUND) / 2, pz), { uv: 1.6, uvOffset: px });
    B.stone.add(new THREE.BoxGeometry(0.86, 0.3, 0.86), M(px, GROUND + 0.15, pz), { uv: 1.6 });
    B.stone.add(new THREE.BoxGeometry(0.88, 0.14, 0.88), M(px, eave + 0.37, pz), { uv: 1.6 });
    B.stone.add(new THREE.BoxGeometry(0.62, 0.1, 0.62), M(px, eave + 0.49, pz), { uv: 1.6 });
    B.stone.add(lathe([[0, 0], [0.16, 0], [0.18, 0.05], [0.1, 0.12], [0.14, 0.2], [0.2, 0.32], [0.17, 0.45], [0.06, 0.52], [0.04, 0.6], [0, 0.62]], 14), M(px, eave + 0.54, pz));
  }

  // --- Cast-iron columns -------------------------------------------------------------------------------------------
  const colProfile: [number, number][] = [
    [0, 0],
    [0.17, 0],
    [0.17, 0.12],
    [0.13, 0.18],
    [0.115, 0.3],
    [0.1, 0.5],
    [0.092, 3.2],
    [0.1, 3.3],
    [0.12, 3.45],
    [0.17, 3.62],
    [0.2, 3.7],
    [0, 3.7],
  ];
  const column = (x: number, z: number, top = ARCH.spring) => {
    const h = top - FLOOR - 0.06;
    const prof = colProfile.map(([rr, y]) => [rr, (y / 3.7) * h] as [number, number]);
    B.iron.add(lathe(prof, 12), M(x, FLOOR, z));
    B.iron.add(new THREE.BoxGeometry(0.4, 0.06, 0.4), M(x, top - 0.03, z));
    B.stone.add(new THREE.BoxGeometry(0.38, 0.26, 0.38), M(x, FLOOR + 0.0, z), { uv: 2 });
    // collar rings at a third of the way up
    B.iron.add(new THREE.TorusGeometry(0.1, 0.022, 5, 12).rotateX(Math.PI / 2), M(x, FLOOR + h * 0.36, z));
  };
  for (let i = 1; i < BAY_Z.length - 1; i++) {
    column(x1, BAY_Z[i]);
    column(x0, BAY_Z[i]);
  }
  // Two slender columns under the front frieze.
  for (const x of [-5.6, -2.4]) column(x, z1, 5.25);

  // --- Eave girders (both sides) and the frieze across the front ----------------------------------------------------
  const girderSide = (x: number) => {
    beam(B.iron, V(x, 6.06, z0), V(x, 6.06, z1), 0.16, 0.1);
    beam(B.iron, V(x, 5.56, z0), V(x, 5.56, z1), 0.14, 0.08);
    for (let z = z1 - 0.215; z > z0; z -= 0.43) B.iron.add(ringGeo(0.2, 0.018, 12).rotateY(Math.PI / 2), M(x, 5.81, z));
    // gutter and its brackets
    B.zinc.add(new THREE.CylinderGeometry(0.09, 0.09, z1 - z0 + 0.6, 10, 1, true, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(-Math.PI / 2), M(x + Math.sign(x - ridgeX) * 0.14, 6.1, (z0 + z1) / 2));
  };
  girderSide(x1);
  girderSide(x0);
  // downpipes at the corners
  for (const [px, pz] of [
    [x1 + 0.22, z1 - 0.45],
    [x1 + 0.22, z0 + 0.45],
    [x0 - 0.22, z1 - 0.45],
    [x0 - 0.22, z0 + 0.45],
  ]) {
    B.zinc.add(new THREE.CylinderGeometry(0.05, 0.05, eave - GROUND, 8), M(px, (eave + GROUND) / 2, pz));
    B.zinc.add(new THREE.CylinderGeometry(0.07, 0.05, 0.16, 8), M(px, GROUND + 0.08, pz));
  }
  // The frieze girder across the front, under the gable, with the name board.
  beam(B.iron, V(x0 + 0.36, 6.08, z1), V(x1 - 0.36, 6.08, z1), 0.2, 0.08);
  beam(B.iron, V(x0 + 0.36, 5.3, z1), V(x1 - 0.36, 5.3, z1), 0.2, 0.09);
  for (let x = x0 + 0.75; x < x1 - 0.5; x += 0.7) {
    if (x > -7.0 && x < -1.0) continue;
    B.iron.add(ringGeo(0.32, 0.022, 16), M(x, 5.69, z1));
  }
  B.black.add(new THREE.BoxGeometry(5.86, 0.86, 0.08), M(ridgeX, 5.69, z1 + 0.08));
  B.atlas.add(panel(atlas.name, 5.64), M(ridgeX, 5.69, z1 + 0.125));
  // drops under the frieze (a scalloped fringe of cast iron)
  for (let x = x0 + 0.5; x < x1 - 0.4; x += 0.24) B.iron.add(new THREE.SphereGeometry(0.035, 6, 4), M(x, 5.23, z1));
  // the same girder along the back
  beam(B.iron, V(x0 + 0.36, 6.08, z0), V(x1 - 0.36, 6.08, z0), 0.2, 0.08);

  // --- Trusses: a segmental arch under each pair of rafters, rings in the spandrels -----------------------------
  const truss = (z: number) => {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 36; i++) {
      const x = x1 - (i / 36) * (x1 - x0);
      pts.push(V(x, archY(x - ridgeX), z));
    }
    for (let i = 0; i < pts.length - 1; i++) beam(B.iron, pts[i], pts[i + 1], 0.1, 0.14);
    for (const side of [1, -1]) {
      const xe = ridgeX + side * HALF;
      const xl = ridgeX + side * LANTERN.half;
      beam(B.iron, V(xe, eave + 0.02, z), V(xl, roofY(xl) - 0.02, z), 0.1, 0.16);
      // rings and posts in the spandrel between the arch and the rafter
      const stops = [4.55, 3.85, 3.05, 2.15, 1.2];
      for (let k = 0; k < stops.length; k++) {
        const dx = stops[k];
        const ya = archY(dx);
        const yr = roofY(ridgeX + dx) - 0.1;
        const gap = yr - ya;
        if (gap > 0.12) B.iron.add(ringGeo(Math.min(0.5, gap * 0.4), 0.02, 14), M(ridgeX + side * dx, (ya + yr) / 2, z));
        const dp = k < stops.length - 1 ? (stops[k] + stops[k + 1]) / 2 : 0.6;
        beam(B.iron, V(ridgeX + side * dp, archY(dp), z), V(ridgeX + side * dp, roofY(ridgeX + dp) - 0.08, z), 0.05, 0.05);
      }
      // ring in the corner between column and arch
      B.iron.add(ringGeo(0.2, 0.022, 14), M(xe - side * 0.3, 5.15, z));
      beam(B.iron, V(xe - side * 0.08, 4.85, z), V(xe - side * 0.48, archY(HALF - 0.48), z), 0.04, 0.04);
    }
    B.iron.add(ringGeo(0.42, 0.028, 20), M(ridgeX, (archY(0) + roofY(ridgeX + LANTERN.half)) / 2 + 0.05, z));
    // tie rod with a medallion and two hangers
    rod(B.black, V(x1 - 0.1, ARCH.spring, z), V(x0 + 0.1, ARCH.spring, z), 0.018, 5);
    B.iron.add(ringGeo(0.22, 0.025, 16), M(ridgeX, ARCH.spring, z));
    for (const s of [-2.6, 2.6]) rod(B.black, V(ridgeX + s, ARCH.spring, z), V(ridgeX + s, archY(s), z), 0.014, 4);
  };
  for (let i = 1; i < BAY_Z.length - 1; i++) truss(BAY_Z[i]);

  // --- The roof: purlins, glazing bars, panes ------------------------------------------------------------------
  const SLOPE_ROWS = 4;
  const COLS = 4;
  for (const side of [1, -1]) {
    const xe = ridgeX + side * HALF;
    const xl = ridgeX + side * LANTERN.half;
    const at = (s: number) => {
      const x = xe + (xl - xe) * s;
      return V(x, roofY(x), 0);
    };
    const n = V(side * (roofY(ridgeX) - eave), HALF, 0).normalize();
    // purlins
    for (let k = 0; k <= SLOPE_ROWS; k++) {
      const p = at(k / SLOPE_ROWS).addScaledVector(n, -0.06);
      beam(B.iron, V(p.x, p.y, z0 - 0.1), V(p.x, p.y, z1 + 0.1), 0.07, 0.11);
    }
    // glazing bars (every truss line is a rafter, already drawn as part of the truss; the gable ends here)
    for (let i = 0; i < BAY_Z.length - 1; i++) {
      for (let c = 0; c <= COLS; c++) {
        if (c === 0 && i > 0) continue;
        const z = BAY_Z[i] - ((BAY_Z[i] - BAY_Z[i + 1]) * c) / COLS;
        const a = at(0).addScaledVector(n, -0.01);
        const b = at(1).addScaledVector(n, -0.01);
        const fat = c === 0 || c === COLS;
        beam(B.iron, V(a.x, a.y, z), V(b.x, b.y, z), fat ? 0.08 : 0.03, fat ? 0.12 : 0.05);
      }
    }
    // panes
    for (let i = 0; i < BAY_Z.length - 1; i++)
      for (let c = 0; c < COLS; c++)
        for (let k = 0; k < SLOPE_ROWS; k++) {
          const zA = BAY_Z[i] - ((BAY_Z[i] - BAY_Z[i + 1]) * c) / COLS;
          const zB = BAY_Z[i] - ((BAY_Z[i] - BAY_Z[i + 1]) * (c + 1)) / COLS;
          const lo = at(k / SLOPE_ROWS).addScaledVector(n, 0.02);
          const hi = at((k + 1) / SLOPE_ROWS).addScaledVector(n, 0.02);
          const key = `${i},${c},${k}`;
          if (side > 0) {
            // the sun side: whitewashed, a few panes gone, a few propped open
            if (EAST_MISSING.has(key)) continue;
            let l0 = lo.clone();
            let l1 = lo.clone();
            if (EAST_VENT.has(key)) {
              const v = lo.clone().sub(hi);
              const len = v.length();
              v.normalize();
              const th = 0.5;
              const nv = v.clone().multiplyScalar(Math.cos(th) * len).addScaledVector(n, Math.sin(th) * len);
              l0 = hi.clone().add(nv);
              l1 = l0.clone();
              // the opener's iron frame
              beam(B.iron, V(l0.x, l0.y, zA), V(l0.x, l0.y, zB), 0.03, 0.03);
              rod(B.black, V((l0.x + lo.x) / 2, (l0.y + lo.y) / 2 - 0.05, (zA + zB) / 2), V(lo.x, lo.y, (zA + zB) / 2), 0.008, 4);
            }
            const a = V(l0.x, l0.y, zA);
            const b = V(l1.x, l1.y, zB);
            const c2 = V(hi.x, hi.y, zB);
            const d = V(hi.x, hi.y, zA);
            const nn = b.clone().sub(a).cross(c2.clone().sub(a)).normalize();
            const out = nn.dot(n) >= 0 ? nn : nn.negate();
            const tint = 0.9 + r() * 0.12;
            B.white.add(quad(a, b, c2, d, out), null, { color: new THREE.Color(tint, tint * 0.985, tint * 0.95) });
            const off = out.clone().multiplyScalar(-0.012);
            B.glow.add(quad(a.clone().add(off), b.clone().add(off), c2.clone().add(off), d.clone().add(off), out.clone().negate()), null, { color: new THREE.Color().setScalar(0.85 + r() * 0.3) });
          } else {
            if (WEST_MISSING.has(key)) continue;
            B.glass.add(quad(V(lo.x, lo.y, zA), V(lo.x, lo.y, zB), V(hi.x, hi.y, zB), V(hi.x, hi.y, zA), n), null, { color: new THREE.Color().setScalar(0.85 + r() * 0.2) });
          }
        }
  }

  // --- The lantern along the ridge: louvred sides, a zinc cap, cresting and finials --------------------------------
  {
    const yb = roofY(ridgeX + LANTERN.half);
    for (const side of [1, -1]) {
      const x = ridgeX + side * LANTERN.half;
      for (let i = 0; i < BAY_Z.length; i++) beam(B.iron, V(x, yb, BAY_Z[i]), V(x, LANTERN.top, BAY_Z[i]), 0.06, 0.06);
      beam(B.iron, V(x, LANTERN.top, z0), V(x, LANTERN.top, z1), 0.08, 0.08);
      for (let k = 0; k < 3; k++) {
        const y = yb + 0.16 + k * 0.23;
        B.zinc.add(new THREE.BoxGeometry(0.02, 0.24, z1 - z0), M(x, y, (z0 + z1) / 2, 0, 0, side * 0.75));
      }
      // cap
      const a = V(x + side * 0.16, LANTERN.top - 0.04, 0);
      const b = V(ridgeX, LANTERN.cap, 0);
      const len = a.distanceTo(b);
      const ang = Math.atan2(b.y - a.y, Math.abs(b.x - a.x));
      B.zinc.add(new THREE.BoxGeometry(len, 0.04, z1 - z0 + 0.3), M((a.x + b.x) / 2, (a.y + b.y) / 2, (z0 + z1) / 2, 0, 0, side * ang));
    }
    // gable ends of the lantern
    for (const z of [z0 - 0.14, z1 + 0.14]) {
      const sh = new THREE.Shape();
      sh.moveTo(-LANTERN.half - 0.16, yb);
      sh.lineTo(LANTERN.half + 0.16, yb);
      sh.lineTo(LANTERN.half + 0.16, LANTERN.top - 0.04);
      sh.lineTo(0, LANTERN.cap);
      sh.lineTo(-LANTERN.half - 0.16, LANTERN.top - 0.04);
      B.zinc.add(new THREE.ExtrudeGeometry(sh, { depth: 0.04, bevelEnabled: false }), M(ridgeX, 0, z - 0.02));
    }
    // cresting
    for (let z = z1 - 0.05; z > z0; z -= 0.34) {
      B.iron.add(new THREE.ConeGeometry(0.035, 0.2, 5), M(ridgeX, LANTERN.cap + 0.1, z));
      B.iron.add(new THREE.TorusGeometry(0.06, 0.012, 4, 10), M(ridgeX, LANTERN.cap + 0.08, z - 0.17, Math.PI / 2));
    }
    for (const z of [z0 - 0.15, z1 + 0.15]) {
      B.iron.add(new THREE.CylinderGeometry(0.025, 0.04, 0.6, 6), M(ridgeX, LANTERN.cap + 0.3, z));
      B.iron.add(new THREE.SphereGeometry(0.08, 10, 8), M(ridgeX, LANTERN.cap + 0.62, z));
      B.iron.add(new THREE.ConeGeometry(0.03, 0.3, 6), M(ridgeX, LANTERN.cap + 0.82, z));
    }
  }

  // --- The front gable: a sunburst of iron round the clock, glazed -------------------------------------------------
  const hub = V(ridgeX, 7.25, z1);
  {
    const yb = roofY(ridgeX + LANTERN.half);
    const outline = [V(x1 - 0.36, eave + 0.12, 0), V(ridgeX + LANTERN.half, yb, 0), V(ridgeX - LANTERN.half, yb, 0), V(x0 + 0.36, eave + 0.12, 0)];
    const sh = new THREE.Shape(outline.map((p) => new THREE.Vector2(p.x, p.y)));
    B.glass.add(new THREE.ShapeGeometry(sh), M(0, 0, z1 - 0.03));
    // barge boards along the rafters, with drops
    for (const side of [1, -1]) {
      const xe = ridgeX + side * HALF;
      const xl = ridgeX + side * LANTERN.half;
      for (const z of [z1, z0]) {
        beam(B.iron, V(xe, eave + 0.05, z + (z === z1 ? 0.04 : -0.04)), V(xl, roofY(xl) + 0.02, z + (z === z1 ? 0.04 : -0.04)), 0.06, 0.24);
      }
      for (let s = 0.04; s < 0.97; s += 0.055) {
        const x = xe + (xl - xe) * s;
        B.iron.add(new THREE.SphereGeometry(0.03, 6, 4), M(x, roofY(x) - 0.14, z1 + 0.05));
      }
    }
    // rays from the clock out to the edges of the gable
    const edges: [THREE.Vector2, THREE.Vector2][] = [];
    const ol = outline.map((p) => new THREE.Vector2(p.x, p.y));
    for (let i = 0; i < ol.length; i++) edges.push([ol[i], ol[(i + 1) % ol.length]]);
    const h2 = new THREE.Vector2(hub.x, hub.y);
    const RAYS = 20;
    for (let k = 0; k < RAYS; k++) {
      const a = (k / RAYS) * Math.PI * 2 + 0.08;
      const d = new THREE.Vector2(Math.cos(a), Math.sin(a));
      let tBest = Infinity;
      for (const [p, q] of edges) {
        const e = q.clone().sub(p);
        const den = d.x * e.y - d.y * e.x;
        if (Math.abs(den) < 1e-6) continue;
        const w = p.clone().sub(h2);
        const t = (w.x * e.y - w.y * e.x) / den;
        const u = (w.x * d.y - w.y * d.x) / den;
        if (t > 0 && u >= 0 && u <= 1) tBest = Math.min(tBest, t);
      }
      if (!isFinite(tBest)) continue;
      const end = h2.clone().addScaledVector(d, tBest - 0.04);
      const start = h2.clone().addScaledVector(d, 0.66);
      beam(B.iron, V(start.x, start.y, z1 - 0.01), V(end.x, end.y, z1 - 0.01), 0.04, 0.05);
    }
    // two concentric arcs, clipped to the gable
    for (const rad of [1.25, 2.05]) {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 48; i++) {
        const a = (i / 48) * Math.PI;
        pts.push(V(hub.x + Math.cos(a) * rad * 1.35, hub.y + Math.sin(a) * rad * 0.85 - 0.0, z1 - 0.01));
      }
      for (let i = 0; i < pts.length - 1; i++) {
        const p = pts[i];
        const q = pts[i + 1];
        if (p.y > roofY(p.x) - 0.08 || q.y > roofY(q.x) - 0.08) continue;
        beam(B.iron, p, q, 0.035, 0.05);
      }
    }
    // the clock
    B.iron.add(new THREE.CylinderGeometry(0.68, 0.68, 0.12, 32).rotateX(Math.PI / 2), M(hub.x, hub.y, z1 + 0.02));
    B.iron.add(new THREE.TorusGeometry(0.66, 0.045, 6, 32), M(hub.x, hub.y, z1 + 0.09));
    B.atlas.add(disc(atlas.clock, 0.6), M(hub.x, hub.y, z1 + 0.085));
  }
  const hands = new THREE.Group();
  const handMat = new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.5, metalness: 0.4 });
  const hourHand = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.34, 0.015).translate(0, 0.13, 0), handMat);
  const minuteHand = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.5, 0.015).translate(0, 0.2, 0), handMat);
  hourHand.position.set(hub.x, hub.y, z1 + 0.1);
  minuteHand.position.set(hub.x, hub.y, z1 + 0.115);
  hands.add(hourHand, minuteHand);
  group.add(hands);

  // --- East wall: brick dado, arched windows in iron panels, the delivery door ---------------------------------------
  for (let i = 0; i < BAY_Z.length - 1; i++) {
    const zf = BAY_Z[i] - (i === 0 ? 0.36 : 0.1);
    const zb = BAY_Z[i + 1] + (i === BAY_Z.length - 2 ? 0.36 : 0.1);
    const zc = (zf + zb) / 2;
    const w = zf - zb;
    if (i === DOOR_BAY) {
      // the opening, jambs, the fanlit panel above, the doors swung back against the wall
      const top = 3.9;
      for (const s of [-1, 1]) B.iron.add(new THREE.BoxGeometry(0.16, top - FLOOR, 0.12), M(x1, (top + FLOOR) / 2, zc + s * (w / 2 - 0.06)));
      const sh = new THREE.Shape();
      sh.moveTo(-w / 2, 0);
      sh.lineTo(w / 2, 0);
      sh.lineTo(w / 2, 5.52 - top);
      sh.lineTo(-w / 2, 5.52 - top);
      const hole = new THREE.Path();
      hole.absarc(0, 0.12, 0.56, 0, Math.PI, false);
      hole.lineTo(-0.56, 0.12);
      sh.holes.push(hole);
      B.iron.add(new THREE.ExtrudeGeometry(sh, { depth: 0.05, bevelEnabled: false, curveSegments: 10 }).rotateY(Math.PI / 2), M(x1 - 0.025, top, zc));
      const fan = new THREE.Shape();
      fan.absarc(0, 0.12, 0.56, 0, Math.PI, false);
      fan.lineTo(0.56, 0.12);
      B.glass.add(new THREE.ShapeGeometry(fan, 12).rotateY(Math.PI / 2), M(x1, top, zc));
      for (let k = 1; k < 6; k++) {
        const a = (k / 6) * Math.PI;
        beam(B.iron, V(x1, top + 0.12, zc), V(x1, top + 0.12 + Math.sin(a) * 0.56, zc - Math.cos(a) * 0.56), 0.03, 0.03);
      }
      beam(B.iron, V(x1 + 0.02, top, zc - w / 2), V(x1 + 0.02, top, zc + w / 2), 0.1, 0.12);
      // doors: planks with iron straps
      const leafW = w / 2 - 0.08;
      for (const [hz, dirz, ang] of [
        // one leaf swung back, the other pulled to against the low sun
        [zc + w / 2 - 0.1, -1, 1.92],
        [zc - w / 2 + 0.1, 1, 0.42],
      ] as const) {
        const dx = Math.sin(ang);
        const dz = dirz * Math.cos(ang);
        const ry = Math.atan2(dx, dz);
        const cx = x1 + 0.06 + (dx * leafW) / 2;
        const cz = hz + (dz * leafW) / 2;
        B.wood.add(new THREE.BoxGeometry(0.05, top - FLOOR - 0.06, leafW), M(cx, (top + FLOOR) / 2, cz, ry), { uv: 2.2, color: 0x3b6a55 });
        for (const y of [FLOOR + 0.35, top - 0.4, (FLOOR + top) / 2]) B.black.add(new THREE.BoxGeometry(leafW * 0.95, 0.06, 0.07), M(cx, y, cz, ry + Math.PI / 2));
      }
      B.atlas.add(panel(atlas.door, 1.3), M(x1 + 0.06, 4.75, zc, Math.PI / 2));
      continue;
    }
    // dado
    B.stone.add(new THREE.BoxGeometry(0.34, 0.25, w), M(x1, GROUND + 0.125, zc), { uv: 1.6 });
    B.brick.add(new THREE.BoxGeometry(0.3, 2.0 - GROUND - 0.25, w), M(x1, (2.0 + GROUND + 0.25) / 2, zc), { uv: 2.6, uvOffset: i * 0.37 });
    B.stone.add(new THREE.BoxGeometry(0.4, 0.08, w + 0.02), M(x1 + 0.02, 2.04, zc), { uv: 1.6 });
    // iron panel with two arched lights and an oculus
    const H = 5.52 - 2.08;
    const wl = (w - 3 * 0.14) / 2;
    const top = 2.62;
    const sh = new THREE.Shape();
    sh.moveTo(-w / 2, 0);
    sh.lineTo(w / 2, 0);
    sh.lineTo(w / 2, H);
    sh.lineTo(-w / 2, H);
    const lights: THREE.Shape[] = [];
    for (const k of [0, 1]) {
      const cu = (k - 0.5) * (wl + 0.14);
      const hole = new THREE.Path();
      hole.moveTo(cu - wl / 2, 0.14);
      hole.lineTo(cu + wl / 2, 0.14);
      hole.lineTo(cu + wl / 2, top - wl / 2);
      hole.absarc(cu, top - wl / 2, wl / 2, 0, Math.PI, false);
      hole.lineTo(cu - wl / 2, 0.14);
      sh.holes.push(hole);
      const l = new THREE.Shape();
      l.moveTo(cu - wl / 2, 0.14);
      l.lineTo(cu + wl / 2, 0.14);
      l.lineTo(cu + wl / 2, top - wl / 2);
      l.absarc(cu, top - wl / 2, wl / 2, 0, Math.PI, false);
      lights.push(l);
    }
    const oc = new THREE.Path();
    oc.absarc(0, 3.02, 0.17, 0, Math.PI * 2, true);
    sh.holes.push(oc);
    B.iron.add(new THREE.ExtrudeGeometry(sh, { depth: 0.05, bevelEnabled: false, curveSegments: 8 }).rotateY(Math.PI / 2), M(x1 - 0.025, 2.08, zc));
    // Each light is glazed in small panes (two across, four up, and the arched head). Most are whitewashed against
    // the sun, as the roof is; a few are clear, one or two broken, and one has a peephole wiped in the whitewash:
    // the low sun comes in only through those, so the air inside carries separate shafts rather than one glow.
    lights.forEach((_l, k) => {
      const cu = (k - 0.5) * (wl + 0.14);
      const zl = zc - cu;
      const rows = [2.08 + 0.14, 2.08 + 0.72, 2.08 + 1.3, 2.08 + 1.88, 2.08 + top - wl / 2];
      const pat = PANES[(i * 2 + k) % PANES.length];
      const pw = wl / 2;
      const pane = (state: string, y0: number, y1: number, zcp: number, w: number) => {
        const h = y1 - y0;
        const yc = (y0 + y1) / 2;
        const dirt = new THREE.Color().setScalar(0.82 + r() * 0.3);
        if (state === 'b') return;
        if (state !== 'w') B.glass.add(new THREE.PlaneGeometry(w, h).rotateY(Math.PI / 2), M(x1, yc, zcp), { color: dirt });
        if (state === 'c') return;
        if (state === 's') {
          // whitewash with a round peephole wiped in it
          const sh = new THREE.Shape();
          sh.moveTo(-w / 2, -h / 2);
          sh.lineTo(w / 2, -h / 2);
          sh.lineTo(w / 2, h / 2);
          sh.lineTo(-w / 2, h / 2);
          const hole = new THREE.Path();
          hole.absellipse((r() - 0.5) * w * 0.3, (r() - 0.2) * h * 0.3, w * 0.28, h * 0.22, 0, Math.PI * 2, true, 0);
          sh.holes.push(hole);
          B.white.add(new THREE.ShapeGeometry(sh, 10).rotateY(Math.PI / 2), M(x1 + 0.006, yc, zcp), { color: new THREE.Color().setScalar(0.9 + r() * 0.15) });
          B.glow.add(new THREE.ShapeGeometry(sh, 10).rotateY(-Math.PI / 2), M(x1 - 0.006, yc, zcp), { color: new THREE.Color().setScalar(0.8 + r() * 0.25) });
          return;
        }
        B.white.add(new THREE.PlaneGeometry(w, h).rotateY(Math.PI / 2), M(x1 + 0.006, yc, zcp), { color: new THREE.Color().setScalar(0.88 + r() * 0.16) });
        B.glow.add(new THREE.PlaneGeometry(w, h).rotateY(-Math.PI / 2), M(x1 - 0.006, yc, zcp), { color: new THREE.Color().setScalar(0.75 + r() * 0.3) });
      };
      for (let row = 0; row < 4; row++)
        for (let col = 0; col < 2; col++) pane(pat[row * 2 + col], rows[row], rows[row + 1], zl + (col - 0.5) * pw, pw);
      // the arched head, in one piece
      {
        const st = pat[8];
        const yS = rows[4];
        const head = new THREE.CircleGeometry(wl / 2, 12, 0, Math.PI).rotateY(Math.PI / 2);
        if (st !== 'b') B.glass.add(head.clone(), M(x1, yS, zl), { color: new THREE.Color().setScalar(0.85 + r() * 0.2) });
        if (st === 'w') {
          B.white.add(head.clone(), M(x1 + 0.006, yS, zl), { color: new THREE.Color().setScalar(0.9 + r() * 0.12) });
          B.glow.add(new THREE.CircleGeometry(wl / 2, 12, 0, Math.PI).rotateY(-Math.PI / 2), M(x1 - 0.006, yS, zl), { color: new THREE.Color().setScalar(0.8 + r() * 0.25) });
        }
      }
      for (const y of rows.slice(1, 4)) beam(B.iron, V(x1, y, zl - wl / 2), V(x1, y, zl + wl / 2), 0.03, 0.03);
      beam(B.iron, V(x1, rows[0], zl), V(x1, rows[4] + wl / 2, zl), 0.025, 0.025);
    });
    beam(B.iron, V(x1, 2.08 + 3.02, zc - 0.17), V(x1, 2.08 + 3.02, zc + 0.17), 0.02, 0.02);
  }

  // --- West wall: dado and glazed iron screens -------------------------------------------------------------------
  for (let i = 0; i < BAY_Z.length - 1; i++) {
    const zf = BAY_Z[i] - (i === 0 ? 0.36 : 0.1);
    const zb = BAY_Z[i + 1] + (i === BAY_Z.length - 2 ? 0.36 : 0.1);
    const zc = (zf + zb) / 2;
    const w = zf - zb;
    B.stone.add(new THREE.BoxGeometry(0.34, 0.25, w), M(x0, GROUND + 0.125, zc), { uv: 1.6 });
    B.brick.add(new THREE.BoxGeometry(0.3, 2.3 - GROUND - 0.25, w), M(x0, (2.3 + GROUND + 0.25) / 2, zc), { uv: 2.6, uvOffset: i * 0.53 });
    B.stone.add(new THREE.BoxGeometry(0.4, 0.08, w + 0.02), M(x0 - 0.02, 2.34, zc), { uv: 1.6 });
    const yb = 2.38;
    const yt = 5.52;
    for (const y of [yb, yt]) beam(B.iron, V(x0, y, zb), V(x0, y, zf), 0.07, 0.07);
    for (const z of [zb, zf]) beam(B.iron, V(x0, yb, z), V(x0, yt, z), 0.07, 0.07);
    for (let k = 1; k < 4; k++) beam(B.iron, V(x0, yb, zb + (w * k) / 4), V(x0, yt, zb + (w * k) / 4), 0.035, 0.04);
    for (let k = 1; k < 5; k++) beam(B.iron, V(x0, yb + ((yt - yb) * k) / 5, zb), V(x0, yb + ((yt - yb) * k) / 5, zf), 0.035, 0.04);
    B.glass.add(new THREE.PlaneGeometry(w, yt - yb).rotateY(-Math.PI / 2), M(x0, (yb + yt) / 2, zc), { color: new THREE.Color().setScalar(0.7 + r() * 0.2) });
  }

  // --- Back wall: brick to the eaves, a gable with an oculus, a painted dado inside -----------------------------------
  {
    const zc = z0;
    B.stone.add(new THREE.BoxGeometry(x1 - x0 - 0.7, 0.25, 0.34), M((x0 + x1) / 2, GROUND + 0.125, zc), { uv: 1.6 });
    B.brick.add(new THREE.BoxGeometry(x1 - x0 - 0.7, 5.52 - GROUND - 0.25, 0.3), M((x0 + x1) / 2, (5.52 + GROUND + 0.25) / 2, zc), { uv: 2.6 });
    const sh = new THREE.Shape();
    const yb = roofY(ridgeX + LANTERN.half);
    sh.moveTo(x0 + 0.36, 5.52);
    sh.lineTo(x1 - 0.36, 5.52);
    sh.lineTo(x1 - 0.36, eave + 0.1);
    sh.lineTo(ridgeX + LANTERN.half, yb);
    sh.lineTo(ridgeX - LANTERN.half, yb);
    sh.lineTo(x0 + 0.36, eave + 0.1);
    const oc = new THREE.Path();
    oc.absarc(ridgeX, 7.55, 0.6, 0, Math.PI * 2, true);
    sh.holes.push(oc);
    const gable = new THREE.ExtrudeGeometry(sh, { depth: 0.3, bevelEnabled: false, curveSegments: 16 });
    B.brick.add(gable, M(0, 0, zc - 0.15), { uv: 2.6 });
    B.iron.add(new THREE.TorusGeometry(0.6, 0.05, 6, 28), M(ridgeX, 7.55, zc + 0.16));
    B.iron.add(new THREE.TorusGeometry(0.6, 0.05, 6, 28), M(ridgeX, 7.55, zc - 0.16));
    for (const a of [0, Math.PI / 2, Math.PI / 4, -Math.PI / 4]) B.iron.add(new THREE.BoxGeometry(1.2, 0.035, 0.035), M(ridgeX, 7.55, zc, 0, 0, a));
    B.glass.add(new THREE.CircleGeometry(0.6, 24), M(ridgeX, 7.55, zc));
    B.plaster.add(new THREE.BoxGeometry(x1 - x0 - 0.8, 1.2, 0.02), M((x0 + x1) / 2, FLOOR + 0.6, zc + 0.16), { uv: 0.8, color: 0x8fb39b });
    B.plaster.add(new THREE.BoxGeometry(x1 - x0 - 0.8, 0.06, 0.04), M((x0 + x1) / 2, FLOOR + 1.22, zc + 0.17), { uv: 0.8, color: 0x3e6b52 });
    B.atlas.add(panel(atlas.signs.mayoreo, 1.6), M(-1.8, 3.3, zc + 0.17));
  }

  return {
    group,
    update(t: number) {
      const minutes = 47 + t / 60;
      minuteHand.rotation.z = -(minutes / 60) * Math.PI * 2;
      hourHand.rotation.z = -((6 + minutes / 60) / 12) * Math.PI * 2;
    },
  };
}

/** Panes of the sun side left open: (bay, column, row up the slope). */
const EAST_MISSING = new Set(['0,1,2', '1,3,1', '1,0,3', '2,2,0', '2,1,2', '3,3,2', '4,0,1', '3,0,0']);
const EAST_VENT = new Set(['0,3,0', '1,2,2', '2,0,1', '3,1,3', '4,2,2', '0,0,3', '2,3,3']);
const WEST_MISSING = new Set(['1,2,1', '3,0,2', '2,3,0']);
/**
 * The east windows' panes, light by light: two across and four up from the sill, then the arched head.
 * w whitewashed, c clear, s whitewashed with a peephole wiped in it, b broken out.
 */
const PANES = ['wwswwcwcc', 'wwwwcwbww', 'wswwwccww', 'wwwwcwwcw', 'wwwwwbcww', 'swwwcwwwc', 'wwwcwwcww', 'wwwwwcwbw'];
