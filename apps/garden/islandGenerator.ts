/**
 * A TypeScript port of the standalone planner engine at
 * `tools/garden/island-planner/engine.js`. Ported as-is (same RNG, same attempt
 * loop, same water placement, same partitioning, same plot/plaza assignment) so
 * the app can generate islands itself, from the app's own question data instead
 * of the baked `tools/garden/island-planner/topics.js`. Keep this file
 * diffable against engine.js: helper names and shapes are kept recognisable.
 */
import type { GardenQuestion, Hex, PlannerLayout } from './world';
import { gardenEdition, gardenPlantTier, type GardenEdition, type GardenPlantTier } from './editions';

const ISLAND_PROTOCOL = 'jbq-garden-island-v1' as const;

/** FNV-style string hash seeding a mulberry32 step. Same algorithm as engine.js. */
export function makeRng(seed: string): () => number {
  let x = 2166136261;
  for (const c of String(seed)) x = Math.imul(x ^ c.codePointAt(0)!, 16777619);
  return () => {
    let n = (x += 0x6d2b79f5);
    n = Math.imul(n ^ (n >>> 15), n | 1);
    n ^= n + Math.imul(n ^ (n >>> 7), n | 61);
    return ((n ^ (n >>> 14)) >>> 0) / 4294967296;
  };
}

const ISLAND_OFFSETS: readonly number[] = [128, 127, -1, -128, -127, 1];
const hexId = (q: number, r: number) => (q + 64) * 128 + r + 64;
const hexAt = (id: number): Hex => ({ q: Math.floor(id / 128) - 64, r: (id % 128) - 64 });
const islandPoint = (id: number): [number, number] => {
  const { q, r } = hexAt(id);
  return [q + r / 2, (r * Math.sqrt(3)) / 2];
};
const islandNeighbors = (id: number) => ISLAND_OFFSETS.map(d => id + d);

export interface IslandTopicQuestion { id: number; points: 10 | 20 | 30; tier: GardenPlantTier }
export interface IslandTopic { id: string; questions: IslandTopicQuestion[] }

const sizeOf = (topic: IslandTopic) => topic.questions.length + 1;
const clampIsland = (raw: unknown, fallback: number, min: number, max: number) => {
  const n = Number(raw);
  return raw == null || !Number.isFinite(n) ? fallback : Math.min(max, Math.max(min, n));
};

function islandConnected(cells: Set<number>): boolean {
  if (!cells.size) return false;
  const first = cells.values().next().value as number;
  const queue = [first];
  const seen = new Set(queue);
  for (const id of queue) for (const d of ISLAND_OFFSETS) {
    const next = id + d;
    if (!cells.has(next) || seen.has(next)) continue;
    seen.add(next);
    queue.push(next);
  }
  return seen.size === cells.size;
}

function islandDepth(cells: Set<number>): Map<number, number> {
  const depths = new Map<number, number>();
  const queue: number[] = [];
  for (const id of cells) if (ISLAND_OFFSETS.some(d => !cells.has(id + d))) {
    depths.set(id, 0);
    queue.push(id);
  }
  for (const id of queue) for (const d of ISLAND_OFFSETS) {
    const next = id + d;
    if (!cells.has(next) || depths.has(next)) continue;
    depths.set(next, depths.get(id)! + 1);
    queue.push(next);
  }
  return depths;
}

interface OutlineSettings { aspect: number; coast: number }

