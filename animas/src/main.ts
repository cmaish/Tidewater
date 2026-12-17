import '@fontsource/caveat/latin-700.css';
import '@fontsource/cormorant-garamond/latin-500.css';
import '@fontsource/cormorant-garamond/latin-600.css';
import '@fontsource/cormorant-garamond/latin-500-italic.css';
import './styles.css';
import * as THREE from 'three';
import { registerSW } from 'virtual:pwa-register';
import { Diorama } from './diorama';
import { installSafeLighting } from './safelight';
import { DEFAULT_SCENE, SCENES } from './scenes';

const canvas = document.getElementById('stage') as HTMLCanvasElement;
const ui = document.getElementById('ui') as HTMLDivElement;

installSafeLighting();
Diorama.start(canvas, ui, { name: 'Ánimas', scenes: SCENES, defaultScene: DEFAULT_SCENE }).catch((e: unknown) => {
  console.error(e);
  ui.innerHTML = `<div class="fail"><h1>Ánimas</h1><p>This model needs WebGL 2, which this browser could not start.</p><p class="small">${String(e instanceof Error ? e.message : e)}</p></div>`;
});
void THREE;

if (import.meta.env.PROD && import.meta.env.MODE !== 'artifact') {
  // Offline-first: the service worker precaches every asset, so the diorama runs with no network after one visit.
  registerSW({ immediate: true });
}
