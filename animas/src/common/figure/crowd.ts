import type { HatKind, Style } from '../../world/people';

/**
 * Varied, coherent living people for crowds: each helper turns a seed into a whole Style for one kind of person
 * (sailor, captain, shipwright, soldier, tavern folk, fisher, market woman, smuggler, child), with a realistic
 * spread of skin tones, hair and faces. The same seed always gives the same person.
 */

/** Skin tones from deep to fair (sRGB). */
export const SKIN = {
  deep: [0x3a2219, 0x46291c, 0x512f20],
  dark: [0x5e3824, 0x6c4029, 0x7a4a2e],
  brown: [0x8a5636, 0x986042, 0xa56c48],
  olive: [0xb07a54, 0xbd8460, 0xc08a62],
  light: [0xc99372, 0xd09c7c, 0xd8a888],
  fair: [0xe0b49a, 0xe6bca2, 0xd8a08a],
};

/** Hair colours (sRGB). */
export const HAIR = {
  black: 0x120e0c,
  darkBrown: 0x261810,
  brown: 0x40281a,
  chestnut: 0x5a3018,
  auburn: 0x6e2c14,
  red: 0x8a3818,
  sandy: 0x8a6c44,
  grey: 0x7e7a74,
  white: 0xc4bfb6,
};

type R = () => number;
/** A small seeded generator (xorshift), the same as the textures' rng. */
function rng(seed: number): R {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 1_000_000) / 1_000_000;
  };
}
const pick = <T>(r: R, xs: readonly T[]): T => xs[Math.floor(r() * xs.length) % xs.length];
/** Pick by weight: [value, weight] pairs. */
const weighted = <T>(r: R, xs: readonly [T, number][]): T => {
  let t = r() * xs.reduce((a, [, w]) => a + w, 0);
  for (const [v, w] of xs) if ((t -= w) <= 0) return v;
  return xs[xs.length - 1][0];
};
const chance = (r: R, p: number) => r() < p;
const rand = (seed: number, salt: number) => rng((Math.imul(seed + 1, 2654435761) ^ Math.imul(salt, 40503)) >>> 0);

type Tone = keyof typeof SKIN;

/** A face: skin, hair, beard and eyes that belong together, for a person of a given age (0 young … 1 old). */
function face(r: R, o: { age?: number; beard?: boolean; woman?: boolean } = {}): Partial<Style> {
  const tone: Tone = weighted(r, [
    ['deep', 3],
    ['dark', 3],
    ['brown', 3],
    ['olive', 3],
    ['light', 2.5],
    ['fair', 1.5],
  ]);
  const skin = pick(r, SKIN[tone]);
  const darkSkin = tone === 'deep' || tone === 'dark' || tone === 'brown';
  const age = o.age ?? r();
  let hairColor = darkSkin
    ? weighted(r, [
        [HAIR.black, 6],
        [HAIR.darkBrown, 3],
      ])
    : weighted(r, [
        [HAIR.black, 2],
        [HAIR.darkBrown, 3],
        [HAIR.brown, 3],
        [HAIR.chestnut, 2],
        [HAIR.auburn, tone === 'fair' || tone === 'light' ? 1.2 : 0.3],
        [HAIR.red, tone === 'fair' ? 0.8 : 0],
        [HAIR.sandy, tone === 'fair' || tone === 'light' ? 1 : 0.2],
      ]);
  if (age > 0.75) hairColor = age > 0.9 ? HAIR.white : HAIR.grey;
  else if (age > 0.6 && chance(r, 0.5)) hairColor = HAIR.grey;
  const hair = o.woman
    ? weighted<NonNullable<Style['hair']>>(r, [
        ['bun', 3],
        ['braid', 3],
        ['long', 2],
        ['curly', darkSkin ? 3 : 1],
        ['tied', 1],
      ])
    : weighted<NonNullable<Style['hair']>>(r, [
        ['short', 3],
        ['cropped', 2],
        ['tied', 2.5],
        ['curly', darkSkin ? 3 : 1],
        ['long', 1],
        ['bald', age > 0.5 ? 2.5 : 0.3],
      ]);
  const beard =
    o.beard === false || o.woman
      ? 'none'
      : weighted<NonNullable<Style['beard']>>(r, [
          ['none', 3],
          ['stubble', 3],
          ['moustache', 1.5],
          ['goatee', 1.2],
          ['full', age > 0.3 ? 2 : 0.6],
          ['braided', 0.3],
        ]);
  // no fair-haired ponytails: tied-back hair comes in darker shades
  if (hair === 'tied' && (hairColor === HAIR.sandy || hairColor === HAIR.red)) hairColor = HAIR.brown;
  return { kind: 'human', skin, hair, hairColor, beard };
}

