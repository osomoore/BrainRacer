import type { SuccessPhrases } from '../../core/types';

const success = (): SuccessPhrases => ({
  named: { 1: ['did it.', 'helped.'], 2: ['did it.', 'helped you.'], 3: ['did it.', 'helped your faery.'] },
  quality: {
    1: ['You did it.', 'You did well.'],
    2: ['You did it and had fun.', 'You did well and had fun.'],
    3: ['You did it and had lots of fun.', 'You did well and had lots of fun.'],
  },
});

// Placeholder praise is intentionally generic until the story copy is reviewed.
export const FAERY_SUCCESS_PHRASES: Readonly<Record<string, SuccessPhrases>> = Object.fromEntries([
  'thornHedge.over', 'thornHedge.push', 'frozenDoor.melt', 'palaceBall.style', 'palaceBall.arrive',
  'palaceBall.slipper', 'mouseDoor.shrink',
  'rainyWalk.warm', 'rainyWalk.dry', 'bigBadWind.calm', 'sunnyMeadow.cool', 'darkWood.light',
  'frogPond.spell', 'tallTower.up', 'trollBridge.past', 'beanstalk.grow', 'piedPiper.tune',
  'pumpkinCoach.grow', 'strawToGold.spin',
].map((id) => [id, success()]));
