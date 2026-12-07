import { describe, expect, it } from 'vitest';
import { FAERY_CATALOG as cat } from './catalog';
import { defaultModel, passes, solve } from '../dino/balance';

const facets = cat.scenarios.flatMap((s) => s.facets);
const all = new Set(cat.variants.map((v) => v.id));

describe('Faery Tale balance', () => {
  it('lists every non-starter exactly once in its 35-part unlock order', () => {
    const starters = new Set(cat.aspects.flatMap((a) => [...a.starters]));
    expect(cat.unlockOrder).toHaveLength(35);
    expect([...cat.unlockOrder].sort()).toEqual(cat.variants.map((v) => v.id).filter((id) => !starters.has(id)).sort());
  });
  it('the default build fails every starter', () => {
    for (const starter of cat.starters) {
      const checks = starter.stages.flatMap((s) => s.facets.flatMap(({ facet, level }) => facets.find((f) => f.id === facet)!.check(level)));
      expect(passes(cat, defaultModel(cat), checks), starter.id).toBe(false);
    }
  });
  it('every facet level is solvable', () => {
    for (const f of facets) for (const level of f.levels) expect(solve(cat, f.check(level), all), `${f.id}@${level}`).not.toBeNull();
  });
  it('a fully decked faery wins several late challenges', () => {
    const model = { clothes: 'clothes.ballGown', wings: 'wings.dragonfly', wand: 'wand.enchant', element: 'element.fire', shoes: 'shoes.ruby', lantern: 'lantern.starlight', head: 'head.pointyHat', song: 'song.wish', extra: 'extra.pixieDust', steed: 'steed.firefly' };
    for (const [id, level] of [['thornHedge.over', 2], ['palaceBall.style', 3], ['darkWood.light', 3], ['strawToGold.spin', 1]] as const) {
      expect(passes(cat, model, facets.find((f) => f.id === id)!.check(level)), id).toBe(true);
    }
  });
});
