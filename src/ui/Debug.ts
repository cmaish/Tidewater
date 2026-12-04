import * as THREE from 'three';
import type { Game } from '../game/Game';
import type { DistrictView } from '../render/DistrictView';
import type { Stage } from '../render/Stage';

/**
 * Developer overlay: FPS, draw calls, the beat and its gates, and labels over every basin (id, level, floor) and
 * connection (id, sill, open, flow). Turn on with ?debug, the ` key, five taps in the top-left corner, or a
 * three-finger long press.
 */
export class Debug {
  private root: HTMLDivElement;
  private panel: HTMLPreElement;
  private labels = new Map<string, HTMLDivElement>();
  private timer = 0;
  enabled = false;

  constructor(parent: HTMLElement, private stage: Stage, private view: DistrictView, private game: Game) {
    this.root = document.createElement('div');
    this.root.className = 'debug';
    this.panel = document.createElement('pre');
    this.panel.className = 'debug-panel';
    this.root.appendChild(this.panel);
    parent.appendChild(this.root);
    this.set(new URLSearchParams(location.search).has('debug'));
    window.addEventListener('keydown', (e) => {
      if (e.key === '`') this.toggle();
    });
  }

  toggle(): void {
    this.set(!this.enabled);
  }

  set(on: boolean): void {
    this.enabled = on;
    this.root.style.display = on ? 'block' : 'none';
  }

  private label(key: string, cls: string): HTMLDivElement {
    let l = this.labels.get(key);
    if (!l) {
      l = document.createElement('div');
      l.className = 'debug-label ' + cls;
      this.root.appendChild(l);
      this.labels.set(key, l);
    }
    return l;
  }

  update(dt: number): void {
    if (!this.enabled) return;
    this.timer -= dt;
    if (this.timer > 0) return;
    this.timer = 0.12;
    const { stage, view, game } = this;
    const net = game.net;
    const info = stage.renderer.info;
    const scene = stage.post.stats;
    const beat = game.cd.puzzle.beats[game.beat];
    const lines = [
      `${stage.fps} fps  dpr ${stage.dpr.toFixed(2)}  ${stage.width}×${stage.height}`,
      `scene draws ${scene.calls} (+${info.render.calls} post)  tris ${(scene.triangles / 1000).toFixed(1)}k  programs ${info.programs?.length ?? 0}`,
      `zoom ${stage.rig.zoom.toFixed(2)}  turn ${stage.rig.turn}  day ${stage.sky.value.toFixed(2)}`,
      `beat ${game.beat + 1}/${game.beatCount} ${beat.id}${game.banking ? ' (banked)' : ''}${game.finished ? ' FINISHED' : ''}`,
      `moves ${game.history.length}  ${game.busy ? 'flowing' : 'settled'}`,
      `key ${net.key(game.state).slice(0, 60)}`,
    ];
    this.panel.textContent = lines.join('\n');
    const ox = view.origin[0];
    const oz = view.origin[1];
    const v = new THREE.Vector3();
    // Basins: label at the centre of their cells, at the water surface.
    const sums = new Map<number, [number, number, number]>();
    const g = view.cd.grid;
    for (let i = 0; i < g.w * g.d; i++) {
      const b = g.basin[i];
      if (b < 0) continue;
      const s = sums.get(b) ?? [0, 0, 0];
      s[0] += (i % g.w) + 0.5;
      s[1] += Math.floor(i / g.w) + 0.5;
      s[2]++;
      sums.set(b, s);
    }
    for (const [b, [sx, sz, n]] of sums) {
      const spec = net.basins[b];
      const lv = view.levels[b];
      v.set(sx / n + ox, Math.max(lv, net.floor[b]), sz / n + oz);
      const p = stage.toScreen(v);
      const l = this.label('b' + b, spec.kind);
      const clear = spec.kind === 'street' && net.isClear(game.state, b);
      l.textContent = `${spec.id} ${lv.toFixed(2)} ▁${net.floor[b].toFixed(1)}${clear ? ' ✓' : ''}`;
      l.style.transform = `translate(${p.x.toFixed(0)}px, ${p.y.toFixed(0)}px) translate(-50%, -50%)`;
    }
    for (const gv of view.gates.gates) {
      const c = gv.conn;
      v.set(gv.mouth.x + ox, gv.sill + 0.3, gv.mouth.z + oz);
      const p = stage.toScreen(v);
      const l = this.label('c' + c, gv.isGate ? (game.state.open[c] ? 'open' : 'shut') : 'weir');
      const q = game.displayFlows[c];
      const active = game.activeGates.includes(c) ? '●' : '';
      l.textContent = `${active}${net.connections[c].id} sill ${gv.sill.toFixed(1)}${gv.isGate ? (game.state.open[c] ? ' open' : ' shut') : ''}${Math.abs(q) > 0.01 ? ` q${q.toFixed(1)}` : ''}`;
      l.style.transform = `translate(${p.x.toFixed(0)}px, ${p.y.toFixed(0)}px) translate(-50%, -50%)`;
    }
  }
}
