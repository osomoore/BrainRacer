import { GARDEN_EDITIONS, gardenEditionTerritory, gardenNewQuestionIds, gardenPlantTier, type GardenEdition } from './editions';
import { Rng } from '../../src/core/rng';
import { gardenEdgeCorners } from './walkways';
import { paletteForRegion, paletteForTheme, themeForRegion, THEMES, type Theme } from './palette';

export { findGardenRoute, type GardenRouteStep } from './navigation';

export interface Hex { q: number; r: number }
export interface GardenQuestion { id: number; points: 10 | 20 | 30; region: string; difficulty?: string }
type Territory = 0 | 1 | 2 | 3;
type PlantKind = 'flower' | 'shrub' | 'tree';
export interface GardenTile extends Hex {
  kind: 'question' | 'house' | 'land' | 'decoration';
  territory: Territory;
  region?: string;
  theme?: Theme;
  question?: GardenQuestion;
  plant?: { kind: PlantKind; variety: string; color: number };
}

export function nativeGardenPlant(tile: GardenTile) {
  const palette = tile.theme ? paletteForTheme(tile.theme) : paletteForRegion(tile.region);
  const colors = tile.plant?.kind === 'tree' ? [palette.fruit, ...palette.flowers] : palette.flowers;
  const color = colors[(tile.plant?.color ?? 0) % colors.length];
  return { variety: tile.plant?.variety ?? 'wildflower', color: parseInt(color.slice(1), 16) };
}
export interface GardenEdge { a: string; b: string; water: boolean; bridge: boolean; stream: boolean }
export interface GardenWorld { tiles: GardenTile[]; edges: GardenEdge[]; origin: Hex; newQuestionIds: number[]; waterCells?: Array<Hex & { type: 'lake' | 'inlet' }> }
export interface PlannerLayout {
  format: 'jbq-garden-island-v1';
  seed: string | number;
  settings: Record<string, unknown>;
  effectiveSeed: string | number;
  stats: Record<string, number>;
  /** Stable per-region terrain assignment. Missing on older layouts, which retain hash defaults. */
  terrain?: Record<string, Theme>;
  cells: Array<Hex & (
    | { type: 'question'; region: string; questionId: number; points: 10 | 20 | 30 }
    | { type: 'plaza'; region: string }
    | { type: 'home'; homeCenter?: boolean }
    | { type: 'lake' | 'inlet' }
  )>;
}
export interface ScheduleInput {
  date: string;
  kind: 'week' | 'review' | 'meet';
  r10: readonly [number, number];
  r20: readonly [number, number];
  r30: readonly [number, number];
}

const key = ({q,r}: Hex) => `${q},${r}`;
const DIRECTIONS: readonly Hex[] = [
  {q:1,r:0}, {q:1,r:-1}, {q:0,r:-1}, {q:-1,r:0}, {q:-1,r:1}, {q:0,r:1},
];
const CENTER: Hex = { q:0, r:0 };
const TERRITORIES: readonly Territory[] = [0,1,2,3];

/** Mark the small decorative streams independently of walkway generation. */
function markGardenStreams(tiles: readonly GardenTile[], edges: GardenEdge[]) {
  const byId = new Map(tiles.map(tile => [key(tile), tile]));
  const banks = new Map<number, Array<{edge: GardenEdge; first: string; second: string}>>();
  for (const edge of edges) {
    if (edge.water) continue;
    const a=byId.get(edge.a), b=byId.get(edge.b);
    if (!a || !b || a.region===b.region) continue;
    const [first,second]=gardenEdgeCorners(a,b).map(corner=>`${corner.x},${corner.y}`);
    const bank=banks.get(a.territory) ?? [];
    bank.push({edge,first,second});
    banks.set(a.territory,bank);
  }
  for (const boundaries of banks.values()) {
    let segment: typeof boundaries[number] | undefined = boundaries[Math.floor(boundaries.length*.39)];
    let end=segment?.first;
    for (let length=0; segment && length<5; length++) {
      segment.edge.stream=true;
      end=segment.first===end ? segment.second : segment.first;
      segment=boundaries.find(path=>!path.edge.stream && (path.first===end || path.second===end));
    }
  }
}

