/** Level 1 shows only WS_STARTER_ASPECTS per workshop: station list, shop, pinned parts, dealt cards, texts and level switches. */
import { describe, expect, it } from 'vitest';
import { WS_STARTER_ASPECTS } from '../config';
import { CATALOGS } from '../content';
import type { Challenge, PlayerSave, ReadingLevel, RunResult, WorkshopId } from '../core/types';
import { WORKSHOP_IDS } from '../core/types';
import { aspectIdsAt, isHiddenAspect, visibleAspectIds } from './aspects';
import { available, availableFor } from './available';
import { affordability } from './affordability';
import { hint, newProgress, refreshBoard } from './board';
import { chooseFix } from './failHints';
import { engine } from './index';
import { shopOffers } from './shop';
import { simulate } from './simulate';
import { solve } from './solver';
import { successReasons } from './successReasons';
import { resolveSpec } from './text';
import { flatChecks } from './util';

const withAllAspects = <T extends { starterOnly?: true }>(p: T): T => { const { starterOnly: _starterOnly, ...rest } = p; return rest as T; };

describe('aspect filtering', () => {
  it.each(WORKSHOP_IDS)('%s: Level 1 list exactly six real aspects in catalog order; other levels list all', (id) => {
    const cat = CATALOGS[id];
    const restricted = aspectIdsAt(cat, true);
    expect(restricted).toHaveLength(6);
    expect(restricted).toEqual(cat.aspects.map((a) => a.id).filter((a) => WS_STARTER_ASPECTS[id].includes(a)));
    expect(aspectIdsAt(cat, false)).toHaveLength(cat.aspects.length);
    expect(aspectIdsAt(cat, undefined)).toHaveLength(cat.aspects.length);
  });

  it('pins hidden aspects to their first starter, keeps the purchase, and returns it at level 2', () => {
    const cat = CATALOGS.race;
    const p = { ...newProgress(cat, undefined, 1), bought: ['gears.climbing', 'wheels.mud'] };
    expect(availableFor(cat, p, 'gears')).toEqual(['gears.easy']);
    expect(availableFor(cat, p, 'wheels')).toContain('wheels.mud');
    expect(available(cat, { ...p, overrides: { 'gears.climbing': 'open' } }).has('gears.climbing')).toBe(false);
    expect(availableFor(cat, withAllAspects(p), 'gears')).toContain('gears.climbing');
    expect(p.bought).toContain('gears.climbing');
  });

  it('the shop and the level-1 station list offer nothing for hidden aspects', () => {
    const cat = CATALOGS.race;
    const p = newProgress(cat, undefined, 1);
    expect(shopOffers(cat, p, 'gears')).toEqual([]);
    expect(shopOffers(cat, p, 'wheels').length).toBeGreaterThan(0);
    expect(shopOffers(cat, withAllAspects(p), 'gears').length).toBeGreaterThan(0);
    const routes = affordability(cat, p).routes;
    for (const id of routes.keys()) expect(isHiddenAspect('race', p, cat.variants.find((v) => v.id === id)!.aspect)).toBe(false);
  });
});

describe.each(WORKSHOP_IDS)('Level 1 cards use only shown aspects: %s', (id) => {
  it('dealt challenges and facets are solvable inside the six shown aspects, and wins leave hidden aspects on their starters', () => {
    const cat = CATALOGS[id];
    const report = simulate(cat, { level: 1 });
    const p = report.progress;
    const shown = new Set(visibleAspectIds(cat, p));
    expect(shown).toHaveLength(6);
    const allowed = new Set(cat.variants
      .filter((v) => shown.has(v.aspect) || cat.aspects.some((a) => a.starters[0] === v.id && !shown.has(a.id)))
      .map((v) => v.id));
    expect(Object.keys(p.challenges).length).toBeGreaterThan(20);
    for (const challenge of Object.values(p.challenges)) {
      expect(solve(cat, flatChecks(challenge), allowed), `${id} ${challenge.title}`).not.toBeNull();
      for (const stage of challenge.stages) {
        for (const facet of new Set(stage.requirements.map((req) => req.facet))) {
          const checks = flatChecks({ ...challenge, stages: [{ ...stage, requirements: stage.requirements.filter((req) => req.facet === facet) }] });
          expect(solve(cat, checks, allowed), `${id} ${challenge.title} (${facet})`).not.toBeNull();
        }
      }
      for (const req of challenge.stages.flatMap((s) => s.requirements)) {
        if (req.facet.startsWith('practice.')) expect(shown.has(req.facet.slice('practice.'.length))).toBe(true);
      }
    }
    for (const info of Object.values(p.completed)) {
      for (const a of cat.aspects) if (!shown.has(a.id)) expect(info.build[a.id]).toBe(a.starters[0]);
    }
    for (const a of cat.aspects) if (!shown.has(a.id)) expect(p.model[a.id]).toBe(a.starters[0]);
  }, 30_000);
});

