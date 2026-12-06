import { describe, expect, it } from 'vitest';
import rawQuestions from '../../src/data/jbq.json';
import { JBQ_SCHEDULE } from '../../src/data/jbqSchedule';
import { GARDEN_EDITIONS, gardenEditionQuestions } from './editions';
import { currentWeekNewQuestions, findGardenRoute, generateGardenWorld, hexDistance, territoryForQuestion,
  gardenWorldFromLayout, nativeGardenPlant, parseGardenLayout, type GardenQuestion, type GardenTile, type GardenWorld, type PlannerLayout, type ScheduleInput } from './world';

const questions: GardenQuestion[] = Array.from({ length: 576 }, (_, i) => ({
  id: i + 1,
  points: i < 288 ? 10 : i < 480 ? 20 : 30,
  region: `topic-${Math.floor(i / 32)}`,
}));
const schedule: ScheduleInput[] = [
  { date: '2026-11-01', kind: 'week', r10: [217, 288], r20: [433, 480], r30: [553, 576] },
  { date: '2026-11-07', kind: 'meet', r10: [217, 288], r20: [433, 480], r30: [553, 576] },
  { date: '2026-11-08', kind: 'week', r10: [193, 216], r20: [417, 432], r30: [545, 552] },
  { date: '2026-11-29', kind: 'review', r10: [145, 288], r20: [385, 480], r30: [529, 576] },
];
const realQuestions = rawQuestions as GardenQuestion[];
const realSchedule = JBQ_SCHEDULE as ScheduleInput[];
const key = (tile: {q:number;r:number}) => `${tile.q},${tile.r}`;
const adjacent = (a: GardenTile,b: GardenTile) => hexDistance(a,b)===1;

function connected(tiles:GardenTile[]) {
  if (!tiles.length) return false;
  const seen=new Set([key(tiles[0])]);
  const queue=[tiles[0]];
  for (let i=0;i<queue.length;i++) for (const tile of tiles) {
    const id=key(tile);
    if (!seen.has(id) && adjacent(queue[i],tile)) {seen.add(id);queue.push(tile);}
  }
  return seen.size===tiles.length;
}

function boundaryDepths(tiles:GardenTile[]) {
  const remaining=new Set(tiles.map(key));
  const depths=new Map<string,number>();
  let depth=0;
  while (remaining.size) {
    const border=tiles.filter(tile=>remaining.has(key(tile)) && !neighbors(tile).every(id=>remaining.has(id)));
    if (!border.length) throw new Error('Region has an interior with no boundary path.');
    for (const tile of border) { remaining.delete(key(tile));depths.set(key(tile),depth); }
    depth++;
  }
  return depths;
}
function neighbors(tile:GardenTile) {
  return [{q:tile.q+1,r:tile.r},{q:tile.q+1,r:tile.r-1},{q:tile.q,r:tile.r-1},
    {q:tile.q-1,r:tile.r},{q:tile.q-1,r:tile.r+1},{q:tile.q,r:tile.r+1}].map(key);
}
function layout(world:GardenWorld) {
  return world.tiles.map(({q,r,kind,territory,region,question})=>({q,r,kind,territory,region,id:question?.id}));
}

function basicsLayout(rows: readonly GardenQuestion[]): PlannerLayout {
  const cells: PlannerLayout['cells'] = [];
  const regions = new Map<string, GardenQuestion[]>();
  for (const question of rows) regions.set(question.region, [...(regions.get(question.region) ?? []), question]);
  let row = 0;
  for (const [region, group] of regions) {
    group.forEach((question, index) => cells.push({ q: 20 + index, r: 20 + row * 3, type: 'question', region, questionId: question.id, points: question.points }));
    cells.push({ q: 20 + group.length, r: 20 + row * 3, type: 'plaza', region });
    row++;
  }
  const home = [{q:0,r:0},{q:1,r:0},{q:1,r:-1},{q:0,r:-1},{q:-1,r:0},{q:-1,r:1},{q:0,r:1}];
  home.forEach((cell, index) => cells.push({ ...cell, type: 'home', ...(index === 0 ? { homeCenter: true } : {}) }));
  return { format: 'jbq-garden-island-v1', seed: 'basics-test', effectiveSeed: 41, settings: {}, stats: {}, cells };
}

