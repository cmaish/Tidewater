import * as THREE from 'three';
import { Batch, LAYER_FX, M, NOISE_GLSL, lathe, type SharedUniforms } from '../../common';
import { box, type Kit } from './kit';
import { CAFE_ROOM, FACADE_Z, WALK_Y } from './layout';
import { R, SCRIPT, SERIF, atlasPlane } from './paint';

/** Where the café's people sit and stand, and where its cups steam. */
export interface CafeInside {
  /** Seats: where a sitter's hips go and which way they face. */
  seats: { p: THREE.Vector3; ry: number }[];
  /** Behind the counter. */
  counter: THREE.Vector3;
  cups: THREE.Vector3[];
}

/**
 * Café La Gota inside: a floor of black and cream tiles, a wainscot and warm walls, a marble-topped counter with a
 * brass urn and a glass case of pan dulce, a mirror and shelves of cups and bottles behind it, stools, three
 * marble tables with bentwood chairs, three globes hanging over them, a clock and the day's menu.
 */
export function buildCafe(outer: Kit): CafeInside {
  // Everything indoors goes in the indoor batches: painted, polished and metal.
  const kit = { ...outer, paint: outer.inner, lacquer: outer.inner, stone: outer.inner, chrome: outer.innerMetal, iron: outer.innerMetal };
  const Y = WALK_Y;
  const { x0, x1, z0, z1, y1 } = CAFE_ROOM;
  // Floor: tiles in a chequer, laid square to the walls.
  const T = 0.3;
  const tile = new THREE.PlaneGeometry(T - 0.006, T - 0.006).rotateX(-Math.PI / 2);
  for (let i = 0; x0 + i * T < x1; i++)
    for (let j = 0; z0 + j * T < z1; j++) {
      const cx = Math.min(x0 + i * T + T / 2, x1 - T / 2);
      const cz = Math.min(z0 + j * T + T / 2, z1 - T / 2);
      kit.lacquer.add(tile, M(cx, Y + 0.006, cz), { color: (i + j) % 2 ? 0x0e0d0c : 0xd8d0c0 });
    }
  kit.paint.add(new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2), M((x0 + x1) / 2, Y + 0.003, (z0 + z1) / 2), { color: 0x6a6258 });
  // Ceiling, walls (warm ochre over a dark wainscot), a picture rail.
  box(kit.paint, x0, y1, z0, x1, y1 + 0.05, z1, 0xd8ccb0);
  const WALL = 0xc89a5a;
  const WOOD = 0x3a1c0c;
  box(kit.paint, x0, Y, z0, x1, y1, z0 + 0.02, WALL);
  box(kit.paint, x0, Y, z0 + 0.02, x0 + 0.02, y1, z1, WALL);
  box(kit.paint, x1 - 0.02, Y, z0 + 0.02, x1, y1, z1, WALL);
  box(kit.paint, x0, Y, z0 + 0.02, x1, Y + 0.95, z0 + 0.05, WOOD);
  box(kit.paint, x0 + 0.02, Y, z0 + 0.05, x0 + 0.05, Y + 0.95, z1, WOOD);
  box(kit.paint, x1 - 0.05, Y, z0 + 0.05, x1 - 0.02, Y + 0.95, z1, WOOD);
  box(kit.chrome, x0, Y + 0.95, z0 + 0.02, x1, Y + 0.98, z0 + 0.07);
  box(kit.paint, x0, y1 - 0.25, z0 + 0.02, x1, y1 - 0.22, z0 + 0.06, WOOD);

  // The counter along the back: panelled front, marble top, a brass foot rail.
  const CZ0 = z0 + 0.5;
  const CZ1 = z0 + 0.95;
  const CX0 = 3.3;
  const CX1 = x1 - 0.35;
  box(kit.paint, CX0, Y, CZ0, CX1, Y + 0.98, CZ1, WOOD);
  for (let x = CX0 + 0.3; x < CX1 - 0.1; x += 0.55) box(kit.paint, x, Y + 0.18, CZ1, x + 0.4, Y + 0.85, CZ1 + 0.015, 0x4a2612);
  box(kit.stone, CX0 - 0.04, Y + 0.98, CZ0 - 0.02, CX1 + 0.04, Y + 1.03, CZ1 + 0.05, 0xe8e2d6);
  kit.chrome.add(new THREE.CylinderGeometry(0.018, 0.018, CX1 - CX0, 8).rotateZ(Math.PI / 2), M((CX0 + CX1) / 2, Y + 0.16, CZ1 + 0.14));
  // The urn: brass, on short legs, with its tap.
  const urn = new THREE.Vector3(CX1 - 0.45, Y + 1.03, (CZ0 + CZ1) / 2);
  kit.chrome.add(lathe([[0, 0], [0.13, 0], [0.15, 0.06], [0.16, 0.3], [0.14, 0.38], [0.09, 0.44], [0.1, 0.48], [0.03, 0.52], [0.02, 0.58], [0, 0.6]], 18), M(urn.x, urn.y, urn.z), { color: 0xe0b060 });
  kit.chrome.add(new THREE.CylinderGeometry(0.012, 0.012, 0.12, 6).rotateX(Math.PI / 2), M(urn.x, urn.y + 0.1, urn.z + 0.17), { color: 0xe0b060 });
  // A glass case of pan dulce.
  const cs = new THREE.Vector3(CX0 + 0.55, Y + 1.03, (CZ0 + CZ1) / 2);
  box(kit.paint, cs.x - 0.3, cs.y, cs.z - 0.17, cs.x + 0.3, cs.y + 0.03, cs.z + 0.17, WOOD);
  kit.glass.add(new THREE.BoxGeometry(0.58, 0.3, 0.32), M(cs.x, cs.y + 0.18, cs.z));
  for (let i = 0; i < 7; i++) {
    const px = cs.x - 0.22 + (i % 4) * 0.14 + (i > 3 ? 0.07 : 0);
    const pz = cs.z + (i > 3 ? 0.07 : -0.06);
    kit.paint.add(new THREE.SphereGeometry(0.05, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.6, 1), M(px, cs.y + 0.04, pz), { color: i % 3 ? 0xc8803a : 0xe8b0b8 });
  }
  // Behind: a long mirror in a chrome frame, shelves of cups and bottles, the clock, the menu.
  box(kit.lacquer, CX0, Y + 1.35, z0 + 0.02, CX1, Y + 1.85, z0 + 0.04, 0x2a2a2c);
  box(kit.chrome, CX0 - 0.03, Y + 1.32, z0 + 0.02, CX1 + 0.03, Y + 1.35, z0 + 0.06);
  box(kit.chrome, CX0 - 0.03, Y + 1.85, z0 + 0.02, CX1 + 0.03, Y + 1.88, z0 + 0.06);
  for (const y of [Y + 1.95, Y + 2.12]) {
    box(kit.paint, CX0, y, z0 + 0.02, CX1, y + 0.025, z0 + 0.2, WOOD);
    for (let x = CX0 + 0.08; x < CX1 - 0.05; x += 0.11) {
      const k = Math.sin(x * 37 + y * 11);
      if (k > 0.2) kit.lacquer.add(new THREE.CylinderGeometry(0.025, 0.028, 0.14 + (k > 0.6 ? 0.04 : 0), 8), M(x, y + 0.1, z0 + 0.12), { color: k > 0.6 ? 0x3a5a2a : 0x6a3a10 });
      else kit.paint.add(new THREE.CylinderGeometry(0.03, 0.024, 0.06, 10), M(x, y + 0.055, z0 + 0.12), { color: 0xf0eadc });
    }
  }
  kit.print.add(atlasPlane(0.34, 0.34, R.clock), M(x0 + 0.6, Y + 1.85, z0 + 0.03));
  kit.print.add(atlasPlane(0.6, 0.39, R.cafeMenu), M(x0 + 0.06, Y + 1.5, z0 + 1.0, Math.PI / 2));
  // A coat stand by the door, a palm in a brass pot in the corner.
  const pot = new THREE.Vector3(x0 + 0.3, Y, z0 + 0.35);
  kit.chrome.add(lathe([[0, 0], [0.13, 0], [0.17, 0.3], [0, 0.3]], 12), M(pot.x, pot.y, pot.z), { color: 0xc89040 });
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const g = new THREE.ConeGeometry(0.07, 0.75, 4, 1).translate(0, 0.375, 0);
    kit.paint.add(g, M(pot.x, pot.y + 0.3, pot.z, a, 0.7, 0), { color: 0x2a4a1a });
  }

  // Stools at the counter.
  const stoolZ = CZ1 + 0.42;
  const stools = [3.75, 4.45, 5.15];
  for (const x of stools) {
    kit.chrome.add(new THREE.CylinderGeometry(0.025, 0.025, 0.66, 8), M(x, Y + 0.33, stoolZ));
    kit.chrome.add(new THREE.CylinderGeometry(0.16, 0.18, 0.03, 14), M(x, Y + 0.015, stoolZ));
    kit.paint.add(new THREE.CylinderGeometry(0.17, 0.15, 0.07, 14), M(x, Y + 0.69, stoolZ), { color: 0x8a1418 });
  }
  // Marble tables, each with two bentwood chairs.
  const tables = [new THREE.Vector3(2.85, Y, FACADE_Z - 0.68), new THREE.Vector3(4.9, Y, FACADE_Z - 0.68), new THREE.Vector3(6.25, Y, -5.0)];
  const seats: CafeInside['seats'] = [];
  const cups: THREE.Vector3[] = [];
  const chair = (x: number, z: number, ry: number) => {
    const m = M(x, Y, z, ry);
    const at = (lx: number, ly: number, lz: number, rx = 0, rz = 0) => m.clone().multiply(M(lx, ly, lz, 0, rx, rz));
    kit.paint.add(new THREE.CylinderGeometry(0.19, 0.19, 0.035, 14), at(0, 0.46, 0), { color: 0x2a1408 });
    for (const [lx, lz] of [
      [-0.13, -0.13],
      [0.13, -0.13],
      [-0.13, 0.13],
      [0.13, 0.13],
    ])
      kit.paint.add(new THREE.CylinderGeometry(0.014, 0.012, 0.46, 6), at(lx * 1.08, 0.23, lz * 1.08, -lz * 0.25, lx * 0.25), { color: 0x2a1408 });
    kit.paint.add(new THREE.TorusGeometry(0.15, 0.012, 5, 14, Math.PI), at(0, 0.55, -0.17, -0.1), { color: 0x2a1408 });
    for (const s of [-1, 1]) kit.paint.add(new THREE.CylinderGeometry(0.013, 0.013, 0.5, 6), at(s * 0.15, 0.7, -0.17, -0.1), { color: 0x2a1408 });
    kit.paint.add(new THREE.TorusGeometry(0.13, 0.01, 4, 16).rotateX(Math.PI / 2), at(0, 0.2, 0), { color: 0x2a1408 });
  };
  tables.forEach((tp, ti) => {
    kit.iron.add(new THREE.CylinderGeometry(0.035, 0.035, 0.72, 8), M(tp.x, Y + 0.36, tp.z));
    kit.iron.add(lathe([[0, 0], [0.22, 0], [0.18, 0.04], [0.05, 0.1], [0, 0.1]], 14), M(tp.x, Y, tp.z));
    kit.stone.add(new THREE.CylinderGeometry(0.32, 0.32, 0.035, 22), M(tp.x, Y + 0.74, tp.z), { color: 0xeee8de });
    // Two chairs facing each other across the table along x (the third table turned to the side window).
    const along = ti < 2;
    for (const s of [-1, 1]) {
      const cx = along ? tp.x + s * 0.55 : tp.x;
      const cz = along ? tp.z : tp.z + s * 0.55;
      const ry = along ? (s < 0 ? Math.PI / 2 : -Math.PI / 2) : s < 0 ? 0 : Math.PI;
      chair(cx, cz, ry);
      seats.push({ p: new THREE.Vector3(cx, Y + 0.47, cz), ry });
    }
    // Cups and saucers.
    for (const s of ti === 1 ? [1] : [-1, 1]) {
      const cx = along ? tp.x + s * 0.14 : tp.x;
      const cz = along ? tp.z + 0.05 : tp.z + s * 0.14;
      kit.paint.add(new THREE.CylinderGeometry(0.07, 0.05, 0.012, 14), M(cx, Y + 0.765, cz), { color: 0xf2ece0 });
      kit.paint.add(lathe([[0, 0], [0.03, 0], [0.042, 0.06], [0.038, 0.062], [0, 0.01]], 12), M(cx, Y + 0.77, cz), { color: 0xf2ece0 });
      cups.push(new THREE.Vector3(cx, Y + 0.84, cz));
    }
    if (ti === 1) kit.paint.add(new THREE.CylinderGeometry(0.1, 0.09, 0.02, 14), M(tp.x - 0.12, Y + 0.77, tp.z - 0.05), { color: 0xc8803a });
  });
  // Three globes over the tables, on long cords.
  for (const x of [2.85, 4.4, 5.95]) {
    kit.neon.add(new THREE.SphereGeometry(0.12, 16, 10), M(x, y1 - 0.45, FACADE_Z - 1.15), { color: new THREE.Color(6.5, 4.8, 2.6) });
    kit.chrome.add(new THREE.CylinderGeometry(0.035, 0.05, 0.05, 10), M(x, y1 - 0.32, FACADE_Z - 1.15), { color: 0xc89040 });
    kit.iron.add(new THREE.CylinderGeometry(0.005, 0.005, 0.32, 4), M(x, y1 - 0.15, FACADE_Z - 1.15));
  }
  return { seats, counter: new THREE.Vector3(4.6, Y, (z0 + CZ0) / 2), cups };
}

