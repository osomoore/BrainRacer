import { beforeEach, describe, expect, it } from 'vitest';
import { RACE_VARIANTS } from '../../workshop/content/race/variants';
import { STUNT } from '../config';
import { defaultStuntSave, DEFAULT_CAR, loadStuntSave, nextUnlock, saveStuntSave, setStuntStorage, starsForTrack, UNLOCK_ORDER, type StorageLike } from './save';

function fake(): StorageLike & { m: Map<string, string> } {
  const m = new Map<string, string>();
  return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) };
}

describe('save', () => {
  beforeEach(() => setStuntStorage(undefined));
  it('default car and unlock ids exist in the Race Shop', () => {
    const ids = new Set(RACE_VARIANTS.map((v) => v.id));
    for (const v of Object.values(DEFAULT_CAR)) expect(ids.has(v)).toBe(true);
    for (const v of UNLOCK_ORDER) { expect(ids.has(v)).toBe(true); expect(Object.values(DEFAULT_CAR)).not.toContain(v); }
    expect(new Set(UNLOCK_ORDER).size).toBe(UNLOCK_ORDER.length);
  });
  it('round-trips per profile under the save key', () => {
    const s = fake();
    setStuntStorage(s);
    const a = { ...defaultStuntSave(), stars: 5, level: 'hard' as const, tracksDone: 2 };
    saveStuntSave('p1', a);
    saveStuntSave('p2', { ...defaultStuntSave(), stars: 1 });
    expect(Object.keys(JSON.parse(s.m.get(STUNT.saveKey)!))).toEqual(['p1', 'p2']);
    expect(loadStuntSave('p1')).toEqual(a);
    expect(loadStuntSave('p2').stars).toBe(1);
    expect(loadStuntSave('nobody')).toEqual(defaultStuntSave());
  });
  it('tolerates garbage', () => {
    const s = fake();
    setStuntStorage(s);
    s.m.set(STUNT.saveKey, '{not json');
    expect(loadStuntSave('p')).toEqual(defaultStuntSave());
    s.m.set(STUNT.saveKey, JSON.stringify({ p: { stars: -3, level: 'zzz', unlocked: [1, 'paint.red'], car: { wheels: 5, paint: 'paint.green' }, tracksDone: 'x' } }));
    const l = loadStuntSave('p');
    expect(l.stars).toBe(0);
    expect(l.level).toBe('starter');
    expect(l.unlocked).toEqual(['paint.red']);
    expect(l.car.paint).toBe('paint.green');
    expect(l.car.wheels).toBe('wheels.racing');
    expect(l.tracksDone).toBe(0);
    s.m.set(STUNT.saveKey, '[1]');
    expect(loadStuntSave('p')).toEqual(defaultStuntSave());
  });
  it('works without storage (memory fallback) and when storage throws', () => {
    setStuntStorage(null);
    saveStuntSave('p', { ...defaultStuntSave(), stars: 7 });
    expect(loadStuntSave('p').stars).toBe(7);
    setStuntStorage({ getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); } });
    saveStuntSave('q', { ...defaultStuntSave(), stars: 2 });
    expect(loadStuntSave('q').stars).toBe(2);
  });
  it('stars and unlocks', () => {
    expect(starsForTrack(0, 5)).toBe(1);
    expect(starsForTrack(3, 5)).toBe(3);
    expect(starsForTrack(9, 5)).toBe(5);
    const s = defaultStuntSave();
    expect(nextUnlock(s)).toBe(UNLOCK_ORDER[0]);
    s.unlocked.push(UNLOCK_ORDER[0]);
    expect(nextUnlock(s)).toBe(UNLOCK_ORDER[1]);
    s.unlocked.push(...UNLOCK_ORDER);
    expect(nextUnlock(s)).toBeNull();
  });
});