const LINEN = [0xe6ddc8, 0xd8ceb6, 0xcfc3a6, 0xe8e2d4, 0xc8bca0];
const DYED = [0x7a8a9a, 0x9a8a6a, 0x6a7a5a, 0xa89878, 0x8a6a5a];
const STRIPE = [0x22304e, 0x6e1e1a, 0x1e3a30, 0x2a2a2e];
const SLOPS = [0x3a3428, 0x4a4436, 0x2a2e36, 0x5a5040, 0x6a6250, 0xb8ae96];
const SASH = [0x8a1e1a, 0x1e3a6a, 0xa86a1a, 0x2a5a3a, 0x6a1e4a, 0x1a1a1e];
const RICH = [0x5a1a22, 0x1e3a2a, 0x1e2440, 0x3a1e3a, 0x4a3018, 0x2a2a30];
const FACING = [0xb08a40, 0x8a6a2a, 0x2a1a14, 0x6a1a1a, 0x1e2a3a];
const MADRAS = [0xc8501e, 0xd8a020, 0x2a6a8a, 0x8a2a4a, 0x3a7a4a, 0xa83a2a, 0x5a3a8a];
const BRIGHT_SCARF = [0xc8281e, 0xd8a020, 0x1e5a9a, 0xe8e0d0, 0x2a7a5a, 0xa8286a];
const PARROTS = [0x2a9a3a, 0xc8201a, 0x1e6ac8, 0x3aa83a];

/** A common sailor: slops (wide trousers) or rolled ones, a plain or striped shirt, bare feet, a cap or a kerchief. */
export function sailor(seed: number): Style {
  const r = rand(seed, 1);
  const f = face(r, { age: r() * 0.8 });
  const legs = weighted<NonNullable<Style['legs']>>(r, [
    ['wide', 4],
    ['rolled', 3],
    ['trousers', 1.5],
  ]);
  const hat = weighted<HatKind>(r, [
    ['knit', 3],
    ['bandana', 3],
    ['none', 3],
    ['straw', 1],
    ['tricorn', 0.6],
  ]);
  return {
    ...f,
    jacket: 0x2a3a5a,
    trousers: pick(r, SLOPS),
    shirt: chance(r, 0.6) ? pick(r, LINEN) : pick(r, DYED),
    stripe: chance(r, 0.35) ? pick(r, STRIPE) : undefined,
    rolled: chance(r, 0.6),
    waistcoat: chance(r, 0.25) ? pick(r, [0x3a2a1e, 0x2a3446, 0x5a1e1a, 0x4a4436]) : undefined,
    sash: chance(r, 0.4) ? pick(r, SASH) : undefined,
    legs,
    feet: legs === 'trousers' ? pick(r, ['shoes', 'boots', 'bare'] as const) : chance(r, 0.85) ? 'bare' : 'shoes',
    hat,
    hatColor: hat === 'knit' ? pick(r, [0x8a1e1a, 0x22304e, 0x3a3a36, 0x6a5a3a]) : hat === 'bandana' ? pick(r, BRIGHT_SCARF) : hat === 'straw' ? 0xc8a868 : 0x1e1a18,
    band: hat === 'bandana' && chance(r, 0.5) ? 0xf0e8d8 : undefined,
    earring: chance(r, 0.3),
    pipe: chance(r, 0.1),
    scar: chance(r, 0.12),
    patch: chance(r, 0.05) ? pick(r, ['L', 'R'] as const) : undefined,
    peg: chance(r, 0.04) ? pick(r, ['L', 'R'] as const) : undefined,
  };
}

