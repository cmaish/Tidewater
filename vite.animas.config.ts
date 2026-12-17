import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// Ánimas: a separate, installable PWA that lives in animas/ and shares this repo's node_modules and textures.
//   npm run animas          dev server
//   npm run animas:build    dist-animas/ (with service worker)
//   npm run animas:artifact one self-contained HTML file in dist-animas-artifact/
export default defineConfig(({ mode }) => ({
  root: 'animas',
  base: './',
  publicDir: 'public',
  // ANIMAS_NO_HMR=1: no live reload (for scripted screenshots while files are being edited).
  server: { host: true, hmr: process.env.ANIMAS_NO_HMR ? false : undefined },
  build: {
    outDir: mode === 'artifact' ? '../dist-animas-artifact' : '../dist-animas',
    emptyOutDir: true,
    target: 'es2022',
    chunkSizeWarningLimit: 1200,
    // The single-file artifact build carries its texture images inline.
    assetsInlineLimit: mode === 'artifact' ? () => true : 4096,
    // Each scene is its own chunk, loaded when opened; the single-file artifact folds them all in.
    rollupOptions: mode === 'artifact' ? { output: { inlineDynamicImports: true } } : {},
  },
  plugins: [
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: false,
      includeAssets: ['favicon.svg', 'icons/apple-touch-icon.png'],
      manifest: {
        name: 'Ánimas: a tiny harbour on the Night of the Dead',
        short_name: 'Ánimas',
        description: 'A living tilt-shift diorama: a deco cantina, a lighthouse and a foggy harbour on the Night of the Dead.',
        theme_color: '#070a12',
        background_color: '#05070c',
        display: 'fullscreen',
        orientation: 'any',
        start_url: './',
        scope: './',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,webp,woff2,webmanifest}'],
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
      },
    }),
  ],
}));
