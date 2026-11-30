/** Deterministic shopper simulation for station welcomes and practice fallback coverage. */
import { CATALOGS } from '../apps/workshop/content';
import type { ReadingLevel, WorkshopCatalog, WorkshopId, WorkshopProgress } from '../apps/workshop/core/types';
import { affordability } from '../apps/workshop/logic/affordability';
import { aspectOrder } from '../apps/workshop/logic/aspects';
import { available } from '../apps/workshop/logic/available';
import { newProgress, purchase, recordWin, refreshBoard, setPart } from '../apps/workshop/logic/board';
import { isPlainDefault } from '../apps/workshop/logic/practice';
import { flatChecks } from '../apps/workshop/logic/util';
import { shopOffers } from '../apps/workshop/logic/shop';
import { solve } from '../apps/workshop/logic/solver';
import { evaluate } from '../apps/workshop/logic/evaluate';

const LEVELS: readonly ReadingLevel[] = [1, 2, 3];
const SEEDS = 20;
const WINS = 60;
type Bucket = '0' | '1' | '2' | '3+';
type PracticeKind = 'owned swap' | 'already equipped' | 'Fun Run' | 'part to buy';
interface Stats {
  openings: number; real: number; fallback: number; changes: Record<Bucket, number>;
  freeOffers: Map<string, number>; preFreePasses: number;
  dealt: Record<PracticeKind, number>; plainDefaultCards: number; postFirstFunRuns: number;
}
const kinds: PracticeKind[] = ['owned swap', 'already equipped', 'Fun Run', 'part to buy'];
function stats(): Stats {
  return { openings: 0, real: 0, fallback: 0, changes: { '0': 0, '1': 0, '2': 0, '3+': 0 }, freeOffers: new Map(), preFreePasses: 0,
    dealt: { 'owned swap': 0, 'already equipped': 0, 'Fun Run': 0, 'part to buy': 0 }, plainDefaultCards: 0, postFirstFunRuns: 0 };
}
function readyCard(cat: WorkshopCatalog, p: WorkshopProgress) {
  const budget = affordability(cat, p);
  for (const id of p.active) {
    const solution = solve(cat, flatChecks(p.challenges[id]), budget.owned, { ref: p.model });
    if (solution) return { id, build: solution.build };
  }
  throw new Error(`${cat.id} has no ready challenge at win ${p.firstWins}`);
}
function practiceParts(card: WorkshopProgress['challenges'][string]): string[] {
  return flatChecks(card).flatMap(check => check.kind === 'tag' && check.tag.startsWith('variant:')
    ? [check.tag.slice('variant:'.length)] : []);
}
function trackPractice(cat: WorkshopCatalog, p: WorkshopProgress, seen: Set<string>, report: Stats, firstId: string): void {
  for (const id of p.active) {
    if (seen.has(id)) continue;
    seen.add(id);
    const card = p.challenges[id];
    if (!card || !card.stages.some(stage => stage.scenario === 'practice')) continue;
    const parts = practiceParts(card);
    if (card.title === 'Fun Run') {
      if (parts.length !== 0) throw new Error(`${cat.id} Fun Run ${id} unexpectedly checks parts`);
      report.dealt['Fun Run']++;
      if (id !== firstId) report.postFirstFunRuns++;
      continue;
    }
    if (parts.length === 0) throw new Error(`${cat.id} empty practice ${id} is not titled Fun Run`);
    if (parts.some(part => isPlainDefault(cat, part))) report.plainDefaultCards++;
    const owned = available(cat, p);
    if (parts.some(part => !owned.has(part))) report.dealt['part to buy']++;
    else if (parts.every(part => p.model[cat.variants.find(v => v.id === part)!.aspect] === part)) report.dealt['already equipped']++;
    else report.dealt['owned swap']++;
  }
}
function runShop(cat: WorkshopCatalog, level: ReadingLevel, seed: number, totals: Map<string, Stats>, practiceTotals: Map<string, Stats>): void {
  let p = refreshBoard(cat, { ...newProgress(cat, seed, level), genSeq: seed });
  const runStats = stats();
  const seen = new Set<string>();
  const firstId = p.active[0];
  trackPractice(cat, p, seen, runStats, firstId);
  for (let win = 1; win <= WINS; win++) {
    const next = readyCard(cat, p);
    for (const [aspect, variant] of Object.entries(next.build)) {
      if (p.model[aspect] !== variant) p = setPart(cat, p, aspect, variant);
    }
    const outcome = recordWin(cat, p, next.id, next.build, win);
    if (!outcome.firstWin) throw new Error(`${cat.id} rejected ready card ${next.id} at win ${win}`);
    p = outcome.progress;
    trackPractice(cat, p, seen, runStats, firstId);
    const opened = outcome.openedStation;
    if (opened) {
      const key = `${cat.id}/${opened.aspect}`;
      const report = totals.get(key) ?? stats(); totals.set(key, report);
      report.openings++;
      const offerList = shopOffers(cat, p, opened.aspect);
      const offerIndex = offerList.findIndex(offer => offer.variant === opened.freePart);
      const offerLabel = `${offerIndex === 0 ? 'first' : offerIndex === 1 ? 'second' : 'missing'}:${opened.freePart}`;
      report.freeOffers.set(offerLabel, (report.freeOffers.get(offerLabel) ?? 0) + 1);
      const welcomeId = outcome.newChallenges[0];
      const welcome = welcomeId && p.challenges[welcomeId];
      if (!welcome) throw new Error(`${key} did not add a welcome challenge at win ${win}`);
      const checks = flatChecks(welcome), owned = available(cat, p);
      const isFallback = welcome.stages.some(stage => stage.scenario === 'practice');
      const unchangedPass = evaluate(cat, p.model, welcome).passed;
      const withoutFree = new Set(owned); withoutFree.delete(opened.freePart);
      const ownedWithoutFreePass = !!solve(cat, checks, withoutFree, { ref: p.model });
      if (unchangedPass || ownedWithoutFreePass) report.preFreePasses++;
      const withFree = new Set(owned); withFree.add(opened.freePart);
      const solution = solve(cat, checks, withFree, { ref: p.model });
      if (!solution) throw new Error(`${key} welcome ${welcomeId} cannot be solved with free part ${opened.freePart}`);
      if (isFallback) report.fallback++; else report.real++;
      const extra = Math.max(0, solution.cost - Number(solution.build[opened.aspect] !== p.model[opened.aspect]));
      const bucket: Bucket = extra >= 3 ? '3+' : String(extra) as Bucket;
      report.changes[bucket]++;
    }
    const cheapest = cat.aspects.flatMap(({ id: aspect }) => shopOffers(cat, p, aspect).map(offer => ({ ...offer, aspect })))
      .filter(offer => offer.affordable).sort((a, b) => a.price - b.price)[0];
    if (cheapest) {
      const bought = purchase(cat, p, cheapest.aspect, cheapest.variant);
      if (bought.status !== 'bought') throw new Error(`${cat.id} could not buy affordable ${cheapest.variant}`);
      p = bought.progress;
      trackPractice(cat, p, seen, runStats, firstId);
    }
  }
  const key = `${cat.id}/level-${level}`;
  const aggregate = practiceTotals.get(key) ?? stats(); practiceTotals.set(key, aggregate);
  for (const kind of kinds) aggregate.dealt[kind] += runStats.dealt[kind];
  aggregate.plainDefaultCards += runStats.plainDefaultCards;
  aggregate.postFirstFunRuns += runStats.postFirstFunRuns;
}
function main(): void {
  const totals = new Map<string, Stats>();
  const practiceTotals = new Map<string, Stats>();
  for (const id of ['race', 'dino'] as const satisfies readonly WorkshopId[]) {
    const cat = CATALOGS[id];
    for (const level of LEVELS) {
      console.error(`Simulating ${id}, reading level ${level}...`);
      for (let seed = 1; seed <= SEEDS; seed++) runShop(cat, level, seed, totals, practiceTotals);
    }
  }
  console.log(`Station welcome simulation: ${SEEDS} seeds × ${WINS} wins × ${LEVELS.length} reading levels per shop (${SEEDS * WINS * LEVELS.length} wins per shop)`);
  console.log('Shop / station | openings | welcome real / fallback | extra changes 0 / 1 / 2 / 3+ | free offer(s) | pass before free equipped');
  for (const id of ['race', 'dino'] as const satisfies readonly WorkshopId[]) {
    for (const aspect of aspectOrder(CATALOGS[id])) {
      const v = totals.get(`${id}/${aspect}`); if (!v) continue;
      const offers = [...v.freeOffers].sort(([a], [b]) => a.localeCompare(b)).map(([part, n]) => `${part} (${n})`).join(', ');
      console.log(`${id} / ${aspect} | ${v.openings} | ${v.real} / ${v.fallback} | ${v.changes['0']} / ${v.changes['1']} / ${v.changes['2']} / ${v.changes['3+']} | ${offers} | ${v.preFreePasses}`);
    }
  }
  console.log('Practice by shop/level: swap / already equipped / Fun Run / part to buy | plain-default cards | Fun Runs after first card');
  for (const id of ['race', 'dino'] as const) {
    const total = stats();
    for (const level of LEVELS) {
      const v = practiceTotals.get(`${id}/level-${level}`)!;
      console.log(`${id}/L${level} | ${kinds.map(k => v.dealt[k]).join('/') } | ${v.plainDefaultCards} | ${v.postFirstFunRuns}`);
      for (const kind of kinds) total.dealt[kind] += v.dealt[kind];
      total.plainDefaultCards += v.plainDefaultCards;
      total.postFirstFunRuns += v.postFirstFunRuns;
    }
    console.log(`${id}/total | ${kinds.map(k => total.dealt[k]).join('/') } | ${total.plainDefaultCards} | ${total.postFirstFunRuns}`);
  }
}
main();
