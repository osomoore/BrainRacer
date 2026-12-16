import { describe, expect, it } from 'vitest';
import { READING_LEVELS } from '../core/types';
import type { LeveledPhrases, WorkshopCatalog } from '../core/types';
import { aspectIdsAt } from '../logic/aspects';
import { available } from '../logic/available';
import { evaluate } from '../logic/evaluate';
import { failTemplates, fillParts, practiceStory } from '../logic/failHints';
import { solvable } from '../logic/solver';
import { defaultModel } from '../logic/stats';
import { catalogFixes, resolveSpec, specChecks } from '../logic/text';
import { CATALOGS } from './index';
import { PRACTICE_TITLES } from './practiceTitles';
import { APPROVED_NICKNAME_HINTS } from './reviewExceptions';

// Shop labels are copied verbatim, including capitals. Ordinary sentence openers
// and names in the setting are allowed outside those labels.
const SETTING_NAMES = ['Farmer Jo', 'Red Parade', 'Green Parade'];
const NICKNAMES = /\b(?:coats?|fluff(?:y)?|big feet|stripes thing|pointy teeth|springy legs|giant wheels|strong jaw|flat tail|hook on a rope|breath(?:e|ing) through a tube)\b/gi;
const PART_ADVICE = /(?:^|\b(?:so|and|then)\s+)(?:add|change|check|drop|equip|find|fit|get|keep|look|lose|pick|put|remove|replace|skip|swap|take|try|use|wear)\b|\b(?:need(?:s|ed)?|should|must|would help|too (?:hot|warm))\b/i;
const FIX_COMMAND = /(?:^|[.!?]\s+)(?:add|change|check|drop|equip|fit|leave off|pick|put on|remove|replace|swap|take off|try|use|wear)\b/i;
const STORY_LEVELS = [2, 3] as const;
const ORDINARY_WORDS = new Set(['big', 'blue', 'body', 'bumper', 'car', 'claws', 'color', 'engine', 'extra', 'flying',
  'gears', 'green', 'head', 'huge', 'legs', 'medium', 'moving', 'orange', 'paint', 'purple', 'rainbow', 'round',
  'shape', 'size', 'small', 'springs', 'standing', 'swimming', 'tail', 'teeth', 'tiny', 'van', 'wheels']);
// These Faery labels also describe ordinary weather, animals, objects and actions in the story.
const FAERY_STORY_WORDS = new Set(['clothes', 'earth', 'friend', 'frog', 'ice', 'shoes', 'shrink', 'song', 'sparkle', 'wand', 'water', 'wind', 'wings']);
const escape = (name: string) => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function namePattern(names: string[], flags = 'g'): RegExp {
  return new RegExp(`\\b(?:${names.sort((a, b) => b.length - a.length).map(escape).join('|')})\\b`, flags);
}

function allLabelNames(cat: WorkshopCatalog): string[] {
  return [...cat.variants.map((v) => v.name), ...cat.aspects.map((a) => a.label)];
}

function instructionProblems(line: string, labelPattern: RegExp): string[] {
  const prose = line.replace(labelPattern, '#');
  const sentences = (prose.match(/[^.!?]+/g) ?? []).map((sentence) => sentence.trim());
  const nicknames = sentences.flatMap((sentence) => PART_ADVICE.test(sentence) ? sentence.match(NICKNAMES) ?? [] : []);
  // A capitalized word inside a sentence is a proposed label. At the start,
  // a capitalized phrase also counts (e.g. "Rocket Motor would help").
  const unknown = sentences.flatMap((sentence) => sentence
    .replace(/^[A-Z][a-z]*\b(?!\s+[A-Z])/, '').match(/\b[A-Z][A-Za-z0-9]*\b/g) ?? []);
  return [...nicknames, ...unknown.filter((name) => name !== 'I')];
}