function islandOutline(count: number, settings: OutlineSettings, random: () => number): Set<number> {
  const angle = (random() - 0.5) * 0.75, phase = random() * Math.PI * 2;
  const rx = Math.cos(angle), ry = Math.sin(angle);
  const ranked = new Map<number, number>();
  const priority = (id: number): number => {
    if (!ranked.has(id)) {
      const [x, y] = islandPoint(id);
      const u = (x * rx + y * ry) / settings.aspect, v = y * rx - x * ry;
      const t = Math.atan2(v, u);
      const shape = 1 + settings.coast * (0.17 * Math.sin(3 * t + phase) + 0.09 * Math.sin(5 * t - 2 * phase) + 0.035 * Math.cos(9 * t + phase));
      const texture = (((Math.imul(id, 0x9e3779b1) >>> 8) & 255) / 255 - 0.5) * 0.34 * settings.coast;
      ranked.set(id, Math.hypot(u, v) / shape + texture);
    }
    return ranked.get(id)!;
  };
  const land = new Set<number>([hexId(0, 0)]);
  const front = new Set<number>(islandNeighbors(hexId(0, 0)));
  while (land.size < count) {
    let next = -1, best = Infinity;
    for (const id of front) {
      const score = priority(id);
      if (score < best || (score === best && id < next)) { next = id; best = score; }
    }
    front.delete(next);
    land.add(next);
    for (const n of islandNeighbors(next)) if (!land.has(n)) front.add(n);
  }
  return land;
}

