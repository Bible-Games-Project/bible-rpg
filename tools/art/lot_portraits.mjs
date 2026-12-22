#!/usr/bin/env node
// The talk portraits of Abraham's second chapter (Genesis 16–23), cut from two
// generated sheets (art/prompts/lot.json, the Noah way: Adam's portrait as the
// reference, each face matching its sprite in lot/art.ts LOT_PEOPLE). Writes
// public/assets/lot/faces/ and src/data/lot/portraits.json.
//
//   node tools/art/lot_portraits.mjs [--debug]
import { cutPortraits } from './portrait_cut.mjs';

/** Each sheet's people in reading order (rows top to bottom, left to right). */
const SHEETS = {
  'lot-portraits-a': ['hagar', 'ishmael', 'angel', 'angel-b', 'lot-wife', 'daughter-a', 'daughter-b', 'abimelech'],
  'lot-portraits-b': ['isaac', 'visitor', 'phicol', 'ephron', 'sodom-man', 'sodom-man-b', 'son-in-law'],
};

/** The glow around the angels came out pink on the magenta: its pink is dropped. */
function unpink(p) {
  const d = p.data;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] && Math.min(d[i], d[i + 2]) - d[i + 1] > 10) d[i + 3] = 0;
}

/** Eyes (centres) and mouth (middle of its closing line, width[, reach]), measured on the cut portraits
 * (re-measured on 8x crops, 22 Dec 2026: the maintainer saw mouths and blinks off the face). */
const FACES = {
  hagar: { eyes: [[40, 37.5], [58.5, 37.5]], mouth: [49, 54.5, 12] },
  ishmael: { eyes: [[38, 38], [56.5, 38]], mouth: [47, 55.5, 12] },
  angel: { eyes: [[39, 39], [57, 39]], mouth: [48, 55, 12], recolor: unpink },
  'angel-b': { eyes: [[38, 38.5], [56.5, 38.5]], mouth: [47, 54, 12], recolor: unpink },
  'lot-wife': { eyes: [[39, 36.5], [58, 36.5]], mouth: [48, 54, 12] },
  'daughter-a': { eyes: [[37.5, 36.5], [57, 36.5]], mouth: [47, 53, 12] },
  'daughter-b': { eyes: [[37, 35], [56, 35]], mouth: [46.5, 51.5, 12] },
  abimelech: { eyes: [[38, 35], [57, 35]], mouth: [47, 52.5, 12, 0] },
  isaac: { eyes: [[38.5, 39.5], [58, 39.5]], mouth: [48, 56, 12] },
  visitor: { eyes: [[38.5, 42.5], [56.5, 42.5]], mouth: [47.5, 59, 12], recolor: unpink },
  phicol: { eyes: [[37.5, 45.5], [55, 45.5]], mouth: [46.5, 60, 12] },
  ephron: { eyes: [[38, 42.5], [56, 42.5]], mouth: [47, 58.5, 12] },
  'sodom-man': { eyes: [[38, 41], [57, 41]], mouth: [47.5, 58, 12] },
  'sodom-man-b': { eyes: [[36, 31.5], [57, 31.5]], mouth: [47, 53, 12, 0] },
  'son-in-law': { eyes: [[36, 35.5], [55, 35.5]], mouth: [45.5, 53, 12] },
};

cutPortraits({ sheets: SHEETS, faces: FACES, out: 'assets/lot/faces', json: 'src/data/lot/portraits.json', debug: process.argv.includes('--debug') });