describe('texts never name hidden parts at level 1', () => {
  const cat = CATALOGS.race;
  const restricted = newProgress(cat, undefined, 1);

  it('named fixes that use a hidden aspect are skipped', () => {
    expect(chooseFix(cat, restricted, [['wheels.mud', 'gears.climbing']])).toBeNull();
    expect(chooseFix(cat, restricted, [['gears.climbing'], ['wheels.mud']])).toEqual(['wheels.mud']);
    expect(chooseFix(cat, withAllAspects(restricted), [['wheels.mud', 'gears.climbing']])).toEqual(['wheels.mud', 'gears.climbing']);
  });

  it('a hint that points at a hidden station is not shown', () => {
    const challenge = resolveSpec(cat, { stages: [{ scenario: 'jump', facets: [{ facet: 'jump.speed', level: 1 }] }] },
      { id: 'hint-test', source: 'generated', tier: 0, seed: 5 });
    const req = challenge.stages[0].requirements[0];
    const failed: RunResult = {
      passed: false, cleverWin: false, endStage: 0, stages: [{ index: 0, passed: false, reached: true, firstFail: req.id }],
      requirements: [{ id: req.id, passed: false, reached: true, route: null }],
    };
    const withHint = (aspect: string): Challenge => ({ ...challenge, stages: [{ ...challenge.stages[0], requirements: [{ ...req, hint: { ...req.hint, aspect } }] }] });
    const failing = { ...restricted, fails: { [challenge.id]: 9 } };
    expect(hint(failing, withHint('gears'), failed, 1)).toBeNull();
    expect(hint(failing, withHint('wheels'), failed, 1)).toBe(req.hint.text[1]);
    expect(hint(withAllAspects(failing), withHint('gears'), failed, 2)).toBe(req.hint.text[2]);
  });

  it('a named win that used a hidden part is praised by its quality line, not by part names', () => {
    const challenge = resolveSpec(cat, { stages: [{ scenario: 'mud', facets: [{ facet: 'mud.grip', level: 1 }] }] },
      { id: 'reason-test', source: 'generated', tier: 0, seed: 11 });
    const req = challenge.stages[0].requirements[0];
    const result: RunResult = {
      passed: true, cleverWin: false, endStage: 0, stages: [{ index: 0, passed: true, reached: true }],
      requirements: [{ id: req.id, passed: true, reached: true, route: 'named', parts: ['wheels.mud', 'gears.climbing'] }],
    };
    const shown = new Set(visibleAspectIds(cat, restricted));
    const quality = cat.successPhrases!['mud.grip'].quality[1];
    const lines = successReasons(cat, challenge, result, 1, shown);
    expect(lines.length).toBeGreaterThan(0);
    for (const line of lines) expect(quality).toContain(line);
    expect(successReasons(cat, challenge, result, 2)[0]).toContain('Climbing Gears');
  });
});

