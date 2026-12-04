import * as THREE from 'three';

/** M0 placeholder: proves the renderer + PWA shell. Replaced by the real game in later milestones. */
export function boot(canvas: HTMLCanvasElement, ui: HTMLDivElement): void {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#e9e1d3');
  const camera = new THREE.OrthographicCamera(-5, 5, 5, -5, 0.1, 100);
  camera.position.set(10, 10, 10);
  camera.lookAt(0, 0, 0);
  const box = new THREE.Mesh(new THREE.BoxGeometry(3, 1, 3), new THREE.MeshLambertMaterial({ color: '#7fc1b6' }));
  scene.add(box, new THREE.HemisphereLight('#fff6e6', '#6b5a4a', 2.5));
  const title = document.createElement('div');
  title.textContent = 'Tidewater';
  title.style.cssText = 'position:absolute;top:20%;width:100%;text-align:center;font-size:48px;';
  ui.appendChild(title);
  const resize = () => {
    const w = window.innerWidth, h = window.innerHeight, a = w / h;
    renderer.setSize(w, h, false);
    camera.left = -5 * a; camera.right = 5 * a; camera.updateProjectionMatrix();
  };
  window.addEventListener('resize', resize);
  resize();
  renderer.setAnimationLoop((t) => { box.rotation.y = t / 3000; renderer.render(scene, camera); });
}
