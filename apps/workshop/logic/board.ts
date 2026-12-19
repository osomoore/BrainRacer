/** Board and progression: refill, wins, fails, hints, regenerate, overrides. All functions return new objects. */
import { createBirthdayState, recordOrdinaryWin, reevaluateBirthday } from './birthday';
import { challengeRulesVersion, FAERY_RESET_VERSION, WS_BUDDIES_ENABLED, WS_PRICES, WS_RULES, WS_START_ASPECTS } from '../config';
import type { PurchaseOutcome, WinOutcome } from '../core/engineApi';
import type {
  AspectId, Challenge, ChallengeId, FacetDef, FailNote, Model, ReadingLevel, RunResult, VariantId, VariantOverride, WorkshopCatalog, WorkshopProgress,
} from '../core/types';
import { initialAspects, isHiddenAspect, partsVisible, unlockAspectForWin, visibleAspectIds } from './aspects';
import { available, availableFor, sanitizeModel } from './available';
import { affordability, BOARD_CATEGORIES, boardCategory, type BoardCategory } from './affordability';
import { challengeKey, generateChallenge } from './generator';
import { index } from './catalogIndex';
import { catalogFixes } from './text';
import { namedVariants } from './namedFixes';
import { computeModel, defaultModel, allPass } from './stats';
import { currencyStarters } from './starters';
import { shopOffers } from './shop';
import { makeFunRunChallenge, makePracticeChallenge, practiceChallenge, repeatReadyPractice } from './practice';
import { isPlainDefault } from './plainDefaults';
import { flatChecks, hashSeed } from './util';
import { advanceBuddies, normalizeBuddies, startingBuddy } from './buddies';
import { createFaeryRooms, recordRoomWin, type FaeryRoomSceneId } from './roomScenes';
import type { BuddyKind } from '../../../shared/buddies/catalog';
import { readingText, STARTER_HINT } from './wording';
import { evaluate } from './evaluate';
import { solve } from './solver';
import type { Check, StarterSpec } from '../core/types';

export interface StationWelcome { aspect: AspectId; freePart: VariantId }
export type StationWelcomeOutcome = WinOutcome & { openedStation?: StationWelcome };

/** A fresh workshop; `buddySeed` (the profile's seed) picks the starting buddy. */
export function newProgress(cat: WorkshopCatalog, buddySeed?: number, reading?: ReadingLevel): WorkshopProgress {
  return {
    ...initialAspects(cat, reading),
    ...(reading === undefined ? {} : { reading }),
    // Stamped on creation so a profile made now is never mistaken for a pre-reset one and wiped on its next load.
    ...(cat.id === 'faery' ? { resetVersion: FAERY_RESET_VERSION, faeryRooms: createFaeryRooms() } : {}),
    model: defaultModel(cat), wallet: WS_RULES.startWallet, bought: [], overrides: {}, challenges: {}, active: [], completed: {}, fails: {}, failHints: {},
    lastWin: null, nextStarter: 0, firstWins: 0, genSeq: 1, rulesVersion: challengeRulesVersion(cat.id),
    buddies: normalizeBuddies(undefined, buddySeed === undefined ? undefined : startingBuddy(buddySeed)), freeParts: {},
  };
}

export function copyProgress(p: WorkshopProgress): WorkshopProgress {
  return {
    ...p,
    startingAspects: [...p.startingAspects],
    pendingAspects: [...p.pendingAspects],
    freeParts: { ...p.freeParts },
    model: { ...p.model },
    buddies: { ...p.buddies, unlocked: [...p.buddies.unlocked] },
    ...(p.faeryRooms ? { faeryRooms: { ...p.faeryRooms, unlocked: [...p.faeryRooms.unlocked] } } : {}),
    bought: [...p.bought],
    overrides: { ...p.overrides },
    challenges: { ...p.challenges },
    active: [...p.active],
    completed: { ...p.completed },
    fails: { ...p.fails },
    ...(p.failHints ? { failHints: { ...p.failHints } } : {}),
    lastWin: p.lastWin ? { ...p.lastWin } : null,
  };
}

