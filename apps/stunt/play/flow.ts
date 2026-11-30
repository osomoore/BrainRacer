/**
 * Per-player game flow (pure): aim -> run -> (pass -> next panel | crash -> aim again) -> finish.
 * The scene owns time and drawing; this owns rules. One panel at a time.
 */
import type { Answer, EntryAction, NumberEntry, Outcome, Panel, Track } from '../core/types';
import { answerFromEntry, applyEntry, PROBLEM_KINDS } from '../logic';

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
  /** Outcome of the launched run (phase 'run'). */
  readonly outcome: Outcome | null;
}

export function currentPanel(s: FlowState): Panel { return s.track.panels[s.index]; }

function aimAt(track: Track, index: number, firstTry: number): FlowState {
  const panel = track.panels[index];
  const kind = PROBLEM_KINDS[panel.problem.ask];
  const answer = panel.problem.initial;
  return { track, index, phase: 'aim', answer, entry: kind.entry(panel.problem, answer), misses: 0, firstTry, outcome: null };
}

export function startFlow(track: Track): FlowState { return aimAt(track, 0, 0); }

/** Change the answer (aim phase only). Number answers: place-value entry. Operators: any direction toggles. */
export function adjust(s: FlowState, action: EntryAction): FlowState {
  if (s.phase !== 'aim') return s;
  if (s.entry) {
    const entry = applyEntry(s.entry, action);
    return entry === s.entry ? s : { ...s, entry, answer: answerFromEntry(entry) };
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

export function launch(s: FlowState): FlowState {
  if (s.phase !== 'aim') return s;
  const p = currentPanel(s).problem;
  return { ...s, phase: 'run', outcome: PROBLEM_KINDS[p.ask].evaluate(p, s.answer) };
}

/** The run animation finished. Pass: next panel (or finish). Crash: aim again, answer kept. */
export function runDone(s: FlowState): FlowState {
  if (s.phase !== 'run' || !s.outcome) return s;
  if (!s.outcome.pass) return { ...s, phase: 'aim', misses: s.misses + 1, outcome: null };
  const firstTry = s.firstTry + (s.misses === 0 ? 1 : 0);
  if (s.index + 1 >= s.track.panels.length) return { ...s, phase: 'finish', firstTry, outcome: null };
  return aimAt(s.track, s.index + 1, firstTry);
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
