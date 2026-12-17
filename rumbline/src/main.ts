import '@fontsource/caveat/latin-700.css';
import '@fontsource/cormorant-garamond/latin-500.css';
import '@fontsource/cormorant-garamond/latin-600.css';
import '@fontsource/cormorant-garamond/latin-500-italic.css';
import '../../animas/src/styles.css';
import './styles.css';
import { registerSW } from 'virtual:pwa-register';
import { Diorama } from '../../animas/src/diorama';
import { installSafeLighting } from '../../animas/src/safelight';
import { DEFAULT_SCENE, SCENES } from './scenes';

const canvas = document.getElementById('stage') as HTMLCanvasElement;
const ui = document.getElementById('ui') as HTMLDivElement;

installSafeLighting();
Diorama.start(canvas, ui, { name: 'Rumbline', scenes: SCENES, defaultScene: DEFAULT_SCENE }).catch((e: unknown) => {
  console.error(e);
  ui.innerHTML = `<div class="fail"><h1>Rumbline</h1><p>These models need WebGL 2, which this browser could not start.</p><p class="small">${String(e instanceof Error ? e.message : e)}</p></div>`;
});

if (import.meta.env.PROD && import.meta.env.MODE !== 'artifact') {
  // Offline-first: the service worker precaches every asset, so the islands run with no network after one visit.
  registerSW({ immediate: true });
}
