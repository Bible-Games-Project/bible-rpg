#!/usr/bin/env node
// The talk portraits of Abram's chapter (Genesis 12–15), cut from two
// generated sheets (art/prompts/abraham.json, the Noah way: Adam's portrait
// as the reference, each face matching its sprite in abraham/art.ts
// ABRAM_PEOPLE). Writes public/assets/abraham/faces/ and
// src/data/abraham/portraits.json.
//
//   node tools/art/abraham_portraits.mjs [--debug]
import { cutPortraits } from './portrait_cut.mjs';

/** Each sheet's people in reading order (rows top to bottom, left to right). */
const SHEETS = {
  'abraham-portraits-a': ['abram', 'sarai', 'lot', 'pharaoh', 'prince', 'guard', 'egyptian-woman', 'melchizedek'],
  'abraham-portraits-b': ['herdsman-a', 'herdsman-b', 'fugitive', 'eliezer', 'servant', 'sodom-king', 'soldier'],
};

/** Eyes (centres) and mouth (middle of its closing line, width[, reach]), measured on the cut portraits
 * (re-measured on 8x crops, 22 Dec 2026: the maintainer saw mouths and blinks off the face). */
const FACES = {
  abram: { eyes: [[36.5,33], [56.5,33]], mouth: [47, 52, 12] },
  sarai: { eyes: [[37.5,34.5], [56.5,34.5]], mouth: [47, 51, 12] },
  lot: { eyes: [[38,34.5], [56.5,34.5]], mouth: [47.5, 51, 12] },
  pharaoh: { eyes: [[37.5,34], [56.5,34]], mouth: [47, 50, 12] },
  prince: { eyes: [[36.5,30.5], [55.5,30.5]], mouth: [47, 48, 12] },
  guard: { eyes: [[37,30.5], [55,30.5]], mouth: [46.5, 48, 12] },
  'egyptian-woman': { eyes: [[36.5,32], [57,32]], mouth: [47, 49, 12] },
  melchizedek: { eyes: [[35.5,30.5], [55.5,30.5]], mouth: [47.5, 51, 12] },
  'herdsman-a': { eyes: [[40,35.5], [58.5,35.5]], mouth: [49.5, 50, 12] },
  'herdsman-b': { eyes: [[38,35], [56.5,35]], mouth: [47.5, 50, 12] },
  fugitive: { eyes: [[38.5,36.5], [56,36.5]], mouth: [48, 52, 12] },
  eliezer: { eyes: [[37,35], [55,35]], mouth: [46.5, 52, 12] },
  servant: { eyes: [[37.5,36.5], [56,36.5]], mouth: [47, 53, 12] },
  'sodom-king': { eyes: [[38.5,39], [56,39]], mouth: [47.5, 55, 12, 0] },
  soldier: { eyes: [[38.5,41], [54.5,41]], mouth: [46.5, 57, 12] },
};

cutPortraits({ sheets: SHEETS, faces: FACES, out: 'assets/abraham/faces', json: 'src/data/abraham/portraits.json', debug: process.argv.includes('--debug') });
