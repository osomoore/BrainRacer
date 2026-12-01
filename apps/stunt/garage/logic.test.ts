import { describe, expect, it } from 'vitest';
import { RACE_VARIANTS } from '../../workshop/content/race/variants';
import { defaultStuntSave, finishTrack, UNLOCK_ORDER, BODY_SPORTS } from '../logic/save';
import type { StuntPlayerSave } from '../core/types';
import { aspectOptions, garageAspects, garagePick, garageStep, initialGarageState, PART_LABEL, vehicleTiles, type GarageAction } from './logic';

const rich = (): StuntPlayerSave => {
  const d = defaultStuntSave();
  return { ...d, vehicles: ['body.van', BODY_SPORTS], unlocked: [...d.unlocked, 'paint.yellow', 'paint.red', 'wheels.racing', 'extra.rocket'] };
};

describe('garage logic', () => {
  it('fresh save has nothing to choose but the van', () => {
    const s = defaultStuntSave();
    expect(garageAspects(s)).toEqual([]);
    expect(vehicleTiles(s).map((v) => v.owned)).toEqual([true, false, false]);
    expect(vehicleTiles(s)[1].hint).toMatch(/50 stars/);
    expect(vehicleTiles(s)[2].hint).toMatch(/100 stars/);
    const r = garageStep(s, initialGarageState(s), 'down');
    expect(r.state.row).toBe('vehicle');
  });
  it('lists unlocked options, starter first', () => {
    const s = rich();
    expect(aspectOptions(s, 'paint')).toEqual(['paint.blue', 'paint.yellow', 'paint.red']);
    expect(garageAspects(s)).toEqual(['paint', 'wheels', 'extra']);
  });
  it('left/right on the part row equips live; up/down switch rows', () => {
    let s = rich();
    let st = initialGarageState(s);
    const go = (a: GarageAction) => { const r = garageStep(s, st, a); s = r.save; st = r.state; return r; };
    go('down'); go('down');
    expect(st.row).toBe('item');
    go('right');
    expect(s.car.paint).toBe('paint.yellow');
    go('right'); go('right');
    expect(s.car.paint).toBe('paint.red');
    go('left');
    expect(s.car.paint).toBe('paint.yellow');
    go('up'); go('right');
    expect(st.aspect).toBe(1);
    expect(st.item).toBe(0);
    go('down'); go('right');
    expect(s.car.wheels).toBe('wheels.racing');
    expect(go('confirm').close).toBe(true);
  });
  it('vehicle row drives owned vehicles only', () => {
    let s = rich();
    let st = initialGarageState(s);
    let r = garageStep(s, st, 'right'); s = r.save; st = r.state;
    expect(s.vehicle).toBe(BODY_SPORTS);
    r = garageStep(s, st, 'right'); s = r.save; st = r.state;
    expect(st.vehicle).toBe(2);
    expect(s.vehicle).toBe(BODY_SPORTS); // pickup locked: cursor moves, vehicle stays
    expect(garageStep(s, st, 'back').close).toBe(true);
  });
  it('taps pick directly', () => {
    const s = rich();
    const st = initialGarageState(s);
    expect(garagePick(s, st, 'vehicle', 1).save.vehicle).toBe(BODY_SPORTS);
    expect(garagePick(s, st, 'vehicle', 2).save.vehicle).toBe('body.van');
    expect(garagePick(s, st, 'item', 2).save.car.paint).toBe('paint.red');
  });
  it('every reward has a label and a Race Shop variant', () => {
    const ids = new Set(RACE_VARIANTS.map((v) => v.id));
    let s = defaultStuntSave();
    for (let i = 0; i < UNLOCK_ORDER.length; i++) s = finishTrack(s, { level: 'starting', seed: 1, tricks: 3, answers: [], stars: 10 }).save;
    for (const id of s.unlocked) { expect(ids.has(id)).toBe(true); expect(PART_LABEL[id], id).toBeTruthy(); }
    expect(garageAspects(s)).toEqual(['paint', 'wheels', 'extra', 'bumpers', 'engine', 'springs', 'shape']);
  });
});
