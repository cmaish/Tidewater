import {
  B,
  buildEnvironment,
  buildPlinth,
  buildSky,
  createRig,
  fisher,
  HAIR,
  harbourChild,
  marketWoman,
  pirateCaptain,
  pose,
  sailor,
  shipwright,
  SKIN,
  smuggler,
  soldier,
  tavernFolk,
  THREE,
  townsfolk,
  TROPIC_DAY,
  type Figure,
  type SceneBuild,
  type SceneContext,
  type Style,
} from '../../common';
import { aimAlong, keepUpright, propBarrel, propBroom, propCoil, propCrate, propOar, propRatlines, propRope, propTankard } from '../../kit/crew';

/**
 * The Muster (a workbench, reachable at #crew): every kind of islander the figure kit makes, standing in a line
 * along the back of a deck, and in front of them the common jobs of a working harbour: drinking on a crate, rowing,
 * hauling on a rope, a barrel on the shoulder, up the ratlines, a drink standing, sweeping, a child on a barrel,
 * and a soldier marching up and down.
 */

/** The first seed from `start` whose style passes the test (so the line-up shows each look it means to). */
function find(make: (seed: number) => Style, test: (s: Style) => boolean, start = 1): Style {
  for (let s = start; s < start + 5000; s++) {
    const st = make(s);
    if (test(st)) return st;
  }
  return make(start);
}

/** The line-up, left to right. */
function lineUp(): { name: string; style: Style }[] {
  return [
    { name: 'sailor, striped', style: find(sailor, (s) => s.stripe !== undefined && s.hat === 'knit' && s.legs === 'wide') },
    { name: 'sailor, kerchief', style: find(sailor, (s) => s.hat === 'bandana' && s.sash !== undefined && s.legs === 'rolled' && s.beard === 'full') },
    { name: 'sailor, waistcoat', style: find(sailor, (s) => s.waistcoat !== undefined && s.hat === 'tricorn') },
    { name: 'captain', style: find(pirateCaptain, (s) => s.hat === 'captain' && s.parrot !== undefined && s.beard === 'full' && !s.patch && !s.hook && !s.peg) },
    { name: 'captain', style: find(pirateCaptain, (s) => s.beard === 'none' && s.hat === 'tricorn' && !s.parrot) },
    {
      name: 'old hand',
      style: {
        kind: 'human',
        skin: SKIN.brown[1],
        hair: 'bald',
        hairColor: HAIR.grey,
        beard: 'braided',
        beardColor: HAIR.grey,
        patch: 'L',
        peg: 'L',
        hook: 'R',
        earring: true,
        pipe: true,
        jacket: 0x3a2a1e,
        trousers: 0x4a4436,
        shirt: 0xd8ceb6,
        stripe: 0x6e1e1a,
        waistcoat: 0x2a3446,
        sash: 0x8a1e1a,
        legs: 'trousers',
        feet: 'boots',
        hat: 'bandana',
        hatColor: 0x1e3a6a,
        band: 0xf0e8d8,
        cutlass: true,
      },
    },
    { name: 'shipwright, apron', style: find(shipwright, (s) => s.apron !== undefined && s.hat === 'none' && s.beard !== 'none') },
    { name: 'shipwright', style: find(shipwright, (s) => s.apron === undefined && s.hat === 'knit') },
    { name: 'soldier', style: soldier(3) },
    { name: 'officer', style: soldier(7, true) },
    { name: 'tavern keeper', style: find(tavernFolk, (s) => s.dress === undefined && s.hair === 'bald') },
    { name: 'serving woman', style: find(tavernFolk, (s) => s.dress !== undefined && s.hat === 'headscarf') },
    { name: 'fisher', style: find(fisher, (s) => s.dress === undefined && s.hat === 'straw') },
    { name: 'fishwife', style: find(fisher, (s) => s.dress !== undefined && s.hat === 'headscarf') },
    { name: 'market woman', style: find(marketWoman, (s) => s.shawl !== undefined) },
    { name: 'smuggler', style: find(smuggler, (s) => s.coat === 'frock' && s.hat === 'tricorn') },
    { name: 'boy', style: find(harbourChild, (s) => s.dress === undefined && s.hair === 'curly') },
    { name: 'girl', style: find(harbourChild, (s) => s.dress !== undefined && s.hat === 'headscarf') },
  ];
}

