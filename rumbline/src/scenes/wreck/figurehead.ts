import { THREE, Batch, M } from '../../common';

/**
 * The ship's namesake under her bowsprit: a carved gull, wings spread back along the cutwater, head up and beak
 * open, once gilded all over — the gold now worn through to the wood on the wingtips and the breast, and
 * streaked green with weed where the sea has had her. Built along +x (the way it looks), its back at the origin.
 */
export function gildedGull(seed = 3): THREE.Mesh {
  const b = new Batch();
  const gold = 0xc89a3a;
  const worn = 0x8a6a3c;
  const r = (() => {
    let s = seed * 9301 + 49297;
    return () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  })();
  const shade = (p: THREE.Vector3, _n: THREE.Vector3, c: THREE.Color) => {
    // worn through on the leading edges, weed toward the bottom
    const wear = Math.max(0, Math.min(1, (Math.abs(p.z) - 0.25) * 2.4)) * 0.8 + (r() < 0.12 ? 0.35 : 0);
    c.lerp(new THREE.Color(worn), Math.min(1, wear));
    if (p.y < -0.12) c.lerp(new THREE.Color(0x3a5a30), Math.min(0.6, (-0.12 - p.y) * 3));
  };
  // body: a tapered spindle along +x, breast forward
  b.add(new THREE.SphereGeometry(0.16, 14, 10).scale(1.9, 0.85, 0.8), M(0.1, 0, 0), { color: gold, shade });
  // neck and head, raised
  b.add(new THREE.SphereGeometry(0.075, 12, 8).scale(1.1, 1.25, 0.95), M(0.38, 0.14, 0), { color: gold, shade });
  b.add(new THREE.SphereGeometry(0.075, 12, 9), M(0.46, 0.25, 0), { color: gold, shade });
  // beak, open: upper and lower mandibles
  b.add(new THREE.ConeGeometry(0.024, 0.13, 6).rotateZ(-Math.PI / 2), M(0.57, 0.27, 0, 0, 0, 0.12), { color: 0xd8a83a });
  b.add(new THREE.ConeGeometry(0.018, 0.1, 6).rotateZ(-Math.PI / 2), M(0.55, 0.23, 0, 0, 0, -0.25), { color: 0xd8a83a });
  // eyes, dark
  for (const s of [-1, 1]) b.add(new THREE.SphereGeometry(0.014, 6, 4), M(0.5, 0.28, s * 0.055), { color: 0x1a120a });
  // wings: two swept feathered panels each side, spread up and back along the bow
  for (const s of [-1, 1]) {
    for (let k = 0; k < 2; k++) {
      const shape = new THREE.Shape();
      const L = k === 0 ? 0.86 : 0.7;
      shape.moveTo(0, 0);
      shape.quadraticCurveTo(-L * 0.4, 0.2, -L, 0.32 + k * 0.06);
      // the trailing edge, scalloped into primaries
      for (let f = 0; f < 5; f++) {
        const u = 1 - f / 5;
        shape.lineTo(-L * u + 0.03, 0.22 - f * 0.04 + k * 0.04);
        shape.lineTo(-L * (u - 0.1), 0.27 - f * 0.05 + k * 0.04);
      }
      shape.lineTo(0, 0.02);
      const g = new THREE.ExtrudeGeometry(shape, { depth: 0.02, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.012, bevelSegments: 1, curveSegments: 6 });
      g.translate(0, 0, -0.01);
      // out from the shoulder, swept back and raised, the lower panel a little below the upper
      b.add(g, M(0.16, 0.05 - k * 0.08, s * (0.1 + k * 0.03), s * (0.95 - k * 0.15), s * -0.35, 0.22 - k * 0.14), { color: gold, shade });
    }
  }
  // tail fan
  b.add(new THREE.ConeGeometry(0.1, 0.24, 8).rotateZ(Math.PI / 2).scale(1, 0.35, 1), M(-0.22, 0.01, 0), { color: gold, shade });
  // feet tucked, holding a scroll (the old carver's flourish)
  b.add(new THREE.TorusGeometry(0.06, 0.022, 6, 12, Math.PI * 1.5).rotateY(Math.PI / 2), M(0.12, -0.14, 0), { color: worn, shade });
  const mesh = b.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.75, roughness: 0.38 }), true, true);
  mesh.name = 'figurehead';
  return mesh;
}
