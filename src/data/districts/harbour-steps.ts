import type { DistrictDef } from '../types';

/**
 * Harbour Steps: the tutorial district. Five beats, top of the steps down to the harbour.
 *
 *   1  Bell Lane         one sluice: water pours down into the leat.
 *   2  Rope Walk         two gates in a chain: water steps down a terrace, then out.
 *   3  Lantern Square    sills: the big sluice only drains to its lip; the low culvert does the rest.
 *   4  The Quay          sea level: the sea takes the water only down to its own level. Close the sea
 *                        gate off, then let the last of it into the cistern.
 *   5  Harbour Master    everything at once. The undercroft is not quite big enough, so the old dock must
 *                        be filled while the yard is still high, and then closed before it pours back.
 *
 * The leat is a stepped stone channel down the east edge. Each pool is held at its weir, so the leat
 * never runs dry: it is storage, and the beats above use it as a sink.
 */

// prettier-ignore
const map = [
  // 0123456789012345
    '################', //  0  the hill: chapel and gardens
    '################', //  1
    '7777bbbbbbbbbbii', //  2  Bell Lane                         | leat 1
    '7777bbbbbbbbbbii', //  3
    '7777bbbbbbbbbbii', //  4
    '66rrrrrrrrrrrrjj', //  5  Rope Walk                         | leat 2
    '66rrrrrrrrrrrrjj', //  6
    '5555nnnnnnnnnnjj', //  7  Net Loft Lane
    '5555nnnnnnnnnnjj', //  8
    '44444wwwllllllmm', //  9  Well Court · Lantern Square       | leat 3
    '44444wwwllllllmm', // 10
    '44444444llllllmm', // 11
    '44444444llllllmm', // 12
    '44444444yyyyyymm', // 13  Cooper's Yard
    '44444444yyyyyymm', // 14
    '3333333333333300', // 15                                    | leat 4
    '2pppp22ukkkk2200', // 16  Ropery Slip · undercroft · Custom House Steps
    'cpppp22ukkkk2200', // 17
    'cqqqq22uhhhhdd00', // 18  cistern · The Quay · Harbour Master's Yard · old dock
    'cqqqq22uhhhhdd00', // 19
    'cqqqq22uhhhhdd00', // 20
    '~~~~~~~~~~~~~~~~', // 21  the harbour
    '~~~~~~~~~~~~~~~~', // 22
    '~~~~~~~~~~~~~~~~', // 23
    '~~~~~~~~~~~~~~~~', // 24
    '~~~~~~~~~~~~~~~~', // 25
];

