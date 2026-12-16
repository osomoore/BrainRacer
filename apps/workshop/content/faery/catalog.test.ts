import { describe, expect, it } from 'vitest';
import { FAERY_CATALOG as cat } from './catalog';
import { defaultModel, passes, solve } from '../dino/balance';
import { evaluate } from '../../logic/evaluate';
import { failLines } from '../../logic/failHints';
import { makePracticeChallenge } from '../../logic/practice';
import { starterChallenge } from '../../logic/starters';
import { successReasons } from '../../logic/successReasons';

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
    const model = { clothes: 'clothes.ballGown', wings: 'wings.dragonfly', wand: 'wand.enchant', element: 'element.fire', shoes: 'shoes.ruby', lantern: 'lantern.starlight', head: 'head.pointyHat', song: 'song.wish', extra: 'extra.pixieDust', friend: 'friend.firefly' };
    for (const [id, level] of [['thornHedge.over', 2], ['palaceBall.style', 3], ['darkWood.light', 3], ['strawToGold.spin', 1]] as const) {
      expect(passes(cat, model, facets.find((f) => f.id === id)!.check(level)), id).toBe(true);
    }
  });
});

describe('Faery Tale New Reader wording', () => {
  it('gives a story goal and retry clue while later retries can name a fix', () => {
    const spec = cat.starters.find(({ id }) => id === 'faery-start-fly')!;
    const challenge = starterChallenge(cat, spec);
    const [requirement] = challenge.stages[0].requirements;
    const wings = 'wings.dragonfly';
    const notes = [{ req: requirement.id, parts: [wings] }];

    expect(requirement.text[1]).toBe('A bush blocks the path. Fly past it.');
    expect(failLines(cat, challenge, notes, 1)).toEqual(['Flap up high.']);
    expect(failLines(cat, challenge, notes, 2)[0]).toContain('Dragonfly Wings');
    expect(failLines(cat, challenge, notes, 3)[0]).toContain('Dragonfly Wings');

    const result = evaluate(cat, { ...defaultModel(cat), wings }, challenge);
    expect(result.requirements[0].route).toBe('named');
    expect(successReasons(cat, challenge, result, 1)[0]).not.toContain('Dragonfly Wings');
    expect(successReasons(cat, challenge, result, 2)[0]).toContain('Dragonfly Wings');
  });

  it('describes the practice target through its visible features for New Reader', () => {
    const wings = cat.variants.find(({ id }) => id === 'wings.dragonfly')!;
    const practice = makePracticeChallenge(cat, 'practice', 1, 0, [wings]);
    const [requirement] = practice.stages[0].requirements;
    expect(requirement.text[1]).toBe('Pick long wings that flap fast.');
    expect(requirement.text[2]).toBe('Long, narrow wings help you fly fast.');
    expect(failLines(cat, practice, [{ req: requirement.id, parts: [wings.id] }], 1))
      .toEqual(['Look at the card. Pick a match.']);
  });
});
