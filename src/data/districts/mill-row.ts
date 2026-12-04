import type { DistrictDef } from '../types';

/**
 * Mill Row: the next district up the valley, still under water. In this milestone it is a preview: it sits beside
 * Harbour Steps, flooded to the sills of the upper windows, so the finale can pull back and show what is left to do.
 * Its gates are drawn but asleep. To make it playable, add beats (and check them with `npm run solve`) and drop
 * `preview`.
 */

// prettier-ignore
const map = [
  // 0123456789012
    '#############', //  0  the valley side
    '#############', //  1
    'PPPPPPP99####', //  2  the mill pond, brim full        · the mill
    'PPPPPPP99####', //  3
    'RRRRRRRRRRRRR', //  4  Mill Row (the bakery stands in it, north side)
    'RRRRRRRRRRRRR', //  5
    'RRRRRRRRRRRRR', //  6
    'RRRRRRRRRRRRR', //  7
    '777R777777777', //  8  the old dyke path, cut by the dyke gate
    'TTTTTTTTTT777', //  9  Tanners' Lane
    'TTTTTTTTTT777', // 10
    'TTTTTTTTTT777', // 11
    'TTTTTTTTTT777', // 12
    '4444444444444', // 13
    '4444444444444', // 14
];

export const millRow: DistrictDef = {
  id: 'mill-row',
  name: 'Mill Row',
  subtitle: 'where the bread was baked',
  seaLevel: 1.0,
  base: 2.6,
  preview: true,
  map,
  legend: {
    '#': { land: 9.2, surface: 'grass' },
    '9': { land: 8.9, surface: 'paving' },
    '7': { land: 8.0, surface: 'paving' },
    '4': { land: 6.9, surface: 'grass' },
    P: { basin: 'mill-pond' },
    R: { basin: 'mill-row' },
    T: { basin: 'tanners-lane' },
  },
  basins: [
    { id: 'mill-pond', name: 'Mill pond', kind: 'storage', floor: 7.4, level: 8.75, rim: 8.85, surface: 'channel' },
    { id: 'mill-row', name: 'Mill Row', kind: 'street', floor: 5.8, level: 7.55, rim: 7.9, surface: 'cobbles' },
    { id: 'tanners-lane', name: "Tanners' Lane", kind: 'street', floor: 4.6, level: 6.55, rim: 6.85, surface: 'flags' },
  ],
  connections: [
    { id: 'pond-race', name: 'Mill race gate', a: 'mill-pond', b: 'mill-row', sill: 7.4, kind: 'gate', at: [5, 3], side: 's' },
    { id: 'row-steps', name: 'Dyke gate', a: 'mill-row', b: 'tanners-lane', sill: 5.8, kind: 'gate', at: [3, 8], side: 's' },
  ],
  beats: [],
  houses: [
    // The bakery: blue shutters, as Ada remembered. Only its top floor is above the water.
    { id: 'bakery', name: 'the bakery', at: [1.15, 4.1], size: [2.7, 1.8], height: 2.55, roof: 'gable', ridge: 'x', wall: '#f3eadb', roofColour: '#c8694b', shutters: '#2f78c4', front: 's', chimney: true, flowers: true },
    { id: 'miller', name: "the miller's house", at: [4.3, 4.1], size: [1.9, 1.7], height: 2.4, roof: 'hip', wall: '#e9c9a7', roofColour: '#b85a40', shutters: '#7fae9c', front: 's', chimney: true },
    { id: 'row-3', name: 'a narrow house', at: [6.6, 4.1], size: [1.5, 1.7], height: 2.7, roof: 'gable', ridge: 'z', wall: '#d8e3e6', roofColour: '#5f7d95', shutters: '#c98a4b', front: 's' },
    { id: 'row-4', name: 'a corner house', at: [8.5, 4.1], size: [2.3, 1.7], height: 2.3, roof: 'gable', ridge: 'x', wall: '#f0d3c0', roofColour: '#d17a55', shutters: '#5e9b8b', front: 's', flowers: true },
    { id: 'mill', name: 'the mill', at: [7.1, 2.05], size: [1.8, 1.9], height: 1.5, roof: 'gable', ridge: 'z', wall: '#e8dcae', roofColour: '#8a6446', shutters: '#8f6b8f', front: 'w' },
    { id: 'tanner', name: "the tanner's", at: [1.2, 9.1], size: [2.6, 1.6], height: 2.3, roof: 'lean', wall: '#d9c7a1', roofColour: '#56728a', shutters: '#7fae9c', front: 's' },
    { id: 'lane-2', name: 'a lane house', at: [5.2, 9.1], size: [2.2, 1.6], height: 2.4, roof: 'gable', ridge: 'x', wall: '#ecdcc0', roofColour: '#c8694b', shutters: '#6a9bb0', front: 's' },
  ],
  props: [
    { kind: 'tree', at: [10.4, 0.8], scale: 1.3 },
    { kind: 'tree', at: [12.0, 1.6], scale: 1.1 },
    { kind: 'tree', at: [1.0, 0.7] },
    { kind: 'bush', at: [3.4, 1.4] },
    { kind: 'bush', at: [9.6, 2.6] },
    { kind: 'lamp', at: [11.6, 6.5] },
    { kind: 'lamp', at: [4.0, 8.5] },
    { kind: 'tree', at: [11.4, 10.6] },
    { kind: 'bush', at: [12.2, 12.0] },
    { kind: 'tree', at: [2.0, 13.8], scale: 1.2 },
    { kind: 'tree', at: [7.5, 14.2] },
    { kind: 'bush', at: [10.5, 13.6] },
    { kind: 'fence', at: [8.6, 8.85], height: 1.6 },
  ],
  villagers: [],
  waypoints: {},
  finale: [],
  camera: {
    start: { x: 6.5, z: 6, zoom: 0.8 },
    overview: { x: 6.5, z: 7.5, zoom: 0.5 },
  },
};
