/**
 * The corral's equation state machine (pure, Phaser-free). Fill-as-you-catch per decision 1: each
 * tamed horse drops into the next slot, `[a] [op] [b] [=] [?]`, and a third catch that is not the
 * answer bounces out with no penalty beyond the lost catch. See docs/NUMBER_RANCH.md.
 */
import { answerFor, orderOperands, pointsFor } from './arithmetic';
import type { Op } from './types';

export interface BankedEquation {
  a: number;
  b: number;
  answer: number;
  points: number;
}

export interface EquationState {
  op: Op;
  /** First operand, or null while the slot is empty. */
  a: number | null;
  /** Second operand, or null while the slot is empty. Stored already ordered for subtraction. */
  b: number | null;
  /** The number the next catch must carry. Non-null exactly when both operands are locked. */
  answer: number | null;
  /** Equations completed since the last town trip. */
  banked: BankedEquation[];
}

export type CatchOutcome =
  /** The horse filled an operand slot. */
  | { kind: 'operand'; state: EquationState }
  /** Both operands are now locked; `answer` is what the player must go find. */
  | { kind: 'locked'; state: EquationState; answer: number }
  /** The equation completed and was banked. */
  | { kind: 'completed'; state: EquationState; banked: BankedEquation }
  /** Wrong answer: the horse bounces out and nothing changes. */
  | { kind: 'bounced'; state: EquationState };

export function emptyEquation(op: Op): EquationState {
  return { op, a: null, b: null, answer: null, banked: [] };
}

/** True once both operands are locked and the player is hunting a specific answer. */
export function isHunting(s: EquationState): boolean {
  return s.answer !== null;
}

/**
 * Apply a freshly tamed horse carrying `n`.
 *
 * Returns a new state rather than mutating, so the caller can diff it for HUD animation and so the
 * rules stay trivially testable.
 */
export function catchHorse(s: EquationState, n: number, scoreBand: number): CatchOutcome {
  if (s.a === null) {
    return { kind: 'operand', state: { ...s, a: n } };
  }

  if (s.b === null) {
    const [a, b] = orderOperands(s.op, s.a, n);
    const answer = answerFor(s.op, a, b);
    return { kind: 'locked', state: { ...s, a, b, answer }, answer };
  }

  if (n !== s.answer) {
    return { kind: 'bounced', state: s };
  }

  const banked: BankedEquation = {
    a: s.a,
    b: s.b,
    answer: s.answer,
    points: pointsFor(s.a, s.b, scoreBand),
  };
  return {
    kind: 'completed',
    state: { ...s, a: null, b: null, answer: null, banked: [...s.banked, banked] },
    banked,
  };
}

/**
 * Pop the most recent horse out of the unfinished equation — the player's escape hatch when they
 * have locked operands they cannot find the answer for. Never touches already-banked equations, and
 * is a no-op on an empty equation.
 */
export function releaseLast(s: EquationState): EquationState {
  if (s.b !== null) return { ...s, b: null, answer: null };
  if (s.a !== null) return { ...s, a: null };
  return s;
}

/** Total points banked since the last town trip. */
export function bankedPoints(s: EquationState): number {
  return s.banked.reduce((sum, e) => sum + e.points, 0);
}

/** The corral is full once it holds `capacity` completed equations (decision 11). */
export function corralFull(s: EquationState, capacity: number): boolean {
  return s.banked.length >= capacity;
}

/** Town unloads the corral: banked equations clear, the in-progress equation is kept. */
export function unloadCorral(s: EquationState): EquationState {
  return { ...s, banked: [] };
}

/** Switching operation (setup screen or admin) resets the in-progress equation but keeps the bank. */
export function withOp(s: EquationState, op: Op): EquationState {
  return { ...s, op, a: null, b: null, answer: null };
}
