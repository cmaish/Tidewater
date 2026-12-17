import type { SceneInfo } from '../../../animas/src/scene';

/**
 * The six islands of Rumbline, in the order of the day they show: salvage on the reef at sunrise, careening in
 * the morning, the shipyard at noon, the stilt tavern in the late afternoon, the fort's evening gun at sunset, and
 * smugglers in the mangroves by moonlight. Each loads only when it is opened.
 */
export const SCENES: SceneInfo[] = [
  {
    id: 'wreck',
    title: 'The Gilded Gull',
    subtitle: 'salvage on the reef at sunrise',
    veil: 'waiting for the tide to turn…',
    load: () => import('./wreck').then((m) => m.build),
  },
  {
    id: 'careen',
    title: 'Careen Cove',
    subtitle: 'a brig hauled over to scrape her hull',
    veil: 'heaving her over…',
    load: () => import('./careen').then((m) => m.build),
  },
  {
    id: 'shipyard',
    title: 'Tallow Point',
    subtitle: 'a new sloop on the slipway at noon',
    veil: 'steaming the planks…',
    load: () => import('./shipyard').then((m) => m.build),
  },
  {
    id: 'stilts',
    title: 'The Barnacle & Bell',
    subtitle: 'a tavern on stilts over the lagoon',
    veil: 'hanging the lanterns…',
    load: () => import('./stilts').then((m) => m.build),
  },
  {
    id: 'fort',
    title: 'Fort Saltpetre',
    subtitle: 'the evening gun on the old headland',
    veil: 'loading the evening gun…',
    load: () => import('./fort').then((m) => m.build),
  },
  {
    id: 'mangrove',
    title: 'Lantern Creek',
    subtitle: 'smugglers in the mangroves by moonlight',
    veil: 'muffling the oars…',
    load: () => import('./mangrove').then((m) => m.build),
  },
  // Workbenches, reachable only by address: the islands' kit laid out, and the crew in a line-up.
  {
    id: 'kit',
    title: 'The Chandlery',
    subtitle: 'the islands kit, laid out on the bench',
    veil: 'laying out the kit…',
    hidden: true,
    load: () => import('./kit').then((m) => m.build),
  },
  {
    id: 'crew',
    title: 'The Muster',
    subtitle: 'every hand on deck, in a line-up',
    veil: 'mustering the crew…',
    hidden: true,
    load: () => import('./crew').then((m) => m.build),
  },
];

/** The scene a first visit opens on. */
export const DEFAULT_SCENE = 'stilts';
