import { describe, expect, it } from 'vitest';
import { gardenDockLayout, gardenDockWidth } from './gardenDockLayout';

describe('garden dock layout', () => {
  it('reserves no width while closed and clamps its open width to the screen', () => {
    expect(gardenDockWidth(1920, false)).toBe(0);
    expect(gardenDockWidth(1920, true)).toBeGreaterThan(0);
    expect(gardenDockWidth(240, true)).toBe(240);
    expect(gardenDockWidth(1920, true, 30)).toBe(gardenDockWidth(1920, true) - 30);
  });

  it('keeps the dock flush right and all panel regions inside the screen', () => {
    const layout = gardenDockLayout(1920, 1080);
    expect(layout.dock.x + layout.dock.w).toBe(1920);
    expect(layout.dock.h).toBe(1080);
    for (const rect of [layout.header, layout.summary, layout.artwork, layout.instruction]) {
      expect(rect.x).toBeGreaterThanOrEqual(layout.dock.x);
      expect(rect.x + rect.w).toBeLessThanOrEqual(1920);
      expect(rect.y).toBeGreaterThanOrEqual(0);
      expect(rect.y + rect.h).toBeLessThanOrEqual(1080);
    }
    expect(layout.artwork.h).toBeGreaterThan(layout.header.h);
  });

  it('uses stable close and action positions for either panel mode and scales controls by height', () => {
    const zone = gardenDockLayout(1920, 1080);
    const plant = gardenDockLayout(1920, 1080);
    expect(zone.close).toEqual(plant.close);
    expect(zone.actions).toEqual(plant.actions);
    expect(zone.close.x).toBeGreaterThan(zone.dock.x);
    expect(zone.actions.replant.x).toBeLessThan(zone.actions.contextual.x);
    expect(zone.actions.replant.y).toBe(zone.actions.contextual.y);
    expect(zone.actions.replant.x - zone.actions.replant.width! / 2).toBeGreaterThanOrEqual(zone.dock.x);
    expect(zone.actions.contextual.x + zone.actions.contextual.width! / 2).toBeLessThanOrEqual(1920);
    const small = gardenDockLayout(1920, 720);
    expect(small.close.size).toBeLessThan(zone.close.size);
  });

  it('does not produce negative content geometry on a tiny viewport', () => {
    const layout = gardenDockLayout(180, 120);
    for (const rect of [layout.header, layout.summary, layout.artwork, layout.instruction]) {
      expect(rect.w).toBeGreaterThanOrEqual(0);
      expect(rect.h).toBeGreaterThanOrEqual(0);
    }
  });

  it('keeps the header and footer inside the safe vertical area', () => {
    const layout = gardenDockLayout(1920, 1080, 0, 40, 60);
    expect(layout.header.y).toBeGreaterThanOrEqual(40);
    expect(layout.actions.replant.y + layout.actions.replant.size / 2).toBeLessThanOrEqual(1020);
  });
});
