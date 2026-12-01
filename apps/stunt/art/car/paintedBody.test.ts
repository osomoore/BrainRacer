import { expect, it, vi } from 'vitest';
import { isRaceBodyKey } from './index';
import { bodySide } from '../../../workshop/art/race/drawSide';
import { raceGeom, raceLooks } from '../../../workshop/art/race/geometry';
import { carModel, defaultStuntSave, UNLOCK_ORDER, VEHICLE_ORDER } from '../../logic/save';
import { defaultModel } from '../../../workshop/logic/stats';
import { CATALOGS } from '../../../workshop/content';

vi.mock('phaser', () => ({ default: {} }));

it('every vehicle x paint body texture key is skipped from painted art and keeps its own body', () => {
  const base = defaultStuntSave();
  for (const vehicle of VEHICLE_ORDER) for (const paint of UNLOCK_ORDER.filter((id) => id.startsWith('paint.')).concat('paint.blue')) {
    const m = { ...defaultModel(CATALOGS.race), ...carModel({ ...base, vehicle, car: { ...base.car, paint } }) };
    const L = raceLooks(m);
    const key = bodySide(L, raceGeom(L), m.paint, { body: m.body, shape: m.shape }).key;
    expect(isRaceBodyKey(key)).toBe(true);
    expect(key).toContain(`:${vehicle}:`);
  }
});
