import type { WorkshopCatalog } from '../core/types';

// Short regular words, including simple blends, digraphs, inflections and silent-e words.
const SOUND_OUT = `
  all big dip far fix flag job low out patch plant ramp see smart sped splash split steep sun
  risk saved shifted take that them time took tops trap wall
  as at back bad bag bend bends bit bite black blast blend block blocks box branch bridge bug buds bump bumps
  can catch check chill chomp chug cliff cold cool crack cracked cross cut dash dark deep den dent did dig dirt
  drop drags duck ducks dug fast fell fern ferns fish fit flat flex flop fluff fog frog fun gap gas
  get got grab grass green grip gripped gulp had hang hard hat heat held help hid hide hill hit hits hold
  honk hop hot hum hush in jump kept kick kit lag lab land last let lift lit log long lot match mix mud must nap
  nest next not nut off or pack pass past path pest pick pile plants pop quick ran red rev rig rock rocks
  run ruts sand scat seen set shake shape sharp shell shift shop shook short shut side sink sip sit skid skin slick
  slid slim slip slush small snap snack snag soft spot stack stand step stick sticky still stop stretch stuck
  swam swim swish tall tap test thick thin this thump tight tint top track trip trunk try tug twist up
  weak well went will with zip
`;
// Added 2026-11-25 with the parent's Starter rewrite: more regular words (digraphs, silent e, -igh, -ar, -ow).
const SOUND_OUT_MORE = `
  an asleep baby balls bang be biggest birds bonk boxes brr buckets car cars climb close colors dents down drive ends
  fall fastest flags for gets has hear here high hole how ice if keep kids lizard light looks look lots mats naps
  need night pal pull push quiet road roll runs seek shade shakes shh sneak sniffs snow so stay stops stream
  lowest old shaky tallest ten too toys tree trees under wake warm wide wiggle wind wobbles
`;
// Added 2026-12-07 for Faery Tale, reviewed with the parent: regular words using patterns already taught
// (blends, digraphs, silent e, -ll, ow, ee, ar, or). "bush" not "hedge", "dress" not "gown", "cart" not
// "coach", "field" not "meadow", and "bean stalk" as two words -- all picked for decodability over flavour.
const SOUND_OUT_FAERY = `
  pond troll king ball gold bell song sing sings spell wish wand wings wing melt melts frost wet damp
  wood woods leaf leaves seed root moss stone flap rope steps drip storm trick helps sunny taller climbs
  thorn thorns bush door straw rain moon star stars glow glows grow grows blows shine shines vine tune
  creep sweet sleep huge tiny wakes dress crown mouse queen bean stalk cart field
  flower tower ladder carry carries flies pumpkin
`;
// Regular words used by the first Faery Tale wording pass.
const SOUND_OUT_FAERY_MORE = `
  beat blow both buzz card cloak days dry falls flew grand hands hops like loud make mice more note plug ride ring send shuts
  softly spark spin strong things tip turn way
`;
/**
 * Added 2026-12-19 at the user's request: "Back to Faery Tale" does not fit the split-screen results button, so
 * Faery's room button says "Return" -- "re" in front of the already-taught "turn".
 */
const SOUND_OUT_BUTTONS = 'return';
const SIGHT_WORDS = 'a the is to you it of and I go no do put on are they there your have from many water';
/** Words a Starter line may need even though a beginner can't sound them out (they name the thing in the scene). */
const NEEDED_WORDS = 'dino tractor parade river purple size paint'
  // Faery Tale (2026-12-07): irregular, but they name the thing in the scene. "faery" is the game's own
  // name, the same exemption "dino" already has.
  + ' faery palace lantern magic friend pixie charm'
  + ' shoe shoes dance one work'
  // Faery Tale (2026-12-18): the Element station's parts read as "the Fire element" (catalog.ts's
  // partPhrases), so every level-1 fail line naming one carries this word. Same exemption as "magic" and
  // "lantern": it names the thing on the station sign, and the alternative is a New Reader never being told
  // which part they are missing.
  + ' element';
/** Words a grown-up reviewer approved for Starter lines in the 2026-11-29 wording review. */
const REVIEWED_WORDS = 'across away color crossed find fly found free open gulped heavy helped hurt landed matched parts pulled pushed saw stopped very was';
/** Starter lines a grown-up reviewer approved past the usual word limit (matched as the end of the rendered line). */
export const STARTER_LONG_LINES: readonly string[] = [
  'did not get cold.', 'helped to stay warm.', 'hit the log away.', 'helped stay on the road.', 'let ducks see you.',
  'did not crack the bridge.', 'was the flag color.', 'hid in the plants.', 'got up on top.', 'helped find the nest.',
  'did match the sand.', 'hid from the fish.', 'The skin did match the sand.', 'got across with no slip.',
];
/** One-word exclamations that may stand alone as a Starter sentence. */
export const STARTER_INTERJECTIONS = new Set(['fog', 'splash', 'brr', 'shh', 'bonk']);

export const STARTER_DENYLIST = new Set([
  'frost', 'needed', 'bright', 'delivery', 'clearance', 'toughness', 'handling', 'camouflage',
  'efficiency', 'acceleration', 'traction', 'slippery', 'vehicle', 'insulation', 'maneuver',
]);

const allowed = new Set(`${SOUND_OUT} ${SOUND_OUT_MORE} ${SOUND_OUT_FAERY} ${SOUND_OUT_FAERY_MORE} ${SOUND_OUT_BUTTONS} ${SIGHT_WORDS.toLowerCase()} ${NEEDED_WORDS} ${REVIEWED_WORDS}`.trim().split(/\s+/));
const escape = (s: string) => s.replace(/[.*+?${}()|[\]\\]/g, '\$&');
const masks = new WeakMap<WorkshopCatalog, RegExp>();

/** Replace complete, case-sensitive names with one token. Aliases and individual words of a name carry no exemption. */
function maskStarterNames(cat: WorkshopCatalog, line: string): string {
  let mask = masks.get(cat);
  if (!mask) {
    const names = [...cat.variants.map((v) => v.name), ...cat.aspects.map((a) => a.label)];
    mask = new RegExp(`(?<![\\p{L}\\p{N}])(?:${names.sort((a, b) => b.length - a.length).map(escape).join('|')})(?![\\p{L}\\p{N}])`, 'gu');
    masks.set(cat, mask);
  }
  return line.replace(mask, '#').replace(/\{(?:part|parts|aspect)\}/g, '#');
}

export function starterWordProblems(cat: WorkshopCatalog, line: string): string[] {
  const words = maskStarterNames(cat, line).toLowerCase().match(/[\p{L}\p{N}]+(?:['’][\p{L}]+)*/gu) ?? [];
  return [...new Set(words.filter((word) => STARTER_DENYLIST.has(word) || !allowed.has(word)))];
}
