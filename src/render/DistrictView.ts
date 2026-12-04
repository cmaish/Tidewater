import * as THREE from 'three';
import type { CompiledDistrict } from '../data/compile';
import { Network } from '../sim/water';
import { buildDiorama, type DioramaBuild } from './Diorama';
import { Gates } from './Gates';
import { Houses } from './Houses';
import { buildWater, MAX_RIPPLES, type WaterUniforms } from './Water';
import { MAX_BASINS, makeDistrictUniforms, makeWorldMaterial, type DistrictUniforms, type GlobalUniforms } from './worldMaterial';

/** How long a newly revealed surface takes to dry, in seconds (the dry front trails the water down). */
export const DRY_SECONDS = 4.5;

/**
 * Everything that draws one district: the static diorama, its water, its gates. Owns the per-basin uniforms
 * and keeps the visual water levels, dry fronts and high-water marks in step with whatever levels it is given.
 */
export class DistrictView {
  readonly group = new THREE.Group();
  readonly dio: DioramaBuild;
  readonly uniforms: DistrictUniforms;
  readonly water: { mesh: THREE.Mesh; uniforms: WaterUniforms };
  readonly gates: Gates;
  readonly houses: Houses;
  readonly net: Network;
  readonly world: THREE.Mesh;
  /** Displayed level per basin. */
  readonly levels: Float32Array;
  /** Height below which a surface is dry (eases down after the water). */
  readonly dryFront: Float32Array;
  readonly highWater: Float32Array;
  private rippleIndex = 0;
  private impactLife: number[] = Array(MAX_RIPPLES).fill(0);

  constructor(readonly cd: CompiledDistrict, readonly origin: [number, number], global: GlobalUniforms) {
    this.net = new Network(cd.puzzle);
    this.dio = buildDiorama(cd);
    const { w, d } = cd.grid;
    this.uniforms = makeDistrictUniforms(this.dio.cellTex, this.dio.shoreTex, origin, [w, d]);
    if (cd.puzzle.basins.length > MAX_BASINS) throw new Error(`${cd.def.id}: more than ${MAX_BASINS} basins`);
    this.world = new THREE.Mesh(this.dio.geometry, makeWorldMaterial(global, this.uniforms));
    this.world.castShadow = true;
    this.world.receiveShadow = true;
    this.water = buildWater(cd, global, this.uniforms);
    this.gates = new Gates(cd, this.dio, global, this.uniforms);
    this.houses = new Houses(this.dio, global, this.uniforms);
    this.group.add(this.world, this.water.mesh, this.gates.mesh, this.gates.markers, this.houses.mesh, this.houses.glows);
    this.group.position.set(origin[0], 0, origin[1]);
    this.group.updateMatrixWorld(true);

    const n = cd.puzzle.basins.length;
    this.levels = new Float32Array(n);
    this.dryFront = new Float32Array(n);
    this.highWater = new Float32Array(n);
    const start = this.net.initialState();
    cd.puzzle.basins.forEach((b, i) => {
      const lv = this.net.level(start, i);
      this.levels[i] = lv;
      this.dryFront[i] = lv;
      this.highWater[i] = lv;
      const cover = cd.grid.cover[cd.grid.basin.indexOf(i)];
      const B = this.uniforms.uBasinB.value[i];
      B.x = Number.isFinite(cover) ? cover : 1e4;
      // Wide open water is choppier than a cistern.
      B.y = b.kind === 'sea' ? 1 : b.kind === 'storage' ? 0.35 : 0.6;
    });
    this.writeUniforms();
  }

  /** Set the displayed level of every basin (from a sim frame or a settled state). */
  setLevels(levels: ArrayLike<number>, instantDry = false): void {
    for (let i = 0; i < this.levels.length; i++) {
      this.levels[i] = levels[i];
      if (levels[i] > this.highWater[i]) this.highWater[i] = levels[i];
      if (levels[i] > this.dryFront[i] || instantDry) this.dryFront[i] = levels[i];
    }
  }

  /** Forget old high-water marks (e.g. after rewinding to the start). */
  resetMarks(): void {
    for (let i = 0; i < this.levels.length; i++) {
      this.highWater[i] = this.levels[i];
      this.dryFront[i] = this.levels[i];
    }
  }

  addRipple(x: number, z: number, strength: number, time: number): void {
    const r = this.water.uniforms.uRipples.value[this.rippleIndex];
    r.set(x, z, time, strength);
    this.rippleIndex = (this.rippleIndex + 1) % MAX_RIPPLES;
  }

  /** A foam patch where a pour lands; it fades unless refreshed. */
  setImpact(slot: number, x: number, z: number, radius: number, strength: number): void {
    const im = this.water.uniforms.uImpacts.value[slot % MAX_RIPPLES];
    im.set(x, z, radius, strength);
    this.impactLife[slot % MAX_RIPPLES] = 0.6;
  }

  update(dt: number, pixelRatio: number, zoom = 1, lantern = 0): void {
    // The dry front follows the water down over a few seconds: freshly revealed stone stays wet and muddy a while.
    for (let i = 0; i < this.levels.length; i++) {
      if (this.dryFront[i] > this.levels[i]) {
        const span = Math.max(0.3, this.highWater[i] - this.levels[i]);
        this.dryFront[i] = Math.max(this.levels[i], this.dryFront[i] - (span / DRY_SECONDS) * dt);
      }
    }
    for (let k = 0; k < MAX_RIPPLES; k++) {
      if (this.impactLife[k] > 0) {
        this.impactLife[k] -= dt;
        if (this.impactLife[k] <= 0) this.water.uniforms.uImpacts.value[k].w = 0;
      }
    }
    this.gates.update(dt, pixelRatio);
    this.houses.update(dt, pixelRatio, zoom, lantern);
    this.writeUniforms();
  }

  private writeUniforms(): void {
    const net = this.net;
    for (let i = 0; i < this.levels.length; i++) {
      this.uniforms.uBasin.value[i].set(this.levels[i], net.floor[i], this.dryFront[i], this.highWater[i]);
    }
  }

  /** Restore (0..1) for a beat: colour returns to that part of town. */
  setBeatRestore(beat: number, value: number): void {
    this.uniforms.uBeat.value[beat].x = value;
  }

  /** World-space centre of the district block. */
  get centre(): THREE.Vector3 {
    return new THREE.Vector3(this.origin[0] + this.cd.grid.w / 2, 2, this.origin[1] + this.cd.grid.d / 2);
  }

  bounds(): THREE.Box3 {
    const { w, d } = this.cd.grid;
    return new THREE.Box3(new THREE.Vector3(this.origin[0] - 1, this.cd.def.base, this.origin[1] - 1), new THREE.Vector3(this.origin[0] + w + 1, 9, this.origin[1] + d + 1));
  }
}
