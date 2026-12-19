import type { FacetPhrases, LeveledPhrases, ScenarioPhrases } from '../../core/types';

// Requirement rows supply named builds to the solver. The card displays the story in stories.ts.
type Words = readonly [string, string, string];
const L = (a: string[], b: string[], c: string[]): LeveledPhrases => ({ 1: a, 2: b, 3: c });
const req = (a: Words, b: Words): LeveledPhrases => L([a[0], b[0]], [a[1], b[1]], [a[2], b[2]]);
const lowerAliases = (text: string): string => text
  .replace(/(Fire Fly|Love Song|Working Song|Wish Song|Morning Song)/g, (name) => `__${name.replace(/ /g, '_')}__`)
  .replace(/\b(Quick|Climb|Fly|Bug|Quiet|Song|Hat|Light|Shoes)\b/g, (alias) => alias.toLowerCase())
  .replace(/__([A-Za-z_]+)__/g, (_match, name: string) => name.replace(/_/g, ' '));
const facet = (id: string, title: string[], starterTitle: string[], variants: string[][], hint: Words, secondHint: Words): FacetPhrases => ({
  facet: id, title, starterTitle,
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
  hint: req(hint, secondHint),
});
const scenario = (id: string, title: string, starterTitle: string): ScenarioPhrases =>
  ({ scenario: id, title: [title], starterTitle: [starterTitle], intro: L([], [], []) });

