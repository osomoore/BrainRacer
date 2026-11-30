/**
 * Per-player game flow (pure): aim -> run -> (pass -> next panel | crash -> aim again) -> finish.
 * A run is a chain of LEGS (one per panel the car drives): GO = just the current panel; Run all = every solved panel
 * from the start, then the current one. After a pass the car keeps going into the next panel with its unset gate
 * (an extra leg that will most likely crash; it never counts as a miss). The scene owns time and drawing.
 */
import type { Answer, EntryAction, NumberEntry, Outcome, Panel, Track } from '../core/types';
import { answerFromEntry, entryValue, PROBLEM_KINDS, stepEntry } from '../logic';

export type Phase = 'aim' | 'run' | 'finish';

export interface FlowState {
  readonly track: Track;
  readonly index: number;
  readonly phase: Phase;
  readonly answer: Answer;
  /** Digit entry when the answer is a number, else null. */
  readonly entry: NumberEntry | null;
  /** Crashes on the current panel. */
  readonly misses: number;
  /** Panels passed without a crash. */
  readonly firstTry: number;
  /** Outcome of the current panel in the launched run (phase 'run'). */
  readonly outcome: Outcome | null;
  /** Answers of the solved panels (index < this.index). */
  readonly solved: readonly Answer[];
  /** The legs of the launched run, in driving order (phase 'run'). */
  readonly legs: readonly RunLeg[];
}

export interface RunLeg {
  index: number;
  answer: Answer;
  outcome: Outcome;
  /** The extra leg into the next (unsolved) panel after a pass. */
  bonus: boolean;
}

export type LaunchFrom = 'panel' | 'all';

export function currentPanel(s: FlowState): Panel { return s.track.panels[s.index]; }

function aimAt(track: Track, index: number, firstTry: number, solved: readonly Answer[]): FlowState {
  const panel = track.panels[index];
  const kind = PROBLEM_KINDS[panel.problem.ask];
  const answer = panel.problem.initial;
  return { track, index, phase: 'aim', answer, entry: kind.entry(panel.problem, answer), misses: 0, firstTry, outcome: null, solved, legs: [] };
}

export function startFlow(track: Track): FlowState { return aimAt(track, 0, 0, []); }

/**
 * Replay of a finished track: every panel solved with `answers`, ready to `launch(s, 'all')` (one run over the whole
 * track, ending in 'finish'). Returns null when the answers don't fit the track.
 */
export function replayFlow(track: Track, answers: readonly Answer[]): FlowState | null {
  const n = track.panels.length;
  if (n === 0 || answers.length !== n) return null;
  const last = n - 1;
  const base = aimAt(track, last, n, answers.slice(0, last));
  const answer = answers[last];
  const kind = PROBLEM_KINDS[track.panels[last].problem.ask];
  return { ...base, answer, entry: kind.entry(track.panels[last].problem, answer) };
}

/** Answer a panel is shown/driven with: solved -> its answer; current -> the live answer; ahead -> its initial one. */
export function answerFor(s: FlowState, index: number): Answer {
  if (index < s.index) return s.solved[index];
  if (index === s.index) return s.answer;
  return s.track.panels[index].problem.initial;
}

/**
 * Change the answer (aim phase only). Number answers: up/down step the number by one (the place-value entry is kept
 * for bigger numbers later; left/right do nothing today). Operators: any direction toggles.
 */
export function adjust(s: FlowState, action: EntryAction): FlowState {
  if (s.phase !== 'aim') return s;
  if (s.entry) {
    if (action !== 'up' && action !== 'down') return s;
    const entry = stepEntry(s.entry, action === 'up' ? 1 : -1);
    if (entryValue(entry) === entryValue(s.entry)) return s;
    return { ...s, entry, answer: answerFromEntry(entry) };
  }
  if (s.answer.kind === 'operator') {
    const op = s.answer.op === '+' ? '-' : '+';
    return { ...s, answer: { kind: 'operator', op } };
  }
  return s;
}

/** Set the answer directly (touch: tap "+" / "−", or a digit arrow already applied to an entry). */
export function setAnswer(s: FlowState, answer: Answer, entry: NumberEntry | null = s.entry): FlowState {
  if (s.phase !== 'aim') return s;
  return { ...s, answer, entry };
}

export function rampLabel(s: FlowState): string {
  const p = currentPanel(s).problem;
  return PROBLEM_KINDS[p.ask].rampLabel(p, s.answer);
}

/** Ramp delta to draw for the current answer (operator/operand panels redraw the ramp live). */
export function liveRampDelta(s: FlowState): number {
  const p = currentPanel(s).problem;
  return PROBLEM_KINDS[p.ask].evaluate(p, s.answer).rampDelta;
}

/** Opening height to draw for the current answer. */
export function liveOpening(s: FlowState): number {
  const p = currentPanel(s).problem;
  return PROBLEM_KINDS[p.ask].evaluate(p, s.answer).opening;
}

export function launch(s: FlowState, from: LaunchFrom = 'panel'): FlowState {
  if (s.phase !== 'aim') return s;
  const legs: RunLeg[] = [];
  for (let i = from === 'all' ? 0 : s.index; i <= s.index; i++) {
    const p = s.track.panels[i].problem;
    const answer = answerFor(s, i);
    legs.push({ index: i, answer, outcome: PROBLEM_KINDS[p.ask].evaluate(p, answer), bonus: false });
  }
  const current = legs[legs.length - 1].outcome;
  const next = s.index + 1;
  if (current.pass && next < s.track.panels.length) {
    const p = s.track.panels[next].problem;
    legs.push({ index: next, answer: p.initial, outcome: PROBLEM_KINDS[p.ask].evaluate(p, p.initial), bonus: true });
  }
  return { ...s, phase: 'run', outcome: current, legs };
}

/** The run animation finished. Pass: next panel (or finish). Crash: aim again, answer kept. */
export function runDone(s: FlowState): FlowState {
  if (s.phase !== 'run' || !s.outcome) return s;
  if (!s.outcome.pass) return { ...s, phase: 'aim', misses: s.misses + 1, outcome: null, legs: [] };
  const firstTry = s.firstTry + (s.misses === 0 ? 1 : 0);
  const solved = [...s.solved, s.answer];
  if (s.index + 1 >= s.track.panels.length) return { ...s, phase: 'finish', firstTry, outcome: null, solved, legs: [] };
  return aimAt(s.track, s.index + 1, firstTry, solved);
}

/** Equation text with the unknown shown as `?` (the HUD draws the live answer in its own box). */
export function equationParts(panel: Panel): { start: string; op: string; operand: string; result: string; unknown: 'op' | 'operand' | 'result' } {
  const { eq, ask } = panel.problem;
  const op = eq.op === '+' ? '+' : '−';
  return {
    start: String(eq.start), op, operand: String(eq.operand), result: String(eq.result),
    unknown: ask === 'operator' ? 'op' : ask === 'operand' ? 'operand' : 'result',
  };
}