export function tierOf(firstWins: number): number {
  return Math.min(WS_RULES.maxTier, Math.floor(firstWins / WS_RULES.winsPerTier));
}

/** Most recently bought variant that is still available. */
export function newestVariant(p: WorkshopProgress, avail: ReadonlySet<VariantId>): VariantId | null {
  for (let i = p.bought.length - 1; i >= 0; i--) if (avail.has(p.bought[i])) return p.bought[i];
  return null;
}

type BoardBudget = ReturnType<typeof affordability>;

/**
 * New Reader cards stay short. Keyed on the profile's CURRENT reading level, which `normalizeProgress`
 * refreshes on every load; `startingAspects.length` is only the fallback for progress with no level recorded
 * (the admin sandbox), because it is fixed at creation and so missed profiles moved to New Reader later.
 */
function maxStages(p: WorkshopProgress): number | undefined {
  const starter = p.reading === undefined ? p.startingAspects.length <= WS_START_ASPECTS[1] : p.reading === 1;
  return starter ? WS_RULES.starterMaxStages : undefined;
}

function categoryOf(challenge: Challenge, budget: BoardBudget, wallet: number): BoardCategory {
  return boardCategory(budget.solve(flatChecks(challenge))?.cost ?? Infinity, wallet);
}

/** Assign missing colors before sorting so legacy cards keep their saved slot's color. */
export function sortBoard(p: WorkshopProgress, budget: BoardBudget): void {
  const usedColors = new Set(p.active.map((id) => p.challenges[id].boardColor));
  p.active.forEach((id, slot) => {
    const challenge = p.challenges[id];
    if (challenge.boardColor !== undefined) return;
    let color = slot % WS_RULES.boardSize;
    for (let i = 1; i < WS_RULES.boardSize && usedColors.has(color); i++) color = (color + 1) % WS_RULES.boardSize;
    usedColors.add(color);
    p.challenges[id] = { ...challenge, boardColor: color };
  });
  const categories = p.active.map((id) => ({
    id, rank: BOARD_CATEGORIES.indexOf(categoryOf(p.challenges[id], budget, p.wallet)),
  }));
  p.active = categories.sort((a, b) => a.rank - b.rank).map(({ id }) => id);
}

function nextGeneratedId(cat: WorkshopCatalog, p: WorkshopProgress): ChallengeId {
  while (p.challenges[`${cat.id}-g${p.genSeq}`]) p.genSeq++;
  return `${cat.id}-g${p.genSeq}`;
}

function readyFallback(cat: WorkshopCatalog, p: WorkshopProgress, budget: BoardBudget, id: ChallengeId): Challenge {
  return repeatReadyPractice(cat, id, hashSeed(id), tierOf(p.firstWins), budget.owned, p.model,
    new Set(visibleAspectIds(cat, p)), new Set(p.active.map((active) => challengeKey(p.challenges[active]))));
}

