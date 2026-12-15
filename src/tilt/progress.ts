/**
 * Which tables have been finished, and which with every stack dry. Kept in localStorage where the page may use
 * it; inside a sandboxed frame (where touching storage throws) it lasts as long as the page.
 */
const KEY = 'tidewater:tilt:v1';

export interface TableProgress {
  done: boolean;
  dry: boolean;
}

let memory: Record<string, TableProgress> = {};

function storage(): Storage | null {
  try {
    const s = window.localStorage;
    s.getItem(KEY);
    return s;
  } catch {
    return null;
  }
}

export function loadProgress(): Record<string, TableProgress> {
  const s = storage();
  if (s) {
    try {
      memory = { ...memory, ...(JSON.parse(s.getItem(KEY) ?? '{}') as Record<string, TableProgress>) };
    } catch {
      // A damaged save starts afresh.
    }
  }
  return memory;
}

/** Record a finish; a dry finish is never undone by a later wet one. */
export function recordFinish(id: string, dry: boolean): Record<string, TableProgress> {
  const was = memory[id];
  memory = { ...memory, [id]: { done: true, dry: dry || !!was?.dry } };
  try {
    storage()?.setItem(KEY, JSON.stringify(memory));
  } catch {
    // Storage full or refused: keep it for this visit.
  }
  return memory;
}
