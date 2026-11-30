import { describe, expect, it } from 'vitest';
import { LEVEL_IDS, type Track } from '../core/types';
import { generateTrack, PROBLEM_KINDS, setEntryValue } from '../logic';
import { adjust, currentPanel, launch, liveOpening, liveRampDelta, runDone, setAnswer, startFlow, type FlowState } from './flow';

function solve(s: FlowState): FlowState {
  const p = currentPanel(s).problem;
  const right = PROBLEM_KINDS[p.ask].correct(p);
  const entry = s.entry && right.kind === 'number' ? setEntryValue(s.entry, right.value) : s.entry;
  return setAnswer(s, right, entry);
}

describe('stunt flow', () => {
  it('starts aiming at panel 0 with a wrong initial answer', () => {
    for (const level of LEVEL_IDS) {
      const s = startFlow(generateTrack(7, level));
      expect(s.phase).toBe('aim');
      expect(s.index).toBe(0);
      expect(launch(s).outcome?.pass).toBe(false);
    }
  });

  it('crash keeps the answer and counts a miss; pass advances', () => {
    const track = generateTrack(11, 'easy');
    let s = startFlow(track);
    const before = s.answer;
    s = runDone(launch(s));
    expect(s.phase).toBe('aim');
    expect(s.misses).toBe(1);
    expect(s.answer).toEqual(before);
    s = runDone(launch(solve(s)));
    expect(s.index).toBe(1);
    expect(s.firstTry).toBe(0);
    expect(s.misses).toBe(0);
  });

  it('a perfect run finishes with every panel first try', () => {
    for (const level of LEVEL_IDS) for (let seed = 1; seed < 30; seed++) {
      const track: Track = generateTrack(seed, level);
      let s = startFlow(track);
      while (s.phase !== 'finish') s = runDone(launch(solve(s)));
      expect(s.firstTry).toBe(track.panels.length);
    }
  });

  it('number entry moves tens and ones independently', () => {
    const s = startFlow(generateTrack(3, 'medium'));
    if (!s.entry || s.entry.places !== 2) return;
    const v0 = s.answer.kind === 'number' ? s.answer.value : -1;
    const up = adjust(s, 'up');
    const tens = adjust(adjust(s, 'left'), 'up');
    const d1 = up.answer.kind === 'number' ? up.answer.value - v0 : 0;
    const d10 = tens.answer.kind === 'number' ? tens.answer.value - v0 : 0;
    expect([0, 1]).toContain(d1);
    expect([0, 10]).toContain(d10);
  });

  it('ignores input outside aim and live values follow the answer', () => {
    for (let seed = 1; seed < 40; seed++) {
      const s = startFlow(generateTrack(seed, 'hard'));
      const run = launch(s);
      expect(adjust(run, 'up')).toBe(run);
      const p = currentPanel(s).problem;
      if (p.ask === 'result') expect(liveRampDelta(s)).toBe(p.eq.result - p.eq.start);
      else expect(liveOpening(s)).toBe(p.eq.result);
    }
  });

  it('operator panels toggle with any direction', () => {
    for (let seed = 1; seed < 200; seed++) {
      const track = generateTrack(seed, 'hard');
      const i = track.panels.findIndex((p) => p.problem.ask === 'operator');
      if (i < 0) continue;
      const s: FlowState = { ...startFlow(track), index: i, answer: track.panels[i].problem.initial, entry: null };
      const t = adjust(s, 'left');
      expect(t.answer).not.toEqual(s.answer);
      expect(adjust(t, 'up').answer).toEqual(s.answer);
      return;
    }
    throw new Error('no operator panel found');
  });
});