/** A pirate captain: a long coat in a rich colour, a waistcoat, boots, a cocked hat, a cutlass and a pistol. */
export function pirateCaptain(seed: number): Style {
  const r = rand(seed, 2);
  const woman = chance(r, 0.2);
  const f = face(r, { age: 0.25 + r() * 0.6, woman });
  if (woman) f.hair = pick(r, ['braid', 'long', 'tied'] as const);
  else f.beard = weighted<NonNullable<Style['beard']>>(r, [
    ['full', 3],
    ['goatee', 2],
    ['moustache', 2],
    ['braided', 1.2],
    ['stubble', 1],
  ]);
  const coat = pick(r, RICH);
  const hat = weighted<HatKind>(r, [
    ['captain', 4],
    ['tricorn', 3],
    ['bandana', 1],
  ]);
  return {
    ...f,
    coat: 'frock',
    jacket: coat,
    facings: pick(r, FACING),
    trousers: pick(r, [0x2a2420, 0x3a3428, 0xc8bca0, 0x1e1a1e]),
    shirt: pick(r, LINEN),
    waistcoat: pick(r, [0x8a6a2a, 0x6a1e1a, 0x2a2a30, 0xc8b88a, 0x3a5a3a]),
    sash: chance(r, 0.5) ? pick(r, SASH) : undefined,
    legs: chance(r, 0.6) ? 'breeches' : 'trousers',
    stockings: pick(r, [0xe0d8c8, 0x2a2a2e, 0x8a8478]),
    feet: 'boots',
    hat,
    hatColor: hat === 'bandana' ? pick(r, BRIGHT_SCARF) : pick(r, [0x1a1614, 0x2a2018, 0x3a2a20]),
    band: hat === 'captain' ? pick(r, [0xe8e2d8, 0xc8281e, 0x2a6ac8, 0x1a1a1a]) : undefined,
    cutlass: true,
    pistol: chance(r, 0.8),
    spyglass: chance(r, 0.4),
    earring: chance(r, 0.45),
    patch: chance(r, 0.2) ? pick(r, ['L', 'R'] as const) : undefined,
    scar: chance(r, 0.25),
    hook: chance(r, 0.12) ? 'R' : undefined,
    peg: chance(r, 0.08) ? 'L' : undefined,
    parrot: chance(r, 0.35) ? pick(r, PARROTS) : undefined,
  };
}

/** A shipwright or carpenter: rolled sleeves, a leather waistcoat or a long apron, sturdy shoes or boots. */
export function shipwright(seed: number): Style {
  const r = rand(seed, 3);
  const f = face(r, { age: 0.2 + r() * 0.8 });
  const apronOn = chance(r, 0.55);
  return {
    ...f,
    jacket: 0x3a2a1e,
    trousers: pick(r, SLOPS),
    shirt: pick(r, [...LINEN, ...DYED]),
    rolled: true,
    waistcoat: !apronOn || chance(r, 0.3) ? pick(r, [0x5a3a22, 0x6a4a2a, 0x3a2a1e]) : undefined,
    apron: apronOn ? pick(r, [0x6a4a2a, 0x8a7a5a, 0xb8ac90]) : undefined,
    legs: 'trousers',
    feet: chance(r, 0.6) ? 'boots' : 'shoes',
    hat: weighted<HatKind>(r, [
      ['none', 3],
      ['knit', 2],
      ['straw', 1.5],
    ]),
    hatColor: pick(r, [0x6a5a3a, 0x3a3a36, 0x8a1e1a]),
    pipe: chance(r, 0.2),
  };
}

/** A soldier of the island's old fort, in its own invented uniform: slate-teal coat, ochre facings, buff belts. */
export function soldier(seed: number, officer = false): Style {
  const r = rand(seed, 4);
  const f = face(r, { age: 0.1 + r() * 0.6 });
  if (f.beard === 'full' || f.beard === 'braided' || f.beard === 'goatee') f.beard = chance(r, 0.5) ? 'moustache' : 'stubble';
  if (f.hair === 'long' || f.hair === 'curly') f.hair = 'tied';
  return {
    ...f,
    coat: 'uniform',
    jacket: 0x2e5a5e,
    facings: 0xc89a3a,
    trousers: 0xd8ccb0,
    shirt: 0xe8e2d4,
    waistcoat: 0xd8ccb0,
    legs: 'breeches',
    stockings: 0xe8e2d4,
    feet: officer ? 'boots' : 'shoes',
    hat: officer ? 'tricorn' : 'bicorne',
    hatColor: 0x1a1614,
    band: 0xc89a3a,
    cutlass: officer,
    pistol: officer,
  };
}

