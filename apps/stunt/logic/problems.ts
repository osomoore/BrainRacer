/**
 * Problem kinds registry. A kind knows how to build a Problem from an equation, what the right answer is, how an
 * answer becomes an Outcome (opening height vs. the height the car arrives at), the ramp label and the entry widget.
 *
 * Adding a kind (e.g. 'compare'): add its id to `AskKind` (core/types.ts, orchestrator), add an entry to
 * `PROBLEM_KINDS` below implementing `ProblemKind` (extend `Answer` with its variant, also in core/types.ts), add a
 * weight under `asks` in a level, and teach the renderer/HUD about it. Nothing else here changes.
 */
import { Rng } from '../../workshop/core/rng';
import type { LevelSpec } from '../config';
import type { Answer, AskKind, Equation, NumberEntry, Op, Outcome, Problem } from '../core/types';
import { createEntry, entryValue } from './numberEntry';

export interface ProblemKind {
  make(eq: Equation, spec: LevelSpec, rng: Rng): Problem;
  correct(problem: Problem): Answer;
  evaluate(problem: Problem, answer: Answer): Outcome;
  rampLabel(problem: Problem, answer: Answer): string;
  /** Digit entry for number answers; null when the answer is not a number. */
  entry(problem: Problem, answer: Answer): NumberEntry | null;
}

export const MINUS = '−';
export const opChar = (op: Op): string => (op === '+' ? '+' : MINUS);
const sign = (op: Op): number => (op === '+' ? 1 : -1);
const otherOp = (op: Op): Op => (op === '+' ? '-' : '+');

export function answerFromEntry(e: NumberEntry): Answer { return { kind: 'number', value: entryValue(e) }; }

function numberOf(a: Answer, fallback: number): number { return a.kind === 'number' ? a.value : fallback; }
function opOf(a: Answer, fallback: Op): Op { return a.kind === 'operator' ? a.op : fallback; }

function outcome(opening: number, arrival: number, start: number): Outcome {
  return { pass: arrival === opening, arrival, opening, rampDelta: arrival - start };
}

const result: ProblemKind = {
  make(eq, spec, rng) {
    // Start at the entry height (the next panel's natural starting point), never at the right answer.
    let init = eq.start;
    if (init === eq.result) {
      const others: number[] = [];
      for (let v = spec.minHeight; v <= spec.maxHeight; v++) if (v !== eq.result) others.push(v);
      init = rng.pick(others);
    }
    return { ask: 'result', eq, initial: { kind: 'number', value: init }, min: spec.minHeight, max: spec.maxHeight };
  },
  correct: (p) => ({ kind: 'number', value: p.eq.result }),
  evaluate(p, a) { return outcome(numberOf(a, p.eq.start), p.eq.result, p.eq.start); },
  rampLabel: (p) => `${opChar(p.eq.op)}${p.eq.operand}`,
  entry: (p, a) => createEntry(numberOf(a, p.eq.start), p.min, p.max),
};

const operator: ProblemKind = {
  make(eq, _spec, _rng) {
    return { ask: 'operator', eq, initial: { kind: 'operator', op: otherOp(eq.op) }, min: 0, max: 0 };
  },
  correct: (p) => ({ kind: 'operator', op: p.eq.op }),
  evaluate(p, a) {
    const op = opOf(a, p.eq.op);
    return outcome(p.eq.result, p.eq.start + sign(op) * p.eq.operand, p.eq.start);
  },
  rampLabel: (p, a) => `${opChar(opOf(a, p.eq.op))} ${p.eq.operand}`,
  entry: () => null,
};

const operand: ProblemKind = {
  make(eq, spec, rng) {
    // Largest operand that keeps the car's ramp (start +/- n) inside the track.
    const room = eq.op === '+' ? spec.maxHeight - eq.start : eq.start - spec.minHeight;
    const max = Math.max(1, room, eq.operand);
    let init = rng.int(1, max);
    if (init === eq.operand && max > 1) init = init === max ? 1 : init + 1;
    return { ask: 'operand', eq, initial: { kind: 'number', value: init }, min: 1, max };
  },
  correct: (p) => ({ kind: 'number', value: p.eq.operand }),
  evaluate(p, a) {
    const n = numberOf(a, p.eq.operand);
    return outcome(p.eq.result, p.eq.start + sign(p.eq.op) * n, p.eq.start);
  },
  rampLabel: (p, a) => `${opChar(p.eq.op)} ${numberOf(a, p.eq.operand)}`,
  entry: (p, a) => createEntry(numberOf(a, p.min), p.min, p.max),
};

export const PROBLEM_KINDS: Record<AskKind, ProblemKind> = { result, operator, operand };
