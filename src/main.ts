import './ui/styles.css';
import { registerSW } from 'virtual:pwa-register';
import { boot } from './app/boot';
import { bootTilt } from './tilt/bootTilt';

const canvas = document.getElementById('stage') as HTMLCanvasElement;
const ui = document.getElementById('ui') as HTMLDivElement;
// ?tilt opens the tilt-the-table prototype (and the tilt artifact build always does).
if (new URLSearchParams(location.search).has('tilt') || import.meta.env.MODE === 'tilt-artifact') bootTilt(canvas, ui);
else boot(canvas, ui);

if (import.meta.env.PROD && !import.meta.env.MODE.endsWith('artifact')) {
  // Offline-first: the service worker precaches every asset, so the game runs with no network after first load.
  registerSW({ immediate: true });
}