function welcomeCandidate(cat: WorkshopCatalog, p: WorkshopProgress, aspect: AspectId, part: VariantId,
  usedKeys: ReadonlySet<string>): { challenge: Challenge; changes: number; hintMatch: boolean; generatorRank?: number } | null {
  const variants = index(cat).variantById;
  const shown = new Set(visibleAspectIds(cat, p));
  const forced = { ...p.model, [aspect]: part };
  const passPool = new Set([...available(cat, p), part]);
  // Loose rule (decided 2026-11-30): the player's own parts cannot win it without the free part.
  const withoutFree = new Set([...available(cat, p)].filter(id => id !== part));
  const fixesShown = (fixes: readonly (readonly VariantId[])[] | undefined) =>
    !fixes?.length || fixes.some(fix => fix.every(id => shown.has(variants.get(id)?.aspect ?? '')));
  const visibilityOk = (challenge: Challenge) => challenge.stages.every(stage => stage.requirements.every(req =>
    shown.has(req.hint.aspect) && fixesShown(req.namedFixes)));
  const suitable = (challenge: Challenge, generatorRank?: number) => {
    const checks = flatChecks(challenge);
    if (!visibilityOk(challenge) || p.challenges[challenge.id] || usedKeys.has(challengeKey(challenge))) return null;
    const solution = solve(cat, checks, passPool, { ref: forced });
    if (!solution || solve(cat, checks, withoutFree, { stopAtFirst: true })) return null;
    return { challenge, changes: solution.cost, hintMatch: challenge.stages.some(s => s.requirements.some(r => r.hint.aspect === aspect)), generatorRank };
  };
  const starters = currencyStarters(cat);
  const authored = starters.map(({ challenge }) => challenge).filter(c => c.source === 'starter')
    .map(challenge => suitable(challenge)).filter((x): x is NonNullable<typeof x> => !!x)
    .sort((a, b) => a.changes - b.changes || Number(b.hintMatch) - Number(a.hintMatch));

  const withFree = passPool;
  const noFree = withoutFree;
  const id = `${cat.id}-g${p.genSeq}`;
  const opts = {
    tier: tierOf(p.firstWins), maxStages: maxStages(p), avail: withFree, current: p.model, lastWin: p.lastWin,
    minChanged: WS_RULES.minChangedAspects, newest: newestVariant(p, available(cat, p)), usedKeys,
    avoidScenarios: new Set(p.active.map(key => p.challenges[key].stages[0].scenario)),
    attempts: WS_RULES.genAttempts, strictCurrent: true,
    facetOk: (facet: FacetDef, level: number) => shown.has(facet.hintAspect) && fixesShown(catalogFixes(cat, facet, level)),
    accepts: (checks: readonly Check[]) => !!solve(cat, checks, withFree, { ref: forced })
      && !solve(cat, checks, noFree, { stopAtFirst: true }),
    rankCandidate: (spec: StarterSpec, checks: readonly Check[], normalRank: number) => {
      const solution = solve(cat, checks, withFree, { ref: forced });
      if (!solution) return -1;
      const hintsStation = spec.stages.some(stage => stage.facets.some(({ facet }) => index(cat).facetById.get(facet)?.facet.hintAspect === aspect));
      return -solution.cost * 1000 + Number(hintsStation) * 100 + normalRank;
    },
  };
  const normal = generateChallenge(cat, id, 'generated', hashSeed(`${id}:welcome:${part}`), opts);
  const candidate = normal && suitable(normal.challenge, normal.rank);
  const fallback = generateChallenge(cat, id, 'generated', hashSeed(`${id}:welcome:${part}:fallback`), { ...opts, fallback: true });
  const fallbackCandidate = fallback && suitable(fallback.challenge, fallback.rank);
  return [candidate, fallbackCandidate, authored[0]].filter((x): x is NonNullable<typeof x> => !!x)
    .sort((a, b) => a.changes - b.changes || Number(b.hintMatch) - Number(a.hintMatch)
      || (b.generatorRank ?? -1) - (a.generatorRank ?? -1))[0] ?? null;
}

interface SelectedWelcome { aspect: AspectId; freePart: VariantId; challenge?: Challenge }

function selectedWelcomePart(cat: WorkshopCatalog, p: WorkshopProgress, aspect: AspectId): SelectedWelcome | undefined {
  const offers = shopOffers(cat, p, aspect);
  const used = new Set(Object.values(p.challenges).map(challengeKey));
  for (const { variant } of offers) {
    const candidate = welcomeCandidate(cat, p, aspect, variant, used);
    if (candidate) return { aspect, freePart: variant, challenge: candidate.challenge };
  }
  return offers[0] ? { aspect, freePart: offers[0].variant } : undefined;
}

/** Keep all unfinished cards and fill vacancies in category order. */
export function refreshBoard(cat: WorkshopCatalog, p0: WorkshopProgress): WorkshopProgress {
  const p = copyProgress(p0);
  const budget = affordability(cat, p);
  p.active = [...new Set(p.active.filter((id) => p.challenges[id] && !p.completed[id]))];

  sortBoard(p, budget);
  if (p.active.length < WS_RULES.boardSize) {
    fillBoard(cat, p, budget);
    sortBoard(p, budget);
  }
  const retained = new Set(p.active);
  const inactive = Object.keys(p.challenges).filter((id) => !p.completed[id] && !retained.has(id));
  // Retain a bounded history of unfinished cards for deduplication.
  for (const id of inactive.slice(0, Math.max(0, inactive.length + p.active.length - WS_RULES.maxSavedChallenges))) {
    delete p.challenges[id];
    delete p.fails[id];
    if (p.failHints) delete p.failHints[id];
  }
  return p;
}

