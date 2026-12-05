import { describe, expect, it } from 'vitest';
import { assignRegionTerrains, paletteForRegion, paletteForTheme, THEMES, themeForRegion, YARD_PALETTE, type Palette } from './palette';
import type { PlannerLayout } from './world';

const REGIONS = ['Genesis', 'Exodus', 'Psalms', 'Proverbs', 'Matthew', 'Revelation', 'Luke', 'Acts'];
const PALETTE_KEYS: readonly (keyof Palette)[] = [
  'wild', 'wildShade', 'wildAccents', 'soil', 'soilShade', 'soilLight',
  'foliage', 'foliageLight', 'flowers', 'fruit', 'feature',
];

describe('palette', () => {
  it('is deterministic: the same region always resolves to the same theme and palette', () => {
    for (const region of REGIONS) {
      const theme = themeForRegion(region);
      const palette = paletteForRegion(region);
      for (let i = 0; i < 5; i++) {
        expect(themeForRegion(region)).toBe(theme);
        expect(paletteForRegion(region)).toBe(palette);
      }
    }
  });

  it('resolves a theme from THEMES for every region, and a stable fallback for no region', () => {
    for (const region of REGIONS) expect(THEMES).toContain(themeForRegion(region));
    expect(THEMES).toContain(themeForRegion(undefined));
    expect(themeForRegion(undefined)).toBe(themeForRegion(undefined));
  });

  it('every theme (and the yard palette) supplies every palette key with a non-empty value', () => {
    const palettes = [...THEMES.map(paletteForTheme), YARD_PALETTE];
    for (const palette of palettes) {
      for (const field of PALETTE_KEYS) {
        const value = palette[field];
        expect(value, `missing ${field}`).toBeDefined();
        if (Array.isArray(value)) expect(value.length).toBeGreaterThan(0);
        else expect(String(value).length).toBeGreaterThan(0);
      }
    }
  });

  it('spreads regions across more than one theme', () => {
    const themes = new Set(REGIONS.map(themeForRegion));
    expect(themes.size).toBeGreaterThan(1);
  });

  it('assigns touching regions different terrain and preserves a complete existing assignment', () => {
    const layout = { cells: [
      { q: 0, r: 0, type: 'question', region: 'a' },
      { q: 1, r: 0, type: 'plaza', region: 'a' },
      { q: 2, r: 0, type: 'question', region: 'b' },
      { q: 3, r: 0, type: 'plaza', region: 'b' },
      { q: 4, r: 0, type: 'question', region: 'c' },
    ] } as unknown as PlannerLayout;
    const terrain = assignRegionTerrains(layout, 'first-map-seed');
    expect(terrain.a).not.toBe(terrain.b);
    expect(terrain.b).not.toBe(terrain.c);
    expect(assignRegionTerrains(layout, 'other-seed', terrain)).toEqual(terrain);
  });
});
