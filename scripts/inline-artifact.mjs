// Fold the artifact build (dist-artifact/) into one self-contained HTML file: script, styles and fonts inline,
// so it runs inside a sandboxed frame with no access to other files. Usage: npm run build:artifact
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

const dir = process.argv[2] ?? 'dist-artifact';
const out = process.argv[3] ?? path.join(dir, 'tidewater.html');
let html = readFileSync(path.join(dir, 'index.html'), 'utf8');

// Styles: inline the stylesheet, with fonts as data: URIs (woff2 only; every target browser reads it).
html = html.replace(/<link rel="stylesheet"[^>]*href="\.\/(assets\/[^"]+\.css)"[^>]*>/g, (_, file) => {
  let css = readFileSync(path.join(dir, file), 'utf8');
  css = css.replace(/,\s*url\([^)]*\.woff\)\s*format\(["']woff["']\)/g, '');
  css = css.replace(/url\(\.?\/?([^)]+\.woff2)\)/g, (_m, font) => {
    const name = path.basename(font);
    const data = readFileSync(path.join(dir, 'assets', name)).toString('base64');
    return `url(data:font/woff2;base64,${data})`;
  });
  return `<style>${css}</style>`;
});

// Script: inline the module bundle.
html = html.replace(/<script type="module"[^>]*src="\.\/(assets\/[^"]+\.js)"[^>]*><\/script>/g, (_, file) => {
  const js = readFileSync(path.join(dir, file), 'utf8').replace(/<\/script/gi, '<\\/script');
  return `<script type="module">${js}</script>`;
});

// Links to files that won't be there.
html = html.replace(/<link rel="(manifest|apple-touch-icon|modulepreload)"[^>]*>/g, '');
const svg = readFileSync(path.join(dir, 'favicon.svg'), 'utf8');
html = html.replace(/<link rel="icon"[^>]*>/g, `<link rel="icon" href="data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}">`);

if (/src="\.\/assets|href="\.\/assets/.test(html)) throw new Error('an asset reference was not inlined');
writeFileSync(out, html);
console.log(`${out}: ${(html.length / 1024).toFixed(0)} KiB (${readdirSync(path.join(dir, 'assets')).length} assets folded in)`);