function fillBoard(cat: WorkshopCatalog, p: WorkshopProgress, budget: BoardBudget): void {
  const occupied = new Set(p.active.map((id) => categoryOf(p.challenges[id], budget, p.wallet)));
  const usedKeys = new Set(Object.values(p.challenges).map(challengeKey));
  const current = computeModel(cat, p.model);
  const last = p.lastWin && computeModel(cat, p.lastWin);
  const starters = currencyStarters(cat);
  const shown = new Set(visibleAspectIds(cat, p));
  const variants = index(cat).variantById;
  const variantAspect = (id: VariantId) => variants.get(id)?.aspect ?? '';
  const fixShown = (fixes: readonly (readonly VariantId[])[] | undefined) =>
    !fixes?.length || fixes.some((fix) => fix.every((id) => shown.has(variantAspect(id))));
  // Deal only requirements whose listed fixes include one made from shown stations, so the story,
  // fail lines and hints can always point at a part the kid can reach.
  const facetEligibility = new Map<FacetDef, Set<number>>();
  const facetOk = (facet: FacetDef, level: number) => {
    let levels = facetEligibility.get(facet);
    if (!levels) {
      levels = new Set(facet.levels.filter((value) => fixShown(catalogFixes(cat, facet, value))));
      facetEligibility.set(facet, levels);
    }
    return levels.has(level);
  };
  const namesShown = (c: Challenge) => c.stages.every(st => st.requirements.every(r => fixShown(r.namedFixes)));
  const visibleHints = (card: Challenge): Challenge => {
    if (card.stages.every(st => st.requirements.every(r => shown.has(r.hint.aspect)))) return card;
    return {
      ...card,
      stages: card.stages.map(st => ({
        ...st,
        requirements: st.requirements.map(r => {
          if (r.facet === 'practice.funRun') return r;
          if (shown.has(r.hint.aspect)) return r;
          const fix = r.namedFixes?.find(parts => parts.every(id => shown.has(variantAspect(id))));
          const station = cat.aspects.find(a => a.id === variantAspect(fix?.[0] ?? ''));
          const line = station ? STARTER_HINT[0].replace('{aspect}', station.label) : '';
          return { ...r, hint: { aspect: station?.id ?? '', text: { 1: line, 2: line, 3: line } } };
        }),
      })),
    };
  };
  // Give deferred starters the first chance to introduce their challenge before the generator can deal it.
  const generatedKeys = new Set(usedKeys);
  for (const { challenge, shopPart } of starters.slice(p.nextStarter)) {
    if (shopPart) generatedKeys.add(challengeKey(challenge));
  }
  const ownedAlternatives = cat.variants.some((part) => budget.owned.has(part.id)
    && shown.has(part.aspect) && p.model[part.aspect] !== part.id);
  const paidParts = [...budget.routes]
    .filter(([, route]) => route.cost > 0)
    .map(([id, route]) => ({ part: variants.get(id)!, cost: route.cost }))
    .filter(({ part }) => !isPlainDefault(cat, part.id))
    .sort((a, b) => b.cost - a.cost);
  const affordableParts = paidParts.filter(({ cost }) => cost <= p.wallet).reverse();
  const futureParts: typeof paidParts = [];
  const covered = new Set<string>();
  let bundleCost = 0;
  // A build uses one part per aspect. Take the priciest route at each station
  // until the bundle exceeds the wallet or every station has been considered.
  for (const item of paidParts) {
    if (covered.has(item.part.aspect)) continue;
    covered.add(item.part.aspect);
    futureParts.push(item);
    bundleCost += item.cost;
    if (bundleCost > p.wallet) break;
  }

  const nextStarter = () => {
    for (let i = p.nextStarter; i < starters.length; i++) {
      const { challenge, shopPart } = starters[i];
      const checks = flatChecks(challenge);
      if (p.challenges[challenge.id] || !namesShown(challenge) || usedKeys.has(challengeKey(challenge))) continue;
      const alreadyPasses = allPass(checks, current) || (last && allPass(checks, last));
      if (shopPart) {
        const partCost = budget.owned.has(shopPart) ? 0 : budget.routes.get(shopPart)?.cost;
        if (partCost === undefined) continue;
        if (partCost > p.wallet || alreadyPasses) return;
        const solution = budget.solve(checks);
        if (!solution) return;
        return { challenge, index: i, category: boardCategory(solution.cost, p.wallet) };
      }
      if (alreadyPasses) continue;
      if (budget.solve(checks)?.cost !== WS_PRICES.starting[0]) continue;
      return { challenge, index: i, category: 'affordable' as const };
    }
  };

  const draw = (category: BoardCategory): Challenge => {
    const id = nextGeneratedId(cat, p);
    const seed = hashSeed(id);
    const tier = tierOf(p.firstWins);
    const avoidScenarios = new Set(p.active.map((key) => p.challenges[key].stages[0].scenario));
    const opts = {
      tier, maxStages: maxStages(p), avail: category === 'ready' ? budget.owned : category === 'affordable' ? budget.pool : budget.futurePool,
      current: p.model, lastWin: p.lastWin, minChanged: WS_RULES.minChangedAspects,
      newest: newestVariant(p, budget.owned), usedKeys: generatedKeys, avoidScenarios,
      attempts: WS_RULES.genAttempts, strictCurrent: true, facetOk,
      accepts: (checks: Parameters<typeof budget.solve>[0]) => {
        const solution = category === 'future' ? budget.cheapest(checks) : budget.solve(checks);
        return solution !== null && boardCategory(solution.cost, p.wallet) === category;
      },
    };
    // The first owned build is the current build, so allow it when no other ready card exists.
    const onlyCurrent = category === 'ready' && !ownedAlternatives;
    let challenge = onlyCurrent ? undefined : (generateChallenge(cat, id, 'generated', seed, opts)
      ?? generateChallenge(cat, id, 'generated', seed, { ...opts, fallback: true }))?.challenge;
    if (!challenge && category === 'ready') {
      challenge = practiceChallenge(cat, id, seed, tier, budget.owned, p.model, p.lastWin, generatedKeys, onlyCurrent, shown)
        ?? readyFallback(cat, p, budget, id);
    }
    if (!challenge) {
      // Pin exact parts to guarantee this price band even if authored checks have a cheaper solution.
      const singleParts = category === 'affordable' ? affordableParts : paidParts.filter(({ cost }) => cost > p.wallet);
      const make = (parts: typeof futureParts) => makePracticeChallenge(cat, id, seed, tier, parts.map(({ part }) => part));
      for (const part of singleParts) {
        const practice = make([part]);
        if (generatedKeys.has(challengeKey(practice))) continue;
        challenge = practice;
        break;
      }
      challenge ??= make(category === 'affordable' ? affordableParts.slice(0, 1) : futureParts);
    }
    p.genSeq++;
    return challenge;
  };

  const paidCategories: BoardCategory[] = [];
  if (affordableParts.length) paidCategories.push('affordable');
  if (bundleCost > p.wallet) paidCategories.push('future');
  while (p.active.length < WS_RULES.boardSize) {
    const category = occupied.has('ready')
      ? paidCategories.find((kind) => !occupied.has(kind)) ?? paidCategories[0] ?? 'ready'
      : 'ready';
    const firstBoardCard = p.firstWins === 0 && p.active.length === 0 && Object.keys(p.challenges).length === 0;
    // A brand-new save starts with a Fun Run; after this first card normal ready-card rules apply.
    const starter = firstBoardCard ? undefined : nextStarter();
    let challenge: Challenge;
    if (firstBoardCard) {
      const id = nextGeneratedId(cat, p);
      p.genSeq++;
      challenge = makeFunRunChallenge(cat, id, hashSeed(id), tierOf(p.firstWins));
    } else challenge = starter?.category === category ? starter.challenge : draw(category);
    if (starter?.challenge === challenge) p.nextStarter = starter.index + 1;
    p.challenges[challenge.id] = visibleHints(challenge);
    p.active.push(challenge.id);
    occupied.add(category);
    const key = challengeKey(challenge);
    usedKeys.add(key);
    generatedKeys.add(key);
  }
}

