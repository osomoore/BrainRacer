import { describe, expect, it } from 'vitest';
import { FAERY_CATALOG as cat } from './catalog';
import { defaultModel, passes, solve } from '../dino/balance';
import { evaluate } from '../../logic/evaluate';
import { failLines } from '../../logic/failHints';
import { makePracticeChallenge } from '../../logic/practice';
import { starterChallenge } from '../../logic/starters';
import { successReasons } from '../../logic/successReasons';
import { CHALLENGE_RULES_VERSION, challengeRulesVersion } from '../../config';
import { CATALOGS } from '..';
import { newProgress, refreshBoard } from '../../logic/board';
import { newPlayerSave, normalizeSave } from '../../logic/save';

const facets = cat.scenarios.flatMap((s) => s.facets);
const all = new Set(cat.variants.map((v) => v.id));

describe('Faery Tale balance', () => {
  it('versions wording changes only for Faery, preserving current Race and Dino boards', () => {
    const workshops = Object.fromEntries((['race', 'dino', 'faery'] as const).map((id) => {
      const catalog = CATALOGS[id];
      const progress = refreshBoard(catalog, newProgress(catalog));
      return [id, progress];
    }));
    workshops.faery = {
      ...workshops.faery, rulesVersion: CHALLENGE_RULES_VERSION,
      wallet: 17,
      pendingAspects: ['friend'],
    };
    const save = { ...newPlayerSave(2), workshops };
    const loaded = normalizeSave(CATALOGS, JSON.parse(JSON.stringify(save)))!;
    for (const id of ['race', 'dino'] as const) {
      expect(loaded.workshops[id]?.challenges).toEqual(workshops[id].challenges);
      expect(loaded.workshops[id]?.active).toEqual(workshops[id].active);
    }
    expect(loaded.workshops.faery?.rulesVersion).toBe(challengeRulesVersion('faery'));
    expect(loaded.workshops.faery?.genSeq).toBeGreaterThan(workshops.faery.genSeq);
    expect(loaded.workshops.faery?.wallet).toBe(17);
    expect(loaded.workshops.faery?.pendingAspects).toEqual(['friend']);
  });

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
  it('gives leaf gear a hiding niche and asks for a work song', () => {
    const troll = facets.find((f) => f.id === 'trollBridge.past')!;
    const plain = defaultModel(cat);
    const exposed = { ...plain, clothes: 'clothes.furCoat', wings: 'wings.dragonfly' };
    expect(passes(cat, plain, troll.check(1))).toBe(true);
    expect(passes(cat, { ...exposed, clothes: 'clothes.leafDress' }, troll.check(1))).toBe(true);
    expect(passes(cat, { ...exposed, wings: 'wings.leaf' }, troll.check(1))).toBe(true);
    expect(passes(cat, exposed, troll.check(1))).toBe(false);
    expect(passes(cat, plain, troll.check(2))).toBe(false);
    expect(passes(cat, { ...plain, song: 'song.working', extra: 'extra.bell' }, troll.check(2))).toBe(true);
  });
  it('requires a spell-breaking wand to help the frog', () => {
    const frog = facets.find((f) => f.id === 'frogPond.spell')!;
    const swimmer = { ...defaultModel(cat), element: 'element.water', shoes: 'shoes.flippers', friend: 'friend.seahorse' };
    expect(passes(cat, swimmer, frog.check(1))).toBe(false);
    expect(passes(cat, { ...swimmer, wand: 'wand.disenchant' }, frog.check(1))).toBe(true);
  });
  it('a fully decked faery wins several late challenges', () => {
    const model = { clothes: 'clothes.ballGown', wings: 'wings.dragonfly', wand: 'wand.enchant', element: 'element.fire', shoes: 'shoes.ruby', lantern: 'lantern.starlight', head: 'head.pointyHat', song: 'song.wish', extra: 'extra.pixieDust', friend: 'friend.firefly' };
    for (const [id, level] of [['thornHedge.over', 2], ['palaceBall.style', 3], ['darkWood.light', 3], ['strawToGold.spin', 1]] as const) {
      expect(passes(cat, model, facets.find((f) => f.id === id)!.check(level)), id).toBe(true);
    }
  });
});

describe('Faery Tale New Reader wording', () => {
  it('describes Friends as helpers, not mounts, in selection clues and tower hints', () => {
    for (const id of ['friend.onFoot', 'friend.squirrel', 'friend.firefly', 'friend.frog', 'friend.bumblebee', 'friend.seahorse']) {
      const clue = cat.practiceStories?.[id];
      expect(clue, id).toBeDefined();
      expect(clue?.[1]?.join(' '), id).not.toMatch(/\b(ride|riding|steed|mount)\b/i);
    }
    const tower = cat.facetPhrases.find(({ facet }) => facet === 'tallTower.up');
    const towerHints = Object.values(tower?.hint ?? {}).flat();
    expect(towerHints).toContain('Look for gear or a friend that climbs.');
    expect(towerHints.join(' ')).not.toContain('buddy');
  });

  it('gives a story goal and retry clue while later retries can name a fix', () => {
    const spec = cat.starters.find(({ id }) => id === 'faery-start-fly')!;
    const challenge = starterChallenge(cat, spec);
    const [requirement] = challenge.stages[0].requirements;
    const wings = 'wings.dragonfly';
    const notes = [{ req: requirement.id, parts: [wings] }];

    expect(requirement.text[1]).toBe('A bush blocks the path. Fly past it.');
    // A New Reader is told which part to get, same as Race and Dino (playtest: the old clue-only line left
    // "I have wings and a squirrel, what else do I need?" unanswered).
    expect(failLines(cat, challenge, notes, 1)).toEqual(['Get Dragonfly Wings to fly up past the thorns.']);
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
      .toEqual(['Put on Dragonfly Wings.']);
  });
});
