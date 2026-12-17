import type { SceneInfo } from '../scene';

/**
 * The six dioramas, in the order of the day they show: the market opening at dawn, the palenque at sundown,
 * the canal at dusk, the harbour at night, the cinema's late show in the rain, and the vigil at midnight.
 * Each loads only when it is opened.
 */
export const SCENES: SceneInfo[] = [
  {
    id: 'mercado',
    title: 'Mercado del Alba',
    subtitle: 'the flower market, opening at dawn',
    veil: 'unloading the marigolds…',
    load: () => import('./mercado').then((m) => m.build),
  },
  {
    id: 'palenque',
    title: 'Palenque de la Loma',
    subtitle: 'roasting agave as the sun goes down',
    veil: 'stoking the roasting pit…',
    load: () => import('./palenque').then((m) => m.build),
  },
  {
    id: 'canal',
    title: 'Canal de las Flores',
    subtitle: 'painted boats on the canal at dusk',
    veil: 'lighting the lanterns…',
    load: () => import('./canal').then((m) => m.build),
  },
  {
    id: 'puerto',
    title: 'La Última Ola',
    subtitle: 'a tiny harbour on the Night of the Dead',
    veil: 'lighting the candles…',
    load: () => import('./puerto').then((m) => m.build),
  },
  {
    id: 'cine',
    title: 'Cine Lucero',
    subtitle: 'rain on the boulevard, and the late show',
    veil: 'warming up the marquee…',
    load: () => import('./cine').then((m) => m.build),
  },
  {
    id: 'velacion',
    title: 'La Velación',
    subtitle: 'a candlelit vigil in the hillside cemetery',
    veil: 'keeping the vigil…',
    load: () => import('./velacion').then((m) => m.build),
  },
];

/** The scene a first visit opens on. */
export const DEFAULT_SCENE = 'puerto';
