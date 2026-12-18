import { describe, expect, it } from 'vitest';
import { challengeRulesVersion, WS_RULES, WS_START_ASPECTS } from '../config';
import { CATALOGS } from '../content';
import { READING_LEVELS, WORKSHOP_IDS, type RunResult } from '../core/types';
import { aspectOrder, isHiddenAspect, visibleAspectIds } from './aspects';
import { available, availableFor, sanitizeModel } from './available';
import { hint, newProgress, refreshBoard } from './board';
import { chooseFix } from './failHints';
import { engine } from './index';
import { priceOf, shopOffers } from './shop';
import { solve } from './solver';
import { successReasons } from './successReasons';
import { resolveSpec } from './text';
import { flatChecks } from './util';

describe.each(WORKSHOP_IDS)('%s aspect progression', id => {
  const cat = CATALOGS[id];
  // Read the real order rather than restating it: these cases assert the progression MECHANICS (what is visible
  // at each level, the ten-win cadence, migration), and the specific station sequence is incidental to all of
  // them. A hardcoded copy here used to shadow the config, so retuning `WS_ASPECT_ORDER` broke eight cases that
  // had no opinion about the order at all.
  const order = aspectOrder(cat);

  it.each(READING_LEVELS)('level %i starts with its prefix and one free variant per station', level => {
    const p = newProgress(cat, undefined, level);
    expect(visibleAspectIds(cat, p)).toEqual(order.slice(0, level + 3));
    for (const aspect of cat.aspects) {
      expect(availableFor(cat, p, aspect.id)).toEqual([aspect.starters[0]]);
      if (isHiddenAspect(cat, p, aspect.id)) expect(shopOffers(cat, p, aspect.id)).toEqual([]);
      else expect(shopOffers(cat, p, aspect.id)[0]).toMatchObject({ variant: aspect.starters[1], price: 2 });
    }
  });

  it('pins hidden builds despite saved purchases and admin opens', () => {
    const p = newProgress(cat, undefined, 1);
    const aspect = cat.aspects.find(a => a.id === order[4])!;
    const [free, bought] = aspect.starters;
    p.bought = [bought];
    p.overrides = { [free]: 'locked', [bought]: 'open' };
    expect(sanitizeModel(cat, p, { ...p.model, [aspect.id]: bought })[aspect.id]).toBe(free);
    expect(available(cat, p).has(bought)).toBe(false);
    expect(chooseFix(cat, p, [[bought]])).toBeNull();
    const raised = engine.progressOf({ ...engine.newPlayerSave(2), workshops: { [id]: p } }, id);
    expect(available(cat, raised).has(bought)).toBe(id === 'faery');
    expect(raised.bought).toEqual([bought]);
  });

  it('keeps unlocked aspects across reading levels and opens the next station if any remain', () => {
    const playtest = id === 'faery';
    const save = engine.newPlayerSave(1);
    const p = engine.progressOf(save, id);
    const raisedSave = { ...save, reading: 3, workshops: { [id]: p } } as const;
    // Everything but the tracked reading level itself survives the change: stations, purchases and cards stay
    // put, while `reading` follows the profile so card length tracks the current level (board.ts's maxStages).
    expect(engine.normalizeSave(raisedSave)!.workshops[id]).toEqual({ ...p, reading: 3 });
    let progress = engine.progressOf(raisedSave, id);
    expect(progress).toEqual({ ...p, reading: 3 });
    expect(visibleAspectIds(cat, progress)).toEqual(playtest ? order : order.slice(0, 4));

    const now = Date.now();
    for (let win = 1; win <= 10; win++) {
      const challengeId = progress.active[0];
      const solution = solve(cat, flatChecks(progress.challenges[challengeId]), available(cat, progress))!;
      const outcome = engine.recordWin(id, progress, challengeId, solution.build, now + win);
      expect(outcome.firstWin).toBe(true);
      progress = outcome.progress;
      expect(visibleAspectIds(cat, progress)).toEqual(playtest ? order : order.slice(0, win === 10 ? 5 : 4));
    }

    const startingPart = cat.aspects.find(a => a.id === order[0])!.starters[1];
    expect(priceOf(cat, startingPart, progress)).toBe(2);
    const welcomePart = progress.freeParts[order[4]];
    if (playtest) expect(welcomePart).toBeUndefined();
    else expect(priceOf(cat, welcomePart!, progress)).toBe(0);
    for (const part of order.slice(4)) {
      const id = cat.aspects.find(a => a.id === part)!.starters[1];
      expect(priceOf(cat, id, progress)).toBe(playtest ? 2 : id === welcomePart ? 0 : 8);
    }
    const lowered = engine.normalizeSave({ ...save, workshops: { [id]: progress } })!;
    const reopened = engine.progressOf(lowered, id);
    // Dropping back to New Reader keeps every station, price and card; only the tracked level follows.
    expect(reopened).toEqual({ ...progress, reading: 1 });
    expect(visibleAspectIds(cat, reopened)).toEqual(playtest ? order : order.slice(0, 5));
    expect(priceOf(cat, startingPart, reopened)).toBe(2);
    expect(reopened.freeParts[order[4]]).toBe(welcomePart);
    if (welcomePart) expect(priceOf(cat, welcomePart, reopened)).toBe(0);
  });

  it('preserves aspects and prices already granted by the previous level-change rule', () => {
    const save = engine.newPlayerSave(1);
    const p = id === 'faery' ? engine.newProgress(id, undefined, 1) : engine.progressOf(save, id);
    const saved = { ...p, unlockedAspects: 6, startingAspects: [...p.startingAspects, order[5]], firstWins: 10 };
    const loaded = engine.normalizeSave({ ...save, workshops: { [id]: saved } })!.workshops[id]!;
    expect(visibleAspectIds(cat, loaded)).toEqual(id === 'faery' ? order : order.slice(0, 6));
    expect(loaded.startingAspects).toEqual(id === 'faery' ? [...saved.startingAspects, ...order.slice(6)] : saved.startingAspects);
  });

  it.each([
    [1, true, 0, 6], [1, true, 30, 7], [1, true, 90, 10], [2, undefined, 0, 10], [3, undefined, 20, 10],
  ] as const)('migrates level %i, former restriction %s and %i wins to %i aspects', (reading, starterOnly, firstWins, count) => {
    const save = engine.newPlayerSave(reading);
    const {
      unlockedAspects: _count, startingAspects: _starting, pendingAspects: _pending, ...old
    } = engine.progressOf(save, id);
    const raw = { ...old, starterOnly, firstWins, wallet: 17, rulesVersion: 15 };
    const migrated = engine.normalizeSave({ ...save, workshops: { [id]: raw } })!.workshops[id]!;
    expect(migrated).toMatchObject({
      unlockedAspects: id === 'faery' ? order.length : count,
      startingAspects: [...order.slice(0, reading + 3), ...(id === 'faery' ? order.slice(count) : [])],
      rulesVersion: challengeRulesVersion(id), firstWins, wallet: 17,
    });
    expect(migrated.active).toHaveLength(3);
    expect(migrated.model).toEqual(raw.model);
    expect(migrated.pendingAspects).toEqual([]);
    expect(migrated.freeParts).toEqual({});
  });
});

