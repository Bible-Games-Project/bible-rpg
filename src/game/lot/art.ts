import Phaser from 'phaser';
import { MANIFEST, assetUrl, type PortraitAsset } from '../manifest';
import LOT_GEN from '../../data/lot/generatedArt.json';
import PORTRAITS from '../../data/lot/portraits.json';
import { groundLine } from '../world/groundLine';
import { addSheet, pixelsOf } from '../noah/art';
import { buildPeople, loadPeople, type Person } from '../noah/people';

/**
 * Abraham's chapter's own textures (Genesis 16–23), on top of Abram's
 * (abraham/art.ts, drawn in palette-abraham's colours for it): the props
 * generated for it (art/generated/lot-props, as drawn), its people from
 * Adam's and Eve's bodies and their talk portraits.
 */

export type LotGen = keyof typeof LOT_GEN;

const SKIN: [number, number, number] = [0.88, 0.8, 0.72];

/** The new cast, in the colours of their portraits (art/generated/lot-portraits-*). */
export const LOT_PEOPLE: Record<string, Person> = {
  hagar: { body: 'woman', look: 'hagar', hair: '#17110e', cloth: '#efeadc', accent: '#d8c49a', skin: [0.86, 0.76, 0.66] },
  ishmael: { body: 'man-tunic', look: 'ishmael', hair: '#1e140e', cloth: '#b08a5a', skin: [0.86, 0.76, 0.66], scale: 0.9 },
  angel: { body: 'man-robe', look: 'angel', hair: '#c8862e', cloth: '#f8f4ea', skin: [0.98, 0.92, 0.86] },
  'angel-b': { body: 'man-robe', look: 'angel-b', hair: '#2a1a14', cloth: '#f8f4ea', accent: '#e0c060', skin: [0.95, 0.88, 0.82] },
  visitor: { body: 'man-robe', look: 'visitor', hair: '#e8e4dc', cloth: '#f8f4ea', accent: '#e0b030', skin: [0.95, 0.88, 0.82] },
  'lot-wife': { body: 'woman', look: 'lot-wife', hair: '#1e140e', cloth: '#6a2e7a', accent: '#b8283a', skin: [0.94, 0.86, 0.8] },
  'daughter-a': { body: 'woman', look: 'daughter-a', hair: '#3a2416', cloth: '#e48a8a', skin: [0.96, 0.9, 0.84] },
  'daughter-b': { body: 'woman', look: 'daughter-b', hair: '#2a1a12', cloth: '#e8c060', accent: '#8a5a2a', skin: [0.96, 0.9, 0.84], scale: 0.95 },
  abimelech: { body: 'man-robe', look: 'abimelech', hair: '#2a2420', cloth: '#2a3a7a', accent: '#d84a3a', skin: SKIN },
  isaac: { body: 'man-tunic', look: 'isaac', hair: '#6a3e1e', cloth: '#efe3c2', skin: [0.96, 0.9, 0.84], scale: 0.8 },
  phicol: { body: 'man-tunic', look: 'phicol', hair: '#1a1410', cloth: '#a8322a', accent: '#c08a3a', skin: SKIN },
  ephron: { body: 'man-robe', look: 'ephron', hair: '#8a8680', cloth: '#2e5a9e', accent: '#2e4a8e', skin: [0.95, 0.86, 0.8], wide: 0.3 },
  'sodom-man': { body: 'man-tunic', look: 'sodom-man', hair: '#17110e', cloth: '#8a2a24', skin: SKIN },
  'sodom-man-b': { body: 'man-tunic', look: 'sodom-man-b', hair: '#5a3a1e', cloth: '#5e6a2e', skin: [0.86, 0.78, 0.7], wide: 0.2 },
  'son-in-law': { body: 'man-robe', look: 'son-in-law', hair: '#17110e', cloth: '#d8b040', skin: [0.92, 0.84, 0.78] },
  'son-in-law-b': { body: 'man-robe', look: 'mocker', hair: '#3a2416', cloth: '#c0703a', skin: [0.92, 0.84, 0.78] },
  // the men of Sodom about Lot's house (19:4)
  'mob-a': { body: 'man-tunic', look: 'wicked', hair: '#1c1512', cloth: '#5a4a6a', skin: [0.9, 0.84, 0.78] },
  'mob-b': { body: 'man-tunic', look: 'wicked-c', hair: '#120d0b', cloth: '#7a3a24', skin: SKIN },
  'mob-c': { body: 'man-tunic', look: 'thief', hair: '#15100d', cloth: '#4a5a3a', skin: [0.92, 0.86, 0.8] },
  'mob-d': { body: 'man-tunic', look: 'mocker', hair: '#7a5230', cloth: '#8a6a2a', skin: [0.96, 0.9, 0.86] },
  'mob-e': { body: 'man-tunic', look: 'giant', hair: '#120d0b', cloth: '#5a2a2a', skin: [0.82, 0.76, 0.72], scale: 1.08 },
  'mob-f': { body: 'man-tunic', look: 'debtor', hair: '#8e8a84', cloth: '#6a6a6a', skin: [0.9, 0.85, 0.82] },
  // the men of Abraham's house (17:23)
  'servant-d': { body: 'man-tunic', look: 'farmer', hair: '#2a1a10', cloth: '#a88a5a', skin: SKIN },
  'servant-e': { body: 'man-tunic', look: 'stranger', hair: '#17110e', cloth: '#c9a46c', skin: [0.82, 0.74, 0.68] },
};