function authoredBanks(cat: WorkshopCatalog): LeveledPhrases[] {
  return [
    ...cat.facetPhrases.flatMap(({ requirement, hint }) => [...requirement, hint]),
    ...cat.scenarioPhrases.map(({ intro }) => intro),
    ...Object.values(cat.stories ?? {}).flatMap(({ story, fail }) => [...story, fail]),
    ...Object.values(cat.practiceStories ?? {}),
    ...Object.values(cat.successPhrases ?? {}).flatMap(({ named, quality, qualityByLevel }) =>
      [named, quality, ...Object.values(qualityByLevel ?? {})]),
    ...[cat.practiceFail, cat.cleverWinPhrases].filter((bank) => bank !== undefined),
  ];
}

describe.each(Object.values(CATALOGS))('$title instruction wording', (cat) => {
  it('uses catalog labels and avoids known nicknames in challenge copy', () => {
    const labels = namePattern([...SETTING_NAMES, ...allLabelNames(cat)]);
    const problems = authoredBanks(cat).flatMap((bank) => READING_LEVELS.flatMap((reading) =>
      bank[reading].filter((line) => !APPROVED_NICKNAME_HINTS.has(line)).flatMap((line) => instructionProblems(line, labels).map((problem) => `${reading}: ${problem} in "${line}"`))));
    expect(problems).toEqual([]);
  });

  it('keeps parts, stations and fix commands off level-2 and level-3 cards before a try', () => {
    const names = allLabelNames(cat).filter((name) => cat.id !== 'faery' || !FAERY_STORY_WORDS.has(name.toLowerCase()));
    const labels = namePattern(names);
    // Ordinary words such as "small" and "car" can describe the setting in lowercase.
    const distinctLabels = namePattern(names.filter((name) => !ORDINARY_WORDS.has(name.toLowerCase())), 'gi');
    const stories = Object.values(cat.stories ?? {}).flatMap(({ story }) => story);
    const intros = cat.scenarioPhrases.map(({ intro }) => intro);
    const titles = [...cat.scenarioPhrases, ...cat.facetPhrases].flatMap(({ title }) => title ?? []);
    const copy = [
      ...titles, ...Object.values(PRACTICE_TITLES[cat.id]),
      ...[...stories, ...intros].flatMap((bank) => STORY_LEVELS.flatMap((r) => bank[r])),
      ...cat.variants.flatMap(({ id }) => STORY_LEVELS.map((r) => practiceStory(cat, id, r))),
    ];
    const problems = copy.filter((line) => line.match(labels) || line.match(distinctLabels)
      || line.match(NICKNAMES) || FIX_COMMAND.test(line));
    expect(problems).toEqual([]);
  });

  it('uses shop labels when retry wording gives a specific fix', () => {
    const labels = namePattern(allLabelNames(cat));
    const copy = cat.id === 'faery' ? [] : cat.facetPhrases.flatMap(({ hint }) => READING_LEVELS.flatMap((r) => hint[r]));
    const retryLevels = cat.id === 'faery' ? STORY_LEVELS : READING_LEVELS;
    for (const { facets } of cat.scenarios) for (const facet of facets) {
      for (const level of facet.levels) for (const fix of catalogFixes(cat, facet, level)) {
        for (const r of retryLevels) for (const template of failTemplates(cat, facet.id, r)) {
          copy.push(fillParts(cat, template, fix, r));
        }
      }
    }
    for (const part of cat.variants) for (const r of retryLevels) {
      for (const template of failTemplates(cat, 'practice.' + part.aspect, r)) {
        copy.push(fillParts(cat, template, [part.id], r));
      }
    }
    expect(copy.filter((line) => !line.match(labels))).toEqual([]);
  });

  it('names only visible shop parts or stations in fallback hints on dealable level-1 cards', () => {
    const shown = new Set(aspectIdsAt(cat, 4));
    const hidden = new Set([
      ...cat.aspects.filter((a) => !shown.has(a.id)).map((a) => a.label),
      ...cat.variants.filter((v) => !shown.has(v.aspect)).map((v) => v.name),
    ]);
    const labels = namePattern(allLabelNames(cat));
    const allowed = available(cat, { unlockedAspects: 4, bought: cat.variants.map((v) => v.id), overrides: {} });
    const problems: string[] = [];
    for (const { id: scenario, facets } of cat.scenarios) for (const facet of facets) {
      const phrases = cat.facetPhrases.find(({ facet: id }) => id === facet.id);
      for (const level of facet.levels) {
        const spec = { stages: [{ scenario, facets: [{ facet: facet.id, level }] }] };
        if (!solvable(cat, specChecks(cat, spec), allowed)) continue;
        const hints = shown.has(facet.hintAspect) ? phrases?.hint[1] ?? [] : [];
        for (const line of hints) {
          const missing = (line.match(labels) ?? []).filter((name) => hidden.has(name));
          if (missing.length) problems.push(`${facet.id} ${level}: ${missing.join(', ')} in "${line}"`);
        }
      }
    }
    expect(problems).toEqual([]);
  });
});