function islandShuffle<T>(items: Iterable<T>, random: () => number): T[] {
  const list = [...items];
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

type WaterType = 'lake' | 'inlet';
interface WaterFeature { type: WaterType; size: number }

function placeIslandWater(
  land: Set<number>,
  home: Set<number>,
  waterPlan: readonly WaterFeature[],
  random: () => number,
  connect: boolean,
): Map<number, WaterType> | null {
  const shoreDepth = islandDepth(land);
  const water = new Map<number, WaterType>();
  // Tile -> feature index, and feature index -> type, so lakes can tell inlets apart
  // from each other (and from lakes) instead of just "is there water here".
  const featureOf = new Map<number, number>();
  const featureType: WaterType[] = [];
  const usedInlets = new Set<number>();
  const hasInlet = connect && waterPlan.some(f => f.type === 'inlet');
  const homeBlock = new Set(home);
  for (const id of home) for (const n of islandNeighbors(id)) homeBlock.add(n);
  // Separate water's own tiles from the ring around them: when features may connect,
  // only the tiles themselves are off-limits, so a new lake can start against an inlet.
  const waterRim = new Set<number>();
  const forbidden = { has: (id: number) => homeBlock.has(id) || water.has(id) || (!connect && waterRim.has(id)) };
  const inletInlandEnd = new Map<number, number>(); // feature index -> inland-end tile id
  const inletNeighbors = (id: number) => [...new Set(
    islandNeighbors(id).filter(n => water.has(n)).map(n => featureOf.get(n)!).filter(idx => featureType[idx] === 'inlet'),
  )];
  const lakeTouch = (id: number) => islandNeighbors(id).some(n => water.has(n) && featureType[featureOf.get(n)!] === 'lake');
  for (let featureIndex = 0; featureIndex < waterPlan.length; featureIndex++) {
    const { type, size } = waterPlan[featureIndex];
    featureType[featureIndex] = type;
    const lake = type === 'lake';
    // Connected lakes grow out from an inlet, so they reach the sea without spending
    // extra tiles on a connecting channel. They may only touch inlets, never another
    // lake, and prefer an inlet no other lake has used yet.
    const joining = connect && lake && hasInlet;
    const inletEnds = new Set([...inletInlandEnd.values()]);
    const touchesInletEnd = (id: number) => islandNeighbors(id).some(n => inletEnds.has(n));
    const valid = [...land].filter(id => !forbidden.has(id)
      && (joining ? shoreDepth.get(id)! >= 2 && !lakeTouch(id) && touchesInletEnd(id)
        : lake ? shoreDepth.get(id)! >= 3 && !lakeTouch(id) : shoreDepth.get(id) === 0));
    let candidates: number[];
    if (joining) {
      // Rank 0: touches exactly one unused inlet (spends no spare inlets). Rank 1: touches
      // several inlets, at least one unused. Rank 2: every touched inlet is already used.
      const rank = (id: number) => {
        const touched = inletNeighbors(id);
        if (!touched.some(idx => !usedInlets.has(idx))) return 2;
        return touched.length > 1 ? 1 : 0;
      };
      const tiers: number[][] = [[], [], []];
      for (const id of valid) tiers[rank(id)].push(id);
      candidates = tiers.flatMap(tier => islandShuffle(tier, random));
    } else {
      candidates = islandShuffle(valid, random);
    }
    let chosen: Set<number> | undefined, chosenInlets: Set<number> | undefined;
    let allowedInlets: Set<number> | null = null;
    for (const start of candidates.slice(0, 95)) {
      if (joining) allowedInlets = new Set(inletNeighbors(start));
      const patch = new Set<number>([start]);
      const patchGrowthOrder = new Map<number, number>([[start, 0]]);
      const [x0, y0] = islandPoint(start);
      const flowAngle = Math.atan2(y0, x0) + Math.PI + (random() - 0.5) * 0.65;
      const flowX = Math.cos(flowAngle), flowY = Math.sin(flowAngle);
      let tip = start;
      while (patch.size < size) {
        const front = new Set<number>((lake ? [...patch] : [tip]).flatMap(islandNeighbors).filter(id => land.has(id)
          && !patch.has(id) && !forbidden.has(id) && (lake ? shoreDepth.get(id)! >= 2 : shoreDepth.get(id)! <= 6)
          && (!lake || (!lakeTouch(id) && (!joining || inletNeighbors(id).every(idx => allowedInlets!.has(idx)))))));
        if (!front.size) break;
        const [x, y] = islandPoint(tip);
        const bend = (random() - 0.5) * 0.55;
        const score = (id: number) => {
          const [a, b] = islandPoint(id);
          if (lake) return Math.hypot(a - x0, b - y0) + ((id % 7) / 7) * 0.4;
          const progress = (a - x) * flowX + (b - y) * flowY;
          const sideways = (a - x) * flowY - (b - y) * flowX;
          return -progress + 0.3 * Math.abs(sideways - bend) - (shoreDepth.get(id)! - shoreDepth.get(tip)!) * 0.23;
        };
        tip = [...front].sort((a, b) => score(a) - score(b) || a - b)[0];
        patch.add(tip);
        patchGrowthOrder.set(tip, patch.size - 1);
      }
      if (patch.size !== size) continue;
      const remaining = new Set([...land].filter(id => !patch.has(id) && !home.has(id)));
      if (islandConnected(remaining)) {
        chosen = patch; chosenInlets = allowedInlets ?? undefined;
        if (type === 'inlet') {
          let inlandEnd: number | null = null, maxDepth = -Infinity, maxOrder = -Infinity;
          for (const id of patch) {
            const depth = shoreDepth.get(id)!;
            if (depth > maxDepth || (depth === maxDepth && patchGrowthOrder.get(id)! > maxOrder)) {
              maxDepth = depth;
              maxOrder = patchGrowthOrder.get(id)!;
              inlandEnd = id;
            }
          }
          inletInlandEnd.set(featureIndex, inlandEnd!);
        }
        break;
      }
    }
    if (!chosen) return null;
    for (const id of chosen) {
      land.delete(id);
      water.set(id, type);
      featureOf.set(id, featureIndex);
      for (const n of islandNeighbors(id)) waterRim.add(n);
    }
    if (joining && chosenInlets) for (const idx of chosenInlets) usedInlets.add(idx);
  }
  return water;
}

interface PartitionBudget { left: number }

function partitionIsland(
  cells: number[],
  topics: readonly IslandTopic[],
  points: Map<number, [number, number]>,
  seams: number,
  random: () => number,
  budget: PartitionBudget,
): Array<[IslandTopic, number[]]> | null {
  if (topics.length === 1) return [[topics[0], cells]];
  if (--budget.left < 0) return null;
  const phase = random() * Math.PI * 2;
  const angles = topics.length > 7 ? 14 : 10;
  let total = 0;
  const divisions = topics.slice(0, -1).map((topic, i) => ({ i: i + 1, total: (total += sizeOf(topic)) }))
    .filter(({ total }) => Math.min(total, cells.length - total) >= 0.19 * cells.length || topics.length < 4)
    .sort((a, b) => Math.abs(a.total - cells.length / 2) - Math.abs(b.total - cells.length / 2)).slice(0, 7);
  const candidates: Array<{ i: number; left: number[]; right: number[]; score: number }> = [];
  const recorded = new Set<string>();
  for (let a = 0; a < angles; a++) {
    const theta = phase + a * Math.PI * 2 / angles;
    const c = Math.cos(theta), s = Math.sin(theta);
    const ranked = cells.map(id => {
      const [x, y] = points.get(id)!;
      const across = -s * x + c * y;
      return [id, c * x + s * y + seams * (0.95 * Math.sin(across * 0.72 + phase) + 0.32 * Math.sin(across * 1.25 - phase))] as [number, number];
    }).sort((a, b) => a[1] - b[1] || a[0] - b[0]).map(([id]) => id);
    for (const { i, total } of divisions) {
      const left = ranked.slice(0, total), fingerprint = left.slice().sort((a, b) => a - b).join(',');
      if (recorded.has(fingerprint)) continue;
      recorded.add(fingerprint);
      const right = ranked.slice(total), lhs = new Set(left), rhs = new Set(right);
      if (!islandConnected(lhs) || !islandConnected(rhs)) continue;
      const perimeter = (group: Set<number>) => {
        let edges = 0;
        for (const id of group) for (const d of ISLAND_OFFSETS) if (!group.has(id + d)) edges++;
        return edges / Math.sqrt(group.size);
      };
      const score = perimeter(lhs) + perimeter(rhs) + 0.38 * Math.abs(total / cells.length - 0.5);
      candidates.push({ i, left, right, score });
    }
  }
  candidates.sort((a, b) => a.score - b.score);
  for (const { i, left, right } of candidates.slice(0, settingsOfBudget(budget))) {
    const first = partitionIsland(left, topics.slice(0, i), points, seams, random, budget);
    if (!first) continue;
    const second = partitionIsland(right, topics.slice(i), points, seams, random, budget);
    if (second) return [...first, ...second];
    if (budget.left < 0) break;
  }
  return null;
}
function settingsOfBudget(budget: PartitionBudget) { return budget.left > 100 ? 8 : 4; }

type PlotRecord = PlannerLayout['cells'][number];

function islandPlots(
  _topics: readonly IslandTopic[], // kept for parity with engine.js's signature; unused there too
  groups: Array<[IslandTopic, number[]]>,
  home: readonly number[],
  water: Map<number, WaterType>,
  random: () => number,
): PlotRecord[] {
  const records: PlotRecord[] = [];
  const [hx, hy] = islandPoint(home[0]);
  for (const [topic, ids] of groups) {
    const region = new Set(ids), depths = islandDepth(region);
    const [x, y] = ids.map(islandPoint).reduce(([u, v], [a, b]) => [u + a / ids.length, v + b / ids.length], [0, 0]);
    const homeDistance = (id: number) => { const [a, b] = islandPoint(id); return Math.hypot(a - hx, b - hy); };
    // Plaza sits as close to the middle of its own region as the shape allows, preferring
    // tiles further in from the border, and never one that would split the region in two.
    const middle = (id: number) => { const [a, b] = islandPoint(id); return Math.hypot(a - x, b - y); };
    const inward = ids.slice().sort((a, b) => depths.get(b)! - depths.get(a)! || middle(a) - middle(b) || homeDistance(a) - homeDistance(b) || a - b);
    const plaza = inward.find(id => islandConnected(new Set(ids.filter(n => n !== id))));
    if (plaza === undefined) throw new Error('Could not place a plaza without dividing a topic.');
    records.push({ ...hexAt(plaza), type: 'plaza', region: topic.id });
    const centerDistance = (id: number) => { const [a, b] = islandPoint(id); return (x - a) ** 2 + (y - b) ** 2; };
    const plots = ids.filter(id => id !== plaza).sort((a, b) => depths.get(a)! - depths.get(b)! || centerDistance(b) - centerDistance(a) || a - b);
    const shuffled = islandShuffle(topic.questions, random);
    // Stable sorting preserves the seeded shuffle within each tier. On regular
    // JBQ, tier maps one-to-one to the existing point-value sort.
    const questions = shuffled.sort((a, b) => tierOrder(a.tier) - tierOrder(b.tier));
    for (let i = 0; i < plots.length; i++) {
      records.push({ ...hexAt(plots[i]), type: 'question', region: topic.id, questionId: questions[i].id, points: questions[i].points });
    }
  }
  home.forEach((id, i) => {
    records.push(i === 0 ? { ...hexAt(id), type: 'home', homeCenter: true } : { ...hexAt(id), type: 'home' });
  });
  for (const [id, type] of water) records.push({ ...hexAt(id), type });
  return records;
}

function tierOrder(tier: GardenPlantTier): number {
  return tier === 'flower' ? 0 : tier === 'shrub' ? 1 : 2;
}

export interface IslandGenerationSettings {
  seed?: unknown;
  aspect?: unknown;
  coast?: unknown;
  lakes?: unknown;
  inlets?: unknown;
  seams?: unknown;
  connect?: unknown;
}

interface ResolvedIslandSettings {
  seed: string;
  aspect: number;
  coast: number;
  lakes: number;
  inlets: number;
  seams: number;
  connect: boolean;
}

interface GeneratedIsland {
  seed: string;
  settings: ResolvedIslandSettings;
  cells: PlotRecord[];
  stats: Record<string, number>;
}

/** Port of engine.js's `generateIsland`, as-is: same attempt loop, same water
 * placement, same partitioning, same plot/plaza assignment. */
function generateIsland(topics: readonly IslandTopic[], input: IslandGenerationSettings): GeneratedIsland {
  const seed = String(input.seed ?? 'garden-1').trim() || 'garden-1';
  const settings: ResolvedIslandSettings = {
    seed,
    aspect: clampIsland(input.aspect, 1.15, 0.75, 1.55),
    coast: clampIsland(input.coast, 0.5, 0, 1),
    lakes: Math.round(clampIsland(input.lakes, 2, 0, 3)),
    inlets: Math.round(clampIsland(input.inlets, 1, 0, 3)),
    seams: clampIsland(input.seams, 0.5, 0, 1),
    connect: !!input.connect,
  };
  const questions = topics.reduce((n, topic) => n + topic.questions.length, 0);
  const totalLand = questions + topics.length + 7;
  for (let attempt = 0; attempt < 15; attempt++) {
    const random = makeRng(seed + '|' + attempt);
    const lakePlan: WaterFeature[] = [], inletPlan: WaterFeature[] = [];
    for (let i = 0; i < settings.lakes; i++) lakePlan.push({ type: 'lake', size: 6 + Math.floor(random() * 5) });
    for (let i = 0; i < settings.inlets; i++) inletPlan.push({ type: 'inlet', size: 5 + Math.floor(random() * 5) });
    // Inlets go first when connecting, so each lake has sea-fed water to grow from.
    const waterPlan = settings.connect ? [...inletPlan, ...lakePlan] : [...lakePlan, ...inletPlan];
    const outline = islandOutline(totalLand + waterPlan.reduce((n, feature) => n + feature.size, 0), settings, random);
    const homeCenter = hexId(Math.floor(random() * 5) - 2, Math.floor(random() * 5) - 2);
    const home = [homeCenter, ...islandNeighbors(homeCenter)], protectedHome = new Set(home);
    const water = placeIslandWater(outline, protectedHome, waterPlan, random, settings.connect);
    if (!water) continue;
    const cells = [...outline].filter(id => !protectedHome.has(id));
    if (!islandConnected(new Set(cells))) continue;
    const siblingGroups: IslandTopic[][] = [];
    for (let i = 0; i < topics.length; i += 5) siblingGroups.push(topics.slice(i, i + 5));
    const order = islandShuffle(siblingGroups, random).flatMap(group => random() < 0.5 ? group.slice().reverse() : group);
    const points = new Map(cells.map(id => [id, islandPoint(id)] as [number, [number, number]]));
    const groups = partitionIsland(cells, order, points, settings.seams, random, { left: 185 });
    if (!groups) continue;
    return {
      seed, settings, cells: islandPlots(topics, groups, home, water, random),
      stats: { questions, plazas: topics.length, home: 7, water: water.size, lakes: settings.lakes, inlets: settings.inlets, land: totalLand },
    };
  }
  throw new Error('Could not fit this water and shoreline combination. Try another seed or reduce the water.');
}

/** Group the app's own questions into island planner topics, one per region,
 * in the order regions first appear when questions are walked by ascending id. */
type GardenGeneratorQuestion = GardenQuestion & { difficulty?: string };

export function topicsFromQuestions(questions: readonly GardenGeneratorQuestion[], edition: GardenEdition = gardenEdition('jbq')): IslandTopic[] {
  const sorted = [...questions].sort((a, b) => a.id - b.id);
  const byRegion = new Map<string, IslandTopicQuestion[]>();
  const order: string[] = [];
  for (const q of sorted) {
    let list = byRegion.get(q.region);
    if (!list) { list = []; byRegion.set(q.region, list); order.push(q.region); }
    list.push({ id: q.id, points: q.points, tier: gardenPlantTier(edition, q) });
  }
  return order.map(region => ({ id: region, questions: byRegion.get(region)! }));
}

export interface RandomIslandSliderSettings {
  aspect: number;
  coast: number;
  seams: number;
  lakes: number;
  inlets: number;
  connect: boolean;
}

/** Each slider placed in the 20%-80% band of its own range. */
export function randomIslandSettings(random: () => number): RandomIslandSliderSettings {
  const band = (min: number, max: number) => min + (0.2 + 0.6 * random()) * (max - min);
  const aspect = band(0.75, 1.55);
  const coast = band(0, 1);
  const seams = band(0, 1);
  const lakes = Math.round(band(0, 3));
  const inlets = Math.round(band(0, 3));
  const connect = random() < 0.5;
  return { aspect, coast, seams, lakes, inlets, connect };
}

/** Deterministic for a given seed: derive the settings from a `makeRng(seed)`
 * draw, then generate. The engine throws after 15 failed attempts; let that
 * error propagate so callers can retry with a new seed. */
export function generateRandomIsland(seed: string, questions: readonly GardenGeneratorQuestion[], edition: GardenEdition = gardenEdition('jbq')): PlannerLayout {
  const topics = topicsFromQuestions(questions, edition);
  const random = makeRng(seed);
  const sliders = randomIslandSettings(random);
  const generated = generateIsland(topics, { ...sliders, seed });
  return {
    format: ISLAND_PROTOCOL,
    seed,
    settings: { ...generated.settings, seed: generated.seed },
    effectiveSeed: generated.seed,
    stats: generated.stats,
    cells: generated.cells,
  };
}

/** Build a starter island from up to five regions that each have six enabled
 * questions. Each chosen region contributes exactly six questions, so the
 * initial planting pattern is well-defined even when the question filters vary. */
export function starterQuestions(seed: string, questions: readonly GardenQuestion[], enabled: readonly (10 | 20 | 30)[]): GardenQuestion[] {
  const random = makeRng(seed);
  const byRegion = new Map<string, GardenQuestion[]>();
  for (const question of [...questions].sort((a, b) => a.id - b.id)) {
    if (!enabled.includes(question.points)) continue;
    const rows = byRegion.get(question.region) ?? [];
    rows.push(question);
    byRegion.set(question.region, rows);
  }
  const eligible = [...byRegion].filter(([, rows]) => rows.length >= 6);
  for (let i = eligible.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [eligible[i], eligible[j]] = [eligible[j], eligible[i]];
  }
  const selected: GardenQuestion[] = [];
  for (const [, rows] of eligible.slice(0, 5)) {
    const shuffled = rows.slice();
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    selected.push(...shuffled.slice(0, 6));
  }
  return selected;
}
