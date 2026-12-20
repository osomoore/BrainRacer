import { describe, expect, it } from 'vitest';
import { Rng } from '../../../src/core/rng';
import { HORSE, MATH, RIDE } from '../config';
import { decoysFor } from './arithmetic';
import { createHorse, speedForHorse, type Horse } from './horse';
import { Ranch, type RanchCommand } from './ranch';
import { inView, type Viewport } from './view';
import type { WorldLayout } from './worldGen';

const WORLD: WorldLayout = {
  width: 6000, height: 6000, rocks: [], cacti: [], cliffs: [],
  spawns: [{ x: 2400, y: 3000 }, { x: 4600, y: 3000 }],
};
const IDLE: RanchCommand = {
  move: { turn: 0, throttle: 0 }, stick: { x: 0, y: 0 }, cycle: false, lasso: false, release: false,
};
const ADD = { op: 'add', difficulty: 'easy', score: 0, autoTarget: false } as const;
const SUBTRACT = { ...ADD, op: 'subtract' } as const;
const DT = 1 / 30;

function views(ranch: Ranch): Viewport[] {
  return ranch.riders.map(({ state }) => ({
    center: { x: state.x + 290, y: state.y }, rotation: -Math.PI / 2, zoom: 1.15, width: 960, height: 1080,
  }));
}

function step(ranch: Ranch, index = 0, command: RanchCommand = IDLE, dt = DT) {
  return ranch.step(ranch.riders.map((_, i) => i === index ? command : IDLE), views(ranch), dt);
}

function approach(ranch: Ranch, horse: Horse, index: number): void {
  const { state } = ranch.riders[index];
  horse.x = state.x + 151;
  horse.y = state.y;
  horse.mode = 'graze';
  horse.angle = 0;
  horse.timer = 60;
  horse.targetable = true;
}

function catchInRange(ranch: Ranch, horse: Horse, index = 0): void {
  approach(ranch, horse, index);
  step(ranch);
  const throttle = Math.min(1, speedForHorse(horse.number, HORSE) * HORSE.fleeSpeedMult / RIDE.maxSpeed + 0.06);
  const chase = { ...IDLE, move: { turn: 0, throttle } };
  step(ranch, index, { ...chase, tap: { x: horse.x, y: horse.y }, lasso: true });
  expect(ranch.riders[index].tug?.horseId).toBe(horse.id);
  for (let i = 0; i < 100 && ranch.riders[index].tug; i++) step(ranch, index, chase);
  expect(ranch.riders[index].tug).toBeNull();
}

function ambient(ranch: Ranch, number: number): Horse {
  const existing = ranch.horses.find((horse) => horse.supplyFor === null && horse.number === number);
  if (existing) return existing;
  const horse = createHorse(new Rng(number), -number, number, WORLD.spawns[0], HORSE);
  ranch.horses.push(horse);
  return horse;
}

