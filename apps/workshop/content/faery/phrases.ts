import type { FacetPhrases, LeveledPhrases, ScenarioPhrases } from '../../core/types';

/** Placeholder card wording; final reading-level copy will be authored separately. */

type Words = readonly [string, string, string];
const titleWords = [
  'Big', 'Bad', 'Cold', 'Cool', 'Dark', 'Deep', 'Fast', 'Green', 'Hard', 'Hot', 'Quick', 'Sharp', 'Short',
  'Small', 'Soft', 'Tall', 'Thick', 'Thin', 'Tight', 'Weak', 'Red', 'Long', 'Low', 'High', 'Wide', 'Flat',
  'Slick', 'Sticky', 'Still', 'Warm', 'Black', 'Blue',
];
const titleThings = [
  'Hill', 'Path', 'Tree', 'Rock', 'Sun', 'Night', 'Nest', 'Den', 'Gap', 'Bug', 'Fish', 'Dirt', 'Mud',
  'Grass', 'Box', 'Flag', 'Plant', 'Snack', 'Log', 'Wall', 'Shell', 'Branch', 'Cliff', 'Track', 'Road',
  'Ruts', 'Bridge', 'Bump', 'Jump', 'Hop', 'Dash',
];
const titleNames = titleWords.flatMap((word) => titleThings.map((thing) => `${word} ${thing}`));
let titleCursor = 0;
const titles = (count: number): string[] => titleNames.slice(titleCursor, titleCursor += count);
const L = (a: string[], b: string[], c: string[]): LeveledPhrases => ({ 1: a, 2: b, 3: c });
const req = (a: Words, b: Words): LeveledPhrases => L([a[0], b[0]], [a[1], b[1]], [a[2], b[2]]);
const lowerAliases = (text: string): string => text
  .replace(/(Fire Fly|Love Song|Working Song|Wish Song|Morning Song)/g, (name) => `__${name.replace(/ /g, '_')}__`)
  .replace(/\b(Quick|Climb|Fly|Bug|Quiet|Song|Hat|Light|Shoes)\b/g, (alias) => alias.toLowerCase())
  .replace(/__([A-Za-z_]+)__/g, (_match, name: string) => name.replace(/_/g, ' '));
const facet = (id: string, title: string[], _starterTitle: string[], variants: string[][], hint: string): FacetPhrases => {
  const levelTitles = titles(title.length);
  return {
  facet: id, title: levelTitles, starterTitle: levelTitles,
  requirement: variants.map((names, level) => {
    const first = names[0];
    const second = names[1] ?? first;
    const verbs = [['Pick', 'Try'], ['Get', 'Pick'], ['Try', 'Get']][level] ?? ['Pick', 'Try'];
    const phrasing = (build: string, verb: string, reading: 1 | 2 | 3): string => {
      if (id === 'trollBridge.past') {
        const punctuation = build.endsWith('!') ? '!' : '.';
        const core = build.replace(/[.!?]$/, '');
        const suffix = reading === 1 ? punctuation : reading === 2 ? ` to help${punctuation}` : ` can help${punctuation}`;
        const line = lowerAliases(`${core}${suffix}`);
        return line[0].toUpperCase() + line.slice(1);
      }
      const suffix = reading === 1 ? '.' : reading === 2 ? ' to help.' : ' so it can help your faery.';
      return lowerAliases(`${verb} ${build}${suffix}`);
    };
    return req(
    [phrasing(first, verbs[0], 1), phrasing(first, verbs[0], 2), phrasing(first, verbs[0], 3)],
    [phrasing(second, verbs[1], 1), phrasing(second, verbs[1], 2), phrasing(second, verbs[1], 3)],
    );
  }),
  hint: L([`Look at ${hint}.`, `Try ${hint}.`], [`Look at ${hint} for help.`, `Try ${hint} for help.`], [`Look at ${hint} for help.`, `Try ${hint} for help.`]),
  };
};
const scenario = (id: string, _title: string, _starterTitle: string): ScenarioPhrases => {
  const title = titles(1);
  return { scenario: id, title, starterTitle: title, intro: L([], [], []) };
};

