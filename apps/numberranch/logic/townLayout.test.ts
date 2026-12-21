import { describe, expect, it } from 'vitest';
import { townBarriers, townGroundContains, townHorseSpots, townPlaceAt } from './townLayout';

describe('town interaction layout', () => {
  const center = { x: 2400, y: 1800 };
  it('recognizes the fenced Corral and saloon street zone relative to depot center', () => {
    expect(townPlaceAt(center, { x: 2050, y: 1420 })).toBe('corral');
    expect(townPlaceAt(center, { x: 1900, y: 1985 })).toBe('outfitter');
  });
  it('keeps the depot and the open street outside place zones', () => {
    expect(townPlaceAt(center, center)).toBeNull();
    expect(townPlaceAt(center, { x: center.x, y: center.y + 70 })).toBeNull();
  });
  it('exports translated horse spots and a central corral gate in its barrier segments', () => {
    expect(townHorseSpots(center)).toHaveLength(4);
    expect(townHorseSpots(center)[0].x).toBe(center.x - 455);
    const barriers = townBarriers(center);
    expect(barriers).toContainEqual({ ax: center.x - 660, ay: center.y - 180, bx: center.x - 440, by: center.y - 180 });
    expect(barriers).toContainEqual({ ax: center.x - 260, ay: center.y - 180, bx: center.x - 40, by: center.y - 180 });
    expect(barriers).toContainEqual({ ax: center.x - 500 - 190, ay: center.y + 390 + 125, bx: center.x - 500 + 190, by: center.y + 390 + 125 });
    expect(barriers).toContainEqual({ ax: center.x - 455 - 85, ay: center.y - 435 + 62.5, bx: center.x - 455 + 85, by: center.y - 435 + 62.5 });
  });
  it('marks street and district footprints for scenery exclusion', () => {
    expect(townGroundContains(center,{x:center.x,y:center.y+70})).toBe(true);
    expect(townGroundContains(center,{x:center.x-500,y:center.y+390})).toBe(true);
    expect(townGroundContains(center,{x:center.x+1000,y:center.y+1000})).toBe(false);
  });
});
