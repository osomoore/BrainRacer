import type { LeveledPhrases, SuccessPhrases } from '../../core/types';

const named: LeveledPhrases = {
  1: ['did it.', 'helped.'],
  2: ['worked.', 'helped you.'],
  3: ['worked on this run.', 'helped on this run.'],
};

const success = (
  starter: readonly [string, string],
  learning: readonly [string, string],
  confident: readonly [string, string],
): SuccessPhrases => ({ named, quality: { 1: starter, 2: learning, 3: confident } });

export const FAERY_SUCCESS_PHRASES: Readonly<Record<string, SuccessPhrases>> = {
  'thornHedge.over': success(
    ['You flew past!', 'You got up high!'],
    ['You flew over the thorns.', 'Your flight cleared the bush.'],
    ['You flew clear of the tallest branches.', 'Your lift carried you above the thorns.'],
  ),
  'thornHedge.push': success(
    ['You got past!', 'The thorns did not snag!'],
    ['You pushed through the thorns.', 'Your gear kept the thorns off.'],
    ['You pushed through the tangled hedge.', 'Your protection kept the thorns from catching.'],
  ),
  'frozenDoor.melt': success(
    ['The ice melts!', 'The door is open!'],
    ['The spell melted the ice.', 'The ice slid off the door.'],
    ['Your spell melted the ice around the door.', 'The door swung open as the ice melted.'],
  ),
  'palaceBall.style': success(
    ['You look grand!', 'You did a spin!'],
    ['Your outfit shone at the dance.', 'The guests clapped for your twirl.'],
    ['Your festive outfit shone in the ballroom.', 'The ballroom guests applauded your twirl.'],
  ),
  'palaceBall.arrive': success(
    ['You got in!', 'You got in on time!'],
    ['You reached the ball in time.', 'You made it through the gate.'],
    ['You reached the palace before midnight.', 'You cleared the palace gate before the clock struck.'],
  ),
  'palaceBall.slipper': success(
    ['You found a match!', 'The shoes did fit!'],
    ['Your shoes matched the glass slipper.', 'The matching shoes shone on the floor.'],
    ['Your shoes matched the slipper on display.', 'The matching glass slippers sparkled as you stepped.'],
  ),
  'mouseDoor.shrink': success(
    ['The mouse got in!', 'The mouse is in!'],
    ['The mouse slipped through the door.', 'You opened the mouse’s little door.'],
    ['The mouse slipped through its round doorway.', 'Your magic cleared the mouse’s way home.'],
  ),
  'rainyWalk.warm': success(
    ['You kept warm!', 'You did not get cold.'],
    ['You stayed warm in the rain.', 'You kept warm the whole walk.'],
    ['You stayed warm through the cold rain.', 'Your warm layers held in heat throughout the walk.'],
  ),
  'rainyWalk.dry': success(
    ['You kept dry!', 'You got past the rain!'],
    ['You kept the rain off.', 'You stayed dry on the path.'],
    ['Your protection kept the rain off your faery.', 'You finished the rainy walk with your outfit dry.'],
  ),
  'bigBadWind.calm': success(
    ['The wind is still!', 'The wind did stop!'],
    ['The gusts died down.', 'The flowers stood up again.'],
    ['The gusts died down across the hill.', 'The flowers stood upright as the wind settled.'],
  ),
  'sunnyMeadow.cool': success(
    ['You kept cool!', 'You beat the heat!'],
    ['You stayed cool in the sun.', 'You made it across the field.'],
    ['You kept cool in the open meadow.', 'You crossed the sunny field without overheating.'],
  ),
  'darkWood.light': success(
    ['The path is lit!', 'You can see the path!'],
    ['Your light showed the path.', 'The trail lit up ahead.'],
    ['Your light showed the trail beneath the trees.', 'You lit the path through the dark wood.'],
  ),
  'frogPond.spell': success(
    ['The frog can hop!', 'The frog got free!'],
    ['The frog hopped into the pond.', 'The frog made a splash.'],
    ['The frog hopped off the lily pad.', 'The frog splashed happily into the pond.'],
  ),
  'tallTower.up': success(
    ['You got to the top!', 'Your friend can see you!'],
    ['You reached the tower window.', 'You met your friend up high.'],
    ['You reached the window high in the tower.', 'Your friend waved as you reached the window.'],
  ),
  'trollBridge.past': success(
    ['You got past the troll!', 'You crossed the bridge!'],
    ['You crossed the troll’s bridge.', 'You reached the far bank.'],
    ['You made it across the troll’s wooden bridge.', 'You reached the far bank beyond the troll.'],
  ),
  'beanstalk.grow': success(
    ['The stalk did grow!', 'The bean got big!'],
    ['The bean grew a tall stalk.', 'The beanstalk stretched toward the sky.'],
    ['The bean grew into a towering stalk.', 'The beanstalk stretched up toward the clouds.'],
  ),
  'piedPiper.tune': success(
    ['They ran to you!', 'The mouse did hear!'],
    ['The mice followed your tune.', 'Your song brought the mice out.'],
    ['The mice followed your tune down the lane.', 'Your song brought mice out of their doorways.'],
  ),
  'pumpkinCoach.grow': success(
    ['The cart is big!', 'The cart can go!'],
    ['The pumpkin grew into a cart.', 'Your cart was ready to roll.'],
    ['The pumpkin grew into a sturdy coach.', 'Your coach was big enough to carry its load.'],
  ),
  'strawToGold.spin': success(
    ['The straw is gold!', 'You got the gold!'],
    ['You spun the straw into gold.', 'A pile of gold shone.'],
    ['Your magic spun the straw into gold.', 'A pile of gold shone beside the wheel.'],
  ),
};
