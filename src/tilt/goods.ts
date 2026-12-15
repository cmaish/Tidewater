import { GeoBuilder, mulberry } from '../render/geometry';
import { P, pick } from '../render/palette';
import { DYES, type Goods } from './table';

/** A pallet's footprint in world units, and the height it stands on. */
interface Spot {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  y: number;
}

interface GoodsKind {
  /** The end card's line when every stack stayed dry. */
  all: string;
  /** The word for the end card's count: "Flour kept dry: 2 of 3." */
  some: string;
  build(g: GeoBuilder, s: Spot, rand: () => number): void;
}

const BOOK = ['#8e3b32', '#2f5d4f', '#34507a', '#6b4b34', '#a5743a', '#5e3f5e', '#c6b28c'];

/** Rows and columns that fill a footprint with things about `size` across. */
function grid(s: Spot, sx: number, sz: number): { cols: number; rows: number; px: number; pz: number } {
  const cols = Math.max(1, Math.round((s.x1 - s.x0) / sx));
  const rows = Math.max(1, Math.round((s.z1 - s.z0) / sz));
  return { cols, rows, px: (s.x1 - s.x0) / cols, pz: (s.z1 - s.z0) / rows };
}

function sacks(g: GeoBuilder, s: Spot, rand: () => number, colours: string[], top: string, tall = 1): void {
  const { cols, rows, px, pz } = grid(s, 0.3, 0.34);
  for (let a = 0; a < cols; a++) for (let b = 0; b < rows; b++) {
    const x = s.x0 + (a + 0.5) * px;
    const z = s.z0 + (b + 0.5) * pz;
    g.puff(x, s.y + 0.11 * tall, z, 0.15, pick(colours, rand()), 0.62 * tall, 0.12, Math.floor(rand() * 99), 1);
    if ((a + b) % 2 === 0) g.puff(x + 0.04, s.y + 0.3 * tall, z - 0.03, 0.14, top, 0.6 * tall, 0.12, Math.floor(rand() * 99), 1);
  }
}