/** Tavern folk: a keeper in waistcoat and apron, or a serving woman in bodice, skirts, apron and headscarf. */
export function tavernFolk(seed: number): Style {
  const r = rand(seed, 5);
  const woman = chance(r, 0.5);
  if (woman) {
    const f = face(r, { woman: true });
    const hat = weighted<HatKind>(r, [
      ['headscarf', 3],
      ['none', 2],
    ]);
    return {
      ...f,
      jacket: 0,
      trousers: 0,
      shirt: pick(r, LINEN),
      dress: pick(r, [0x6a2a2a, 0x3a4a5a, 0x5a4a2a, 0x2a4a3a, 0x7a5a3a, ...MADRAS.slice(0, 3)]),
      ruffle: chance(r, 0.5) ? pick(r, [0x8a7a5a, 0xb8ac90, 0x3a3a3e]) : undefined,
      apron: pick(r, [0xe8e0d0, 0xd8ceb6, 0xb8ac90]),
      shawl: chance(r, 0.25) ? pick(r, [0x8a2a1a, 0x3a4a6a, 0x6a5a3a]) : undefined,
      feet: chance(r, 0.6) ? 'shoes' : 'bare',
      hat,
      hatColor: pick(r, BRIGHT_SCARF),
      band: chance(r, 0.4) ? 0xf0e8d8 : undefined,
      earring: chance(r, 0.3),
    };
  }
  const f = face(r, { age: 0.3 + r() * 0.7 });
  return {
    ...f,
    jacket: 0x3a2a1e,
    trousers: pick(r, SLOPS),
    shirt: pick(r, LINEN),
    rolled: chance(r, 0.7),
    waistcoat: pick(r, [0x5a1e1a, 0x2a3446, 0x3a2a1e, 0x4a4a2a]),
    apron: pick(r, [0xe8e0d0, 0xd8ceb6]),
    legs: chance(r, 0.5) ? 'breeches' : 'trousers',
    stockings: 0xd8d0c0,
    feet: 'shoes',
    hat: chance(r, 0.2) ? 'knit' : 'none',
    hatColor: 0x6a1e1a,
    pipe: chance(r, 0.15),
  };
}

/** A fisher: a wide straw hat, trousers rolled to the shin, bare feet; or a fishwife in headscarf and skirts. */
export function fisher(seed: number): Style {
  const r = rand(seed, 6);
  if (chance(r, 0.3)) {
    const f = face(r, { woman: true });
    return {
      ...f,
      jacket: 0,
      trousers: 0,
      shirt: pick(r, LINEN),
      dress: pick(r, [0x4a5a6a, 0x6a5a4a, 0x3a5a5a, ...MADRAS.slice(2, 5)]),
      apron: chance(r, 0.6) ? pick(r, [0xb8ac90, 0x8a7a5a]) : undefined,
      feet: 'bare',
      hat: chance(r, 0.5) ? 'straw' : 'headscarf',
      hatColor: chance(r, 0.5) ? 0xc8a868 : pick(r, BRIGHT_SCARF),
    };
  }
  const f = face(r);
  return {
    ...f,
    jacket: 0x3a2a1e,
    trousers: pick(r, [...SLOPS, 0x8a7a5a]),
    shirt: pick(r, [...LINEN, ...DYED]),
    stripe: chance(r, 0.15) ? pick(r, STRIPE) : undefined,
    rolled: true,
    legs: 'rolled',
    feet: 'bare',
    hat: weighted<HatKind>(r, [
      ['straw', 4],
      ['bandana', 1],
      ['none', 1],
    ]),
    hatColor: chance(r, 0.6) ? pick(r, [0xc8a868, 0xb89858, 0xd8b878]) : pick(r, BRIGHT_SCARF),
    band: chance(r, 0.4) ? pick(r, [0x8a1e1a, 0x22304e, 0x2a1a12]) : undefined,
    pipe: chance(r, 0.15),
  };
}

