import { THREE, Batch, M, papelPicado, rng, flame, type Halos, type Materials, type Rig, type SharedUniforms } from '../../common';
import { BRIDGE_X, LAND, LAYER_BRIDGE, edgeN, edgeS, nearLamp } from './layout';

/**
 * A humped stone footbridge over the canal's west end: one elliptical arch with a ring of voussoirs, low
 * parapets with coping and end piers, an iron lantern at the crown, paper flags strung along it on poles.
 */
export interface Bridge {
  group: THREE.Group;
  pickables: THREE.Object3D[];
  /** Height of the walkway at z. */
  deck: (z: number) => number;
  width: number;
}

export function buildBridge(mats: Materials, shared: SharedUniforms, rig: Rig, halos: Halos, willows: THREE.Vector3[]): Bridge {
  const group = new THREE.Group();
  const pickables: THREE.Object3D[] = [];
  const r = rng(733);
  const stone = new Batch();
  const dark = new Batch();
  const iron = new Batch();
  const poles = new Batch();
  const wire = new Batch();
  const glow = new Batch();
  const X = BRIDGE_X;
  const W = 1.7;
  const zA = edgeN(X) - 0.2;
  const zB = edgeS(X) + 0.2;
  const zc = (zA + zB) / 2;
  const span = zB - zA;
  const zN = zA - 1.4;
  const zS = zB + 1.4;
  const half = (zS - zN) / 2;
  const crown = 1.38;
  const spring = -0.95;
  const archTop = 0.98;
  const deck = (z: number) => {
    const t = Math.min(1, Math.abs(z - zc) / half);
    return LAND + 0.06 + (crown - LAND - 0.06) * Math.pow(1 - t * t, 0.75);
  };
  const intrados = (z: number) => spring + (archTop - spring) * Math.sqrt(Math.max(0, 1 - Math.pow((z - zc) / (span / 2), 2)));

  // The body: one extrusion of the bridge's side elevation, through its width.
  const extrude = (pts: THREE.Vector2[], depth: number, x: number) => {
    const s = new THREE.Shape(pts);
    const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 1 });
    g.rotateY(-Math.PI / 2);
    g.translate(x + depth / 2, 0, 0);
    return g;
  };
  {
    const pts: THREE.Vector2[] = [];
    const N = 48;
    pts.push(new THREE.Vector2(zN, LAND - 0.4));
    for (let i = 0; i <= N; i++) {
      const z = zN + (i / N) * (zS - zN);
      pts.push(new THREE.Vector2(z, deck(z)));
    }
    pts.push(new THREE.Vector2(zS, LAND - 0.4));
    pts.push(new THREE.Vector2(zB + 0.3, spring));
    for (let i = 0; i <= 36; i++) {
      const z = zB - (i / 36) * span;
      pts.push(new THREE.Vector2(z, intrados(z)));
    }
    pts.push(new THREE.Vector2(zA - 0.3, spring));
    stone.add(extrude(pts, W, X), null, { color: 0xb4a48c, uv: 1.3 });
  }
  // Parapets with coping, and square piers at the four ends.
  const parapet = (lo: number, hi: number, z0: number, z1: number) => {
    const pts: THREE.Vector2[] = [];
    const N = 40;
    for (let i = 0; i <= N; i++) {
      const z = z0 + (i / N) * (z1 - z0);
      pts.push(new THREE.Vector2(z, deck(z) + lo));
    }
    for (let i = N; i >= 0; i--) {
      const z = z0 + (i / N) * (z1 - z0);
      pts.push(new THREE.Vector2(z, deck(z) + hi));
    }
    return pts;
  };
  for (const s of [-1, 1]) {
    const px = X + s * (W / 2 - 0.09);
    stone.add(extrude(parapet(-0.05, 0.5, zN + 0.3, zS - 0.3), 0.18, px), null, { color: 0xa89880, uv: 1.3, uvOffset: 0.4 });
    stone.add(extrude(parapet(0.5, 0.58, zN + 0.25, zS - 0.25), 0.26, px), null, { color: 0xc4b6a0, uv: 1.3 });
    for (const z of [zN + 0.3, zS - 0.3]) {
      stone.add(new THREE.BoxGeometry(0.32, 0.85, 0.32), M(px, deck(z) + 0.38, z), { color: 0xb0a088, uv: 1.3 });
      stone.add(new THREE.BoxGeometry(0.38, 0.07, 0.38), M(px, deck(z) + 0.84, z), { color: 0xc4b6a0, uv: 1.3 });
      stone.add(new THREE.SphereGeometry(0.1, 10, 8), M(px, deck(z) + 0.95, z), { color: 0xc4b6a0 });
    }
  }
  // Voussoirs round the arch on both faces, and a keystone.
  for (const s of [-1, 1]) {
    const n = 21;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const a = Math.PI * t;
      const z = zc - Math.cos(a) * (span / 2);
      const y = intrados(z);
      if (y < -0.2) continue;
      // normal of the ellipse at that point (pointing outward, into the masonry)
      const nz = -Math.cos(a) / (span / 2);
      const ny = Math.sin(a) / (archTop - spring);
      const ang = Math.atan2(nz, ny);
      const key = i === Math.round(n / 2);
      const h = key ? 0.42 : 0.32;
      stone.add(new THREE.BoxGeometry(0.06, h, key ? 0.26 : 0.22), M(X + s * (W / 2 + 0.02), y + Math.cos(ang) * (h / 2 - 0.02), z + Math.sin(ang) * (h / 2 - 0.02), 0, -ang), { color: i % 2 ? 0xc0b098 : 0xa8987e, uv: 1.3, uvOffset: r() });
    }
  }
  // Damp, dark stone at the waterline on the arch's legs.
  for (const z of [zA - 0.02, zB + 0.02])
    for (const s of [-1, 1]) dark.add(new THREE.BoxGeometry(0.04, 0.5, 0.6), M(X + s * (W / 2 + 0.01), 0.05, z + (z < zc ? -0.15 : 0.15)), { color: 0x3a3a2a });

  // The lantern at the crown, on the east parapet.
  const lx = X + W / 2 - 0.09;
  const lBase = deck(zc) + 0.58;
  iron.add(new THREE.CylinderGeometry(0.03, 0.05, 1.15, 8).translate(0, 0.575, 0), M(lx, lBase, zc));
  iron.add(new THREE.CylinderGeometry(0.07, 0.07, 0.06, 8), M(lx, lBase + 0.03, zc));
  const lantern = new THREE.Vector3(lx, lBase + 1.32, zc);
  iron.add(new THREE.ConeGeometry(0.15, 0.14, 6), M(lantern.x, lantern.y + 0.2, lantern.z));
  iron.add(new THREE.SphereGeometry(0.03, 6, 4), M(lantern.x, lantern.y + 0.3, lantern.z));
  iron.add(new THREE.CylinderGeometry(0.06, 0.08, 0.05, 6), M(lantern.x, lantern.y - 0.15, lantern.z));
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    iron.add(new THREE.BoxGeometry(0.012, 0.3, 0.012), M(lantern.x + Math.cos(a) * 0.1, lantern.y + 0.0, lantern.z + Math.sin(a) * 0.1));
  }
  glow.add(new THREE.CylinderGeometry(0.075, 0.075, 0.26, 12), M(lantern.x, lantern.y, lantern.z), { color: 0xffc888 });
  const lamp = rig.point('bridge', lantern.clone(), 0xffb066, 9, 1.1, { shadow: true, mapSize: 512 });
  lamp.shadow.camera.layers.set(LAYER_BRIDGE);
  lamp.shadow.camera.far = 10;
  halos.add(lantern.clone(), [1.0, 0.66, 0.35], 0.6, 2.2);

  // Poles at the ends and paper flags strung along the bridge, and two strings across the canal from the willows.
  const strings: [THREE.Vector3, THREE.Vector3, number][] = [];
  const top = LAND + 3.4;
  const pole = (x: number, z: number, h: number) => {
    poles.add(new THREE.CylinderGeometry(0.035, 0.045, h, 6).translate(0, h / 2, 0), M(x, LAND - 0.05, z, 0, (r() - 0.5) * 0.05, (r() - 0.5) * 0.05), { color: 0x9a8a5a });
  };
  for (const s of [-1, 1]) {
    pole(X + s * 1.05, zN + 0.35, top - LAND + 0.15);
    pole(X + s * 1.05, zS - 0.35, top - LAND + 0.15);
    strings.push([new THREE.Vector3(X + s * 1.05, top, zN + 0.35), new THREE.Vector3(X + s * 1.05, top, zS - 0.35), 0.5]);
  }
  strings.push([new THREE.Vector3(X - 1.05, top - 0.1, zN + 0.35), new THREE.Vector3(X + 1.05, top - 0.1, zS - 0.35), 0.55]);
  const nW = willows.filter((w) => w.z < 0).sort((a, b) => Math.abs(a.x + 3.6) - Math.abs(b.x + 3.6))[0];
  const sW = willows.filter((w) => w.z > 0).sort((a, b) => Math.abs(a.x + 3.6) - Math.abs(b.x + 3.6))[0];
  if (nW && sW) {
    strings.push([new THREE.Vector3(nW.x, nW.y + 3.5, nW.z + 0.1), new THREE.Vector3(sW.x, sW.y + 3.4, sW.z - 0.1), 0.45]);
    strings.push([new THREE.Vector3(nW.x + 0.05, nW.y + 3.0, nW.z + 0.1), new THREE.Vector3(sW.x, sW.y + 3.1, sW.z - 0.1), 0.55]);
  }
  group.add(papelPicado(strings, shared, wire, rng(919)));

  const list: [Batch, THREE.Material, boolean][] = [
    [stone, mats.surface('ashlar', 0xffffff, { roughness: 0.9 }), true],
    [dark, mats.plain(0xffffff, 0.5), false],
    [iron, mats.iron, true],
    [poles, mats.surface('planks', 0xffffff, { roughness: 0.8 }), true],
    [wire, mats.plain(0x2a2a2a, 0.6), false],
  ];
  for (const [b, m, cast] of list) {
    if (b.empty) continue;
    const mesh = b.mesh(m, cast, true);
    group.add(mesh);
    pickables.push(mesh);
  }
  group.add(glow.mesh(mats.glow(0xffc080, 6), false, false));
  nearLamp(group, LAYER_BRIDGE);
  void flame;
  return { group, pickables, deck, width: W };
}
