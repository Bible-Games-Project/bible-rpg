import type { Pt, Zone } from '../eden/map';

/**
 * Abram's land (Genesis 12–15), in world pixels (tiles are 32 px), one map
 * for the whole chapter, as the journey map draws it (src/ui/JourneyMap.ts):
 *
 *   north-east   Bethel: Abram's and Lot's tents, the altar on the hill (12:8)
 *   east         the oaks of Mamre (13:18), the covenant field south of them
 *   south-east   the plain of Jordan, well watered, and Sodom (13:10–12)
 *   south-west   Egypt: the Nile, Pharaoh's house, houses and palms (12:10)
 *   north        Salem and the king's dale (14:17–18)
 *   north-west   Dan, where the kings camped with Lot (14:14)
 */

export const TILE = 32;
export const WORLD_W = 3200;
export const WORLD_H = 2720;

/** The walkable land; trees and the rivers close it in. */
export const BOUNDS = { left: 150, top: 300, right: 3040, bottom: 2600 };

/** The Nile (west) and the Jordan (east): their middle lines and widths. */
export const RIVERS: { points: Pt[]; width: number }[] = [
  { width: 170, points: [[250, 1250], [300, 1560], [240, 1900], [300, 2250], [260, 2760]] },
  { width: 130, points: [[3010, 980], [2970, 1400], [3030, 1800], [2980, 2200], [3020, 2760]] },
];

/** Egypt's sand (an ellipse round Pharaoh's house). */
export const EGYPT = { x: 760, y: 2010, rx: 560, ry: 470 };

export const PATHS: { points: Pt[]; width: number }[] = [
  // Bethel down to Egypt (12:9–10)
  { width: 56, points: [[2380, 840], [2100, 980], [1800, 1200], [1480, 1500], [1200, 1720], [960, 1960]] },
  // Bethel to Mamre (13:18)
  { width: 48, points: [[2400, 850], [2440, 1080], [2480, 1340]] },
  // Mamre down to Sodom (13:12)
  { width: 48, points: [[2500, 1440], [2560, 1700], [2640, 1980], [2700, 2200]] },
  // Mamre to Salem and on to Dan (14:14, 17)
  { width: 48, points: [[2420, 1380], [2000, 1160], [1560, 1010], [1200, 840], [820, 760]] },
  // the tents up to the altar on the hill (12:8)
  { width: 40, points: [[2360, 800], [2240, 690], [2160, 600]] },
  // Salem's gate
  { width: 44, points: [[1560, 1010], [1560, 850]] },
];

/** Sand yards (trodden ground): round the tents, the camps, the city gates. */
export const YARDS: { x: number; y: number; rx: number; ry: number }[] = [
  { x: 2560, y: 790, rx: 300, ry: 150 },
  { x: 2470, y: 1440, rx: 180, ry: 110 },
  { x: 700, y: 700, rx: 280, ry: 160 },
  { x: 1560, y: 950, rx: 220, ry: 110 },
  { x: 2700, y: 2150, rx: 260, ry: 140 },
];

export const POINTS: Record<string, Pt> = {
  // Bethel (12:8; 13:3)
  start: [2420, 900],
  abramTent: [2420, 780],
  saraiTent: [2560, 740],
  lotTent: [2800, 860],
  altar: [2160, 580],
  altarStand: [2170, 650],
  // God's place by the altar (12:7; 13:14)
  godBethel: [2240, 600],
  // Egypt (12:10–20)
  egyptGate: [1380, 1620],
  border: [1480, 1500],
  palace: [760, 1880],
  pharaoh: [760, 1920],
  court: [800, 2010],
  // the princes who saw her (12:15)
  princes: [1060, 1880],
  // the plain of Jordan, seen from Bethel (13:10)
  jordanView: [2700, 1900],
  lotGoes: [2650, 1960],
  // Mamre (13:18; 14:13)
  mamre: [2480, 1440],
  mamreTent: [2470, 1400],
  mamreAltar: [2350, 1360],
  covenant: [2440, 1660],
  // Sodom (14:12)
  sodom: [2700, 2210],
  sodomLot: [2600, 2120],
  // Dan (14:14–15)
  dan: [700, 700],
  danEntry: [1180, 860],
  lotBound: [640, 620],
  // the king's dale, below Salem (14:17–18)
  dale: [1560, 1040],
  salemGate: [1560, 860],
};

