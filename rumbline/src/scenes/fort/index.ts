import {
  THREE,
  Gulls,
  Halos,
  Props,
  Smoke,
  Greenery,
  buildGround,
  buildPlinth,
  buildRocks,
  buildSea,
  buildShip,
  fbm2,
  lamp,
  lightScene,
  townsfolk,
  type RockSpec,
  type SceneBuild,
  type SceneContext,
  type Updatable,
} from '../../common';
import { h, headR, onPath, TOP } from './terrain';
import { buildFort, offsetPoly, POLY } from './fort';
import { buildTown } from './town';
import { buildEveningGun } from './gun';
import { buildFolk } from './folk';

/**
 * Fort Saltpetre: the evening gun on the old headland at sunset. An invented coral-stone bastion on a rocky point, a
 * crumbling east face patched with a palisade and a fig growing out of the breach; the garrison bringing down the
 * house flag while one gun's crew fires the evening gun at the sun; below, the surf on the rocks, Lantern Cove's
 * crescent of roofs and its jetty, a brig and a sloop at anchor in the roads with their first lanterns lit, and two
 * fishing canoes paddling home. All names, flags and uniforms are invented.
 */

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** Inside the bastion's outline grown by `pad` (for keeping plants and rocks off it). */
function inFort(x: number, z: number, pad = 0.4): boolean {
  const P = offsetPoly(pad);
  let inside = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const a = P[i];
    const b = P[j];
    if (a.y > z !== b.y > z && x < ((b.x - a.x) * (z - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

export async function build(ctx: SceneContext): Promise<SceneBuild> {
  const { scene, mats, shared } = ctx;
  const L = lightScene(ctx, 'sunset', { dir: V(-0.86, 0.12, 0.49), target: V(0.5, 1.5, -1.0), extent: 15 });
  const parts: Updatable[] = [{ update: (t) => L.rig.update(t) }];
  const pickables: THREE.Object3D[] = [];

  // --- Ground, sea and plinth --------------------------------------------------------------------------------------------
  const ground = buildGround({
    h,
    seaY: 0,
    grassFrom: 0.75,
    rockSlope: 0.8,
    seagrass: 0.35,
    sand: 0xe6d2a8,
    grass: 0x7a8a3e,
    soil: 0x8a6a48,
    rock: 0x8a7860,
    grassMask: (x, z) => (1 - onPath(x, z)) * (inFort(x, z, 0.5) ? 0 : 1),
  });
  scene.add(ground);
  pickables.push(ground);
  const sea = buildSea(shared, L.rig.fx, { y: 0, bed: h, surf: 1.2, swell: 1.1, chop: 1.0, shallow: [0.1, 0.42, 0.42], deep: [0.03, 0.11, 0.24], deepAt: 1.8 });
  scene.add(sea.group);
  const plinth = buildPlinth(mats, { title: 'FORT SALTPETRE', sub: 'the evening gun · Lantern Cove · an original archipelago', edge: h });
  scene.add(plinth.group);
  pickables.push(...plinth.pickables);

  // --- Rocks at the foot of the headland's cliffs, and a few out in the surf -------------------------------------------------
  const rocks: RockSpec[] = [];
  {
    let seed = 1;
    for (let k = 0; k < 64; k++) {
      const a = (k / 64) * Math.PI * 2;
      // walk out from the headland's middle to the foot of its cliff
      let r = 2;
      let x = 0;
      let z = 0;
      for (; r < 12; r += 0.1) {
        x = -3.4 + Math.cos(a) * r;
        z = -3.3 + Math.sin(a) * r;
        if (headR(x, z) > 0.97) break;
      }
      if (Math.abs(x) > 9.3 || Math.abs(z) > 9.3) continue;
      // only where the cliff meets the sea (not the beach)
      if (h(x + Math.cos(a) * 0.8, z + Math.sin(a) * 0.8) > -0.2) continue;
      const n = fbm2(k * 0.7, 3.1, 2, 7);
      const s = 0.55 + (n + 0.5) * 0.7;
      rocks.push({ x, y: h(x, z) - 0.35 * s, z, r: s * 1.15, sy: 0.55 + ((k * 0.29) % 0.35), ry: k, kind: k % 3 === 0 ? 'volcanic' : 'granite', seed: seed++ });
      if (k % 2 === 0) {
        const x2 = x + Math.cos(a) * (0.9 + n);
        const z2 = z + Math.sin(a) * (0.9 + n);
        if (Math.abs(x2) < 9.4 && Math.abs(z2) < 9.4 && k % 4 === 0) rocks.push({ x: x2, y: Math.max(h(x2, z2), -1.4) - 0.15, z: z2, r: 0.3 + (n + 0.5) * 0.45, sy: 0.6, ry: k * 2, kind: 'volcanic', seed: seed++ });
      }
    }
  }
  // boulders and ledges on the cliff faces themselves
  for (let k = 0; k < 90; k++) {
    const a = (k / 90) * Math.PI * 2 + Math.sin(k * 3.7) * 0.03;
    const band = 0.84 + ((k * 0.618) % 1) * 0.13;
    let r = 2;
    let x = 0;
    let z = 0;
    for (; r < 12; r += 0.08) {
      x = -3.4 + Math.cos(a) * r;
      z = -3.3 + Math.sin(a) * r;
      if (headR(x, z) > band) break;
    }
    if (Math.abs(x) > 9.4 || Math.abs(z) > 9.4 || inFort(x, z, 0.8) || x > 3.6) continue;
    if (h(x, z) < 0.2) continue;
    const s = 0.35 + ((k * 0.37) % 1) * 0.5;
    rocks.push({ x, y: h(x, z) - 0.3 * s, z, r: s, sy: 0.45 + ((k * 0.21) % 0.35), ry: k * 1.7, kind: k % 3 === 0 ? 'coral' : 'granite', seed: 500 + k });
  }
  // the sea paints a sheet of surf over anything just under its surface: rocks either stand clear of it or lie deep
  for (const r of rocks) {
    const top = r.y + r.r * (r.sy ?? 1);
    if (top > -0.5 && top < 0.14) {
      if (r.z > 0.5 && r.x > 1.0) r.y -= top + 0.55;
      else r.y += 0.14 - top + 0.05 * ((r.seed ?? 0) % 3);
    }
  }
  const rockMesh = buildRocks(rocks, 0);
  scene.add(rockMesh);
  pickables.push(rockMesh);

  // --- The fort ------------------------------------------------------------------------------------------------------------
  const fort = buildFort(mats, shared);
  scene.add(fort.group);
  pickables.push(...fort.pickables);
  parts.push(fort);

  const halos = new Halos(shared, 40);
  scene.add(halos.mesh);
  parts.push(halos);

  const folk = townsfolk();
  scene.add(folk.group);
  pickables.push(...folk.pickables);

  // the guns that aren't firing tonight, with their shot and stores
  const P = new Props(ctx, 9);
  fort.guns.forEach((g, i) => {
    if (i === fort.evening) return;
    P.cannon(g.p.x, g.p.y, g.p.z, { ry: g.ry, carriage: true, s: 1.12 });
    const side = V(Math.cos(g.ry), 0, -Math.sin(g.ry));
    const back = V(-Math.sin(g.ry), 0, -Math.cos(g.ry));
    const sp = g.p.clone().addScaledVector(side, 0.85).addScaledVector(back, 0.2);
    P.shot(sp.x, TOP, sp.z, { levels: 3 });
  });
  {
    const e = fort.guns[fort.evening];
    const side = V(Math.cos(e.ry), 0, -Math.sin(e.ry));
    const back = V(-Math.sin(e.ry), 0, -Math.cos(e.ry));
    const k = e.p.clone().addScaledVector(side, -1.35).addScaledVector(back, 1.3);
    P.keg(k.x, TOP, k.z, { ry: 0.4 });
    const k2 = e.p.clone().addScaledVector(side, 1.3).addScaledVector(back, 1.6);
    P.shot(k2.x, TOP, k2.z, { levels: 2 });
    // stores against the magazine
    const my = fort.magazineYaw;
    const along = V(Math.cos(my), 0, -Math.sin(my));
    const out = V(Math.sin(my), 0, Math.cos(my));
    const wall = fort.magazineDoor.clone().addScaledVector(out, -0.6);
    const at = (u: number, o: number) => wall.clone().addScaledVector(along, u).addScaledVector(out, o);
    let q = at(0.95, 0.3);
    P.barrel(q.x, TOP, q.z, { ry: 0.3 });
    q = at(1.32, 0.26);
    P.keg(q.x, TOP, q.z, { ry: 1.0 });
    q = at(0.62, 0.55);
    P.bucket(q.x, TOP, q.z);
  }
  // the palisade's spare timbers by the breach, and a gabion of stones waiting to be laid
  {
    const b = fort.breach.a.clone().lerp(fort.breach.b, 0.5);
    P.plank(b.x - 1.4, TOP + 0.04, b.y - 0.6, { len: 1.6, ry: 0.4 });
    P.plank(b.x - 1.35, TOP + 0.09, b.y - 0.45, { len: 1.4, ry: 0.5 });
  }

  // --- The evening gun ------------------------------------------------------------------------------------------------------
  const gun = buildEveningGun({ mats, shared, rig: L.rig, halos, folk, at: fort.guns[fort.evening] });
  scene.add(gun.group);
  pickables.push(...gun.pickables);
  parts.push(gun);

  // --- Lantern Cove --------------------------------------------------------------------------------------------------------
  const town = buildTown(mats);
  scene.add(town.group);
  pickables.push(...town.pickables);
  {
    const { a, b, y } = town.jetty;
    const dir = b.clone().sub(a).normalize();
    const side = V(dir.z, 0, -dir.x);
    const q = (u: number, s: number) => a.clone().lerp(b, u).addScaledVector(side, s);
    let p = q(0.25, 0.22);
    P.barrel(p.x, y + 0.03, p.z, { ry: 0.2 });
    p = q(0.3, 0.25);
    P.crate(p.x, y + 0.03, p.z, { ry: 0.5, w: 0.45, h: 0.4, d: 0.4 });
    p = q(0.82, -0.15);
    P.coil(p.x, y + 0.03, p.z, { r: 0.18 });
    p = q(0.9, 0.22);
    P.bucket(p.x, y + 0.03, p.z);
    P.lantern(town.jettyLamp.x, town.jettyLamp.y, town.jettyLamp.z, { lit: true, hang: true, intensity: 2.2 });
    // nets drying on poles by the slipway, and a pile of them
    const sx = town.slipway.x;
    const n0 = V(sx - 1.3, h(sx - 1.3, -6.0), -6.0);
    const n1 = V(sx - 2.6, h(sx - 2.6, -5.6), -5.6);
    P.spar(n0.x, n0.y, n0.z, { len: 1.6, r: 0.035, rz: Math.PI / 2 });
    P.spar(n1.x, n1.y, n1.z, { len: 1.6, r: 0.035, rz: Math.PI / 2 });
    P.hangNet(n0.clone().setY(n0.y + 1.5), n1.clone().setY(n1.y + 1.5), 1.1, 0.25);
    P.netPile(sx + 1.25, h(sx + 1.25, -5.85), -5.85, { ry: 0.6 });
    P.oar(sx - 0.9, h(sx - 0.9, -6.7) + 0.05, -6.7, { ry: 1.2, pitch: 0.05 });
    P.barrel(8.15, h(8.15, -5.75), -5.75);
    // a lit lantern at a door
    const d = town.doors[2];
    P.lantern(d.p.x + 0.5, d.p.y + 1.25, d.p.z - 0.4, { lit: true, hang: true, intensity: 1.6 });
  }
  scene.add(P.build());
  pickables.push(...P.pickables);
  P.light(L.rig, halos, { shadows: 0 });

  // the fort's lanterns, the cove's lit windows
  for (const p of fort.lamps) lamp(L.rig, p, { intensity: 1.8, halos, halo: 0.7, haloStrength: 0.28, distance: 7 });
  for (const p of town.windows.slice(0, 4)) lamp(L.rig, p, { intensity: 1.4, halos, halo: 0.6, haloStrength: 0.2, distance: 5 });

  // --- Ships at anchor in the roads -----------------------------------------------------------------------------------------
  const brig = buildShip(ctx, { kind: 'brig', name: "GULL'S PROMISE", hull: 0x2a3438, stripe: 0xd8c890, trim: 0xb88a3a, sails: 'furled', flag: 'house', ensign: null, pennant: true, lit: true, guns: false, seed: 21 });
  brig.group.scale.setScalar(0.5);
  brig.group.position.set(5.8, 0, 6.8);
  brig.group.rotation.y = -2.67;
  scene.add(brig.group);
  const sloop = buildShip(ctx, { kind: 'sloop', name: 'TIDY ANNIE', hull: 0x6a2a22, stripe: 0xe8dcc0, trim: 0x2e5a5e, sails: 'furled', flag: 'house', pennant: true, lit: true, seed: 22 });
  sloop.group.scale.setScalar(0.6);
  sloop.group.position.set(7.0, 0, 2.2);
  sloop.group.rotation.y = -2.5;
  scene.add(sloop.group);
  for (const s of [brig, sloop]) {
    s.group.updateMatrixWorld(true);
    s.light(L.rig, halos, { intensity: 0.45 });
    pickables.push(...s.pickables);
    parts.push(s);
  }

  // --- People ---------------------------------------------------------------------------------------------------------------
  const people = buildFolk(ctx, folk, fort, town, scene);
  for (const c of people.canoes) pickables.push(...c.pickables);
  parts.push(people, folk);

  // --- Plants: palms round the cove, scrub and grass on the headland, a fig in the breach, weeds in the joints -------------------
  const green = new Greenery(shared, [0.9, 0.2]);
  {
    const palms: [number, number, number, [number, number]][] = [
      [4.6, -6.0, 5.2, [0.5, 0.6]],
      [6.4, -7.4, 6.0, [-0.3, 0.8]],
      [8.1, -6.0, 4.8, [0.7, 0.5]],
      [9.6, -8.2, 5.6, [-0.4, -0.3]],
      [3.4, -8.8, 4.4, [0.3, 0.2]],
      [5.9, -9.5, 5.0, [0.2, 0.4]],
    ];
    palms.forEach(([x, z, ht, lean], i) => green.palm(x, h(x, z) - 0.05, z, { height: ht, lean, seed: 40 + i, coconuts: i % 2 === 0, dead: i === 3 ? 3 : 1 }));
    // scrub and sea grape on the headland outside the walls
    const bush = (x: number, z: number, s: number, kind: number) => {
      if (inFort(x, z, 0.5) || h(x, z) < 0.4) return;
      if (kind === 0) green.seaGrape(x, h(x, z), z, { size: s, seed: Math.round(x * 13 + z * 7) });
      else green.shrub(x, h(x, z), z, { size: s, seed: Math.round(x * 11 + z * 5), flowers: kind === 2 ? 0xf0c040 : undefined });
    };
    for (let i = 0; i < 70; i++) {
      const x = -9.5 + ((i * 7.31) % 13);
      const z = -9.5 + ((i * 4.77) % 13);
      bush(x + fbm2(i, 1, 2, 3) * 1.5, z + fbm2(1, i, 2, 4) * 1.5, 0.6 + ((i * 0.37) % 0.7), i % 3);
    }
    green.grassField({ x0: -10, x1: 10, z0: -10, z1: 4 }, 520, h, (x, z) => (inFort(x, z, 0.4) || onPath(x, z) > 0.3 || h(x, z) < 0.6 ? 0 : 1));
    // the fig in the breach, grass and weeds along the broken top, and a creeper down the scarp
    const ft = fort.breachTree;
    green.seaGrape(ft.x, ft.y, ft.z, { size: 1.15, seed: 77 });
    const a = fort.breach.a;
    const b = fort.breach.b;
    for (let k = 0; k < 9; k++) {
      const p = a.clone().lerp(b, k / 8);
      green.grassClump(p.x + Math.sin(k) * 0.2, TOP - 0.2 - Math.abs(Math.sin(k * 1.7)) * 0.4, p.y + Math.cos(k) * 0.2, { size: 0.6 + (k % 3) * 0.2, seed: 90 + k });
    }
    // weeds on the parapet top here and there
    for (const [i, t] of [[1, 0.2], [2, 0.5], [3, 0.75], [4, 0.1], [4, 0.85]] as [number, number][]) {
      const p = POLY[i].clone().lerp(POLY[(i + 1) % POLY.length], t);
      green.grassClump(p.x, TOP + 0.98, p.y, { size: 0.35, seed: 120 + i });
    }
    const vb = fort.breach.b.clone();
    green.vine([V(vb.x + 0.2, TOP + 0.3, vb.y + 0.1), V(vb.x + 0.5, TOP - 0.8, vb.y + 0.4), V(vb.x + 0.65, 1.8, vb.y + 0.9)], { flowers: 0xe86a8a, seed: 5 });
  }
  const greenery = green.build();
  scene.add(greenery);
  pickables.push(...green.pickables);

  // --- Smoke: the cove's cooking fires; spray where the swell breaks on the rocks -----------------------------------------------
  const smoke = new Smoke(shared, L.rig.fx, 50, V(0.28, 0, 0.05));
  for (const c of town.chimneys) smoke.add({ at: c, rate: 1.6, size: 0.18, life: 7, alpha: 0.35, color: [0.82, 0.84, 0.9], rise: 0.25, grow: 3.6 });
  const sprayAt = rocks.filter((r, i) => r.r > 0.7 && i % 3 === 0 && r.z > 2.5 && r.y < 0.3).slice(0, 4);
  sprayAt.forEach((r, i) => {
    const p = V(r.x, 0.2, r.z);
    smoke.add({ at: () => (Math.sin(shared.uTime.value * 0.55 + i * 2.1) > 0.95 ? p : undefined), rate: 10, size: 0.2, life: 1.8, alpha: 0.45, color: [1.1, 1.1, 1.1], rise: 0.6, grow: 2.2 });
  });
  scene.add(smoke.mesh);
  parts.push(smoke);

  // --- Gulls round the headland, and a few on the parapet ---------------------------------------------------------------------
  const gulls = new Gulls(7, { center: V(2, 0, 0), radius: 7, height: 8, seed: 31 });
  gulls.perch(V(POLY[1].x - 0.6, TOP + 1.0, POLY[1].y + 0.2), 2.2);
  gulls.perch(V(POLY[2].x - 1.0, TOP + 1.0, POLY[2].y + 0.6), 0.4);
  gulls.perch(town.jetty.b.clone().setY(town.jetty.y + 0.36).add(V(0.2, 0, 0)), 1.0);
  scene.add(gulls.build());
  parts.push(gulls);

  return {
    parts,
    pickables,
    view: { target: V(0.2, 3.4, -2.8), azimuth: 0.32, polar: 0.98, distance: 43, minDistance: 8 },
    look: { ...L.look, exposure: (L.look.exposure ?? 0.95) * 1.12 },
    reflectionY: sea.y,
    hideInReflection: [sea.surface],
  };
}