/** Weathered deck planks, one mesh with a colour per board. */
function deck(half: number): THREE.Mesh {
  const geos: THREE.BufferGeometry[] = [];
  const w = 0.2;
  let seed = 7;
  const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let x = -half; x < half - 1e-3; x += w) {
    let z = -half;
    while (z < half - 1e-3) {
      const len = Math.min(half - z, 2.4 + r() * 2.6);
      const g = new THREE.BoxGeometry(w - 0.008, 0.06, len - 0.01).translate(x + w / 2, -0.03, z + len / 2);
      const c = new THREE.Color(0x9a7a56).multiplyScalar(0.82 + r() * 0.3).offsetHSL((r() - 0.5) * 0.02, 0, 0);
      const col = new Float32Array(g.attributes.position.count * 3);
      for (let i = 0; i < col.length; i += 3) c.toArray(col, i);
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      geos.push(g.toNonIndexed());
      z += len;
    }
  }
  // merge by hand (positions, normals, colours)
  const n = geos.reduce((a, g) => a + g.attributes.position.count, 0);
  const pos = new Float32Array(n * 3);
  const nor = new Float32Array(n * 3);
  const col = new Float32Array(n * 3);
  let o = 0;
  for (const g of geos) {
    pos.set(g.attributes.position.array as Float32Array, o);
    nor.set(g.attributes.normal.array as Float32Array, o);
    col.set(g.attributes.color.array as Float32Array, o);
    o += g.attributes.position.count * 3;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const m = new THREE.Mesh(out, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }));
  m.receiveShadow = true;
  return m;
}

