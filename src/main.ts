import './ui/styles.css';
import { registerSW } from 'virtual:pwa-register';
import { boot } from './app/boot';

boot(document.getElementById('stage') as HTMLCanvasElement, document.getElementById('ui') as HTMLDivElement);

if (import.meta.env.PROD && import.meta.env.MODE !== 'artifact') {
  // Offline-first: the service worker precaches every asset, so the game runs with no network after first load.
  registerSW({ immediate: true });
}
