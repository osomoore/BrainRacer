import { describe, expect, it } from 'vitest';
import { FAERY_VARIANTS } from '../../content/faery/variants';
import { allArtJobs } from '../paint/jobs';
import { FAERY_WEARABLE_ASPECTS, faeryWardrobe } from './wardrobe';

const choices = FAERY_VARIANTS
  .filter(({ aspect }) => (FAERY_WEARABLE_ASPECTS as readonly string[]).includes(aspect))
  .map(({ id }) => id);
const builtIn = ['extra.none', 'head.hair', 'lantern.none', 'shoes.barefoot'];
const paint = new Set(allArtJobs().map(({ key }) => key));

describe('Faery wearable artwork', () => {
  it.each(['front', 'side'] as const)('covers every wearable choice in the %s view', (view) => {
    const { gear } = faeryWardrobe(view);
    expect(Object.keys(gear).sort()).toEqual([...choices].sort());
    expect(Object.keys(gear).filter((id) => gear[id] === null).sort()).toEqual(builtIn);
    for (const [id, spec] of Object.entries(gear)) {
      if (!spec) continue;
      expect(spec.key.endsWith(`:${view}`), id).toBe(true);
      expect(paint.has(spec.key), id).toBe(!id.startsWith('wand.'));
    }
    expect(choices).toHaveLength(38);
  });
});