describe('switching the reading level', () => {
  const dealt = (level: ReadingLevel): PlayerSave => {
    const save = engine.newPlayerSave(level, 7);
    return { ...save, workshops: { race: engine.progressOf(save, 'race') } };
  };

  it('re-deals the open cards when the level changes, keeping wallet, bought parts and wins', () => {
    for (const [from, to] of [[2, 1], [1, 3], [3, 1], [1, 2]] as const) {
      const save = dealt(from);
      const race = save.workshops.race!;
      race.bought = ['gears.climbing', 'wheels.mud'];
      race.wallet = 9;
      const before = [...race.active];
      const switched = engine.progressOf({ ...save, reading: to }, 'race');
      expect(!!switched.starterOnly).toBe(to === 1);
      expect(switched.active).toHaveLength(3);
      expect(switched.active.some((id) => before.includes(id))).toBe(false);
      expect(switched.bought).toEqual(['gears.climbing', 'wheels.mud']);
      expect(switched.wallet).toBe(9);
      // unchanged level keeps the cards
      expect(engine.progressOf({ ...save, reading: from }, 'race').active).toEqual(before);
    }
  });

  it('keeps unfinished cards when changing between levels 2 and 3', () => {
    const save = dealt(2);
    expect(engine.progressOf({ ...save, reading: 3 }, 'race')).toEqual(save.workshops.race);
    expect(engine.normalizeSave({ ...save, reading: 3 })!.workshops.race).toEqual(save.workshops.race);
  });

  it('restricted cards are solvable with the shown aspects and the hidden bought gears are not used', () => {
    const save = dealt(2);
    save.workshops.race!.bought = ['gears.climbing', 'gears.speedy'];
    const restricted = engine.progressOf({ ...save, reading: 1 }, 'race');
    const cat = CATALOGS.race;
    expect(restricted.model.gears).toBe('gears.easy');
    const visible = new Set(visibleAspectIds(cat, restricted));
    const shown = new Set(cat.variants.filter((v) => visible.has(v.aspect)
      || cat.aspects.some((a) => a.starters[0] === v.id && !visible.has(a.id))).map((v) => v.id));
    for (const id of restricted.active) expect(solve(cat, flatChecks(restricted.challenges[id]), shown)).not.toBeNull();
  });

  it('a save written at another level or rules version is re-dealt on load', () => {
    const save = dealt(1);
    const race = save.workshops.race!;
    race.wallet = 9;
    race.bought = ['gears.climbing', 'wheels.mud'];
    race.model.wheels = 'wheels.mud';
    const raw = JSON.parse(JSON.stringify(save));
    const same = engine.normalizeSave(raw)!;
    expect(same.workshops.race!.active).toEqual(save.workshops.race!.active);
    const medium = engine.normalizeSave({ ...raw, reading: 2 })!;
    expect(medium.workshops.race!.starterOnly).toBeUndefined();
    expect(medium.workshops.race!.active.some((id) => save.workshops.race!.active.includes(id))).toBe(false);
    const old = engine.normalizeSave({ ...raw, workshops: { race: { ...raw.workshops.race, rulesVersion: 2 } } })!;
    expect(old.workshops.race!.active.some((id) => save.workshops.race!.active.includes(id))).toBe(false);
    expect(old.workshops.race!.wallet).toBe(9);
    expect(old.workshops.race!.bought).toEqual(['gears.climbing', 'wheels.mud']);
    expect(old.workshops.race!.model.wheels).toBe('wheels.mud');
    expect(old.workshops.race!.firstWins).toBe(race.firstWins);
  });

  it('a new level-1 progress deals three cards in both workshops', () => {
    const w = (id: WorkshopId) => refreshBoard(CATALOGS[id], newProgress(CATALOGS[id], undefined, 1));
    expect(w('race').active).toHaveLength(3);
    expect(w('dino').active).toHaveLength(3);
  });
});

describe.each(WORKSHOP_IDS)('Level 1 only deals requirements with a nameable fix: %s', (id) => {
  it('every dealt requirement lists no fixes or at least one made only of shown parts (e.g. dino birds.roar is Head-only, so it is not dealt)', () => {
    const cat = CATALOGS[id];
    for (let seed = 0; seed < 30; seed++) {
      let p = refreshBoard(cat, newProgress(cat, seed, 1));
      for (const cid of p.active) for (const stage of p.challenges[cid].stages) for (const req of stage.requirements) {
        if (!req.namedFixes?.length) continue;
        expect(req.namedFixes.some((fix) => fix.every((v) => !isHiddenAspect(id, p, v.split('.')[0]))), `${id} ${req.facet}`).toBe(true);
      }
      p = refreshBoard(cat, p);
    }
  }, 30_000);
});
