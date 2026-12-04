import * as THREE from 'three';

const SIZE = 256;
const WAVES = 56;

let cached: THREE.DataTexture | null = null;

/**
 * A tileable wave-slope texture for the water surface: a sum of sine waves whose wave vectors are whole numbers
 * of cycles per tile (so the tile wraps seamlessly), with amplitude falling off with frequency like a wind-sea
 * spectrum. R and G hold the slopes d/du and d/dv (scaled to fill 0..1), B the height. Built once, in code.
 */
export function waterNormalTexture(): THREE.DataTexture {
  if (cached) return cached;
  let seed = 7;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const kx: number[] = [];
  const ky: number[] = [];
  const amp: number[] = [];
  const phase: number[] = [];
  while (kx.length < WAVES) {
    // Mostly along one wind direction, with spread; wavenumbers 2..22 cycles per tile.
    const k = 2 + Math.pow(rand(), 1.6) * 20;
    const a = (rand() - 0.5) * 2.4 + (rand() < 0.25 ? Math.PI / 2 : 0);
    const x = Math.round(Math.cos(a) * k);
    const y = Math.round(Math.sin(a) * k);
    if (x === 0 && y === 0) continue;
    const kk = Math.hypot(x, y);
    kx.push(x);
    ky.push(y);
    amp.push(Math.pow(kk, -1.75) * (0.6 + 0.8 * rand()));
    phase.push(rand() * Math.PI * 2);
  }
  const h = new Float32Array(SIZE * SIZE);
  const sx = new Float32Array(SIZE * SIZE);
  const sy = new Float32Array(SIZE * SIZE);
  // sin(a + b) = sin a cos b + cos a sin b, with a along u and b along v: one table per wave and axis.
  const su = new Float32Array(SIZE);
  const cu = new Float32Array(SIZE);
  const sv = new Float32Array(SIZE);
  const cv = new Float32Array(SIZE);
  for (let w = 0; w < WAVES; w++) {
    for (let i = 0; i < SIZE; i++) {
      const a = (2 * Math.PI * kx[w] * i) / SIZE + phase[w];
      su[i] = Math.sin(a);
      cu[i] = Math.cos(a);
      const b = (2 * Math.PI * ky[w] * i) / SIZE;
      sv[i] = Math.sin(b);
      cv[i] = Math.cos(b);
    }
    const A = amp[w];
    const dx = A * 2 * Math.PI * kx[w];
    const dy = A * 2 * Math.PI * ky[w];
    for (let y = 0; y < SIZE; y++) {
      const row = y * SIZE;
      const s2 = sv[y];
      const c2 = cv[y];
      for (let x = 0; x < SIZE; x++) {
        const s = su[x] * c2 + cu[x] * s2;
        const c = cu[x] * c2 - su[x] * s2;
        h[row + x] += A * s;
        sx[row + x] += dx * c;
        sy[row + x] += dy * c;
      }
    }
  }
  let maxS = 0;
  let maxH = 0;
  for (let i = 0; i < h.length; i++) {
    maxS = Math.max(maxS, Math.abs(sx[i]), Math.abs(sy[i]));
    maxH = Math.max(maxH, Math.abs(h[i]));
  }
  const data = new Uint8Array(SIZE * SIZE * 4);
  for (let i = 0; i < h.length; i++) {
    data[i * 4] = Math.round((sx[i] / maxS) * 127.5 + 127.5);
    data[i * 4 + 1] = Math.round((sy[i] / maxS) * 127.5 + 127.5);
    data[i * 4 + 2] = Math.round((h[i] / maxH) * 127.5 + 127.5);
    data[i * 4 + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  cached = tex;
  return tex;
}
