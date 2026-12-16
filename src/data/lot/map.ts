import type { Pt, Zone } from '../eden/map';

/*
 * Abraham's chapter (Genesis 16–23) on Abram's map (data/abraham/map.ts):
 * Mamre is home; the spring on the way to Shur, Gerar and Beersheba lie to
 * the south-west, Sodom and Zoar to the south-east, Moriah north by Salem.
 */

export const LOT_POINTS: Record<string, Pt> = {
  // Mamre (18:1): the tent, the oak where the three sit, the well, the herd
  home: [2480, 1460],
  tent: [2470, 1400],
  tentDoor: [2470, 1420],
  oak: [2300, 1440],
  well: [2330, 1560],
  fire: [2560, 1470],
  herd: [2700, 1560],
  gather: [2470, 1480],
  // the fountain in the way to Shur, Beer-lahai-roi (16:7, 14)
  spring: [1440, 1580],
  springAngel: [1500, 1560],
  // the hill east of Mamre that looks toward Sodom (18:16; 19:27)
  lookout: [2640, 1800],
  lookoutGod: [2700, 1840],
  // Sodom (19:1): the gate, Lot's house (its door), the street before it
  gate: [2560, 2290],
  lotDoor: [2612, 2452],
  street: [2520, 2470],
  mobFrom: [2450, 2300],
  // Zoar, the little city (19:20–23)
  zoar: [2930, 1980],
  // Gerar (20:1): the town, Abimelech's house, the place before it
  gerar: [1780, 2160],
  abimelech: [1790, 2090],
  // Beersheba (21:14, 31): the wilderness, the shrub, the well God showed Hagar
  wilderness: [1650, 2350],
  shrub: [1520, 2410],
  hagarWell: [1420, 2320],
  beersheba: [2150, 2300],
  bWell: [2150, 2290],
  tamarisk: [2280, 2270],
  // Moriah (22:2–4): where the young men wait, the summit, the thicket
  moriahFoot: [1250, 720],
  summit: [1250, 470],
  thicket: [1330, 450],
  // Machpelah, before Mamre (23:17–19)
  cave: [2200, 1640],
  ephron: [2280, 1680],
};

/** Ground kept clear of trees for the chapter's places. */
export const LOT_CLEAR: Zone[] = [
  { x: 1440, y: 1580, r: 110 },
  { x: 1780, y: 2100, r: 200 },
  { x: 2200, y: 2290, r: 160 },
  { x: 1500, y: 2370, r: 130 },
  { x: 1250, y: 480, r: 140 },
  { x: 2200, y: 1620, r: 150 },
  { x: 2930, y: 1990, r: 110 },
  { x: 2330, y: 1560, r: 70 },
  { x: 2250, y: 2160, r: 170 },
];

/** Gerar's houses (20:1) and Zoar's (19:22). */
export const GERAR_HOUSES: { at: Pt; key: string; flip?: boolean }[] = [
  { at: [1700, 2060], key: 'abram-house-mud' },
  { at: [1870, 2050], key: 'abram-house-small', flip: true },
  { at: [1640, 2150], key: 'abram-house-small' },
];
export const ZOAR_HOUSES: { at: Pt; key: string; flip?: boolean }[] = [
  { at: [2900, 1930], key: 'abram-house-small' },
  { at: [2990, 1960], key: 'abram-house-mud', flip: true },
];

/** the seven ewe lambs, where they graze at first (21:28) */
export const EWES: Pt[] = [
  [2000, 2200], [2050, 2380], [2260, 2400], [2350, 2200], [1960, 2300], [2200, 2140], [2420, 2330],
];

/** the men of Abraham's house (17:23): where they are about Mamre */
export const HOUSEHOLD: { id: string; at: Pt }[] = [
  { id: 'ishmael', at: [2620, 1520] },
  { id: 'eliezer', at: [2700, 1600] },
  { id: 'servant', at: [2300, 1560] },
  { id: 'servant-b', at: [2240, 1350] },
  { id: 'servant-c', at: [2760, 1420] },
  { id: 'servant-d', at: [2560, 1300] },
  { id: 'servant-e', at: [2380, 1660] },
];
