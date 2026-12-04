import * as THREE from 'three';
import albedoUrl from '../assets/textures/albedo.webp';
import reliefUrl from '../assets/textures/relief.webp';

/** Layers of the material texture arrays (see scripts/textures.py, which paints them). */
export const TEX = { ashlar: 0, plaster: 1, flags: 2, setts: 3, planks: 4, pantiles: 5, grass: 6, soil: 7, gravel: 8, slates: 9 } as const;
const COUNT = 10;
const TILE = 256;
const GRID = 4;

/** A 1×1 stand-in per layer until the images arrive: neutral colour, flat relief. */
export function placeholderArray(r: number, g: number, b: number): THREE.DataArrayTexture {
  const data = new Uint8Array(4 * COUNT);
  for (let i = 0; i < COUNT; i++) data.set([r, g, b, 255], i * 4);
  const t = new THREE.DataArrayTexture(data, 1, 1, COUNT);
  t.needsUpdate = true;
  return t;
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`could not load ${url}`));
    img.src = url;
  });
}

/** Cut a 4×3 atlas into the layers of an array texture (repeat-wrapped, mipmapped). */
function toArray(img: HTMLImageElement, srgb: boolean): THREE.DataArrayTexture {
  const canvas = document.createElement('canvas');
  canvas.width = img.width;
  canvas.height = img.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0);
  const src = ctx.getImageData(0, 0, img.width, img.height).data;
  const out = new Uint8Array(TILE * TILE * 4 * COUNT);
  for (let k = 0; k < COUNT; k++) {
    const tx = k % GRID;
    const ty = Math.floor(k / GRID);
    for (let row = 0; row < TILE; row++) {
      const from = ((ty * TILE + row) * img.width + tx * TILE) * 4;
      out.set(src.subarray(from, from + TILE * 4), (k * TILE * TILE + row * TILE) * 4);
    }
  }
  const t = new THREE.DataArrayTexture(out, TILE, TILE, COUNT);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

/** Load the painted material maps into the shared uniforms. The world draws with flat stand-ins until then. */
export async function loadMaterialTextures(u: { tAlbedo: { value: THREE.Texture }; tRelief: { value: THREE.Texture } }): Promise<void> {
  const [a, r] = await Promise.all([loadImage(albedoUrl), loadImage(reliefUrl)]);
  u.tAlbedo.value = toArray(a, true);
  u.tRelief.value = toArray(r, false);
}
