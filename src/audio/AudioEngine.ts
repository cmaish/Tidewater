import { SOUND_FILES, type Loop, type OneShot, type SoundName } from './sounds';

/** Equal-tempered frequency for a note name like "F#4". */
function freq(note: string): number {
  const m = /^([A-G])(#|b)?(\d)$/.exec(note);
  if (!m) return 440;
  const base: Record<string, number> = { C: -9, D: -7, E: -5, F: -4, G: -2, A: 0, B: 2 };
  const semis = base[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (Number(m[3]) - 4) * 12;
  return 440 * Math.pow(2, semis / 12);
}

type Bar = { melody: (string | null)[]; chord: string[]; bass: string };

/** Two gentle four-bar phrases in D. Eighth notes; null is a rest. */
const PHRASES: Bar[][] = [
  [
    { melody: ['A4', null, 'F#4', null, 'D5', null, null, null], chord: ['D4', 'F#4', 'A4'], bass: 'D3' },
    { melody: ['C#5', null, 'A4', null, 'B4', null, null, null], chord: ['C#4', 'E4', 'A4'], bass: 'A2' },
    { melody: ['A4', null, 'F#4', null, 'E4', null, 'F#4', null], chord: ['D4', 'F#4', 'B4'], bass: 'B2' },
    { melody: ['D4', null, null, null, null, null, null, null], chord: ['D4', 'G4', 'B4'], bass: 'G2' },
  ],
  [
    { melody: ['F#4', null, 'A4', null, 'B4', null, 'A4', null], chord: ['D4', 'F#4', 'A4'], bass: 'D3' },
    { melody: ['F#4', null, 'E4', null, 'D4', null, null, null], chord: ['D4', 'F#4', 'B4'], bass: 'B2' },
    { melody: ['E4', null, 'F#4', null, 'A4', null, null, null], chord: ['D4', 'G4', 'B4'], bass: 'G2' },
    { melody: ['D4', null, null, null, 'A3', null, null, null], chord: ['C#4', 'E4', 'A4'], bass: 'A2' },
  ],
];
const EIGHTH = 60 / 72 / 2;

/**
 * Everything audible, synthesised with Web Audio so the game ships with no sound files (see sounds.ts to swap in
 * recordings). Buses: sfx, ambience (harbour lapping, pours), music (a sparse piano that fills out as the town
 * comes back), all through a gentle compressor. Nothing plays until `unlock()` is called from a user gesture.
 */
export class AudioEngine {
  ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfx!: GainNode;
  private amb!: GainNode;
  private music!: GainNode;
  private reverb!: ConvolverNode;
  private noise!: AudioBuffer;
  private buffers = new Map<SoundName, AudioBuffer>();
  private lapGain: GainNode | null = null;
  private lapPan: StereoPannerNode | null = null;
  private pourGain: GainNode | null = null;
  private pourLow: GainNode | null = null;
  private pourLevel = 0;
  private lapTimer = 0;
  private gullTimer = 20;
  private musicLevel = 0;
  private musicTarget = 0;
  private nextNoteTime = 0;
  private step = 0;
  private phrase = 0;
  private soundOn = true;
  private musicOn = true;
  private rand = Math.random;

  /** Create the context. Must be called from a user gesture (iOS). Safe to call repeatedly. */
  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const ctx = new AC({ latencyHint: 'interactive' });
    this.ctx = ctx;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.ratio.value = 3;
    this.master = ctx.createGain();
    this.master.gain.value = 0.9;
    this.master.connect(comp).connect(ctx.destination);
    this.sfx = ctx.createGain();
    this.amb = ctx.createGain();
    this.music = ctx.createGain();
    this.sfx.connect(this.master);
    this.amb.connect(this.master);
    this.reverb = ctx.createConvolver();
    this.reverb.buffer = this.impulse(2.8);
    const wet = ctx.createGain();
    wet.gain.value = 0.42;
    this.music.connect(this.master);
    this.music.connect(this.reverb).connect(wet).connect(this.master);
    // A little reverb on effects too, for the stone-walled harbour.
    const sfxWet = ctx.createGain();
    sfxWet.gain.value = 0.12;
    this.sfx.connect(this.reverb);
    this.reverb.connect(sfxWet).connect(this.master);
    this.noise = ctx.createBuffer(2, ctx.sampleRate * 2, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = this.noise.getChannelData(c);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    this.applyEnabled();
    this.startLapping();
    this.startPour();
    this.nextNoteTime = ctx.currentTime + 1.2;
    void this.loadFiles();
    if (ctx.state === 'suspended') void ctx.resume();
  }

  setEnabled(sound: boolean, music: boolean): void {
    this.soundOn = sound;
    this.musicOn = music;
    this.applyEnabled();
  }

  private applyEnabled(): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.sfx.gain.setTargetAtTime(this.soundOn ? 1 : 0, t, 0.1);
    this.amb.gain.setTargetAtTime(this.soundOn ? 1 : 0, t, 0.3);
    this.music.gain.setTargetAtTime(this.musicOn ? 0.55 : 0, t, 0.3);
  }

  private async loadFiles(): Promise<void> {
    const ctx = this.ctx;
    if (!ctx) return;
    for (const [name, url] of Object.entries(SOUND_FILES) as [SoundName, string][]) {
      try {
        const res = await fetch(url);
        this.buffers.set(name, await ctx.decodeAudioData(await res.arrayBuffer()));
        if (name === 'lapping') this.startLapping();
        if (name === 'pour') this.startPour();
      } catch {
        // Keep the synthesised version.
      }
    }
  }

  private impulse(seconds: number): AudioBuffer {
    const ctx = this.ctx!;
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6);
    }
    return buf;
  }

  private noiseSource(loop = true): AudioBufferSourceNode {
    const src = this.ctx!.createBufferSource();
    src.buffer = this.noise;
    src.loop = loop;
    src.loopStart = Math.random();
    return src;
  }

  // ---- Loops.

  private lapSrc: AudioScheduledSourceNode[] = [];
  private startLapping(): void {
    const ctx = this.ctx!;
    this.lapSrc.forEach((s) => s.stop());
    this.lapSrc = [];
    this.lapGain = ctx.createGain();
    this.lapGain.gain.value = 0.0;
    this.lapPan = ctx.createStereoPanner();
    this.lapGain.connect(this.lapPan).connect(this.amb);
    const file = this.buffers.get('lapping');
    if (file) {
      const s = ctx.createBufferSource();
      s.buffer = file;
      s.loop = true;
      s.connect(this.lapGain);
      s.start();
      this.lapSrc.push(s);
      return;
    }
    // Low, soft wash with a little fizz on top.
    const src = this.noiseSource();
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 420;
    lp.Q.value = 0.4;
    const fizz = ctx.createBiquadFilter();
    fizz.type = 'bandpass';
    fizz.frequency.value = 2400;
    fizz.Q.value = 0.8;
    const fizzGain = ctx.createGain();
    fizzGain.gain.value = 0.05;
    src.connect(lp).connect(this.lapGain);
    src.connect(fizz).connect(fizzGain).connect(this.lapGain);
    src.start();
    this.lapSrc.push(src);
  }

  private pourSrc: AudioScheduledSourceNode[] = [];
  private startPour(): void {
    const ctx = this.ctx!;
    this.pourSrc.forEach((s) => s.stop());
    this.pourSrc = [];
    this.pourGain = ctx.createGain();
    this.pourGain.gain.value = 0;
    this.pourGain.connect(this.amb);
    this.pourLow = ctx.createGain();
    this.pourLow.gain.value = 0;
    this.pourLow.connect(this.amb);
    const file = this.buffers.get('pour');
    if (file) {
      const s = ctx.createBufferSource();
      s.buffer = file;
      s.loop = true;
      s.connect(this.pourGain);
      s.start();
      this.pourSrc.push(s);
      return;
    }
    const src = this.noiseSource();
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 950;
    bp.Q.value = 0.55;
    const hs = ctx.createBiquadFilter();
    hs.type = 'highshelf';
    hs.frequency.value = 3000;
    hs.gain.value = -8;
    src.connect(bp).connect(hs).connect(this.pourGain);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 180;
    src.connect(lp).connect(this.pourLow);
    src.start();
    this.pourSrc.push(src);
  }

  /** Total pour intensity this frame (0 = silence, ~1 = one strong pour). */
  setPour(loudness: number): void {
    this.pourLevel = loudness;
  }

  // ---- One-shots.

  play(name: OneShot, opts: { pan?: number; gain?: number; when?: number } = {}): void {
    const ctx = this.ctx;
    if (!ctx || !this.soundOn) return;
    const t = (opts.when ?? 0) + ctx.currentTime + 0.01;
    const out = ctx.createGain();
    out.gain.value = opts.gain ?? 1;
    const pan = ctx.createStereoPanner();
    pan.pan.value = Math.max(-1, Math.min(1, opts.pan ?? 0));
    out.connect(pan).connect(this.sfx);
    const file = this.buffers.get(name);
    if (file) {
      const s = ctx.createBufferSource();
      s.buffer = file;
      s.connect(out);
      s.start(t);
      return;
    }
    switch (name) {
      case 'gate-open':
        this.ratchet(out, t, 9, 0.07);
        this.thunk(out, t + 0.68, 120, 0.5);
        break;
      case 'gate-close':
        this.ratchet(out, t, 8, 0.075);
        this.thunk(out, t + 0.62, 85, 0.75);
        this.splash(out, t + 0.62, 0.15);
        break;
      case 'refuse':
        this.thunk(out, t, 180, 0.25);
        break;
      case 'rewind':
        this.sweep(out, t, 300, 2400, 0.9, 0.18);
        break;
      case 'solved':
        this.bell(out, t, freq('A5'), 0.22, 3);
        this.bell(out, t + 0.28, freq('D6'), 0.18, 3.5);
        break;
      case 'bell':
        for (let k = 0; k < 3; k++) this.bell(out, t + k * 1.7, freq('D4'), 0.5, 6);
        break;
      case 'hint':
        [1568, 2093, 2637].forEach((f, k) => this.ping(out, t + k * 0.09, f, 0.08));
        break;
      case 'letter':
        for (let k = 0; k < 5; k++) this.rustle(out, t + k * 0.11 + Math.random() * 0.05, 0.12);
        break;
      case 'gull':
        this.gull(out, t);
        break;
    }
  }

  private env(g: AudioParam, t: number, peak: number, attack: number, decay: number): void {
    g.setValueAtTime(0.0001, t);
    g.exponentialRampToValueAtTime(peak, t + attack);
    g.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  }

  /** A wooden knock: a pitched thump plus a short filtered click. */
  private thunk(out: AudioNode, t: number, f: number, vol: number): void {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(f * 1.6, t);
    o.frequency.exponentialRampToValueAtTime(f, t + 0.05);
    const g = ctx.createGain();
    this.env(g.gain, t, vol, 0.004, 0.28);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + 0.4);
    const n = this.noiseSource(false);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 900;
    bp.Q.value = 2;
    const ng = ctx.createGain();
    this.env(ng.gain, t, vol * 0.6, 0.002, 0.07);
    n.connect(bp).connect(ng).connect(out);
    n.start(t);
    n.stop(t + 0.15);
  }

  /** The hand wheel turning: a run of small metallic clicks. */
  private ratchet(out: AudioNode, t: number, count: number, gap: number): void {
    const ctx = this.ctx!;
    for (let k = 0; k < count; k++) {
      const tt = t + k * gap * (0.9 + Math.random() * 0.2);
      const n = this.noiseSource(false);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 2600 + Math.random() * 900;
      bp.Q.value = 6;
      const g = ctx.createGain();
      this.env(g.gain, tt, 0.22, 0.001, 0.035);
      n.connect(bp).connect(g).connect(out);
      n.start(tt);
      n.stop(tt + 0.06);
    }
  }

  private splash(out: AudioNode, t: number, vol: number): void {
    const ctx = this.ctx!;
    const n = this.noiseSource(false);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2500, t);
    lp.frequency.exponentialRampToValueAtTime(400, t + 0.5);
    const g = ctx.createGain();
    this.env(g.gain, t, vol, 0.01, 0.5);
    n.connect(lp).connect(g).connect(out);
    n.start(t);
    n.stop(t + 0.6);
  }

  private sweep(out: AudioNode, t: number, f0: number, f1: number, dur: number, vol: number): void {
    const ctx = this.ctx!;
    const n = this.noiseSource(false);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 1.4;
    bp.frequency.setValueAtTime(f0, t);
    bp.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.7);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    n.connect(bp).connect(g).connect(out);
    n.start(t);
    n.stop(t + dur + 0.05);
  }

  /** A bell: inharmonic partials with long, uneven decays. */
  private bell(out: AudioNode, t: number, f: number, vol: number, decay: number): void {
    const ctx = this.ctx!;
    const partials: [number, number, number][] = [
      [0.5, 0.5, 1.2],
      [1, 1, 1],
      [2.76, 0.45, 0.55],
      [5.4, 0.22, 0.35],
      [8.93, 0.12, 0.2],
    ];
    for (const [ratio, amp, dk] of partials) {
      const o = ctx.createOscillator();
      o.frequency.value = f * ratio;
      const g = ctx.createGain();
      this.env(g.gain, t, vol * amp, 0.003, decay * dk);
      o.connect(g).connect(out);
      o.start(t);
      o.stop(t + decay * dk + 0.1);
    }
  }

  private ping(out: AudioNode, t: number, f: number, vol: number): void {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.frequency.value = f;
    const g = ctx.createGain();
    this.env(g.gain, t, vol, 0.004, 0.7);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + 0.8);
  }

  private rustle(out: AudioNode, t: number, vol: number): void {
    const ctx = this.ctx!;
    const n = this.noiseSource(false);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 2500 + Math.random() * 2000;
    const g = ctx.createGain();
    this.env(g.gain, t, vol, 0.01, 0.09);
    n.connect(hp).connect(g).connect(out);
    n.start(t);
    n.stop(t + 0.15);
  }

  /** A herring-gull "kee-ow": a bright, falling, slightly rough call, twice. */
  private gull(out: AudioNode, t: number): void {
    const ctx = this.ctx!;
    const calls = 1 + Math.floor(Math.random() * 3);
    for (let k = 0; k < calls; k++) {
      const tt = t + k * (0.32 + Math.random() * 0.1);
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      const base = 1500 + Math.random() * 300;
      o.frequency.setValueAtTime(base * 0.8, tt);
      o.frequency.linearRampToValueAtTime(base, tt + 0.05);
      o.frequency.exponentialRampToValueAtTime(base * 0.55, tt + 0.26);
      const mod = ctx.createOscillator();
      mod.frequency.value = 38;
      const modGain = ctx.createGain();
      modGain.gain.value = 60;
      mod.connect(modGain).connect(o.frequency);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1800;
      bp.Q.value = 1.2;
      const g = ctx.createGain();
      this.env(g.gain, tt, 0.05, 0.02, 0.26);
      o.connect(bp).connect(g).connect(out);
      o.start(tt);
      mod.start(tt);
      o.stop(tt + 0.32);
      mod.stop(tt + 0.32);
    }
  }

  // ---- Music.

  /** 0 silent · 1 a few sparse notes · 2 melody with bass · 3 full, with chords. Fractions blend. */
  setMusic(level: number): void {
    this.musicTarget = level;
  }

  private piano(t: number, note: string, vel: number): void {
    const ctx = this.ctx!;
    const f = freq(note);
    const out = ctx.createGain();
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1400 + vel * 2600;
    out.connect(lp).connect(this.music);
    const decay = 2.2 + (440 / f) * 0.8;
    const partials: [number, number][] = [
      [1, 1],
      [2.001, 0.42],
      [3.003, 0.16],
      [4.01, 0.07],
    ];
    for (const [r, a] of partials) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = f * r;
      o.detune.value = (Math.random() - 0.5) * 4;
      const g = ctx.createGain();
      this.env(g.gain, t, 0.16 * vel * a, 0.006, decay / r);
      o.connect(g).connect(out);
      o.start(t);
      o.stop(t + decay / r + 0.1);
    }
  }

  private scheduleMusic(): void {
    const ctx = this.ctx!;
    const level = this.musicLevel;
    if (level <= 0.02) {
      this.nextNoteTime = Math.max(this.nextNoteTime, ctx.currentTime + 0.5);
      return;
    }
    while (this.nextNoteTime < ctx.currentTime + 0.25) {
      const t = this.nextNoteTime;
      const bar = PHRASES[this.phrase][Math.floor(this.step / 8) % 4];
      const s = this.step % 8;
      const note = bar.melody[s];
      // Level 1 drops many notes and lingers; higher levels play the tune whole.
      const keep = Math.min(1, 0.35 + level * 0.32);
      if (note && this.rand() < keep) this.piano(t, note, 0.55 + 0.2 * Math.min(1, level - 1));
      if (level > 1.3 && s === 0) this.piano(t, bar.bass, 0.45 * Math.min(1, level - 1.3));
      if (level > 2.2 && (s === 2 || s === 5)) {
        const c = bar.chord[(s + this.step) % bar.chord.length];
        this.piano(t + 0.02, c, 0.3 * Math.min(1, level - 2.2));
      }
      if (level > 2.6 && note && s === 0) this.piano(t + 0.01, bar.chord[2], 0.25);
      this.step++;
      if (this.step % 32 === 0) {
        this.phrase = (this.phrase + 1) % PHRASES.length;
        // Breathe between phrases at low levels.
        if (level < 1.8) this.nextNoteTime += EIGHTH * 8;
      }
      this.nextNoteTime += EIGHTH * (level < 1.5 ? 1.25 : 1);
    }
  }

  // ---- Per frame.

  update(dt: number, opts: { gulls: boolean }): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    // Harbour wash: slow, irregular swells.
    this.lapTimer -= dt;
    if (this.lapTimer <= 0 && this.lapGain && this.lapPan) {
      this.lapTimer = 1.8 + Math.random() * 2.6;
      this.lapGain.gain.setTargetAtTime(0.06 + Math.random() * 0.09, t, 0.9);
      this.lapPan.pan.setTargetAtTime((Math.random() - 0.5) * 0.7, t, 1.5);
    }
    if (this.pourGain && this.pourLow) {
      const l = Math.min(1.4, this.pourLevel);
      this.pourGain.gain.setTargetAtTime(l * 0.32, t, 0.12);
      this.pourLow.gain.setTargetAtTime(l * 0.5, t, 0.2);
    }
    this.gullTimer -= dt;
    if (this.gullTimer <= 0) {
      this.gullTimer = opts.gulls ? 4 + Math.random() * 7 : 25 + Math.random() * 40;
      this.play('gull', { pan: (Math.random() - 0.5) * 1.4, gain: opts.gulls ? 0.9 : 0.45 });
    }
    this.musicLevel += (this.musicTarget - this.musicLevel) * Math.min(1, dt * 0.3);
    this.scheduleMusic();
  }

  /** Pause everything while the page is hidden. */
  suspend(hidden: boolean): void {
    if (!this.ctx) return;
    if (hidden) void this.ctx.suspend();
    else void this.ctx.resume();
  }
}

export type { Loop, OneShot };