export async function build({ renderer, scene, mats }: SceneContext): Promise<SceneBuild> {
  const SKY = TROPIC_DAY;
  scene.environment = buildEnvironment(renderer, SKY);
  scene.environmentIntensity = 0.6;
  scene.add(buildSky(SKY));
  const sun = new THREE.DirectionalLight(0xfff1d8, 6);
  sun.position.copy(SKY.keyDir).multiplyScalar(45);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 20, far: 80 });
  sun.shadow.camera.updateProjectionMatrix();
  scene.add(sun);
  const rig = createRig(scene, { keyDir: SKY.keyDir, keyFx: new THREE.Vector3(1.6, 1.5, 1.3), ambientFx: new THREE.Vector3(0.2, 0.26, 0.34) }, sun);
  scene.add(new THREE.HemisphereLight(0x9cc8ff, 0xb89870, 0.8));

  const HALF = 8;
  const plinth = buildPlinth(mats, { half: HALF, title: 'The Muster', sub: 'every hand on deck, in a line-up', edge: () => 0 });
  scene.add(plinth.group);
  const boards = deck(HALF);
  scene.add(boards);

  const folk = townsfolk();
  scene.add(folk.group);
  const props = new THREE.Group();
  scene.add(props);
  const look: Figure[] = [];

  // --- The line-up along the back ------------------------------------------------------------------------------------
  const line = lineUp();
  line.forEach(({ style }, i) => {
    const x = -7.225 + i * 0.85;
    const f = folk.figure(style, x, 0, -1.6, (i % 3) * 0.08 - 0.08);
    look.push(f);
    folk.animate((t) => {
      f.rest();
      pose.idle(f, t, i);
    });
  });

  const Z = 2.3;
  // --- Sitting on a crate with a tankard ------------------------------------------------------------------------------
  {
    const crate = propCrate();
    crate.position.set(-6.3, 0, Z - 0.15);
    props.add(crate);
    const f = folk.figure(find(tavernFolk, (s) => s.dress === undefined && s.beard === 'full', 40), -6.3, 0.42 - pose.SEAT, Z - 0.2, 0.25);
    const mug = propTankard();
    mug.position.set(0, -0.055, 0.01);
    folk.attach(f.bones[B.handR], mug);
    folk.animate((t) => {
      f.rest();
      pose.sit(f, { lean: 0.08 });
      pose.drink(f, t, 'R', { sitting: true, every: 7 });
      const u = (t % 7) / 7;
      keepUpright(mug, -1.3 * Math.min(1, Math.max(0, (u - 0.1) / 0.1)) * Math.min(1, Math.max(0, (0.5 - u) / 0.1)), 0.25);
    });
  }

  // --- Rowing on a thwart, a pair of oars ------------------------------------------------------------------------------
  {
    const X = -4.5;
    const thwart = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.06, 0.26), new THREE.MeshStandardMaterial({ color: 0x6a4a2a, roughness: 0.7 }));
    thwart.position.set(X, 0.36, Z - 0.2);
    thwart.castShadow = thwart.receiveShadow = true;
    props.add(thwart);
    for (const s of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.36, 0.2), thwart.material);
      leg.position.set(X + s * 0.6, 0.18, Z - 0.2);
      leg.castShadow = true;
      props.add(leg);
    }
    const stretcher = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.12, 0.05), thwart.material);
    stretcher.position.set(X, 0.06, Z + 0.55);
    stretcher.rotation.x = -0.5;
    props.add(stretcher);
    const f = folk.figure(find(sailor, (s) => s.hat === 'none' && s.legs === 'wide' && s.stripe === undefined, 60), X, 0.39 - pose.SEAT, Z - 0.2, 0);
    const oars = [propOar(), propOar()];
    const locks: THREE.Vector3[] = [];
    for (const s of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.62, 8), thwart.material);
      post.position.set(X + s * 0.72, 0.31, Z - 0.05);
      post.castShadow = true;
      props.add(post);
      locks.push(new THREE.Vector3(X + s * 0.72, 0.64, Z - 0.05));
    }
    props.add(...oars);
    folk.animate((t) => {
      f.rest();
      const h = pose.row(f, t);
      const hL = f.mesh.localToWorld(h.L.clone());
      const hR = f.mesh.localToWorld(h.R.clone());
      // each oar from its handle in the hand, through its rowlock, out over the side
      aimAlong(oars[0], hR, locks[0], 'z');
      aimAlong(oars[1], hL, locks[1], 'z');
    });
  }

  // --- Two hands hauling on a rope from a block aloft ----------------------------------------------------------------------
  {
    const X = -2.7;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 2.7, 10), new THREE.MeshStandardMaterial({ color: 0x5a3a22, roughness: 0.7 }));
    post.position.set(X - 1.15, 1.35, Z);
    post.castShadow = true;
    const block = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8).scale(0.7, 1, 0.5), new THREE.MeshStandardMaterial({ color: 0x3a2414, roughness: 0.6 }));
    block.position.set(X - 1.0, 2.45, Z);
    props.add(post, block);
    const top = new THREE.Vector3(X - 0.98, 2.38, Z);
    const low = new THREE.Vector3(X + 1.05, 0.88, Z);
    props.add(propRope([new THREE.Vector3(X - 1.0, 2.62, Z), top, low, new THREE.Vector3(X + 1.25, 0.4, Z + 0.1), new THREE.Vector3(X + 1.32, 0.05, Z + 0.2)], 0.013));
    const coil = propCoil();
    coil.position.set(X + 1.35, 0, Z + 0.35);
    props.add(coil);
    const hands = [find(sailor, (s) => s.hat === 'bandana' && s.rolled === true, 80), find(sailor, (s) => s.hat === 'knit' && s.rolled === true && s.stripe === undefined, 90)];
    hands.forEach((st, i) => {
      const f = folk.figure(st, X - 0.05 + i * 0.62, 0, Z + (i ? 0.08 : -0.08), -Math.PI / 2);
      folk.animate((t) => {
        f.rest();
        f.mesh.updateMatrixWorld(true);
        const from = f.mesh.worldToLocal(top.clone());
        const to = f.mesh.worldToLocal(low.clone());
        pose.haul(f, t + i * 0.3, from, to);
      });
    });
  }

  // --- A barrel on the shoulder ------------------------------------------------------------------------------------------
  {
    const f = folk.figure(find(shipwright, (s) => s.apron === undefined && s.hat === 'none' && s.hair !== 'bald', 100), -0.9, 0, Z, 0.35);
    const barrel = propBarrel(0.17, 0.48);
    barrel.rotation.x = Math.PI / 2;
    folk.attach(f.bones[B.chest], barrel);
    folk.animate((t) => {
      f.rest();
      const c = pose.shoulderLoad(f, 'R', 0.17, t);
      barrel.position.copy(c);
    });
  }

  // --- Up the ratlines (seen side on) -------------------------------------------------------------------------------------
  {
    const X = 0.9;
    const bulwark = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.58, 1.6), new THREE.MeshStandardMaterial({ color: 0x4a3020, roughness: 0.75 }));
    bulwark.position.set(X - 0.25, 0.29, Z);
    bulwark.castShadow = bulwark.receiveShadow = true;
    props.add(bulwark);
    const net = propRatlines(0.8, 3.2, 0.33);
    net.position.set(X - 0.25, 0.7, Z);
    net.rotation.y = Math.PI / 2;
    props.add(net);
    const f = folk.figure(find(sailor, (s) => s.hat === 'none' && s.hair === 'tied' && s.legs !== 'trousers', 120), X - 0.05, 0.7 + 0.33, Z, -Math.PI / 2);
    folk.animate((t) => {
      f.rest();
      pose.climb(f, t, { gap: 0.2, rung: 0.33 });
    });
  }

  // --- A drink, standing ---------------------------------------------------------------------------------------------------
  {
    const f = folk.figure(find(smuggler, (s) => s.coat === undefined && s.hat === 'bandana', 140), 2.7, 0, Z, -0.3);
    const mug = propTankard();
    mug.position.set(0, -0.055, 0.01);
    folk.attach(f.bones[B.handR], mug);
    folk.animate((t) => {
      f.rest();
      pose.idle(f, t, 9);
      pose.drink(f, t + 3, 'R', { every: 6 });
      const u = ((t + 3) % 6) / 6;
      keepUpright(mug, -1.4 * Math.min(1, Math.max(0, (u - 0.1) / 0.08)) * Math.min(1, Math.max(0, (0.5 - u) / 0.1)), -0.3);
    });
  }

  // --- Sweeping ---------------------------------------------------------------------------------------------------------------
  {
    const f = folk.figure(find(tavernFolk, (s) => s.dress !== undefined && s.hat === 'none' && s.apron !== undefined, 160), 4.5, 0, Z, 0.2);
    const broom = propBroom(1.15);
    props.add(broom);
    folk.animate((t) => {
      f.rest();
      const b = pose.sweep(f, t);
      aimAlong(broom, f.mesh.localToWorld(b.foot.clone()), f.mesh.localToWorld(b.top.clone()), 'y');
    });
  }

  // --- A child on a barrel, swinging their legs -------------------------------------------------------------------------------
  {
    const barrel = propBarrel(0.2, 0.56);
    barrel.position.set(6.3, 0.28, Z - 0.1);
    props.add(barrel);
    const st = find(harbourChild, (s) => s.dress === undefined && s.hair === 'short', 180);
    const f = folk.figure(st, 6.3, 0.56 - pose.SEAT * 0.62, Z - 0.05, -0.2);
    folk.animate((t) => {
      f.rest();
      pose.sit(f, { knee: 1.2, lean: 0.02 });
      f.bones[B.shinL].rotation.x = 1.2 + 0.35 * Math.sin(t * 2.6);
      f.bones[B.shinR].rotation.x = 1.2 + 0.35 * Math.sin(t * 2.6 + 2.2);
      f.bones[B.armL].rotation.set(-0.25, 0, 0.12);
      f.bones[B.armR].rotation.set(-0.25, 0, -0.12);
      f.bones[B.foreL].rotation.x = -0.6;
      f.bones[B.foreR].rotation.x = -0.6;
      f.bones[B.head].rotation.y = 0.5 * Math.sin(t * 0.3);
    });
  }

  // --- A soldier marching up and down the front --------------------------------------------------------------------------------
  {
    const f = folk.figure(soldier(11), 0, 0, 4.9, Math.PI / 2);
    const span = 12;
    const speed = 1.0;
    folk.animate((t) => {
      f.rest();
      const d = (t * speed) % (2 * span);
      const out = d < span;
      f.mesh.position.x = (out ? d : 2 * span - d) - span / 2;
      f.mesh.rotation.y = out ? Math.PI / 2 : -Math.PI / 2;
      pose.walk(f, (d / 1.2) * Math.PI * 2, { stride: 0.95 });
    });
  }

  return {
    parts: [{ update: (t: number) => rig.update(t) }, { update: (t: number, dt: number) => folk.update(t, dt) }],
    pickables: [boards, ...folk.pickables, ...plinth.pickables],
    view: { target: new THREE.Vector3(0, 0.9, 0.8), azimuth: 0, polar: 1.12, distance: 17, minDistance: 1.2 },
    look: { exposure: 0.9 },
  };
}
