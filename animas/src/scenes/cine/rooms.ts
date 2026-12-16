import * as THREE from 'three';

/**
 * The apartments' rooms, seen through their windows. Each window is one quad; its fragment shader casts the view
 * ray into a box of a room behind the wall (interior mapping) and paints what it meets: wallpaper, boards, a ceiling,
 * a lamp's pool, a sofa or a wardrobe or someone standing, and in front of it all the curtains, nets, blinds or a
 * plant on the sill. So a window shows a room with depth that shifts as the camera moves, at one quad apiece.
 *
 * Per window (in the vertex colour): r = kind, g = seed, b = brightness.
 *   0 lamp-lit room behind half-drawn blinds          3 dark room, blinds down
 *   1 lit room with nets, a plant, someone standing   4 a room lit only by the television
 *   2 dark room, curtains half drawn                  5 dim room, the radio's dial glowing, someone in an armchair
 */
export const ROOM = { blinds: 0, nets: 1, dark: 2, darkBlinds: 3, tv: 4, radio: 5 } as const;

export function roomsMaterial(uTime: { value: number }, win: THREE.Vector2): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uTime, uWin: { value: win } },
    vertexColors: true,
    vertexShader: /* glsl */ `
varying vec3 vWorld;
varying vec3 vN;
varying vec2 vUv;
varying vec3 vRoom;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  vN = mat3(modelMatrix) * normal;
  vUv = uv;
  vRoom = color;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`,
    fragmentShader: /* glsl */ `
uniform float uTime;
uniform vec2 uWin;
varying vec3 vWorld;
varying vec3 vN;
varying vec2 vUv;
varying vec3 vRoom;

float hs(float n) { return fract(sin(n * 127.1 + 311.7) * 43758.5453); }
float box2(vec2 p, vec2 c, vec2 h) { vec2 d = abs(p - c) - h; return max(d.x, d.y); }

vec3 palette(float k) {
  if (k < 0.2) return vec3(0.62, 0.48, 0.26);
  if (k < 0.4) return vec3(0.40, 0.50, 0.36);
  if (k < 0.6) return vec3(0.60, 0.38, 0.36);
  if (k < 0.8) return vec3(0.34, 0.44, 0.52);
  return vec3(0.58, 0.54, 0.44);
}
vec3 cloth(float k) {
  if (k < 0.25) return vec3(0.55, 0.08, 0.07);
  if (k < 0.5) return vec3(0.36, 0.38, 0.12);
  if (k < 0.75) return vec3(0.62, 0.42, 0.10);
  return vec3(0.12, 0.20, 0.42);
}

void main() {
  vec3 Nw = vN / max(length(vN), 1e-4);
  vec3 T = cross(vec3(0.0, 1.0, 0.0), Nw);
  T /= max(length(T), 1e-4);
  vec3 dW = vWorld - cameraPosition;
  dW /= max(length(dW), 1e-4);
  vec3 d = vec3(dot(dW, T), dW.y, -dot(dW, Nw));
  d.z = max(d.z, 0.03);

  float kind = floor(vRoom.r + 0.5);
  float seed = vRoom.g;
  float lum = vRoom.b;
  float s1 = hs(seed * 17.0), s2 = hs(seed * 31.0 + 2.0), s3 = hs(seed * 47.0 + 5.0), s4 = hs(seed * 71.0 + 9.0);

  // The room: window centred on its front wall. Metres.
  float RW = 3.0 + s1 * 1.4;
  float RD = 3.0 + s2 * 1.6;
  float FL = 1.6;
  float CE = 1.05;
  vec2 w = uWin;
  vec3 p0 = vec3((vUv.x - 0.5) * w.x, (vUv.y - 0.5) * w.y, 0.0);

  float sx = d.x >= 0.0 ? 1.0 : -1.0;
  float sy = d.y >= 0.0 ? 1.0 : -1.0;
  float tX = (RW * 0.5 - p0.x * sx) / max(abs(d.x), 1e-4);
  float tY = ((sy > 0.0 ? CE : FL) - p0.y * sy) / max(abs(d.y), 1e-4);
  float tZ = RD / d.z;
  float t = tZ;
  int face = 0;
  if (tX < t) { t = tX; face = 1; }
  if (tY < t) { t = tY; face = 2; }
  vec3 h = p0 + d * t;

  // The lamp: a standard lamp beside the sofa, or a pendant; off in dark rooms.
  bool lit = kind < 1.5 || kind > 4.5;
  vec3 lampCol = kind > 4.5 ? vec3(1.0, 0.55, 0.22) * 0.55 : vec3(1.0, 0.72, 0.42) * (1.0 + s3 * 0.4);
  vec3 lp = vec3((s3 - 0.5) * RW * 0.6, kind > 0.5 && kind < 1.5 ? CE - 0.35 : -0.25, RD * (0.4 + 0.35 * s4));
  vec3 tvCol = vec3(0.0);
  vec3 tvPos = vec3((s1 - 0.5) * RW * 0.5, -1.05, RD * 0.7);
  if (kind > 3.5 && kind < 4.5) {
    float f = 0.55 + 0.25 * sin(uTime * 11.0 + seed * 9.0) * sin(uTime * 3.7) + 0.2 * step(0.85, fract(uTime * 0.37 + seed));
    tvCol = vec3(0.45, 0.6, 1.0) * f * 1.4;
  }

  vec3 n;
  vec3 alb;
  if (face == 0) {
    n = vec3(0.0, 0.0, -1.0);
    vec3 paper = palette(s1);
    float stripe = 0.88 + 0.12 * step(0.5, fract(h.x * (3.0 + s2 * 4.0)));
    vec2 g = fract(h.xy * 2.2) - 0.5;
    float motif = 1.0 - 0.15 * smoothstep(0.12, 0.08, length(g));
    alb = paper * (s4 < 0.5 ? stripe : motif);
    // A picture frame, or a doorway into a dark hall, on the back wall.
    float pic = box2(h.xy, vec2((s2 - 0.5) * RW * 0.5, 0.15), vec2(0.28, 0.2));
    if (pic < 0.0) alb = pic > -0.04 ? vec3(0.25, 0.16, 0.06) : vec3(0.42, 0.40, 0.30) * (0.8 + 0.2 * sin(h.x * 30.0));
    float door = box2(h.xy, vec2((0.5 - s2) * RW * 0.6, -FL + 1.0), vec2(0.42, 1.0));
    if (door < 0.0) alb = door > -0.05 ? vec3(0.3, 0.2, 0.1) : vec3(0.015);
    // Wainscot.
    if (h.y < -FL + 0.9) alb = mix(alb, vec3(0.30, 0.17, 0.08), 0.75);
  } else if (face == 1) {
    n = vec3(-sx, 0.0, 0.0);
    alb = palette(s1) * 0.85;
    if (h.y < -FL + 0.9) alb = mix(alb, vec3(0.30, 0.17, 0.08), 0.75);
  } else if (sy > 0.0) {
    n = vec3(0.0, -1.0, 0.0);
    alb = vec3(0.78, 0.74, 0.66);
  } else {
    n = vec3(0.0, 1.0, 0.0);
    float plank = floor(h.x * 6.0);
    float seam = smoothstep(0.0, 0.06, fract(h.x * 6.0)) * smoothstep(0.0, 0.02, fract(h.z * 0.8 + hs(plank) ));
    alb = vec3(0.34, 0.20, 0.10) * (0.75 + 0.35 * hs(plank + seed * 13.0)) * (0.5 + 0.5 * seam);
    // A rug.
    if (box2(h.xz, vec2(0.0, RD * 0.5), vec2(RW * 0.3, RD * 0.25)) < 0.0) alb = mix(cloth(s2), vec3(0.5, 0.4, 0.3), 0.4) * 0.8;
  }

  // Furniture and people: cut-outs standing in the room, facing the window.
  // A sofa or a sideboard against the back, an armchair or a table nearer, and someone standing.
  float zA = RD - 0.6;
  float tA = zA / d.z;
  if (tA < t) {
    vec3 q = p0 + d * tA;
    float sofa = min(box2(q.xy, vec2((s4 - 0.5) * RW * 0.4, -FL + 0.42), vec2(0.9, 0.22)), box2(q.xy, vec2((s4 - 0.5) * RW * 0.4, -FL + 0.62), vec2(0.95, 0.42)));
    float side = box2(q.xy, vec2((0.5 - s4) * RW * 0.35, -FL + 0.45), vec2(0.5, 0.45));
    bool hit = s3 < 0.5 ? sofa < 0.0 : side < 0.0;
    if (hit) { t = tA; h = q; n = vec3(0.0, 0.0, -1.0); alb = s3 < 0.5 ? cloth(s1) * 0.7 : vec3(0.22, 0.12, 0.06); }
    // The radio on the sideboard, its dial glowing.
    if (kind > 4.5 && box2(q.xy, vec2((0.5 - s4) * RW * 0.35, -FL + 1.05), vec2(0.18, 0.13)) < 0.0) { t = tA; h = q; n = vec3(0.0, 0.0, -1.0); alb = vec3(0.30, 0.16, 0.06); }
  }
  // The television: a cabinet with a glowing screen.
  if (kind > 3.5 && kind < 4.5) {
    float tT = tvPos.z / d.z;
    vec3 q = p0 + d * tT;
    if (tT < t && box2(q.xy, tvPos.xy, vec2(0.32, 0.3)) < 0.0) {
      t = tT; h = q; n = vec3(0.0, 0.0, -1.0); alb = vec3(0.12, 0.07, 0.03);
      if (box2(q.xy, tvPos.xy + vec2(-0.05, 0.05), vec2(0.18, 0.15)) < 0.0) alb = vec3(4.0) * tvCol;
    }
  }
  // Someone: standing at the nets, or sitting in the armchair by the radio.
  bool person = (kind > 0.5 && kind < 1.5) || kind > 4.5 || (kind < 0.5 && s2 > 0.6);
  float zP = kind > 4.5 ? RD * 0.45 : 1.1 + s4 * 0.8;
  float tP = zP / d.z;
  if (person && tP < t) {
    vec3 q = p0 + d * tP;
    float sway = sin(uTime * 0.31 + seed * 20.0) * 0.12;
    vec2 c = vec2((s1 - 0.5) * 1.2 + sway, kind > 4.5 ? -FL + 1.05 : -FL + 1.55);
    float head = length((q.xy - c - vec2(0.0, 0.18)) * vec2(1.0, 0.85)) - 0.12;
    float body = box2(q.xy, c - vec2(0.0, 0.45), vec2(0.22, 0.42));
    float chair = kind > 4.5 ? box2(q.xy, vec2(c.x, -FL + 0.55), vec2(0.45, 0.55)) : 1.0;
    if (min(min(head, body), chair) < 0.0) {
      t = tP; h = q; n = vec3(0.0, 0.0, -1.0);
      alb = chair < 0.0 && min(head, body) > 0.0 ? cloth(s2) * 0.6 : (head < 0.0 ? vec3(0.85, 0.80, 0.70) : vec3(0.10, 0.08, 0.07));
    }
  }

  // Light: the lamp (falling off, a little wrap), the television, the faint street glow through the window.
  vec3 L = lp - h;
  float l2 = max(dot(L, L), 1e-3);
  vec3 Ln = L * inversesqrt(l2);
  vec3 irr = vec3(0.0);
  if (lit) irr += lampCol * (0.12 + 0.88 * max(dot(n, Ln), 0.0)) / (0.6 + l2 * 0.45) * 1.6;
  if (kind > 3.5 && kind < 4.5) {
    vec3 Lt = tvPos - h;
    float lt2 = max(dot(Lt, Lt), 1e-3);
    irr += tvCol * (0.15 + 0.85 * max(dot(n, Lt * inversesqrt(lt2)), 0.0)) / (0.4 + lt2 * 0.6);
  }
  irr += vec3(0.035, 0.032, 0.04) * exp(-h.z * 0.5);
  vec3 col = alb * irr;
  // The lampshade itself.
  if (lit) {
    vec3 toL = lp - p0;
    float tl = toL.z / d.z;
    vec3 q = p0 + d * tl;
    float shade = box2(q.xy, lp.xy + vec2(0.0, 0.08), vec2(0.17 - (q.y - lp.y) * 0.25, 0.12));
    if (tl < t && shade < 0.0) col = lampCol * 2.4 * (0.7 + 0.3 * smoothstep(-0.1, 0.0, shade));
  }
  // The radio's dial.
  if (kind > 4.5) {
    float tR = zA / d.z;
    vec3 q = p0 + d * tR;
    if (tR <= t + 1e-3) col += vec3(3.0, 1.6, 0.4) * smoothstep(0.03, 0.0, box2(q.xy, vec2((0.5 - s4) * RW * 0.35, -FL + 1.08), vec2(0.1, 0.035)));
  }

  // At the window: nets, blinds, curtains, a plant on the sill. Lit from behind by the room.
  vec3 back = lit ? lampCol * 0.5 : (kind > 3.5 && kind < 4.5 ? tvCol * 0.3 : vec3(0.02, 0.022, 0.03));
  vec2 u = vUv;
  if (kind < 0.5 || (kind > 2.5 && kind < 3.5)) {
    float down = kind > 2.5 ? 0.95 : 0.35 + s2 * 0.4;
    if (u.y > 1.0 - down) {
      float slat = fract(u.y * 34.0);
      float gap = smoothstep(0.62, 0.7, slat) * (1.0 - smoothstep(0.92, 1.0, slat));
      vec3 sl = vec3(0.85, 0.78, 0.62) * (back * 1.1 + 0.015);
      col = mix(sl, col, gap * (kind > 2.5 ? 0.3 : 0.75));
      // The cord, and the blind's bottom rail.
      if (abs(u.x - 0.3) < 0.006 || abs(u.x - 0.7) < 0.006) col *= 0.4;
    }
  }
  if (kind > 0.5 && kind < 1.5) {
    float net = 0.35 + 0.08 * sin(u.x * 140.0) + 0.05 * sin(u.y * 90.0 + u.x * 20.0);
    if (u.y < 0.72) col = mix(col, vec3(0.95, 0.9, 0.82) * (back * 1.2 + 0.02), net);
  }
  float cw = kind > 1.5 && kind < 2.5 ? 0.28 + s3 * 0.15 : 0.1 + s3 * 0.12;
  float edgeL = cw + sin(u.y * 3.0 + seed) * 0.02;
  float edgeR = 1.0 - cw + sin(u.y * 2.6 + seed * 3.0) * 0.02;
  if ((kind > 0.5 || s4 > 0.4) && (u.x < edgeL || u.x > edgeR)) {
    float folds = 0.7 + 0.3 * sin(u.x * 70.0 + seed * 5.0);
    col = cloth(s2) * folds * (back * 0.9 + 0.012);
  }
  // A potted geranium on the sill, now and then.
  if (s1 > 0.55 && kind < 2.5) {
    vec2 pc = vec2(0.25 + s4 * 0.5, 0.0);
    float pot = box2(u, pc + vec2(0.0, 0.06), vec2(0.08, 0.06));
    vec2 lv = u - pc - vec2(0.0, 0.17);
    float leaves = length(lv * vec2(1.0, 1.4)) - 0.11 - 0.03 * sin(lv.x * 60.0) * sin(lv.y * 52.0 + 1.0);
    if (leaves < 0.0) col = vec3(0.05, 0.09, 0.03) * (back * 2.0 + 0.01) + (fract(u.x * 37.0 + u.y * 23.0) > 0.85 ? vec3(0.5, 0.03, 0.03) * back : vec3(0.0));
    if (pot < 0.0) col = vec3(0.35, 0.14, 0.06) * (back * 0.8 + 0.01);
  }
  // Glazing bars.
  if (abs(u.x - 0.5) < 0.018 || abs(u.y - 0.5) < 0.012) col = vec3(0.012, 0.009, 0.007);
  gl_FragColor = vec4(col * lum, 1.0);
}`,
  });
}
