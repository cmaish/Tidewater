/**
 * Letters from Ada Fenn, the old lock-keeper, found as districts are restored. Each district's `foundObject`
 * names one. Lines are shown as written, in her hand.
 */
export interface Letter {
  id: string;
  /** Where it was found, shown above the letter. */
  found: string;
  lines: string[];
  signature: string;
}

export const LETTERS: Record<string, Letter> = {
  'ada-1': {
    id: 'ada-1',
    found: 'Found on the harbour master’s desk',
    lines: [
      'To whoever has opened the first gate —',
      'I knew someone would come.',
      'The gates are stiff but they remember their work, as I hope you’ll remember the town, though you never saw it.',
      'The bakery had blue shutters. Start there.',
    ],
    signature: '— A.F.',
  },
};