const neighbors = (h:Hex) => DIRECTIONS.map(d => ({q:h.q+d.q,r:h.r+d.r}));
export function hexDistance(a: Hex, b: Hex): number {
  return (Math.abs(a.q-b.q) + Math.abs(a.r-b.r) + Math.abs(a.q+a.r-b.q-b.r)) / 2;
}
const SPECIES: Record<PlantKind,readonly string[]> = {
  flower: ['tiger-lily','sunflower','tulip','daffodil','iris','bluebells','daisy','morning-glory','bleeding-heart','foxglove'],
  shrub: ['lilac','forsythia','hydrangea','rose','spirea','butterfly-bush','rhododendron','smokebush','buttonbush','bottlebrush'],
  tree: ['maple','oak','weeping-willow','birch','spruce','pine','cherry-blossom','magnolia','poplar','palm','baobab'],
};
const tierRank: Record<PlantKind, number> = { flower: 0, shrub: 1, tree: 2 };

/** The four cumulative meets introduce equal successive bands, starting with the highest IDs. */
export function territoryForQuestion(q: GardenQuestion): Territory {
  return gardenEditionTerritory(GARDEN_EDITIONS.jbq, q);
}
function studyWeek(schedule:readonly ScheduleInput[],date:Date) {
  const stamp = [date.getFullYear(),date.getMonth()+1,date.getDate()].map(n=>String(n).padStart(2,'0')).join('-');
  const weeks = schedule.filter(row=>row.kind==='week');
  return weeks.filter(row=>row.date<=stamp).at(-1) ?? weeks[0];
}
function assignedQuestions(rows:readonly GardenQuestion[],week:ScheduleInput) {
  const ranges = {10:week.r10,20:week.r20,30:week.r30};
  return rows.filter(q=>q.id>=ranges[q.points][0] && q.id<=ranges[q.points][1]);
}
export function currentWeekNewQuestions(rows:readonly GardenQuestion[],schedule:readonly ScheduleInput[],date=new Date()) {
  const week = studyWeek(schedule,date);
  return week ? assignedQuestions(rows,week) : [];
}

function newQuestionsForInput(input: { questions: readonly GardenQuestion[]; schedule: readonly ScheduleInput[]; date?: Date; edition?: GardenEdition }): number[] {
  const date = input.date ?? new Date();
  const stamp = [date.getFullYear(), date.getMonth() + 1, date.getDate()].map(n => String(n).padStart(2, '0')).join('-');
  return gardenNewQuestionIds(input.edition ?? GARDEN_EDITIONS.jbq, input.questions, stamp, input.schedule);
}

function invalidLayout(message: string): never { throw new Error(`This garden layout cannot be imported: ${message}`); }

/** Parse and fully validate a planner export before it can be applied to a save. */
export function parseGardenLayout(text: string, questions: readonly GardenQuestion[]): PlannerLayout {
  let value: unknown;
  try { value = JSON.parse(text); } catch { return invalidLayout('the file is not valid JSON. Choose a planner layout JSON file.'); }
  return validateGardenLayout(value, questions);
}