/** Lettering for the café's front window: gilt script and a line of small capitals, on clear glass. */
function letteringTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const g = c.getContext('2d')!;
  g.clearRect(0, 0, 1024, 256);
  g.textAlign = 'center';
  g.font = `700 132px ${SCRIPT}`;
  g.fillStyle = 'rgba(30,12,2,0.9)';
  g.fillText('Café La Gota', 516, 136);
  const grd = g.createLinearGradient(0, 40, 0, 150);
  grd.addColorStop(0, '#fff4c0');
  grd.addColorStop(0.5, '#e8b04a');
  grd.addColorStop(1, '#a86c20');
  g.fillStyle = grd;
  g.fillText('Café La Gota', 512, 130);
  g.font = `600 40px ${SERIF}`;
  g.fillText('CAFÉ · PAN DULCE · CHOCOLATE', 512, 200);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/**
 * The café's windows are steamed up: the room behind shows blurred and warm through the condensation, which is
 * thicker toward the bottom, cleared in wandering runs where drops have slid down and in one place wiped by a sleeve;
 * beads of water catch the light. Drawn in the effects layer over the room it hides.
 */
export function buildSteamGlass(shared: SharedUniforms, panes: { c: THREE.Vector3; w: number; h: number; ry: number; letters: boolean }[]): THREE.Mesh {
  const b = new Batch();
  panes.forEach((p, i) => b.add(new THREE.PlaneGeometry(p.w, p.h), M(p.c.x, p.c.y, p.c.z, p.ry), { color: new THREE.Color(p.letters ? 1 : 0, i * 0.173 + 0.1, p.w) }));
  const letters = letteringTexture();
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...shared, tLetters: { value: letters } },
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    premultipliedAlpha: true,
    vertexShader: /* glsl */ `
varying vec2 vUv;
varying vec3 vInfo;
varying vec3 vWorld;
void main() {
  vUv = uv;
  vInfo = color;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`,
    fragmentShader: /* glsl */ `
uniform sampler2D tOpaque;
uniform sampler2D tLetters;
uniform vec2 uResolution;
uniform float uTime, uInReflection;
varying vec2 vUv;
varying vec3 vInfo;
varying vec3 vWorld;
${NOISE_GLSL}
void main() {
  vec2 u = vUv;
  float seed = vInfo.y * 17.0;
  float wid = max(vInfo.z, 0.1);
  vec2 m = vec2(u.x * wid, u.y * 1.62);
  // Condensation: thicker low down, mottled.
  float fog = 0.16 + 0.5 * (1.0 - smoothstep(0.0, 0.6, u.y)) + 0.2 * (fbm(m * 6.0 + seed) - 0.5);
  // Runs: in narrow columns, each cleared from where its drop started down to where it is now.
  float col = floor(m.x * 55.0);
  float h1 = fract(sin(col * 12.9898 + seed) * 43758.5453);
  float h2 = fract(sin(col * 78.233 + seed * 3.1) * 12345.678);
  float top = 0.35 + 0.6 * h1;
  float len = 0.2 + 0.7 * h2;
  float cx = fract(m.x * 55.0) - 0.5 + sin(m.y * 30.0 + col) * 0.15;
  float run = step(0.55, h1 * h2 + 0.35) * (1.0 - smoothstep(0.12, 0.3, abs(cx))) * step(u.y, top) * step(top - len, u.y);
  fog *= 1.0 - run * 0.85;
  // A patch wiped clear with a sleeve.
  vec2 wc = vec2(0.3 + fract(seed * 0.31) * 0.4, 0.55);
  float wipe = 1.0 - smoothstep(0.1, 0.2, length((u - wc) * vec2(wid / 1.62, 1.0) * vec2(1.0, 1.5)));
  fog *= 1.0 - wipe * 0.8 * step(0.5, fract(seed * 0.7));
  fog = clamp(fog, 0.0, 0.95);

  // The room behind, blurred more where the fog is thick.
  vec2 suv = gl_FragCoord.xy / max(uResolution, vec2(1.0));
  float dist = length(cameraPosition - vWorld);
  vec2 rad = vec2(1.0, uResolution.x / max(uResolution.y, 1.0)) * (0.06 + 0.5 * fog) / max(dist, 1.0) * 0.18;
  vec3 room = vec3(0.0);
  if (uInReflection < 0.5) {
    for (int i = 0; i < 8; i++) {
      float a = float(i) * 2.399 + seed;
      float r = sqrt((float(i) + 0.5) / 8.0);
      room += texture2D(tOpaque, clamp(suv + vec2(cos(a), sin(a)) * rad * r, vec2(0.001), vec2(0.999))).rgb;
    }
    room /= 8.0;
  } else {
    room = vec3(0.9, 0.55, 0.25);
  }
  // The fog glows with the room's light; beads of water glint.
  vec3 glow = vec3(1.0, 0.66, 0.36) * 0.16;
  vec3 c = mix(room, glow + room * 0.6, fog);
  vec2 bc = floor(m * 90.0);
  float bh = fract(sin(dot(bc, vec2(12.9898, 78.233)) + seed) * 43758.5453);
  vec2 bf = fract(m * 90.0) - 0.5;
  float bead = step(0.82, bh) * (1.0 - smoothstep(0.15, 0.3, length(bf))) * (1.0 - run);
  c += bead * vec3(1.0, 0.85, 0.65) * 0.25;
  // Gilt letters on the lettered window.
  if (vInfo.x > 0.5 && u.y > 0.5) {
    vec4 l = texture2D(tLetters, vec2(u.x, (u.y - 0.55) / 0.42));
    if (u.y < 0.97) c = mix(c, l.rgb * 1.5, l.a);
  }
  gl_FragColor = vec4(c, 1.0);
}`,
  });
  const mesh = new THREE.Mesh(b.geometry(), mat);
  mesh.layers.set(LAYER_FX);
  mesh.renderOrder = 1;
  mesh.frustumCulled = false;
  return mesh;
}