/** A market woman: a bright madras skirt and headscarf, an apron, perhaps a shawl. */
export function marketWoman(seed: number): Style {
  const r = rand(seed, 7);
  const f = face(r, { woman: true });
  return {
    ...f,
    jacket: 0,
    trousers: 0,
    shirt: pick(r, LINEN),
    dress: pick(r, MADRAS),
    ruffle: pick(r, [...MADRAS, 0xe8e0d0]),
    apron: chance(r, 0.7) ? pick(r, [0xe8e0d0, 0xd8ceb6, 0xd8a020]) : undefined,
    shawl: chance(r, 0.3) ? pick(r, MADRAS) : undefined,
    feet: chance(r, 0.6) ? 'bare' : 'shoes',
    hat: chance(r, 0.8) ? 'headscarf' : 'straw',
    hatColor: pick(r, BRIGHT_SCARF),
    band: chance(r, 0.5) ? 0xf0e8d8 : undefined,
    earring: chance(r, 0.6),
  };
}

/** A smuggler: dark, worn clothes, a faded long coat or a waistcoat, boots, a kerchief, a pistol in the sash. */
export function smuggler(seed: number): Style {
  const r = rand(seed, 8);
  const f = face(r, { age: 0.2 + r() * 0.6 });
  const coat = chance(r, 0.5);
  return {
    ...f,
    coat: coat ? 'frock' : undefined,
    jacket: pick(r, [0x3a3026, 0x2a2a26, 0x4a3a2a]),
    facings: pick(r, [0x2a2420, 0x3a3026]),
    trousers: pick(r, [0x2a2620, 0x3a3428]),
    shirt: pick(r, [0xb8ac90, 0x8a8070, 0xc8bca0]),
    waistcoat: !coat ? pick(r, [0x2a2420, 0x3a2a1e]) : undefined,
    sash: pick(r, [0x1a1a1e, 0x5a1a1a, 0x2a3a2a]),
    legs: 'trousers',
    feet: 'boots',
    hat: weighted<HatKind>(r, [
      ['bandana', 2],
      ['tricorn', 2],
      ['none', 1],
    ]),
    hatColor: pick(r, [0x1a1614, 0x3a1a1a, 0x2a2a30]),
    pistol: true,
    cutlass: chance(r, 0.4),
    scar: chance(r, 0.4),
    earring: chance(r, 0.4),
  };
}

/** A child of the harbour: barefoot, in a shirt and rolled trousers or a little skirt. */
export function harbourChild(seed: number): Style {
  const r = rand(seed, 9);
  const girl = chance(r, 0.5);
  const f = face(r, { age: 0, beard: false, woman: girl });
  if (!girl) f.hair = pick(r, ['short', 'curly', 'cropped', 'short'] as const);
  return {
    ...f,
    child: true,
    jacket: 0,
    trousers: pick(r, SLOPS),
    shirt: pick(r, [...LINEN, ...DYED]),
    dress: girl ? pick(r, MADRAS) : undefined,
    rolled: true,
    legs: 'rolled',
    feet: 'bare',
    hat: chance(r, 0.25) ? (girl ? 'headscarf' : 'knit') : 'none',
    hatColor: pick(r, BRIGHT_SCARF),
  };
}

/** Every kind of person, by name: LOOKS.sailor(seed) and so on. */
export const LOOKS = { sailor, pirateCaptain, shipwright, soldier, tavernFolk, fisher, marketWoman, smuggler, harbourChild };
export type LookKind = keyof typeof LOOKS;

/** A mixed crowd: n people of the given kinds (all kinds by default), seeded. */
export function mixedCrowd(n: number, seed: number, kinds: LookKind[] = Object.keys(LOOKS) as LookKind[]): Style[] {
  const r = rand(seed, 10);
  return Array.from({ length: n }, (_, i) => LOOKS[pick(r, kinds)](seed * 131 + i * 7919));
}
