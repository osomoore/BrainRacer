/**
 * Deterministic shopper simulation for the station welcome progression.
 * Run with: npx tsx scripts/wsSimWelcome.ts
 */
import { CATALOGS } from '../apps/workshop/content';
import type { ReadingLevel, WorkshopCatalog, WorkshopId, WorkshopProgress } from '../apps/workshop/core/types';
import { affordability } from '../apps/workshop/logic/affordability';
import { aspectOrder } from '../apps/workshop/logic/aspects';
import { newProgress, purchase, recordWin, refreshBoard, setPart } from '../apps/workshop/logic/board';
import { flatChecks } from '../apps/workshop/logic/util';
import { available } from '../apps/workshop/logic/available';
import { shopOffers } from '../apps/workshop/logic/shop';
import { solve } from '../apps/workshop/logic/solver';
import { evaluate } from '../apps/workshop/logic/evaluate';

const LEVELS: readonly ReadingLevel[] = [1, 2, 3];
const SEEDS = 20;
const WINS = 60;

type Bucket = '0' | '1' | '2' | '3+';
interface StationStats {
  openings: number;
  real: number;
  fallback: number;
  changes: Record<Bucket, number>;
  freeOffers: Map<string, number>;
  preFreePasses: number;
}

function stats(): StationStats {
  return { openings: 0, real: 0, fallback: 0, changes: { '0': 0, '1': 0, '2': 0, '3+': 0 }, freeOffers: new Map(), preFreePasses: 0 };
}

function readyCard(cat: WorkshopCatalog, p: WorkshopProgress) {
  const budget = affordability(cat, p);
  for (const id of p.active) {
    const solution = solve(cat, flatChecks(p.challenges[id]), budget.owned, { ref: p.model });
    if (solution) return { id, build: solution.build };
  }
  throw new Error(`${cat.id} has no ready challenge at win ${p.firstWins}`);
}

function runShop(cat: WorkshopCatalog, level: ReadingLevel, seed: number, totals: Map<string, StationStats>): void {
  let p = refreshBoard(cat, { ...newProgress(cat, seed, level), genSeq: seed });
  for (let win = 1; win <= WINS; win++) {
    const next = readyCard(cat, p);
    for (const [aspect, variant] of Object.entries(next.build)) {
      if (p.model[aspect] !== variant) p = setPart(cat, p, aspect, variant);
    }
    const outcome = recordWin(cat, p, next.id, next.build, win);
    if (!outcome.firstWin) throw new Error(`${cat.id} rejected ready card ${next.id} at win ${win}`);
    p = outcome.progress;

    const opened = outcome.openedStation;
    if (opened) {
      const key = `${cat.id}/${opened.aspect}`;
      const report = totals.get(key) ?? stats();
      totals.set(key, report);
      report.openings++;
      const offerList = shopOffers(cat, p, opened.aspect);
      const offerIndex = offerList.findIndex(offer => offer.variant === opened.freePart);
      const offerLabel = `${offerIndex === 0 ? 'first' : offerIndex === 1 ? 'second' : 'missing'}:${opened.freePart}`;
      report.freeOffers.set(offerLabel, (report.freeOffers.get(offerLabel) ?? 0) + 1);
      const welcomeId = outcome.newChallenges[0];
      const welcome = welcomeId && p.challenges[welcomeId];
      if (!welcome) throw new Error(`${key} did not add a welcome challenge at win ${win}`);
      const checks = flatChecks(welcome);
      const owned = available(cat, p);
      const unchangedPass = evaluate(cat, p.model, welcome).passed;
      // Exclude F explicitly even if an implementation exposes the free offer through `available`.
      const withoutFree = new Set(owned);
      withoutFree.delete(opened.freePart);
      const ownedWithoutFreePass = !!solve(cat, checks, withoutFree, { ref: p.model });
      if (unchangedPass || ownedWithoutFreePass) report.preFreePasses++;
      const withFree = new Set(owned);
      withFree.add(opened.freePart);
      const solution = solve(cat, checks, withFree, { ref: p.model });
      if (!solution) throw new Error(`${key} welcome ${welcomeId} cannot be solved with free part ${opened.freePart}`);
      const isFallback = welcome.stages.some(stage => stage.scenario === 'practice');
      if (isFallback) report.fallback++; else report.real++;
      const extraChanges = Math.max(0, solution.cost - Number(solution.build[opened.aspect] !== p.model[opened.aspect]));
      const bucket: Bucket = extraChanges >= 3 ? '3+' : String(extraChanges) as Bucket;
      report.changes[bucket]++;
    }

    // Same shopper loop as board.test.ts: buy the cheapest currently affordable offer.
    const cheapest = cat.aspects.flatMap(({ id: aspect }) => shopOffers(cat, p, aspect)
      .map(offer => ({ ...offer, aspect })))
      .filter(offer => offer.affordable)
      .sort((a, b) => a.price - b.price)[0];
    if (cheapest) {
      const bought = purchase(cat, p, cheapest.aspect, cheapest.variant);
      if (bought.status !== 'bought') throw new Error(`${cat.id} could not buy affordable ${cheapest.variant}`);
      p = bought.progress;
    }
  }
}

function main(): void {
  const totals = new Map<string, StationStats>();
  for (const id of ['race', 'dino'] as const satisfies readonly WorkshopId[]) {
    const cat = CATALOGS[id];
    for (const level of LEVELS) {
      console.error(`Simulating ${id}, reading level ${level}...`);
      for (let seed = 1; seed <= SEEDS; seed++) runShop(cat, level, seed, totals);
    }
  }

  console.log(`Station welcome simulation: ${SEEDS} seeds × ${WINS} wins × ${LEVELS.length} reading levels per shop (${SEEDS * WINS * LEVELS.length} wins per shop)`);
  console.log('Shop / station | openings | welcome real / fallback | extra changes 0 / 1 / 2 / 3+ | free offer(s) | pass before free equipped');
  for (const id of ['race', 'dino'] as const satisfies readonly WorkshopId[]) {
    for (const aspect of aspectOrder(CATALOGS[id])) {
      const value = totals.get(`${id}/${aspect}`);
      if (!value) continue;
      const offers = [...value.freeOffers].sort(([a], [b]) => a.localeCompare(b))
        .map(([part, count]) => `${part} (${count})`).join(', ');
      console.log(`${id} / ${aspect} | ${value.openings} | ${value.real} / ${value.fallback} | ${value.changes['0']} / ${value.changes['1']} / ${value.changes['2']} / ${value.changes['3+']} | ${offers} | ${value.preFreePasses}`);
    }
  }
}

main();
