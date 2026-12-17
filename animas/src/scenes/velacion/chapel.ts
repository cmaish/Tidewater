import { THREE, Batch, M, boxUp, lathe, rng, smooth, type SharedUniforms } from '../../common';
import type { Props } from './props';
import { lancet, roseDisc } from './graves';
import { FRONT_Z, ground } from './terrain';

/**
 * The top of the hill: a whitewashed chapel with a bell tower whose bell swings now and then, its door open on
 * a candlelit altar; columnar cypresses and an old twisted tree. At the bottom: the gate, its iron overthrow and
 * a lantern on each pillar.
 */
export const CHAPEL = { x: -0.4, w: 3.3, d: 2.95, front: -6.9 };
export const TOWER = { x: -2.62, z: CHAPEL.front + 0.1 - 0.575 };

export interface Chapel {
  group: THREE.Group;
  pickables: THREE.Object3D[];
  /** Inside the door (for the room light), and on the step outside. */
  nave: THREE.Vector3;
  door: THREE.Vector3;
  doorTarget: THREE.Vector3;
  oculus: THREE.Vector3;
  lanterns: THREE.Vector3[];
  altar: THREE.Vector3;
  update(t: number, dt: number): void;
}

export function buildChapel(shared: SharedUniforms, p: Props, stone: Batch): Chapel {
  const group = new THREE.Group();
  const pickables: THREE.Object3D[] = [];
  const r = rng(1414);
  const { x: cx, w, d, front } = CHAPEL;
  const back = front - d;
  const y0 = Math.min(ground(cx - w / 2, front), ground(cx + w / 2, front), ground(cx, back), ground(TOWER.x, TOWER.z)) - 0.05;
  const lime = new THREE.Color(0xf0ece2);
  const lime2 = new THREE.Color(0xe4ded0);
  const blue = new THREE.Color(0x3a78a8);
  const ochre = new THREE.Color(0xc89a48);
  const H = 3.0;
  const T = 0.26;

  // --- Plinth and floor -------------------------------------------------------------------------------------------
  stone.add(boxUp(w + 0.4, 0.5, d + 0.4), M(cx, y0 - 0.35, front - d / 2), { uv: 1.2, color: 0xa49a88 });
  stone.add(boxUp(1.8, 0.1, 0.72), M(cx, y0 + 0.05, front + 0.44), { uv: 1.4, color: 0xa89e8c });
  p.carved.add(boxUp(w - 2 * T, 0.02, d - T), M(cx, y0 + 0.15, front - d / 2 - T / 2), { color: 0x8a7a64 });

  // --- Walls: sides and back as slabs; a dado band of blue paint along the foot, as village chapels have ----------
  const wallShade = (q: THREE.Vector3, _n: THREE.Vector3, c: THREE.Color) => {
    c.copy(lime);
    const h = q.y - y0;
    if (h < 0.75) c.copy(blue).lerp(lime2, 0.15);
    else if (h < 0.82) c.copy(ochre);
    // rain streaks and a damp foot
    c.multiplyScalar(0.93 + Math.sin(q.x * 23 + q.z * 17) * 0.03 - Math.max(0, 0.3 - h) * 0.4);
  };
  for (const s of [-1, 1]) p.paint.add(boxUp(T, H, d), M(cx + s * (w / 2 - T / 2), y0 + 0.15, front - d / 2), { uv: 1.2, shade: wallShade });
  p.paint.add(boxUp(w, H, T), M(cx, y0 + 0.15, back + T / 2), { uv: 1.2, shade: wallShade });
  // buttresses at the back corners
  for (const s of [-1, 1]) p.paint.add(boxUp(0.36, H * 0.75, 0.5), M(cx + s * (w / 2 + 0.08), y0 + 0.15, back + 0.35, 0, 0, 0), { uv: 1.2, shade: wallShade });

  // --- The facade: a curved gable above the roofline, an arched door, a round window ------------------------------
  const fw = w + 0.2;
  const sh = new THREE.Shape();
  sh.moveTo(-fw / 2, 0);
  sh.lineTo(fw / 2, 0);
  sh.lineTo(fw / 2, H + 0.25);
  sh.bezierCurveTo(fw / 2 - 0.1, H + 0.7, fw / 4, H + 0.45, fw / 4 - 0.1, H + 0.95);
  sh.bezierCurveTo(0.35, H + 1.2, 0.3, H + 1.45, 0, H + 1.55);
  sh.bezierCurveTo(-0.3, H + 1.45, -0.35, H + 1.2, -fw / 4 + 0.1, H + 0.95);
  sh.bezierCurveTo(-fw / 4, H + 0.45, -fw / 2 + 0.1, H + 0.7, -fw / 2, H + 0.25);
  sh.lineTo(-fw / 2, 0);
  const dw = 1.08;
  const dh = 1.85;
  const door = new THREE.Path();
  door.moveTo(-dw / 2, 0.02);
  door.lineTo(dw / 2, 0.02);
  door.lineTo(dw / 2, dh);
  door.absarc(0, dh, dw / 2, 0, Math.PI, false);
  door.lineTo(-dw / 2, 0.02);
  const ocY = H + 0.55;
  const oc = new THREE.Path();
  oc.absarc(0, ocY, 0.26, 0, Math.PI * 2, true);
  sh.holes.push(door, oc);
  const fd = 0.34;
  const facade = new THREE.ExtrudeGeometry(sh, { depth: fd, bevelEnabled: false, curveSegments: 18 });
  facade.translate(0, 0, -fd);
  p.paint.add(facade, M(cx, y0 + 0.15, front + 0.05), { uv: 1.2, shade: wallShade });
  // trim: a cornice line, the door's surround and the oculus' ring, in ochre; pilasters at the corners
  p.paint.add(new THREE.BoxGeometry(fw + 0.12, 0.12, 0.1), M(cx, y0 + 0.15 + H + 0.2, front + 0.08), { color: ochre });
  p.paint.add(new THREE.TorusGeometry(dw / 2 + 0.06, 0.06, 6, 20, Math.PI), M(cx, y0 + 0.15 + dh, front + 0.07), { color: ochre });
  for (const s of [-1, 1]) {
    p.paint.add(boxUp(0.12, dh, 0.08), M(cx + s * (dw / 2 + 0.06), y0 + 0.15, front + 0.07), { color: ochre });
    p.paint.add(boxUp(0.24, H + 0.2, 0.1), M(cx + s * (fw / 2 - 0.12), y0 + 0.15, front + 0.09), { color: lime2 });
    // pinnacles
    p.paint.add(new THREE.ConeGeometry(0.09, 0.4, 8).translate(0, 0.2, 0), M(cx + s * (fw / 2 - 0.12), y0 + 0.15 + H + 0.3, front - 0.05), { color: lime });
    p.paint.add(new THREE.SphereGeometry(0.06, 8, 6), M(cx + s * (fw / 2 - 0.12), y0 + 0.15 + H + 0.72, front - 0.05), { color: lime });
  }
  p.paint.add(new THREE.TorusGeometry(0.29, 0.045, 6, 22), M(cx, y0 + 0.15 + ocY, front + 0.07), { color: ochre });
  // the oculus: a rose of coloured glass, lit by the candles inside
  p.stained.add(roseDisc(0.27), M(cx, y0 + 0.15 + ocY, front - fd + 0.08), { color: new THREE.Color(1.5, 1.25, 1.0) });
  // tall lancet windows down both sides of the nave, glowing faintly, in ochre surrounds
  for (const sx of [-1, 1])
    for (const wz of [front - 1.55, front - 2.4]) {
      const wx = cx + sx * (w / 2 + 0.004);
      p.paint.add(lancet(0.5, 1.1), M(wx, y0 + 1.2, wz, sx * Math.PI / 2), { color: ochre });
      p.stained.add(lancet(0.36, 0.95), M(wx + sx * 0.006, y0 + 1.27, wz, sx * Math.PI / 2), { color: new THREE.Color(0.9, 0.75, 0.6) });
      p.paint.add(boxUp(0.6, 0.06, 0.1).rotateY(Math.PI / 2), M(wx + sx * 0.03, y0 + 1.14, wz), { color: lime2 });
    }
  // an iron cross on the gable
  p.iron.add(boxUp(0.05, 0.55, 0.05), M(cx, y0 + 0.15 + H + 1.5, front - fd / 2 + 0.05));
  p.iron.add(new THREE.BoxGeometry(0.3, 0.05, 0.05), M(cx, y0 + 0.15 + H + 1.88, front - fd / 2 + 0.05));
  // a little niche with a statue-less shell, over the door
  p.paint.add(new THREE.SphereGeometry(0.16, 12, 8, 0, Math.PI, 0, Math.PI / 2).rotateX(-Math.PI / 2), M(cx, y0 + 0.15 + H - 0.42, front + 0.06), { color: ochre });

  // the doors, opened inward
  for (const s of [-1, 1]) {
    const hx = cx + s * (dw / 2 - 0.02);
    const leaf = new THREE.BoxGeometry(dw / 2, dh + 0.25, 0.06).translate((-s * dw) / 4, (dh + 0.25) / 2, 0);
    p.wood.add(leaf, M(hx, y0 + 0.16, front - fd - 0.04, s * 1.25), { color: 0x6a4a2e });
    for (const hy of [0.4, 1.0, 1.6]) p.iron.add(new THREE.BoxGeometry(dw / 2 - 0.06, 0.04, 0.01).translate((-s * dw) / 4, 0, 0.035), M(hx, y0 + 0.16 + hy, front - fd - 0.04, s * 1.25));
  }

  // --- Roof: a pitched roof of tiles on the nave, with the ridge along it -----------------------------------------
  const pitch = 0.5;
  const half = w / 2 + 0.2;
  const slope = half / Math.cos(pitch);
  for (const s of [-1, 1]) {
    const g = new THREE.BoxGeometry(slope, 0.08, d + 0.15);
    p.tiles.add(g, M(cx + (s * half) / 2, y0 + 0.15 + H + Math.tan(pitch) * half * 0.5 + 0.02, front - d / 2 - 0.05, 0, 0, -s * pitch), { uv: 2.2, color: 0xffffff });
  }
  p.tiles.add(new THREE.CylinderGeometry(0.08, 0.08, d + 0.15, 8).rotateX(Math.PI / 2), M(cx, y0 + 0.15 + H + Math.tan(pitch) * half + 0.04, front - d / 2 - 0.05), { uv: 3, color: 0x9a5a40 });
  // the gable at the back, filling the roof's triangle
  const gab = new THREE.Shape();
  gab.moveTo(-w / 2, 0);
  gab.lineTo(w / 2, 0);
  gab.lineTo(0, Math.tan(pitch) * (w / 2));
  gab.lineTo(-w / 2, 0);
  p.paint.add(new THREE.ExtrudeGeometry(gab, { depth: T, bevelEnabled: false }), M(cx, y0 + 0.15 + H, back), { uv: 1.2, color: lime2 });

  // --- Inside: a gilt altarpiece, an altar under a white cloth, candles and flowers --------------------------------
  const ax = cx;
  const az = back + T + 0.2;
  p.gold.add(boxUp(1.9, 2.3, 0.12), M(ax, y0 + 0.15, back + T + 0.06));
  p.paint.add(boxUp(1.5, 1.8, 0.04), M(ax, y0 + 0.45, back + T + 0.13), { color: 0x6a1a22 });
  for (const s of [-1, 1]) p.gold.add(new THREE.CylinderGeometry(0.06, 0.07, 1.9, 10).translate(0, 0.95, 0), M(ax + s * 0.85, y0 + 0.4, back + T + 0.18));
  p.gold.add(new THREE.TorusGeometry(0.5, 0.06, 6, 18, Math.PI), M(ax, y0 + 2.0, back + T + 0.16));
  p.gold.add(boxUp(0.05, 0.9, 0.04), M(ax, y0 + 0.95, back + T + 0.18));
  p.gold.add(new THREE.BoxGeometry(0.46, 0.05, 0.04), M(ax, y0 + 1.6, back + T + 0.18));
  p.carved.add(boxUp(1.5, 0.95, 0.55), M(ax, y0 + 0.15, az + 0.25), { color: 0xd8d2c4 });
  p.cloth.add(boxUp(1.56, 0.02, 0.6), M(ax, y0 + 1.1, az + 0.25), { color: 0xf6f2ea });
  p.cloth.add(new THREE.PlaneGeometry(1.56, 0.4), M(ax, y0 + 0.92, az + 0.56), { color: 0xf6f2ea });
  const altarTop = y0 + 1.12;
  for (let i = 0; i < 11; i++) {
    const x = ax - 0.65 + (i / 10) * 1.3;
    p.candle(x, az + 0.1 + (i % 2) * 0.15, 0.2 + (i % 3) * 0.1, 0.03, altarTop, 0xfaf4e4);
  }
  for (const s of [-1, 1]) p.vase(ax + s * 0.62, az + 0.42, altarTop, 9, false);
  // candles on the floor up the nave, for the vigil
  for (let k = 0; k < 6; k++)
    for (const s of [-1, 1]) p.candle(cx + s * 0.95, front - 0.6 - k * 0.38, 0.25 + r() * 0.2, 0.035, y0 + 0.16);
  // benches
  for (let k = 0; k < 3; k++)
    for (const s of [-1, 1]) {
      p.wood.add(boxUp(1.0, 0.05, 0.3), M(cx + s * 0.75, y0 + 0.55, front - 1.1 - k * 0.6), { color: 0x5a3e28 });
      p.wood.add(boxUp(0.9, 0.4, 0.04), M(cx + s * 0.75, y0 + 0.15, front - 1.1 - k * 0.6), { color: 0x4a3220 });
    }

  // --- The bell tower ---------------------------------------------------------------------------------------------
  const tx = TOWER.x;
  const tz = TOWER.z;
  const tw = 1.15;
  const shaft = 4.1;
  stone.add(boxUp(tw + 0.3, 0.55, tw + 0.3), M(tx, y0 - 0.35, tz), { uv: 1.2, color: 0xa49a88 });
  p.paint.add(boxUp(tw, shaft, tw), M(tx, y0 + 0.15, tz), { uv: 1.2, shade: wallShade });
  p.paint.add(boxUp(tw + 0.14, 0.12, tw + 0.14), M(tx, y0 + 0.15 + shaft, tz), { color: ochre });
  // quoins of dressed stone up the shaft's corners, long and short in turn; two string courses
  for (let k = 0; k < 11; k++) {
    const qy = y0 + 0.2 + k * 0.36;
    const long = k % 2 === 0;
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        const a = long ? 0.3 : 0.16;
        const b = long ? 0.16 : 0.3;
        p.carved.add(boxUp(a, 0.3, b), M(tx + sx * (tw / 2 - a / 2 + 0.015), qy, tz + sz * (tw / 2 - b / 2 + 0.015)), { color: 0xc8bca4 });
      }
  }
  for (const f of [0.36, 0.68]) p.paint.add(boxUp(tw + 0.08, 0.07, tw + 0.08), M(tx, y0 + 0.15 + shaft * f, tz), { color: ochre });
  // a round window high on the front, dark, in an ochre ring
  p.paint.add(new THREE.CircleGeometry(0.13, 14), M(tx, y0 + 0.15 + shaft * 0.82, tz + tw / 2 + 0.006), { color: 0x141210 });
  p.paint.add(new THREE.TorusGeometry(0.15, 0.03, 5, 16), M(tx, y0 + 0.15 + shaft * 0.82, tz + tw / 2 + 0.01), { color: ochre });
  // a slit window on the front
  p.paint.add(boxUp(0.12, 0.5, 0.02), M(tx, y0 + 2.2, tz + tw / 2 + 0.005), { color: 0x141210 });
  // belfry: four piers, open arches on every side, a band over them
  const by = y0 + 0.27 + shaft;
  const bh = 1.15;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.paint.add(boxUp(0.24, bh, 0.24), M(tx + sx * (tw / 2 - 0.12), by, tz + sz * (tw / 2 - 0.12)), { color: lime });
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2;
    const ox = Math.sin(a) * (tw / 2 - 0.05);
    const oz = Math.cos(a) * (tw / 2 - 0.05);
    p.paint.add(new THREE.TorusGeometry((tw - 0.48) / 2, 0.07, 6, 14, Math.PI), M(tx + ox, by + bh - 0.36, tz + oz, a), { color: lime });
    p.paint.add(new THREE.BoxGeometry(tw - 0.4, 0.3, 0.12), M(tx + ox * 1.0, by + bh - 0.12, tz + oz * 1.0, a), { color: lime });
  }
  p.paint.add(boxUp(tw + 0.12, 0.12, tw + 0.12), M(tx, by + bh, tz), { color: ochre });
  // a little balustrade across the foot of each arch, and a finial on each corner of the belfry
  const baluster = lathe([[0, 0], [0.025, 0], [0.02, 0.04], [0.03, 0.1], [0.015, 0.17], [0.022, 0.2], [0, 0.2]], 8);
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2;
    const ox = Math.sin(a) * (tw / 2 - 0.08);
    const oz = Math.cos(a) * (tw / 2 - 0.08);
    for (let i = 0; i < 5; i++) {
      const u = (i / 4 - 0.5) * (tw - 0.62);
      p.paint.add(baluster, M(tx + ox + Math.cos(a) * u, by, tz + oz - Math.sin(a) * u), { color: lime2 });
    }
    p.paint.add(new THREE.BoxGeometry(tw - 0.44, 0.05, 0.1), M(tx + ox, by + 0.225, tz + oz, a), { color: ochre });
  }
  const finial = lathe([[0, 0], [0.07, 0], [0.07, 0.04], [0.04, 0.07], [0.06, 0.14], [0.03, 0.2], [0.012, 0.3], [0, 0.32]], 10);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.paint.add(finial, M(tx + sx * (tw / 2 - 0.02), by + bh + 0.12, tz + sz * (tw / 2 - 0.02)), { color: lime });
  // cupola: an octagonal drum, a little dome tiled blue and white, a lantern, an iron cross
  p.paint.add(new THREE.CylinderGeometry(0.42, 0.48, 0.3, 8).translate(0, 0.15, 0), M(tx, by + bh + 0.12, tz, Math.PI / 8), { color: lime });
  p.tiles.add(lathe([[0.46, 0], [0.44, 0.15], [0.36, 0.33], [0.22, 0.45], [0.08, 0.5], [0, 0.51]], 16), M(tx, by + bh + 0.42, tz), { color: 0x4a7aa8, uv: 5 });
  p.paint.add(new THREE.CylinderGeometry(0.08, 0.09, 0.2, 8), M(tx, by + bh + 1.0, tz), { color: lime });
  p.iron.add(boxUp(0.03, 0.42, 0.03), M(tx, by + bh + 1.1, tz));
  p.iron.add(new THREE.BoxGeometry(0.2, 0.03, 0.03), M(tx, by + bh + 1.38, tz));
  // the bell's beam
  p.wood.add(new THREE.BoxGeometry(tw - 0.3, 0.09, 0.1), M(tx, by + bh - 0.2, tz), { color: 0x3a2a1c });

  // The bell itself, hung from its yoke: one mesh that swings, with its clapper lagging behind.
  const bronze = new THREE.MeshStandardMaterial({ color: 0x7a5a30, roughness: 0.38, metalness: 0.9 });
  const bellG = new THREE.Group();
  const bell = new THREE.Mesh(
    lathe([[0.0, -0.5], [0.24, -0.5], [0.25, -0.47], [0.215, -0.42], [0.17, -0.3], [0.145, -0.16], [0.14, -0.08], [0.11, -0.02], [0.0, -0.01]], 24),
    bronze,
  );
  bell.material.side = THREE.DoubleSide;
  const yoke = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 0.5), new THREE.MeshStandardMaterial({ color: 0x2a1e14, roughness: 0.8 }));
  yoke.position.y = 0.02;
  const clapperG = new THREE.Group();
  const clapper = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), bronze);
  clapper.position.y = -0.4;
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.38, 5).translate(0, -0.2, 0), bronze);
  clapperG.add(clapper, rod);
  clapperG.position.y = -0.04;
  bellG.add(bell, yoke, clapperG);
  bellG.position.set(tx, by + bh - 0.3, tz);
  for (const m of [bell, yoke, clapper, rod]) m.castShadow = true;
  group.add(bellG);
  pickables.push(bell);

  // --- Cypresses: tall dark spindles, swaying slowly ---------------------------------------------------------------
  const leaves = new Batch();
  const cypress = (x: number, z: number, h: number, rad: number, phase: number) => {
    const gy = ground(x, z) - 0.1;
    p.bark.add(new THREE.CylinderGeometry(0.06, 0.12, 1.2, 7).translate(0, 0.6, 0), M(x, gy, z), { color: 0x4a3a2c });
    const profile = (t: number) => rad * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.05) ** 0.75), 1.0) * (1 - t * 0.35);
    // a dense core and tufts of foliage all over it
    const core = lathe(
      Array.from({ length: 14 }, (_, i) => {
        const t = i / 13;
        return [profile(t) * 0.78, 0.35 + t * h] as [number, number];
      }),
      12,
    );
    setSway(core, (yy) => smooth(0.35, h, yy) ** 1.6, phase);
    leaves.add(core, M(x, gy, z), { color: 0x0e160e });
    const rings = Math.floor(h / 0.3);
    for (let i = 1; i < rings; i++) {
      const t = i / rings;
      const rr = profile(t);
      const n = Math.max(3, Math.round(rr * 9));
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2 + r() * 1.2 + i;
        const yy = 0.35 + t * h + (r() - 0.5) * 0.15;
        const tuft = new THREE.IcosahedronGeometry(0.17 + rr * 0.25, 1);
        const tp = tuft.attributes.position as THREE.BufferAttribute;
        const v = new THREE.Vector3();
        for (let j = 0; j < tp.count; j++) {
          v.fromBufferAttribute(tp, j);
          v.multiplyScalar(1 + Math.sin(v.x * 37 + k) * Math.sin(v.y * 41 + i) * 0.22);
          tp.setXYZ(j, v.x, v.y * 1.25, v.z);
        }
        tuft.computeVertexNormals();
        setSway(tuft, () => smooth(0.35, h, yy) ** 1.6, phase);
        const c = new THREE.Color().setHSL(0.3 + r() * 0.05, 0.3, 0.06 + r() * 0.035 + t * 0.02);
        leaves.add(tuft, M(x + Math.cos(a) * rr * 0.8, gy + yy, z + Math.sin(a) * rr * 0.8, r() * 6), { color: c });
      }
    }
  };
  cypress(-4.35, -8.9, 6.4, 0.62, 0.3);
  cypress(2.35, -9.15, 5.9, 0.58, 1.7);
  cypress(-8.4, -9.1, 7.0, 0.66, 2.9);
  cypress(-9.1, -4.6, 5.2, 0.55, 4.1);
  cypress(9.15, -0.25, 5.6, 0.58, 5.3);
  cypress(4.1, -9.4, 5.0, 0.5, 6.2);

  // --- The old tree: a thick twisted trunk splitting into crooked limbs, a few dark tufts at their ends -----------
  const treeBase = new THREE.Vector3(7.3, ground(7.3, -8.2) - 0.15, -8.2);
  const tips: THREE.Vector3[] = [];
  const limb = (from: THREE.Vector3, dir: THREE.Vector3, len: number, rad: number, depth: number) => {
    const pts = [from.clone()];
    const p0 = from.clone();
    const d0 = dir.clone().normalize();
    const segs = 5;
    for (let i = 1; i <= segs; i++) {
      d0.add(new THREE.Vector3((r() - 0.5) * 0.7, (r() - 0.35) * 0.3, (r() - 0.5) * 0.7)).normalize();
      p0.addScaledVector(d0, len / segs);
      pts.push(p0.clone());
    }
    p.bark.add(taperedTube(pts, rad, rad * 0.55, depth > 1 ? 9 : 6), null, {
      shade: (q, _n, c) => c.set(0x5e5244).multiplyScalar(0.75 + Math.sin(q.y * 9 + q.x * 5) * 0.12 + Math.sin(q.x * 31 + q.z * 29) * 0.08),
    });
    const end = pts[pts.length - 1];
    if (depth <= 0) {
      tips.push(end);
      return;
    }
    const kids = depth > 1 ? 3 : 2;
    for (let k = 0; k < kids; k++) {
      const nd = d0.clone().add(new THREE.Vector3((r() - 0.5) * 1.6, 0.25 + r() * 0.5, (r() - 0.5) * 1.6));
      // limbs start a little way back along the parent, so the joint is buried
      limb(pts[pts.length - 2].clone().lerp(end, 0.7), nd, len * (0.62 + r() * 0.15), rad * 0.55, depth - 1);
    }
  };
  // the trunk leans and twists
  limb(treeBase, new THREE.Vector3(-0.25, 1, 0.15), 2.3, 0.34, 3);
  // root flare
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2 + r();
    const rp = [treeBase.clone().add(new THREE.Vector3(0, 0.5, 0)), treeBase.clone().add(new THREE.Vector3(Math.cos(a) * 0.45, 0.12, Math.sin(a) * 0.45)), treeBase.clone().add(new THREE.Vector3(Math.cos(a) * 0.8, -0.05, Math.sin(a) * 0.8))];
    p.bark.add(taperedTube(rp, 0.16, 0.05, 6), null, { color: 0x56483a });
  }
  for (const tip of tips) {
    for (let k = 0; k < 2; k++) {
      const tuft = new THREE.IcosahedronGeometry(0.2 + r() * 0.15, 1);
      setSway(tuft, () => 0.6, 7 + tip.x);
      leaves.add(tuft, M(tip.x + (r() - 0.5) * 0.3, tip.y + (r() - 0.3) * 0.2, tip.z + (r() - 0.5) * 0.3, r() * 6, 0, 0, 1, 0.6, 1), { color: new THREE.Color().setHSL(0.2, 0.25, 0.1 + r() * 0.05) });
    }
  }

  const leafMat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.92 });
  leafMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = shared.uTime;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      {
        float w = uv.x;
        float ph = uv.y;
        float gust = 0.55 + 0.45 * sin(uTime * 0.23 + ph * 0.7);
        transformed.x += (sin(uTime * 0.9 + ph) * 0.11 + sin(uTime * 2.3 + ph * 3.0 + position.y) * 0.02) * w * gust;
        transformed.z += (sin(uTime * 0.7 + ph * 1.3) * 0.07) * w * gust;
      }`,
    );
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * 0.015;');
  };
  leafMat.customProgramCacheKey = () => 'velacion-leaves';
  const leafMesh = leaves.mesh(leafMat, true, true);
  group.add(leafMesh);
  pickables.push(leafMesh);

  // --- The gate: two iron leaves (one ajar), an overthrow with a cross, a lantern on each pillar -------------------
  const gy = 0.86;
  const leaf = (hinge: number, s: number, open: number) => {
    const lw = 0.8;
    const lh = 1.55;
    const W = (lx: number, ly: number, g: THREE.BufferGeometry) => p.iron.add(g, M(hinge, gy + ly, FRONT_Z, open, 0, 0).multiply(M(-s * lx, 0, 0)));
    for (let i = 0; i <= 8; i++) {
      const lx = 0.04 + (i / 8) * (lw - 0.08);
      const top = lh - 0.12 + Math.sin((i / 8) * Math.PI) * 0.12 * (s > 0 ? 1 : 1);
      W(lx, 0.05, boxUp(0.016, top, 0.016));
      W(lx, top + 0.05, new THREE.ConeGeometry(0.018, 0.07, 4).translate(0, 0.035, 0));
    }
    for (const h of [0.1, 0.75, 1.32]) W(lw / 2, h, new THREE.BoxGeometry(lw, 0.025, 0.022));
    W(0.02, 0.05, boxUp(0.035, lh, 0.035));
    W(lw - 0.02, 0.05, boxUp(0.035, lh, 0.035));
    for (const h of [0.42, 1.04]) W(lw / 2, h, new THREE.TorusGeometry(0.1, 0.01, 5, 14));
  };
  leaf(-0.8, -1, 0);
  leaf(0.8, 1, -1.05);
  // overthrow: an arch of iron between the pillar tops with a cross and two scrolls
  const arcPts: THREE.Vector3[] = [];
  for (let i = 0; i <= 16; i++) {
    const a = (i / 16) * Math.PI;
    arcPts.push(new THREE.Vector3(-Math.cos(a) * 0.82, 2.45 + Math.sin(a) * 0.42, FRONT_Z));
  }
  p.iron.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(arcPts), 24, 0.02, 5, false));
  p.iron.add(new THREE.BoxGeometry(1.64, 0.03, 0.03), M(0, 2.47, FRONT_Z));
  for (const s of [-1, 1]) p.iron.add(new THREE.TorusGeometry(0.13, 0.012, 5, 16, Math.PI * 1.6), M(s * 0.38, 2.62, FRONT_Z, 0, 0, s > 0 ? 0.6 : 2.5));
  p.iron.add(boxUp(0.03, 0.42, 0.03), M(0, 2.86, FRONT_Z));
  p.iron.add(new THREE.BoxGeometry(0.22, 0.03, 0.03), M(0, 3.15, FRONT_Z));

  // Lanterns: an iron cage with four glass panes lit from within, a pyramid cap and a finial.
  const lanterns: THREE.Vector3[] = [];
  for (const s of [-1, 1]) {
    const lx = s * 1.03;
    const ly = 2.53;
    p.iron.add(boxUp(0.24, 0.03, 0.24), M(lx, ly, FRONT_Z));
    for (const ox of [-1, 1]) for (const oz of [-1, 1]) p.iron.add(boxUp(0.018, 0.34, 0.018), M(lx + ox * 0.1, ly + 0.03, FRONT_Z + oz * 0.1));
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2;
      p.glow.add(new THREE.PlaneGeometry(0.18, 0.3), M(lx + Math.sin(a) * 0.1, ly + 0.2, FRONT_Z + Math.cos(a) * 0.1, a), { color: new THREE.Color(0xffa050).multiplyScalar(0.18) });
    }
    p.iron.add(new THREE.ConeGeometry(0.19, 0.14, 4).translate(0, 0.07, 0), M(lx, ly + 0.37, FRONT_Z, Math.PI / 4));
    p.iron.add(new THREE.SphereGeometry(0.025, 6, 4), M(lx, ly + 0.53, FRONT_Z));
    lanterns.push(new THREE.Vector3(lx, ly + 0.2, FRONT_Z));
  }

  // The bell: every so often the sacristan rings it; it swings up, rings a while and settles.
  let next = 6;
  let start = -100;
  const update = (t: number) => {
    if (t > next) {
      start = t;
      next = t + 22 + r() * 16;
    }
    const u = t - start;
    let a = 0;
    if (u >= 0 && u < 12) {
      const env = smooth(0, 1.5, u) * (1 - smooth(5, 12, u));
      a = Math.sin(u * 2.6) * 0.62 * env;
    }
    bellG.rotation.x = a;
    clapperG.rotation.x = -Math.sin((t - start) * 2.6 - 0.6) * 0.35 * (a !== 0 ? 1 : 0) * Math.abs(a) * 2;
  };

  return {
    group,
    pickables,
    nave: new THREE.Vector3(cx, y0 + 2.2, front - 1.2),
    door: new THREE.Vector3(cx, y0 + 1.0, front + 0.6),
    doorTarget: new THREE.Vector3(cx, y0 - 1.6, front + 4.5),
    oculus: new THREE.Vector3(cx, y0 + 0.15 + ocY, front + 0.1),
    lanterns,
    altar: new THREE.Vector3(ax, altarTop + 0.3, az + 0.2),
    update,
  };
}

/** Write a sway weight (from each vertex's height) and a phase into a geometry's uvs, for the leaves' shader. */
function setSway(g: THREE.BufferGeometry, weight: (y: number) => number, phase: number): void {
  const pos = g.attributes.position as THREE.BufferAttribute;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    uv[i * 2] = weight(pos.getY(i));
    uv[i * 2 + 1] = phase;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

/** A tube through points whose radius narrows from r0 to r1. */
export function taperedTube(pts: THREE.Vector3[], r0: number, r1: number, radial = 7): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(pts);
  const tubular = Math.max(6, pts.length * 3);
  const g = new THREE.TubeGeometry(curve, tubular, 1, radial, false);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const c = new THREE.Vector3();
  const v = new THREE.Vector3();
  for (let i = 0; i <= tubular; i++) {
    const t = i / tubular;
    curve.getPointAt(t, c);
    const rad = r0 + (r1 - r0) * t;
    for (let j = 0; j <= radial; j++) {
      const k = i * (radial + 1) + j;
      v.fromBufferAttribute(pos, k).sub(c).multiplyScalar(rad).add(c);
      pos.setXYZ(k, v.x, v.y, v.z);
    }
  }
  g.computeVertexNormals();
  return g;
}
