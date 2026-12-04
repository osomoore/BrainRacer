import { afterEach, describe, expect, it } from 'vitest';
import { GARDEN } from '../../src/config/gardenConfig';
import {
  controlValueToFraction,
  DEBUG_CONTROLS,
  fractionToControlValue,
  ghostAlpha,
  setGhostAlpha,
} from './debugControls';

const ghost = DEBUG_CONTROLS.find(control => control.id === 'ghostAlpha')!;

afterEach(() => setGhostAlpha(ghost.defaultValue));

describe('Garden debug control registry', () => {
  it('registers ghost opacity with its configured default and display format', () => {
    expect(ghost).toMatchObject({
      label: 'Ghost alpha', min: 0.05, max: 1, step: 0.01,
      defaultValue: GARDEN.regionGhosting.alpha,
    });
    expect(ghost.format(0.236)).toBe('0.24');
  });
});

describe('debug control fraction mapping', () => {
  it('clamps and snaps fractions into range values', () => {
    expect(fractionToControlValue(ghost, -1)).toBe(0.05);
    expect(fractionToControlValue(ghost, 2)).toBe(1);
    expect(fractionToControlValue(ghost, 0.5)).toBe(0.53);
  });

  it('maps values back to normalized fractions after clamping and snapping', () => {
    expect(controlValueToFraction(ghost, -2)).toBe(0);
    expect(controlValueToFraction(ghost, 2)).toBe(1);
    expect(controlValueToFraction(ghost, 0.53)).toBeCloseTo(0.5052631579);
  });
});

describe('ghost alpha runtime override', () => {
  it('starts at the configured default and clamps/snap sets', () => {
    expect(ghostAlpha()).toBe(GARDEN.regionGhosting.alpha);
    expect(setGhostAlpha(0.537)).toBe(0.54);
    expect(ghostAlpha()).toBe(0.54);
    expect(setGhostAlpha(8)).toBe(1);
    expect(setGhostAlpha(Number.NaN)).toBe(0.05);
  });
});
