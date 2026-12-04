// Phone-sized screenshots for checking the look. Usage:
//   npm run dev   (in another terminal)   then   node scripts/shots.mjs [url] [outDir] [scale]
// Each shot runs a little script against the window.__tw hooks, waits for things to settle, and saves a PNG.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const url = process.argv[2] ?? 'http://localhost:5173/?shots';
const out = process.argv[3] ?? 'shots-tmp';
const scale = Number(process.argv[4] ?? 1);
const only = process.env.SHOT;
mkdirSync(out, { recursive: true });

/** name → [setup script (runs in the page), seconds to wait]. */
const shots = {
  start: ['', 2.5],
  overview: ["__tw.look(8, 13, 0.55)", 2.5],
  hint: ["__tw.play.hint()", 2.5],
  drained: ["__tw.finish(); __tw.restore(1); __tw.setTime(0.7); __tw.look(8, 13, 0.75)", 6],
  dusk: ["__tw.evening(); __tw.look(8, 15, 0.9)", 8],
  evening: ["__tw.evening(); __tw.look(9, 17.5, 1.3)", 8],
  quay: ["__tw.look(4, 18.5, 1.5)", 2.5],
  turned: ["__tw.look(8, 13, 0.6, 2)", 2.5],
  pourA: ["__tw.tapGate('bell-sluice')", 1.2],
  pourB: ["__tw.tapGate('bell-sluice')", 2.6],
  pourClose: ["__tw.look(13.4, 4.2, 1.5); __tw.tapGate('bell-sluice')", 2.4],
  pour2: ["__tw.solveBeat(); __tw.play.game.advance(); __tw.look(8.5, 6.8, 1.4); __tw.tapGate('rope-steps')", 1.2],
  town: ["__tw.look(1, 6, 0.3)", 2.5],
  stairs: ["__tw.finish(); __tw.restore(1); __tw.look(5, 13, 1.1)", 5],
  debug: ["__tw.play.debug.set(true); __tw.look(9.5, 11.5, 0.85)", 2],
  ...(globalThis.EXTRA_SHOTS ?? {}),
};

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: scale, isMobile: true, hasTouch: true });
const errors = [];
page.on('console', (m) => {
  if (m.type() === 'error' || m.type() === 'warning') errors.push(`${m.type()}: ${m.text()}`);
});
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));

for (const [name, [script, wait]] of Object.entries(shots)) {
  if (only && !only.split(',').includes(name)) continue;
  // Every shot starts from a fresh game.
  await page.goto(url, { waitUntil: 'load' });
  await page.evaluate(() => localStorage.clear());
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForFunction(() => !!window.__tw, null, { timeout: 30000 });
  if (script) await page.evaluate(script);
  await page.waitForTimeout(wait * 1000);
  const fps = await page.evaluate(() => window.__tw?.stage?.fps ?? 0);
  const file = path.join(out, `${name}.png`);
  await page.screenshot({ path: file });
  console.log(`${file}  (fps in headless software GL: ${fps})`);
}
if (errors.length) console.log('Console:\n' + [...new Set(errors)].slice(0, 30).join('\n'));
await browser.close();