it('suppresses hidden hinted stations and replaces hints that also name hidden stations', () => {
  const cat = CATALOGS.race;
  const p = newProgress(cat, undefined, 1);
  const challenge = resolveSpec(cat, { stages: [{ scenario: 'mud', facets: [{ facet: 'mud.grip', level: 1 }] }] },
    { id: 'hint-test', source: 'generated', tier: 0, seed: 5 });
  const req = challenge.stages[0].requirements[0];
  p.fails[challenge.id] = 9;
  const failed: RunResult = {
    passed: false, cleverWin: false, endStage: 0, stages: [{ index: 0, passed: false, reached: true, firstFail: req.id }],
    requirements: [{ id: req.id, passed: false, reached: true, route: null }],
  };
  expect(hint(cat, p, challenge, failed, 1)).toBe(req.hint.text[1]);
  req.hint.text[3] = 'Look at Wheels or Gears.';
  expect(hint(cat, p, challenge, failed, 3)).toBe('Check Wheels.');
  req.hint.aspect = 'gears';
  expect(hint(cat, p, challenge, failed, 3)).toBeNull();
});

it('uses a quality line when the named win mentions a hidden part', () => {
  const cat = CATALOGS.race;
  const p = newProgress(cat, undefined, 1);
  const challenge = resolveSpec(cat, { stages: [{ scenario: 'mud', facets: [{ facet: 'mud.grip', level: 1 }] }] },
    { id: 'reason-test', source: 'generated', tier: 0, seed: 11 });
  const req = challenge.stages[0].requirements[0];
  const result: RunResult = {
    passed: true, cleverWin: false, endStage: 0, stages: [{ index: 0, passed: true, reached: true }],
    requirements: [{ id: req.id, passed: true, reached: true, route: 'named', parts: ['wheels.mud', 'gears.climbing'] }],
  };
  const lines = successReasons(cat, challenge, result, 1, new Set(visibleAspectIds(cat, p)));
  expect(lines).toHaveLength(1);
  expect(cat.successPhrases!['mud.grip'].quality[1]).toContain(lines[0]);
});

describe.each(WORKSHOP_IDS)('%s generated card length follows the current reading level', id => {
  const cat = CATALOGS[id];
  const longest = (p: ReturnType<typeof newProgress>) =>
    Math.max(...p.active.map(key => p.challenges[key].stages.length));

  it('keeps New Reader cards short even at the top tier', () => {
    const p = refreshBoard(cat, { ...newProgress(cat, undefined, 1), firstWins: WS_RULES.maxTier * WS_RULES.winsPerTier });
    expect(p.reading).toBe(1);
    expect(longest(p)).toBeLessThanOrEqual(WS_RULES.starterMaxStages);
  });

  /**
   * The regression this pins: `startingAspects` is fixed when the profile is created, so a level-2 profile
   * later moved to New Reader kept being dealt the longer cards. The level now comes from the save on load.
   */
  it('shortens cards for a profile moved to New Reader after creation', () => {
    const created = newProgress(cat, undefined, 2);
    expect(created.startingAspects.length).toBeGreaterThan(WS_START_ASPECTS[1]);
    const moved = refreshBoard(cat, { ...created, reading: 1, firstWins: WS_RULES.maxTier * WS_RULES.winsPerTier });
    expect(longest(moved)).toBeLessThanOrEqual(WS_RULES.starterMaxStages);
  });

  it('still allows longer cards for a confident reader', () => {
    const p = newProgress(cat, undefined, 3);
    expect(p.reading).toBe(3);
    expect(refreshBoard(cat, p).active.length).toBe(WS_RULES.boardSize);
  });
});