function validateGardenLayout(value: unknown, questions: readonly GardenQuestion[]): PlannerLayout {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return invalidLayout('the file must contain a layout object.');
  const raw = value as Record<string, unknown>;
  if (raw.format !== 'jbq-garden-island-v1') return invalidLayout('this file is not a JBQ Garden island layout. Export it again from Island Planner.');
  if (raw.terrain !== undefined && (!raw.terrain || typeof raw.terrain !== 'object' || Array.isArray(raw.terrain)
    || Object.values(raw.terrain).some(theme => !THEMES.includes(theme as Theme))))
    return invalidLayout('the terrain assignment is invalid. Export a fresh planner layout.');
  if (!Array.isArray(raw.cells)) return invalidLayout('the layout has no cell list.');
  if (!questions.length || new Set(questions.map(q => q.id)).size !== questions.length) return invalidLayout('the game question list is incomplete.');
  const expected = new Map(questions.map(q => [q.id, q]));
  const coords = new Set<string>(), ids = new Set<number>();
  const questionCells = raw.cells.filter((cell: any) => cell?.type === 'question');
  const plazas = raw.cells.filter((cell: any) => cell?.type === 'plaza');
  const homes = raw.cells.filter((cell: any) => cell?.type === 'home');
  if (questionCells.length !== questions.length) return invalidLayout(`it has ${questionCells.length} question tiles; it needs exactly ${questions.length}.`);
  const regionCount = new Set(questions.map(q => q.region)).size;
  if (plazas.length !== regionCount) return invalidLayout(`it has ${plazas.length} plazas; it needs exactly ${regionCount}.`);
  if (homes.length !== 7) return invalidLayout(`it has ${homes.length} home tiles; it needs exactly 7.`);
  let centerCount = 0;
  for (const cell of raw.cells as Array<Record<string, unknown>>) {
    if (!cell || typeof cell !== 'object' || !Number.isSafeInteger(cell.q) || !Number.isSafeInteger(cell.r)
      || Math.abs(cell.q as number) > 10000 || Math.abs(cell.r as number) > 10000) return invalidLayout('a cell has invalid coordinates.');
    const id = `${cell.q},${cell.r}`;
    if (coords.has(id)) return invalidLayout(`two tiles use the same coordinate (${id}). Remove the duplicate in the planner.`);
    coords.add(id);
    if (cell.type === 'question') {
      if (typeof cell.questionId !== 'number' || !Number.isSafeInteger(cell.questionId) || ids.has(cell.questionId)) return invalidLayout('question IDs must be valid and unique.');
      const expectedQuestion = expected.get(cell.questionId);
      if (!expectedQuestion) return invalidLayout(`question ${cell.questionId} is not in this game. Export a layout for the current question set.`);
      if (cell.region !== expectedQuestion.region || cell.points !== expectedQuestion.points) return invalidLayout(`question ${cell.questionId} has the wrong region or point value. Export a fresh planner layout.`);
      ids.add(cell.questionId);
    } else if (cell.type === 'plaza') {
      if (typeof cell.region !== 'string' || !cell.region) return invalidLayout('each plaza must belong to a region.');
    } else if (cell.type === 'home') {
      if (cell.homeCenter === true) centerCount++;
      else if (cell.homeCenter !== undefined && cell.homeCenter !== false) return invalidLayout('the home center marker is invalid.');
    } else if (cell.type !== 'lake' && cell.type !== 'inlet') return invalidLayout('the file contains an unknown tile type. Export a fresh planner layout.');
  }
  if (ids.size !== questions.length) return invalidLayout(`some game questions are missing. The layout must include all ${questions.length} questions.`);
  if (centerCount !== 1) return invalidLayout('the home must mark exactly one center tile. Export the layout again from the planner.');
  const regions = new Map<string, Array<{q:number;r:number}>>();
  for (const cell of [...questionCells, ...plazas] as Array<Record<string, unknown>>) {
    if (typeof cell.region !== 'string' || !cell.region) return invalidLayout('every question and plaza must belong to a region.');
    const group = regions.get(cell.region) ?? []; group.push({q:cell.q as number,r:cell.r as number}); regions.set(cell.region,group);
  }
  if (regions.size !== regionCount) return invalidLayout(`it has ${regions.size} regions; it needs exactly ${regionCount}.`);
  for (const [region, cells] of regions) {
    if (cells.filter(cell => (plazas as Array<Record<string, unknown>>).some(p => p.region === region && p.q === cell.q && p.r === cell.r)).length !== 1)
      return invalidLayout(`region ${region} must have exactly one plaza.`);
    const seen = new Set([key(cells[0])]), queue = [cells[0]];
    for (let i=0;i<queue.length;i++) for (const neighbor of neighbors(queue[i])) {
      const id=key(neighbor);
      if (!seen.has(id) && cells.some(cell=>cell.q===neighbor.q&&cell.r===neighbor.r)) { seen.add(id); queue.push(neighbor); }
    }
    if (seen.size !== cells.length) return invalidLayout(`region ${region} is split into separate groups. Move its tiles together in the planner.`);
  }
  const center = (homes as Array<{q:number; r:number; homeCenter?:boolean}>).find(cell => cell.homeCenter === true)!;
  if (!homes.some((cell: any) => cell.q === center.q+1 && cell.r === center.r)
    || !homes.some((cell: any) => cell.q === center.q+1 && cell.r === center.r-1)
    || !homes.some((cell: any) => cell.q === center.q && cell.r === center.r-1)
    || !homes.some((cell: any) => cell.q === center.q-1 && cell.r === center.r)
    || !homes.some((cell: any) => cell.q === center.q-1 && cell.r === center.r+1)
    || !homes.some((cell: any) => cell.q === center.q && cell.r === center.r+1)) return invalidLayout('the seven home tiles must form one complete home base.');
  return raw as unknown as PlannerLayout;
}