export const GOODS: Record<Goods, GoodsKind> = {
  flour: {
    all: 'Every sack of flour kept dry.',
    some: 'Flour',
    build: (g, s, rand) => sacks(g, s, rand, ['#d8c49c', '#cdb68c'], '#ddcba6'),
  },
  malt: {
    all: 'Every sack of malt kept dry.',
    some: 'Malt',
    build: (g, s, rand) => sacks(g, s, rand, ['#b38a58', '#a77d4d', '#c09a66'], '#c7a271', 1.1),
  },
  cloth: {
    all: 'Every bolt of cloth kept dry.',
    some: 'Cloth',
    build(g, s, rand) {
      // Rolls lying along x, a row of them with a second row resting in the gaps.
      const R = 0.105;
      const rows = Math.max(1, Math.round((s.z1 - s.z0) / (R * 2.3)));
      const pitch = (s.z1 - s.z0) / rows;
      for (let b = 0; b < rows; b++) g.log(s.x0 + 0.03 + rand() * 0.08, s.x1 - 0.03 - rand() * 0.08, s.y + R, s.z0 + (b + 0.5) * pitch, R, pick(DYES, rand()), 10);
      const lift = Math.sqrt(Math.max(0, 4 * R * R - (pitch * pitch) / 4));
      for (let b = 0; b < rows - 1; b++) g.log(s.x0 + 0.1, s.x1 - 0.1 - rand() * 0.1, s.y + R + lift, s.z0 + (b + 1) * pitch, R, pick(DYES, rand()), 10);
    },
  },
  hay: {
    all: 'Every bale of hay kept dry.',
    some: 'Hay',
    build(g, s, rand) {
      // Bales laid like bricks, two courses, with their twine.
      const { cols, rows, px, pz } = grid(s, 0.4, 0.24);
      for (let layer = 0; layer < 2; layer++) {
        const off = layer ? px / 2 : 0;
        for (let a = 0; a < cols - layer; a++) for (let b = 0; b < rows; b++) {
          const x0 = s.x0 + a * px + off + 0.015, x1 = x0 + px - 0.03;
          const z0 = s.z0 + b * pz + 0.015, z1 = z0 + pz - 0.03;
          const y0 = s.y + layer * 0.2;
          const c = pick(['#d8b65e', '#cfad55', '#e0c06c', '#c9a74e'], rand());
          g.box(x0, y0, z0, x1, y0 + 0.19, z1, c, { top: '#e6c975' });
          for (const f of [0.3, 0.7]) {
            const x = x0 + (x1 - x0) * f;
            g.box(x - 0.008, y0 - 0.002, z0 - 0.004, x + 0.008, y0 + 0.192, z1 + 0.004, '#8c6a3c', { faces: [false, false, true, false, true, true] });
          }
        }
      }
    },
  },
  paper: {
    all: 'Every ream of paper kept dry.',
    some: 'Paper',
    build(g, s, rand) {
      // Piles of reams in brown wrappers, a few sheets loose on top.
      const { cols, rows, px, pz } = grid(s, 0.32, 0.3);
      for (let a = 0; a < cols; a++) for (let b = 0; b < rows; b++) {
        const cx = s.x0 + (a + 0.5) * px, cz = s.z0 + (b + 0.5) * pz;
        const n = 3 + Math.floor(rand() * 3);
        let y = s.y;
        for (let k = 0; k < n; k++) {
          const j = (rand() - 0.5) * 0.03;
          const wrap = k % 2 === 0;
          g.box(cx - 0.12 + j, y, cz - 0.09 - j, cx + 0.12 + j, y + 0.07, cz + 0.09 - j, wrap ? pick(['#c9a57a', '#bf9a6c'], rand()) : '#f3eee2', { top: wrap ? '#d4b289' : '#fbf8f0' });
          y += 0.072;
        }
      }
    },
  },
  tea: {
    all: 'Every chest of tea kept dry.',
    some: 'Tea',
    build(g, s, rand) {
      const { cols, rows, px, pz } = grid(s, 0.3, 0.3);
      const chest = (cx: number, y: number, cz: number) => {
        const h = 0.24;
        g.box(cx - 0.12, y, cz - 0.12, cx + 0.12, y + h, cz + 0.12, pick(['#9a6b43', '#8a5d3a', '#a7774b'], rand()), { top: '#b8875a' });
        g.box(cx - 0.123, y + h * 0.45, cz - 0.123, cx + 0.123, y + h * 0.55, cz + 0.123, '#5b4030', { faces: [true, true, false, false, true, true] });
        g.box(cx - 0.05, y + h * 0.62, cz + 0.12, cx + 0.05, y + h * 0.85, cz + 0.124, '#e6d6b0', { faces: [false, false, false, false, true, false] });
      };
      for (let a = 0; a < cols; a++) for (let b = 0; b < rows; b++) chest(s.x0 + (a + 0.5) * px, s.y, s.z0 + (b + 0.5) * pz);
      for (let a = 0; a < cols - 1; a++) for (let b = 0; b < rows; b += 2) chest(s.x0 + (a + 1) * px, s.y + 0.245, s.z0 + (b + 0.5) * pz);
    },
  },
  wool: {
    all: 'Every fleece kept dry.',
    some: 'Wool',
    build(g, s, rand) {
      const { cols, rows, px, pz } = grid(s, 0.32, 0.32);
      for (let a = 0; a < cols; a++) for (let b = 0; b < rows; b++) {
        const x = s.x0 + (a + 0.5) * px, z = s.z0 + (b + 0.5) * pz;
        const c = pick(['#f1ebdd', '#e8dfcc', '#ded4c0', '#f6f1e6', '#b9b2a6'], rand());
        g.puff(x, s.y + 0.1, z, 0.17, c, 0.55, 0.22, Math.floor(rand() * 99), 2);
        if (rand() < 0.6) g.puff(x + 0.03, s.y + 0.27, z + 0.02, 0.14, '#f3eee3', 0.6, 0.22, Math.floor(rand() * 99), 2);
      }
    },
  },
  salt: {
    all: 'Every tub of salt kept dry.',
    some: 'Salt',
    build(g, s, rand) {
      // Wooden tubs heaped with salt, and a few white sacks.
      const { cols, rows, px, pz } = grid(s, 0.3, 0.3);
      for (let a = 0; a < cols; a++) for (let b = 0; b < rows; b++) {
        const x = s.x0 + (a + 0.5) * px, z = s.z0 + (b + 0.5) * pz;
        if ((a + b) % 3 === 2) {
          g.puff(x, s.y + 0.1, z, 0.14, '#efece4', 0.65, 0.1, Math.floor(rand() * 99), 1);
          continue;
        }
        g.cylinder(x, s.y, z, 0.12, 0.2, P.wood, 10, '#f7f5ef');
        g.cylinder(x, s.y + 0.05, z, 0.125, 0.025, P.iron, 10);
        g.puff(x, s.y + 0.2, z, 0.1, '#fbfaf6', 0.45, 0.06, Math.floor(rand() * 99), 1);
      }
    },
  },
  books: {
    all: 'Every book kept dry.',
    some: 'Books',
    build(g, s, rand) {
      // Stacks of books, spines out, in piles of different heights.
      const { cols, rows, px, pz } = grid(s, 0.28, 0.24);
      for (let a = 0; a < cols; a++) for (let b = 0; b < rows; b++) {
        const cx = s.x0 + (a + 0.5) * px, cz = s.z0 + (b + 0.5) * pz;
        let y = s.y;
        const n = 3 + Math.floor(rand() * 4);
        for (let k = 0; k < n; k++) {
          const w = 0.09 + rand() * 0.03, d = 0.07 + rand() * 0.025, h = 0.035 + rand() * 0.025;
          const j = (rand() - 0.5) * 0.03;
          g.box(cx - w + j, y, cz - d, cx + w + j, y + h, cz + d, pick(BOOK, rand()), { top: '#efe6d2' });
          y += h;
        }
      }
    },
  },
  cargo: {
    all: 'Every crate of cargo kept dry.',
    some: 'Cargo',
    build(g, s, rand) {
      const { cols, rows, px, pz } = grid(s, 0.32, 0.32);
      for (let a = 0; a < cols; a++) for (let b = 0; b < rows; b++) {
        const x = s.x0 + (a + 0.5) * px, z = s.z0 + (b + 0.5) * pz;
        if ((a * 3 + b) % 4 === 1) {
          g.cylinder(x, s.y, z, 0.12, 0.3, '#7d5a3c', 10, '#8f6a48');
          for (const f of [0.2, 0.8]) g.cylinder(x, s.y + 0.3 * f - 0.012, z, 0.124, 0.024, P.iron, 10);
          continue;
        }
        const h = 0.22 + rand() * 0.08;
        g.box(x - 0.13, s.y, z - 0.13, x + 0.13, s.y + h, z + 0.13, pick(['#a07850', '#b08a5e', '#94704a'], rand()), { top: '#c09a6c' });
        if (rand() < 0.5) g.box(x - 0.1, s.y + h, z - 0.1, x + 0.1, s.y + h + 0.18, z + 0.1, pick(['#b08a5e', '#a07850'], rand()), { top: '#c4a073' });
      }
    },
  },
};

/** The goods for one store, on a wooden pallet. */
export function buildGoods(kind: Goods, s: Spot, seed: number): GeoBuilder {
  const g = new GeoBuilder();
  g.kind = 2;
  g.box(s.x0, s.y, s.z0, s.x1, s.y + 0.06, s.z1, P.wood);
  GOODS[kind].build(g, { ...s, y: s.y + 0.06 }, mulberry(seed));
  return g;
}
