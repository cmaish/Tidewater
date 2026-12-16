import { THREE, Batch, PAPEL_COLORS, catenary, papelPicadoTexture, rng, tubeAlong, type SharedUniforms } from '../../common';

/**
 * Small papel picado for the graves: the same cut-paper flags as the town's, at a size for strings hung
 * between canes a person's height off the ground, swaying in the night air.
 */
export function smallPapel(strings: [THREE.Vector3, THREE.Vector3, number][], shared: SharedUniforms, wire: Batch, fw = 0.17, fh = 0.21): THREE.Mesh {
  const r = rng(808);
  const P: number[] = [];
  const N: number[] = [];
  const UV: number[] = [];
  const C: number[] = [];
  const SW: number[] = [];
  const PH: number[] = [];
  const idx: number[] = [];
  let flag = Math.floor(r() * 8);
  for (const [a, b, sag] of strings) {
    wire.add(tubeAlong(catenary(a, b, sag, 30), 0.004, 3));
    const n = Math.floor(a.distanceTo(b) / (fw * 1.25));
    const dir = b.clone().sub(a).setY(0).normalize();
    const nrm = new THREE.Vector3(-dir.z, 0, dir.x);
    for (let i = 1; i < n; i++) {
      const t = i / n;
      const p = a.clone().lerp(b, t);
      p.y -= sag * 4 * t * (1 - t);
      const design = Math.floor(r() * 4);
      const col = new THREE.Color(PAPEL_COLORS[flag++ % PAPEL_COLORS.length]);
      const phase = r() * 6.28;
      const base = P.length / 3;
      for (const [cx, cy] of [
        [0, 0],
        [1, 0],
        [0, 1],
        [1, 1],
      ]) {
        const q = p.clone().addScaledVector(dir, (cx - 0.5) * fw);
        q.y -= cy * fh;
        P.push(q.x, q.y, q.z);
        N.push(nrm.x, nrm.y, nrm.z);
        UV.push((design + cx) / 4, 1 - cy);
        C.push(col.r, col.g, col.b);
        SW.push(cy);
        PH.push(phase);
      }
      idx.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  g.setAttribute('aSway', new THREE.Float32BufferAttribute(SW, 1));
  g.setAttribute('aPhase', new THREE.Float32BufferAttribute(PH, 1));
  g.setIndex(idx);
  const m = new THREE.MeshStandardMaterial({ map: papelPicadoTexture(), vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.75 });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = shared.uTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nattribute float aSway;\nattribute float aPhase;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float gust = 0.5 + 0.5 * sin(uTime * 0.27 + position.x * 0.3);
        float sw = aSway * aSway;
        transformed += objectNormal * sin(uTime * 2.1 + aPhase) * 0.035 * sw * gust;`,
      );
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * 0.05;');
  };
  m.customProgramCacheKey = () => 'velacion-papel';
  const mesh = new THREE.Mesh(g, m);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return mesh;
}