export const harbourSteps: DistrictDef = {
  id: 'harbour-steps',
  name: 'Harbour Steps',
  subtitle: 'where the town comes down to the sea',
  seaLevel: 1.0,
  base: -2.6,
  map,
  legend: {
    '#': { land: 7.6, surface: 'grass' },
    '7': { land: 7.3, surface: 'paving' },
    '6': { land: 6.3, surface: 'garden' },
    '5': { land: 5.5, surface: 'paving' },
    '4': { land: 4.9, surface: 'paving' },
    '3': { land: 3.6, surface: 'paving' },
    '2': { land: 2.6, surface: 'paving' },
    b: { basin: 'bell-lane' },
    r: { basin: 'rope-walk' },
    n: { basin: 'net-loft' },
    w: { basin: 'well-court' },
    l: { basin: 'lantern-square' },
    y: { basin: 'coopers-yard' },
    p: { basin: 'ropery' },
    q: { basin: 'quay' },
    c: { basin: 'cistern', cover: 2.3 },
    k: { basin: 'custom-house' },
    h: { basin: 'harbour-master' },
    d: { basin: 'old-dock' },
    u: { basin: 'undercroft', cover: 2.5 },
    i: { basin: 'leat-1' },
    j: { basin: 'leat-2' },
    m: { basin: 'leat-3' },
    '0': { basin: 'leat-4' },
    '~': { basin: 'sea' },
  },
  basins: [
    // The leat: storage pools, each held at its weir.
    { id: 'leat-1', name: 'Leat, top pool', kind: 'storage', floor: 5.0, level: 5.6, rim: 6.4, surface: 'channel' },
    { id: 'leat-2', name: 'Leat, second pool', kind: 'storage', floor: 3.4, level: 3.9, rim: 4.8, surface: 'channel' },
    { id: 'leat-3', name: 'Leat, third pool', kind: 'storage', floor: 1.6, level: 2.1, rim: 3.0, surface: 'channel' },
    { id: 'leat-4', name: 'Leat, harbour pool', kind: 'storage', floor: 0.4, level: 1.3, rim: 2.2, surface: 'channel' },
    // Beat 1
    { id: 'bell-lane', name: 'Bell Lane', kind: 'street', floor: 6.0, level: 6.9, rim: 7.1, surface: 'cobbles' },
    // Beat 2
    { id: 'rope-walk', name: 'Rope Walk', kind: 'street', floor: 5.0, level: 5.8, rim: 6.0, surface: 'flags' },
    { id: 'net-loft', name: 'Net Loft Lane', kind: 'street', floor: 4.2, level: 4.9, rim: 5.6, surface: 'cobbles' },
    // Beat 3
    { id: 'well-court', name: 'Well Court', kind: 'street', floor: 3.6, level: 4.4, rim: 4.6, surface: 'flags' },
    { id: 'lantern-square', name: 'Lantern Square', kind: 'street', floor: 3.0, level: 4.4, rim: 4.6, surface: 'flags' },
    { id: 'coopers-yard', name: "Cooper's Yard", kind: 'street', floor: 2.2, level: 2.9, rim: 4.2, surface: 'cobbles' },
    // Beat 4
    { id: 'ropery', name: 'Ropery Slip', kind: 'street', floor: 1.4, level: 2.0, rim: 2.2, surface: 'planks' },
    { id: 'quay', name: 'The Quay', kind: 'street', floor: 0.6, level: 2.0, rim: 2.2, surface: 'stone' },
    { id: 'cistern', name: 'Quay cistern', kind: 'storage', floor: -0.7, level: -0.7, rim: 2.2, surface: 'stone' },
    // Beat 5
    { id: 'custom-house', name: 'Custom House Steps', kind: 'street', floor: 1.6, level: 2.2, rim: 2.4, surface: 'flags' },
    { id: 'harbour-master', name: "Harbour Master's Yard", kind: 'street', floor: 0.3, level: 2.2, rim: 2.4, surface: 'cobbles' },
    { id: 'old-dock', name: 'Old dry dock', kind: 'storage', floor: 0.5, level: 0.5, rim: 2.4, surface: 'stone' },
    { id: 'undercroft', name: 'Undercroft', kind: 'storage', floor: -1.1, level: -1.1, rim: 2.4, surface: 'stone' },
    // The harbour.
    { id: 'sea', name: 'The harbour', kind: 'sea', floor: -1.6, level: 1.0, rim: 99, surface: 'seabed' },
  ],
  connections: [
    // Weirs: always open.
    { id: 'leat-weir-1', name: 'Leat weir', a: 'leat-1', b: 'leat-2', sill: 5.6, kind: 'weir', at: [14, 4], side: 's', width: 2, rate: 2 },
    { id: 'leat-weir-2', name: 'Leat weir', a: 'leat-2', b: 'leat-3', sill: 3.9, kind: 'weir', at: [14, 8], side: 's', width: 2, rate: 2 },
    { id: 'leat-weir-3', name: 'Leat weir', a: 'leat-3', b: 'leat-4', sill: 2.1, kind: 'weir', at: [14, 14], side: 's', width: 2, rate: 2 },
    { id: 'leat-outfall', name: 'Leat outfall', a: 'leat-4', b: 'sea', sill: 1.3, kind: 'weir', at: [14, 20], side: 's', width: 2, rate: 2 },
    // Beat 1
    { id: 'bell-sluice', name: 'Bell Lane sluice', a: 'bell-lane', b: 'leat-1', sill: 6.0, kind: 'gate', at: [13, 3], side: 'e', rate: 1.6 },
    // Beat 2
    { id: 'rope-steps', name: 'Rope Walk step gate', a: 'rope-walk', b: 'net-loft', sill: 5.0, kind: 'gate', at: [8, 6], side: 's', rate: 1.4 },
    { id: 'net-loft-sluice', name: 'Net Loft sluice', a: 'net-loft', b: 'leat-2', sill: 4.2, kind: 'gate', at: [13, 8], side: 'e', rate: 1.6 },
    // Beat 3
    { id: 'well-gate', name: 'Well Court gate', a: 'well-court', b: 'lantern-square', sill: 3.6, kind: 'gate', at: [7, 10], side: 'e' },
    { id: 'square-sluice', name: 'Great square sluice', a: 'lantern-square', b: 'leat-3', sill: 3.8, kind: 'gate', at: [13, 10], side: 'e', rate: 1.8, width: 0.9 },
    { id: 'square-culvert', name: 'Low culvert', a: 'lantern-square', b: 'coopers-yard', sill: 3.0, kind: 'gate', at: [10, 12], side: 's', rate: 1.2 },
    { id: 'coopers-drain', name: "Cooper's drain", a: 'coopers-yard', b: 'leat-3', sill: 2.2, kind: 'gate', at: [13, 14], side: 'e', rate: 1.4 },
    // Beat 4
    { id: 'ropery-gate', name: 'Ropery gate', a: 'ropery', b: 'quay', sill: 1.4, kind: 'gate', at: [2, 17], side: 's' },
    { id: 'quay-sea', name: 'Quay sea gate', a: 'quay', b: 'sea', sill: 0.6, kind: 'gate', at: [3, 20], side: 's', rate: 1.8, width: 0.9 },
    { id: 'cistern-gate', name: 'Cistern hatch', a: 'quay', b: 'cistern', sill: 0.6, kind: 'gate', at: [1, 19], side: 'w' },
    // Beat 5
    { id: 'custom-steps', name: 'Custom House gate', a: 'custom-house', b: 'harbour-master', sill: 1.6, kind: 'gate', at: [10, 17], side: 's' },
    { id: 'harbour-sea', name: 'Harbour sea gate', a: 'harbour-master', b: 'sea', sill: 0.3, kind: 'gate', at: [9, 20], side: 's', rate: 1.8, width: 0.9 },
    { id: 'dock-gate', name: 'Dry dock gate', a: 'harbour-master', b: 'old-dock', sill: 0.5, kind: 'gate', at: [11, 19], side: 'e' },
    { id: 'undercroft-gate', name: 'Undercroft hatch', a: 'harbour-master', b: 'undercroft', sill: 0.3, kind: 'gate', at: [8, 19], side: 'w' },
  ],
  beats: [
    {
      id: 'bell-lane',
      name: 'Bell Lane',
      caption: 'Tap the sluice gate. Water always runs downhill.',
      streets: ['bell-lane'],
      gates: ['bell-sluice'],
      tutorial: true,
      focus: { x: 9, z: 3.5, zoom: 1.6 },
    },
    {
      id: 'rope-walk',
      name: 'Rope Walk',
      caption: 'Water can step down a terrace, and then on again.',
      streets: ['rope-walk', 'net-loft'],
      gates: ['rope-steps', 'net-loft-sluice'],
      tutorial: true,
      focus: { x: 8.5, z: 7, zoom: 1.5 },
    },
    {
      id: 'lantern-square',
      name: 'Lantern Square',
      caption: 'Water only falls as far as a gate’s lip.',
      streets: ['well-court', 'lantern-square', 'coopers-yard'],
      gates: ['well-gate', 'square-sluice', 'square-culvert', 'coopers-drain'],
      focus: { x: 9.5, z: 11.5, zoom: 1.4 },
    },
    {
      id: 'quay',
      name: 'The Quay',
      caption: 'The sea takes water only down to its own level.',
      streets: ['ropery', 'quay'],
      gates: ['ropery-gate', 'quay-sea', 'cistern-gate'],
      focus: { x: 3, z: 18.5, zoom: 1.5 },
    },
    {
      id: 'harbour-master',
      name: "Harbour Master's Yard",
      caption: 'Some water must wait its turn.',
      streets: ['custom-house', 'harbour-master'],
      gates: ['custom-steps', 'harbour-sea', 'dock-gate', 'undercroft-gate'],
      focus: { x: 10, z: 18.5, zoom: 1.45 },
    },
  ],
  houses: [],
  props: [],
  villagers: [],
  waypoints: {},
  finale: [],
  foundObject: { letter: 'ada-1', at: [10, 19], label: "the harbour master's desk" },
  camera: {
    start: { x: 9, z: 3.5, zoom: 1.6 },
    overview: { x: 8, z: 13, zoom: 0.55 },
  },
};
