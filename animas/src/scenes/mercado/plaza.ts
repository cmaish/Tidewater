import { LAYER_FX, M, RoundedBoxGeometry, THREE, catenary, lampPost, lathe, noise3, papelPicado, rng, type SharedUniforms } from '../../common';
import { buildGround } from './ground';
import type { Flora } from './flora';
import { rippleNormals, shade, waterfallMaterial } from './fx';
import { GROUND, HALL, SPOT, SUN_COLOR, SUN_DIR } from './layout';
import { panel, type Atlas } from './paint';
import { beam, rod, type Batches } from './parts';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

export interface Plaza {
  group: THREE.Group;
  /** Where steam rises (the atole pots) and the brazier glows. */
  steam: THREE.Vector3[];
  brazier: THREE.Vector3;
  /** Perches for the pigeons (the fountain's rim, the frieze). */
  perches: THREE.Vector3[];
  update(t: number, dt: number): void;
}

export function buildPlaza(B: Batches, F: Flora, atlas: Atlas, shared: SharedUniforms): Plaza {
  const group = new THREE.Group();
  const r = rng(515);

  // --- Paving ---------------------------------------------------------------------------------------------------
  // the slab's sides (its top is the fine grid laid in ./ground, a hair above)
  B.setts.add(new THREE.BoxGeometry(20, 0.196, 20), M(0, GROUND - 0.102, 0), {
    uv: 1.25,
    shade: (p, _n, c) => {
      const k = noise3(p.x * 0.35, 0, p.z * 0.35, 3);
      c.setRGB(0.92 + k * 0.16, 0.9 + k * 0.14, 0.88 + k * 0.12);
    },
  });
  // flagged pavements: along the hall's front and its east side, and before the house
  B.floor.add(new THREE.BoxGeometry(11.3, 0.05, 1.25), M(-4.0, GROUND + 0.02, 0.3), { uv: 0.9, color: 0xd8d0c4 });
  B.floor.add(new THREE.BoxGeometry(1.05, 0.05, 9.5), M(HALL.x1 + 0.7, GROUND + 0.02, -4.95), { uv: 0.9, color: 0xd8d0c4 });
  B.floor.add(new THREE.BoxGeometry(6.6, 0.05, 0.9), M(6.5, GROUND + 0.02, -5.95), { uv: 0.9, color: 0xd8d0c4 });
  // kerbs: separate stones, each a little proud or sunk, chipped at the corners, some newer than others
  const kerb = (ax: number, az: number, bx: number, bz: number) => {
    const len = Math.hypot(bx - ax, bz - az);
    const n = Math.max(1, Math.round(len / 0.62));
    const ry = Math.atan2(bx - ax, bz - az);
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n;
      const L = len / n - 0.012;
      const tone = 0.82 + r() * 0.22;
      const c = new THREE.Color(0xcdbfa4).multiplyScalar(tone);
      if (r() < 0.2) c.lerp(new THREE.Color(0x9aa0a6), 0.6);
      B.stone.add(new RoundedBoxGeometry(0.14, 0.085 + (r() - 0.5) * 0.02, L, 1, 0.012), M(ax + (bx - ax) * t, GROUND + 0.04 + (r() - 0.5) * 0.012, az + (bz - az) * t, ry + (r() - 0.5) * 0.015), { uv: 1.6, uvOffset: r() * 3, color: c });
    }
  };
  kerb(-9.65, 0.98, 1.65, 0.98);
  kerb(HALL.x1 + 1.24, -9.7, HALL.x1 + 1.24, -0.2);
  kerb(3.2, -5.45, 9.8, -5.45);
  group.add(buildGround(B));
  // a drain channel across the plaza
  B.stone.add(new THREE.BoxGeometry(0.3, 0.02, 10.5), M(-0.2, GROUND + 0.005, 5.2, 0.12), { uv: 1.6, color: 0x6a645c });

  // --- The fountain: an octagonal basin, a baluster, a bowl brimming over --------------------------------------------
  const f = SPOT.fountain;
  const waterY = f.y + 0.46;
  {
    B.stone.add(
      lathe(
        [
          [1.12, 0.0],
          [1.48, 0.0],
          [1.48, 0.08],
          [1.4, 0.12],
          [1.4, 0.5],
          [1.5, 0.52],
          [1.5, 0.62],
          [1.22, 0.62],
          [1.22, 0.52],
          [1.16, 0.12],
          [0.0, 0.12],
        ],
        8,
      ),
      M(f.x, f.y, f.z, Math.PI / 8),
      { uv: 1.8 },
    );
    B.stone.add(
      lathe(
        [
          [0.0, 0.1],
          [0.32, 0.1],
          [0.32, 0.22],
          [0.2, 0.3],
          [0.16, 0.55],
          [0.24, 0.72],
          [0.14, 0.95],
          [0.12, 1.15],
          [0.2, 1.22],
          [0.0, 1.22],
        ],
        16,
      ),
      M(f.x, f.y, f.z),
      { uv: 2 },
    );
    B.stone.add(
      lathe(
        [
          [0.12, 1.2],
          [0.35, 1.24],
          [0.6, 1.36],
          [0.7, 1.46],
          [0.7, 1.52],
          [0.62, 1.52],
          [0.55, 1.44],
          [0.0, 1.42],
        ],
        24,
      ),
      M(f.x, f.y, f.z),
      { uv: 2 },
    );
    B.stone.add(
      lathe(
        [
          [0.0, 1.42],
          [0.09, 1.42],
          [0.12, 1.5],
          [0.08, 1.62],
          [0.1, 1.7],
          [0.05, 1.82],
          [0.0, 1.88],
        ],
        12,
      ),
      M(f.x, f.y, f.z),
      { uv: 2 },
    );
  }
  const water = new THREE.MeshStandardMaterial({ color: 0x24302f, roughness: 0.05, metalness: 0, envMapIntensity: 1.3, normalMap: rippleNormals(), normalScale: new THREE.Vector2(0.35, 0.35) });
  shade(water, { key: 'water' });
  (water.normalMap as THREE.Texture).repeat.set(2.2, 2.2);
  const basinWater = new THREE.Mesh(new THREE.CircleGeometry(1.3, 8).rotateX(-Math.PI / 2).rotateY(Math.PI / 8), water);
  basinWater.position.set(f.x, waterY, f.z);
  basinWater.receiveShadow = true;
  const bowlWater = new THREE.Mesh(new THREE.CircleGeometry(0.6, 24).rotateX(-Math.PI / 2), water);
  bowlWater.position.set(f.x, f.y + 1.5, f.z);
  bowlWater.receiveShadow = true;
  group.add(basinWater, bowlWater);
  // the brimming curtain and the jet
  const sky = new THREE.Color(0.55, 0.58, 0.8);
  const fall = waterfallMaterial(shared, SUN_DIR, SUN_COLOR.clone().multiplyScalar(2.2), sky);
  const prof: THREE.Vector2[] = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    prof.push(new THREE.Vector2(0.705 + 0.16 * t + 0.05 * t * t, 1.5 - 1.04 * t * t - 0.02 * t));
  }
  const curtain = new THREE.Mesh(new THREE.LatheGeometry(prof, 40), fall);
  // lathe v runs along the profile: flip so the streaks run downward
  const uv = curtain.geometry.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
  curtain.position.set(f.x, f.y, f.z);
  curtain.layers.set(LAYER_FX);
  curtain.renderOrder = 5;
  const jetProf: THREE.Vector2[] = [];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    jetProf.push(new THREE.Vector2(0.02 + 0.2 * Math.sin(t * Math.PI * 0.5) ** 2, 1.86 + 0.32 * Math.sin(t * Math.PI) - t * 0.36));
  }
  const jet = new THREE.Mesh(new THREE.LatheGeometry(jetProf, 16), waterfallMaterial(shared, SUN_DIR, SUN_COLOR.clone().multiplyScalar(2.2), sky, 1.6));
  jet.position.set(f.x, f.y, f.z);
  jet.layers.set(LAYER_FX);
  jet.renderOrder = 5;
  group.add(curtain, jet);
  // the ring of froth where it falls
  const froth = new THREE.Mesh(
    new THREE.RingGeometry(0.78, 1.08, 40, 1).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      uniforms: { uTime: shared.uTime },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: /* glsl */ `
uniform float uTime;
varying vec2 vP;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
void main(){
  float r = length(vP);
  float a = atan(vP.y, vP.x);
  float band = smoothstep(0.78, 0.86, r) * (1.0 - smoothstep(0.9, 1.08, r));
  float fz = n(vec2(a * 9.0, r * 18.0 - uTime * 1.5)) * n(vec2(a * 23.0 + uTime * 0.3, r * 40.0));
  gl_FragColor = vec4(vec3(0.75, 0.74, 0.72) * band * smoothstep(0.15, 0.6, fz) * 0.9, 1.0);
}`,
    }),
  );
  froth.position.set(f.x, waterY + 0.005, f.z);
  froth.layers.set(LAYER_FX);
  group.add(froth);

  // --- The tree on the corner: a clipped crown of clumps over a stone planter ----------------------------------------
  {
    const t = SPOT.tree;
    B.stone.add(new THREE.BoxGeometry(1.3, 0.22, 1.3), M(t.x, GROUND + 0.11, t.z), { uv: 1.6 });
    B.clay.add(new THREE.BoxGeometry(1.06, 0.05, 1.06), M(t.x, GROUND + 0.2, t.z), { color: 0x3a2a1e });
    B.wood.add(
      lathe(
        [
          [0.0, 0],
          [0.26, 0],
          [0.19, 0.25],
          [0.16, 1.2],
          [0.14, 2.4],
          [0.12, 3.2],
          [0.0, 3.3],
        ],
        10,
      ),
      M(t.x, GROUND, t.z),
      { color: 0x5a4a3c },
    );
    const crown = V(t.x, GROUND + 4.3, t.z);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + 0.4;
      const end = V(t.x + Math.cos(a) * 1.0, GROUND + 3.8 + r() * 0.6, t.z + Math.sin(a) * 1.0);
      rod(B.wood, V(t.x, GROUND + 2.9 + r() * 0.3, t.z), end, 0.06, 5, { color: 0x5a4a3c });
    }
    const green = new THREE.Color(0x3c5a26);
    const lite = new THREE.Color(0x8aa63c);
    for (let k = 0; k < 85; k++) {
      const u = r() * Math.PI * 2;
      const v = Math.acos(1 - 2 * r());
      const rad = 0.55 + 0.45 * Math.cbrt(r());
      const p = V(Math.cos(u) * Math.sin(v) * 1.5 * rad, Math.cos(v) * 1.2 * rad, Math.sin(u) * Math.sin(v) * 1.5 * rad).add(crown);
      const s = 0.34 + r() * 0.24;
      const g = new THREE.IcosahedronGeometry(s, 1);
      const pos = g.attributes.position as THREE.BufferAttribute;
      const q = new THREE.Vector3();
      for (let i = 0; i < pos.count; i++) {
        q.fromBufferAttribute(pos, i);
        q.multiplyScalar(0.8 + noise3(q.x * 6 + k, q.y * 6, q.z * 6, 9) * 0.45);
        pos.setXYZ(i, q.x, q.y, q.z);
      }
      g.computeVertexNormals();
      B.foliage.add(g, M(p.x, p.y, p.z, r() * 6), {
        shade: (w, n, c) => {
          const up = (w.y - crown.y) / 1.6;
          const sun = n.dot(SUN_DIR);
          c.copy(green).lerp(lite, Math.max(0, Math.min(1, 0.35 + up * 0.35 + sun * 0.25 + (r() - 0.5) * 0.2)));
          c.multiplyScalar(0.75 + 0.25 * Math.max(0, n.y));
        },
      });
    }
  }

  // --- The corner house: pink plaster, green shutters, bougainvillea ----------------------------------------------
  {
    const [hx0, hx1, hz0, hz1, top] = [3.2, 9.8, -9.8, -6.4, 7.4];
    const cx = (hx0 + hx1) / 2;
    const cz = (hz0 + hz1) / 2;
    B.plaster.add(new THREE.BoxGeometry(hx1 - hx0, top - GROUND, hz1 - hz0), M(cx, (top + GROUND) / 2, cz), {
      uv: 0.8,
      shade: (p, _n, c) => {
        const k = noise3(p.x * 0.6, p.y * 0.6, p.z * 0.6, 4);
        c.set(0xd8918a).multiplyScalar(0.86 + k * 0.22);
        if (p.y < GROUND + 1.0) c.lerp(new THREE.Color(0x8a6a62), (GROUND + 1.0 - p.y) * 0.5);
      },
    });
    B.stone.add(new THREE.BoxGeometry(hx1 - hx0 + 0.08, 0.7, hz1 - hz0 + 0.08), M(cx, GROUND + 0.35, cz), { uv: 1.6, color: 0x9aa0a6 });
    for (const [y, h, d] of [
      [4.2, 0.16, 0.12],
      [top - 0.05, 0.22, 0.18],
      [top + 0.12, 0.12, 0.24],
    ])
      B.stone.add(new THREE.BoxGeometry(hx1 - hx0 + d * 2, h, hz1 - hz0 + d * 2), M(cx, y, cz), { uv: 1.6, color: 0xe8dcc8 });
    B.plaster.add(new THREE.BoxGeometry(hx1 - hx0, 0.45, hz1 - hz0), M(cx, top + 0.4, cz), { uv: 0.8, color: 0xc98078 });
    // clay pots on the parapet
    for (let x = hx0 + 0.6; x < hx1 - 0.3; x += 1.4) {
      B.clay.add(lathe([[0, 0], [0.12, 0], [0.17, 0.15], [0.19, 0.28], [0.16, 0.3], [0, 0.3]], 10), M(x, top + 0.62, hz1 - 0.15), { color: 0xa0522d });
      F.bunch(r() < 0.5 ? 'cockscomb' : 'marigold', V(x, top + 0.85, hz1 - 0.15), 0.12, 0.14, V(0, 1, 0), 6);
    }
    // the front: a door and two grilled windows below, three balconies above
    const z = hz1 + 0.01;
    const opening = (x: number, y0: number, w: number, h: number, kind: 'door' | 'window' | 'balcony') => {
      B.dark.add(new THREE.BoxGeometry(w, h, 0.06), M(x, y0 + h / 2, z - 0.02));
      B.stone.add(new THREE.BoxGeometry(w + 0.24, 0.12, 0.08), M(x, y0 + h + 0.06, z + 0.03), { uv: 2, color: 0xe8dcc8 });
      for (const s of [-1, 1]) B.stone.add(new THREE.BoxGeometry(0.1, h, 0.06), M(x + s * (w / 2 + 0.05), y0 + h / 2, z + 0.02), { uv: 2, color: 0xe8dcc8 });
      if (kind === 'door') {
        B.wood.add(new THREE.BoxGeometry(w - 0.06, h - 0.04, 0.05), M(x, y0 + h / 2, z), { uv: 2.4, color: 0x5a3422 });
        B.chrome.add(new THREE.SphereGeometry(0.03, 8, 6), M(x + w * 0.3, y0 + 1.0, z + 0.04));
        return;
      }
      if (kind === 'window') {
        B.stone.add(new THREE.BoxGeometry(w + 0.2, 0.08, 0.16), M(x, y0 - 0.04, z + 0.06), { uv: 2, color: 0xe8dcc8 });
        for (let k = 0; k <= 6; k++) rod(B.black, V(x - w / 2 + (k * w) / 6, y0, z + 0.1), V(x - w / 2 + (k * w) / 6, y0 + h, z + 0.1), 0.012, 4);
        beam(B.black, V(x - w / 2, y0 + h * 0.5, z + 0.1), V(x + w / 2, y0 + h * 0.5, z + 0.1), 0.02, 0.02);
      }
      if (kind === 'balcony') {
        B.stone.add(new THREE.BoxGeometry(w + 0.5, 0.1, 0.55), M(x, y0 - 0.05, z + 0.27), { uv: 2, color: 0xe8dcc8 });
        for (let k = 0; k <= 8; k++) rod(B.black, V(x - w / 2 - 0.2 + (k * (w + 0.4)) / 8, y0, z + 0.52), V(x - w / 2 - 0.2 + (k * (w + 0.4)) / 8, y0 + 0.85, z + 0.52), 0.01, 4);
        beam(B.black, V(x - w / 2 - 0.22, y0 + 0.86, z + 0.52), V(x + w / 2 + 0.22, y0 + 0.86, z + 0.52), 0.04, 0.03);
        for (const s of [-1, 1]) {
          beam(B.black, V(x + s * (w / 2 + 0.22), y0 + 0.86, z + 0.52), V(x + s * (w / 2 + 0.22), y0 + 0.86, z + 0.02), 0.03, 0.03);
          for (let k = 0; k < 3; k++) rod(B.black, V(x + s * (w / 2 + 0.22), y0, z + 0.1 + k * 0.18), V(x + s * (w / 2 + 0.22), y0 + 0.85, z + 0.1 + k * 0.18), 0.01, 4);
        }
      }
      // shutters folded back
      for (const s of [-1, 1]) B.wood.add(new THREE.BoxGeometry(w / 2, h - 0.06, 0.04), M(x + s * (w * 0.75 + 0.12), y0 + h / 2, z + 0.04), { uv: 3, color: 0x3c6e5a });
    };
    opening(4.4, GROUND, 1.0, 2.35, 'door');
    opening(6.5, GROUND + 0.95, 0.9, 1.45, 'window');
    opening(8.5, GROUND + 0.95, 0.9, 1.45, 'window');
    for (const x of [4.4, 6.5, 8.5]) opening(x, 4.45, 0.9, 2.05, 'balcony');
    // the west end, toward the hall
    B.dark.add(new THREE.BoxGeometry(0.06, 1.3, 0.8), M(hx0 - 0.02, 5.4, -8.1));
    B.atlas.add(panel(atlas.street, 1.0), M(hx0 + 0.05 + 0.55, 3.7, z + 0.03));
    // bougainvillea: a twisted trunk up the east end, clumps tumbling over the balcony and the parapet
    rod(B.wood, V(9.45, GROUND, z + 0.1), V(9.35, 3.6, z + 0.15), 0.05, 5, { color: 0x4a3a2a });
    rod(B.wood, V(9.35, 3.6, z + 0.15), V(8.9, 6.6, z + 0.2), 0.04, 5, { color: 0x4a3a2a });
    const bloom = (c: THREE.Vector3, n: number, spread: THREE.Vector3) => {
      for (let k = 0; k < n; k++) {
        const p = c.clone().add(V((r() - 0.5) * spread.x, (r() - 0.5) * spread.y, r() * spread.z));
        const g = new THREE.IcosahedronGeometry(0.16 + r() * 0.14, 1);
        const pos = g.attributes.position as THREE.BufferAttribute;
        const q = new THREE.Vector3();
        for (let i = 0; i < pos.count; i++) {
          q.fromBufferAttribute(pos, i);
          q.multiplyScalar(0.75 + noise3(q.x * 9 + k, q.y * 9, q.z * 9, 2) * 0.5);
          pos.setXYZ(i, q.x, q.y, q.z);
        }
        g.computeVertexNormals();
        const mag = new THREE.Color().setHSL(0.9 + r() * 0.05, 0.85, 0.42 + r() * 0.1);
        B.foliage.add(g, M(p.x, p.y, p.z, r() * 6), { shade: (_w, nn, cc) => cc.copy(r() < 0.22 ? new THREE.Color(0x2e4a1e) : mag).multiplyScalar(0.8 + 0.2 * Math.max(0, nn.y)) });
      }
    };
    bloom(V(8.9, 6.7, z + 0.1), 14, V(1.6, 0.9, 0.5));
    bloom(V(8.5, 5.0, z + 0.35), 10, V(1.4, 1.2, 0.4));
    bloom(V(9.3, 7.6, z - 0.2), 10, V(1.0, 0.6, 0.6));
    bloom(V(9.4, 3.0, z + 0.1), 6, V(0.4, 1.8, 0.3));
  }

  // --- Poles for the papel picado, and the strings across the entrance ----------------------------------------------
  const poleA = V(-9.35, GROUND, 4.3);
  const poleB = V(0.7, GROUND, 4.9);
  const poleC = V(-3.3, GROUND, 6.7);
  for (const p of [poleA, poleB, poleC]) {
    B.stone.add(new THREE.CylinderGeometry(0.16, 0.2, 0.25, 8), M(p.x, GROUND + 0.12, p.z), { uv: 2 });
    rod(B.wood, p.clone().setY(GROUND + 0.2), p.clone().setY(GROUND + 3.95), 0.055, 7, { color: 0x6a5038 });
    B.wood.add(new THREE.SphereGeometry(0.08, 8, 6), M(p.x, GROUND + 3.98, p.z), { color: 0x6a5038 });
  }
  const top = (p: THREE.Vector3) => p.clone().setY(GROUND + 3.85);
  const fr = (x: number) => V(x, 5.28, HALL.z1 + 0.12);
  const strings: [THREE.Vector3, THREE.Vector3, number][] = [
    [fr(-8.4), top(poleA), 0.35],
    [fr(-6.1), top(poleA), 0.55],
    [fr(-6.1), top(poleC), 0.6],
    [fr(-4.0), top(poleC), 0.65],
    [fr(-1.9), top(poleC), 0.6],
    [fr(-1.9), top(poleB), 0.55],
    [fr(0.4), top(poleB), 0.35],
    [top(poleA), top(poleC), 0.45],
    [top(poleC), top(poleB), 0.45],
  ];
  const papel = papelPicado(strings, shared, B.wire, rng(9));
  papel.castShadow = true;
  group.add(papel);

  // --- The atole stand by the hall's corner ------------------------------------------------------------------------
  const steam: THREE.Vector3[] = [];
  const a = SPOT.atole;
  const brazier = V(a.x, a.y + 0.95, a.z + 0.05);
  {
    const ry = -0.25;
    const T = new THREE.Matrix4().makeRotationY(ry).setPosition(a);
    const at = (m: THREE.Matrix4) => T.clone().multiply(m);
    const P = (x: number, y: number, z: number) => V(x, y, z).applyMatrix4(T);
    B.wood.add(new THREE.BoxGeometry(1.5, 0.06, 0.8), at(M(0, 0.86, 0)), { uv: 2.4, color: 0x8a6440 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.wood.add(new THREE.BoxGeometry(0.06, 0.84, 0.06), at(M(sx * 0.68, 0.42, sz * 0.34)), { color: 0x6a4a30 });
    // an oilcloth skirt, striped
    for (let k = 0; k < 10; k++) {
      const c = k % 2 ? 0xe6e0d0 : 0x3a7ab0;
      B.cloth.add(new THREE.PlaneGeometry(0.15, 0.55), at(M(-0.675 + k * 0.15, 0.58, 0.41)), { color: c });
    }
    // the brazier, the pots
    B.black.add(new THREE.BoxGeometry(1.0, 0.16, 0.42), at(M(0, 0.97, -0.02)));
    for (let k = 0; k < 7; k++) B.coal.add(new THREE.BoxGeometry(0.1, 0.04, 0.03), at(M(-0.4 + k * 0.13, 0.95, 0.195)), { color: new THREE.Color().setScalar(0.5 + r() * 0.5) });
    for (const sx of [-0.27, 0.27]) {
      B.clay.add(
        lathe(
          [
            [0, 0],
            [0.12, 0],
            [0.2, 0.08],
            [0.23, 0.2],
            [0.2, 0.32],
            [0.15, 0.36],
            [0.16, 0.39],
            [0.13, 0.39],
            [0.12, 0.36],
            [0, 0.35],
          ],
          16,
        ),
        at(M(sx, 1.05, -0.02)),
        { color: 0x9a4a2a },
      );
      steam.push(P(sx, 1.46, -0.02));
    }
    rod(B.wood, P(0.27, 1.4, -0.02), P(0.4, 1.75, 0.05), 0.012, 4, { color: 0x6a4a30 });
    // cups and a basket of tamales
    for (let k = 0; k < 5; k++) B.white.add(new THREE.CylinderGeometry(0.045, 0.035, 0.09, 10), at(M(0.62, 0.93 + k * 0.06, 0.25)), { color: 0xf4f0e6 });
    F.basket(P(-0.55, 0.89, 0.22), 0.6, 0.3);
    for (let k = 0; k < 6; k++) B.cloth.add(new THREE.CapsuleGeometry(0.035, 0.12, 3, 6).rotateZ(Math.PI / 2), at(M(-0.55 + (r() - 0.5) * 0.12, 0.98 + (k % 2) * 0.04, 0.22 + (r() - 0.5) * 0.1, r() * 3)), { color: 0xc8c08a });
    // the parasol: a pole and a striped canopy
    rod(B.black, P(0.72, 0.0, -0.35), P(0.72, 2.75, -0.35), 0.025, 6);
    const can = new THREE.ConeGeometry(1.35, 0.42, 12, 1, true).toNonIndexed();
    const pos = can.attributes.position as THREE.BufferAttribute;
    const col = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i += 3) {
      const cxv = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3;
      const czv = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3;
      const seg = Math.floor(((Math.atan2(czv, cxv) + Math.PI) / (Math.PI * 2)) * 12);
      const c = new THREE.Color(seg % 2 ? 0xf2ece0 : 0xc8322a);
      for (let j = 0; j < 3; j++) col.set([c.r, c.g, c.b], (i + j) * 3);
    }
    can.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const canopy = new THREE.Mesh(can, shade(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }), { translucent: 0.2, key: 'canopy' }));
    canopy.position.copy(P(0.72, 2.62, -0.35));
    canopy.rotation.set(0.12, 0, -0.08);
    canopy.castShadow = true;
    canopy.receiveShadow = true;
    group.add(canopy);
    B.atlas.add(panel(atlas.signs.atole, 1.05), at(M(0, 0.62, 0.43)));
    // a stool behind, a slate on an easel in front
    B.wood.add(new THREE.CylinderGeometry(0.16, 0.16, 0.05, 10), at(M(-0.3, 0.5, -0.75)), { color: 0x8a6440 });
    for (let k = 0; k < 3; k++) {
      const an = (k / 3) * Math.PI * 2;
      rod(B.wood, P(-0.3 + Math.cos(an) * 0.12, 0.48, -0.75 + Math.sin(an) * 0.12), P(-0.3 + Math.cos(an) * 0.17, 0, -0.75 + Math.sin(an) * 0.17), 0.018, 4, { color: 0x6a4a30 });
    }
    B.atlas.add(panel(atlas.slates[2], 0.5), at(M(-1.05, 0.55, 0.55, 0.5, -0.2)));
    rod(B.wood, P(-1.05, 0, 0.45), P(-1.05, 0.75, 0.6), 0.015, 4, { color: 0x6a4a30 });
  }

  // --- The hand cart, loaded, parked by the entrance ---------------------------------------------------------------
  {
    const c = SPOT.cart;
    const T = new THREE.Matrix4().makeRotationY(0.5).setPosition(c);
    const at = (m: THREE.Matrix4) => T.clone().multiply(m);
    const P = (x: number, y: number, z: number) => V(x, y, z).applyMatrix4(T);
    for (const s of [-1, 1]) {
      B.wood.add(new THREE.TorusGeometry(0.4, 0.035, 6, 24).rotateY(Math.PI / 2), at(M(s * 0.5, 0.42, 0)), { color: 0x5a4030 });
      for (let k = 0; k < 8; k++) B.wood.add(new THREE.BoxGeometry(0.02, 0.78, 0.03), at(M(s * 0.5, 0.42, 0, 0, (k / 8) * Math.PI, 0)), { color: 0x6a4a30 });
    }
    rod(B.black, P(-0.55, 0.42, 0), P(0.55, 0.42, 0), 0.03, 6);
    B.wood.add(new THREE.BoxGeometry(0.85, 0.06, 1.3), at(M(0, 0.62, 0.15, 0, -0.06, 0)), { uv: 2.4, color: 0x9a7a50 });
    for (const s of [-1, 1]) {
      beam(B.wood, P(s * 0.38, 0.6, -0.5), P(s * 0.38, 0.5, 1.95), 0.06, 0.06, { color: 0x7a5a3a });
      B.wood.add(new THREE.BoxGeometry(0.04, 0.18, 1.25), at(M(s * 0.43, 0.74, 0.15, 0, -0.06, 0)), { color: 0x8a6a48 });
    }
    rod(B.wood, P(0, 0.62, 0.75), P(0, 0.0, 0.75), 0.03, 5, { color: 0x6a4a30 });
    F.bucketOf('cockscomb', P(-0.2, 0.66, -0.2), 1.0, 0.5);
    F.bucketOf('cloud', P(0.2, 0.66, -0.2), 1.0, 0.45);
    F.bucketOf('cockscomb', P(0.2, 0.64, 0.2), 1.0, 0.5);
    F.bucketOf('statice', P(-0.2, 0.64, 0.2), 1.0, 0.45);
    F.lying('marigold', P(0, 0.72, 0.6), V(0.4, 0.1, 1).applyMatrix4(new THREE.Matrix4().makeRotationY(0.5)), 0.4, 0.15);
  }

  // --- Crates by the delivery door, a lamp post, dropped blooms -------------------------------------------------
  const crate = (x: number, y: number, z: number, ry: number) => {
    const m = M(x, y, z, ry);
    for (const s of [-1, 1]) {
      for (const yy of [0.06, 0.2]) {
        B.wood.add(new THREE.BoxGeometry(0.6, 0.06, 0.02).translate(0, yy, s * 0.2), m, { color: 0xa07a52 });
        B.wood.add(new THREE.BoxGeometry(0.02, 0.06, 0.4).translate(s * 0.3, yy, 0), m, { color: 0xa07a52 });
      }
      for (const t of [-1, 1]) B.wood.add(new THREE.BoxGeometry(0.04, 0.28, 0.04).translate(s * 0.28, 0.14, t * 0.18), m, { color: 0x7a5a3a });
    }
    B.wood.add(new THREE.BoxGeometry(0.58, 0.02, 0.38).translate(0, 0.02, 0), m, { color: 0x9a7450 });
  };
  crate(2.05, GROUND, -4.75, 0.2);
  crate(2.05, GROUND + 0.29, -4.75, -0.1);
  crate(2.6, GROUND, -4.6, 1.4);
  F.heap(V(2.6, GROUND + 0.27, -4.6), 0.2, 0.15, 0.12, 1.4);
  lampPost(B.black, B.white, V(1.9, GROUND, 7.4), 3.6);
  for (let k = 0; k < 45; k++) {
    const t = r();
    const p = V(-6.4 + t * 3.0 + (r() - 0.5) * 1.6, GROUND + 0.025, 1.4 - t * 2.0 + (r() - 0.5) * 1.2);
    F.add('marigold', M(p.x, p.y, p.z, r() * 6, Math.PI / 2 + (r() - 0.5), 0, 0.8 + r() * 0.3), F.marigoldColor());
  }

  const perches = [
    ...Array.from({ length: 6 }, (_, k) => {
      const an = (k / 6) * Math.PI * 2 + 0.3;
      return V(f.x + Math.cos(an) * 1.36, f.y + 0.62, f.z + Math.sin(an) * 1.36);
    }),
    ...[-7.5, -6.6, -1.6, -0.6, 0.2].map((x) => V(x, 6.13, HALL.z1)),
  ];

  const wn = water.normalMap as THREE.Texture;
  return {
    group,
    steam,
    brazier,
    perches,
    update(t: number) {
      wn.offset.set(Math.sin(t * 0.13) * 0.3 + t * 0.02, t * 0.035);
    },
  };
}

export { catenary };
