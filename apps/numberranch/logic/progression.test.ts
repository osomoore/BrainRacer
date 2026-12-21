import { describe, expect, it } from 'vitest';
import { createMount, emptyTownProgress, GEAR, gearEffects, mountModifiers, reduceTownProgress, trainingPrice, upgradePrice } from './progression';

const horses = [{ number: 8, lookId: 2, seed: 34 }, { number: 8, lookId: 2, seed: 35 }];
describe('town progression', () => {
  it('banks score and automatically keeps first copies while paying duplicates in caught order', () => {
    const p = reduceTownProgress(emptyTownProgress(), { type: 'deposit', points: 4, horses });
    expect(p).toMatchObject({ score: 4, points: 1, pending: [], nextId: 3 });
    expect(p.stable).toHaveLength(1);
    expect(p.stable[0].stats).toEqual(createMount(horses[0], 'mount-1').stats);
    expect(p.stable[0].bonuses).toEqual({ speed: 0, acceleration: 0, turning: 0, stamina: 0 });
  });
  it('resolves a legacy pending trip exactly once on keep; skip discards it', () => {
    let p = reduceTownProgress(emptyTownProgress(), { type: 'deposit', points: 3, horses });
    p = reduceTownProgress(p, { type: 'deposit', points: 2, horses: [horses[1]] });
    p = reduceTownProgress(p, { type: 'keep', id: 'mount-2' });
    expect(p.stable.map(m => m.id)).toEqual(['mount-1']);
    expect(p.points).toBe(2);
    expect(p.pending).toEqual([]);
    p = { ...p, pending: [[createMount(horses[0], 'mount-3')]] };
    p = reduceTownProgress(p, { type: 'skip', id: 'mount-3' });
    expect(p.pending).toEqual([]);
    expect(reduceTownProgress({ ...p, pending: [[createMount(horses[0], 'mount-4')]] }, { type: 'skip', id: 'mount-3' }).pending).toHaveLength(1);
  });
  it('rejects invalid actions and insufficient money without changing state', () => {
    const p = emptyTownProgress();
    expect(reduceTownProgress(p, { type: 'deposit', points: -1, horses })).toBe(p);
    expect(reduceTownProgress(p, { type: 'deposit', points: 0, horses: [] })).toBe(p);
    expect(reduceTownProgress(p, { type: 'buy', id: GEAR[0].id })).toBe(p);
    expect(reduceTownProgress(p, { type: 'keep', id: 'unknown' })).toBe(p);
  });
  it('spends on gear, auto equips, upgrades by tier and applies distinct modifiers', () => {
    let p = { ...emptyTownProgress(), points: 20 };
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
    let p = reduceTownProgress(emptyTownProgress(), { type: 'deposit', points: 1, horses: [horses[0]] });
    const start = p.stable[0];
    p = { ...p, points: 100 };
    p = reduceTownProgress(p, { type: 'ride', id: start.id, distance: 2800 });
    expect(p.stable[0].training).toBe(0);
    expect(p.stable[0].stats).toEqual(start.stats);
    p = reduceTownProgress(p, { type: 'train', id: start.id, stat: 'speed' });
    expect(p.stable[0].stats.speed).toBe(start.stats.speed + 1);
    expect(p.stable[0].training).toBe(0);
    p = reduceTownProgress(p, { type: 'train', id: start.id, stat: 'turning' });
    while (p.stable[0].stats.speed < p.stable[0].maxStats.speed && p.stable[0].training) {
      p = reduceTownProgress(p, { type: 'train', id: start.id, stat: 'speed' });
    }
    const capped = p;
    expect(reduceTownProgress(p, { type: 'train', id: start.id, stat: 'speed' }).stable[0].training).toBe(capped.stable[0].training);
  });
  it('filters new deposits to catalog values while banking valid points', () => {
    const p = reduceTownProgress(emptyTownProgress(), { type: 'deposit', points: 5, horses: [{ number: 0, lookId: 0, seed: 1 }, { number: 101, lookId: 1, seed: 2 }, { number: 100, lookId: 3, seed: 4 }] });
    expect(p).toMatchObject({ score: 5, points: 0, stable: [{ number: 100 }], pending: [] });
  });

  it('uses the number based bonus cap independently for every stat', () => {
    const m = createMount({ number: 21, lookId: 0, seed: 0 }, 'm');
    expect(m.maxStats.speed).toBe(m.stats.speed + 3);
    expect(createMount({ number: 3, lookId: 0, seed: 0 }, 'm').maxStats.speed - createMount({ number: 3, lookId: 0, seed: 0 }, 'm').stats.speed).toBe(1);
    expect(createMount({ number: 100, lookId: 0, seed: 0 }, 'm').maxStats.speed - createMount({ number: 100, lookId: 0, seed: 0 }, 'm').stats.speed).toBe(11);
  });
  it('prices paid training by stat tier and applies each lasso effect independently', () => {
    const m = createMount({ number: 21, lookId: 0, seed: 0 }, 'm');
    expect(trainingPrice(m, 'speed')).toBe(6);
    let p = { ...emptyTownProgress(), points: 6, stable: [m] };
    p = reduceTownProgress(p, { type: 'train', id: 'm', stat: 'speed' });
    expect(p.points).toBe(0);
    expect(trainingPrice(p.stable[0], 'speed')).toBe(12);
    expect(gearEffects(GEAR.find(g => g.id === 'wide-loop')!, 2).loop).toBe(1.16);
    expect(gearEffects(GEAR.find(g => g.id === 'blue-blanket')!, 1)).toEqual({ loop: 1, throwSpeed: 1, reach: 1, grip: 1, saddleTurning: 1 });
  });
  it('scales a starter horse like a collected catalog mount and keeps dexterity pre-saddle', () => {
    const starter = mountModifiers(emptyTownProgress(), 21);
    const geared = mountModifiers({ ...emptyTownProgress(), gear: { 'trail-saddle': 2 }, equipped: { saddle: 'trail-saddle' } }, 21);
    expect(starter.turning).toBeGreaterThan(1);
    expect(geared.dexterity).toBe(starter.turning);
    expect(geared.turning).toBeCloseTo(starter.turning * 1.08);
    expect(geared.speed).toBe(starter.speed);
  });
});
