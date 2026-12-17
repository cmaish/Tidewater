import { THREE, Batch, M } from '../../common';

/**
 * The figurehead on the carver's trestles: a dolphin leaping out of a curl of carved surf, about 1.7 long, lying
 * along x with its head toward +x. The fore part is painted (teal back, cream belly, a dark eye); the tail end is
 * still raw wood, the chisel marks pale. The origin is under its middle, at the height of the trestle tops.
 */
export function dolphinFigurehead(material: THREE.Material): THREE.Mesh {
  const b = new Batch();
  const teal = new THREE.Color(0x1f6e74);
  const cream = new THREE.Color(0xe6dcc0);
  const raw = new THREE.Color(0xc89c68);
  const rawPale = new THREE.Color(0xe2c294);

  // the spine: from the tail stock (−x, low) arched up and over to the beak (+x), in the x–y plane
  const spine = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.72, 0.12, 0),
    new THREE.Vector3(-0.45, 0.26, 0),
    new THREE.Vector3(-0.05, 0.38, 0),
    new THREE.Vector3(0.35, 0.36, 0),
    new THREE.Vector3(0.64, 0.24, 0),
    new THREE.Vector3(0.84, 0.13, 0),
  ]);
  // radius along it: slim at the tail stock, fullest behind the flippers, the melon, the beak
  const radius = (u: number) => {
    const body = 0.025 + 0.2 * Math.sin(Math.PI * Math.min(1, Math.pow(u, 0.75)));
    const melon = u > 0.78 ? 0.05 * Math.exp(-((u - 0.83) ** 2) / 0.0015) : 0;
    const beak = u > 0.88 ? -0.045 * Math.min(1, (u - 0.88) / 0.04) : 0;
    return Math.max(0.02, body + melon + beak);
  };
  const rings = 44;
  const seg = 16;
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const c = new THREE.Color();
  for (let i = 0; i <= rings; i++) {
    const u = i / rings;
    const p = spine.getPointAt(u);
    const t = spine.getTangentAt(u);
    const n = new THREE.Vector3(-t.y, t.x, 0).normalize();
    const r = radius(u);
    for (let j = 0; j < seg; j++) {
      const a = (j / seg) * Math.PI * 2;
      // a little narrower across than up and down; the belly flatter
      const up = Math.cos(a);
      const across = Math.sin(a);
      const q = p.clone().addScaledVector(n, up * r * (up < 0 ? 0.86 : 1)).add(new THREE.Vector3(0, 0, across * r * 0.82));
      pos.push(q.x, q.y, q.z);
      // paint: the head half teal over cream, fading to raw wood behind; chisel facets on the raw part
      const painted = THREE.MathUtils.smoothstep(u, 0.3, 0.38);
      const belly = THREE.MathUtils.smoothstep(-up, -0.05, 0.35);
      c.copy(teal).lerp(cream, belly);
      const facet = (Math.sin(u * 90 + j * 1.7) * 0.5 + 0.5) * 0.35;
      const wood = raw.clone().lerp(rawPale, facet);
      c.lerp(wood, 1 - painted);
      col.push(c.r, c.g, c.b);
    }
  }
  for (let i = 0; i < rings; i++)
    for (let j = 0; j < seg; j++) {
      const a = i * seg + j;
      const bb = i * seg + ((j + 1) % seg);
      const cc = (i + 1) * seg + j;
      const d = (i + 1) * seg + ((j + 1) % seg);
      idx.push(a, cc, bb, bb, cc, d);
    }
  // caps at both ends
  for (const [i, flip] of [[0, true], [rings, false]] as const) {
    const p = spine.getPointAt(i / rings);
    const ci = pos.length / 3;
    pos.push(p.x, p.y, p.z);
    const k = col.length - 3;
    col.push(col[i === 0 ? 0 : k], col[i === 0 ? 1 : k + 1], col[i === 0 ? 2 : k + 2]);
    for (let j = 0; j < seg; j++) {
      const a = i * seg + j;
      const bb = i * seg + ((j + 1) % seg);
      if (flip) idx.push(ci, a, bb);
      else idx.push(ci, bb, a);
    }
  }
  const body = new THREE.BufferGeometry();
  body.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  body.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  body.setIndex(idx);
  body.computeVertexNormals();
  const flat = body.toNonIndexed();
  flat.deleteAttribute('color');
  // Batch tints a whole part one colour, so bring the body's own colours along by hand after merging
  const bodyColours = body.toNonIndexed().getAttribute('color') as THREE.BufferAttribute;

  // fins: a fin is a flattened, bevelled outline, extruded thin
  const fin = (pts: [number, number][], depth: number) => {
    const s = new THREE.Shape();
    s.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i += 2) s.quadraticCurveTo(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
    const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: depth * 0.4, bevelSize: depth * 0.5, bevelSegments: 1, curveSegments: 6 });
    g.translate(0, 0, -depth / 2);
    return g;
  };
  // the dorsal fin on the back, raked aft, painted with the head
  const dorsal = fin([[0, 0], [0.0, 0.1], [-0.15, 0.13], [-0.09, 0.05], [-0.16, 0]], 0.025);
  b.add(dorsal, M(0.02, 0.56, 0, 0, 0, -0.05), { color: 0x1f6e74 });
  // flippers, one each side, swept back and down
  const flipper = fin([[0, 0], [-0.05, -0.04], [-0.2, -0.12], [-0.06, -0.03], [0, -0.02]], 0.018);
  for (const s of [-1, 1]) b.add(flipper, M(0.42, 0.24, s * 0.15, s * 0.5, s * 0.4, 0), { color: 0x1f6e74 });
  // the flukes, flat across the tail
  const fluke = fin([[0, 0], [-0.08, 0.1], [-0.2, 0.17], [-0.12, 0.04], [-0.16, 0], [-0.12, -0.04], [-0.2, -0.17], [-0.08, -0.1], [0, 0]], 0.022);
  b.add(fluke, M(-0.72, 0.12, 0, 0, -Math.PI / 2, 0.45), { color: 0xc89c68 });
  // the eyes, carved sockets painted dark
  for (const s of [-1, 1]) b.add(new THREE.SphereGeometry(0.02, 8, 6).scale(1, 1, 0.5), M(0.6, 0.27, s * 0.112), { color: 0x101418 });

  // merge: the body (with its own paint) first, then the Batch parts
  const parts = b.geometry();
  const merged = new THREE.BufferGeometry();
  const n0 = flat.attributes.position.count;
  const n1 = parts.attributes.position.count;
  const P = new Float32Array((n0 + n1) * 3);
  const N = new Float32Array((n0 + n1) * 3);
  const C = new Float32Array((n0 + n1) * 3);
  P.set(flat.attributes.position.array as Float32Array, 0);
  P.set(parts.attributes.position.array as Float32Array, n0 * 3);
  N.set(flat.attributes.normal.array as Float32Array, 0);
  N.set(parts.attributes.normal.array as Float32Array, n0 * 3);
  C.set(bodyColours.array as Float32Array, 0);
  C.set(parts.attributes.color.array as Float32Array, n0 * 3);
  merged.setAttribute('position', new THREE.BufferAttribute(P, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  merged.setAttribute('color', new THREE.BufferAttribute(C, 3));
  merged.computeBoundingSphere();
  const mesh = new THREE.Mesh(merged, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}
