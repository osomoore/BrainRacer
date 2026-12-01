import { beforeEach, describe, expect, it } from 'vitest';
import { RACE_VARIANTS } from '../../workshop/content/race/variants';
import { CATALOGS } from '../../workshop/content';
import { STUNT } from '../config';
import {
  BODY_SPORTS, BODY_TRUCK, clampFreestyleMax, defaultSettings, sanitizeSettings, withSettings, BODY_VAN, carModel, defaultStuntSave, DEFAULT_CAR, equip, finishTrack, loadStuntSave, nextUnlock,
  saveStuntSave, selectVehicle, setStuntStorage, starsForTrack, UNLOCK_ORDER, type StorageLike,
} from './save';

function fake(): StorageLike & { m: Map<string, string> } {
  const m = new Map<string, string>();
  return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) };
}
const fin = (level: 'starting' | 'mid' | 'advanced' | 'freestyle', stars = 3) => ({ level, seed: 7, tricks: 3, answers: [{ kind: 'number' as const, value: 4 }], stars });

describe('save', () => {
  beforeEach(() => setStuntStorage(undefined));
  it('default car and unlock ids exist in the Race Shop, are visible cosmetics', () => {
    const ids = new Set(RACE_VARIANTS.map((v) => v.id));
    for (const v of Object.values(DEFAULT_CAR)) expect(ids.has(v)).toBe(true);
    for (const v of UNLOCK_ORDER) {
      expect(ids.has(v)).toBe(true);
      expect(Object.values(DEFAULT_CAR)).not.toContain(v);
      expect(v.startsWith('body.') || v.startsWith('gears.') || v.startsWith('size.')).toBe(false);
    }
    expect(new Set(UNLOCK_ORDER).size).toBe(UNLOCK_ORDER.length);
    expect(Object.keys(DEFAULT_CAR)).not.toContain('body');
  });
  it('round-trips per profile under the save key', () => {
    const s = fake();
    setStuntStorage(s);
    const a = { ...defaultStuntSave(), stars: 5, level: 'mid' as const, tracksDone: 2 };
    saveStuntSave('p1', a);
    saveStuntSave('p2', { ...defaultStuntSave(), stars: 1 });
    expect(Object.keys(JSON.parse(s.m.get(STUNT.saveKey)!))).toEqual(['p1', 'p2']);
    expect(loadStuntSave('p1')).toEqual(a);
    expect(loadStuntSave('p2').stars).toBe(1);
    expect(loadStuntSave('nobody')).toEqual(defaultStuntSave());
  });
  it('wipes v1 and other non-v2 saves, repairs v2 fields, tolerates garbage', () => {
    const s = fake();
    setStuntStorage(s);
    s.m.set(STUNT.saveKey, '{not json');
    expect(loadStuntSave('p')).toEqual(defaultStuntSave());
    s.m.set(STUNT.saveKey, JSON.stringify({ p: { version: 1, stars: 9, level: 'hard', unlocked: ['paint.red'], car: {}, tracksDone: 4 } }));
    expect(loadStuntSave('p')).toEqual(defaultStuntSave());
    s.m.set(STUNT.saveKey, JSON.stringify({ p: {
      version: 2, stars: -3, level: 'zzz', vehicles: ['body.truck', 'body.jeep', 1], vehicle: 'body.jeep',
      unlocked: [1, 'paint.red', 'body.jeep', 'gears.speedy'], car: { wheels: 5, paint: 'paint.red', extra: 'extra.rocket', body: 'body.truck' },
      tracksDone: 'x', completed: { mid: 2, zzz: 3, advanced: -1 }, lastTrack: { level: 'mid', seed: 3, tricks: 3, answers: [{ kind: 'bad' }] },
    } }));
    const l = loadStuntSave('p');
    expect(l.stars).toBe(0);
    expect(l.level).toBe('starting');
    expect(l.vehicles).toEqual([BODY_VAN, BODY_TRUCK]);
    expect(l.vehicle).toBe(BODY_VAN);
    expect(l.unlocked).toContain('paint.red');
    expect(l.unlocked).not.toContain('body.jeep');
    expect(l.unlocked).not.toContain('gears.speedy');
    expect(l.car.paint).toBe('paint.red');
    expect(l.car.wheels).toBe(DEFAULT_CAR.wheels);
    expect(l.car.extra).toBe(DEFAULT_CAR.extra); // not unlocked
    expect(l.car.body).toBeUndefined();
    expect(l.completed).toEqual({ mid: 2 });
    expect(l.lastTrack).toBeNull();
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
  it('carModel is a full medium Race Shop model of the driven body', () => {
    const m = carModel(defaultStuntSave());
    expect(m.body).toBe(BODY_VAN);
    expect(m.size).toBe('size.medium');
    const aspects = new Set(CATALOGS.race.aspects.map((a) => a.id));
    for (const a of aspects) expect(m[a], a).toBeTruthy();
  });
  it('finishTrack awards one visible part in order, counts, replaces lastTrack', () => {
    let s = defaultStuntSave();
    const r1 = finishTrack(s, fin('starting', 2));
    expect(r1.unlockedPart).toBe(UNLOCK_ORDER[0]);
    expect(r1.unlockedVehicle).toBeNull();
    s = r1.save;
    expect(s.stars).toBe(2);
    expect(s.tracksDone).toBe(1);
    expect(s.completed).toEqual({ starting: 1 });
    expect(s.unlocked).toContain(UNLOCK_ORDER[0]);
    expect(s.car).toEqual(defaultStuntSave().car); // unlocked, not equipped
    expect(s.lastTrack).toEqual({ level: 'starting', seed: 7, tricks: 3, answers: [{ kind: 'number', value: 4 }] });
    const r2 = finishTrack(s, { ...fin('starting'), seed: 99 });
    expect(r2.unlockedPart).toBe(UNLOCK_ORDER[1]);
    expect(r2.save.lastTrack?.seed).toBe(99);
    expect(s.tracksDone).toBe(1); // input not mutated
  });
  it('lastTrack keeps the independent flag through finish and reload', () => {
    const r = finishTrack(defaultStuntSave(), { ...fin('mid'), independent: true });
    expect(r.save.lastTrack?.independent).toBe(true);
    saveStuntSave('p', r.save);
    expect(loadStuntSave('p').lastTrack?.independent).toBe(true);
    expect(finishTrack(defaultStuntSave(), fin('mid')).save.lastTrack).not.toHaveProperty('independent');
  });
  it('a Freestyle lastTrack keeps its range and operators through finish and reload', () => {
    const r = finishTrack(defaultStuntSave(), { ...fin('mid'), level: 'freestyle', freestyle: { max: 70, op: 'both' } });
    saveStuntSave('p', r.save);
    const back = loadStuntSave('p');
    expect(back.lastTrack?.level).toBe('freestyle');
    expect(back.lastTrack?.freestyle).toEqual({ max: 70, op: 'both' });
    expect(back.completed).toEqual({ freestyle: 1 });
  });
  it('vehicles: sports after mid, pickup after advanced, once', () => {
    let s = defaultStuntSave();
    expect(finishTrack(s, fin('starting')).save.vehicles).toEqual([BODY_VAN]);
    const m = finishTrack(s, fin('mid'));
    expect(m.unlockedVehicle).toBe(BODY_SPORTS);
    s = m.save;
    expect(s.vehicles).toEqual([BODY_VAN, BODY_SPORTS]);
    const a = finishTrack(s, fin('advanced'));
    expect(a.unlockedVehicle).toBe(BODY_TRUCK);
    expect(a.save.vehicles).toEqual([BODY_VAN, BODY_SPORTS, BODY_TRUCK]);
    const again = finishTrack(a.save, fin('mid'));
    expect(again.unlockedVehicle).toBeNull();
    expect(again.save.vehicles).toEqual([BODY_VAN, BODY_SPORTS, BODY_TRUCK]);
    expect(again.save.completed.mid).toBe(2);
  });
  it('no part left: still counts', () => {
    const s = { ...defaultStuntSave(), unlocked: [...Object.values(DEFAULT_CAR), ...UNLOCK_ORDER] };
    const r = finishTrack(s, fin('starting'));
    expect(r.unlockedPart).toBeNull();
    expect(r.save.tracksDone).toBe(1);
  });
  it('equip and selectVehicle only allow what is owned', () => {
    const s = defaultStuntSave();
    expect(equip(s, 'paint.red')).toBe(s);
    expect(equip(s, 'body.sports')).toBe(s);
    const u = { ...s, unlocked: [...s.unlocked, 'paint.red', 'wheels.racing'] };
    expect(equip(u, 'paint.red').car.paint).toBe('paint.red');
    expect(equip(u, 'wheels.racing').car.wheels).toBe('wheels.racing');
    expect(selectVehicle(s, BODY_SPORTS)).toBe(s);
    const v = { ...s, vehicles: [BODY_VAN, BODY_SPORTS] };
    expect(selectVehicle(v, BODY_SPORTS).vehicle).toBe(BODY_SPORTS);
    expect(carModel(selectVehicle(v, BODY_SPORTS)).body).toBe(BODY_SPORTS);
  });
});

describe('settings', () => {
  it('defaults: continuous problems, show calculation on, Freestyle 20 and Addition', () => {
    expect(defaultStuntSave().version).toBe(3);
    expect(defaultStuntSave().settings).toEqual({ independent: false, showCalc: true, freestyleMax: 20, freestyleOp: 'add' });
  });
  it('a v2 save keeps its data and gets default settings; bad settings are repaired', () => {
    const s = fake();
    setStuntStorage(s);
    s.m.set(STUNT.saveKey, JSON.stringify({ p: { version: 2, stars: 7, level: 'mid' }, q: { version: 3, stars: 1, settings: { independent: true, showCalc: 'x', freestyleMax: 47, freestyleOp: 'both' } } }));
    const p = loadStuntSave('p');
    expect(p.stars).toBe(7);
    expect(p.version).toBe(3);
    expect(p.settings).toEqual(defaultSettings());
    expect(loadStuntSave('q').settings).toEqual({ independent: true, showCalc: true, freestyleMax: 50, freestyleOp: 'both' });
  });
  it('settings round-trip and the range snaps to steps of 10 within 10..100', () => {
    const s = fake();
    setStuntStorage(s);
    saveStuntSave('p', withSettings(defaultStuntSave(), { independent: true, freestyleMax: 90, freestyleOp: 'sub' }));
    expect(loadStuntSave('p').settings).toEqual({ independent: true, showCalc: true, freestyleMax: 90, freestyleOp: 'sub' });
    expect([clampFreestyleMax(0), clampFreestyleMax(14), clampFreestyleMax(250), clampFreestyleMax(NaN)]).toEqual([10, 10, 100, 20]);
    expect(sanitizeSettings(null)).toEqual(defaultSettings());
  });
});
