import type { StarterSpec, VariantId, WorkshopCatalog } from '../../core/types';
import { CLEVER_WIN_PHRASES } from '../cleverWinPhrases';
import { partPhrases } from '../stories';
import { FAERY_ASPECTS, FAERY_VARIANTS } from './variants';
import { FAERY_STATS } from './stats';
import { FAERY_SCENARIOS } from './scenarios';
import { FAERY_FACET_PHRASES, FAERY_SCENARIO_PHRASES } from './phrases';
import { FAERY_STORIES, FAERY_PRACTICE_STORIES, FAERY_PRACTICE_FAIL } from './stories';
import { FAERY_SUCCESS_PHRASES } from './successPhrases';
export { FAERY_SCENE_NOTES } from './sceneNotes';

export const FAERY_UNLOCK_ORDER: readonly VariantId[] = [
  'element.water', 'wand.dazzle', 'shoes.flippers', 'wand.enlarge', 'element.ice',
  'wings.feathery', 'clothes.shadowCloak', 'lantern.moonBeam', 'head.leafBonnet',
  'song.working', 'shoes.ballet', 'element.earth', 'wand.disenchant', 'head.helmet',
  'clothes.barkArmor', 'wings.beetle', 'lantern.sunrise', 'extra.basket', 'friend.frog', 'song.morning',
  'shoes.ruby', 'extra.bell', 'friend.firefly', 'song.love', 'wand.enchant',
  'friend.bumblebee', 'head.pointyHat', 'wings.butterfly', 'clothes.ballGown', 'song.wish',
  'extra.pixieDust', 'extra.loveNote', 'friend.seahorse', 'lantern.starlight', 'shoes.glass',
];
const one = (id: string, scenario: string, facet: string, level = 1, shopPart?: VariantId): StarterSpec =>
  ({ id, stages: [{ scenario, facets: [{ facet, level }] }], ...(shopPart ? { shopPart } : {}) });
export const FAERY_STARTERS: readonly StarterSpec[] = [
  one('faery-start-fly', 'thornHedge', 'thornHedge.over'),
  one('faery-start-tough', 'thornHedge', 'thornHedge.push', 1, 'clothes.barkArmor'),
  one('faery-start-fire', 'frozenDoor', 'frozenDoor.melt'),
  one('faery-start-gown', 'palaceBall', 'palaceBall.style', 1, 'clothes.ballGown'),
  one('faery-start-shrink', 'mouseDoor', 'mouseDoor.shrink'),
  one('faery-start-rain', 'rainyWalk', 'rainyWalk.warm'),
  one('faery-start-cool', 'sunnyMeadow', 'sunnyMeadow.cool', 1, 'element.ice'),
];
export const FAERY_CATALOG: WorkshopCatalog = {
  id: 'faery', title: 'Faery Tale', stats: FAERY_STATS, aspects: FAERY_ASPECTS,
  variants: FAERY_VARIANTS, scenarios: FAERY_SCENARIOS,
  facetPhrases: FAERY_FACET_PHRASES, scenarioPhrases: FAERY_SCENARIO_PHRASES,
  cleverWinPhrases: CLEVER_WIN_PHRASES, successPhrases: FAERY_SUCCESS_PHRASES,
  stories: FAERY_STORIES, practiceStories: FAERY_PRACTICE_STORIES, practiceFail: FAERY_PRACTICE_FAIL,
  partAliases: {
    quick: ['shoes.ruby'], climb: ['shoes.climbing'], fly: ['wings.dragonfly', 'extra.pixieDust'],
    bug: ['friend.bumblebee'], quiet: ['clothes.shadowCloak'], song: ['song.working'],
    hat: ['head.pointyHat'], light: ['lantern.starlight'],
  },
  partPhrases: partPhrases(FAERY_VARIANTS, {
    exact: {
      'clothes.barkArmor': 'Bark Armor',
      'element.wind': 'the Wind element', 'element.fire': 'the Fire element', 'element.ice': 'the Ice element',
      'element.water': 'the Water element', 'element.earth': 'the Earth element',
      'wand.sparkle': 'Sparkle magic', 'wand.dazzle': 'Dazzle magic', 'wand.enlarge': 'the Enlarge spell',
      'wand.shrink': 'the Shrink spell', 'wand.disenchant': 'the Disenchant spell', 'wand.enchant': 'the Enchant spell',
      'lantern.glowMoss': 'Glow Moss', 'lantern.starlight': 'Starlight', 'lantern.sunrise': 'Sunrise Shine',
      'extra.pixieDust': 'Pixie Dust',
    },
  }),
  unlockOrder: FAERY_UNLOCK_ORDER, starters: FAERY_STARTERS,
};

