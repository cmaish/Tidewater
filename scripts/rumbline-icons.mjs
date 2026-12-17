// Generates the Rumbline PWA icons from a hand-written SVG, using the preinstalled Playwright Chromium.
// Run: npm run rumbline:icons   (outputs are committed, so the build does not depend on this)
import { createRequire } from 'node:module';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = resolve(root, 'rumbline/public/icons');
mkdirSync(out, { recursive: true });

/** A sloop running home at sunset past a leaning palm: low sun, a glittering path on the sea, two sails. */
function iconSvg({ size, maskable }) {
  const s = maskable ? 0.74 : 1;
  const t = ((1 - s) / 2) * 100;
  return `
<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 100 100">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#2b2a5a"/><stop offset=".42" stop-color="#b8506a"/><stop offset=".62" stop-color="#f39a52"/><stop offset=".7" stop-color="#ffd27a"/>
    </linearGradient>
    <radialGradient id="glow" cx=".5" cy=".5" r=".5">
      <stop offset="0" stop-color="#fff0b8" stop-opacity=".9"/><stop offset="1" stop-color="#ffb060" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="sea" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#2a5a78"/><stop offset="1" stop-color="#0b2232"/>
    </linearGradient>
    <linearGradient id="sail" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#f6ecd6"/><stop offset="1" stop-color="#d9c6a2"/>
    </linearGradient>
  </defs>
  <rect width="100" height="100" ${maskable ? '' : 'rx="22"'} fill="url(#sky)"/>
  <g transform="translate(${t} ${t}) scale(${s})">
    <circle cx="62" cy="64" r="22" fill="url(#glow)"/>
    <circle cx="62" cy="64" r="10" fill="#ffe7a6"/>
    <rect x="0" y="68" width="100" height="32" fill="url(#sea)"/>
    <!-- the sun's path on the water -->
    <g fill="#ffd78a" opacity=".85">
      <rect x="56" y="71" width="12" height="1.4" rx=".7"/><rect x="58" y="75" width="9" height="1.2" rx=".6"/>
      <rect x="54" y="79" width="14" height="1.1" rx=".55"/><rect x="59" y="84" width="7" height="1" rx=".5"/>
    </g>
    <!-- sloop -->
    <path d="M30 70 L58 70 L53 76 L34 76 Z" fill="#3a2216"/>
    <rect x="43.3" y="34" width="1.4" height="36" fill="#2a1a10"/>
    <path d="M45 36 Q57 50 55 68 L45 68 Z" fill="url(#sail)"/>
    <path d="M43 38 Q33 52 34 68 L43 68 Z" fill="#efe2c6"/>
    <path d="M44.7 34 L52 36.5 L44.7 39 Z" fill="#b2282e"/>
    <path d="M58 70 L66 66" stroke="#2a1a10" stroke-width="1.2"/>
    <!-- leaning palm on a spit of sand -->
    <path d="M0 74 Q10 68 22 74 L22 100 L0 100 Z" fill="#c9a46a"/>
    <path d="M9 74 Q10 52 20 34" stroke="#4a3220" stroke-width="2.6" fill="none" stroke-linecap="round"/>
    <g fill="#1f4a2c">
      <path d="M20 34 Q30 30 38 38 Q29 34 20 36 Z"/><path d="M20 34 Q28 22 36 22 Q27 27 20 35 Z"/>
      <path d="M20 34 Q16 22 8 20 Q16 27 19 35 Z"/><path d="M20 34 Q8 32 2 40 Q10 34 20 36 Z"/>
      <path d="M20 34 Q22 44 18 50 Q20 42 19 35 Z"/>
    </g>
    <circle cx="21" cy="36.5" r="1.6" fill="#5a3a1c"/><circle cx="18.6" cy="37" r="1.5" fill="#6a4622"/>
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
