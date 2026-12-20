import { describe, expect, it } from 'vitest';
import { allReady, canAdvance, defaultRiderChoice, nextRiderChoice } from './riderJoin';

describe('allReady', () => {
  it('is false with nobody joined', () => {
    expect(allReady([])).toBe(false);
  });
  it('is false while anyone is not locked in', () => {
    expect(allReady([true, false])).toBe(false);
  });
  it('is true once every joined slot is ready', () => {
    expect(allReady([true])).toBe(true);
    expect(allReady([true, true])).toBe(true);
  });
});

describe('canAdvance', () => {
  it('only lets the slot-0 leader advance', () => {
    expect(canAdvance([true, true], 0)).toBe(true);
    expect(canAdvance([true, true], 1)).toBe(false);
  });
  it('refuses to advance until everyone is ready', () => {
    expect(canAdvance([true, false], 0)).toBe(false);
  });
});

describe('defaultRiderChoice', () => {
  it('prefers a free preferred profile', () => {
    expect(defaultRiderChoice(['p1', 'p2'], [], 'p2')).toBe('p2');
  });
  it('falls back to the first free profile when preferred is taken', () => {
    expect(defaultRiderChoice(['p1', 'p2'], ['p2'], 'p2')).toBe('p1');
  });
  it('returns undefined when every profile is taken', () => {
    expect(defaultRiderChoice(['p1'], ['p1'])).toBeUndefined();
  });
});

describe('nextRiderChoice', () => {
  it('cycles through free profiles then "new"', () => {
    expect(nextRiderChoice(['p1', 'p2'], [], 'p1', 1)).toBe('p2');
    expect(nextRiderChoice(['p1', 'p2'], [], 'p2', 1)).toBe('new');
    expect(nextRiderChoice(['p1', 'p2'], [], 'new', 1)).toBe('p1');
  });
  it('skips profiles taken by the other slot', () => {
    expect(nextRiderChoice(['p1', 'p2'], ['p2'], 'p1', 1)).toBe('new');
  });
  it('cycles backwards too', () => {
    expect(nextRiderChoice(['p1', 'p2'], [], 'p1', -1)).toBe('new');
  });
});
