import { beforeEach, describe, expect, it, vi } from 'vitest';

const values = new Map<string, unknown>();
vi.mock('../../../shared/storage', () => ({
  readShared: (key: string, fallback: unknown) => values.get(key) ?? fallback,
  writeShared: (key: string, value: unknown) => values.set(key, value),
}));

import { MATH, NUMBERRANCH } from '../config';
import { adjustCorralEquations, clampCorralEquations, loadAdminSettings, saveAdminSettings } from './adminSettings';

describe('number ranch admin settings', () => {
  beforeEach(() => values.clear());

  it('defaults to the configured corral capacity', () => {
    expect(loadAdminSettings()).toEqual({ corralEquations: MATH.corralEquations });
  });

  it('clamps and rounds saved values to the supported range', () => {
    expect(saveAdminSettings({ corralEquations: 99.2 }).corralEquations).toBe(MATH.corralEquationsRange[1]);
    expect(values.get(NUMBERRANCH.adminKey)).toEqual({ corralEquations: MATH.corralEquationsRange[1] });
    expect(saveAdminSettings({ corralEquations: 3.6 }).corralEquations).toBe(4);
    expect(saveAdminSettings({ corralEquations: -3 }).corralEquations).toBe(MATH.corralEquationsRange[0]);
  });

  it('ignores malformed stored values', () => {
    values.set(NUMBERRANCH.adminKey, { corralEquations: 'many' });
    expect(loadAdminSettings()).toEqual({ corralEquations: MATH.corralEquations });
  });

  it('clamps slider values and keeps button changes in range', () => {
    expect(clampCorralEquations(Number.NaN)).toBe(MATH.corralEquations);
    expect(clampCorralEquations(4.6)).toBe(5);
    expect(adjustCorralEquations(MATH.corralEquationsRange[1], 1)).toBe(MATH.corralEquationsRange[1]);
    expect(adjustCorralEquations(MATH.corralEquationsRange[0], -1)).toBe(MATH.corralEquationsRange[0]);
  });
});