export const FAERY_FACET_PHRASES: readonly FacetPhrases[] = [
  facet('thornHedge.over', ['Over the Hedge', 'Tall Thorn Hedge', 'High Thorn Hedge'], ['Fly Past', 'Tall Bush', 'Very Tall Bush'], [['Dragonfly Wings', 'Butterfly Wings'], ['Dragonfly Wings', 'Fire Fly'], ['Dragonfly Wings', 'Bumblebee']],
    ['Look at the Wings.', 'Look for wings with more lift.', 'Try gear that adds lift for a higher flight.'],
    ['Pick wings to fly high.', 'Look for flying help at another station.', 'Add more flying help for the tallest hedge.']),
  facet('thornHedge.push', ['Push Past Thorns', 'Thick Thorn Hedge'], ['Sharp Thorns', 'Thick Thorns'], [['Bark Armor', 'Beetle Wings'], ['Bark Armor', 'Helmet']],
    ['Look for a hard shell.', 'Look for gear that guards against thorns.', 'Combine sturdy gear to protect yourself from the branches.'],
    ['More hard parts help.', 'Wear enough sturdy gear for thick thorns.', 'Add more protection for the thick thorns.']),
  facet('frozenDoor.melt', ['Ice Door', 'Thick Ice', 'Solid Ice'], ['Ice Door', 'Thick Ice', 'Deep Ice'], [['Fire'], ['Fire, Disenchant, Hat'], ['Fire, Disenchant, Hat, Light']],
    ['Look for heat.', 'Start with a spell that brings heat.', 'Pair heat with a strong wand or a light that boosts your spell.'],
    ['Try a hot spell.', 'Use a warming spell and help it melt thicker ice.', 'Pair heat with a strong wand, then check what your lantern and hat can add.']),
  facet('palaceBall.style', ['Palace Ball', 'Grand Ball', 'Royal Ball'], ['Dress Up', 'Ball for the Queen', 'Ball for the King'], [['Ball Gown', 'Glass Slippers'], ['Ball Gown, Quick', 'Ball Gown, Glass Slippers'], ['Ball Gown, Glass Slippers', 'Ball Gown, Glass Slippers']],
    ['Look at the Clothes.', 'Look for an outfit made for dancing.', 'Try combining pieces that add style to your outfit.'],
    ['More parts for dance.', 'Put on enough fancy gear for the ball.', 'Look for clothes and shoes that add style together.']),
  facet('palaceBall.arrive', ['In Good Time'], ['Run or Fly'], [['Dragonfly Wings and Ruby Slippers', 'Butterfly Wings and Ruby Slippers']],
    ['Look at the Wings.', 'Look for speed on foot or lift in the air.', 'Look for gear that helps you run faster or fly higher.'],
    ['Pick a way to dash.', 'Speed can work as well as flying.', 'Try a quick ground build if your faery is slow in the air.']),
  facet('palaceBall.slipper', ['Glass Slipper'], ['Find a Match'], [['Glass Slippers that fit']],
    ['Look at the Shoes.', 'Look for shoes that match the glass slipper.', 'Compare the shoes with the glass slipper on display.'],
    ['Find a match at Shoes.', 'Check the shoes for a match.', 'The slipper on the stand tells you which material to look for.']),
  facet('mouseDoor.shrink', ['Mouse Door', 'Tiny Door'], ['Mouse Door', 'Stuck Door'], [['Shrink'], ['Shrink, Hat, Light']],
    ['Look at the Wand.', 'Look for a wand spell that makes things smaller.', 'A bright lantern can help a shrinking spell move a big plug.'],
    ['Get it small.', 'A big plug needs a stronger shrinking spell.', 'Give your shrinking spell a boost with a bright lantern and a hat.']),
  facet('rainyWalk.warm', ['Cold Rain', 'Hard Rain'], ['Cold Rain', 'Hard Rain'], [['Winter Dress'], ['Winter Dress and Woolen Cap']],
    ['Look for warm Clothes.', 'Look for clothes that hold in warmth.', 'Try layering warm clothes with a hat or other warm gear.'],
    ['More warm parts help.', 'Add warm layers for the hard rain.', 'Look for warmth at more than one station.']),
  facet('rainyWalk.dry', ['Rainy Walk', 'Heavy Downpour'], ['Wet Path', 'Big Storm'], [['Umbrella'], ['Umbrella and Bark Armor']],
    ['Keep the rain off.', 'Look for something to cover you.', 'Try combining shelter with sturdy gear for the harder rain.'],
    ['More hard parts help.', 'Wear or carry enough protection from the rain.', 'Combine protection you can carry and wear for the hard rain.']),
  facet('bigBadWind.calm', ['Big Bad Wind', 'Strong Wind'], ['Big Wind', 'Hard Wind'], [['Wind'], ['Wind and Umbrella']],
    ['Check the Element.', 'Look for magic that can calm the wind.', 'Look for wind magic and protection to stand firm against stronger gusts.'],
    ['Hard parts and wind.', 'Use wind magic and sturdy gear.', 'Use wind magic and add protection for stronger gusts.']),
  facet('sunnyMeadow.cool', ['Hot Meadow', 'Hot Sun'], ['Hot Field', 'Hot Sun'], [['Ice'], ['Ice and Shadow Cloak']],
    ['Stay cool in the sun.', 'Take off warm gear and use cold magic if needed.', 'Keep your warmth low by removing warm gear or adding cold magic.'],
    ['Stay cool in sun.', 'Take off warm gear and add cold magic if needed.', 'Keep your warmth low; check whether your clothes or tools add heat.']),
  facet('darkWood.light', ['Dark Wood', 'Dark Path', 'Night Wood'], ['Dark Wood', 'Dark Path', 'No Moon'], [['Fire and Glow Moss', 'Fire and Dazzle'], ['Fire and Moon Beam', 'Fire and Sunrise Shine'], ['Fire and Starlight', 'Fire and Sunrise Shine']],
    ['Look at the Lantern.', 'Look for gear that lights the trail.', 'Try combining sources of light so you can see farther.'],
    ['More light can help.', 'Combine lights to see the darker path.', 'Check your lantern, wand, and other gear for light you can combine.']),
  facet('frogPond.spell', ['Frog by Pond'], ['Frog Pond'], [['Disenchant']],
    ['Look at the Wand.', 'Look for a wand that breaks spells.', 'Find a wand that can undo the magic on the frog.'],
    ['Stop a spell with Wand.', 'Try a spell breaker at the Wand station.', 'Look for a wand that breaks another spell.']),
  facet('tallTower.up', ['Tall Tower', 'High Tower'], ['Tall Tower', 'High Tower'], [['Climb, Fly, Fire Fly'], ['Squirrel, Climb, Fly, Bug']],
    ['Look at the Wings.', 'Look for a way to climb or fly higher.', 'Choose gear that gives you more climbing power or lift.'],
    ['Try a big climb.', 'Look for gear or a friend that climbs.', 'Add climbing help or enough lift to reach the higher window.']),
  facet('trollBridge.past', ['Troll Bridge', 'Troll Song'], ['Troll Bridge', 'Troll Song'], [['Leaf Dress, Working Song, Bell', 'Leaf Wings, Working Song, Bell'], ['Working Song and Bell', 'Working Song and Bell!']],
    ['Leaves or work-song and bell.', 'Wear leaves, or make a work song loud.', 'Wear leafy gear to hide, or make a work song loud enough for the troll.'],
    ['Work song and bell.', 'Play a work song and make it loud.', 'Play a work song and make it loud enough for the troll.']),
  facet('beanstalk.grow', ['Beanstalk', 'Tall Beanstalk', 'Sky High Vine'], ['Bean Stalk', 'Tall Stalk', 'High Stalk'], [['Earth'], ['Earth and Climbing Boots', 'Earth and Squirrel'], ['Earth, Climbing Boots, and Squirrel', 'Earth and Squirrel']],
    ['Look down at the dirt.', 'Think about what helps a seed grow.', 'Start with earth magic and bring climbing help for the tall stalks.'],
    ['Dirt magic and climb help.', 'Use earth magic and help to climb.', 'Pair earth magic with more climbing help when the stalk grows taller.']),
  facet('piedPiper.tune', ['Mice Follow Tune', 'Mice Hear Tune'], ['Mouse Song', 'More Mice'], [['Love Song, Bell', 'Working Song, Bell'], ['Wish Song, Bell', 'Wish Song, Bell']],
    ['Song and bell can help.', 'Make a tune loud enough for the mice.', 'Make a tune loud enough for the mice to hear.'],
    ['Song and bell can help.', 'Play a song and make it louder for the mice.', 'Make a song louder so the mice farther away can hear it.']),
  facet('pumpkinCoach.grow', ['Pumpkin Coach'], ['Pumpkin Cart'], [['Enlarge and Picnic Basket']],
    ['Grow it and carry it.', 'Look for a growing spell and help carrying.', 'Use a growing spell and bring gear that can carry a heavier load.'],
    ['Grow it and carry it.', 'Use a growing spell and help carrying.', 'Pair a growing spell with gear that carries more.']),
  facet('strawToGold.spin', ['Straw to Gold'], ['Straw to Gold'], [['Enchant and Starlight']],
    ['Turn it to gold.', 'Find a spell that can turn straw to gold.', 'Pair a spell that changes things with a light or hat that adds spell power.'],
    ['Turn straw to gold.', 'Try a transforming spell and a light that boosts it.', 'Look at the wand, lantern and hat to see which pieces make the transforming spell stronger.']),
];

