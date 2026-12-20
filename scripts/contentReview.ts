/**
 * Exports every Workshop line a kid can see (cards, hints, results, practice) at all three reading levels, for the
 * content-review page. Lines that are never shown (the requirement "fix" rows behind stories, retired Easy text,
 * rows past a facet's last difficulty) are left out.
 *
 *   npm run content:review [-- out.json]     (default: docs/content-review/content.json)
 *
 * Each line has a stable id (it does not change when the text changes) and a hash of its text, so the review page
 * can tell which approved lines changed since they were passed.
 */
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { CATALOGS } from '../apps/workshop/content';
import { PRACTICE_TITLES, STARTER_PRACTICE_TITLES } from '../apps/workshop/content/practiceTitles';
import { READING_LEVELS, type FacetDef, type LeveledPhrases, type ReadingLevel, type VariantId, type WorkshopCatalog } from '../apps/workshop/core/types';
import { index } from '../apps/workshop/logic/catalogIndex';
import { fillParts } from '../apps/workshop/logic/failHints';
import { namedReason } from '../apps/workshop/logic/successReasons';
import { catalogFixes, levelIndex } from '../apps/workshop/logic/text';
import { READING_LABEL } from '../apps/workshop/content/readingLevels';
import { BIRTHDAY_STORIES, BIRTHDAY_WAIT_TEXT } from '../apps/workshop/logic/birthday';
import { STARTER_BIRTHDAY_STORIES } from '../apps/workshop/logic/birthday/starter';
import { STARTER_BIRTHDAY_UI } from '../apps/workshop/logic/birthday/wording';
import {
  FAIL_WORD_LIMIT, PHRASE_WORD_LIMIT, STARTER_FAIL, STARTER_HINT, STARTER_PART, STARTER_RESULTS, STARTER_SHORT_FIX,
  STORY_WORD_LIMIT, wordCount,
} from '../apps/workshop/logic/wording';

interface Line {
  id: string;
  workshop: string;
  /** Section heading: a facet ("Muddy Road"), or "Practice", "Clever win", "Fixed lines". */
  section: string;
  sectionId: string;
  kind: 'title' | 'story' | 'hint' | 'fail' | 'success-named' | 'success-quality' | 'scenario-title' | 'clever' | 'practice-title' | 'practice-story' | 'practice-fail' | 'fixed'
    | 'birthday-title' | 'birthday-story' | 'birthday-goal' | 'birthday-result' | 'birthday-retry' | 'birthday-ui';
  /** Row label inside the section: lines with the same row are shown side by side by reading level. */
  row: string;
  level: ReadingLevel;
  text: string;
  hash: string;
  words: number;
  limit?: number;
  /** How the line reads in the game when it is a template or a sentence ending. */
  example?: string;
  note?: string;
}

const lines: Line[] = [];
const hash = (s: string) => createHash('sha1').update(s).digest('hex').slice(0, 10);

function add(l: Omit<Line, 'hash' | 'words'>) {
  lines.push({ ...l, hash: hash(l.text), words: wordCount(l.text.replace(/\{parts?\}/g, 'X')) });
}

/** Facet difficulty steps a kid can meet: the facet's levels plus any curated starter levels, by phrase row. */
function reachableSteps(cat: WorkshopCatalog, def: FacetDef): Map<number, number[]> {
  const levels = new Set<number>(def.levels);
  for (const s of cat.starters) for (const st of s.stages) for (const f of st.facets) if (f.facet === def.id) levels.add(f.level);
  const out = new Map<number, number[]>();
  for (const lv of [...levels].sort((a, b) => a - b)) {
    const i = levelIndex(def, lv);
    out.set(i, [...(out.get(i) ?? []), lv]);
  }
  return out;
}

function each(bank: LeveledPhrases | undefined, fn: (level: ReadingLevel, text: string, alt: number) => void) {
  if (!bank) return;
  for (const r of READING_LEVELS) (bank[r] ?? []).forEach((t, i) => fn(r, t, i));
}