export const MOB = ['sodom-man', 'sodom-man-b', 'mob-a', 'mob-b', 'mob-c', 'mob-d', 'mob-e', 'mob-f'];

/** Loads what the chapter adds (from the scene's preload, after Abram's). */
export function loadLotArt(scene: Phaser.Scene): void {
  for (const name of Object.keys(LOT_GEN)) {
    const key = `lot-gen:${name}`;
    if (!scene.textures.exists(key)) scene.load.image(key, assetUrl(`assets/lot/${name}.png`));
  }
  loadPeople(scene, LOT_PEOPLE);
}

/** A prop generated for this chapter, as it was drawn, `lot-<name>`. */
function lotProp(scene: Phaser.Scene, name: LotGen, o: { sink?: number; straight?: boolean; shadow?: boolean; icon?: boolean } = {}): void {
  const g = LOT_GEN[name];
  const p = pixelsOf(scene, `lot-gen:${name}`);
  const shadow = o.shadow ?? true;
  const line = shadow ? groundLine(p, false, o.straight) : undefined;
  addSheet(scene, `lot-${name}`, [p], g.ax, g.ay - (o.sink ?? 1), { shadow, icon: o.icon, ground: line?.ground, contact: line?.under });
}

let built = false;

/** Everything the chapter adds, once per game. */
export function buildLotArt(scene: Phaser.Scene): void {
  if (built) return;
  built = true;
  lotProp(scene, 'trough', { sink: 2 });
  lotProp(scene, 'well', { sink: 3, straight: true });
  lotProp(scene, 'tamarisk', { sink: 3 });
  lotProp(scene, 'cave', { sink: 4, straight: true });
  lotProp(scene, 'scale', { sink: 2 });
  lotProp(scene, 'silver', { sink: 1, icon: true });
  lotProp(scene, 'wood', { sink: 2, icon: true });
  lotProp(scene, 'waterskin', { sink: 1, icon: true });
  lotProp(scene, 'thicket', { sink: 3 });
  lotProp(scene, 'salt', { sink: 2 });
  lotProp(scene, 'brimstone', { shadow: false });
  buildPeople(scene, LOT_PEOPLE);
  // the talk portraits (tools/art/lot_portraits.mjs)
  for (const [id, entry] of Object.entries(PORTRAITS as Record<string, PortraitAsset>)) MANIFEST.portraits[`lot-${id}`] ??= entry;
}