it('keeps exact gear names out of Faery New Reader cards, hints, and retry clues', () => {
  const cat = CATALOGS.faery;
  const parts = namePattern(cat.variants.map((v) => v.name));
  const copy = [
    ...cat.facetPhrases.flatMap(({ hint }) => hint[1]),
    ...Object.values(cat.stories ?? {}).flatMap(({ story, fail }) => [...story.flatMap((bank) => bank[1]), ...fail[1]]),
    ...cat.variants.map(({ id }) => practiceStory(cat, id, 1)),
    ...cat.practiceFail![1],
  ];
  expect(copy.filter((line) => line.match(parts))).toEqual([]);
});

it('catches both nicknames and made-up part labels', () => {
  const labels = namePattern(allLabelNames(CATALOGS.dino));
  expect(instructionProblems('Drop the fluffy coat and add Big Feet.', labels))
    .toEqual(['fluffy', 'coat', 'Feet']);
  expect(instructionProblems('Pick the big feet or the stripes thing.', labels))
    .toEqual(['big feet', 'stripes thing']);
  expect(instructionProblems('A fluffy cloud floats by.', labels)).toEqual([]);
  expect(instructionProblems('Swap Feathers for Ice Scales.', labels)).toContain('Scales');
  expect(instructionProblems('Pick a Slim Body at Body.', labels)).toEqual([]);
});

it('describes working Dino Lab builds at both hot-sun levels', () => {
  const cat = CATALOGS.dino;
  const model = defaultModel(cat);
  const test = (level: number) => resolveSpec(cat, {
    stages: [{ scenario: 'desert', facets: [{ facet: 'desert.cool', level }] }],
  }, { id: 'hot-sun', source: 'generated', seed: 1, tier: 1 });
  const warm = test(1);
  const hot = test(2);
  const slim = { ...model, body: 'body.slim' };
  const frill = { ...model, extra: 'extra.frill' };
  expect(evaluate(cat, slim, warm).passed).toBe(true);
  expect(evaluate(cat, frill, warm).passed).toBe(true);
  expect(evaluate(cat, slim, hot).passed).toBe(false);
  expect(evaluate(cat, frill, hot).passed).toBe(false);
  expect(evaluate(cat, { ...slim, extra: 'extra.glow' }, hot).passed).toBe(true);
  expect(evaluate(cat, { ...slim, extra: 'extra.frill' }, hot).passed).toBe(true);
  const first = warm.stages[0].requirements[0];
  const second = hot.stages[0].requirements[0];
  expect(first.hint.text[1]).toContain('Body');
  // Starter stories describe the situation too; the part is named only after a miss.
  expect(first.text[1]).not.toContain('Slim Body');
  expect(second.text[1]).not.toContain('Slim Body');
  for (const reading of STORY_LEVELS) {
    expect(first.text[reading]).toMatch(/sun/i);
    expect(second.text[reading]).toMatch(/sun/i);
  }
});
