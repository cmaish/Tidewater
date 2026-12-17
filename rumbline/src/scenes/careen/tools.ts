import { THREE } from '../../common';

/**
 * The careening crew's hand tools, made to be placed in the world each frame (not hung on a bone): each pole tool
 * has its working end at the origin and its pole up +y, its length set to reach the hands (aim it with aimAlong).
 */

const WOOD = new THREE.MeshStandardMaterial({ color: 0x8a6a44, roughness: 0.72 });
const IRON = new THREE.MeshStandardMaterial({ color: 0x3c3a38, roughness: 0.42, metalness: 0.65 });
const TAR = new THREE.MeshStandardMaterial({ color: 0x100c0a, roughness: 0.3 });
const BRASS = new THREE.MeshStandardMaterial({ color: 0xb8903e, roughness: 0.28, metalness: 0.9 });
const LEATHER = new THREE.MeshStandardMaterial({ color: 0x3a2416, roughness: 0.8 });

function shadowed<T extends THREE.Object3D>(o: T): T {
  o.traverse((c) => {
    if ((c as THREE.Mesh).isMesh) c.castShadow = c.receiveShadow = true;
  });
  return o;
}

export interface PoleTool {
  group: THREE.Group;
  /** Stretch the pole to this length (the working end stays at the origin). */
  setLength(len: number): void;
}

function pole(g: THREE.Group, r: number, from: number): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.9, r, 1, 7).translate(0, 0.5, 0), WOOD);
  m.position.y = from;
  g.add(m);
  return m;
}

/** A long-handled scraper: a broad iron blade in a socket on an ash pole. */
export function scraper(): PoleTool {
  const g = new THREE.Group();
  const p = pole(g, 0.018, 0.1);
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, 0.012).translate(0, 0.04, 0), IRON);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.024, 0.09, 6).translate(0, 0.07, 0), IRON);
  neck.position.y = 0.0;
  g.add(blade, neck);
  return { group: shadowed(g), setLength: (l) => p.scale.setY(Math.max(0.05, l - 0.1)) };
}

/** A tar brush: a stubby head of bristles thick with tar on a pole. */
export function tarBrush(): PoleTool {
  const g = new THREE.Group();
  const p = pole(g, 0.016, 0.16);
  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.042, 0.13, 8).translate(0, 0.065, 0), TAR);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.045, 0.05, 8).translate(0, 0.15, 0), LEATHER);
  g.add(head, band);
  return { group: shadowed(g), setLength: (l) => p.scale.setY(Math.max(0.05, l - 0.16)) };
}

/** The cook's ladle: a tin bowl on a long handle. */
export function ladle(): PoleTool {
  const g = new THREE.Group();
  const p = pole(g, 0.011, 0.05);
  const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), IRON);
  bowl.material = IRON;
  bowl.position.y = 0.04;
  g.add(bowl);
  return { group: shadowed(g), setLength: (l) => p.scale.setY(Math.max(0.05, l - 0.05)) };
}

/** A brass spyglass, drawn out: its eyepiece at the origin, the objective 0.52 along +z. */
export function spyglass(): THREE.Group {
  const g = new THREE.Group();
  const tube = (r0: number, r1: number, z0: number, len: number, m: THREE.Material) => {
    const t = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, len, 12).rotateX(Math.PI / 2).translate(0, 0, z0 + len / 2), m);
    g.add(t);
  };
  tube(0.013, 0.015, 0, 0.05, BRASS);
  tube(0.018, 0.018, 0.05, 0.13, BRASS);
  tube(0.023, 0.023, 0.17, 0.14, BRASS);
  tube(0.029, 0.029, 0.3, 0.16, LEATHER);
  tube(0.032, 0.034, 0.45, 0.07, BRASS);
  return shadowed(g);
}

/** A sailmaker's work: part of a sail drawn up from the heap across a sitter's knees (a ruled surface, a → b). */
export function sailDrape(a0: THREE.Vector3, a1: THREE.Vector3, b0: THREE.Vector3, b1: THREE.Vector3, map?: THREE.Texture): THREE.Mesh {
  const n = 8;
  const g = new THREE.PlaneGeometry(1, 1, n, n);
  const p = g.attributes.position as THREE.BufferAttribute;
  const q = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) + 0.5;
    const v = p.getY(i) + 0.5;
    const a = a0.clone().lerp(a1, u);
    const b = b0.clone().lerp(b1, u);
    q.copy(a).lerp(b, v);
    // sag between the heap and the lap, and a fold or two
    q.y -= 0.12 * Math.sin(Math.PI * v) + 0.015 * Math.sin(u * 19 + v * 3);
    p.setXYZ(i, q.x, q.y, q.z);
  }
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0xeee4cc, map, roughness: 0.92, side: THREE.DoubleSide }));
  return shadowed(m);
}
