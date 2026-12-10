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

/** Eyes (centres) and mouth (middle of its closing line, width[, reach]), measured on the cut portraits. */
const FACES = {
  abram: { eyes: [[39,34], [56,34]], mouth: [47, 50, 12, 0] },
  sarai: { eyes: [[43,34], [57.5,34]], mouth: [50.5, 53.5, 12] },
  lot: { eyes: [[35.5,34], [54.5,34]], mouth: [44.5, 52.5, 12, 0] },
  pharaoh: { eyes: [[34.5,34], [53,34]], mouth: [43.5, 53.5, 12] },
  prince: { eyes: [[39,30.5], [56,30.5]], mouth: [47, 50, 12] },
  guard: { eyes: [[38.5,30.5], [57,30.5]], mouth: [48, 50, 12] },
  'egyptian-woman': { eyes: [[38.5,30.5], [54.5,30.5]], mouth: [46.5, 50, 12] },
  melchizedek: { eyes: [[34.5,30.5], [51.5,30.5]], mouth: [43, 48, 12, 0] },
  'herdsman-a': { eyes: [[40,35], [58.5,35]], mouth: [49.5, 53, 12, 0] },
  'herdsman-b': { eyes: [[39.5,35], [56,35]], mouth: [48, 53, 12, 0] },
  fugitive: { eyes: [[35.5,36], [55.5,36]], mouth: [45.5, 53.5, 12, 0] },
  eliezer: { eyes: [[37.5,35], [55.5,35]], mouth: [46, 53, 12, 0] },
  servant: { eyes: [[37.5,36], [57,36]], mouth: [47, 53.5, 12] },
  'sodom-king': { eyes: [[38.5,39], [57,39]], mouth: [47.5, 56, 12, 0] },
  soldier: { eyes: [[38.5,41.5], [55.5,41.5]], mouth: [47, 58, 12, 0] },
};

cutPortraits({ sheets: SHEETS, faces: FACES, out: 'assets/abraham/faces', json: 'src/data/abraham/portraits.json', debug: process.argv.includes('--debug') });
