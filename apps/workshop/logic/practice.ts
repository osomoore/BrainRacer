import { WS_RULES } from '../config';
import { Rng } from '../core/rng';
import type { ReadingLevel, Challenge, ChallengeId, Model, Requirement, Variant, VariantId, WorkshopCatalog, WorkshopId } from '../core/types';
import { PRACTICE_TITLES, STARTER_PRACTICE_TITLES } from '../content/practiceTitles';
import { challengeKey } from './generator';
import { partTag } from './stats';
import { STARTER_HINT } from './wording';
import { practiceStory } from './failHints';

/** Name the parts in the same order as their requirements on the card. */
export function practiceTitle(workshop: WorkshopId, parts: readonly Pick<Variant, 'aspect'>[], reading?: ReadingLevel): string {
  return parts.map(({ aspect }) => (reading === 'starter' ? STARTER_PRACTICE_TITLES[workshop][aspect] : undefined) ?? PRACTICE_TITLES[workshop][aspect] ?? 'Practice').join(' & ');
}

/** Each part must belong to a different aspect so the requested build can exist. */
export function makePracticeChallenge(
  cat: WorkshopCatalog, id: ChallengeId, seed: number, tier: number, variants: readonly Variant[],
): Challenge {
  const intro = '';
  const requirements = variants.map((part, i): Requirement => {
    const aspect = cat.aspects.find((a) => a.id === part.aspect);
    const hint = 'Visit the ' + (aspect?.label ?? part.aspect) + ' station.';
    return {
      id: 's0r' + i, facet: 'practice.' + part.aspect, level: 1,
      checks: [{ kind: 'tag', tag: partTag(part.id) }],
      text: {
        starter: practiceStory(cat, part.id, 'starter'),
        easy: practiceStory(cat, part.id, 'easy'),
        medium: practiceStory(cat, part.id, 'medium'),
        hard: practiceStory(cat, part.id, 'hard'),
      },
      hint: { aspect: part.aspect, text: { starter: STARTER_HINT[1].replace('{aspect}', aspect?.label ?? part.aspect), easy: hint, medium: hint, hard: hint } },
    };
  });
  return {
    id, workshop: cat.id, title: practiceTitle(cat.id, variants),
    starterTitle: practiceTitle(cat.id, variants, 'starter'),
    intro: { starter: intro, easy: intro, medium: intro, hard: intro },
    stages: [{ scenario: 'practice', view: 'side', params: {}, requirements }],
    tier, source: 'generated', seed, genVersion: WS_RULES.genVersion,
  };
}

/** Owned-part practice keeps the board playable when the authored catalog is out of ready cards. */
export function practiceChallenge(
  cat: WorkshopCatalog, id: ChallengeId, seed: number, tier: number, owned: ReadonlySet<VariantId>,
  current: Model, lastWin: Model | null, usedKeys: ReadonlySet<string>,
  allowCurrent = false, visible?: ReadonlySet<string>,
): Challenge | null {
  const rng = new Rng(seed);
  const parts = rng.shuffle(cat.variants.filter((part) => owned.has(part.id) && (!visible || visible.has(part.aspect))
    && (allowCurrent || cat.variants.some((other) => other.aspect === part.aspect && other.id !== part.id && owned.has(other.id)))));

  const pairs = parts.flatMap((part, i) => parts.slice(i + 1)
    .filter((other) => other.aspect !== part.aspect).map((other) => [part, other]));
  const candidates = [...parts.map((part) => [part]), ...pairs];
  let relaxed: Challenge | null = null;
  for (const variants of candidates) {
    const changes = (model: Model): number => variants.filter((part) => model[part.aspect] !== part.id).length;
    if (!allowCurrent && (!changes(current) || (lastWin && !changes(lastWin)))) continue;
    const challenge = makePracticeChallenge(cat, id, seed, tier, variants);
    if (usedKeys.has(challengeKey(challenge))) continue;
    if (!lastWin || changes(lastWin) >= WS_RULES.minChangedAspects) return challenge;
    relaxed ??= challenge;
  }
  return relaxed;
}

/** Repeat a practice build if needed, preferring a visible part the player can swap in. */
export function repeatReadyPractice(
  cat: WorkshopCatalog, id: ChallengeId, seed: number, tier: number, owned: ReadonlySet<VariantId>,
  current: Model, visible: ReadonlySet<string>, activeKeys: ReadonlySet<string>,
): Challenge {
  const parts = new Rng(seed).shuffle(cat.variants.filter((part) => owned.has(part.id) && visible.has(part.aspect)));
  const changed = parts.filter((part) => current[part.aspect] !== part.id);
  const candidates = changed.length ? changed : parts;
  const make = (variants: Variant[]) => makePracticeChallenge(cat, id, seed, tier, variants);
  for (const part of candidates) {
    const challenge = make([part]);
    if (!activeKeys.has(challengeKey(challenge))) return challenge;
  }
  for (const part of candidates) {
    for (const other of parts) {
      if (part.aspect === other.aspect) continue;
      const challenge = make([part, other]);
      if (!activeKeys.has(challengeKey(challenge))) return challenge;
    }
  }
  // Availability guarantees one part per aspect, even in a fully locked shop.
  return make([candidates[0]]);
}
