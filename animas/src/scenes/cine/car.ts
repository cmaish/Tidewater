import * as THREE from 'three';
import { Batch, DEPTH_GLSL, LAYER_FX, M, NOISE_GLSL, type SharedUniforms } from '../../common';
import type { Kit } from './kit';
import { STREET_Y } from './layout';
import type { HeadLamps } from './rain';

/** Where the car is parked: by the kerb outside the café, nose toward the cinema. */
export const CAR = new THREE.Vector3(3.85, STREET_Y, 1.42);

export interface Car {
  paint: THREE.BufferGeometry;
  beams: THREE.Mesh;
  lights: THREE.SpotLight[];
  head: HeadLamps;
  exhaust: THREE.Vector3;
  pickable: THREE.Box3;
}

/**
 * A rounded sedan of the forties, of no particular make: a long hood between teardrop fenders, a fastback cabin
 * with a split windscreen, a waterfall grille, whitewall tyres, chrome bumpers, headlamps on (with their beams
 * visible in the rain) and the engine idling.
 */
export function buildCar(kit: Kit, shared: SharedUniforms): Car {
  const paint = new Batch();
  const at = (x: number, y: number, z: number, ry = 0, rx = 0, rz = 0, sx = 1, sy = sx, sz = sx) => M(CAR.x + x, CAR.y + y, CAR.z + z, ry, rx, rz, sx, sy, sz);

  // Body: an extruded side profile with soft edges.
  const body = new THREE.Shape();
  body.moveTo(-2.38, 0.42);
  body.lineTo(2.3, 0.42);
  body.quadraticCurveTo(2.52, 0.44, 2.5, 0.72);
  body.quadraticCurveTo(2.42, 1.0, 1.85, 1.06);
  body.lineTo(-0.6, 1.07);
  body.lineTo(-1.9, 1.02);
  body.quadraticCurveTo(-2.42, 0.98, -2.5, 0.75);
  body.quadraticCurveTo(-2.53, 0.48, -2.38, 0.42);
  const bodyG = new THREE.ExtrudeGeometry(body, { depth: 1.4, bevelEnabled: true, bevelThickness: 0.16, bevelSize: 0.1, bevelSegments: 4, curveSegments: 12 });
  bodyG.translate(0, 0, -0.7);
  paint.add(bodyG, at(0, 0, 0));
  const cabin = new THREE.Shape();
  cabin.moveTo(-0.72, 1.0);
  cabin.lineTo(1.7, 1.0);
  cabin.quadraticCurveTo(1.45, 1.5, 0.72, 1.6);
  cabin.lineTo(-0.15, 1.6);
  cabin.quadraticCurveTo(-0.42, 1.58, -0.72, 1.0);
  const cabG = new THREE.ExtrudeGeometry(cabin, { depth: 1.16, bevelEnabled: true, bevelThickness: 0.1, bevelSize: 0.08, bevelSegments: 4, curveSegments: 12 });
  cabG.translate(0, 0, -0.58);
  paint.add(cabG, at(0, 0, 0));
  // Teardrop fenders over the wheels.
  const half = new THREE.SphereGeometry(1, 28, 10, 0, Math.PI * 2, 0, Math.PI / 2);
  for (const s of [-1, 1]) {
    paint.add(half, at(-1.62, 0.5, s * 0.8, 0, 0, 0, 1.05, 0.52, 0.27));
    paint.add(half, at(1.52, 0.5, s * 0.8, 0, 0, 0, 1.0, 0.5, 0.26));
    // Headlamp pods on the front of the fenders.
    paint.add(new THREE.SphereGeometry(1, 16, 10), at(-2.22, 0.86, s * 0.74, 0, 0, 0, 0.26, 0.14, 0.14));
  }

  // Wheels: tyres, whitewalls, hubcaps.
  const tyre = new THREE.TorusGeometry(0.27, 0.1, 10, 26);
  const wall = new THREE.RingGeometry(0.19, 0.31, 26);
  for (const x of [-1.62, 1.52])
    for (const s of [-1, 1]) {
      kit.paint.add(tyre, at(x, 0.37, s * 0.8), { color: 0x0c0c0c });
      kit.paint.add(new THREE.CylinderGeometry(0.28, 0.28, 0.16, 20).rotateX(Math.PI / 2), at(x, 0.37, s * 0.8), { color: 0x101010 });
      kit.paint.add(wall, at(x, 0.37, s * 0.905, s > 0 ? 0 : Math.PI), { color: 0xe6e0d2 });
      kit.chrome.add(new THREE.SphereGeometry(0.15, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), at(x, 0.37, s * 0.9, 0, (s * Math.PI) / 2, 0, 1, 0.35, 1));
    }
  // Running boards.
  for (const s of [-1, 1]) {
    kit.paint.add(new THREE.BoxGeometry(1.3, 0.05, 0.16), at(-0.05, 0.45, s * 0.95), { color: 0x141414 });
    kit.chrome.add(new THREE.BoxGeometry(1.3, 0.02, 0.02), at(-0.05, 0.47, s * 1.03));
    // Beltline strip and door handles.
    kit.chrome.add(new THREE.BoxGeometry(4.3, 0.02, 0.02), at(0, 0.98, s * 0.87));
    for (const x of [-0.45, 0.6]) kit.chrome.add(new THREE.BoxGeometry(0.14, 0.025, 0.03), at(x, 0.92, s * 0.885));
    for (const x of [-0.62, 0.42, 1.45]) kit.paint.add(new THREE.BoxGeometry(0.012, 0.52, 0.01), at(x, 0.72, s * 0.868), { color: 0x050505 });
  }
  // Waterfall grille, bumpers, the ornament on the hood.
  for (let i = -4; i <= 4; i++) kit.chrome.add(new THREE.BoxGeometry(0.03, 0.44 - Math.abs(i) * 0.03, 0.025), at(-2.64, 0.72 - Math.abs(i) * 0.015, i * 0.07));
  kit.chrome.add(new THREE.TorusGeometry(0.33, 0.018, 4, 24).rotateY(Math.PI / 2), at(-2.62, 0.72, 0, 0, 0, 0, 1, 0.75, 1));
  for (const x of [-2.74, 2.7]) {
    kit.chrome.add(new THREE.CapsuleGeometry(0.07, 1.75, 4, 10).rotateX(Math.PI / 2), at(x, 0.47, 0));
    for (const s of [-1, 1]) kit.chrome.add(new THREE.CapsuleGeometry(0.035, 0.18, 4, 6), at(x + (x < 0 ? 0.03 : -0.03), 0.56, s * 0.42));
  }
  kit.chrome.add(new THREE.BoxGeometry(1.6, 0.012, 0.035), at(-1.5, 1.2, 0));
  kit.chrome.add(new THREE.SphereGeometry(0.05, 10, 6), at(-2.25, 1.19, 0, 0, 0, 0, 2.2, 0.8, 0.6));
  // Windows: dark glass on the cabin, a split windscreen.
  const win = (pts: [number, number][]) => {
    const s = new THREE.Shape();
    s.moveTo(pts[0][0], pts[0][1]);
    for (const p of pts.slice(1)) s.lineTo(p[0], p[1]);
    return new THREE.ShapeGeometry(s);
  };
  const frontPts: [number, number][] = [
    [-0.48, 1.12],
    [0.38, 1.12],
    [0.38, 1.55],
    [-0.12, 1.56],
    [-0.3, 1.45],
  ];
  const rearPts: [number, number][] = [
    [0.48, 1.12],
    [1.38, 1.12],
    [1.1, 1.42],
    [0.72, 1.54],
    [0.48, 1.55],
  ];
  for (const s of [-1, 1]) {
    for (const pts of [frontPts, rearPts]) {
      // The far side is the same outline mirrored, wound the other way so it still faces out.
      const g = s > 0 ? win(pts) : win(pts.map(([x, y]) => [-x, y] as [number, number]).reverse());
      kit.lacquer.add(g, at(0, 0, s * 0.685, s > 0 ? 0 : Math.PI), { color: 0x06080a });
      kit.glass.add(g, at(0, 0, s * 0.69, s > 0 ? 0 : Math.PI));
    }
  }
  // The split windscreen, on the cabin's front slope.
  const up = new THREE.Vector3(0.57, 0.6, 0).normalize();
  const out = new THREE.Vector3(-0.6, 0.57, 0).normalize();
  const basis = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), up, out);
  const mid = new THREE.Vector3(CAR.x - 0.44, CAR.y + 1.3, CAR.z).addScaledVector(out, 0.085);
  for (const s of [-1, 1]) {
    const g = new THREE.PlaneGeometry(0.54, 0.7);
    kit.lacquer.add(g, basis.clone().setPosition(mid.clone().add(new THREE.Vector3(0, 0, s * 0.29)).addScaledVector(out, -0.004)), { color: 0x06080a });
    kit.glass.add(g, basis.clone().setPosition(mid.clone().add(new THREE.Vector3(0, 0, s * 0.29)).addScaledVector(out, 0.004)));
  }
  kit.chrome.add(new THREE.BoxGeometry(0.03, 0.72, 0.02), basis.clone().setPosition(mid.clone().addScaledVector(out, 0.008)));
  // Lamps: headlamps in chrome bezels, parking lamps, tail lamps.
  const headPos: THREE.Vector3[] = [];
  for (const s of [-1, 1]) {
    const hp = new THREE.Vector3(CAR.x - 2.47, CAR.y + 0.86, CAR.z + s * 0.74);
    headPos.push(hp);
    kit.neon.add(new THREE.CircleGeometry(0.12, 20).rotateY(-Math.PI / 2), M(hp.x, hp.y, hp.z), { color: new THREE.Color(16, 15, 12.5) });
    kit.chrome.add(new THREE.TorusGeometry(0.125, 0.022, 6, 20).rotateY(Math.PI / 2), M(hp.x + 0.01, hp.y, hp.z));
    kit.neon.add(new THREE.CircleGeometry(0.045, 12).rotateY(-Math.PI / 2), at(-2.6, 0.6, s * 0.48), { color: new THREE.Color(6, 3.2, 0.6) });
    kit.neon.add(new THREE.SphereGeometry(1, 12, 8), at(2.4, 0.82, s * 0.86, 0, 0, 0, 0.1, 0.055, 0.045), { color: new THREE.Color(5, 0.25, 0.15) });
  }
  kit.paint.add(new THREE.BoxGeometry(0.02, 0.14, 0.34), at(2.66, 0.68, 0), { color: 0xd8ceb0 });
  const exhaust = new THREE.Vector3(CAR.x + 2.62, CAR.y + 0.28, CAR.z + 0.55);
  kit.iron.add(new THREE.CylinderGeometry(0.035, 0.035, 0.3, 8).rotateZ(Math.PI / 2), M(exhaust.x - 0.12, exhaust.y, exhaust.z));

  // The headlamps' light: spots on the road ahead, and their beams through the rain.
  const dir = new THREE.Vector3(-1, -0.07, 0).normalize();
  const lights = headPos.map((p) => {
    const l = new THREE.SpotLight(0xfff0d8, 32, 20, 0.36, 0.55, 2);
    l.position.copy(p);
    l.target.position.copy(p).addScaledVector(dir, 8);
    return l;
  });
  const head: HeadLamps = {
    uHeadPos: { value: headPos.map((p) => p.clone()) },
    uHeadDir: { value: dir.clone() },
    uHeadCol: { value: new THREE.Vector3(1.0, 0.92, 0.78).multiplyScalar(0.9) },
  };
  const beams = buildBeams(shared, headPos, dir);
  return { paint: paint.geometry(), beams, lights, head, exhaust, pickable: new THREE.Box3(new THREE.Vector3(CAR.x - 2.7, CAR.y, CAR.z - 1), new THREE.Vector3(CAR.x + 2.7, CAR.y + 1.7, CAR.z + 1)) };
}

