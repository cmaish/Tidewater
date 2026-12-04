import type { DistrictSave } from './Game';

const KEY = 'tidewater:v1';

export interface Settings {
  sound: boolean;
  music: boolean;
  haptics: boolean;
}

export interface SaveFile {
  v: 1;
  districts: Record<string, DistrictSave>;
  /** Letters the player has found, in order. */
  letters: string[];
  settings: Settings;
}

const fresh = (): SaveFile => ({ v: 1, districts: {}, letters: [], settings: { sound: true, music: true, haptics: true } });

/** localStorage, if this page may use it (sandboxed frames and some private modes throw on access). */
function safeStorage(): Storage | null {
  try {
    const s = window.localStorage;
    s.getItem('tidewater:probe');
    return s;
  } catch {
    return null;
  }
}

/** Progress in localStorage. Every read is defensive: a broken or old save simply starts fresh. */
export class Progress {
  data: SaveFile;

  constructor(private storage: Storage | null = safeStorage()) {
    this.data = this.read();
  }

  private read(): SaveFile {
    try {
      const raw = this.storage?.getItem(KEY);
      if (!raw) return fresh();
      const d = JSON.parse(raw) as Partial<SaveFile>;
      if (d.v !== 1) return fresh();
      return { ...fresh(), ...d, settings: { ...fresh().settings, ...(d.settings ?? {}) } } as SaveFile;
    } catch {
      return fresh();
    }
  }

  save(): void {
    try {
      this.storage?.setItem(KEY, JSON.stringify(this.data));
    } catch {
      // Private mode or full storage: play on without saving.
    }
  }

  district(id: string): DistrictSave | undefined {
    return this.data.districts[id];
  }

  setDistrict(save: DistrictSave): void {
    this.data.districts[save.district] = save;
    this.save();
  }

  /** Forget one district's progress (the menu's "start again"). */
  clearDistrict(id: string): void {
    delete this.data.districts[id];
    this.save();
  }

  get settings(): Settings {
    return this.data.settings;
  }

  hasLetter(id: string): boolean {
    return this.data.letters.includes(id);
  }

  foundLetter(id: string): void {
    if (!this.data.letters.includes(id)) this.data.letters.push(id);
    this.save();
  }

  get hasProgress(): boolean {
    return Object.values(this.data.districts).some((d) => d.beat > 0 || d.moves.length > 0 || d.done);
  }

  reset(): void {
    const settings = this.data.settings;
    this.data = fresh();
    this.data.settings = settings;
    this.save();
  }
}
