import { beforeEach, describe, expect, it } from 'vitest';
import { removeShared, writeShared } from '../../../shared/storage';
import { NUMBERRANCH } from '../config';
import { loadPlayerSetup, loadRanchScore, savePlayerSetup, saveTownDeposit } from './save';

beforeEach(() => {
  removeShared(NUMBERRANCH.saveKey);
  removeShared(NUMBERRANCH.scoreKey);
});

describe('loadPlayerSetup', () => {
  it('defaults to add/easy for a profile never saved', () => {
    expect(loadPlayerSetup('p-unknown')).toEqual({ op: 'add', difficulty: 'easy' });
  });

  it('round-trips a saved pick', () => {
    savePlayerSetup('p1', { op: 'multiply', difficulty: 'hard' });
    expect(loadPlayerSetup('p1')).toEqual({ op: 'multiply', difficulty: 'hard' });
  });

  it('keeps one profile separate from another', () => {
    savePlayerSetup('p1', { op: 'subtract', difficulty: 'medium' });
    savePlayerSetup('p2', { op: 'add', difficulty: 'easy' });
    expect(loadPlayerSetup('p1')).toEqual({ op: 'subtract', difficulty: 'medium' });
    expect(loadPlayerSetup('p2')).toEqual({ op: 'add', difficulty: 'easy' });
  });

  it('falls back to defaults on corrupt data rather than throwing', () => {
    savePlayerSetup('p1', { op: 'multiply', difficulty: 'hard' });
    // Simulate corruption by writing an invalid op directly under the same key shape.
    savePlayerSetup('p1', { op: 'bogus' as never, difficulty: 'hard' });
    expect(loadPlayerSetup('p1').op).toBe('add');
  });
});

it('adds unloaded points to the active profile and handles malformed saved scores', () => {
  writeShared(NUMBERRANCH.scoreKey, { p1: -1, p2: 4 });
  expect(loadRanchScore('p1')).toBe(0);
  saveTownDeposit('p1', 2);
  saveTownDeposit('p1', 3);
  expect(loadRanchScore('p1')).toBe(5);
  expect(loadRanchScore('p2')).toBe(4);
});
