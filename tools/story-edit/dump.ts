/** Dumps the full Faery Tale wording surface to JSON for the story editor. `npx tsx tools/story-edit/dump.ts` */
import { CATALOGS } from '../../apps/workshop/content';
import { index } from '../../apps/workshop/logic/catalogIndex';
import type { LeveledPhrases } from '../../apps/workshop/core/types';

const cat = CATALOGS.faery;
const ix = index(cat);
const lv = (p: LeveledPhrases | undefined) => p ? { 1: p[1] ?? [], 2: p[2] ?? [], 3: p[3] ?? [] } : null;

const out = {
  workshop: cat.id,
  title: cat.title,
  // Part and station names are masked out before the decodable-word check, so the editor needs them.
  names: [...cat.variants.map((v) => v.name), ...cat.aspects.map((a) => a.label)],
  limits: { phrase: { 1: 5, 2: 8, 3: 12 }, story: { 1: 12, 2: 12, 3: 14 }, fail: { 1: 14, 2: 14, 3: 16 }, title: 4 },
  scenarios: cat.scenarios.map((sc) => ({
    id: sc.id,
    label: sc.label,
    minTier: sc.minTier,
    phrases: (() => { const p = ix.scenarioPhrases.get(sc.id); return p ? { title: p.title, starterTitle: p.starterTitle } : null; })(),
    facets: sc.facets.map((f) => {
      const ph = ix.facetPhrases.get(f.id);
      const story = cat.stories?.[f.id];
      return {
        id: f.id,
        levels: f.levels,
        hintAspect: f.hintAspect,
        minTier: f.minTier,
        checks: f.levels.map((l) => f.check(l)),
        title: ph?.title ?? [],
        starterTitle: ph?.starterTitle ?? [],
        requirement: (ph?.requirement ?? []).map(lv),
        hint: lv(ph?.hint),
        story: (story?.story ?? []).map(lv),
        fail: lv(story?.fail),
      };
    }),
  })),
};
console.log(JSON.stringify(out, null, 1));
