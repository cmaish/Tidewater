import { THREE, Batch, Halos, M, rng, rod, type SharedUniforms, type Updatable } from '../../common';

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const sstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * A grey heron stalking the shallows: slow high steps along the edge of the channel, a long still wait with its
 * neck drawn back, a strike, and back the other way. Built from a few merged pieces: body, neck and head, two legs.
 */
export function heron(a: THREE.Vector3, b: THREE.Vector3, ground: (x: number, z: number) => number): { group: THREE.Group; update: (t: number) => void } {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
  const slate = 0x6e7a88;
  const pale = 0xa8b0b8;
  // body: a tilted egg, the folded wings darker along its sides, a drooping tail
  const body = new Batch();
  body.add(new THREE.SphereGeometry(1, 14, 10), M(0, 0.62, -0.02, 0, -0.32, 0, 0.12, 0.13, 0.27), {
    color: slate,
    shade: (_p, n, c) => {
      if (Math.abs(n.x) > 0.55) c.multiplyScalar(0.72);
      if (n.y < -0.4) c.lerp(new THREE.Color(pale), 0.4);
    },
  });
  body.add(new THREE.ConeGeometry(0.08, 0.22, 6).rotateX(-Math.PI / 2 - 0.5), M(0, 0.52, -0.3), { color: 0x4a525c });
  const bodyMesh = body.mesh(mat, true, false);
  // neck and head (in a group pivoting at the base of the neck)
  const neck = new THREE.Group();
  neck.position.set(0, 0.7, 0.2);
  const nb = new Batch();
  const curve = new THREE.CatmullRomCurve3([v(0, -0.02, -0.02), v(0, 0.12, 0.05), v(0, 0.22, -0.02), v(0, 0.33, 0.06), v(0, 0.37, 0.12)]);
  nb.add(new THREE.TubeGeometry(curve, 14, 0.032, 6), null, { color: pale, shade: (p, n, c) => (n.z > 0.5 && p.y < 0.3 ? c.lerp(new THREE.Color(0xe8e8e4), 0.6) : c) });
  nb.add(new THREE.SphereGeometry(0.042, 10, 8).scale(0.85, 0.9, 1.35), M(0, 0.38, 0.15), { color: 0xd8dcdc });
  nb.add(new THREE.ConeGeometry(0.016, 0.16, 6).rotateX(Math.PI / 2), M(0, 0.375, 0.27), { color: 0xc8a040 });
  nb.add(new THREE.ConeGeometry(0.008, 0.14, 4).rotateX(-Math.PI / 2 - 0.35), M(0, 0.41, 0.07), { color: 0x16161a });
  nb.add(new THREE.BoxGeometry(0.087, 0.012, 0.06), M(0, 0.395, 0.15), { color: 0x16161a });
  neck.add(nb.mesh(mat, true, false));
  // legs: hinged at the hip, with a backward-bending joint halfway
  const legs = [0.045, -0.045].map((x) => {
    const hip = new THREE.Group();
    hip.position.set(x, 0.56, 0);
    const lower = new THREE.Group();
    lower.position.set(0, -0.26, 0);
    const lb = new Batch();
    lb.add(rod(v(0, 0, 0), v(0, -0.26, 0), 0.014, 0.011, 5), null, { color: 0x6a6448 });
    const upper = lb.mesh(mat, true, false);
    const tb = new Batch();
    tb.add(rod(v(0, 0, 0), v(0, -0.3, 0), 0.01, 0.009, 5), null, { color: 0x5a5440 });
    for (const a of [-0.5, 0, 0.5]) tb.add(rod(v(0, -0.3, 0), v(Math.sin(a) * 0.08, -0.3, Math.cos(a) * 0.08), 0.006, 0.004, 4), null, { color: 0x5a5440 });
    lower.add(tb.mesh(mat, true, false));
    hip.add(upper, lower);
    group.add(hip);
    return { hip, lower };
  });
  group.add(bodyMesh, neck);
  const len = a.distanceTo(b);
  const yaw = Math.atan2(b.x - a.x, b.z - a.z);
  const steps = Math.max(3, Math.round(len / 0.22));
  const stepT = 1.3;
  const walkT = steps * stepT;
  const wait = 6;
  const cycle = 2 * (walkT + wait);
  const p = v(0, 0, 0);
  return {
    group,
    update(t: number) {
      const c = ((t % cycle) + cycle) % cycle;
      const leg = c % (walkT + wait);
      const back = c >= walkT + wait;
      const walking = leg < walkT;
      // where along the line: each step moves it on while a foot is lifted
      const k = walking ? Math.floor(leg / stepT) : steps;
      const su = walking ? (leg % stepT) / stepT : 0;
      const along = Math.min(1, (k + sstep(0.15, 0.75, su)) / steps);
      const f = back ? 1 - along : along;
      p.copy(a).lerp(b, f);
      p.y = Math.max(ground(p.x, p.z), -0.18);
      group.position.copy(p);
      const turn = back ? sstep(walkT + wait - 0.1, walkT + wait + 1.2, c) : 1 - sstep(cycle - 0.1, cycle + 1.2, c + (c < 1.2 ? cycle : 0));
      group.rotation.y = yaw + Math.PI * (back ? Math.min(1, turn) : 1 - Math.min(1, turn));
      // the lifted foot: hip forward, the joint folding back
      legs.forEach((l, i) => {
        const lifting = walking && k % 2 === i ? Math.sin(Math.PI * sstep(0.05, 0.85, su)) : 0;
        l.hip.rotation.x = -0.5 * lifting + (walking ? 0.08 * Math.sin(su * Math.PI * 2 + i * Math.PI) : 0);
        l.lower.rotation.x = 1.1 * lifting;
      });
      group.position.y += walking ? 0.01 * Math.sin(su * Math.PI) : 0;
      // the neck: forward and low while it walks, drawn back while it waits, then a strike
      const w = walking ? 0 : leg - walkT;
      const strike = sstep(3.6, 3.75, w) * sstep(4.2, 3.9, w);
      neck.rotation.x = walking ? 0.25 + 0.05 * Math.sin(t * 2) : -0.1 + 0.05 * Math.sin(t * 0.9) + strike * 1.3;
      neck.position.z = 0.2 + strike * 0.12;
      bodyMesh.rotation.x = strike * 0.12;
    },
  };
}

