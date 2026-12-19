/** Faery Tale scenarios and their challenge facets. */
import type { AspectId, BasicCheck, Check, FacetDef, ScenarioDef, StatId } from '../../core/types';

const atLeast = (stat: StatId, min: number): BasicCheck => ({ kind: 'statMin', stat, min });
const atMost = (stat: StatId, max: number): BasicCheck => ({ kind: 'statMax', stat, max });
const tag = (value: string): BasicCheck => ({ kind: 'tag', tag: value });

/** `table[i]` is the checks for level i + 1; levels beyond the table repeat its last entry. */
function facet(id: string, table: Check[][], hintAspect: AspectId, minTier: number): FacetDef {
  return {
    id,
    levels: table.map((_, i) => i + 1),
    check: (level) => table[Math.max(0, Math.min(table.length - 1, Math.round(level) - 1))].map((c) => ({ ...c })),
    hintAspect,
    views: ['side'],
    minTier,
  };
}

const scenario = (id: string, label: string, minTier: number, facets: FacetDef[]): ScenarioDef => ({ id, label, minTier, facets });
const anyOf = (...options: BasicCheck[][]): Check => ({ kind: 'anyOf', options });

export const FAERY_SCENARIOS: readonly ScenarioDef[] = [
  scenario('thornHedge', 'The Thorn Bush', 0, [
    facet('thornHedge.over', [
      [atLeast('fly', 4)], [atLeast('fly', 6)], [atLeast('fly', 8)],
    ], 'wings', 0),
    facet('thornHedge.push', [
      [atLeast('tough', 5)], [atLeast('tough', 7)],
    ], 'clothes', 0),
  ]),
  scenario('frozenDoor', 'The Frozen Door', 0, [
    facet('frozenDoor.melt', [
      [tag('element:fire')],
      [tag('element:fire'), atLeast('magic', 4)],
      [tag('element:fire'), atLeast('magic', 7)],
    ], 'element', 0),
  ]),
  // Cinderella is a three-beat story, so this is the one scenario with three facets: the dress, getting
  // there in time, and the glass slipper. shoes.glass is the last unlock, so `slipper` is a late payoff.
  scenario('palaceBall', 'The Ball at the Palace', 0, [
    facet('palaceBall.style', [
      [atLeast('style', 5)], [atLeast('style', 8)], [atLeast('style', 11)],
    ], 'clothes', 0),
    // One level only: an any-of guideline row must name a part for every option, and the level-2 phrase
    // limit of 8 words caps a row at two parts. A fly/speed ladder would need three.
    facet('palaceBall.arrive', [
      [anyOf([atLeast('fly', 4)], [atLeast('speed', 6)])],
    ], 'wings', 2),
    facet('palaceBall.slipper', [
      [tag('glass')],
    ], 'shoes', 4),
  ]),
  scenario('mouseDoor', "The Mouse's Little Door", 0, [
    facet('mouseDoor.shrink', [
      [tag('shrink')], [tag('shrink'), atLeast('magic', 5)],
    ], 'wand', 0),
  ]),
  scenario('rainyWalk', 'Caught in the Rain', 0, [
    facet('rainyWalk.warm', [
      [atLeast('warmth', 4)], [atLeast('warmth', 6)],
    ], 'clothes', 0),
    facet('rainyWalk.dry', [
      [atLeast('tough', 3)], [atLeast('tough', 6)],
    ], 'extra', 2),
  ]),
  scenario('bigBadWind', 'The Big Bad Wind', 0, [
    facet('bigBadWind.calm', [
      [tag('element:wind')],
      [tag('element:wind'), atLeast('tough', 4)],
    ], 'element', 0),
  ]),
  scenario('sunnyMeadow', 'The Hot Sunny Field', 1, [
    facet('sunnyMeadow.cool', [
      [atMost('warmth', 1)], [atMost('warmth', 0)],
    ], 'clothes', 1),
  ]),
  scenario('darkWood', 'Crumbs in the Dark Wood', 1, [
    facet('darkWood.light', [
      [atLeast('glow', 3)], [atLeast('glow', 6)], [atLeast('glow', 9)],
    ], 'lantern', 1),
  ]),
  scenario('frogPond', 'The Frog by the Pond', 1, [
    facet('frogPond.spell', [
      [tag('disenchant')],
    ], 'wand', 1),
  ]),
  scenario('tallTower', 'The Tall Tower', 2, [
    facet('tallTower.up', [
      [anyOf([atLeast('climb', 5)], [atLeast('fly', 6)])],
      [anyOf([atLeast('climb', 8)], [atLeast('fly', 9)])],
    ], 'shoes', 2),
  ]),
  scenario('trollBridge', "The Troll's Bridge", 2, [
    facet('trollBridge.past', [
      [anyOf([tag('camo:leaf'), tag('natural')], [tag('song:working'), atLeast('song', 5)])],
      [tag('song:working'), atLeast('song', 5)],
    ], 'shoes', 2),
  ]),
  scenario('beanstalk', 'The Beanstalk', 2, [
    facet('beanstalk.grow', [
      [tag('element:earth')],
      [tag('element:earth'), atLeast('climb', 4)],
      [tag('element:earth'), atLeast('climb', 7)],
    ], 'element', 2),
  ]),
  scenario('piedPiper', 'The Mice Follow the Tune', 3, [
    facet('piedPiper.tune', [
      [atLeast('song', 4)], [atLeast('song', 6)],
    ], 'song', 3),
  ]),
  scenario('pumpkinCoach', 'The Pumpkin Cart', 3, [
    facet('pumpkinCoach.grow', [
      [tag('enlarge'), atLeast('carry', 5)],
    ], 'wand', 3),
  ]),
  scenario('strawToGold', 'Straw into Gold', 3, [
    facet('strawToGold.spin', [
      [tag('enchant'), atLeast('magic', 7)],
    ], 'wand', 3),
  ]),
];