export function purchase(cat: WorkshopCatalog, p: WorkshopProgress, aspect: string, variant: VariantId): PurchaseOutcome {
  const offer = shopOffers(cat, p, aspect).find((item) => item.variant === variant);
  if (!offer) return { progress: p, status: 'unavailable', price: 0 };
  const { price } = offer;
  if (!offer.affordable) return { progress: p, status: 'unaffordable', price };
  const progress = copyProgress(p);
  progress.bought.push(variant);
  progress.wallet -= price;
  if (progress.freeParts[aspect] === variant) delete progress.freeParts[aspect];
  sortBoard(progress, affordability(cat, progress));
  if (cat.id === 'faery' && progress.birthday) {
    progress.birthday = reevaluateBirthday(progress.birthday, cat, available(cat, progress), new Date(), visibleAspectIds(cat, progress), progress.startingAspects);
  }
  return { progress, status: 'bought', price };
}

/** Count a failed attempt; `notes` (direct hints from logic/failHints) replace the remembered ones when given. */
export function recordFail(p: WorkshopProgress, challengeId: ChallengeId, notes: readonly FailNote[] = []): WorkshopProgress {
  const q = copyProgress(p);
  q.fails[challengeId] = (q.fails[challengeId] ?? 0) + 1;
  if (notes.length) q.failHints = { ...q.failHints, [challengeId]: notes.map((n) => ({ req: n.req, parts: [...n.parts] })) };
  return q;
}