/** Convert a validated planner layout into the Phaser garden's tile and edge model. */
export function gardenWorldFromLayout(layout: PlannerLayout, input: { seed: number; questions: readonly GardenQuestion[]; schedule: readonly ScheduleInput[]; date?: Date; edition?: GardenEdition }): GardenWorld {
  const valid = validateGardenLayout(layout, input.questions);
  const native = generateGardenWorld(input);
  const nativePlants = new Map(native.tiles.filter(tile=>tile.question).map(tile=>[tile.question!.id,tile.plant!]));
  const homeCenter = valid.cells.find(cell=>cell.type==='home'&&cell.homeCenter)!;
  const waterCells = valid.cells.filter((cell): cell is Hex & { type: 'lake' | 'inlet' } => cell.type==='lake'||cell.type==='inlet');
  const tiles: GardenTile[] = valid.cells.filter(cell=>cell.type!=='lake'&&cell.type!=='inlet').map(cell=>{
    if (cell.type==='question') {
      const question=input.questions.find(q=>q.id===cell.questionId)!;
      const territory=gardenEditionTerritory(input.edition ?? GARDEN_EDITIONS.jbq, question);
      return {q:cell.q,r:cell.r,kind:'question',territory,region:cell.region,
        theme: valid.terrain?.[cell.region] ?? themeForRegion(cell.region),question,plant:nativePlants.get(question.id)};
    }
    if (cell.type==='plaza') return {q:cell.q,r:cell.r,kind:'decoration',territory:0,region:cell.region,
      theme: valid.terrain?.[cell.region] ?? themeForRegion(cell.region)};
    return {q:cell.q,r:cell.r,kind:'house',territory:0};
  });
  const edges: GardenEdge[]=[];
  const waterKeys=new Set(waterCells.map(key));
  const cells: Hex[]=[...tiles,...waterCells];
  const byKey=new Set(cells.map(key));
  for (const tile of cells) for (const neighbor of neighbors(tile)) {
    const a=key(tile), b=key(neighbor);
    if (a>=b || !byKey.has(b)) continue;
    edges.push({a,b,water:waterKeys.has(a)||waterKeys.has(b),bridge:false,stream:false});
  }
  const origin={q:homeCenter.q,r:homeCenter.r};
  // Planner layouts already place their waterways as connected inlet and lake cells.
  return {tiles,edges,waterCells,origin,newQuestionIds:newQuestionsForInput(input)};
}



const PLOT_SIZE = 6;
const BANK_SIDE = 3;
const WORLD_SIDE = PLOT_SIZE * BANK_SIDE * 2;
const BANK_CAPACITY = [8, 9, 9, 9] as const;
const COTTAGE_CELL = { q: 15, r: 15 };

interface TopicRegion {
  id: string;
  questions: GardenQuestion[];
  meets: number[];
}

/** Keep a topic whole. Choose cuts between calendar-ordered topics to retain as many
 * questions as practical on their original competition bank, with a penalty for imbalance. */
function groupTerritories(questions: readonly GardenQuestion[], edition: GardenEdition): TopicRegion[][] {
  const regions = new Map<string, TopicRegion>();
  for (const question of questions) {
    let region = regions.get(question.region);
    if (!region) {
      region = { id: question.region, questions: [], meets: [0, 0, 0, 0] };
      regions.set(region.id, region);
    }
    region.questions.push(question);
    region.meets[gardenEditionTerritory(edition, question)]++;
  }
  const average = (region: TopicRegion) =>
    region.meets.reduce((sum, count, band) => sum + band * count, 0) / region.questions.length;
  const ordered = [...regions.values()].sort((a, b) => average(a) - average(b) || a.id.localeCompare(b.id));
  const target = questions.length / BANK_CAPACITY.length;
  const bankScore = (count: number, matched: number) => 4 * matched - Math.abs(target - count);
  const memo = new Map<string, { score: number; banks: TopicRegion[][] }>();
  const place = (start: number, bank: number): { score: number; banks: TopicRegion[][] } => {
    if (bank === BANK_CAPACITY.length) return { score: start === ordered.length ? 0 : -Infinity, banks: [] };
    const id = `${start}:${bank}`;
    const cached = memo.get(id);
    if (cached) return cached;
    let best: { score: number; banks: TopicRegion[][] } = { score: -Infinity, banks: [] };
    let questionsOnBank = 0, matched = 0;
    const end = Math.min(ordered.length, start + BANK_CAPACITY[bank]);
    for (let next = start; next <= end; next++) {
      const remainder = place(next, bank + 1);
      const score = remainder.score + bankScore(questionsOnBank, matched);
      if (score > best.score) best = { score, banks: [ordered.slice(start, next), ...remainder.banks] };
      if (next < end) {
        questionsOnBank += ordered[next].questions.length;
        matched += ordered[next].meets[bank];
      }
    }
    memo.set(id, best);
    return best;
  };
  const { banks } = place(0, 0);
  if (banks.length !== BANK_CAPACITY.length) throw new Error('Garden has too many topics for the four banks.');
  const score = (bank: number) => bankScore(
    banks[bank].reduce((n, region) => n + region.questions.length, 0),
    banks[bank].reduce((n, region) => n + region.meets[bank], 0),
  );
  // Mixed-tier topics may fit better after trading places across the initial cuts.
  for (const a of TERRITORIES) for (const b of TERRITORIES.slice(a + 1)) {
    for (let i = 0; i < banks[a].length; i++) for (let j = 0; j < banks[b].length; j++) {
      const left = banks[a][i], right = banks[b][j];
      const before = score(a) + score(b);
      [banks[a][i], banks[b][j]] = [right, left];
      if (score(a) + score(b) <= before) [banks[a][i], banks[b][j]] = [left, right];
    }
  }
  for (const bank of banks) bank.sort((a, b) => average(a) - average(b) || a.id.localeCompare(b.id));
  return banks;
}

