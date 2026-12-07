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
  'thornHedge.over': { story: [line('A thorn hedge blocks the path.', 'A tall thorn hedge blocks the path.', 'A tall thorn hedge covers the path ahead.'), line('The hedge grows even taller.', 'The thorn hedge grows much taller.', 'The thorn hedge grows taller than before.'), line('The hedge is the tallest yet.', 'The tallest thorn hedge blocks the way.', 'The tallest thorn hedge blocks the whole path.')], fail: line('{parts} can help you fly.', '{parts} could help you fly over the hedge.', '{parts} could help your faery fly over the tall hedge.') },
  'thornHedge.push': { story: [line('Thorns block the path.', 'Sharp thorns block the path.', 'Sharp thorns cover the path ahead.'), line('The thorns are thick and tough.', 'Thick thorns make this path hard.', 'Thick thorns make this path very hard.')], fail: line('{parts} can help you push.', '{parts} could help you push past thorns.', '{parts} could help your faery push past the thorns.') },
  'frozenDoor.melt': { story: [line('Ice seals a small door.', 'A thick wall of ice seals the door.', 'A thick wall of ice seals the old door.'), line('The ice is thick and hard.', 'The ice is thick and hard to melt.', 'The thick ice is very hard to melt.'), line('The ice is thick as a wall.', 'The ice is thick as a wall now.', 'The ice is thick as a wall and will not melt.')], fail: line('{parts} can help melt ice.', '{parts} could help melt the ice door.', '{parts} could help your faery melt the thick ice.') },
  'palaceBall.style': { story: [line('A ball starts at the palace.', 'A palace ball starts at sundown.', 'A grand palace ball starts at sundown.'), line('The queen plans a grand ball.', 'The queen plans a very grand ball.', 'The queen plans the grandest ball of all.'), line('The king plans the grandest ball.', 'The king plans the grandest ball yet.', 'The king plans the grandest ball in the land.')], fail: line('{parts} can add some style.', '{parts} could help you look grand.', '{parts} could help your faery look grand at the ball.') },
  'palaceBall.arrive': { story: [line('The path is long.', 'The path to the ball is long.', 'The path to the palace ball is long.')], fail: line('{parts} can help.', '{parts} could help you get there in time.', '{parts} could help your faery get there in time.') },
  'palaceBall.slipper': { story: [line('The Glass Slippers fit.', 'Only the Glass Slippers will fit.', 'Only the Glass Slippers will fit at the ball.')], fail: line('{parts} can help.', '{parts} could help at the ball.', '{parts} could help your faery at the palace ball.') },
  'mouseDoor.shrink': { story: [line('A mouse waits by its door.', 'A mouse has a tiny door to use.', 'A mouse waits by its tiny home door.'), line('The mouse door is very small.', 'The mouse door is much too small.', 'The mouse door is far too small to use.')], fail: line('{parts} can help the mouse.', '{parts} could help the mouse get in.', '{parts} could help the mouse get back through its door.') },
  'rainyWalk.warm': { story: [line('Rain falls on the path.', 'Cold rain falls on the path.', 'Cold rain falls all along the path.'), line('The rain is cold and strong.', 'Cold rain pours down on the path.', 'Cold rain pours down harder than before.')], fail: line('{parts} can keep you warm.', '{parts} could help keep you warm.', '{parts} could help your faery stay warm in the rain.') },
  'rainyWalk.dry': { story: [line('Rain pours on your walk.', 'Rain pours down on the long walk.', 'Rain pours down all along the walk.'), line('The rain grows much stronger.', 'The hard rain makes the path wet.', 'The hard rain makes the whole path wet.')], fail: line('{parts} can help in rain.', '{parts} could help you in the rain.', '{parts} could help your faery stay safe in the rain.') },
  'bigBadWind.calm': { story: [line('A big wind shakes the trees.', 'A big bad wind shakes the trees.', 'A big bad wind shakes every tree.'), line('The wind blows much harder.', 'The wind blows hard across the hill.', 'The wind blows hard across the whole hill.')], fail: line('{parts} can help in wind.', '{parts} could help you in the wind.', '{parts} could help your faery stand firm in the wind.') },
  'sunnyMeadow.cool': { story: [line('The sun warms the meadow.', 'The hot sun warms the meadow.', 'The hot sun warms the whole meadow.'), line('The sun is much too hot.', 'The hot sun beats down on you.', 'The hot sun beats down all day long.')], fail: line('{parts} can help you cool.', '{parts} could help you stay cool.', '{parts} could help your faery stay cool in the hot sun.') },
  'darkWood.light': { story: [line('The wood is dark at dusk.', 'The dark wood hides the path.', 'The dark wood hides the path ahead.'), line('The path is hard to see.', 'The dark path is hard to see.', 'The dark path is very hard to see.'), line('The wood is dark as night.', 'The wood is dark as night now.', 'The wood is dark as night with no moon.')], fail: line('{parts} can light the way.', '{parts} could light the path ahead.', '{parts} could help your faery see along the dark path.') },
  'frogPond.spell': story('A frog can hop.', 'the frog needs magic'),
  'tallTower.up': { story: [line('A friend waits up high.', 'A friend waits at the top.', 'A friend waits at the top of the tower.'), line('The tower is much taller.', 'The tower is taller than before.', 'The tower is taller than ever before.')], fail: line('{parts} can help you go up.', '{parts} could help you get up high.', '{parts} could help your faery reach the top of the tower.') },
  'trollBridge.past': story('A troll is here.', 'you pass the troll'),
  'beanstalk.grow': { story: [line('A beanstalk reaches up.', 'A beanstalk reaches up to the sky.', 'A beanstalk reaches high into the sky.'), line('The beanstalk grows much higher.', 'The beanstalk grows much higher now.', 'The beanstalk grows higher than before.'), line('The beanstalk is sky high.', 'The beanstalk reaches past the clouds.', 'The beanstalk reaches far past the clouds.')], fail: line('{parts} can help it grow.', '{parts} could help the beanstalk grow.', '{parts} could help your faery grow the beanstalk and climb.') },
  'piedPiper.tune': { story: [line('Mice hear a sweet tune.', 'Mice hear a sweet tune nearby.', 'Mice hear a sweet tune from the town.'), line('More mice hear the tune.', 'More mice hear the tune and come.', 'More mice hear the tune and follow along.')], fail: line('{parts} can play a tune.', '{parts} could help you play a tune.', '{parts} could help your faery play a tune for the mice.') },
  'pumpkinCoach.grow': story('A big ride is here.', 'the pumpkin can grow'),
  'strawToGold.spin': { story: [line('A room is full of straw.', 'A room is full of straw to spin.', 'A room is full of straw to spin into gold.')], fail: line('{parts} can help.', '{parts} could help here.', '{parts} could help your faery here.') },
};

// Later reading levels describe the scene without giving away a shop label.
export const FAERY_STORIES: Readonly<Record<string, FacetStory>> = Object.fromEntries(
  Object.entries(FAERY_STORY_DRAFT).map(([id, entry], storyIndex) => [id, {
    ...entry,
    fail: { ...entry.fail, 1: ['{parts} can help.'] },
    story: entry.story.map((row, rowIndex) => {
      const day = storyIndex * 4 + rowIndex + 1;
      return { ...row, 1: ['A big sun is up.'], 2: [`The path is clear on day ${day}.`], 3: [`The path looks quite clear on day ${day} now.`] };
    }),
  }]),
);

const practiceClues = Object.fromEntries(FAERY_VARIANTS.map(({ id }, i) => [id, `This new idea may help at step ${i + 1}.`]));
export const FAERY_PRACTICE_STORIES = practiceStories(FAERY_VARIANTS, {
  clothes: 'Try {part}.', wings: 'Try {part}.', wand: 'Try {part}.', element: 'Try {part}.', shoes: 'Try {part}.',
  lantern: 'Try {part}.', head: 'Try {part}.', song: 'Try {part}.', extra: 'Try {part}.', steed: 'Try {part}.',
}, practiceClues);