/** Abram's and Lot's tents at Bethel; Abram's at Mamre (moved there in mission 5). */
export const TENTS: { at: Pt; flip?: boolean; who: 'abram' | 'lot' | 'mamre' | 'dan' | 'sodom' }[] = [
  { at: [2420, 760], who: 'abram' },
  { at: [2600, 700], who: 'abram', flip: true },
  { at: [2800, 840], who: 'lot' },
  { at: [2900, 760], who: 'lot', flip: true },
  { at: [2400, 1390], who: 'mamre' },
  { at: [2580, 1360], who: 'mamre', flip: true },
  { at: [560, 640], who: 'dan' },
  { at: [760, 590], who: 'dan', flip: true },
  { at: [880, 700], who: 'dan' },
  { at: [2540, 1940], who: 'sodom' },
];

/** Egypt's houses and palms. */
export const EGYPT_HOUSES: { at: Pt; flip?: boolean }[] = [
  { at: [470, 1700] },
  { at: [1050, 1720], flip: true },
  { at: [500, 2300] },
  { at: [1080, 2280], flip: true },
  { at: [780, 2480] },
];
export const PALMS: Pt[] = [
  [560, 1880], [980, 1900], [640, 2140], [900, 2160], [420, 2020], [1160, 2020], [380, 1560], [1240, 2420], [620, 2560], [900, 1620],
  [2900, 1640], [2860, 2360], [2420, 2240],
];

/** Sodom's walls and houses, Salem's walls (the gate in the middle). */
export const SODOM = { x: 2720, y: 2280, houses: [[2620, 2330], [2790, 2340], [2700, 2420]] as Pt[] };
export const SALEM = { x: 1560, y: 830 };

/** The kings' camp at Dan: its fires and the soldiers on watch. */
export const DAN_FIRES: Pt[] = [[680, 760], [840, 800], [520, 760]];
export const DAN_SOLDIERS: Pt[] = [
  [900, 820], [980, 760], [760, 860], [620, 840], [460, 700], [520, 560], [700, 520], [940, 620], [840, 680], [580, 720], [1020, 880], [420, 820],
];

/** The animals of the covenant (15:9): where they wander before they are brought. */
export const COVENANT_BEASTS: { kind: 'heifer' | 'goat' | 'ram' | 'turtledove' | 'pigeon'; at: Pt }[] = [
  { kind: 'heifer', at: [2180, 1700] },
  { kind: 'goat', at: [2740, 1560] },
  { kind: 'ram', at: [2660, 1820] },
  { kind: 'turtledove', at: [2260, 1500] },
  { kind: 'pigeon', at: [2700, 1300] },
];

/** Where the pieces are laid, one against another (15:10), and the birds beside them. */
export const PIECES: { kind: string; at: Pt; flip?: boolean }[] = [
  { kind: 'heifer', at: [2380, 1620] },
  { kind: 'heifer', at: [2500, 1620], flip: true },
  { kind: 'goat', at: [2380, 1680] },
  { kind: 'goat', at: [2500, 1680], flip: true },
  { kind: 'ram', at: [2380, 1740] },
  { kind: 'ram', at: [2500, 1740], flip: true },
  { kind: 'turtledove', at: [2380, 1790] },
  { kind: 'pigeon', at: [2500, 1790], flip: true },
];

export const ZONES: Record<string, Zone> = {
  altar: { x: POINTS.altarStand[0], y: POINTS.altarStand[1], r: 90 },
  egypt: { x: 1180, y: 1760, r: 140 },
  palace: { x: POINTS.court[0], y: POINTS.court[1], r: 160 },
  border: { x: POINTS.border[0], y: POINTS.border[1], r: 110 },
  mamre: { x: POINTS.mamre[0], y: POINTS.mamre[1], r: 110 },
  dale: { x: POINTS.dale[0], y: POINTS.dale[1], r: 120 },
};

/** Kept clear of trees and props. */
export const CLEAR: Zone[] = [
  { x: 2560, y: 790, r: 360 },
  { x: 2160, y: 600, r: 130 },
  { x: 2460, y: 1500, r: 200 },
  { x: 2440, y: 1700, r: 220 },
  { x: EGYPT.x, y: EGYPT.y, r: 300 },
  { x: 700, y: 700, r: 330 },
  { x: 1560, y: 930, r: 200 },
  { x: 2700, y: 2250, r: 260 },
  { x: 1480, y: 1500, r: 90 },
];

/** The oaks of Mamre (13:18): a grove round the tents. */
export const OAKS: Pt[] = [[2250, 1300], [2330, 1220], [2660, 1260], [2700, 1420], [2230, 1450], [2600, 1180]];
