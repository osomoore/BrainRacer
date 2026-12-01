import { describe, expect, it } from 'vitest';
import { applyEntry, createEntry, stepEntry, entryValue, setEntryValue } from './numberEntry';

describe('numberEntry', () => {
  it('starts on ones; places depend on max', () => {
    const e = createEntry(14, 0, 19);
    expect(e.places).toBe(2);
    expect(e.place).toBe(0);
    expect(e.digits).toEqual([4, 1]);
    expect(createEntry(3, 0, 9).places).toBe(1);
  });
  it('changes tens and ones independently, no carrying', () => {
    let e = createEntry(9, 0, 19);
    e = applyEntry(e, 'up');
    expect(entryValue(e)).toBe(9); // ones clamped at 9
    e = applyEntry(e, 'left');
    e = applyEntry(e, 'up');
    expect(entryValue(e)).toBe(19);
    e = applyEntry(e, 'down');
    expect(entryValue(e)).toBe(9);
    e = applyEntry(e, 'right');
    e = applyEntry(e, 'down');
    expect(entryValue(e)).toBe(8);
  });
  it('left/right no-op at ends and with one place', () => {
    const one = createEntry(3, 0, 9);
    expect(applyEntry(one, 'left')).toBe(one);
    const two = createEntry(3, 0, 19);
    expect(applyEntry(two, 'right')).toBe(two);
    expect(applyEntry(applyEntry(two, 'left'), 'left').place).toBe(1);
  });
  it('clamps digits to keep the value in [min,max]', () => {
    let e = createEntry(15, 0, 17);
    e = applyEntry(e, 'up'); e = applyEntry(e, 'up'); e = applyEntry(e, 'up');
    expect(entryValue(e)).toBe(17);
    e = applyEntry(createEntry(1, 1, 9), 'down');
    expect(entryValue(e)).toBe(1);
    // tens up from 9 would make 19 > 15: stays
    const f = applyEntry(applyEntry(createEntry(9, 0, 15), 'left'), 'up');
    expect(entryValue(f)).toBe(9);
  });
  it('is immutable and setEntryValue works', () => {
    const e = createEntry(5, 0, 19);
    const f = applyEntry(e, 'up');
    expect(entryValue(e)).toBe(5);
    expect(entryValue(f)).toBe(6);
    expect(entryValue(setEntryValue(e, 17))).toBe(17);
    expect(entryValue(setEntryValue(e, 99))).toBe(19);
  });
  it('every action sequence keeps the value in range', () => {
    const acts = ['left', 'right', 'up', 'down'] as const;
    for (const [min, max] of [[0, 9], [0, 19], [2, 13], [0, 99]] as const) {
      let e = createEntry(min, min, max);
      let s = 12345;
      for (let i = 0; i < 500; i++) {
        s = (s * 1103515245 + 12345) & 0x7fffffff;
        e = applyEntry(e, acts[s % 4]);
        expect(entryValue(e)).toBeGreaterThanOrEqual(min);
        expect(entryValue(e)).toBeLessThanOrEqual(max);
      }
    }
  });
  it('stepEntry: +/-1 clamped', () => {
    const e = createEntry(9, 1, 10);
    expect(entryValue(stepEntry(e, 1))).toBe(10);
    expect(entryValue(stepEntry(stepEntry(e, 1), 1))).toBe(10);
    expect(entryValue(stepEntry(createEntry(1, 1, 10), -1))).toBe(1);
    expect(entryValue(stepEntry(e, -1))).toBe(8);
  });
});
