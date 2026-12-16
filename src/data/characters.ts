/**
 * Characters that can speak or appear in the world. `voice` is the pitch
 * of the soft text blip while their lines are revealed.
 */
export interface CharacterDef {
  nameKey: string;
  portrait: string | null;
  /** Sprite set in the asset manifest (characters.<sprite>.<outfit>.<dir>). */
  sprite?: string;
  outfit?: string;
  voice: number;
  speed: number;
}

export const CHARACTERS: Record<string, CharacterDef> = {
  adam: { nameKey: 'characters.adam', portrait: 'adam', sprite: 'adam', outfit: 'leaves', voice: 150, speed: 170 },
  eve: { nameKey: 'characters.eve', portrait: 'eve', sprite: 'eve', outfit: 'leaves', voice: 240, speed: 170 },
  god: { nameKey: 'characters.god', portrait: 'god', sprite: 'god', outfit: 'robe', voice: 110, speed: 110 },
  serpent: { nameKey: 'characters.serpent', portrait: 'serpent', voice: 320, speed: 90 },
  // Genesis 4: Adam's sons, drawn from his sprite in the tunic God made
  cain: { nameKey: 'characters.cain', portrait: 'cain', sprite: 'cain', outfit: 'tunic', voice: 135, speed: 140 },
  abel: { nameKey: 'characters.abel', portrait: 'abel', sprite: 'abel', outfit: 'tunic', voice: 175, speed: 170 },
  // Genesis 6–9: Noah, his house and the wicked of his day, drawn from Adam and Eve
  noah: { nameKey: 'characters.noah', portrait: 'noah-noah', voice: 125, speed: 140 },
  'noah-wife': { nameKey: 'characters.noah-wife', portrait: 'noah-noah-wife', voice: 220, speed: 150 },
  shem: { nameKey: 'characters.shem', portrait: 'noah-shem', voice: 150, speed: 165 },
  ham: { nameKey: 'characters.ham', portrait: 'noah-ham', voice: 160, speed: 165 },
  japheth: { nameKey: 'characters.japheth', portrait: 'noah-japheth', voice: 170, speed: 165 },
  'shem-wife': { nameKey: 'characters.shem-wife', portrait: 'noah-shem-wife', voice: 235, speed: 160 },
  'ham-wife': { nameKey: 'characters.ham-wife', portrait: 'noah-ham-wife', voice: 245, speed: 160 },
  'japheth-wife': { nameKey: 'characters.japheth-wife', portrait: 'noah-japheth-wife', voice: 255, speed: 160 },
  wicked: { nameKey: 'characters.wicked', portrait: 'noah-wicked', voice: 140, speed: 170 },
  'wicked-b': { nameKey: 'characters.wicked-b', portrait: 'noah-wicked-b', voice: 130, speed: 170 },
  'wicked-c': { nameKey: 'characters.wicked-c', portrait: 'noah-wicked-c', voice: 165, speed: 170 },
  'wicked-woman': { nameKey: 'characters.wicked-woman', portrait: 'noah-wicked-woman', voice: 250, speed: 170 },
  giant: { nameKey: 'characters.giant', portrait: 'noah-giant', voice: 90, speed: 130 },
  thief: { nameKey: 'characters.thief', portrait: 'noah-thief', voice: 175, speed: 180 },
  baker: { nameKey: 'characters.baker', portrait: 'noah-baker', voice: 125, speed: 155 },
  debtor: { nameKey: 'characters.debtor', portrait: 'noah-debtor', voice: 145, speed: 150 },
  farmer: { nameKey: 'characters.farmer', portrait: 'noah-farmer', voice: 120, speed: 155 },
  mocker: { nameKey: 'characters.mocker', portrait: 'noah-mocker', voice: 185, speed: 175 },
  // Genesis 11: the builders of Babel, drawn from Noah's people
  'builder': { nameKey: 'characters.builder', portrait: 'babel-builder', voice: 150, speed: 165 },
  'brickmaker': { nameKey: 'characters.brickmaker', portrait: 'babel-brickmaker', voice: 140, speed: 160 },
  'old-man': { nameKey: 'characters.old-man', portrait: 'babel-old-man', voice: 115, speed: 120 },
  'woman-a': { nameKey: 'characters.woman-a', portrait: 'babel-woman-a', voice: 230, speed: 160 },
  'keeper': { nameKey: 'characters.keeper', portrait: 'babel-keeper', voice: 125, speed: 150 },
  'stoker': { nameKey: 'characters.stoker', portrait: 'babel-stoker', voice: 135, speed: 160 },
  'woman-b': { nameKey: 'characters.woman-b', portrait: 'babel-woman-b', voice: 240, speed: 160 },
  'child-a': { nameKey: 'characters.child-a', portrait: 'babel-child-a', voice: 300, speed: 190 },
  'moulder': { nameKey: 'characters.moulder', portrait: 'babel-moulder', voice: 145, speed: 160 },
  'slimer': { nameKey: 'characters.slimer', portrait: 'babel-slimer', voice: 130, speed: 155 },
  'young-man': { nameKey: 'characters.young-man', portrait: 'babel-young-man', voice: 165, speed: 175 },
  'master': { nameKey: 'characters.master', portrait: 'babel-master', voice: 120, speed: 145 },
  'mason': { nameKey: 'characters.mason', portrait: 'babel-mason', voice: 140, speed: 155 },
  'old-woman': { nameKey: 'characters.old-woman', portrait: 'babel-old-woman', voice: 210, speed: 125 },
  'woman-c': { nameKey: 'characters.woman-c', portrait: 'babel-woman-c', voice: 250, speed: 160 },
  'child-b': { nameKey: 'characters.child-b', portrait: 'babel-child-b', voice: 310, speed: 195 },
  'stout-woman': { nameKey: 'characters.stout-woman', portrait: 'babel-stout-woman', voice: 215, speed: 150 },
  'child-c': { nameKey: 'characters.child-c', portrait: 'babel-child-c', voice: 320, speed: 195 },
  'carrier-a': { nameKey: 'characters.carrier-a', portrait: 'babel-carrier-a', voice: 150, speed: 165 },
  'carrier-b': { nameKey: 'characters.carrier-b', portrait: 'babel-carrier-b', voice: 140, speed: 165 },
  'carrier-c': { nameKey: 'characters.carrier-c', portrait: 'babel-carrier-c', voice: 160, speed: 165 },
  // Genesis 12–15: Abram and those he meets, drawn from Adam's sprite
  'abram': { nameKey: 'characters.abram', portrait: 'abraham-abram', voice: 140, speed: 160 },
  'sarai': { nameKey: 'characters.sarai', portrait: 'abraham-sarai', voice: 235, speed: 160 },
  'lot': { nameKey: 'characters.lot', portrait: 'abraham-lot', voice: 150, speed: 165 },
  'pharaoh': { nameKey: 'characters.pharaoh', portrait: 'abraham-pharaoh', voice: 115, speed: 120 },
  'prince': { nameKey: 'characters.prince', portrait: 'abraham-prince', voice: 145, speed: 155 },
  'guard': { nameKey: 'characters.guard', portrait: 'abraham-guard', voice: 130, speed: 150 },
  'egyptian-woman': { nameKey: 'characters.egyptian-woman', portrait: 'abraham-egyptian-woman', voice: 240, speed: 155 },
  'melchizedek': { nameKey: 'characters.melchizedek', portrait: 'abraham-melchizedek', voice: 120, speed: 120 },
  'herdsman-a': { nameKey: 'characters.herdsman-a', portrait: 'abraham-herdsman-a', voice: 135, speed: 165 },
  'herdsman-b': { nameKey: 'characters.herdsman-b', portrait: 'abraham-herdsman-b', voice: 160, speed: 165 },
  'fugitive': { nameKey: 'characters.fugitive', portrait: 'abraham-fugitive', voice: 175, speed: 190 },
  'eliezer': { nameKey: 'characters.eliezer', portrait: 'abraham-eliezer', voice: 125, speed: 150 },
  'servant': { nameKey: 'characters.servant', portrait: 'abraham-servant', voice: 145, speed: 165 },
  'servant-b': { nameKey: 'characters.servant-b', portrait: 'abraham-servant', voice: 155, speed: 165 },
  'servant-c': { nameKey: 'characters.servant-c', portrait: 'abraham-servant', voice: 140, speed: 165 },
  'sodom-king': { nameKey: 'characters.sodom-king', portrait: 'abraham-sodom-king', voice: 125, speed: 130 },
  'soldier': { nameKey: 'characters.soldier', portrait: 'abraham-soldier', voice: 130, speed: 175 },
  'soldier-b': { nameKey: 'characters.soldier-b', portrait: 'abraham-soldier', voice: 140, speed: 175 },
  // Genesis 16–23: Abraham's second chapter (lot/art.ts LOT_PEOPLE); Abram and Sarai renamed (17:5, 15)
  'abraham': { nameKey: 'characters.abraham', portrait: 'abraham-abram', voice: 140, speed: 160 },
  'sarah': { nameKey: 'characters.sarah', portrait: 'abraham-sarai', voice: 235, speed: 160 },
  'hagar': { nameKey: 'characters.hagar', portrait: 'lot-hagar', voice: 245, speed: 165 },
  'ishmael': { nameKey: 'characters.ishmael', portrait: 'lot-ishmael', voice: 220, speed: 185 },
  'angel': { nameKey: 'characters.angel', portrait: 'lot-angel', voice: 150, speed: 140 },
  'angel-b': { nameKey: 'characters.angel', portrait: 'lot-angel-b', voice: 160, speed: 140 },
  'visitor': { nameKey: 'characters.visitor', portrait: 'lot-visitor', voice: 110, speed: 120 },
  'lot-wife': { nameKey: 'characters.lot-wife', portrait: 'lot-lot-wife', voice: 230, speed: 160 },
  'daughter-a': { nameKey: 'characters.daughter-a', portrait: 'lot-daughter-a', voice: 260, speed: 170 },
  'daughter-b': { nameKey: 'characters.daughter-b', portrait: 'lot-daughter-b', voice: 280, speed: 175 },
  'abimelech': { nameKey: 'characters.abimelech', portrait: 'lot-abimelech', voice: 125, speed: 140 },
  'isaac': { nameKey: 'characters.isaac', portrait: 'lot-isaac', voice: 290, speed: 185 },
  'phicol': { nameKey: 'characters.phicol', portrait: 'lot-phicol', voice: 120, speed: 150 },
  'ephron': { nameKey: 'characters.ephron', portrait: 'lot-ephron', voice: 135, speed: 140 },
  'sodom-man': { nameKey: 'characters.sodom-man', portrait: 'lot-sodom-man', voice: 150, speed: 175 },
  'sodom-man-b': { nameKey: 'characters.sodom-man', portrait: 'lot-sodom-man-b', voice: 115, speed: 160 },
  'son-in-law': { nameKey: 'characters.son-in-law', portrait: 'lot-son-in-law', voice: 160, speed: 175 },
  'son-in-law-b': { nameKey: 'characters.son-in-law', portrait: 'lot-son-in-law', voice: 150, speed: 175 },
  narrator: { nameKey: 'characters.narrator', portrait: null, voice: 180, speed: 0 },
};

/** Characters the player can control. */
export type PlayableId = 'adam' | 'eve';
