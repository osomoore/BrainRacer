import { describe, expect, it } from 'vitest';
import { advanceRidePose, type RidePose } from './gait';

const thresholds = [12, 150, 330] as const;
const pose = (): RidePose => ({ phase: 0, frame: 0, lift: 0, gait: 0 });

describe('ride gait animation', () => {
  it('uses realized speed and holds gait near each transition', () => {
    const moving = pose();
    advanceRidePose(moving, 148, 0, 0, thresholds, 0.1);
    expect(moving.gait).toBe(1);
    advanceRidePose(moving, 155, 0, 0, thresholds, 0.1);
    expect(moving.gait).toBe(1);
    advanceRidePose(moving, 165, 0, 0, thresholds, 0.1);
    expect(moving.gait).toBe(2);
    advanceRidePose(moving, 138, 0, 0, thresholds, 0.1);
    expect(moving.gait).toBe(2);
    advanceRidePose(moving, 130, 0, 0, thresholds, 0.1);
    expect(moving.gait).toBe(1);
  });

  it('scales cadence with velocity without making the walk sluggish and reverses phase', () => {
    const slow = pose();
    const fast = pose();
    advanceRidePose(slow, 50, 0, 0, thresholds, 0.1);
    advanceRidePose(fast, 100, 0, 0, thresholds, 0.1);
    expect(fast.phase).toBeGreaterThan(slow.phase);
    expect(slow.phase).toBeGreaterThan(0.1);
    expect(fast.phase / slow.phase).toBeLessThan(1.5);

    const reverse = pose();
    advanceRidePose(reverse, -100, 0, 0, thresholds, 0.1);
    expect(reverse.phase).toBeGreaterThan(0.8);
  });

  it('returns to the standing gait at a stop and keeps its idle animation', () => {
    const stopped = pose();
    advanceRidePose(stopped, 450, 0, 0, thresholds, 0.1);
    expect(stopped.gait).toBe(3);
    const movingPhase = stopped.phase;
    advanceRidePose(stopped, 0, 0, Math.PI, thresholds, 0.2);
    expect(stopped.gait).toBe(0);
    expect(stopped.phase).toBeCloseTo(movingPhase + 0.14);
  });
});