for (const cat of Object.values(CATALOGS)) {
  const ix = index(cat);
  const w = cat.id;

  for (const scenario of cat.scenarios) {
    for (const def of scenario.facets) {
      const phr = ix.facetPhrases.get(def.id);
      const story = cat.stories?.[def.id];
      const success = cat.successPhrases?.[def.id];
      const reach = reachableSteps(cat, def);
      const name = phr?.title?.[0] ?? def.id;
      const base = { workshop: w, section: name, sectionId: `${w}/${def.id}` };
      const exampleFix = (i: number): VariantId[] | undefined => {
        const lv = reach.get(i)?.[0];
        return lv === undefined ? undefined : catalogFixes(cat, def, lv)[0];
      };

      for (const [i] of [...reach.entries()]) {
        const step = `Step ${i + 1}`;
        // Card title for a one-requirement stage (level 1 uses the starter title).
        for (const r of READING_LEVELS) {
          const titles = (r === 1 ? phr?.starterTitle : undefined) ?? phr?.title;
          if (!titles?.length) continue;
          const t = titles[Math.min(i, titles.length - 1)];
          add({ ...base, id: `${w}/${def.id}/title/s${i + 1}/L${r}`, kind: 'title', row: `${step} · Card title`, level: r, text: t });
        }
        // The card text: the story row when the facet has stories, else the requirement row.
        const storyRow = story?.story.length ? story.story[Math.min(i, story.story.length - 1)] : undefined;
        const reqRow = phr?.requirement.length ? phr.requirement[Math.min(i, phr.requirement.length - 1)] : undefined;
        const shown = storyRow ?? reqRow;
        each(shown, (r, text, alt) => add({
          ...base, id: `${w}/${def.id}/card/s${i + 1}/a${alt + 1}/L${r}`, kind: 'story',
          row: `${step} · Card text${(shown?.[r]?.length ?? 0) > 1 ? ` ${alt + 1}` : ''}`, level: r, text,
          limit: storyRow ? STORY_WORD_LIMIT[r] : PHRASE_WORD_LIMIT[r],
        }));
        // Quality success lines that only apply at this difficulty.
        for (const lv of reach.get(i) ?? []) {
          each(success?.qualityByLevel?.[lv], (r, text, alt) => add({
            ...base, id: `${w}/${def.id}/quality/lv${lv}/a${alt + 1}/L${r}`, kind: 'success-quality',
            row: `${step} · Win reason (how it passed) ${alt + 1}`, level: r, text, limit: PHRASE_WORD_LIMIT[r],
          }));
        }
      }

      each(phr?.hint, (r, text, alt) => add({
        ...base, id: `${w}/${def.id}/hint/a${alt + 1}/L${r}`, kind: 'hint', row: `Hint ${alt + 1}`, level: r, text,
        limit: PHRASE_WORD_LIMIT[r],
      }));

      const fix = exampleFix(0);
      each(story?.fail, (r, text, alt) => add({
        ...base, id: `${w}/${def.id}/fail/a${alt + 1}/L${r}`, kind: 'fail', row: `After a failed run${alt ? ` ${alt + 1}` : ''}`,
        level: r, text, limit: FAIL_WORD_LIMIT[r], example: fix ? fillParts(cat, text, fix, r) : undefined,
      }));

      each(success?.named, (r, text, alt) => r === 1 && w === 'faery' ? undefined : add({
        ...base, id: `${w}/${def.id}/named/a${alt + 1}/L${r}`, kind: 'success-named', row: `Win reason (names the parts) ${alt + 1}`,
        level: r, text, limit: PHRASE_WORD_LIMIT[r], example: fix ? namedReason(cat, fix, text, r) : undefined,
        note: 'Sentence ending: the part names go in front.',
      }));
      each(success?.quality, (r, text, alt) => add({
        ...base, id: `${w}/${def.id}/quality/a${alt + 1}/L${r}`, kind: 'success-quality', row: `Win reason (how it passed) ${alt + 1}`,
        level: r, text, limit: PHRASE_WORD_LIMIT[r],
      }));
    }

    // Stages with two or more requirements use the scenario title.
    if (scenario.facets.length >= 2) {
      const sp = ix.scenarioPhrases.get(scenario.id);
      const base = { workshop: w, section: `Scene titles`, sectionId: `${w}/scenes` };
      for (const r of READING_LEVELS) {
        const t = (r === 1 ? sp?.starterTitle?.[0] : undefined) ?? sp?.title[0];
        if (t) add({ ...base, id: `${w}/scene/${scenario.id}/L${r}`, kind: 'scenario-title', row: scenario.label, level: r, text: t,
          note: 'Shown when one stage has two or more problems.' });
      }
    }
  }

  // Practice cards.
  const pBase = { workshop: w, section: 'Practice cards', sectionId: `${w}/practice` };
  for (const a of cat.aspects) {
    for (const r of READING_LEVELS) {
      const t = (r === 1 ? STARTER_PRACTICE_TITLES[w][a.id] : undefined) ?? PRACTICE_TITLES[w][a.id];
      if (t) add({ ...pBase, id: `${w}/practice/title/${a.id}/L${r}`, kind: 'practice-title', row: `${a.label} · Card title`, level: r, text: t });
    }
    for (const v of ix.byAspect.get(a.id) ?? []) {
      each(cat.practiceStories?.[v.id], (r, text) => {
        // Race and Dino share one New Reader instruction per station. Faery has one per item.
        const first = v.id === ix.byAspect.get(a.id)?.[0]?.id;
        if (r === 1 && !first && w !== 'faery') return;
        const filled = text.replace('{part}', cat.partPhrases?.[v.id] ?? v.name);
        add({ ...pBase, id: r === 1 && first ? `${w}/practice/instruction/${a.id}/L1` : `${w}/practice/story/${v.id}/L${r}`,
          kind: 'practice-story', row: r === 1 && w !== 'faery' ? `${a.label} · Instruction (all parts)` : `${a.label} · ${v.name}`, level: r, text,
          limit: STORY_WORD_LIMIT[r], example: text.includes('{part}') ? filled : undefined });
      });
    }
  }
  each(cat.practiceFail, (r, text, alt) => add({ ...pBase, id: `${w}/practice/fail/a${alt + 1}/L${r}`, kind: 'practice-fail',
    row: 'After a failed run', level: r, text, limit: FAIL_WORD_LIMIT[r] }));

  each(cat.cleverWinPhrases, (r, text, alt) => add({ workshop: w, section: 'Clever win', sectionId: `${w}/clever`,
    id: `${w}/clever/a${alt + 1}/L${r}`, kind: 'clever', row: `Clever win ${alt + 1}`, level: r, text,
    note: 'Shown after a win that used a different fix than the card names.' }));
}

