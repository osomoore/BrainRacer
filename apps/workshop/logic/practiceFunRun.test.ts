import { describe, expect, it } from 'vitest';
import { CATALOGS } from '../content';
import { FUN_RUN_STORIES } from '../content/funRun';
import { DINO_PLAIN_DEFAULTS, RACE_PLAIN_DEFAULTS } from '../content/plainDefaults';
import { starterWordProblems } from '../content/starterWords';
import { READING_LEVELS, type WorkshopId } from '../core/types';
import { newProgress, purchase, recordWin, refreshBoard, setPart } from './board';
import { affordability } from './affordability';
import { evaluate } from './evaluate';
import { makeFunRunChallenge, practiceChallenge, repeatReadyPractice } from './practice';
import { defaultModel } from './stats';
import { solve } from './solver';
import { flatChecks } from './util';
import { shopOffers } from './shop';

const plain = { race: RACE_PLAIN_DEFAULTS, dino: DINO_PLAIN_DEFAULTS,
  faery: CATALOGS.faery.aspects.flatMap(aspect => aspect.starters.slice(0, 1)) } as const;
const EXPECTED_STORIES = {
  race: { 1: 'Take your car for a fun run!', 2: 'The sun is out. Take your car for a fun run!', 3: 'The track is clear today, so take your car out for a spin.' },
  dino: { 1: 'Take your dino for a fun run!', 2: 'The sun is out. Take your dino for a fun run!', 3: 'The path is clear today, so take your dino out for a stroll.' },
  faery: { 1: 'Go on a fun run!', 2: 'The sun is out. Go on a fun run!', 3: 'The path is clear today, so take your faery out for an adventure.' },
} as const;

describe.each(Object.values(CATALOGS))('$title Fun Run practice', (cat) => {
  it.each(READING_LEVELS)('uses the exact level %i story and passes on the starting build', level => {
    const run = makeFunRunChallenge(cat, `fun-${level}`, 1, 0);
    expect(run.title).toBe('Fun Run');
    expect(run.starterTitle).toBe('Fun Run');
    expect(run.stages).toHaveLength(1);
    expect(run.stages[0].requirements).toHaveLength(1);
    expect(run.stages[0].requirements[0].checks).toHaveLength(1);
    expect(run.stages[0].requirements[0].checks[0].kind).not.toBe('tag');
    expect(run.stages[0].requirements[0].text[level]).toBe(EXPECTED_STORIES[cat.id][level]);
    expect(FUN_RUN_STORIES[cat.id][level]).toBe(EXPECTED_STORIES[cat.id][level]);
    expect(flatChecks(run)).toHaveLength(1);
    expect(evaluate(cat, defaultModel(cat), run).passed).toBe(true);
    if (level === 1) expect(starterWordProblems(cat, FUN_RUN_STORIES[cat.id][1])).toEqual([]);
  });

  it('uses Fun Run after strict practice finds no usable non-plain target', () => {
    const owned = new Set(plain[cat.id]);
    expect(practiceChallenge(cat, 'strict', 9, 0, owned, defaultModel(cat), null, new Set(), true)).toBeNull();
    const run = repeatReadyPractice(cat, 'fallback', 9, 0, owned, defaultModel(cat), new Set(cat.aspects.map(a => a.id)), new Set());
    expect(run?.title).toBe('Fun Run');
    expect(evaluate(cat, defaultModel(cat), run!).passed).toBe(true);
  });

  it('deals a Fun Run instead of asking for a part the build already wears', () => {
    const model = defaultModel(cat);
    const owned = new Set(cat.variants.filter(v => !plain[cat.id].includes(v.id) && model[v.aspect] === v.id).map(v => v.id));
    const run = repeatReadyPractice(cat, 'equipped', 11, 0, owned, model, new Set(cat.aspects.map(a => a.id)), new Set());
    expect(run.title).toBe('Fun Run');
    expect(practiceChallenge(cat, 'equipped', 11, 0, owned, model, null, new Set(), true)).toBeNull();
  });

  it('prefers an owned non-plain swap before an already-equipped part', () => {
    const model = defaultModel(cat);
    const owned = new Set(cat.variants.map(({ id }) => id));
    const run = practiceChallenge(cat, 'prefer-swap', 17, 0, owned, model, null, new Set(), true)!;
    const targets = run.stages.flatMap(stage => stage.requirements.flatMap(req => req.checks.flatMap(check =>
      check.kind === 'tag' && check.tag.startsWith('variant:') ? [check.tag.slice('variant:'.length)] : [])));
    expect(targets.length).toBeGreaterThan(0);
    expect(targets.every(id => !plain[cat.id].includes(id))).toBe(true);
    expect(targets.some(id => model[cat.variants.find(v => v.id === id)!.aspect] !== id)).toBe(true);
  });
});

it.each((['race', 'dino', 'faery'] as const).flatMap(id => READING_LEVELS.map(level => [id, level] as const)))(
  '%s level %i starts with a passing Fun Run and never deals plain-default practice over 10 seeds',
  (id: WorkshopId, level) => {
    const cat = CATALOGS[id];
    for (let seed = 1; seed <= 10; seed++) {
      let p = refreshBoard(cat, { ...newProgress(cat, seed, level), genSeq: seed });
      const first = p.challenges[p.active[0]];
      expect(first.title).toBe('Fun Run');
      expect(evaluate(cat, p.model, first).passed).toBe(true);
      const assertNoPlainDefault = () => {
        for (const id of p.active) {
          const card = p.challenges[id];
          if (!card.stages.some(stage => stage.scenario === 'practice')) continue;
          const targets = flatChecks(card).flatMap(check => check.kind === 'tag' && check.tag.startsWith('variant:')
            ? [check.tag.slice('variant:'.length)] : []);
          expect(targets.some(target => plain[cat.id].includes(target)), `${cat.id} ${level} seed ${seed} ${id}`).toBe(false);
        }
      };
      assertNoPlainDefault();
      for (let win = 1; win <= 30; win++) {
        const budget = affordability(cat, p);
        const ready = p.active.map(id => p.challenges[id]).map(card => ({ card, solution: solve(cat, flatChecks(card), budget.owned, { ref: p.model }) }))
          .find(candidate => candidate.solution)?.card;
        expect(ready, `${cat.id}, level ${level}, seed ${seed}, win ${win}`).toBeDefined();
        const solution = solve(cat, flatChecks(ready!), budget.owned, { ref: p.model })!;
        for (const [aspect, variant] of Object.entries(solution.build)) if (p.model[aspect] !== variant) p = setPart(cat, p, aspect, variant);
        assertNoPlainDefault();
        const outcome = recordWin(cat, p, ready!.id, solution.build, win);
        expect(outcome.firstWin).toBe(true);
        p = outcome.progress;
        assertNoPlainDefault();
        const cheapest = cat.aspects.flatMap(({ id: aspect }) => shopOffers(cat, p, aspect).map(offer => ({ ...offer, aspect })))
          .filter(offer => offer.affordable).sort((a, b) => a.price - b.price)[0];
        if (cheapest) {
          const bought = purchase(cat, p, cheapest.aspect, cheapest.variant);
          expect(bought.status).toBe('bought');
          p = bought.progress;
          assertNoPlainDefault();
        }
      }
    }
  }, 90_000,
);

it('a Fun Run win is never a clever win', () => {
  for (const cat of Object.values(CATALOGS)) {
    const run = makeFunRunChallenge(cat, 'fun', 1, 0);
    const result = evaluate(cat, defaultModel(cat), run);
    expect(result.passed).toBe(true);
    expect(result.cleverWin).toBe(false);
  }
});