export function recordWin(cat: WorkshopCatalog, p: WorkshopProgress, challengeId: ChallengeId, model: Model, now: number): StationWelcomeOutcome {
  const challenge = p.challenges[challengeId];
  const sanitized = sanitizeModel(cat, p, model);
  const validBuild = cat.aspects.every((aspect) => model[aspect.id] === sanitized[aspect.id]);
  const result = challenge && validBuild && evaluate(cat, model, challenge);
  if (!p.active.includes(challengeId) || p.completed[challengeId] || !result || !result.passed) {
    return { progress: p, firstWin: false, payout: 0, newChallenges: [] };
  }
  const q = copyProgress(p);
  const payout = challenge.stages.reduce((sum, stage) => sum + stage.requirements.length, 0) * WS_RULES.payoutPerRequirement;
  q.wallet += payout;
  q.firstWins++;
  q.completed[challengeId] = { build: { ...model }, wonAt: now, payout };
  q.lastWin = { ...model };
  q.model = { ...model };
  // Faery Tale has its own companion aspect (friend); its wins neither advance buddy progress nor award one.
  const { buddies, unlockedBuddy } = WS_BUDDIES_ENABLED[cat.id]
    ? advanceBuddies(q.buddies, challenge.seed, q.firstWins)
    : { buddies: q.buddies, unlockedBuddy: undefined as BuddyKind | undefined };
  // Faery earns a room background on the same cadence instead of a buddy. Seeded from the challenge and the win
  // count so a child's sequence is reproducible across loads but differs between children.
  let unlockedRoom: FaeryRoomSceneId | undefined;
  if (cat.id === 'faery') {
    const earned = recordRoomWin(q.faeryRooms ?? createFaeryRooms(), challenge.seed + q.firstWins);
    q.faeryRooms = earned.rooms;
    unlockedRoom = earned.unlocked;
  }
  q.buddies = buddies;
  const openedAspect = unlockAspectForWin(cat, q);
  const selectedWelcome = openedAspect ? selectedWelcomePart(cat, { ...q, active: q.active.filter(id => id !== challengeId) }, openedAspect) : undefined;
  const openedPart = selectedWelcome?.freePart;
  if (openedAspect && openedPart) q.freeParts[openedAspect] = openedPart;
  if (openedAspect) q.pendingAspects = q.pendingAspects.filter(aspect => aspect !== openedAspect);
  if (selectedWelcome) {
    const free = index(cat).variantById.get(selectedWelcome.freePart);
    let welcome = selectedWelcome.challenge;
    if (!welcome && free) {
      const id = nextGeneratedId(cat, q);
      q.genSeq++;
      // The free part is a shop offer, never a plain default, so its own practice card is the fallback.
      welcome = makePracticeChallenge(cat, id, hashSeed(id), tierOf(q.firstWins), [free]);
    } else if (welcome?.source === 'generated') {
      q.genSeq++;
    }
    if (welcome) {
      welcome = { ...welcome, ...(challenge.boardColor === undefined ? {} : { boardColor: challenge.boardColor }) };
      q.challenges[welcome.id] = welcome;
      const slot = q.active.indexOf(challengeId);
      if (slot >= 0) q.active[slot] = welcome.id;
    }
  }
  delete q.fails[challengeId];
  if (q.failHints) delete q.failHints[challengeId];
  if (cat.id === 'faery') {
    const date = new Date(now);
    q.birthday = recordOrdinaryWin(q.birthday ?? createBirthdayState(date), cat, available(cat, q), date, visibleAspectIds(cat, q), q.startingAspects);
  }
  const progress = refreshBoard(cat, q);
  return { progress, firstWin: true, payout, newChallenges: progress.active.filter((id) => !p.active.includes(id)), unlockedBuddy, unlockedRoom,
    ...(openedAspect && openedPart ? { openedStation: { aspect: openedAspect, freePart: openedPart } } : {}) };
}

