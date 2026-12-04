#!/usr/bin/env node
// The people of Babel's talk portraits, cut from three generated sheets
// (art/prompts/babel.json, the Noah way: Adam's portrait as the reference,
// each face matching its sprite in art.ts BABEL_PEOPLE). Writes
// public/assets/babel/faces/ and src/data/babel/portraits.json.
//
//   node tools/art/babel_portraits.mjs [--debug]
import { cutPortraits, rehue } from './portrait_cut.mjs';

/** Each sheet's people in reading order (rows top to bottom, left to right). */
const SHEETS = {
  'babel-portraits-men': ['builder', 'brickmaker', 'old-man', 'keeper', 'stoker', 'moulder', 'slimer', 'young-man'],
  'babel-portraits-more': ['master', 'mason', 'carrier-a', 'carrier-b', 'child-a', 'child-c', 'child-b'],
  'babel-portraits-women': ['woman-a', 'woman-b', 'old-woman', 'woman-c', 'stout-woman', 'carrier-c'],
};

/** Eyes (centres) and mouth (middle of its closing line, width[, reach]), measured on the cut portraits. */
const FACES = {
  'builder': { eyes: [[39, 37], [61, 37]], mouth: [48, 55, 12] },
  'brickmaker': { eyes: [[35, 36], [57, 36]], mouth: [48, 55, 12, 0], recolor: rehue(37, 100, 24, 1.3) },
  'old-man': { eyes: [[39, 34], [55, 34]], mouth: [48, 55, 10, 0] },
  'keeper': { eyes: [[39, 32], [60, 32]], mouth: [48, 51, 12, 0] },
  'stoker': { eyes: [[35, 36], [58, 36]], mouth: [47.5, 56, 13, 0] },
  'moulder': { eyes: [[40, 35], [59, 35]], mouth: [47.5, 53, 13] },
  'slimer': { eyes: [[35, 34], [60, 34]], mouth: [48, 56, 12, 0] },
  'young-man': { eyes: [[35, 36], [59, 36]], mouth: [46.5, 53, 13, 0] },
  'master': { eyes: [[39, 31], [58, 31]], mouth: [47, 48, 12, 0] },
  'mason': { eyes: [[36, 31], [60, 31]], mouth: [48, 48, 12, 0] },
  'carrier-a': { eyes: [[35, 34], [58, 34]], mouth: [47.5, 51, 13, 0] },
  'carrier-b': { eyes: [[35, 34], [58, 34]], mouth: [47.5, 50, 13, 0] },
  'child-a': { eyes: [[35, 41], [60, 41]], mouth: [48.5, 56, 13] },
  'child-c': { eyes: [[34, 42], [55, 42]], mouth: [47.5, 57, 13] },
  'child-b': { eyes: [[38, 48], [57, 48]], mouth: [47.5, 62, 13] },
  'woman-a': { eyes: [[36, 45], [58, 45]], mouth: [47.5, 59, 13] },
  'woman-b': { eyes: [[36, 39], [57, 39]], mouth: [46.5, 56, 13], recolor: rehue(37, 100, 60, 0.12) },
  'old-woman': { eyes: [[38, 38], [57, 38]], mouth: [47.5, 55, 13] },
  'woman-c': { eyes: [[35, 36], [59, 36]], mouth: [47.5, 52, 13] },
  'stout-woman': { eyes: [[33, 38], [57, 38]], mouth: [46, 53, 12] },
  'carrier-c': { eyes: [[40, 36], [58, 36]], mouth: [47.5, 52, 13] },
};

cutPortraits({ sheets: SHEETS, faces: FACES, out: 'assets/babel/faces', json: 'src/data/babel/portraits.json', debug: process.argv.includes('--debug') });
