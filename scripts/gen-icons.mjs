// Generates the PWA icons from a hand-written SVG, using the preinstalled Playwright Chromium.
// Run: npm run icons   (outputs are committed, so the build does not depend on this)
import { createRequire } from 'node:module';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Playwright is resolved via require so a globally installed copy (NODE_PATH) also works.
const { chromium } = createRequire(import.meta.url)('playwright');

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = resolve(root, 'public/icons');
mkdirSync(out, { recursive: true });

/** The icon artwork: a tiny diorama block, half flooded, with a blue-shuttered house and a sluice wheel. */
function iconSvg({ size, maskable }) {
  // Maskable icons must keep content inside the central 80% circle.
  const s = maskable ? 0.72 : 0.9;
  const t = (1 - s) / 2;
  return `
<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 100 100">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#f6ead6"/><stop offset="1" stop-color="#e7cfae"/>
    </linearGradient>
    <linearGradient id="sea" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#8fd0c3" stop-opacity=".95"/><stop offset="1" stop-color="#2f6b7e" stop-opacity=".95"/>
    </linearGradient>
    <linearGradient id="seaR" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#78b9b0" stop-opacity=".95"/><stop offset="1" stop-color="#244f62" stop-opacity=".95"/>
    </linearGradient>
    <linearGradient id="top" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#a6dccf"/><stop offset="1" stop-color="#6fb2ad"/>
    </linearGradient>
  </defs>
  <rect width="100" height="100" ${maskable ? '' : 'rx="22"'} fill="url(#bg)"/>
  <g transform="translate(${t * 100} ${t * 100 + (maskable ? 2 : 3)}) scale(${s})">
    <!-- block sides: earth strata -->
    <path d="M10 46 L50 66 L50 90 L10 70 Z" fill="#9a7656"/>
    <path d="M10 62 L50 82 L50 90 L10 70 Z" fill="#7b5c44"/>
    <path d="M90 46 L50 66 L50 90 L90 70 Z" fill="#83634a"/>
    <path d="M90 62 L50 82 L50 90 L90 70 Z" fill="#664c39"/>
    <!-- water in cross-section -->
    <path d="M10 46 L50 66 L50 77 L10 57 Z" fill="url(#sea)"/>
    <path d="M90 46 L50 66 L50 77 L90 57 Z" fill="url(#seaR)"/>
    <!-- top: water surface -->
    <path d="M50 26 L90 46 L50 66 L10 46 Z" fill="url(#top)"/>
    <path d="M24 46 L32 42 M58 58 L66 54 M44 36 L50 33" stroke="#e9fbf5" stroke-width="1.6" stroke-linecap="round" opacity=".85"/>
    <!-- house -->
    <path d="M38 40 L50 46 L50 58 L38 52 Z" fill="#f5ecdc"/>
    <path d="M50 46 L60 41 L60 53 L50 58 Z" fill="#dccbad"/>
    <path d="M36.5 40.8 L45 29 L52 45.6 L50 46 Z" fill="#cf6b4c"/>
    <path d="M45 29 L54 24.5 L61.5 41 L52 45.6 Z" fill="#a9523b"/>
    <path d="M41 45.5 L44.5 47.3 L44.5 51.3 L41 49.5 Z" fill="#3f6f99"/>
    <path d="M45.3 47.7 L47.4 48.8 L47.4 52.8 L45.3 51.7 Z" fill="#5d93bf"/>
    <path d="M54 48 L57 46.5 L57 50.5 L54 52 Z" fill="#3f6f99"/>
    <!-- water line on the house -->
    <path d="M38 51 L50 57 L60 52" stroke="#bfe8de" stroke-width="1.2" fill="none" opacity=".9"/>
    <!-- sluice wheel -->
    <g transform="translate(72 44)">
      <rect x="-1.2" y="0" width="2.4" height="12" fill="#5b4a3d"/>
      <circle r="6" fill="none" stroke="#d9963b" stroke-width="2"/>
      <path d="M-6 0 H6 M0 -6 V6 M-4.2 -4.2 L4.2 4.2 M-4.2 4.2 L4.2 -4.2" stroke="#d9963b" stroke-width="1.2"/>
      <circle r="1.6" fill="#8b5a24"/>
    </g>
  </g>
</svg>`;
}

const targets = [
  { file: 'icon-192.png', size: 192, maskable: false },
  { file: 'icon-512.png', size: 512, maskable: false },
  { file: 'icon-maskable-512.png', size: 512, maskable: true },
  { file: 'apple-touch-icon.png', size: 180, maskable: true }, // iOS rounds corners itself; full-bleed background
];

const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 1 });
for (const tgt of targets) {
  await page.setViewportSize({ width: tgt.size, height: tgt.size });
  await page.setContent(`<html><body style="margin:0;background:transparent">${iconSvg(tgt)}</body></html>`);
  const buf = await page.locator('svg').screenshot({ omitBackground: true });
  writeFileSync(resolve(out, tgt.file), buf);
  console.log('wrote', tgt.file);
}
writeFileSync(resolve(root, 'public/favicon.svg'), iconSvg({ size: 64, maskable: false }).trim() + '\n');
console.log('wrote favicon.svg');
await browser.close();
