#!/usr/bin/env node
// Noah's people's talk portraits, cut from the two generated sheets
// (art/generated/noah-portraits-men, -women; the maintainer: "create them
// with OpenAI, taking Adam from story 1 as the reference"). Each bust is
// fitted to Adam's portrait (94 x 87, bottom-aligned, centred), and its blink
// (half shut, shut) and talk (half open, open) patches are made from the
// face itself: the eyes are found by their whites, the mouth by the darkest
// line under them. Writes public/assets/noah/faces/ and
// src/data/noah/portraits.json.
//
//   node tools/art/noah_portraits.mjs [--debug]
import { cutPortraits } from './portrait_cut.mjs';

const OUT = 'assets/noah/faces';
const DEBUG = process.argv.includes('--debug');

/** Each sheet's people in reading order (rows top to bottom, left to right). */
const SHEETS = {
  // (null: drawn again in a later sheet with the mouth closed, so it can open as they talk)
  'noah-portraits-men': ['noah', 'shem', null, 'japheth', 'wicked', null, 'wicked-c', 'giant'],
  'noah-portraits-women': ['noah-wife', 'shem-wife', null, 'japheth-wife', 'wicked-woman'],
  // the people of the city each their own face (the maintainer: faces were repeated)
  // (the first, dark-skinned, was Ham's: kept as a man for later, the maintainer)
  'noah-portraits-more': ['stranger', 'wicked-b', 'thief', 'baker', 'debtor', 'farmer', 'mocker', 'ham-wife'],
  // Ham again, with his family's skin (the maintainer: a dark-skinned son did not fit)
  'noah-portraits-ham': ['ham'],
};

/**
 * Where each face's eyes (centres) and mouth (the middle of its closing line,
 * and its width) are, measured on the cut portraits (a grid of 10 px over
 * them). An open smile's line is under the teeth: talking opens it further.
 * A fourth number: how far (rows) the seam may wander from the line (0 in a
 * beard: its dark hair pulled the seam apart).
 */
const FACES = {
  noah: { eyes: [[37.7, 34.9], [57, 34.9]], mouth: [47, 53, 12] },
  shem: { eyes: [[39.2, 34.2], [57.7, 34.2]], mouth: [47.5, 52, 12] },
  // (eyes measured again: the blink lids sat on his brows; the mouth opens
  // between his moustache and lower lip, drawn by hand: the lens read as a box)
  ham: { eyes: [[38, 35], [56.5, 35]], mouth: [46.5, 52, 12, 0],
    shape: [
      [[-3.5, 4.5], [-1.5, 2.5]],
      [[-4.5, 5.5], [-3.5, 4.5], [-1.5, 2.5]],
    ],
  },
  stranger: { eyes: [[38.5, 33.5], [58.6, 33.5]], mouth: [47.5, 51, 12] },
  // (seam held on its line: the lips' light middle pulled it a row down, a notch over the open mouth)
  japheth: { eyes: [[36.3, 37.7], [56.3, 37.7]], mouth: [45.5, 54, 15, 0] },
  wicked: { eyes: [[45.6, 34.2], [62.6, 34.2]], mouth: [54.5, 52, 13] },
  'wicked-b': { eyes: [[35.3, 30.1], [55.1, 30.1]], mouth: [44, 49, 14] },
  'wicked-c': { eyes: [[36.3, 37], [52.7, 37.3]], mouth: [44.5, 54, 15] },
  // (a narrower mouth opening round, an oval: the lens across the whole width read as a box)
  // (the mouth opens between his lips, the lower one pulled down: a hole cut
  // in it, with a lip drawn under, looked worse, the maintainer)
  giant: { eyes: [[38.5, 28.5], [55.5, 28.5]], mouth: [46.5, 46, 9, 0],
    shape: [
      [[-3.5, 4.5], [-1.5, 2.5]],
      [[-4.5, 5.5], [-3.5, 4.5], [-1.5, 2.5]],
    ],
  },
  thief: { eyes: [[37, 39.8], [56.4, 39.8]], mouth: [46, 58, 12] },
  baker: { eyes: [[37, 31], [57, 31]], mouth: [46.5, 50, 12, 0] },
  debtor: { eyes: [[38.5, 33.8], [56.4, 33.8]], mouth: [46.5, 53, 14] },
  farmer: { eyes: [[38.5, 32.9], [56.4, 32.9]], mouth: [47, 52, 14, 0] },
  mocker: { eyes: [[37.6, 35.3], [55.5, 35.3]], mouth: [45.5, 54, 12] },
  'noah-wife': { eyes: [[37.7, 36.3], [57.7, 36.3]], mouth: [46.5, 54, 16] },
  'shem-wife': { eyes: [[37.7, 43.4], [57, 43.4]], mouth: [46.5, 60, 15] },
  'ham-wife': { eyes: [[35.7, 38.5], [55.5, 38.5]], mouth: [45, 54, 15] },
  'japheth-wife': { eyes: [[37.7, 37], [58.4, 37]], mouth: [46.5, 54, 15] },
  'wicked-woman': { eyes: [[36.3, 41.9], [56.3, 41.9]], mouth: [46.5, 58, 12] },
};

cutPortraits({ sheets: SHEETS, faces: FACES, out: OUT, json: 'src/data/noah/portraits.json', debug: DEBUG });