/** Neighboring columns overlap by at least four rows. The second offset keeps
 * each step down a column on one of the two lower hex neighbors. */
function shape(q: number, r: number): Hex {
  r += Math.round(2 * Math.sin(q * .39) + Math.sin(q * .79));
  q += Math.round(-r / 2 + 3 * Math.sin(r / 7));
  return { q, r };
}

function regionPlots(banks: TopicRegion[][]) {
  const regions = new Map<string, GardenTile[]>();
  const tiles: GardenTile[] = [];
  const origin = shape(COTTAGE_CELL.q, COTTAGE_CELL.r);
  const cottage = new Set([CENTER, ...neighbors(CENTER)].map(key));
  for (let r = 0; r < WORLD_SIDE; r++) for (let q = 0; q < WORLD_SIDE; q++) {
    const column = Math.floor(q / PLOT_SIZE);
    const row = Math.floor(r / PLOT_SIZE);
    const territory = (Math.floor(column / BANK_SIDE) + 2 * Math.floor(row / BANK_SIDE)) as Territory;
    const slot = column % BANK_SIDE + BANK_SIDE * (row % BANK_SIDE);
    const region = banks[territory][slot]?.id;
    const cell = shape(q,r);
    const local = { q: cell.q - origin.q, r: cell.r - origin.r };
    const tile: GardenTile = { ...local, kind: cottage.has(key(local)) ? 'house' : 'land', territory };
    if (region && tile.kind !== 'house') {
      tile.region = region;
      const group = regions.get(region) ?? [];
      group.push(tile);
      regions.set(region, group);
    }
    tiles.push(tile);
  }
  return { tiles, regions };
}

type RegionSpecies = Readonly<Record<PlantKind,string>>;

/** Seeded round-robin assignments use the whole catalog across the 30 regions. */
function speciesByRegion(regions: readonly TopicRegion[], rng: Rng): Map<string,RegionSpecies> {
  const ids=[...regions].map(region=>region.id).sort((a,b)=>a.localeCompare(b));
  const result=new Map<string,Record<PlantKind,string>>(ids.map(id=>[id,{} as Record<PlantKind,string>]));
  for (const kind of ['flower','shrub','tree'] as const) {
    const roster=rng.shuffle([...SPECIES[kind]]);
    const offset=rng.int(0,roster.length-1);
    ids.forEach((id,index)=>{ result.get(id)![kind]=roster[(index+offset)%roster.length]; });
  }
  return result;
}

