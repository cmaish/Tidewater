// Generates the Ánimas PWA icons from a hand-written SVG, using the preinstalled Playwright Chromium.
// Run: npm run animas:icons   (outputs are committed, so the build does not depend on this)
import { createRequire } from 'node:module';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = resolve(root, 'animas/public/icons');
mkdirSync(out, { recursive: true });

/** A night harbour in a roundel: moon, a striped lighthouse throwing its beam, a lit window, marigold petals. */
function iconSvg({ size, maskable }) {
  const s = maskable ? 0.74 : 1;
  const t = ((1 - s) / 2) * 100;
  return `
<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 100 100">
  <defs>
    <radialGradient id="sky" cx=".62" cy=".28" r=".9">
      <stop offset="0" stop-color="#23324a"/><stop offset=".55" stop-color="#0d1424"/><stop offset="1" stop-color="#05070d"/>
    </radialGradient>
    <radialGradient id="moonGlow" cx=".5" cy=".5" r=".5">
      <stop offset="0" stop-color="#f3ecd6" stop-opacity=".55"/><stop offset="1" stop-color="#f3ecd6" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="beam" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#ffe2a0" stop-opacity=".8"/><stop offset="1" stop-color="#ffe2a0" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="sea" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#16313d"/><stop offset="1" stop-color="#07131a"/>
    </linearGradient>
    <linearGradient id="tower" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#cfc6b4"/><stop offset=".45" stop-color="#f4eee0"/><stop offset="1" stop-color="#a59c8b"/>
    </linearGradient>
  </defs>
  <rect width="100" height="100" ${maskable ? '' : 'rx="22"'} fill="url(#sky)"/>
  <g transform="translate(${t} ${t}) scale(${s})">
    <circle cx="70" cy="24" r="17" fill="url(#moonGlow)"/>
    <circle cx="70" cy="24" r="8.5" fill="#eee6cf"/>
    <circle cx="67" cy="22" r="1.6" fill="#d8ceb4"/><circle cx="73" cy="27" r="1.1" fill="#d8ceb4"/>
    <g fill="#e9e3d0" opacity=".8">
      <circle cx="18" cy="16" r=".7"/><circle cx="31" cy="9" r=".5"/><circle cx="46" cy="18" r=".6"/><circle cx="88" cy="44" r=".5"/><circle cx="12" cy="34" r=".5"/>
    </g>
    <path d="M34 33 L98 18 L98 47 Z" fill="url(#beam)"/>
    <!-- lighthouse -->
    <path d="M27 76 L29.5 37 L38.5 37 L41 76 Z" fill="url(#tower)"/>
    <path d="M28.6 50 L39.4 50 L39.9 57 L28.1 57 Z" fill="#a8282f"/>
    <path d="M27.6 66 L40.4 66 L40.8 72 L27.2 72 Z" fill="#a8282f"/>
    <rect x="27" y="35" width="14" height="2.4" rx=".6" fill="#2a2a2e"/>
    <rect x="30" y="27" width="8" height="8" rx="1" fill="#ffd98a"/>
    <circle cx="34" cy="31" r="6" fill="#ffd98a" opacity=".35"/>
    <path d="M28.6 27.4 L34 21 L39.4 27.4 Z" fill="#8f2128"/>
    <rect x="32.6" y="61" width="2.8" height="4" rx="1.2" fill="#ffcf7a"/>
    <!-- sea -->
    <path d="M0 74 C12 71 22 77 34 74 S58 70 72 74 S90 77 100 73 L100 100 L0 100 Z" fill="url(#sea)"/>
    <path d="M30 79 L38 79 M31 83 L37 83 M32 87 L36 87" stroke="#ffd98a" stroke-width="1.2" stroke-linecap="round" opacity=".55"/>
    <path d="M60 80 L72 80 M64 85 L70 85" stroke="#9fb6c4" stroke-width=".9" stroke-linecap="round" opacity=".35"/>
    <!-- marigold petals drifting -->
    <g fill="#ff9a1f">
      <ellipse cx="56" cy="56" rx="2" ry="1.1" transform="rotate(-25 56 56)"/>
      <ellipse cx="64" cy="63" rx="1.6" ry=".9" transform="rotate(30 64 63)"/>
      <ellipse cx="49" cy="66" rx="1.4" ry=".8" transform="rotate(10 49 66)"/>
      <ellipse cx="79" cy="58" rx="1.3" ry=".75" transform="rotate(-50 79 58)"/>
    </g>
  </g>
</svg>`;
}

const browser = await chromium.launch();
const page = await browser.newPage();
async function render(file, size, maskable) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<html><body style="margin:0;background:transparent">${iconSvg({ size, maskable })}</body></html>`);
  const png = await page.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
  writeFileSync(resolve(out, file), png);
  console.log('wrote', file);
}
await render('icon-192.png', 192, false);
await render('icon-512.png', 512, false);
await render('icon-maskable-512.png', 512, true);
await render('apple-touch-icon.png', 180, true);
await browser.close();
