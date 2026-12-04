/**
 * Every sound the game makes, by name. Each is synthesised by `AudioEngine` unless a file is listed here: put the
 * file in `public/audio/` and map the name to its path (relative to the page), e.g.
 *
 *   export const SOUND_FILES: SoundFiles = { 'gate-open': 'audio/gate-open.ogg', lapping: 'audio/harbour.ogg' };
 *
 * Loops (`lapping`, `pour`) are looped and faded by the engine; one-shots play once. Files are cached by the
 * service worker like everything else, so they work offline. Keep them short and quiet (peaks around -6 dBFS).
 */
export type OneShot = 'gate-open' | 'gate-close' | 'refuse' | 'rewind' | 'solved' | 'bell' | 'hint' | 'letter' | 'gull';
export type Loop = 'lapping' | 'pour';
export type SoundName = OneShot | Loop;
export type SoundFiles = Partial<Record<SoundName, string>>;

export const SOUND_FILES: SoundFiles = {};
