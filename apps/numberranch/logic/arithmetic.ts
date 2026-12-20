/**
 * Arithmetic rules (pure, Phaser-free). The pedagogically load-bearing half of Number Ranch:
 * what a horse's number may be, what an equation's answer is, and what completing it pays.
 * See docs/NUMBER_RANCH.md decisions 5, 8, 9 and 10.
 */
import type { Op } from './types';

export interface OperandRange { min: number; max: number }

/**
 * Subtraction auto-orders so the answer is never negative (decision 5): picking 3 then 8 reads as
 * "8 - 3", rather than rejecting the catch and punishing a kid for catching in the wrong order.
 * Addition and multiplication keep the order they were caught in — they commute, and preserving the
 * order the player built is less confusing than silently rearranging it.
 */
export function orderOperands(op: Op, a: number, b: number): [number, number] {
  if (op === 'subtract' && b > a) return [b, a];
  return [a, b];
}

/** The answer an equation's third horse must carry. Assumes operands are already ordered. */
export function answerFor(op: Op, a: number, b: number): number {
  switch (op) {
    case 'add': return a + b;
    case 'subtract': return a - b;
    case 'multiply': return a * b;
  }
}

/**
 * Points for a completed equation, from the OPERANDS and never the answer (decision 8), banded by
 * the larger operand: both under 10 pays 1, under 20 pays 2, under 30 pays 3, and so on.
 *
 * This deliberately pays multiplication modestly — 9 x 9 scores 1, the same as 2 + 3. That is the
 * specified behaviour and is not to be "fixed" without the user asking.
 */
export function pointsFor(a: number, b: number, scoreBand: number): number {
  return Math.floor(Math.max(a, b) / scoreBand) + 1;
}

/**
 * The numbers wild horses may carry for a given operation and difficulty. Horse numbers are global
 * in a shared two-player world (decision 10), so callers union this across both players' settings
 * rather than labelling the same horse differently per player.
 */
export function operandPool(range: OperandRange): number[] {
  const out: number[] = [];
  for (let n = range.min; n <= range.max; n++) out.push(n);
  return out;
}

/** Union of several operand pools, ascending and deduplicated — the ambient horse population. */
export function unionPools(...pools: readonly (readonly number[])[]): number[] {
  const seen = new Set<number>();
  for (const pool of pools) for (const n of pool) seen.add(n);
  return [...seen].sort((x, y) => x - y);
}

/**
 * Near-miss numbers to spawn alongside an answer horse (decision 2), so finding the answer takes a
 * real look rather than spotting the only new horse on the hill. Never includes the answer itself,
 * never goes below 1, and never exceeds what a horse can carry.
 */
export function decoysFor(answer: number, offsets: readonly number[], maxHorseNumber: number): number[] {
  const out: number[] = [];
  for (const offset of offsets) {
    const n = answer + offset;
    if (n < 1 || n > maxHorseNumber || n === answer || out.includes(n)) continue;
    out.push(n);
  }
  return out;
}
