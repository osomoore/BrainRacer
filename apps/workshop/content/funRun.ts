import type { ReadingLevel, WorkshopId } from '../core/types';

/** Always-solvable practice copy for builds that have no useful owned part to try. */
export const FUN_RUN_STORIES: Readonly<Record<WorkshopId, Readonly<Record<ReadingLevel, string>>>> = {
  race: {
    1: 'Take your car for a fun run!',
    2: 'The sun is out. Take your car for a fun run!',
    3: 'The track is clear today, so take your car out for a spin.',
  },
  dino: {
    1: 'Take your dino for a fun run!',
    2: 'The sun is out. Take your dino for a fun run!',
    3: 'The path is clear today, so take your dino out for a stroll.',
  },
  faery: {
    1: 'Go on a fun run!',
    2: 'The sun is out. Go on a fun run!',
    3: 'The path is clear today, so take your faery out for an adventure.',
  },
};