describe('Number Ranch gameplay', () => {
  it('creates a seeded global herd from the union of both operand pools', () => {
    const setups = [ADD, { ...ADD, op: 'multiply', difficulty: 'hard' }] as const;
    const a = new Ranch(WORLD, 52, setups, 5);
    const b = new Ranch(WORLD, 52, setups, 5);
    expect(a.horses).toHaveLength(HORSE.ambientCount);
    expect(a.horses).toEqual(b.horses);
    expect(a.horses.every((h) => h.number >= 1 && h.number <= 12)).toBe(true);
    expect(a.horses.some((h) => h.number > 10)).toBe(true);
    step(a);
    step(b);
    expect(a.horses).toEqual(b.horses);
  });

  it('locks subtraction, spawns the answer and decoys offscreen, bounces a wrong catch and unloads only in town', () => {
    const ranch = new Ranch(WORLD, 8, [SUBTRACT, ADD], 1);
    catchInRange(ranch, ambient(ranch, 3));
    catchInRange(ranch, ambient(ranch, 8));
    const rider = ranch.riders[0];
    expect(rider.equation).toMatchObject({ a: 8, b: 3, answer: 5, banked: [] });
    expect(ranch.riders[1].equation.a).toBeNull();
    const supply = ranch.horses.filter((horse) => horse.supplyFor === 0);
    expect(supply.map((h) => h.number)).toEqual([5, ...decoysFor(5, MATH.decoyOffsets, MATH.maxHorseNumber)]);
    expect(supply.every((horse) => !inView(views(ranch)[0], horse))).toBe(true);
    const decoy = supply[1];
    catchInRange(ranch, decoy);
    expect(decoy.mode).toBe('escape');
    expect(rider.equation.answer).toBe(5);
    expect(rider.award).toBeNull();

    catchInRange(ranch, supply[0]);
    expect(rider.award?.points).toBe(1);
    expect(rider.score).toBe(0);
    expect(rider.equation.banked).toHaveLength(1);
    expect(ranch.townDirection(rider, views(ranch)[0])).not.toBeNull();
    expect(ranch.horses.some((horse) => horse.supplyFor === 0)).toBe(false);
    Object.assign(rider.state, ranch.town, { speed: 0 });
    expect(step(ranch)).toEqual([{ rider: 0, points: 1 }]);
    expect(rider.equation.banked).toHaveLength(0);
    expect(rider.score).toBe(1);
    expect(ranch.townDirection(rider, views(ranch)[0])).toBeNull();
    expect(step(ranch)).toEqual([]);
  });

  it('releases the most recent subtraction catch and preserves the first pick', () => {
    const ranch = new Ranch(WORLD, 21, [SUBTRACT], 5);
    catchInRange(ranch, ambient(ranch, 3));
    catchInRange(ranch, ambient(ranch, 8));
    const ids = new Set(ranch.horses.map(({ id }) => id));
    step(ranch, 0, { ...IDLE, release: true });
    expect(ranch.riders[0].equation).toMatchObject({ a: 3, b: null, answer: null });
    expect(ranch.horses.find(({ id }) => !ids.has(id))).toMatchObject({ number: 8, mode: 'escape' });
    expect(ranch.horses.every((horse) => horse.supplyFor === null)).toBe(true);
    step(ranch, 0, { ...IDLE, release: true });
    expect(ranch.riders[0].equation.a).toBe(3);
  });

  it('spawns a zero answer and makes high partner numbers unavailable as operands', () => {
    const ranch = new Ranch(WORLD, 4, [SUBTRACT, { ...ADD, difficulty: 'hard' }], 5);
    const high = ambient(ranch, 45);
    approach(ranch, high, 0);
    step(ranch);
    step(ranch, 0, { ...IDLE, tap: { x: high.x, y: high.y }, lasso: true });
    expect(ranch.riders[0].tug).toBeNull();
    catchInRange(ranch, ambient(ranch, 4));
    catchInRange(ranch, ambient(ranch, 4));
    expect(ranch.riders[0].equation.answer).toBe(0);
    expect(ranch.horses.some((horse) => horse.supplyFor === 0 && horse.number === 0)).toBe(true);
    expect(ranch.horses.length).toBeLessThanOrEqual(HORSE.ambientCount + 5);
  });

  it('replenishes an answer the other rider catches in the shared world', () => {
    const ranch = new Ranch(WORLD, 15, [ADD, ADD], 5);
    catchInRange(ranch, ambient(ranch, 1));
    catchInRange(ranch, ambient(ranch, 2));
    const answer = ranch.horses.find((horse) => horse.supplyFor === 0 && horse.number === 3)!;
    catchInRange(ranch, answer, 1);
    step(ranch);
    expect(ranch.riders[1].equation.a).toBe(3);
    expect(ranch.riders[0].equation.answer).toBe(3);
    const replacement = ranch.horses.find((horse) => horse.supplyFor === 0 && horse.number === 3);
    expect(replacement?.id).toBeDefined();
    expect(replacement?.id).not.toBe(answer.id);
    expect(inView(views(ranch)[0], replacement!)).toBe(false);
  });

  it('snaps the rope when the rider stays back and temporarily prevents recapture', () => {
    const ranch = new Ranch(WORLD, 27, [ADD], 5);
    const horse = ambient(ranch, 6);
    approach(ranch, horse, 0);
    const rider = ranch.riders[0];
    step(ranch);
    step(ranch, 0, { ...IDLE, lasso: true, tap: { x: horse.x, y: horse.y } });
    expect(rider.tug).not.toBeNull();
    for (let i = 0; i < 150 && rider.tug; i++) step(ranch);
    expect(rider.tug).toBeNull();
    expect(horse).toMatchObject({ ropeOwner: null, mode: 'escape', targetable: false });
    expect(rider.equation.a).toBeNull();
  });
});