export const FAERY_FACET_PHRASES: readonly FacetPhrases[] = [
  facet('thornHedge.over', ['Over the Hedge', 'Tall Thorn Hedge', 'High Thorn Hedge'], ['Fly Over', 'Tall Hedge', 'High Hedge'], [['Dragonfly Wings', 'Butterfly Wings'], ['Dragonfly Wings', 'Fire Fly'], ['Dragonfly Wings', 'Bumblebee']], 'Wings'),
  facet('thornHedge.push', ['Push Past Thorns', 'Thick Thorn Hedge'], ['Push Past', 'Thick Thorns'], [['Bark Armor', 'Beetle Wings'], ['Bark Armor', 'Helmet']], 'Clothes'),
  facet('frozenDoor.melt', ['Ice Door', 'Thick Ice', 'Solid Ice'], ['Ice Door', 'Thick Ice', 'Solid Ice'], [['Fire'], ['Fire, Disenchant, Hat'], ['Fire, Disenchant, Hat, Light']], 'Element'),
  facet('palaceBall.style', ['Palace Ball', 'Grand Ball', 'Royal Ball'], ['Palace Ball', 'Grand Ball', 'Royal Ball'], [['Ball Gown', 'Glass Slippers'], ['Ball Gown, Quick', 'Ball Gown, Glass Slippers'], ['Ball Gown, Glass Slippers', 'Ball Gown, Glass Slippers']], 'Clothes'),
  facet('palaceBall.arrive', ['In Good Time'], ['In Time'], [['Dragonfly Wings and Ruby Slippers', 'Butterfly Wings and Ruby Slippers']], 'Wings'),
  facet('palaceBall.slipper', ['Glass Slipper'], ['Glass Slipper'], [['Glass Slippers that fit']], 'Shoes'),
  facet('mouseDoor.shrink', ['Mouse Door', 'Tiny Door'], ['Mouse Door', 'Tiny Door'], [['Shrink'], ['Shrink, Hat, Light']], 'Wand'),
  facet('rainyWalk.warm', ['Cold Rain', 'Hard Rain'], ['Cold Rain', 'Hard Rain'], [['Winter Dress'], ['Winter Dress and Woolen Cap']], 'Clothes'),
  facet('rainyWalk.dry', ['Rainy Walk', 'Hard Rain'], ['Rainy Walk', 'Hard Rain'], [['Umbrella'], ['Umbrella and Bark Armor']], 'Extra'),
  facet('bigBadWind.calm', ['Big Bad Wind', 'Strong Wind'], ['Big Wind', 'Strong Wind'], [['Wind'], ['Wind and Umbrella']], 'Element'),
  facet('sunnyMeadow.cool', ['Hot Meadow', 'Hot Sun'], ['Hot Meadow', 'Hot Sun'], [['Ice'], ['Ice and Shadow Cloak']], 'Clothes'),
  facet('darkWood.light', ['Dark Wood', 'Dark Path', 'Night Wood'], ['Dark Wood', 'Dark Path', 'Night Wood'], [['Fire and Glow Moss', 'Fire and Dazzle'], ['Fire and Moon Beam', 'Fire and Sunrise Shine'], ['Fire and Starlight', 'Fire and Sunrise Shine']], 'Lantern'),
  facet('frogPond.spell', ['Frog by Pond'], ['Frog Pond'], [['Disenchant, Water, Flippers']], 'Wand'),
  facet('tallTower.up', ['Tall Tower', 'High Tower'], ['Tall Tower', 'High Tower'], [['Climb, Fly, Fire Fly'], ['Squirrel, Climb, Fly, Bug']], 'Shoes'),
  facet('trollBridge.past', ['Troll Bridge'], ['Troll Bridge'], [['quiet, Leaf Bonnet, Working Song, Bell', 'quiet, Leaf Bonnet, Working Song, Bell!']], 'Shoes'),
  facet('beanstalk.grow', ['Beanstalk', 'Tall Beanstalk', 'Sky High Vine'], ['Beanstalk', 'Tall Vine', 'High Vine'], [['Earth'], ['Earth and Climbing Boots', 'Earth and Squirrel'], ['Earth, Climbing Boots, and Squirrel', 'Earth and Squirrel']], 'Element'),
  facet('piedPiper.tune', ['Mice Follow Tune', 'Mice Hear Tune'], ['Mice Follow', 'Mice Hear'], [['Love Song, Bell', 'Working Song, Bell'], ['Wish Song, Bell', 'Wish Song, Bell']], 'Song'),
  facet('pumpkinCoach.grow', ['Pumpkin Coach'], ['Pumpkin Coach'], [['Enlarge and Picnic Basket']], 'Wand'),
  facet('strawToGold.spin', ['Straw to Gold'], ['Straw to Gold'], [['Enchant and Starlight']], 'Wand'),
];

export const FAERY_SCENARIO_PHRASES: readonly ScenarioPhrases[] = [
  scenario('thornHedge', 'Thorn Hedge', 'Thorn Hedge'), scenario('frozenDoor', 'Frozen Door', 'Ice Door'),
  scenario('palaceBall', 'Palace Ball', 'Palace Ball'), scenario('mouseDoor', 'Mouse Door', 'Mouse Door'),
  scenario('rainyWalk', 'Rainy Walk', 'Rainy Walk'), scenario('bigBadWind', 'Big Bad Wind', 'Big Wind'),
  scenario('sunnyMeadow', 'Hot Sunny Meadow', 'Hot Meadow'), scenario('darkWood', 'Dark Wood', 'Dark Wood'),
  scenario('frogPond', 'Frog by the Pond', 'Frog Pond'), scenario('tallTower', 'Tall Tower', 'Tall Tower'),
  scenario('trollBridge', 'Troll Bridge', 'Troll Bridge'), scenario('beanstalk', 'The Beanstalk', 'Beanstalk'),
  scenario('piedPiper', 'Mice Follow a Tune', 'Mice Follow'), scenario('pumpkinCoach', 'Pumpkin Coach', 'Pumpkin Coach'),
  scenario('strawToGold', 'Straw into Gold', 'Straw to Gold'),
];
