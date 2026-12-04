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
      focus: { x: 11, z: 2.3, zoom: 0.95 },
    },
    {
      id: 'rope-walk',
      name: 'Rope Walk',
      caption: 'Water can step down a terrace, and then on again.',
      streets: ['rope-walk', 'net-loft'],
      gates: ['rope-steps', 'net-loft-sluice'],
      tutorial: true,
      focus: { x: 8.5, z: 6.8, zoom: 0.9 },
    },
    {
      id: 'lantern-square',
      name: 'Lantern Square',
      caption: 'Water only falls as far as a gate’s lip.',
      streets: ['well-court', 'lantern-square', 'coopers-yard'],
      gates: ['well-gate', 'square-sluice', 'square-culvert', 'coopers-drain'],
      focus: { x: 9.5, z: 11.5, zoom: 0.85 },
    },
    {
      id: 'quay',
      name: 'The Quay',
      caption: 'The sea takes water only down to its own level.',
      streets: ['ropery', 'quay'],
      gates: ['ropery-gate', 'quay-sea', 'cistern-gate'],
      focus: { x: 3.5, z: 18.5, zoom: 0.95 },
    },
    {
      id: 'harbour-master',
      name: "Harbour Master's Yard",
      caption: 'Some water must wait its turn.',
      streets: ['custom-house', 'harbour-master'],
      gates: ['custom-steps', 'harbour-sea', 'dock-gate', 'undercroft-gate'],
      focus: { x: 10, z: 18.5, zoom: 0.95 },
    },
  ],
  houses: [
    // The hill, above Bell Lane.
    { id: 'ringer', name: "the bell-ringer's house", at: [4.15, 0.15], size: [2.5, 1.7], height: 1.35, roof: 'gable', ridge: 'x', wall: '#f3eadb', roofColour: '#c8694b', shutters: '#7fae9c', front: 's', chimney: true, flowers: true, lit: true },
    { id: 'sailmaker', name: "the sailmaker's", at: [6.85, 0.2], size: [1.75, 1.65], height: 1.75, roof: 'hip', wall: '#e9c9a7', roofColour: '#d17a55', shutters: '#5e9b8b', front: 's', lit: true },
    { id: 'pell', name: 'Widow Pell’s house', at: [8.8, 0.15], size: [2.2, 1.6], height: 1.2, roof: 'gable', ridge: 'x', wall: '#d8e3e6', roofColour: '#5f7d95', shutters: '#c98a4b', front: 's', chimney: true, flowers: true },
    { id: 'lamplighter', name: "the lamplighter's", at: [11.2, 0.2], size: [1.55, 1.6], height: 1.6, roof: 'gable', ridge: 'z', wall: '#f0d3c0', roofColour: '#b85a40', shutters: '#8f6b8f', front: 's', flowers: true, lit: true },
    // West of Bell Lane.
    { id: 'chandlery', name: 'the chandlery', at: [0.15, 2.2], size: [2.1, 1.9], height: 1.3, roof: 'gable', ridge: 'z', wall: '#ecdcc0', roofColour: '#b8664c', shutters: '#7fae9c', front: 's', chimney: true, lit: true },
    // The net loft, above the lane it is named for.
    { id: 'net-loft', name: 'the net loft', at: [0.15, 7.1], size: [3.1, 1.7], height: 1.05, roof: 'gable', ridge: 'x', wall: '#cfe0d3', roofColour: '#7a96aa', shutters: '#8f6b8f', front: 's' },
    // Between the gardens and the square.
    { id: 'cooper', name: "the cooper's house", at: [0.15, 9.15], size: [2.3, 1.75], height: 1.6, roof: 'hip', wall: '#f0d3c0', roofColour: '#c8694b', shutters: '#6a9bb0', front: 's', chimney: true, flowers: true, lit: true },
    { id: 'inn', name: 'the Lantern inn', at: [0.15, 11.3], size: [2.7, 2.4], height: 1.95, roof: 'gable', ridge: 'z', wall: '#f5ecdf', roofColour: '#b85a40', shutters: '#5e9b8b', front: 's', chimney: true, flowers: true, lit: true },
    { id: 'square-house', name: 'Square House', at: [5.15, 11.2], size: [2.7, 1.5], height: 1.2, roof: 'gable', ridge: 'x', wall: '#e8dcae', roofColour: '#d17a55', shutters: '#c98a4b', front: 's', flowers: true, lit: true },
    // Down by the water.
    { id: 'fish-shed', name: 'the fish shed', at: [5.1, 17.0], size: [1.8, 1.9], height: 1.0, roof: 'lean', wall: '#d9c7a1', roofColour: '#56728a', shutters: '#7fae9c', front: 'w' },
    { id: 'harbour-office', name: "the harbour master's office", at: [12.1, 16.1], size: [1.8, 1.8], height: 1.45, roof: 'hip', wall: '#d8e3e6', roofColour: '#4e6a80', shutters: '#6a9bb0', front: 'w', chimney: true, lit: true },
  ],
  props: [
    // The hill.
    { kind: 'chapel', at: [2.0, 0.95] },
    { kind: 'tree', at: [13.4, 0.55], scale: 1.2 },
    { kind: 'tree', at: [15.4, 1.75] },
    { kind: 'bush', at: [15.4, 0.4] },
    { kind: 'bush', at: [0.4, 0.4] },
    { kind: 'flowerbed', at: [5.4, 1.88] },
    { kind: 'bush', at: [8.2, 1.85] },
    { kind: 'laundry', at: [13.0, 1.45], to: [15.0, 1.15], height: 0.62, finale: true },
    { kind: 'lamp', at: [7.3, 1.75] },
    { kind: 'barrel', at: [7.0, 0.55] },
    { kind: 'barrel', at: [7.27, 0.45] },
    { kind: 'crate', at: [7.65, 0.45], angle: 0.2 },
    { kind: 'bench', at: [14.3, 0.45] },
    // Lamps along the tops of the walls between the lanes.
    { kind: 'lamp', at: [6.0, 5.0], y: 7.15, scale: 0.85 },
    { kind: 'lamp', at: [10.0, 5.0], y: 7.15, scale: 0.85 },
    { kind: 'lamp', at: [6.0, 7.0], y: 6.05, scale: 0.85 },
    { kind: 'lamp', at: [11.2, 7.0], y: 6.05, scale: 0.85 },
    { kind: 'lamp', at: [6.0, 9.0], y: 5.65, scale: 0.85 },
    { kind: 'lamp', at: [11.0, 9.0], y: 5.65, scale: 0.85 },
    // West of Bell Lane, and the stairs down to it.
    { kind: 'steps', at: [4.5, 3.5], to: [3.5, 3.5] },
    { kind: 'steps', at: [8.5, 2.5], to: [8.5, 1.5] },
    { kind: 'tree', at: [3.0, 2.6] },
    { kind: 'bench', at: [2.6, 4.45], turn: 2 },
    { kind: 'barrel', at: [2.1, 4.6] },
    { kind: 'lamp', at: [3.75, 4.75] },
    // Bell Lane (revealed in beat 1).
    { kind: 'lamp', at: [6.3, 2.25] },
    { kind: 'lamp', at: [10.7, 2.25] },
    { kind: 'cart', at: [9.6, 3.8], angle: 0.3 },
    { kind: 'crate', at: [5.4, 2.4] },
    { kind: 'crate', at: [5.65, 2.45], angle: 0.4 },
    { kind: 'barrel', at: [12.5, 2.35] },
    { kind: 'grate', at: [11.5, 4.3] },
    // Gardens.
    { kind: 'tree', at: [0.5, 5.6], scale: 1.1 },
    { kind: 'flowerbed', at: [1.0, 6.7] },
    { kind: 'steps', at: [1.5, 5.5], to: [1.5, 4.5] },
    // Rope Walk and Net Loft Lane (beat 2).
    { kind: 'steps', at: [2.5, 6.4], to: [1.5, 6.4] },
    { kind: 'steps', at: [3.5, 6.5], to: [3.5, 7.5] },
    { kind: 'ropecoil', at: [4.6, 5.5] },
    { kind: 'ropecoil', at: [5.8, 6.5] },
    { kind: 'nets', at: [9.6, 5.15] },
    { kind: 'lamp', at: [11.6, 5.25] },
    { kind: 'barrel', at: [5.4, 7.35] },
    { kind: 'barrel', at: [5.65, 7.3] },
    { kind: 'lobsterpots', at: [6.9, 8.6] },
    { kind: 'lamp', at: [10.2, 7.25] },
    { kind: 'noticeboard', at: [12.2, 7.12] },
    { kind: 'steps', at: [4.5, 8.5], to: [4.5, 9.5] },
    { kind: 'steps', at: [3.5, 9.5], to: [3.5, 8.5] },
    // Well Court, Lantern Square, Cooper's Yard (beat 3).
    { kind: 'bush', at: [4.6, 9.3] },
    { kind: 'bench', at: [3.2, 10.65], turn: 2 },
    { kind: 'steps', at: [5.5, 10.5], to: [4.5, 10.5] },
    { kind: 'well', at: [6.0, 9.85] },
    { kind: 'steps', at: [8.5, 9.5], to: [7.5, 9.5] },
    { kind: 'fountain', at: [11.0, 10.8] },
    { kind: 'lamp', at: [8.3, 11.8] },
    { kind: 'lamp', at: [12.7, 12.7] },
    { kind: 'bench', at: [9.6, 12.65], turn: 2 },
    { kind: 'flowerbed', at: [12.4, 9.3] },
    { kind: 'steps', at: [8.5, 13.5], to: [8.5, 12.5] },
    { kind: 'barrel', at: [12.6, 13.4] },
    { kind: 'barrel', at: [12.9, 13.3] },
    { kind: 'barrel', at: [12.75, 13.65] },
    { kind: 'crate', at: [11.8, 14.5] },
    { kind: 'cart', at: [10.8, 13.8], angle: -0.2 },
    { kind: 'steps', at: [9.5, 14.5], to: [9.5, 15.5] },
    // The yard behind the inn.
    { kind: 'laundry', at: [3.3, 11.4], to: [4.7, 13.0], height: 0.62, finale: true },
    { kind: 'barrel', at: [5.6, 13.6] },
    { kind: 'barrel', at: [5.85, 13.75] },
    { kind: 'tree', at: [3.4, 14.3], scale: 1.1 },
    { kind: 'bush', at: [7.5, 13.1] },
    { kind: 'steps', at: [6.5, 15.5], to: [6.5, 14.5] },
    // The terrace above the harbour.
    { kind: 'lamp', at: [1.6, 15.55] },
    { kind: 'lamp', at: [7.4, 15.6] },
    { kind: 'lamp', at: [11.4, 15.55] },
    { kind: 'bench', at: [4.4, 15.4] },
    { kind: 'bench', at: [10.4, 15.45] },
    { kind: 'bush', at: [13.5, 15.5] },
    { kind: 'steps', at: [3.5, 16.5], to: [3.5, 15.5] },
    { kind: 'steps', at: [5.5, 16.5], to: [5.5, 15.5] },
    // Ropery and Quay (beat 4).
    { kind: 'ropecoil', at: [1.6, 16.5] },
    { kind: 'ropecoil', at: [2.6, 17.4] },
    { kind: 'crate', at: [1.3, 17.55] },
    { kind: 'steps', at: [4.5, 18.5], to: [4.5, 17.5] },
    { kind: 'anchor', at: [1.6, 18.5], angle: 0.5 },
    { kind: 'lobsterpots', at: [3.4, 19.6] },
    { kind: 'barrel', at: [2.2, 19.0] },
    { kind: 'steps', at: [4.5, 19.5], to: [5.5, 19.5] },
    { kind: 'bollard', at: [1.4, 20.7] },
    { kind: 'bollard', at: [4.6, 20.7] },
    { kind: 'bollard', at: [5.4, 20.6] },
    { kind: 'bollard', at: [6.6, 20.6] },
    { kind: 'lamp', at: [6.6, 16.4] },
    // Custom House Steps and the yard (beat 5).
    { kind: 'steps', at: [8.5, 16.6], to: [7.5, 16.6] },
    { kind: 'crate', at: [9.4, 16.3] },
    { kind: 'crate', at: [9.45, 16.32], y: 1.82, angle: 0.3 },
    { kind: 'noticeboard', at: [11.0, 16.12] },
    { kind: 'steps', at: [9.5, 18.5], to: [9.5, 17.5] },
    { kind: 'desk', id: 'ada-desk', at: [10.6, 19.3], angle: -0.3 },
    { kind: 'barrel', at: [8.4, 18.5] },
    { kind: 'lobsterpots', at: [8.6, 20.5] },
    { kind: 'mast', at: [13.5, 17.6] },
    { kind: 'bollard', at: [12.5, 20.7] },
    { kind: 'bollard', at: [13.6, 20.7] },
    { kind: 'lamp', at: [12.3, 17.85], y: 2.6 },
    // The harbour.
    { kind: 'pier', at: [5.5, 21.0], turn: 3, height: 2.6 },
    { kind: 'buoy', at: [3.0, 23.6], y: 1.0 },
    { kind: 'buoy', at: [10.6, 24.2], y: 1.0, colour: '#f2d27a' },
    { kind: 'buoy', at: [13.4, 22.8], y: 1.0 },
    // Boats that come home in the finale.
    { kind: 'boat', id: 'boat-1', at: [3.2, 22.3], angle: 0.15, colour: '#3f6e8c', finale: true },
    { kind: 'boat', id: 'boat-2', at: [7.2, 22.6], angle: -0.25, colour: '#c8694b', finale: true },
    { kind: 'rowboat', id: 'boat-3', at: [11.0, 21.8], angle: 1.4, colour: '#e8dcc8', finale: true },
    { kind: 'boat', id: 'boat-4', at: [13.2, 24.0], angle: 0.6, colour: '#5e9b8b', finale: true },
  ],
  villagers: [
    {
      id: 'keeper', name: 'the lock-keeper', coat: '#4e6a80', hat: '#3a3430', role: 'keeper', enter: 'terrace-west',
      routine: [
        { at: 'custom-steps', action: 'look', seconds: 5 },
        { at: 'square-gate', action: 'look', seconds: 6 },
        { at: 'loft-gate', action: 'look', seconds: 5 },
        { at: 'bell-gate', action: 'look', seconds: 7 },
        { at: 'quay-edge', action: 'look', seconds: 9 },
      ],
    },
    {
      id: 'mara', name: 'Mara, who keeps the inn', coat: '#c8694b', role: 'villager', enter: 'terrace-west',
      routine: [
        { at: 'inn-door', action: 'idle', seconds: 4 },
        { at: 'fountain', action: 'sweep', seconds: 9 },
        { at: 'well', action: 'chat', seconds: 6 },
      ],
    },
    {
      id: 'tobin', name: 'Tobin, a fisherman', coat: '#3f6e8c', hat: '#d8a440', role: 'villager', enter: 'terrace-west',
      routine: [
        { at: 'quay-edge', action: 'fish', seconds: 14 },
        { at: 'quay', action: 'idle', seconds: 4 },
        { at: 'ropery', action: 'look', seconds: 5 },
      ],
    },
    {
      id: 'nell', name: 'Nell, the sailmaker', coat: '#e6a6a0', hat: '#f4efe6', role: 'villager', enter: 'west-road',
      routine: [
        { at: 'yard', action: 'laundry', seconds: 10 },
        { at: 'garden', action: 'sit', seconds: 7 },
        { at: 'rope-walk', action: 'chat', seconds: 5 },
      ],
    },
    {
      id: 'oswin', name: 'Oswin, the cooper', coat: '#8a6446', role: 'villager', enter: 'west-road',
      routine: [
        { at: 'coopers', action: 'sweep', seconds: 8 },
        { at: 'net-loft', action: 'look', seconds: 4 },
        { at: 'well', action: 'chat', seconds: 6 },
      ],
    },
    {
      id: 'pip', name: 'Pip', coat: '#f2d27a', role: 'villager', enter: 'west-road',
      routine: [
        { at: 'bell-lane', action: 'look', seconds: 2 },
        { at: 'rope-walk', action: 'idle', seconds: 2 },
        { at: 'fountain', action: 'look', seconds: 4 },
        { at: 'yard', action: 'idle', seconds: 2 },
      ],
    },
  ],
  waypoints: {
    'west-road': [0.3, 4.6],
    'terrace-west': [0.3, 15.5],
    'bell-lane': [9.5, 3.4],
    'bell-gate': [12.6, 3.2],
    garden: [0.6, 6.6],
    'rope-walk': [7.0, 5.6],
    'net-loft': [8.0, 7.6],
    'loft-gate': [12.6, 8.3],
    well: [6.7, 10.4],
    fountain: [10.3, 11.7],
    'square-gate': [12.6, 10.5],
    coopers: [10.0, 13.4],
    yard: [4.0, 12.2],
    'inn-door': [1.5, 14.2],
    terrace: [8.0, 15.5],
    ropery: [2.4, 16.7],
    quay: [2.6, 19.0],
    'quay-edge': [3.1, 20.6],
    'custom-steps': [10.4, 16.7],
    'yard-desk': [9.9, 19.0],
    dock: [11.4, 20.4],
  },
  finale: [
    { t: 0, type: 'pour' },
    { t: 0.4, type: 'music', level: 2 },
    { t: 0.8, type: 'camera', focus: 'overview' },
    { t: 1.6, type: 'dryWave', from: [9, 21], seconds: 7 },
    { t: 2.4, type: 'colour', beat: 'all' },
    { t: 5.5, type: 'shutters', houses: 'all' },
    { t: 7.0, type: 'timeOfDay', value: 1 },
    { t: 9.5, type: 'lanterns', houses: 'all' },
    { t: 10.0, type: 'chime' },
    { t: 10.5, type: 'villagers', ids: ['mara', 'tobin', 'nell', 'oswin', 'pip'] },
    { t: 12.0, type: 'boats' },
    { t: 13.0, type: 'laundry' },
    { t: 13.5, type: 'gulls', count: 5 },
    { t: 15.0, type: 'music', level: 3 },
    { t: 17.0, type: 'villagers', ids: ['keeper'] },
    { t: 25.0, type: 'camera', focus: 'town' },
    { t: 30.0, type: 'letter' },
  ],
  foundObject: { letter: 'ada-1', at: [10, 19], label: "the harbour master's desk" },
  camera: {
    start: { x: 11, z: 2.3, zoom: 0.95 },
    overview: { x: 8, z: 12.5, zoom: 0.36 },
  },
};
