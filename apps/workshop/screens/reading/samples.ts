import type { ReadingLevel, WorkshopId } from '../../core/types';
import { WS_UI } from '../../config';

const DEFAULT_SAMPLES: Readonly<Record<ReadingLevel, string>> = {
  1: 'Pick a test.',
  2: 'Pick a test for your build.',
  3: 'Choose a test to see how well your new build works.',
};

const WORKSHOP_SAMPLES: Readonly<Partial<Record<WorkshopId, Readonly<Record<ReadingLevel, string>>>>> = {
  race: WS_UI.readingSamples,
  dino: {
    1: 'Pick your dino.',
    2: 'Build a dino that can leap over rocks.',
    3: 'Choose parts that help your dino leap over the rocky path.',
  },
  faery: {
    1: 'Pick your wings.',
    2: 'Pick wings for your faery.',
    3: 'Choose wings that help your faery fly.',
  },
};

/** Use the last chosen workshop when known; new profiles see a simple, shared test example. */
export function readingSamples(workshop?: WorkshopId): Readonly<Record<ReadingLevel, string>> {
  return (workshop && WORKSHOP_SAMPLES[workshop]) || DEFAULT_SAMPLES;
}
