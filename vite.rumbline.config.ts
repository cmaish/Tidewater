import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// Rumbline: a separate, installable PWA that lives in rumbline/ and shares this repo's node_modules and textures.
//   npm run rumbline          dev server
//   npm run rumbline:build    dist-rumbline/ (with service worker)
//   npm run rumbline:artifact one self-contained HTML file in dist-rumbline-artifact/
// It runs on the Ánimas diorama engine (animas/src): pipeline, lights, sky, water, plinth, figures.
export default defineConfig(({ mode }) => ({
  root: 'rumbline',
  base: './',
  publicDir: 'public',
  // ANIMAS_NO_HMR=1 (shared with Ánimas): no live reload (for scripted screenshots while files are being edited).
  server: { host: true, hmr: process.env.ANIMAS_NO_HMR ? false : undefined },
  build: {
    outDir: mode === 'artifact' ? '../dist-rumbline-artifact' : '../dist-rumbline',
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
        name: 'Rumbline: six tiny islands of a pirate archipelago',
        short_name: 'Rumbline',
        description: 'Living tilt-shift dioramas of an invented pirate archipelago: a reef wreck, a careening beach, a shipyard, a stilt tavern, an old fort and a smugglers creek.',
        theme_color: '#08121a',
        background_color: '#05090c',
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
