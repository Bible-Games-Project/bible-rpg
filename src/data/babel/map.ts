import type { Pt, Zone } from '../eden/map';

/**
 * The plain in the land of Shinar (Genesis 11:2), in world pixels (tiles
 * are 32 px), about half the size of Cain and Abel's (the maintainer):
 *
 *   middle      the tower, half built, its stairs facing south
 *   west        the clay pit, the kilns and the bricks drying in rows
 *   east        the pit of slime (the bitumen for mortar)
 *   south       the first houses and tents of the city, where the player begins
 */

export const TILE = 32;
export const WORLD_W = 2400;
export const WORLD_H = 2560;

/** The walkable land; the trees beyond close it in. */
export const BOUNDS = { left: 150, top: 300, right: 2250, bottom: 2380 };

/** The tower: the middle of its front foot, and its ground's half width and depth (world px). */
export const TOWER = { x: 1200, y: 1060, hw: 340, depth: 205 };

/** The clay pit and the pit of slime (Genesis 11:3), ellipses on the ground. */
export const CLAY = { x: 380, y: 1200, rx: 120, ry: 66 };
export const SLIME = { x: 1960, y: 1360, rx: 104, ry: 56 };

/** The kilns where the bricks are burnt, and the field where the raw ones dry. */
export const KILNS: Pt[] = [
  [520, 1420],
  [740, 1490],
];
export const DRYING = { x0: 360, x1: 780, y0: 1640, y1: 1800 };

/** Piles of burnt bricks: by the kilns (where the player takes one) and at the tower's foot. */
export const KILN_PILE: Pt = [900, 1450];
export const TOWER_PILE: Pt = [1370, 1100];

/** The first houses of the city (Genesis 11:4), and its tents. */
export const HOUSES: { kind: 'house-mud' | 'house-small' | 'house-tall' | 'tent'; at: Pt; flip?: boolean }[] = [
  { kind: 'house-mud', at: [1640, 1900] },
  { kind: 'house-small', at: [1900, 1760], flip: true },
  { kind: 'house-tall', at: [2080, 2040] },
  { kind: 'house-mud', at: [1420, 2180], flip: true },
  { kind: 'house-small', at: [1780, 2230] },
  { kind: 'house-small', at: [2030, 1560] },
  { kind: 'tent', at: [880, 2140] },
  { kind: 'tent', at: [620, 2060], flip: true },
  { kind: 'tent', at: [420, 2210] },
];

export const PATHS: { points: Pt[]; width: number }[] = [
  // from the houses north to the tower's stairs
  { width: 60, points: [[1180, 2100], [1220, 1800], [1170, 1500], [1210, 1260], [1200, 1080]] },
  // from the kilns to the tower
  { width: 48, points: [[560, 1500], [900, 1470], [1060, 1330], [1190, 1170]] },
  // from the pit of slime to the tower
  { width: 44, points: [[1900, 1400], [1620, 1300], [1400, 1180], [1260, 1110]] },
  // the street through the houses and tents
  { width: 48, points: [[420, 2160], [800, 2090], [1150, 2050], [1520, 2060], [1860, 1920], [2040, 1640]] },
  // to the clay pit
  { width: 40, points: [[520, 1460], [460, 1300], [CLAY.x + 40, CLAY.y + 50]] },
];

export const POINTS: Record<string, Pt> = {
  // the player and those talking with them (Genesis 11:3)
  start: [1190, 1830],
  // at the tower's foot: the master builder, by the stairs
  stairs: [1200, 1085],
  master: [1110, 1120],
  // the kiln's keeper, by the pile of burnt bricks
  keeper: [860, 1500],
  // where the LORD comes down to see (Genesis 11:5), before the tower
  god: [1200, 1240],
  // the camera over the tower (the opening)
  towerView: [1200, 820],
};

/** People in the plain: who, where, facing whom (their small talk is in babel.json npc). */
export const CROWD: { id: string; at: Pt; face?: Pt | 'down' | 'up' | 'left' | 'right'; group: string }[] = [
  // talking with the player when it begins
  { id: 'brickmaker', at: [1110, 1800], face: 'right', group: 'start' },
  { id: 'old-man', at: [1270, 1790], face: 'left', group: 'start' },
  { id: 'woman-a', at: [1230, 1880], face: 'up', group: 'start' },
  // the kilns
  { id: 'keeper', at: POINTS.keeper, face: 'right', group: 'kiln' },
  { id: 'stoker', at: [640, 1530], face: 'up', group: 'kiln' },
  // the clay pit and the drying bricks
  { id: 'woman-b', at: [500, 1250], face: 'left', group: 'clay' },
  { id: 'child-a', at: [440, 1310], face: 'up', group: 'clay' },
  { id: 'moulder', at: [600, 1700], face: 'down', group: 'dry' },
  // the pit of slime
  { id: 'slimer', at: [1840, 1420], face: 'right', group: 'slime' },
  { id: 'young-man', at: [2060, 1430], face: 'left', group: 'slime' },
  // the tower's foot
  { id: 'master', at: POINTS.master, face: 'down', group: 'tower' },
  { id: 'mason', at: [1300, 1130], face: 'left', group: 'tower' },
  // the houses
  { id: 'old-woman', at: [1560, 1980], face: 'right', group: 'houses' },
  { id: 'woman-c', at: [1640, 2000], face: 'left', group: 'houses' },
  { id: 'child-b', at: [1700, 2060], face: 'up', group: 'houses' },
  { id: 'stout-woman', at: [760, 2180], face: 'right', group: 'tents' },
  { id: 'child-c', at: [830, 2200], face: 'left', group: 'tents' },
];

/**
 * Some are busy at nothing (the maintainer: one sitting resting, another
 * walking about): who sits on a few bricks where they stand, and who walks
 * to and fro within a box of open ground (x0, y0, x1, y1) round theirs.
 */
export const RESTING = ['old-woman', 'moulder'];
export const WANDERING: Record<string, [number, number, number, number]> = {
  'child-a': [450, 1290, 610, 1345],
  'child-b': [1600, 2040, 1820, 2110],
  'child-c': [700, 2185, 980, 2245],
  'young-man': [2075, 1400, 2200, 1450],
};

/** Those carrying bricks from the kilns to the tower and back, all day. */
export const CARRY_ROUTE: Pt[] = [
  [930, 1480],
  [1060, 1360],
  [1180, 1190],
  [1330, 1120],
];
export const CARRIERS = ['carrier-a', 'carrier-b', 'carrier-c'];

export const ZONES: Record<string, Zone> = {
  tower: { x: TOWER.x, y: TOWER.y + 30, r: 120 },
  kiln: { x: KILN_PILE[0], y: KILN_PILE[1], r: 90 },
};

/** Kept clear of trees and props. */
export const CLEAR: Zone[] = [
  { x: TOWER.x, y: TOWER.y - 120, r: 470 },
  { x: TOWER.x, y: TOWER.y + 120, r: 200 },
  { x: 640, y: 1460, r: 280 },
  { x: CLAY.x, y: CLAY.y, r: 200 },
  { x: SLIME.x, y: SLIME.y, r: 190 },
  { x: 1190, y: 1830, r: 170 },
  { x: 570, y: 1720, r: 260 },
  // the kilns' pile of burnt bricks in view (a tree hid it, the maintainer)
  { x: 930, y: 1540, r: 120 },
];
