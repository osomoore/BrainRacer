/**
 * Place-value column working for the Freestyle "Show calculation" reveal (pure, Phaser-free).
 * Digits are indexed by place (0 = ones, 1 = tens, 2 = hundreds). Numbers up to 100 (three digits).
 */
import type { Op } from '../core/types';

export interface ColumnStep {
  place: number;
  /** The top digit as written (null = blank), the bottom digit (null = blank). */
  aDigit: number | null;
  bDigit: number | null;
  /** Addition: a carry of 1 arrived from the place to the right. */
  carryIn: boolean;
  /** Subtraction: the place to the right borrowed 1 from this place's top digit, which became `aReduced`. */
  borrowIn: boolean;
  aReduced: number | null;
  /** Subtraction: this place borrows from the left (10 is added to the top digit). */
  borrowOut: boolean;
  /** Addition: this place's sum is 10 or more (carry 1 to the left). */
  carryOut: boolean;
  /** The top digit used for this place's sum / difference (after borrow in / out; 10..19 when it borrowed out). */
  aEffective: number;
  /** The answer digit written under the line (null = leading blank, nothing to write). */
  digit: number | null;
}

export interface ColumnPlan {
  op: '+' | '-';
  a: number;
  b: number;
  r: number;
  /** Columns shown (>= 2 so tens always line up). */
  places: number;
  steps: ColumnStep[];
}

const digitAt = (n: number, p: number): number | null => (p === 0 || n >= 10 ** p ? Math.floor(n / 10 ** p) % 10 : null);

/** Column plan for `a op b = r`, or null if it is not a plain non-negative integer add/subtract. */
export function columnPlan(a: number, op: Op, b: number): ColumnPlan | null {
  if (op !== '+' && op !== '-') return null;
  if (![a, b].every((n) => Number.isInteger(n) && n >= 0 && n <= 999)) return null;
  const r = op === '+' ? a + b : a - b;
  if (r < 0) return null;
  const places = Math.max(2, String(a).length, String(b).length, String(r).length);
  const steps: ColumnStep[] = [];
  let carry: boolean = false, borrow: boolean = false;
  for (let p = 0; p < places; p++) {
    const ad = digitAt(a, p), bd = digitAt(b, p);
    const step: ColumnStep = { place: p, aDigit: ad, bDigit: bd, carryIn: false, borrowIn: false, aReduced: null, borrowOut: false, carryOut: false, aEffective: 0, digit: null };
    if (op === '+') {
      const sum: number = (ad ?? 0) + (bd ?? 0) + (carry ? 1 : 0);
      step.carryIn = carry; step.carryOut = sum >= 10; step.aEffective = ad ?? 0;
      step.digit = sum % 10; carry = step.carryOut;
    } else {
      let top: number = (ad ?? 0) - (borrow ? 1 : 0);
      step.borrowIn = borrow; step.aReduced = borrow ? top : null;
      const out: boolean = top < (bd ?? 0);
      if (out) top += 10;
      step.borrowOut = out; step.aEffective = top; step.digit = top - (bd ?? 0); borrow = out;
    }
    steps.push(step);
  }
  // Leading zeros are not written.
  for (let p = places - 1; p > 0 && steps[p].digit === 0 && r < 10 ** p; p--) steps[p].digit = null;
  return { op, a, b, r, places, steps };
}

/**
 * The little problem a column becomes: `terms` joined by `op`, equal to `result` (the full value, e.g. 12 for 7 + 5).
 * `carryTerm`: the last term is the carry that arrived from the right. `fade`: the answer digit is a leading zero, so it
 * is shown and then fades out instead of moving into the answer.
 */
export interface SubProblem { terms: number[]; op: '+' | '-'; result: number; carryTerm: boolean; fade: boolean }

/**
 * One press-to-advance beat of the reveal. 'borrow': column `place` borrows from `place + 1` (its digit is reduced,
 * 10 is added here); 'place': the column's own sub-problem (`sub`) and its result digit; 'carry': the carry from `place`
 * moves into `place + 1` (and writes that column's digit if it has no digits of its own, e.g. 60 + 40 = 100).
 */
export interface RevealBeat { kind: 'borrow' | 'place' | 'carry'; place: number; sub?: SubProblem }

/** The sub-problem of one column (after any borrow in / out has been worked in). */
export function subProblem(plan: ColumnPlan, place: number): SubProblem {
  const st = plan.steps[place];
  const fade = st.digit === null;
  if (plan.op === '+') {
    const terms = [st.aDigit ?? 0, st.bDigit ?? 0];
    if (st.carryIn) terms.push(1);
    return { terms, op: '+', result: terms.reduce((x, y) => x + y, 0), carryTerm: st.carryIn, fade };
  }
  const b = st.bDigit ?? 0;
  return { terms: [st.aEffective, b], op: '-', result: st.aEffective - b, carryTerm: false, fade };
}

/** The ordered beats after the numbers line up; once the last one is done the result stays for one more press. */
export function revealBeats(plan: ColumnPlan): RevealBeat[] {
  const beats: RevealBeat[] = [];
  plan.steps.forEach((st, p) => {
    if (st.borrowOut) beats.push({ kind: 'borrow', place: p });
    const carriedOnly = st.aDigit === null && st.bDigit === null;
    if (!carriedOnly) beats.push({ kind: 'place', place: p, sub: subProblem(plan, p) });
    if (st.carryOut) beats.push({ kind: 'carry', place: p });
  });
  return beats;
}