function placeQuestions(region: TopicRegion, cells: GardenTile[], rng: Rng, species: RegionSpecies, edition: GardenEdition) {
  if (region.questions.length >= cells.length) throw new Error(`Garden region ${region.id} needs space for its plaza.`);
  const remaining = new Set(cells.map(key));
  const depths = new Map<string, number>();
  // Peel rings from the actual curved perimeter, including irregular corners.
  for (let depth = 0; remaining.size; depth++) {
    const border = cells.filter(cell => remaining.has(key(cell)) && neighbors(cell).some(n => !remaining.has(key(n))));
    for (const cell of border) {
      const id = key(cell);
      remaining.delete(id);
      depths.set(id, depth);
    }
  }
  const center = { q: cells.reduce((n, c) => n + c.q, 0) / cells.length, r: cells.reduce((n, c) => n + c.r, 0) / cells.length };
  const ordered = [...cells].sort((a, b) => depths.get(key(a))! - depths.get(key(b))!
    || hexDistance(b, center) - hexDistance(a, center));
  const byTier = [...region.questions].sort((a,b) => tierRank[gardenPlantTier(edition, b)] - tierRank[gardenPlantTier(edition, a)] || a.id - b.id);
  for (const question of byTier) {
    const kind = gardenPlantTier(edition, question);
    const tile = kind === 'flower' ? ordered.shift()! : ordered.pop()!;
    const variety = species[kind];
    tile.kind = 'question';
    tile.question = question;
    tile.plant = { kind, variety, color: rng.int(0, 7) };
  }
  const plaza = ordered[Math.floor(ordered.length / 2)];
  if (plaza) plaza.kind = 'decoration';
}

function mapEdges(tiles: readonly GardenTile[]): GardenEdge[] {
  const byKey = new Map(tiles.map(tile => [key(tile), tile]));
  const edges: GardenEdge[] = [];
  const borders = new Map<string, GardenEdge[]>();
  for (const tile of tiles) for (const b of neighbors(tile).map(key)) {
    const a = key(tile), other = byKey.get(b);
    if (!other || a >= b) continue;
    const water = tile.territory !== other.territory;
    const edge: GardenEdge = { a, b, water, bridge: false, stream: false };
    edges.push(edge);
    if (water) {
      const bank = [tile.territory, other.territory].sort().join(':');
      const group = borders.get(bank) ?? [];
      group.push(edge);
      borders.set(bank, group);
    }
  }
  for (const group of borders.values()) {
    const candidates = group.filter(edge => [edge.a,edge.b].every(id => byKey.get(id)?.kind !== 'decoration'));
    const across = candidates.map(edge => byKey.get(edge.a)!);
    const span = (axis: (hex: Hex) => number) => Math.max(...across.map(axis)) - Math.min(...across.map(axis));
    const horizontal = (hex: Hex) => hex.q + hex.r / 2;
    const axis = span(horizontal) > span(hex => hex.r) ? horizontal : (hex: Hex) => hex.r;
    const sorted = candidates.sort((a, b) => {
      const first = byKey.get(a.a)!, second = byKey.get(b.a)!;
      return axis(first) - axis(second);
    });
    const crossings = sorted.length >= 16 ? [.2, .68] : [.5];
    for (const fraction of crossings) {
      const bridge = sorted[Math.floor(fraction * sorted.length)];
      if (bridge) bridge.bridge = true;
    }
  }
  return edges;
}

/** A fixed garden layout. The profile seed changes native plants, and the calendar
 * highlights questions for study without moving any hexes. */
export function generateGardenWorld(input: { seed: number; questions: readonly GardenQuestion[]; schedule: readonly ScheduleInput[]; date?: Date; edition?: GardenEdition }): GardenWorld {
  if (!input.questions.length || new Set(input.questions.map(q => q.id)).size !== input.questions.length) {
    throw new Error('Garden needs a nonempty list of distinct questions.');
  }
  const edition = input.edition ?? GARDEN_EDITIONS.jbq;
  const banks = groupTerritories(input.questions, edition);
  const { tiles, regions } = regionPlots(banks);
  const rng = new Rng(input.seed);
  const topicRegions=banks.flat();
  const species=speciesByRegion(topicRegions,rng);
  for (const region of topicRegions) placeQuestions(region, regions.get(region.id)!, rng, species.get(region.id)!, edition);
  const newQuestionIds = newQuestionsForInput(input);
  const byKey = new Map(tiles.map(tile => [key(tile), tile]));
  const origin = tiles
    .filter(tile => tile.kind === 'land' && tile.territory === 0
      && neighbors(tile).filter(cell => byKey.get(key(cell))?.question).length >= 2)
    .sort((a,b) => hexDistance(a,CENTER) - hexDistance(b,CENTER))[0] ?? CENTER;
  const edges = mapEdges(tiles);
  markGardenStreams(tiles,edges);
  return { tiles, edges, origin: { q: origin.q, r: origin.r }, newQuestionIds };
}