describe('garden world', () => {
  it('generates the selected Basics edition with 144 questions, four territories, its focus week and difficulty tiers', () => {
    const edition = GARDEN_EDITIONS['basics-2027'];
    const basicsQuestions = gardenEditionQuestions(edition);
    const world = generateGardenWorld({ seed: 17, questions: basicsQuestions, schedule: [], edition, date: new Date('2026-11-01T12:00:00Z') });
    const planted = world.tiles.filter(tile => tile.kind === 'question');
    expect(planted).toHaveLength(144);
    expect(new Set(planted.map(tile => tile.question!.id)).size).toBe(144);
    expect(new Set(planted.map(tile => tile.territory))).toEqual(new Set([0, 1, 2, 3]));
    expect(world.newQuestionIds).toEqual(basicsQuestions.filter(question => question.id >= 145 && question.id <= 176).map(question => question.id));
    for (const tile of planted) {
      const tier = tile.question!.difficulty === 'hard' ? 'tree' : tile.question!.difficulty === 'medium' ? 'shrub' : 'flower';
      expect(tile.plant?.kind).toBe(tier);
    }
    const depths = new Map<string, number[]>();
    for (const region of new Set(planted.map(tile => tile.region!))) {
      const tiles = world.tiles.filter(tile => tile.region === region);
      const boundary = boundaryDepths(tiles);
      for (const tile of tiles.filter(tile => tile.question)) {
        const bucket = depths.get(tile.plant!.kind) ?? [];
        bucket.push(boundary.get(key(tile))!);
        depths.set(tile.plant!.kind, bucket);
      }
    }
    const mean = (kind: string) => depths.get(kind)!.reduce((sum, value) => sum + value, 0) / depths.get(kind)!.length;
    expect(mean('flower')).toBeLessThan(mean('shrub'));
    expect(mean('shrub')).toBeLessThan(mean('tree'));
  });

  it('converts a planner layout with the supplied Basics edition', () => {
    const edition = GARDEN_EDITIONS['basics-2027'];
    const basicsQuestions = gardenEditionQuestions(edition);
    const parsed = parseGardenLayout(JSON.stringify(basicsLayout(basicsQuestions)), basicsQuestions);
    const world = gardenWorldFromLayout(parsed, { seed: 17, questions: basicsQuestions, schedule: [], edition, date: new Date('2026-11-01T12:00:00Z') });
    const planted = world.tiles.filter(tile => tile.kind === 'question');
    expect(planted).toHaveLength(144);
    expect(new Set(planted.map(tile => tile.territory))).toEqual(new Set([0, 1, 2, 3]));
    expect(world.newQuestionIds).toEqual(basicsQuestions.filter(question => question.id >= 145 && question.id <= 176).map(question => question.id));
    for (const tile of planted) {
      const tier = tile.question!.difficulty === 'hard' ? 'tree' : tile.question!.difficulty === 'medium' ? 'shrub' : 'flower';
      expect(tile.plant?.kind).toBe(tier);
    }
  });

  it('uses tree fruit colors for native plants while regular flowers keep the same native palette behavior', () => {
    const themedTree: GardenTile = { q: 0, r: 0, kind: 'question', territory: 0, theme: 'meadow', plant: { kind: 'tree', variety: 'oak', color: 0 } };
    const themedFlower: GardenTile = { ...themedTree, plant: { kind: 'flower', variety: 'daisy', color: 0 } };
    expect(nativeGardenPlant(themedTree).color).not.toBe(nativeGardenPlant(themedFlower).color);
    const fallback = nativeGardenPlant({ ...themedTree, plant: undefined });
    expect(fallback.color).toBe(nativeGardenPlant(themedFlower).color);
    expect(fallback.variety).toBe('wildflower');
    const regular = generateGardenWorld({ seed: 7, questions: realQuestions, schedule: realSchedule });
    const explicitRegular = generateGardenWorld({ seed: 7, questions: realQuestions, schedule: realSchedule, edition: GARDEN_EDITIONS.jbq });
    const nativeById = (world: GardenWorld) => new Map(world.tiles.filter(tile => tile.question)
      .map(tile => [tile.question!.id, nativeGardenPlant(tile)]));
    expect(nativeById(explicitRegular)).toEqual(nativeById(regular));
  });

  it('keeps the original four calendar competition bands and review-week starter fallback', () => {
    expect(territoryForQuestion(questions[287])).toBe(0);
    expect(territoryForQuestion(questions[215])).toBe(1);
    expect(territoryForQuestion(questions[143])).toBe(2);
    expect(territoryForQuestion(questions[71])).toBe(3);
    expect(currentWeekNewQuestions(questions, schedule, new Date('2026-11-29T12:00:00Z')).map(q => q.id)).toEqual(
      questions.filter(q => q.id >= 193 && q.id <= 216 || q.id >= 417 && q.id <= 432 || q.id >= 545 && q.id <= 552).map(q => q.id),
    );
  });

  it('keeps every question in one plotted hex and creates a seven-hex cottage', () => {
    const world=generateGardenWorld({seed:7,questions:realQuestions,schedule:realSchedule});
    const planted=world.tiles.filter(tile=>tile.kind==='question');
    expect(planted).toHaveLength(576);
    expect(new Set(planted.map(tile=>tile.question!.id)).size).toBe(576);
    expect(world.tiles.filter(tile=>tile.kind==='house')).toHaveLength(7);
    expect(new Set(world.tiles.map(key)).size).toBe(world.tiles.length);
    expect(world.tiles.some(tile=>tile.kind==='land')).toBe(true);
    expect(world.tiles.some(tile=>(tile.kind as string)==='entry')).toBe(false);
    for (const tile of planted) {
      expect(tile.plant?.kind).toBe(({10:'flower',20:'shrub',30:'tree'})[tile.question!.points]);
    }
  });

  it('keeps each region contiguous, covers its questions once, and reserves one decoration plaza', () => {
    const world=generateGardenWorld({seed:184,questions:realQuestions,schedule:realSchedule});
    const questionsByRegion=new Map<string,number>();
    for (const question of realQuestions) questionsByRegion.set(question.region,(questionsByRegion.get(question.region) ?? 0)+1);
    const tilesByRegion=new Map<string,GardenTile[]>();
    for (const tile of world.tiles) if (tile.region) {
      const group=tilesByRegion.get(tile.region) ?? [];
      group.push(tile);
      tilesByRegion.set(tile.region,group);
    }
    expect(new Set(tilesByRegion.keys())).toEqual(new Set(questionsByRegion.keys()));
    for (const [region,tiles] of tilesByRegion) {
      expect(connected(tiles),`topic ${region} should occupy one contiguous plot`).toBe(true);
      expect(tiles.filter(tile=>tile.kind==='question')).toHaveLength(questionsByRegion.get(region)!);
      expect(tiles.filter(tile=>tile.kind==='decoration')).toHaveLength(1);
      expect(new Set(tiles.map(tile=>tile.territory)).size).toBe(1);
    }
  });

  it('plots point tiers progressively deeper toward each topic center', () => {
    const world=generateGardenWorld({seed:7,questions:realQuestions,schedule:realSchedule});
    const groups=new Map<string,GardenTile[]>();
    for (const tile of world.tiles) if (tile.region) {
      const group=groups.get(tile.region) ?? [];
      group.push(tile);
      groups.set(tile.region,group);
    }
    const depthByPoints=new Map<number,number[]>(), centerDistanceByPoints=new Map<number,number[]>();
    for (const tiles of groups.values()) {
      const depths=boundaryDepths(tiles);
      const center={q:tiles.reduce((sum,tile)=>sum+tile.q,0)/tiles.length,r:tiles.reduce((sum,tile)=>sum+tile.r,0)/tiles.length};
      for (const tile of tiles) if (tile.question) {
        const points=tile.question.points;
        (depthByPoints.get(points) ?? depthByPoints.set(points,[]).get(points)!).push(depths.get(key(tile))!);
        (centerDistanceByPoints.get(points) ?? centerDistanceByPoints.set(points,[]).get(points)!).push(hexDistance(tile,center));
      }
    }
    const average=(values:number[])=>values.reduce((sum,value)=>sum+value,0)/values.length;
    expect(average(depthByPoints.get(10)!)).toBeLessThan(average(depthByPoints.get(20)!));
    expect(average(depthByPoints.get(20)!)).toBeLessThan(average(depthByPoints.get(30)!));
    expect(average(centerDistanceByPoints.get(10)!)).toBeGreaterThan(average(centerDistanceByPoints.get(20)!));
    expect(average(centerDistanceByPoints.get(20)!)).toBeGreaterThan(average(centerDistanceByPoints.get(30)!));
  });

  it('keeps a fixed four-bank layout across seeds and study dates while native plant colors vary', () => {
    const args={questions:realQuestions,schedule:realSchedule};
    const first=generateGardenWorld({...args,seed:7,date:new Date('2026-11-01T12:00:00Z')});
    const nextWeek=generateGardenWorld({...args,seed:7,date:new Date('2026-11-08T12:00:00Z')});
    const otherSeed=generateGardenWorld({...args,seed:184,date:new Date('2026-11-01T12:00:00Z')});
    expect(layout(nextWeek)).toEqual(layout(first));
    expect(layout(otherSeed)).toEqual(layout(first));
    expect(nextWeek.newQuestionIds).not.toEqual(first.newQuestionIds);
    const firstColors=new Map(first.tiles.filter(tile=>tile.question).map(tile=>[tile.question!.id,tile.plant!.color]));
    expect(otherSeed.tiles.some(tile=>tile.question && tile.plant!.color!==firstColors.get(tile.question.id))).toBe(true);
    const banks=[0,1,2,3];
    for (const territory of banks) {
      const tiles=first.tiles.filter(tile=>tile.territory===territory);
      expect(tiles.length).toBeGreaterThan(0);
      expect(connected(tiles),`physical bank ${territory} should be contiguous`).toBe(true);
    }
  });

  it('bridges every major river boundary and reaches all questions without using locked plazas', () => {
    const world=generateGardenWorld({seed:2026,questions:realQuestions,schedule:realSchedule});
    const byKey=new Map(world.tiles.map(tile=>[key(tile),tile]));
    const connections=new Map<string,string[]>();
    const rivers=new Map<string,{edges:number;bridges:number}>();
    expect(world.edges.every(edge=>hexDistance(byKey.get(edge.a)!,byKey.get(edge.b)!)===1)).toBe(true);
    for (const edge of world.edges) {
      const a=byKey.get(edge.a)!,b=byKey.get(edge.b)!;
      if ((!edge.water || edge.bridge) && a.kind!=='decoration' && b.kind!=='decoration') {
        for (const [here,next] of [[edge.a,edge.b],[edge.b,edge.a]]) {
          const exits=connections.get(here) ?? [];
          exits.push(next);
          connections.set(here,exits);
        }
      }
      if (!edge.water) continue;
      const bank=[a.territory,b.territory].sort().join(':');
      const crossing=rivers.get(bank) ?? {edges:0,bridges:0};
      crossing.edges++;
      if (edge.bridge) crossing.bridges++;
      rivers.set(bank,crossing);
    }
    expect([...rivers.keys()]).toEqual(expect.arrayContaining(['0:1','0:2','1:3','2:3']));
    for (const crossing of rivers.values()) {
      expect(crossing.edges).toBeGreaterThan(0);
      expect(crossing.bridges).toBeGreaterThan(0);
    }
    const queue=[key(world.origin)];
    const reached=new Set(queue);
    for (const here of queue) for (const next of connections.get(here) ?? []) {
      if (reached.has(next)) continue;
      reached.add(next);
      queue.push(next);
    }
    expect(world.tiles.filter(tile=>tile.question).every(tile=>reached.has(key(tile)))).toBe(true);
  });

  it('follows a long route across a major river using real bridge edges', () => {
    const world=generateGardenWorld({seed:2026,questions:realQuestions,schedule:realSchedule});
    const goal=world.tiles.filter(tile=>tile.kind==='question' && tile.territory===3)
      .sort((a,b)=>hexDistance(b,world.origin)-hexDistance(a,world.origin))[0];
    expect(goal).toBeDefined();
    expect(hexDistance(goal!,world.origin)).toBeGreaterThan(12);
    const route=findGardenRoute(world,world.origin,goal!,tile=>tile.kind!=='decoration');
    expect(route).not.toBeNull();
    expect(route![0]).toEqual(world.origin);
    expect(route![route!.length-1]).toEqual({q:goal!.q,r:goal!.r});
    expect(route!.length).toBeGreaterThan(12);
    const byKey=new Map(world.tiles.map(tile=>[key(tile),tile]));
    let crossings=0;
    for (let i=1;i<route!.length;i++) {
      const from=route![i-1],to=route![i];
      const a=byKey.get(key(from)),b=byKey.get(key(to));
      if (a && b && a.territory!==b.territory) {
        crossings++;
        expect(to.bridge,`bank crossing ${key(from)} to ${key(to)} should be marked as a bridge`).toBe(true);
        expect(world.edges.some(edge=>(edge.a===key(from) && edge.b===key(to)) || (edge.b===key(from) && edge.a===key(to))
          ? edge.water && edge.bridge : false)).toBe(true);
      }
      if (to.bridge) expect(world.edges.some(edge=>(edge.a===key(from) && edge.b===key(to))
        || (edge.b===key(from) && edge.a===key(to)) ? edge.water && edge.bridge : false)).toBe(true);
    }
    expect(crossings).toBeGreaterThan(0);
  });

  it('keeps decorative streams navigable', () => {
    const world=generateGardenWorld({seed:2026,questions:realQuestions,schedule:realSchedule});
    const byKey=new Map(world.tiles.map(tile=>[key(tile),tile]));
    const streams=world.edges.filter(edge=>edge.stream);
    expect(streams.length).toBeGreaterThan(0);
    for (const stream of streams) {
      expect(stream.water).toBe(false);
      expect(findGardenRoute(world,byKey.get(stream.a)!,byKey.get(stream.b)!)).toEqual([
        {q:byKey.get(stream.a)!.q,r:byKey.get(stream.a)!.r},
        {q:byKey.get(stream.b)!.q,r:byKey.get(stream.b)!.r},
      ]);
    }
  });

  it('reaches every region over land and bridges across several seeds', () => {
    for (const seed of [1, 3, 42, 2026, 791]) {
      const world=generateGardenWorld({seed,questions:realQuestions,schedule:realSchedule});
      const regions=new Map(world.tiles.filter(tile=>tile.question).map(tile=>[tile.region!,tile]));
      expect(regions.size).toBeGreaterThan(0);
      for (const [region,tile] of regions) {
        expect(findGardenRoute(world,world.origin,tile,cell=>cell.kind!=='decoration'),
          `seed ${seed}, region ${region} should be reachable`).not.toBeNull();
      }
    }
  });
});
