import { describe, expect, it } from 'vitest';
import { STUNT, STUNT_ART, STUNT_GEOM } from '../../config';
import { courseTopY, extentY, heightLines, labelScale, rampLabelSide, rampPlateCenter, rampPlateEdgeY } from './labels';

describe('labelScale', () => {
  it('keeps labels >= 40 px on screen at any zoom', () => {
    for (const z of [0.32, 0.4, 0.6, 0.8, 1, 1.1]) {
      const s = labelScale(z, 64);
      expect(64 * z * s).toBeGreaterThanOrEqual(40 - 1e-6);
      expect(s).toBeGreaterThanOrEqual(1);
    }
  });

  it('doubles the course numbers at both aim and close-up zoom', () => {
    const { labelFontPx, labelTextScale, maxLabelScale } = STUNT_ART;
    for (const zoom of [0.34, 0.5, 1]) {
      const screenPx = labelFontPx * labelTextScale * zoom * labelScale(zoom, labelFontPx, STUNT.minTextPx, maxLabelScale);
      expect(screenPx).toBeCloseTo(2 * Math.max(STUNT.minTextPx, labelFontPx * zoom));
    }
  });
});

describe('operator label side', () => {
  it('is below an addition and above a subtraction', () => {
    expect(rampLabelSide('+')).toBe('below');
    expect(rampLabelSide('-')).toBe('above');
  });
  const up = [{ x: 0, y: 500 }, { x: 100, y: 500 }, { x: 300, y: 300 }, { x: 400, y: 300 }];
  it('finds the vertical extent of the ground over a range', () => {
    expect(extentY(up, 150, 250)).toEqual({ top: 350, bottom: 450 });
  });
  it('hangs under the lowest ground for + and over the highest for −', () => {
    expect(rampPlateEdgeY('below', up, 200, 50, 20, 34)).toBe(450 + 34 + 20);
    expect(rampPlateEdgeY('above', up, 200, 50, 20, 34)).toBe(350 - 20);
    expect(rampPlateEdgeY('above', up, 200, 50, 20, 34, 100)).toBe(100);
  });

  it('keeps the ramp between the enlarged value plates at either end', () => {
    expect(rampPlateCenter(500, 100, 300, 900)).toBe(500);
    expect(rampPlateCenter(300, 100, 300, 900)).toBe(400);
    expect(rampPlateCenter(900, 100, 300, 900)).toBe(800);
  });
});

describe('courseTopY', () => {
  const ground = [{ x: 0, y: -1800 }, { x: 1000, y: -1800 }];
  const stunts = { loops: [{ x: 200, y: -1800, r: 90, segment: 0 }], pads: [], kicks: [], hoops: [], slows: [], pools: [] };

  it('clears a loop at height 20 but ignores it outside the badge footprint', () => {
    expect(courseTopY(ground, stunts, 180, 240)).toBe(-1980);
    expect(courseTopY(ground, stunts, 320, 400)).toBe(-1800);
  });

  it('accounts for the part of the gate jump under a value badge', () => {
    const launch = { x0: 300, x1: 400, speed: 1000, vx: 800, vy: -STUNT_GEOM.gravity / 4, segment: 1 };
    const geometry = { ...stunts, kicks: [launch] };
    const apexY = -1800 - STUNT_GEOM.gravity / 32;
    expect(courseTopY(ground, geometry, 550, 650)).toBeCloseTo(apexY);
    expect(courseTopY(ground, geometry, 650, 750)).toBeGreaterThan(apexY);
  });
});

describe('heightLines', () => {
  it('lists every integer height with every fifth stronger', () => {
    const l = heightLines(1, 10, 5);
    expect(l.map((x) => x.h)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(l.filter((x) => x.strong).map((x) => x.h)).toEqual([5, 10]);
  });
});
