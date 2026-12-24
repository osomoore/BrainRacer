import { describe, expect, it } from 'vitest';
import { Rng } from '../../../src/core/rng';
import { HORSE, LASSO, MATH, PASTURE_VIEW, RIDE } from '../config';
import { decoysFor } from './arithmetic';
import { createHorse, type Horse } from './horse';
import { inThrowRange } from './lasso';
import { DEFAULT_RIDE_TWEAKS } from './rideTweaks';
import { Ranch, type RanchCommand } from './ranch';
import { inView, type Viewport } from './view';
import type { WorldLayout } from './worldGen';
import { emptyHerdLedger, habitatHorse } from './habitatHerd';
import { createExpandedTerrain } from './expandedTerrain';
import { generateTerrain } from './proceduralTerrain';
import type { WorldProgress } from './worldSave';
import { TOWN_LAYOUT } from './townLayout';

const WORLD: WorldLayout = {
  width: 6000, height: 6000, rocks: [], cacti: [], cliffs: [],
  spawns: [{ x: 2400, y: 3000 }, { x: 4600, y: 3000 }],
};
const IDLE: RanchCommand = {
  move: { turn: 0, throttle: 0 }, lasso: false, release: false,
};
const ADD = { op: 'add', difficulty: 'easy', score: 0 } as const;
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

