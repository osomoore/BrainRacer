import { describe, expect, it } from 'vitest';
import rawQuestions from '../../src/data/jbq.json';
import { JBQ_SCHEDULE } from '../../src/data/jbqSchedule';
import { canExpandFrom, currentWeekNewQuestions, findGardenRoute, generateGardenWorld, hexDistance, territoryForQuestion, type GardenQuestion, type ScheduleInput } from './world';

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

describe('garden world', () => {
  it('uses four calendar competition bands and review-week starter fallback', () => {
    expect(territoryForQuestion(questions[287])).toBe(0);
    expect(territoryForQuestion(questions[215])).toBe(1);
    expect(territoryForQuestion(questions[143])).toBe(2);
    expect(territoryForQuestion(questions[71])).toBe(3);
    expect(currentWeekNewQuestions(questions, schedule, new Date('2026-11-29T12:00:00Z')).map(q => q.id)).toEqual(
      questions.filter(q => q.id >= 193 && q.id <= 216 || q.id >= 417 && q.id <= 432 || q.id >= 545 && q.id <= 552).map(q => q.id),
    );
  });

  it('creates deterministic one-question hexes, a seven-hex house, and bridged connected territory water', () => {
    const a = generateGardenWorld({ seed: 7, questions, schedule, date: new Date('2026-11-29T12:00:00Z') });
    const b = generateGardenWorld({ seed: 7, questions, schedule, date: new Date('2026-11-29T12:00:00Z') });
    expect(a).toEqual(b);
    expect(a.tiles.filter(t => t.kind === 'question')).toHaveLength(576);
    expect(a.tiles.filter(t => t.kind === 'house')).toHaveLength(7);
    expect(new Set(a.tiles.map(t => `${t.q},${t.r}`)).size).toBe(a.tiles.length);
    expect(new Set(a.tiles.filter(t => t.question).map(t => t.question!.id)).size).toBe(576);
    expect(a.edges.some(e => e.water)).toBe(true);
    expect(a.edges.some(e => e.bridge)).toBe(true);
    const start = a.origin, end = a.tiles.find(t => t.kind === 'question' && t.territory === 3)!;
    expect(findGardenRoute(a, start, end)).not.toBeNull();
  });

  it('keeps each competition territory contiguous across multiple seeds', () => {
    for (const seed of [1, 9, 2026]) {
      const world = generateGardenWorld({ seed, questions, schedule, date: new Date('2026-11-29T12:00:00') });
      const questionTiles = world.tiles.filter(t => t.kind === 'question');
      for (let territory = 0; territory < 4; territory++) {
        const group = questionTiles.filter(t => t.territory === territory);
        expect(group).toHaveLength(144);
        const seen = new Set([`${group[0].q},${group[0].r}`]);
        const queue = [group[0]];
        while (queue.length) {
          const at = queue.pop()!;
          for (const next of group) {
            const k = `${next.q},${next.r}`;
            if (!seen.has(k) && Math.abs(at.q - next.q) + Math.abs(at.r - next.r) + Math.abs(at.q + at.r - next.q - next.r) === 2) { seen.add(k); queue.push(next); }
          }
        }
        expect(seen.size).toBe(group.length);
      }
    }
  });

  it('allows wilted tiles as route passages but not expansion sites', () => {
    const world = generateGardenWorld({ seed: 2, questions, schedule, date: new Date('2026-11-08T12:00:00Z') });
    const wilted = world.tiles.find(t => t.kind === 'question')!;
    expect(canExpandFrom(wilted, id => id === wilted.question!.id)).toBe(false);
    const path = findGardenRoute(world, world.origin, wilted, () => true);
    expect(path).not.toBeNull();
  });

  it('starts each real study week at a neutral tile beside a matching question without moving planted hexes', () => {
    for (const seed of [3,9,2026]) {
      const args = {seed,questions:rawQuestions as GardenQuestion[],schedule:JBQ_SCHEDULE};
      const tiles = generateGardenWorld(args).tiles;
      for (const week of JBQ_SCHEDULE.filter(row=>row.kind==='week')) {
        const world=generateGardenWorld({...args,date:new Date(week.date+'T12:00:00')});
        expect(world.tiles).toEqual(tiles);
        const start=world.tiles.find(tile=>hexDistance(tile,world.origin)===0);
        expect(start?.kind).toBe('entry');
        expect(world.tiles.some(tile=>tile.question && world.newQuestionIds.includes(tile.question.id)
          && hexDistance(tile,world.origin)===1)).toBe(true);
      }
    }
  });

  it('puts native plants on question hexes and leaves the rest of the map reachable before decorations unlock', () => {
    const world = generateGardenWorld({seed:184,questions:rawQuestions as GardenQuestion[],schedule:JBQ_SCHEDULE});
    const key = (tile: {q:number;r:number}) => `${tile.q},${tile.r}`;
    const walkable = new Set(world.tiles.filter(tile=>tile.kind!=='decoration').map(key));
    const byKey = new Map(world.tiles.map(tile=>[key(tile),tile]));
    const adjacency = new Map<string,string[]>();
    for (const edge of world.edges) {
      expect(hexDistance(byKey.get(edge.a)!,byKey.get(edge.b)!)).toBe(1);
      if (edge.water && !edge.bridge || !walkable.has(edge.a) || !walkable.has(edge.b)) continue;
      for (const [a,b] of [[edge.a,edge.b],[edge.b,edge.a]]) adjacency.set(a,[...(adjacency.get(a) ?? []),b]);
    }
    const reached = new Set<string>();
    const queue = [key(world.origin)];
    for (const id of queue) {
      if (reached.has(id)) continue;
      reached.add(id);
      queue.push(...(adjacency.get(id) ?? []));
    }
    expect(reached).toEqual(walkable);
    const questions = world.tiles.filter(tile=>tile.question);
    for (const tile of questions) expect(tile.plant?.kind).toBe(({10:'flower',20:'shrub',30:'tree'})[tile.question!.points]);
    const regions = new Set(questions.map(tile=>tile.question!.region));
    expect(new Set(world.tiles.filter(tile=>tile.kind==='decoration').map(tile=>tile.region))).toEqual(regions);
  });
});