for (const story of BIRTHDAY_STORIES) {
  const prefix = `faery/birthday/${story.id}`;
  const base = { workshop: 'faery', section: `Birthday · ${STARTER_BIRTHDAY_STORIES[story.id].title}`, sectionId: prefix };
  for (const level of READING_LEVELS) {
    const starter = level === 1 ? STARTER_BIRTHDAY_STORIES[story.id] : undefined;
    const addBirthday = (key: string, row: string, kind: Line['kind'], text: string, limit?: number) =>
      add({ ...base, id: `${prefix}/${key}/L${level}`, level, row, kind, text, limit });
    addBirthday('title', 'Story title', 'birthday-title', starter?.title ?? story.title);
    addBirthday('intro', 'Story setup', 'birthday-story', starter?.intro ?? story.intro, starter ? STORY_WORD_LIMIT[1] : undefined);
    for (const [i, stage] of story.stages.entries()) {
      const short = starter?.stages[stage.id];
      const row = `Step ${i + 1}`;
      addBirthday(`${stage.id}/goal`, `${row} · Goal`, 'birthday-goal', short?.title ?? stage.title);
      addBirthday(`${stage.id}/win`, `${row} · Win`, 'birthday-result', short?.success ?? stage.success, starter ? STORY_WORD_LIMIT[1] : undefined);
      addBirthday(`${stage.id}/retry`, `${row} · Retry`, 'birthday-retry', short?.retry ?? stage.text, starter ? STORY_WORD_LIMIT[1] : undefined);
    }
    addBirthday('ending', 'Ending', 'birthday-story', starter?.ending ?? story.ending, starter ? STORY_WORD_LIMIT[1] : undefined);
    addBirthday('reward/home', 'Home reward', 'birthday-result', story.reward.backgroundName);
    addBirthday('reward/look', 'Look reward', 'birthday-result', story.reward.appearanceName);
  }
}

const birthdayUi = { workshop: 'faery', section: 'Birthday · Menus and messages', sectionId: 'faery/birthday/ui', kind: 'birthday-ui' } as const;
for (const [row, text] of Object.entries(STARTER_BIRTHDAY_UI)) {
  add({ ...birthdayUi, id: `faery/birthday/ui/${row}/L1`, row, text, level: 1 });
}
for (const [reason, wording] of Object.entries(BIRTHDAY_WAIT_TEXT)) {
  for (const level of READING_LEVELS) {
    add({ ...birthdayUi, id: `faery/birthday/ui/wait/${reason}/L${level}`, row: `Wait · ${reason}`, text: wording[level], level,
      example: level === 1 && reason === 'soon' ? wording[level].replace('{count}', '2 more tests') : undefined });
  }
}

// Fixed level-1 lines and fallbacks (shared by both workshops).
const fixed: Array<[string, string, string]> = [
  ['hint', STARTER_HINT[0], 'Level-1 hint when a hint would name a hidden station'],
  ['hint2', STARTER_HINT[1], 'Level-1 hint, other form'],
  ['part', STARTER_PART, 'Level-1 part instruction fallback'],
  ['shortfix', STARTER_SHORT_FIX, 'Level-1 fail line when the long one is too long'],
  ['fail', STARTER_FAIL, 'Level-1 fail line fallback'],
  ...Object.entries(STARTER_RESULTS).map(([k, t]): [string, string, string] => [`results.${k}`, t, `Level-1 results screen: ${k}`]),
];
for (const [key, text, row] of fixed) add({ workshop: 'shared', section: 'Fixed level-1 lines', sectionId: 'shared/fixed',
  id: `shared/fixed/${key}/L1`, kind: 'fixed', row, level: 1, text });

// Several clever-win banks may be the same shared bank: keep both (ids differ by workshop) so each reads in context.
const ids = new Set<string>();
for (const l of lines) { if (ids.has(l.id)) throw new Error(`duplicate id ${l.id}`); ids.add(l.id); }

const out = resolve(process.argv[2] ?? 'docs/content-review/content.json');
mkdirSync(dirname(out), { recursive: true });
const workshops = Object.fromEntries(Object.values(CATALOGS).map((c) => [c.id, c.title]));
writeFileSync(out, JSON.stringify({
  generated: new Date().toISOString(), levels: READING_LABEL, workshops: { ...workshops, shared: 'Both workshops' }, lines,
}, null, 0) + '\n');
console.log(`${lines.length} lines → ${out}`);
