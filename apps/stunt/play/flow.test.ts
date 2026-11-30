import { describe, expect, it } from 'vitest';
import { LEVEL_IDS, type Track } from '../core/types';
import { generateTrack, PROBLEM_KINDS, setEntryValue } from '../logic';
import { adjust, currentPanel, launch, liveOpening, liveRampDelta, replayFlow, runDone, setAnswer, startFlow, type FlowState } from './flow';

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
    const track = generateTrack(11, 'mid');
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

  it('up/down step the number by one; left/right do nothing', () => {
    for (const level of LEVEL_IDS) for (let seed = 1; seed < 20; seed++) {
      const s = startFlow(generateTrack(seed, level));
      const v0 = s.answer.kind === 'number' ? s.answer.value : -1;
      const p = currentPanel(s).problem;
      const up = adjust(s, 'up'), down = adjust(s, 'down');
      if (v0 < p.max) expect(up.answer).toEqual({ kind: 'number', value: v0 + 1 });
      else expect(up).toBe(s);
      if (v0 > p.min) expect(down.answer).toEqual({ kind: 'number', value: v0 - 1 });
      else expect(down).toBe(s);
      expect(adjust(s, 'left')).toBe(s);
      expect(adjust(s, 'right')).toBe(s);
    }
  });

  it('never steps outside the range (no zero)', () => {
    let s = startFlow(generateTrack(5, 'starting'));
    for (let i = 0; i < 30; i++) s = adjust(s, 'down');
    expect(s.answer).toEqual({ kind: 'number', value: 1 });
    for (let i = 0; i < 30; i++) s = adjust(s, 'up');
    expect(s.answer).toEqual({ kind: 'number', value: 10 });
  });

  it('replayFlow drives the whole finished track in one Run all and finishes', () => {
    for (const level of LEVEL_IDS) {
      const track = generateTrack(9, level);
      let s = startFlow(track);
      while (s.phase !== 'finish') s = runDone(launch(solve(s)));
      const r = replayFlow(track, s.solved);
      expect(r).not.toBeNull();
      const run = launch(r!, 'all');
      expect(run.legs.map((l) => l.index)).toEqual(track.panels.map((_, i) => i));
      expect(run.legs.every((l) => l.outcome.pass && !l.bonus)).toBe(true);
      expect(runDone(run).phase).toBe('finish');
      expect(replayFlow(track, s.solved.slice(1))).toBeNull();
    }
  });

  it('ignores input outside aim and live values follow the answer', () => {
    for (let seed = 1; seed < 40; seed++) {
      const s = startFlow(generateTrack(seed, 'advanced'));
      const run = launch(s);
      expect(adjust(run, 'up')).toBe(run);
      const p = currentPanel(s).problem;
      if (p.ask === 'result') expect(liveRampDelta(s)).toBe(p.eq.result - p.eq.start);
      else expect(liveOpening(s)).toBe(p.eq.result);
    }
  });

  it('a pass chains into the next panel (bonus leg, likely crash); Run all replays every solved panel', () => {
    const track = generateTrack(21, 'mid');
    let s = startFlow(track);
    let run = launch(solve(s));
    expect(run.legs.map((l) => l.index)).toEqual([0, 1]);
    expect(run.legs[1].bonus).toBe(true);
    expect(run.legs[1].outcome.pass).toBe(false); // the unset next gate
    s = runDone(run);
    expect(s.index).toBe(1);
    expect(s.misses).toBe(0); // the bonus crash is not a miss
    // Run all from the start with panel 1 still wrong: legs 0 (solved, pass) then 1 (crash), no bonus.
    run = launch(s, 'all');
    expect(run.legs.map((l) => [l.index, l.outcome.pass])).toEqual([[0, true], [1, false]]);
    // Last panel: a pass has no bonus leg and finishes the track.
    let t = startFlow(track);
    while (t.index < track.panels.length - 1) t = runDone(launch(solve(t)));
    const last = launch(solve(t));
    expect(last.legs.some((l) => l.bonus)).toBe(false);
    expect(runDone(last).phase).toBe('finish');
  });
});