/** Fireflies drifting low over the water among the roots, each flashing now and then. */
export function fireflies(shared: SharedUniforms, spots: { c: THREE.Vector3; r: number; n: number }[]): { mesh: THREE.Mesh; update: Updatable['update'] } {
  const total = spots.reduce((s, x) => s + x.n, 0);
  const halos = new Halos(shared, total);
  const r = rng(77);
  const flies: { c: THREE.Vector3; ax: number; az: number; ay: number; f: number[]; ph: number[]; period: number; offset: number; i: number }[] = [];
  for (const s of spots)
    for (let k = 0; k < s.n; k++) {
      const c = s.c.clone().add(v((r() - 0.5) * s.r * 2, (r() - 0.3) * 0.8, (r() - 0.5) * s.r * 2));
      const i = halos.add(c.clone(), [0.72, 1.0, 0.34], 0, 0.16 + r() * 0.08);
      flies.push({ c, ax: 0.25 + r() * 0.4, az: 0.25 + r() * 0.4, ay: 0.08 + r() * 0.15, f: [0.13 + r() * 0.2, 0.11 + r() * 0.2, 0.3 + r() * 0.4], ph: [r() * 6.3, r() * 6.3, r() * 6.3], period: 2.2 + r() * 3.5, offset: r() * 10, i });
    }
  const p = v(0, 0, 0);
  halos.mesh.name = 'fireflies';
  return {
    mesh: halos.mesh,
    update(t: number, dt: number) {
      for (const fl of flies) {
        p.set(fl.c.x + Math.sin(t * fl.f[0] + fl.ph[0]) * fl.ax, fl.c.y + Math.sin(t * fl.f[2] + fl.ph[2]) * fl.ay, fl.c.z + Math.cos(t * fl.f[1] + fl.ph[1]) * fl.az);
        const u = ((t + fl.offset) % fl.period) / fl.period;
        const flash = sstep(0.0, 0.08, u) * sstep(0.34, 0.12, u);
        halos.set(fl.i, p, 0.04 + flash * 0.75);
      }
      halos.update(t);
      void dt;
    },
  };
}