export const FAERY_SCENARIO_PHRASES: readonly ScenarioPhrases[] = [
  scenario('thornHedge', 'The Thorn Bush', 'The Thorn Bush'), scenario('frozenDoor', 'The Frozen Door', 'The Ice Door'),
  scenario('palaceBall', 'Night at the Palace', 'At the Ball'), scenario('mouseDoor', 'Little Door', 'Mouse and Door'),
  scenario('rainyWalk', 'Caught in the Rain', 'In the Rain'), scenario('bigBadWind', 'Wind on the Hill', 'Wind on the Hill'),
  scenario('sunnyMeadow', 'The Sunny Field', 'The Sunny Field'), scenario('darkWood', 'Crumbs in the Woods', 'In the Wood'),
  scenario('frogPond', 'At the Pond', 'At the Pond'), scenario('tallTower', 'The Tall Tower', 'The Tall Tower'),
  scenario('trollBridge', 'The Troll Bridge', 'The Troll Bridge'), scenario('beanstalk', 'The Beanstalk', 'The Bean Stalk'),
  scenario('piedPiper', 'Mice on the Move', 'Sing to the Mouse'), scenario('pumpkinCoach', 'The Pumpkin Coach', 'The Pumpkin Cart'),
  scenario('strawToGold', 'The Spinning Wheel', 'The Straw Pile'),
];