/**
 * The headlamps' beams in the wet air, seen from anywhere: each pixel of a cone's back faces integrates the light
 * scattered toward the eye along its view ray through that beam (brightest near the lamp and along the axis, much
 * brighter looking into the light than across it), stopping at whatever the ray hits first.
 */
function buildBeams(shared: SharedUniforms, heads: THREE.Vector3[], dir: THREE.Vector3): THREE.Mesh {
  const L = 9.5;
  const ANG = 0.3;
  const g = new Batch();
  const cone = new THREE.ConeGeometry(Math.tan(ANG) * L * 1.25, L, 28, 1, true).translate(0, -L / 2, 0);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir);
  heads.forEach((h, i) => g.add(cone, new THREE.Matrix4().compose(h, q, new THREE.Vector3(1, 1, 1)), { color: new THREE.Color(i, 0, 0) }));
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      ...shared,
      uColor: { value: new THREE.Vector3(1.0, 0.93, 0.8).multiplyScalar(0.75) },
      uHeads: { value: heads.map((h) => h.clone()) },
      uDir: { value: dir.clone() },
      uLen: { value: L },
      uTan: { value: Math.tan(ANG) },
    },
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
varying vec3 vWorld;
varying float vHead;
void main() {
  vHead = color.r;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`,
    fragmentShader: /* glsl */ `
uniform sampler2D tDepth;
uniform vec2 uResolution, uNearFar;
uniform vec3 uColor, uDir;
uniform vec3 uHeads[2];
uniform float uTime, uInReflection, uLen, uTan;
varying vec3 vWorld;
varying float vHead;
${DEPTH_GLSL}
${NOISE_GLSL}
void main() {
  vec3 h = vHead < 0.5 ? uHeads[0] : uHeads[1];
  vec3 o = cameraPosition;
  vec3 ray = vWorld - o;
  float tBack = length(ray);
  vec3 v = ray / max(tBack, 1e-4);
  // Where the view ray passes closest to the beam's axis.
  vec3 w = o - h;
  float b = dot(v, uDir);
  float dd = dot(v, w);
  float ee = dot(uDir, w);
  float den = 1.0 - b * b;
  float tc = den > 1e-4 ? (b * ee - dd) / den : dot(h + uDir * uLen * 0.5 - o, v);
  float sAt = clamp(dot(o + v * tc - h, uDir), 0.0, uLen);
  float halfSpan = min((sAt * uTan * 1.6 + 0.3) / sqrt(max(den, 1e-4)), uLen);
  float t0 = max(tc - halfSpan, 0.0);
  float t1 = min(tc + halfSpan, tBack);
  // Stop at the scene.
  if (uInReflection < 0.5) {
    vec3 fwd = vec3(-viewMatrix[0][2], -viewMatrix[1][2], -viewMatrix[2][2]);
    float zs = viewDist(texture2D(tDepth, gl_FragCoord.xy / max(uResolution, vec2(1.0))).r, uNearFar.x, uNearFar.y);
    t1 = min(t1, zs / max(dot(v, fwd), 1e-3));
  }
  if (t1 <= t0) { gl_FragColor = vec4(0.0); return; }
  // Looking down a beam the path through it is many times longer than across it: even that out, so the beam reads
  // from the side without the view down it turning to fog.
  float along = dot(v, uDir);
  float evenOut = mix(1.0, 0.22, along * along);
  float jit = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233)) + uTime * 7.0) * 43758.5453);
  const int N = 12;
  float dt = (t1 - t0) / float(N);
  float acc = 0.0;
  for (int i = 0; i < N; i++) {
    vec3 p = o + v * (t0 + (float(i) + jit) * dt);
    vec3 rel = p - h;
    float s = dot(rel, uDir);
    float r = length(rel - uDir * s);
    float R = max(s * uTan, 1e-3);
    float prof = exp(-(r * r) / (R * R) * 2.2) * step(0.0, s) * step(s, uLen);
    float fall = smoothstep(0.0, 0.25, s) * (1.0 - s / uLen) * (1.0 - s / uLen) / (0.35 + s * 0.6);
    float mist = 0.6 + 0.4 * vn(p.xz * 1.6 + vec2(uTime * 0.3, uTime * 0.1) + p.y);
    // Forward scatter: a glare where the ray looks back at the lamp itself.
    float ph = 0.7 + 2.4 * pow(max(dot(rel / max(length(rel), 1e-3), -v), 0.0), 10.0);
    acc += prof * fall * mist * ph;
  }
  // A soft knee: across the beam it reads as a shaft of lit rain; looking down it, it saturates instead of whiting out.
  gl_FragColor = vec4(uColor * (1.0 - exp(-acc * dt * evenOut * 4.0)), 1.0);
}`,
  });
  const m = new THREE.Mesh(g.geometry(), mat);
  m.layers.set(LAYER_FX);
  m.renderOrder = 5;
  m.frustumCulled = false;
  return m;
}
