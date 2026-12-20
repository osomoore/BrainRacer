import { describe, expect, it } from 'vitest';
import { createMount, emptyTownProgress, GEAR, mountModifiers, reduceTownProgress, upgradePrice } from './progression';

const horses = [{ number: 8, lookId: 2, seed: 34 }, { number: 8, lookId: 2, seed: 35 }];
describe('town progression', () => {
  it('banks score and wallet and creates stable distinct deterministic mount ids', () => {
    const p = reduceTownProgress(emptyTownProgress(), { type: 'deposit', points: 4, horses });
    expect(p).toMatchObject({ score: 4, points: 4, pending: [[{ id: 'mount-1' }, { id: 'mount-2' }]], nextId: 3 });
    expect(p.pending[0][0].stats).toEqual(createMount(horses[0], 'mount-1').stats);
    expect(p.pending[0][0].stats).not.toEqual(p.pending[0][1].stats);
  });
  it('keeps or skips exactly the first pending trip', () => {
    let p = reduceTownProgress(emptyTownProgress(), { type: 'deposit', points: 3, horses });
    p = reduceTownProgress(p, { type: 'deposit', points: 2, horses: [horses[1]] });
    p = reduceTownProgress(p, { type: 'keep', id: 'mount-2' });
    expect(p.stable.map(m => m.id)).toEqual(['mount-2']);
    expect(p.pending[0].map(m => m.id)).toEqual(['mount-3']);
    p = reduceTownProgress(p, { type: 'skip', id: 'mount-3' });
    expect(p.pending).toEqual([]);
    expect(reduceTownProgress({ ...p, pending: [[createMount(horses[0], 'mount-4')]] }, { type: 'skip', id: 'mount-3' }).pending).toHaveLength(1);
  });
  it('rejects invalid actions and insufficient money without changing state', () => {
    const p = emptyTownProgress();
    expect(reduceTownProgress(p, { type: 'deposit', points: 0, horses })).toBe(p);
    expect(reduceTownProgress(p, { type: 'buy', id: GEAR[0].id })).toBe(p);
    expect(reduceTownProgress(p, { type: 'keep', id: 'unknown' })).toBe(p);
  });
  it('spends on gear, auto equips, upgrades by tier and applies distinct modifiers', () => {
    let p = reduceTownProgress(emptyTownProgress(), { type: 'deposit', points: 20, horses });
    p = reduceTownProgress(p, { type: 'buy', id: 'trail-saddle' });
    expect(p.equipped.saddle).toBe('trail-saddle');
    expect(mountModifiers(p).speed).toBe(1);
    expect(mountModifiers(p).turning).toBe(1.04);
    expect(upgradePrice(GEAR[0], 1)).toBe(10);
    p = reduceTownProgress(p, { type: 'upgrade', id: 'trail-saddle' });
    expect(p.gear['trail-saddle']).toBe(2);
    expect(mountModifiers(p).turning).toBe(1.08);
  });
  it('converts distance to training points and trains chosen stats up to caps', () => {
    let p = reduceTownProgress(emptyTownProgress(), { type: 'deposit', points: 1, horses });
    p = reduceTownProgress(p, { type: 'keep', id: 'mount-1' });
    const start = p.stable[0];
    p = reduceTownProgress(p, { type: 'ride', id: start.id, distance: 2800 });
    expect(p.stable[0].training).toBe(2);
    expect(p.stable[0].stats).toEqual(start.stats);
    p = reduceTownProgress(p, { type: 'train', id: start.id, stat: 'speed' });
    expect(p.stable[0].stats.speed).toBe(start.stats.speed + 1);
    expect(p.stable[0].training).toBe(1);
    p = reduceTownProgress(p, { type: 'train', id: start.id, stat: 'turning' });
    while (p.stable[0].stats.speed < p.stable[0].maxStats.speed && p.stable[0].training) {
      p = reduceTownProgress(p, { type: 'train', id: start.id, stat: 'speed' });
    }
    const capped = p;
    expect(reduceTownProgress(p, { type: 'train', id: start.id, stat: 'speed' }).stable[0].training).toBe(capped.stable[0].training);
  });
  it('keeps zero-valued catches and banks valid points with no candidates', () => {
    let p = reduceTownProgress(emptyTownProgress(), { type: 'deposit', points: 5, horses: [{ number: 0, lookId: 0, seed: 1 }] });
    expect(p.pending[0][0].number).toBe(0);
    p = reduceTownProgress(p, { type: 'deposit', points: 2, horses: [{ number: -1, lookId: 0, seed: 1 }] });
    expect(p).toMatchObject({ score: 7, points: 7, pending: [[{ number: 0 }]] });
  });
});