function catchInRange(ranch: Ranch, horse: Horse, index = 0, settle = true): void {
  approach(ranch, horse, index);
  step(ranch, index, { ...IDLE, touch: { targetId: horse.id } });
  step(ranch, index, { ...IDLE, touch: { action: 'lasso' } });
  for (let i = 0; i < 30 && !ranch.riders[index].tug; i++) step(ranch);
  expect(ranch.riders[index].tug?.horseId).toBe(horse.id);
  for (let i = 0; i < 100 && ranch.riders[index].tug; i++) {
    ranch.riders[index].state.x = horse.x - 100;
    ranch.riders[index].state.y = horse.y;
    step(ranch, index);
  }
  expect(ranch.riders[index].tug).toBeNull();
  if (settle) {
    for (let i = 0; i < 60 && ranch.riders[index].catchStop; i++) step(ranch);
  }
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

  it('uses the optional ambient horse count for initial fill and replenishment', () => {
    const ranch = new Ranch(WORLD, 521, [ADD], 5, 4);
    expect(ranch.horses.filter((horse) => horse.supplyFor === null)).toHaveLength(4);
    ranch.horses.splice(0, 1);
    step(ranch);
    expect(ranch.horses.filter((horse) => horse.supplyFor === null)).toHaveLength(4);
  });

  it('keeps a visible phone horse selection and auto-steers toward lasso range', () => {
    const ranch = new Ranch(WORLD, 39, [ADD], 5);
    const horse = ambient(ranch, 4);
    horse.x = ranch.riders[0].state.x + 700;
    horse.y = ranch.riders[0].state.y;
    const touch: RanchCommand = { ...IDLE, touch: { targetId: horse.id } };
    step(ranch, 0, touch);
    expect(ranch.riders[0].targetId).toBe(horse.id);
    expect(ranch.riders[0].state.speed).toBeGreaterThan(0);
    for (let i = 0; i < 100 && !inThrowRange(ranch.riders[0].state, horse); i++) step(ranch, 0, { ...IDLE, touch: {} });
    expect(inThrowRange(ranch.riders[0].state, horse)).toBe(true);
    step(ranch, 0, { ...IDLE, touch: { action: 'lasso' } });
    for (let i = 0; i < 30 && !ranch.riders[0].tug; i++) step(ranch, 0, { ...IDLE, touch: {} });
    expect(ranch.riders[0].tug?.horseId).toBe(horse.id);
  });

  it('rejects an initially selected horse that is outside the current viewport', () => {
    const ranch = new Ranch(WORLD, 40, [ADD], 5);
    const horse = ambient(ranch, 4);
    horse.x = ranch.riders[0].state.x + 1100;
    horse.y = ranch.riders[0].state.y;
    step(ranch, 0, { ...IDLE, touch: { targetId: horse.id } });
    expect(ranch.riders[0].targetId).toBeNull();
    expect(ranch.riders[0].state.speed).toBe(0);
  });

  it('allows a visible touch selection beyond the desktop auto-target radius', () => {
    const ranch = new Ranch(WORLD, 401, [ADD], 5);
    const horse = ambient(ranch, 4);
    horse.x = ranch.riders[0].state.x + 1000;
    horse.y = ranch.riders[0].state.y;
    const view: Viewport = { center: { ...ranch.riders[0].state }, rotation: 0, zoom: 0.5, width: 3000, height: 3000 };
    expect(Math.hypot(horse.x - ranch.riders[0].state.x, horse.y - ranch.riders[0].state.y)).toBeGreaterThan(850);
    ranch.step([ { ...IDLE, touch: { targetId: horse.id } } ], [view], DT);
    expect(ranch.riders[0].targetId).toBe(horse.id);
  });

  it('accepts world-coordinate ground destinations while the corral is full', () => {
    const ranch = new Ranch(WORLD, 41, [ADD], 1);
    const rider = ranch.riders[0];
    rider.equation = { ...rider.equation, banked: [{ a: 1, b: 2, answer: 3, points: 1 }] };
    const destination = { x: rider.state.x + 700, y: rider.state.y };
    step(ranch, 0, { ...IDLE, touch: { destination } });
    expect(rider.destination).toEqual(destination);
    expect(rider.state.speed).toBeGreaterThan(0);
    step(ranch, 0, { ...IDLE, touch: { destination: null } });
    expect(rider.destination).toBeNull();
  });

  it('ignores phone horse selection with a full corral and releases a tug without undoing a catch', () => {
    const ranch = new Ranch(WORLD, 42, [ADD], 1);
    const rider = ranch.riders[0];
    const horse = ambient(ranch, 4);
    horse.x = rider.state.x + 150;
    horse.y = rider.state.y;
    rider.equation = { ...rider.equation, banked: [{ a: 1, b: 2, answer: 3, points: 1 }] };
    step(ranch, 0, { ...IDLE, touch: { targetId: horse.id } });
    expect(rider.targetId).toBeNull();
    rider.equation = { ...rider.equation, banked: [], a: 4 };
    horse.ropeOwner = 0;
    horse.mode = 'roped';
    rider.tug = { horseId: horse.id, progress: 0.5, pullRequested: false, jerkTimeLeft: 0, jerkRemainingPx: 0 };
    rider.caughtNumbers.push(4);
    step(ranch, 0, { ...IDLE, touch: { action: 'release' } });
    expect(rider.tug).toBeNull();
    expect(rider.caughtNumbers).toEqual([4]);
    expect(rider.equation.a).toBe(4);
    expect(horse).toMatchObject({ ropeOwner: null, mode: 'escape' });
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
    const deposit = step(ranch)[0];
    expect(deposit).toMatchObject({ rider: 0, points: 1, horses: [{ number: 3 }, { number: 8 }, { number: 5 }] });
    expect(deposit.horses.every((horse) => horse.lookId > 0 && horse.seed >= 0)).toBe(true);
    expect(rider.equation.banked).toHaveLength(0);
    expect(rider.score).toBe(1);
    expect(ranch.townDirection(rider, views(ranch)[0])).toBeNull();
    expect(step(ranch)).toEqual([]);
  });

  it.each([
    { op: 'add', a: 62, b: 59, answer: 121, points: 7 },
    { op: 'multiply', a: 11, b: 11, answer: 121, points: 2 },
    { op: 'subtract', a: 4, b: 4, answer: 0, points: 1 },
  ] as const)('banks $a $op $b while keeping only catalog numbers as trip picks', ({ op, a, b, answer, points }) => {
    const ranch = new Ranch(WORLD, 23, [{ ...ADD, op, difficulty: 'hard' }], 1, 0);
    // Future addition ranges can generate operands above 50. Exercise that rule directly.
    const allowed = ranch.riders[0].operandNumbers as Set<number>;
    allowed.add(a);
    allowed.add(b);
    catchInRange(ranch, ambient(ranch, a));
    catchInRange(ranch, ambient(ranch, b));
    expect(ranch.riders[0].equation.answer).toBe(answer);
    const answerHorse = ranch.horses.find(horse => horse.supplyFor === 0 && horse.number === answer)!;
    catchInRange(ranch, answerHorse);
    Object.assign(ranch.riders[0].state, ranch.town, { speed: 0 });
    const deposit = step(ranch)[0];
    expect(deposit.points).toBe(points);
    expect(deposit.horses.map(horse => horse.number)).toEqual([a, b]);
  });

  it('releases the most recent subtraction catch and preserves the first pick', () => {
    const ranch = new Ranch(WORLD, 21, [SUBTRACT], 5);
    catchInRange(ranch, ambient(ranch, 3));
    catchInRange(ranch, ambient(ranch, 8));
    const ids = new Set(ranch.horses.map(({ id }) => id));
    step(ranch, 0, { ...IDLE, drop: true });
    expect(ranch.riders[0].equation).toMatchObject({ a: 3, b: null, answer: null });
    expect(ranch.horses.find(({ id }) => !ids.has(id))).toMatchObject({ number: 8, mode: 'escape' });
    expect(ranch.horses.every((horse) => horse.supplyFor === null)).toBe(true);
    step(ranch, 0, IDLE);
    expect(ranch.riders[0].equation.a).toBe(3);
  });

  it('spawns a zero answer and makes high partner numbers unavailable as operands', () => {
    // ambientCount 0: an empty herd so the only horse in the rider's throw cone is `high`.
    const ranch = new Ranch(WORLD, 4, [SUBTRACT, { ...ADD, difficulty: 'hard' }], 5, 0);
    const high = ambient(ranch, 45);
    approach(ranch, high, 0);
    step(ranch);
    step(ranch, 0, { ...IDLE, lasso: true });
    expect(ranch.riders[0].tug).toBeNull();
    // No cooldown after a miss (decision 21) — release and the next throw works immediately.
    step(ranch, 0, { ...IDLE, lasso: false });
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

  it('allows the next throw to re-rope the same horse after a snapped rope', () => {
    const ranch = new Ranch(WORLD, 27, [ADD], 5);
    const horse = ambient(ranch, 6);
    approach(ranch, horse, 0);
    const rider = ranch.riders[0];
    step(ranch);
    step(ranch, 0, { ...IDLE, lasso: true });
    for (let i = 0; i < 30 && !rider.tug; i++) step(ranch);
    expect(rider.tug).not.toBeNull();
    for (let i = 0; i < 150 && rider.tug; i++) step(ranch);
    expect(rider.tug).toBeNull();
    expect(horse).toMatchObject({ ropeOwner: null, mode: 'escape', targetable: true });
    expect(rider.equation.a).toBeNull();
    // Put the rider back in reach without resetting the horse's escape state or advancing time.
    rider.state.x = horse.x - 160;
    rider.state.y = horse.y;
    rider.state.angle = 0;
    step(ranch, 0, { ...IDLE, lasso: true });
    expect(rider.throwing?.targetId).toBe(horse.id);
    for (let i = 0; i < 30 && !rider.tug; i++) step(ranch);
    expect(rider.tug?.horseId).toBe(horse.id);
  });

  it('freezes only the rider shopping in town and clears touch destinations', () => {
    const ranch = new Ranch(WORLD, 991, [ADD, ADD], 5);
    const destination = { x: ranch.riders[0].state.x + 800, y: ranch.riders[0].state.y };
    step(ranch, 0, { ...IDLE, touch: { destination }, inTown: true });
    expect(ranch.riders[0].destination).toBeNull();
    expect(ranch.riders[0].state.speed).toBe(0);
    step(ranch, 1, { ...IDLE, move: { turn: 0, throttle: 1 } });
    expect(ranch.riders[1].state.speed).toBeGreaterThan(0);
  });

  it('applies mount speed and reach modifiers and restores baseline when unset', () => {
    const ranch = new Ranch(WORLD, 992, [ADD], 5);
    const horse = ambient(ranch, 4);
    horse.x = ranch.riders[0].state.x + RIDE.radius + horse.radius + 400;
    horse.y = ranch.riders[0].state.y;
    expect(ranch.canLasso(0, horse)).toBe(false);
    ranch.setMountModifiers(0, { speed: 1.5, acceleration: 1, turning: 1, stamina: 1, braking: 1, reach: 1.5, grip: 1 });
    expect(ranch.canLasso(0, horse)).toBe(true);
    step(ranch, 0, { ...IDLE, move: { turn: 0, throttle: 1 } });
    expect(ranch.riders[0].state.speed).toBeGreaterThan(0);
    ranch.setMountModifiers(0, undefined);
    expect(ranch.canLasso(0, horse)).toBe(false);
  });

  it('toggles gallop, drains at partial input, and requires a new press after exhaustion', () => {
    const ranch = new Ranch({ ...WORLD, width: 30_000 }, 993, [ADD], 5, 0);
    const rider = ranch.riders[0];
    const full = { ...IDLE, direction: { x: 1, y: 0 } };
    const partial = { ...IDLE, gallop: true, direction: { x: 0.4, y: 0 } };
    step(ranch, 0, full);
    for (let i = 0; i < 30; i++) step(ranch, 0, { ...full, gallop: true });
    expect(rider.galloping).toBe(true);
    expect(rider.state.speed).toBe(RIDE.maxSpeed);
    step(ranch, 0, partial);
    expect(rider.state.speed).toBe(RIDE.maxSpeed);
    for (let i = 0; i < 217 && rider.galloping; i++) step(ranch, 0, partial);
    expect(rider.galloping).toBe(false);
    expect(rider.stamina).toBe(0);
    for (let i = 0; i < 120; i++) step(ranch, 0, { ...full, gallop: true });
    expect(rider.stamina).toBeGreaterThan(0.5);
    expect(rider.galloping).toBe(false);
    expect(rider.state.speed).toBe(RIDE.maxSpeed * 0.7);
    rider.stamina = 0.1;
    step(ranch, 0, full);
    step(ranch, 0, { ...full, gallop: true });
    expect(rider.galloping).toBe(true);
  });

  it('lets a high-dexterity gallop jump a small prop while a low-dexterity mount stays blocked', () => {
    const propWorld: WorldLayout = { ...WORLD, rocks: [{ x: 2500, y: 3000, radius: 40 }] };
    const high = new Ranch(propWorld, 994, [ADD], 5, 0);
    const low = new Ranch(propWorld, 994, [ADD], 5, 0);
    high.setMountModifiers(0, { speed: 1, acceleration: 1, turning: 1.2, stamina: 1, braking: 1, reach: 1, grip: 1 });
    low.setMountModifiers(0, { speed: 1, acceleration: 1, turning: 1, stamina: 1, braking: 1, reach: 1, grip: 1 });
    const gallop = { ...IDLE, direction: { x: 1, y: 0 } };
    for (let i = 0; i < 45; i++) { step(high, 0, gallop); step(low, 0, gallop); }
    expect(high.riders[0].state.x).toBeGreaterThan(2500 + 40 + RIDE.radius);
    expect(low.riders[0].state.x).toBeLessThan(2500);
  });

  it('applies live top speed and acceleration tweaks to the rider mount', () => {
    const tweaks = { ...DEFAULT_RIDE_TWEAKS, riderMaxSpeed: 300, riderAccel: 600 };
    const ranch = new Ranch(WORLD, 780, [ADD], 5, 0, tweaks);
    const command = { ...IDLE, direction: { x: 1, y: 0 } };
    step(ranch, 0, command);
    expect(ranch.riders[0].state.speed).toBeCloseTo(600 * DT);
    for (let i = 0; i < 18; i++) step(ranch, 0, command);
    expect(ranch.riders[0].state.speed).toBe(210);
    tweaks.riderMaxSpeed = 400;
    tweaks.riderAccel = 900;
    step(ranch, 0, command);
    expect(ranch.riders[0].state.speed).toBeCloseTo(210 + 900 * DT);
  });

  it('shows an outbound throw before capture, then uses live throw-duration and width tweaks', () => {
    const tweaks = { ...DEFAULT_RIDE_TWEAKS, throwDurationSec: 1.1, loopRadius: 5 };
    const ranch = new Ranch(WORLD, 781, [ADD], 5, 0, tweaks);
    const rider = ranch.riders[0];
    const horse = ambient(ranch, 4);
    horse.x = rider.state.x + 300;
    horse.y = rider.state.y + horse.radius + 4;
    horse.mode = 'graze'; horse.timer = 60;
    step(ranch);
    step(ranch, 0, { ...IDLE, lasso: true });
    expect(rider.tug).toBeNull();
    expect(rider.throwing).toMatchObject({ progress: expect.any(Number), returning: false, distance: expect.any(Number) });
    expect(rider.throwing!.progress).toBeLessThan(0.1);

    // The same object is read each frame: changing duration takes effect on the in-flight throw.
    tweaks.throwDurationSec = 0.1;
    for (let i = 0; i < 5 && !rider.tug; i++) step(ranch);
    expect(rider.tug?.horseId).toBe(horse.id);
  });

  it('keeps the outbound loop on its world ray and B retracts continuously to the moving rider', () => {
    const ranch = new Ranch(WORLD, 786, [ADD], 5, 0);
    const rider = ranch.riders[0];
    step(ranch);
    step(ranch, 0, { ...IDLE, lasso: true });
    const flight = rider.throwing!;
    const origin = { x: rider.state.x, y: rider.state.y };
    for (let i = 0; i < 5; i++) step(ranch);
    const beforeTurn = { x: flight.tipX, y: flight.tipY };
    rider.state.x += 180; rider.state.y += 90; rider.state.angle = Math.PI / 2;
    step(ranch);
    expect(flight.tipX).toBeCloseTo(origin.x + flight.rope.dirX * flight.distance * flight.progress);
    expect(flight.tipY).toBeCloseTo(origin.y + flight.rope.dirY * flight.distance * flight.progress);
    expect(Math.hypot(flight.tipX - beforeTurn.x, flight.tipY - beforeTurn.y)).toBeLessThan(40);

    step(ranch, 0, { ...IDLE, release: true });
    expect(flight.returning).toBe(true);
    const beforeRetract = Math.hypot(flight.tipX - rider.state.x, flight.tipY - rider.state.y);
    step(ranch, 0, { ...IDLE, release: true });
    const afterRetract = Math.hypot(flight.tipX - rider.state.x, flight.tipY - rider.state.y);
    expect(afterRetract).toBeLessThan(beforeRetract);
    expect(beforeRetract - afterRetract).toBeLessThanOrEqual(flight.rope.range / DEFAULT_RIDE_TWEAKS.throwDurationSec * DT + 1);
  });

  it('starts a smooth return when rider motion pushes an unfinished cast past live rope reach', () => {
    const ranch = new Ranch(WORLD, 787, [ADD], 5, 0);
    const rider = ranch.riders[0];
    step(ranch);
    step(ranch, 0, { ...IDLE, lasso: true });
    const flight = rider.throwing!;
    for (let i = 0; i < 4; i++) step(ranch);
    const before = { x: flight.tipX, y: flight.tipY, progress: flight.progress };
    rider.state.x -= LASSO.rangePx + 100;
    step(ranch);
    expect(flight.returning).toBe(true);
    expect(flight.progress).toBeLessThan(1);
    expect(flight.tipX).toBeCloseTo(before.x);
    expect(flight.tipY).toBeCloseTo(before.y);
  });

  it('a new throw replaces a pending miss animation immediately', () => {
    const ranch = new Ranch(WORLD, 782, [ADD], 5, 0);
    const rider = ranch.riders[0];
    step(ranch);
    step(ranch, 0, { ...IDLE, lasso: true });
    expect(rider.throwing).not.toBeNull();
    step(ranch, 0, { ...IDLE, lasso: false });
    const horse = ambient(ranch, 4);
    horse.x = rider.state.x + 240;
    horse.y = rider.state.y;
    horse.mode = 'graze'; horse.timer = 60;
    step(ranch, 0, { ...IDLE, lasso: true });
    expect(rider.throwing?.targetId).toBe(horse.id);
    for (let i = 0; i < 30 && !rider.tug; i++) step(ranch);
    expect(rider.tug?.horseId).toBe(horse.id);
  });

  it('ropes a moving teen horse along the flight path after it passes the original aim point', () => {
    const ranch = new Ranch(WORLD, 786, [{ ...ADD, difficulty: 'medium' }], 5, 0);
    const rider = ranch.riders[0];
    const horse = ambient(ranch, 16);
    const start = rider.state.x + 230;
    Object.assign(horse, { x: start, y: rider.state.y, tx: start + 1000, ty: rider.state.y,
      speed: 290, mode: 'flee', timer: 2, angle: 0 });
    step(ranch);
    step(ranch, 0, { ...IDLE, lasso: true });
    for (let i = 0; i < 20 && !rider.tug; i++) step(ranch);
    expect(horse.x - start).toBeGreaterThan(75);
    expect(rider.tug?.horseId).toBe(horse.id);
  });

  it('a jerk hauls the horse toward the rider over several frames, never in one step', () => {
    const ranch = new Ranch(WORLD, 79, [ADD], 5, 0);
    const rider = ranch.riders[0];
    const horse = ambient(ranch, 1);
    horse.x = rider.state.x + (LASSO.fillRangePx + LASSO.holdRangePx) / 2; // hold band: no passive fill/drain
    horse.y = rider.state.y;
    horse.mode = 'graze'; horse.angle = 0; horse.timer = 60; horse.targetable = true;
    step(ranch); // arm the button (it starts "held" so the next press edge-triggers)
    step(ranch, 0, { ...IDLE, lasso: true });
    for (let i = 0; i < 30 && !rider.tug; i++) step(ranch);
    expect(rider.tug?.horseId).toBe(horse.id);
    step(ranch, 0, { ...IDLE, lasso: false });

    const startDistance = Math.hypot(horse.x - rider.state.x, horse.y - rider.state.y);
    step(ranch, 0, { ...IDLE, lasso: true }); // a jerk: tug.pullRequested consumed this frame
    const afterOneFrame = Math.hypot(horse.x - rider.state.x, horse.y - rider.state.y);
    expect(afterOneFrame).toBeLessThan(startDistance); // it moved...
    expect(afterOneFrame).toBeGreaterThan(startDistance - LASSO.jerkDistancePx); // ...but not all at once
    let frames = 1;
    while (rider.tug && rider.tug.jerkTimeLeft > 0 && frames < 60) { step(ranch, 0, { ...IDLE, lasso: false }); frames++; }
    expect(frames).toBeGreaterThan(1); // the drag spans multiple frames
    const finalDistance = Math.hypot(horse.x - rider.state.x, horse.y - rider.state.y);
    expect(startDistance - finalDistance).toBeCloseTo(LASSO.jerkDistancePx, 0);
  });

  it('each jerk subtracts the configurable default cost from the bar and snaps when empty', () => {
    const ranch = new Ranch(WORLD, 80, [ADD], 5, 0);
    const rider = ranch.riders[0];
    // Comfortably inside the hold band even after a full 96px pull, so passive fill/drain never
    // kicks in and only the jerk's own cost is under test.
    const holdDistance = LASSO.holdRangePx - LASSO.jerkDistancePx / 2;
    const horse = ambient(ranch, 1);
    horse.x = rider.state.x + holdDistance;
    horse.y = rider.state.y;
    horse.mode = 'graze'; horse.angle = 0; horse.timer = 60; horse.targetable = true;
    step(ranch); // arm the button (it starts "held" so the next press edge-triggers)
    step(ranch, 0, { ...IDLE, lasso: true });
    for (let i = 0; i < 30 && !rider.tug; i++) step(ranch);
    expect(rider.tug?.horseId).toBe(horse.id);
    // Just under full: progress === 1 exactly is a won catch, not a "full bar" to spend down.
    const full = 1 - 1e-6;
    rider.tug!.progress = full;
    step(ranch, 0, { ...IDLE, lasso: false });

    const totalJerks = Math.ceil(full / LASSO.jerkCost);
    for (let jerk = 1; jerk <= totalJerks; jerk++) {
      step(ranch, 0, { ...IDLE, lasso: true }); // starts the jerk: cost is paid this frame
      if (jerk < totalJerks) {
        // The bar still has some left: the jerk just costs progress, the rope holds.
        expect(rider.tug?.progress).toBeCloseTo(full - jerk * LASSO.jerkCost, 5);
        step(ranch, 0, { ...IDLE, lasso: false });
        // Let the drag finish, then put the horse back in the hold band so only the cost (not
        // the distance-driven fill/drain) is what's under test for the next jerk.
        for (let i = 0; i < 60 && rider.tug?.jerkTimeLeft; i++) step(ranch, 0, { ...IDLE, lasso: false });
        const activeHorse = ranch.horses.find((h) => h.id === rider.tug?.horseId);
        if (activeHorse) { activeHorse.x = rider.state.x + holdDistance; activeHorse.y = rider.state.y; }
      } else {
        // The last jerk empties the bar in the same frame it starts: the rope snaps at once.
        expect(rider.tug).toBeNull();
      }
    }
    expect(rider.tug).toBeNull(); // the bar hit 0: the rope snapped
    expect(horse).toMatchObject({ ropeOwner: null, mode: 'escape' });
  });

  it('returns unchosen trip horses to the ambient herd with stable appearance and potential', () => {
    const ranch = new Ranch(WORLD, 993, [ADD], 5);
    const tripHorse = { number: 7, lookId: 777, seed: 123456 };
    const before = ranch.horses.filter((horse) => horse.supplyFor === null).length;
    ranch.returnTripHorses(0, [tripHorse], views(ranch));
    const returned = ranch.horses.find((horse) => horse.appearanceId === tripHorse.lookId);
    expect(returned).toMatchObject({ number: 7, supplyFor: null, appearanceId: 777, potentialSeed: 123456 });
    expect(returned?.id).not.toBe(tripHorse.lookId);
    expect(new Set(ranch.horses.map(horse => horse.id)).size).toBe(ranch.horses.length);
    expect(ranch.horses.filter((horse) => horse.supplyFor === null)).toHaveLength(before);
  });
});


describe('Number Ranch procedural world integration', () => {
  const seed = 7;
  function newWorld(difficulty: 'hard' | 'easy', capacity: number, count = 20, saved?: WorldProgress, mountNumber?: number) {
    const terrain = generateTerrain(seed);
    const [town] = terrain.towns;
    const progress = saved ?? { checkpoint: town.id, herd: emptyHerdLedger() };
    const ranch = new Ranch({ ...terrain, spawns: [...town.spawns] }, seed,
      [{ ...ADD, difficulty, mountNumber }], capacity, count, DEFAULT_RIDE_TWEAKS, [],
      { terrain, progress });
    return { ranch, terrain, progress };
  }

  it('puts an out-of-range horse into the next operand slot', () => {
    const { ranch } = newWorld('easy', 5, 0);
    catchInRange(ranch, ambient(ranch, 100));
    expect(ranch.riders[0].equation.a).toBe(100);
  });

  it('cannot start another equation with a full corral', () => {
    const { ranch } = newWorld('easy', 1, 0);
    const rider = ranch.riders[0];
    rider.equation = { ...rider.equation, banked: [{ a: 1, b: 2, answer: 3, points: 1 }] };
    const horse = ambient(ranch, 100);
    approach(ranch, horse, 0);
    step(ranch, 0, { ...IDLE, touch: { targetId: horse.id } });
    expect(rider.targetId).toBeNull();
  });

  it('banks completed horses away from town and preserves and releases unfinished catches', () => {
    const { ranch } = newWorld('hard', 5, 0);
    const rider = ranch.riders[0];
    catchInRange(ranch, ambient(ranch, 50));
    catchInRange(ranch, ambient(ranch, 50));
    catchInRange(ranch, ranch.horses.find(horse => horse.supplyFor === 0 && horse.number === 100)!);
    catchInRange(ranch, ambient(ranch, 99));
    catchInRange(ranch, ambient(ranch, 100));
    const equation = rider.equation;
    const supply = ranch.horses.find(horse => horse.supplyFor === 0 && horse.number === 199);
    expect(supply).toBeDefined();
    const position = { x: rider.state.x, y: rider.state.y };
    const deposit = ranch.depositCompleted(0)!;
    expect(deposit.horses.map(horse => horse.number)).toEqual([50, 50, 100]);
    expect(rider.equation).toEqual({ ...equation, banked: [] });
    expect(rider.caughtNumbers).toEqual([99, 100]);
    expect(ranch.horses).toContain(supply);
    expect(rider.state).toMatchObject(position);
    step(ranch, 0, { ...IDLE, drop: true });
    expect(rider.equation).toMatchObject({ a: 99, b: null, answer: null });
  });

  it('credits the older request when either rider ropes a shared answer', () => {
    const terrain = generateTerrain(seed);
    const [town] = terrain.towns;
    const progress = { checkpoint: town.id, herd: emptyHerdLedger() };
    const catches: [number, number][] = [];
    const ranch = new Ranch({ ...terrain, spawns: [...town.spawns] }, seed,
      [ADD, { ...ADD, difficulty: 'hard' }], 5, 0, DEFAULT_RIDE_TWEAKS, [],
      { terrain, progress, onCatch: (player, number) => { catches.push([player, number]); } });
    Object.assign(ranch.riders[0].state, { x: town.x, y: town.y });
    Object.assign(ranch.riders[1].state, { x: town.x, y: town.y + 125 });
    catchInRange(ranch, ambient(ranch, 8), 1);
    catchInRange(ranch, ambient(ranch, 9), 1);
    catchInRange(ranch, ambient(ranch, 9), 0);
    catchInRange(ranch, ambient(ranch, 8), 0);
    expect(ranch.riders.map(rider => rider.equation.answer)).toEqual([17, 17]);

    const answer = ranch.horses.find(horse => horse.number === 17 && horse.supplyFor === 1)!;
    catchInRange(ranch, answer, 0);
    expect(ranch.riders.map(rider => rider.equation.answer)).toEqual([17, null]);
    expect(ranch.riders[1].equation.banked[0]?.answer).toBe(17);
    expect(catches.slice(-2)).toEqual([[0, 17], [1, 17]]);
    expect(ranch.horses.some(horse => horse.number === 17 && horse.supplyFor === 0)).toBe(true);
  });

  it('lets a flanking rider intercept a horse beyond the pursuing rider?s reach', () => {
    const terrain = generateTerrain(seed);
    const town = terrain.towns[0];
    const ranch = new Ranch({ ...terrain, spawns: [...town.spawns] }, seed, [ADD, ADD], 5, 0, DEFAULT_RIDE_TWEAKS, [],
      { terrain, progress: { checkpoint: town.id, herd: emptyHerdLedger() } });
    const [pursuer, flanker] = ranch.riders;
    const horse = ambient(ranch, 30);
    Object.assign(pursuer.state, { x: town.x - 550, y: town.y, angle: 0 });
    Object.assign(flanker.state, { x: town.x + 300, y: town.y, angle: Math.PI });
    Object.assign(horse, { x: town.x, y: town.y, tx: town.x + 1500, ty: town.y, mode: 'escape',
      timer: 4, speed: 280, vx: 280, angle: 0 });
    ranch.step([IDLE, IDLE], views(ranch), DT);
    expect(ranch.canLasso(0, horse)).toBe(false);
    expect(ranch.canLasso(1, horse)).toBe(true);
    ranch.step([{ ...IDLE, lasso: true }, { ...IDLE, lasso: true }], views(ranch), DT);
    for (let frame = 0; frame < 16 && !flanker.tug; frame++) ranch.step([IDLE, IDLE], views(ranch), DT);
    expect(pursuer.tug).toBeNull();
    expect(flanker.tug?.horseId).toBe(horse.id);
  });

  it('allows any seat to rope a supplied horse before answering, and only needed numbers while answering', () => {
    const terrain = generateTerrain(seed);
    const [town] = terrain.towns;
    const progress = { checkpoint: town.id, herd: emptyHerdLedger() };
    const ranch = new Ranch({ ...terrain, spawns: [...town.spawns] }, seed,
      [ADD, { ...ADD, difficulty: 'hard' }], 1, 0, DEFAULT_RIDE_TWEAKS, [], { terrain, progress });
    const easy = ranch.riders[0];
    const hard = ranch.riders[1];
    const shared = ambient(ranch, 19);
    shared.supplyFor = 1;
    expect(ranch.canTarget(0, shared)).toBe(true);
    expect(ranch.canTarget(1, shared)).toBe(true);
    easy.equation = { ...easy.equation, a: 2, b: 4, answer: 6 };
    expect(ranch.canTarget(0, shared)).toBe(false);
    expect(ranch.canTarget(1, shared)).toBe(true);
    expect(ranch.canTarget(0, ambient(ranch, 6))).toBe(true);
    hard.equation = { ...hard.equation, a: 8, b: 11, answer: 19 };
    expect(ranch.canTarget(0, shared)).toBe(true);
  });

  it('stops the catcher and preserves a partial trip in the corral', () => {
    const { ranch, terrain } = newWorld('easy', 5, 0);
    const rider = ranch.riders[0];
    const town = terrain.towns[0];
    Object.assign(rider.state, { x: town.x, y: town.y });
    const horse = ambient(ranch, 6);
    catchInRange(ranch, horse, 0, false);
    expect(rider.equation.a).toBe(6);
    const stop = rider.catchStop!;
    expect(stop.horse).toBe(horse);
    const stopped = { x: rider.state.x, y: rider.state.y };
    for (let frame = 0; frame < 20; frame++) step(ranch, 0, { ...IDLE, direction: { x: 1, y: 0 } });
    expect(rider.state).toMatchObject({ ...stopped, speed: 0, vx: 0, vy: 0 });
    expect(horse).toMatchObject({ ...stop.beside, vx: 0, vy: 0 });
    expect(Math.hypot(horse.x - stopped.x, horse.y - stopped.y)).toBeLessThan(130);
    Object.assign(rider.state, { x: town.x + TOWN_LAYOUT.corral.x, y: town.y + TOWN_LAYOUT.corral.y + 70 });
    expect(step(ranch)).toEqual([]);
    expect(rider.equation).toMatchObject({ a: 6, b: null, banked: [] });
    expect(step(ranch)).toEqual([]);
  });

  it('lets a fleeing horse gallop down the actual eastern perimeter instead of running into it', () => {
    const { ranch, terrain } = newWorld('easy', 5, 0);
    const horse = ambient(ranch, 19);
    const fenceX = terrain.width - 80;
    const y = 4150;
    Object.assign(horse, { x: fenceX - horse.radius - 18, y, tx: terrain.width + 500, ty: y,
      angle: 0, mode: 'escape', timer: 4, speed: 290 });
    Object.assign(ranch.riders[0].state, { x: fenceX - 400, y });
    for (let i = 0; i < 32; i++) step(ranch);
    expect(horse.x).toBeLessThanOrEqual(fenceX - horse.radius);
    expect(Math.abs(horse.y - y)).toBeGreaterThan(120);
    expect(Math.hypot(horse.vx, horse.vy)).toBeGreaterThan(200);
  });

  it('uses the live herd setting at gallop zoom and trims offscreen horses at closer zoom', () => {
    const terrain = generateTerrain(seed);
    const [town] = terrain.towns;
    const progress = { checkpoint: town.id, herd: emptyHerdLedger() };
    let preferred = 12;
    const ranch = new Ranch({ ...terrain, spawns: [...town.spawns] }, seed, [ADD], 5, preferred,
      DEFAULT_RIDE_TWEAKS, [], { terrain, progress, herdTarget: () => preferred });
    const view: Viewport = { center: { x: 6500, y: 1100 }, rotation: 0, width: 1600, height: 900,
      zoom: 900 / (PASTURE_VIEW.units * DEFAULT_RIDE_TWEAKS.zoomAtSpeed) };
    const advance = () => { for (let i = 0; i < 12; i++) ranch.step([IDLE], [view], DT); };
    advance();
    const gallopCount = ranch.horses.length;
    expect(gallopCount).toBeGreaterThan(9);
    expect(gallopCount).toBeLessThanOrEqual(preferred);
    view.zoom *= 1.5;
    advance();
    expect(ranch.horses.length).toBeLessThan(gallopCount);
    preferred = 5;
    advance();
    expect(ranch.horses.length).toBeLessThanOrEqual(3);
  });

  it('retains deterministic habitat occupants when reopening the same world', () => {
    const first = newWorld('easy', 5);
    const snapshot = (ranch: Ranch) => ranch.horses.map(({ x, y, number }) => ({ x, y, number }));
    const initial = snapshot(first.ranch);
    expect(initial.length).toBeGreaterThan(0);
    const another = newWorld('hard', 5);
    expect(snapshot(another.ranch)).toEqual(initial);
    const reopened = newWorld('hard', 5, 20, structuredClone(first.progress), 40);
    expect(snapshot(reopened.ranch)).toEqual(initial);
    const location = initial[0];
    const slotSpacing = 390;
    const id = `${Math.floor(location.x / slotSpacing) * slotSpacing}:${Math.floor(location.y / slotSpacing) * slotSpacing}`;
    expect(habitatHorse(seed, { ...location, id, region: first.terrain.regionAt(location.x, location.y) }, 0))
      .toBe(location.number);
  });
});

it('uses mount stamina while swimming and lets an exhausted mount paddle out', () => {
  const terrain = createExpandedTerrain(7, () => false, { regionSize: 50_000 });
  const spawn = { x: -22000, y: 1000 };
  expect(terrain.waterAt(spawn.x, spawn.y)).toBe('swim');
  const progress: WorldProgress = { checkpoint: 'scrubland', herd: emptyHerdLedger() };
  const ranch = new Ranch({ ...terrain, unbounded: true, spawns: [spawn] }, 7, [ADD], 5, 0, DEFAULT_RIDE_TWEAKS, [],
    { terrain, stream: terrain, progress });
  const command = { ...IDLE, direction: { x: 1, y: 0 } };
  for (let i = 0; i < 12; i++) step(ranch, 0, command);
  const rider = ranch.riders[0];
  expect(rider.state.x).toBeGreaterThan(spawn.x);
  expect(rider.stamina).toBeLessThan(1);
  expect(rider.galloping).toBe(false);
  rider.stamina = 0;
  const before = rider.state.x;
  for (let i = 0; i < 12; i++) step(ranch, 0, command);
  expect(rider.state.x).toBeGreaterThan(before);
  expect(rider.stamina).toBe(0);
});

it('regroups the second rider in an open spot and releases their rope without changing their equation', () => {
  const ranch = new Ranch(WORLD, 1, [ADD, ADD], 5, 0);
  const rider = ranch.riders[1];
  const equation = rider.equation;
  const horse = createHorse(new Rng(1), 999, 3, { x: rider.state.x + 100, y: rider.state.y }, HORSE);
  horse.ropeOwner = 1;
  horse.jerking = true;
  ranch.horses.push(horse);
  rider.tug = { horseId: horse.id, progress: .5, pullRequested: false, jerkTimeLeft: 0, jerkRemainingPx: 0 };
  ranch.regroupRider();
  expect(Math.hypot(rider.state.x - ranch.riders[0].state.x, rider.state.y - ranch.riders[0].state.y)).toBeLessThan(500);
  expect(rider.equation).toBe(equation);
  expect(rider.tug).toBeNull();
  expect(horse.ropeOwner).toBeNull();
  expect(horse.jerking).toBe(false);
});
