/** Level 1 text is for children who are just learning to read: no stat jargon (part names are exempt). */
import { describe, expect, it } from 'vitest';
import { CATALOGS } from './index';
import { WORKSHOP_IDS } from '../core/types';
import type { LeveledPhrases, WorkshopCatalog } from '../core/types';
import { PRACTICE_FAIL } from './stories';

export const BANNED_STARTER_WORDS: readonly string[] = [
  'clearance', 'toughness', 'handling', 'traction', 'efficiency', 'stealth', 'range', 'load',
  'durability', 'aerodynamic', 'acceleration', 'camouflage', 'insulation', 'stamina',
];

const starterOf = (p: LeveledPhrases | undefined): readonly string[] => p?.[1] ?? [];

/** Every level-1 sentence a child can see for a catalog. */
export function starterStrings(cat: WorkshopCatalog): string[] {
  const out: string[] = [];
  for (const fp of cat.facetPhrases) {
    out.push(...(fp.title ?? []), ...fp.hint[1]);
    for (const lv of fp.requirement) out.push(...lv[1]);
  }
  for (const sp of cat.scenarioPhrases) out.push(...sp.title, ...sp.intro[1]);
  for (const s of Object.values(cat.stories ?? {})) {
    for (const row of s.story) out.push(...starterOf(row));
    out.push(...starterOf(s.fail));
  }
  for (const p of Object.values(cat.practiceStories ?? {})) out.push(...starterOf(p));
  out.push(...starterOf(cat.practiceFail), ...starterOf(PRACTICE_FAIL), ...starterOf(cat.cleverWinPhrases));
  for (const sp of Object.values(cat.successPhrases ?? {})) {
    out.push(...starterOf(sp.named), ...starterOf(sp.quality));
    for (const q of Object.values(sp.qualityByLevel ?? {})) out.push(...starterOf(q));
  }
  return out;
}

describe.each(WORKSHOP_IDS)('Level-1 wording: %s', (id) => {
  const cat = CATALOGS[id];
  it('uses no stat jargon outside part names', () => {
    const partNames = cat.variants.map((v) => v.name).sort((a, b) => b.length - a.length);
    const bad: string[] = [];
    for (const text of starterStrings(cat)) {
      let rest = text.toLowerCase();
      for (const name of partNames) rest = rest.split(name.toLowerCase()).join(' ');
      const words: string[] = rest.match(/[a-z]+/g) ?? [];
      for (const w of BANNED_STARTER_WORDS) if (words.includes(w)) bad.push(`${w}: ${text}`);
    }
    expect(bad).toEqual([]);
  });
});