export function regenerate(cat: WorkshopCatalog, p: WorkshopProgress): WorkshopProgress {
  return refreshBoard(cat, { ...p, active: [], nextStarter: currencyStarters(cat).length });
}

export function setOverride(cat: WorkshopCatalog, p: WorkshopProgress, variant: VariantId, value: VariantOverride | 'auto'): WorkshopProgress {
  const q = copyProgress(p);
  if (value === 'auto') delete q.overrides[variant]; else q.overrides[variant] = value;
  q.model = sanitizeModel(cat, q, q.model);
  if (cat.id === 'faery' && q.birthday) q.birthday = reevaluateBirthday(q.birthday, cat, available(cat, q), new Date(), visibleAspectIds(cat, q), q.startingAspects);
  return refreshBoard(cat, q);
}

export function setPart(cat: WorkshopCatalog, p: WorkshopProgress, aspect: string, variant: VariantId): WorkshopProgress {
  const q = copyProgress(p);
  if (availableFor(cat, q, aspect).includes(variant)) q.model[aspect] = variant;
  return q;
}

/** Hint after enough failed attempts; points at the first failed requirement. */
export function hint(cat: WorkshopCatalog, p: WorkshopProgress, challenge: Challenge, result: RunResult, reading: ReadingLevel): string | null {
  if ((p.fails[challenge.id] ?? 0) < WS_RULES.hintAfterFails || result.passed) return null;
  const stage = result.stages[result.endStage];
  const failId = stage?.firstFail ?? result.requirements.find((r) => !r.passed)?.id;
  const req = challenge.stages.flatMap((s) => s.requirements).find((r) => r.id === failId);
  if (!req?.hint.aspect || isHiddenAspect(cat, p, req.hint.aspect)) return null;
  const line = readingText(req.hint.text, reading);
  const shown = new Set(visibleAspectIds(cat, p));
  const hidden = cat.aspects.filter(a => !shown.has(a.id));
  if (hidden.length && (!partsVisible(cat, p, [...namedVariants(cat, line)])
    || hidden.some(a => line.includes(a.label)))) {
    const label = cat.aspects.find(a => a.id === req.hint.aspect)?.label;
    return label ? STARTER_HINT[0].replace('{aspect}', label) : null;
  }
  return line;
}
