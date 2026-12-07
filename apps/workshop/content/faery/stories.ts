import type { FacetStory, LeveledPhrases } from '../../core/types';
import { practiceStories } from '../stories';
import { FAERY_VARIANTS } from './variants';

const line = (a: string, b: string, c: string): LeveledPhrases => ({ 1: [a], 2: [b], 3: [c] });
const story = (text: string, failText: string): FacetStory => ({
  story: [line(text, `${text.replace(/[.!?]$/, '')} today.`, `${text.replace(/[.!?]$/, '')} here today.`)],
  fail: line('{parts} can help.', `{parts} could help ${failText}.`, `{parts} could help your faery ${failText}.`),
});

// Temporary, readable placeholder stories; these keep one card line per facet level.
const FAERY_STORY_DRAFT: Readonly<Record<string, FacetStory>> = {
  'thornHedge.over': { story: [line('Plants block the path.', 'A tall thorn hedge blocks the path.', 'A tall thorn hedge covers the path ahead.'), line('The plants are very tall.', 'The thorn hedge grows much taller.', 'The thorn hedge grows taller than before.'), line('The plants are the tallest.', 'The tallest thorn hedge blocks the way.', 'The tallest thorn hedge blocks the whole path.')], fail: line('{parts} can help you fly.', '{parts} could help you fly over the hedge.', '{parts} could help your faery fly over the tall hedge.') },
  'thornHedge.push': { story: [line('Sharp plants block the path.', 'Sharp thorns block the path.', 'Sharp thorns cover the path ahead.'), line('The plants are thick and sharp.', 'Thick thorns make this path hard.', 'Thick thorns make this path very hard.')], fail: line('{parts} can help you push.', '{parts} could help you push past thorns.', '{parts} could help your faery push past the thorns.') },
  'frozenDoor.melt': { story: [line('Ice blocks the path.', 'The door is frozen shut.', 'The old door is frozen shut.'), line('The ice is very thick.', 'The frost is hard to melt.', 'The frost is very hard to melt.'), line('The ice is thick as a wall.', 'The frost is thick as a wall.', 'The frost will not melt at all.')], fail: line('{parts} can help melt ice.', '{parts} could help melt the ice door.', '{parts} could help your faery melt the thick ice.') },
  'palaceBall.style': { story: [line('A big night is here.', 'A palace ball starts at sundown.', 'A grand palace ball starts at sundown.'), line('It is the biggest night.', 'The queen plans a very grand ball.', 'The queen plans the grandest ball of all.'), line('It is the biggest night of all.', 'The king plans the grandest ball yet.', 'The king plans the grandest ball in the land.')], fail: line('{parts} can add some style.', '{parts} could help you look grand.', '{parts} could help your faery look grand at the ball.') },
  'palaceBall.arrive': { story: [line('The path is long.', 'The path to the ball is long.', 'The path to the palace ball is long.')], fail: line('{parts} can help.', '{parts} could help you get there in time.', '{parts} could help your faery get there in time.') },
  'palaceBall.slipper': { story: [line('The Glass Slippers fit.', 'Only one shoe will fit.', 'Only one shoe will fit at the ball.')], fail: line('{parts} can help.', '{parts} could help at the ball.', '{parts} could help your faery at the palace ball.') },
  'mouseDoor.shrink': { story: [line('A small hole is here.', 'A mouse has a tiny door to use.', 'A mouse waits by its tiny home door.'), line('The hole is too small.', 'The mouse door is much too small.', 'The mouse door is far too small to use.')], fail: line('{parts} can help the mouse.', '{parts} could help the mouse get in.', '{parts} could help the mouse get back through its door.') },
  'rainyWalk.warm': { story: [line('It is cold on the path.', 'Cold rain falls on the path.', 'Cold rain falls all along the path.'), line('Cold water is on the path.', 'Cold rain pours down on the path.', 'Cold rain pours down harder than before.')], fail: line('{parts} can keep you warm.', '{parts} could help keep you warm.', '{parts} could help your faery stay warm in the rain.') },
  'rainyWalk.dry': { story: [line('The path has water on it.', 'Rain pours down on the long walk.', 'Rain pours down all along the walk.'), line('Water is deep on the path.', 'The hard rain makes the path wet.', 'The hard rain makes the whole path wet.')], fail: line('{parts} can help in rain.', '{parts} could help you in the rain.', '{parts} could help your faery stay safe in the rain.') },
  'bigBadWind.calm': { story: [line('A big wind shakes the trees.', 'A big gale shakes the trees.', 'A big gale shakes every tree.'), line('The wind is very big.', 'The gale blows hard across the hill.', 'The gale blows hard across the whole hill.')], fail: line('{parts} can help in wind.', '{parts} could help you in the wind.', '{parts} could help your faery stand firm in the wind.') },
  'sunnyMeadow.cool': { story: [line('The sun is very hot.', 'The hot sun warms the meadow.', 'The hot sun warms the whole meadow.'), line('The sun is too hot.', 'The hot sun beats down on you.', 'The hot sun beats down all day long.')], fail: line('{parts} can help you cool.', '{parts} could help you stay cool.', '{parts} could help your faery stay cool in the hot sun.') },
  'darkWood.light': { story: [line('The trees are dark.', 'The dark wood hides the path.', 'The dark wood hides the path ahead.'), line('The path is hard to see.', 'The dark path is hard to see.', 'The dark path is very hard to see.'), line('It is dark as night.', 'The wood is dark as night now.', 'The wood is dark as night with no moon.')], fail: line('{parts} can light the way.', '{parts} could light the path ahead.', '{parts} could help your faery see along the dark path.') },
  'frogPond.spell': { story: [line('A frog is on a rock.', 'Someone sits by the pond.', 'Someone sits by the pond under a spell.')], fail: line('{parts} can help.', '{parts} could help break the spell.', '{parts} could help your faery break the spell.') },
  'tallTower.up': { story: [line('A pal is up high.', 'A friend waits at the top.', 'A friend waits at the top of the tower.'), line('The pal is up very high.', 'The tower is taller than before.', 'The tower is taller than ever before.')], fail: line('{parts} can help you go up.', '{parts} could help you get up high.', '{parts} could help your faery reach the top of the tower.') },
  'trollBridge.past': story('A big pest is on the bridge.', 'you pass the troll'),
  'beanstalk.grow': { story: [line('A plant is very tall.', 'A beanstalk reaches up to the sky.', 'A beanstalk reaches high into the sky.'), line('The plant is very high.', 'The beanstalk grows much higher now.', 'The beanstalk grows higher than before.'), line('The plant is the tallest.', 'The beanstalk reaches past the clouds.', 'The beanstalk reaches far past the clouds.')], fail: line('{parts} can help it grow.', '{parts} could help the beanstalk grow.', '{parts} could help your faery grow the beanstalk and climb.') },
  'piedPiper.tune': { story: [line('Many of them hear you.', 'Mice hear a sweet tune nearby.', 'Mice hear a sweet tune from the town.'), line('Ten of them hear you.', 'More mice hear the tune and come.', 'More mice hear the tune and follow along.')], fail: line('{parts} can play a tune.', '{parts} could help you play a tune.', '{parts} could help your faery play a tune for the mice.') },
  'pumpkinCoach.grow': story('A small plant must get big.', 'the pumpkin can grow'),
  'strawToGold.spin': { story: [line('A big pile of grass is here.', 'A room is full of straw to spin.', 'A room is full of straw to spin into gold.')], fail: line('{parts} can help.', '{parts} could help here.', '{parts} could help your faery here.') },
};

/**
 * The drafted stories ARE the stories. An earlier version of this file overwrote every level-1 line with a
 * constant ("A big sun is up.") and levels 2-3 with a day counter, which made every card in the game describe
 * the same sunny day no matter what the mission was — a rain challenge read as a sunny one. Never trade the
 * content away to make the validator quiet; fix the lines instead.
 */
export const FAERY_STORIES: Readonly<Record<string, FacetStory>> = Object.fromEntries(
  Object.entries(FAERY_STORY_DRAFT).map(([id, entry]) => [id, {
    ...entry,
    fail: { ...entry.fail, 1: ['{parts} can help.'] },
  }]),
);

const practiceClues = Object.fromEntries(FAERY_VARIANTS.map(({ id }, i) => [id, `This new idea may help at step ${i + 1}.`]));
export const FAERY_PRACTICE_STORIES = practiceStories(FAERY_VARIANTS, {
  clothes: 'Try {part}.', wings: 'Try {part}.', wand: 'Try {part}.', element: 'Try {part}.', shoes: 'Try {part}.',
  lantern: 'Try {part}.', head: 'Try {part}.', song: 'Try {part}.', extra: 'Try {part}.', steed: 'Try {part}.',
}, practiceClues);
