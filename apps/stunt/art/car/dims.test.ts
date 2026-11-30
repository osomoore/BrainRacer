import { describe, expect, it } from 'vitest';
import { CATALOGS } from '../../../workshop/content';
import { defaultModel } from '../../../workshop/logic/stats';
import { STUNT, STUNT_CAR } from '../../config';
import { carDims } from './dims';

const base = { ...defaultModel(CATALOGS.race), size: 'size.medium' };

describe('car dims', () => {
  it('the default van is about carFitUnits tall', () => {
    const d = carDims({ ...base, body: 'body.van' });
    expect(Math.abs(d.height - STUNT.carFitUnits * STUNT.unitPx)).toBeLessThan(2);
  });
  it('one scale for all: van taller than sports car, pickup longer', () => {
    const van = carDims({ ...base, body: 'body.van' }), sp = carDims({ ...base, body: 'body.sports' }), tr = carDims({ ...base, body: 'body.truck' });
    expect(van.height).toBeGreaterThan(tr.height);
    expect(tr.height).toBeGreaterThan(sp.height);
    expect(tr.halfLength).toBeGreaterThan(van.halfLength);
  });
  it('accessories never change the body size', () => {
    const a = carDims({ ...base, body: 'body.van', extra: 'extra.roofRack' }), b = carDims({ ...base, body: 'body.van', extra: 'extra.rocket', bumpers: 'bumpers.big' });
    expect(b.height).toBe(a.height);
    expect(b.halfLength).toBe(a.halfLength);
  });
  it('every body fits through the gate opening', () => {
    for (const body of ['body.van', 'body.sports', 'body.truck']) expect(carDims({ ...base, body }).height).toBeLessThan(STUNT.openingUnits * STUNT.unitPx);
    expect(STUNT_CAR.worldScale).toBeGreaterThan(0);
  });
});
