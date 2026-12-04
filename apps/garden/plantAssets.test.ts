import { describe, expect, it } from 'vitest';
import { plantArtAxis, plantArtKey, plantVariantForQuestion, resolvePlantArtKey, gardenAtlasKey, gardenAtlasUrl } from './plantAssets';

describe('garden plant art addressing', () => {
  it('hashes question IDs stably into variants 1 through 4', () => {
    const variants = Array.from({ length: 1000 }, (_, id) => plantVariantForQuestion(id));
    expect(variants).toEqual(Array.from({ length: 1000 }, (_, id) => plantVariantForQuestion(id)));
    expect(variants.every(variant => variant >= 1 && variant <= 4)).toBe(true);
  });

  it('uses one question variant at every stage and preserves the flowering/tree axes', () => {
    const variant = plantVariantForQuestion(47381);
    expect(['wild', 'seedling', 'young', 'mature'].map(stage =>
      plantArtKey(stage as 'wild' | 'seedling' | 'young' | 'mature', 'map', 'meadow', 'maple', variant),
    )).toEqual(['wild', 'seedling', 'young', 'mature'].map(stage => `garden/plant/${stage}/map/meadow/maple/v${variant}`));
    expect(plantArtAxis('daisy', 'wetland')).toBe('wetland');
    expect(plantArtAxis('magnolia', 'sandy')).toBe('sandy');
    expect(plantArtAxis('maple', 'wetland')).toBe('natural');
  });

  it('falls back from a missing variant to v1 and returns undefined for missing stage art', () => {
    const available = new Set(['garden/plant/mature/map/meadow/daisy/v1']);
    expect(resolvePlantArtKey('mature', 'map', 'meadow', 'daisy', 4, key => available.has(key)))
      .toBe('garden/plant/mature/map/meadow/daisy/v1');
    expect(resolvePlantArtKey('young', 'map', 'meadow', 'daisy', 4, key => available.has(key))).toBeUndefined();
  });

  it('addresses theme atlas sheets', () => {
    expect(gardenAtlasKey('meadow')).toBe('garden/atlas/meadow');
    expect(gardenAtlasUrl('meadow','png')).toBe('garden/atlases/meadow.png');
    expect(gardenAtlasUrl('meadow','json')).toBe('garden/atlases/meadow.json');
  });

  // GitHub Pages serves the game from a subpath (/BrainRacer/), so a root-absolute
  // asset URL resolves off the site root and 404s, silently falling back to procedural art.
  it('keeps atlas urls relative so they resolve under a base path', () => {
    for (const extension of ['png','json'] as const) {
      expect(gardenAtlasUrl('meadow',extension).startsWith('/')).toBe(false);
      expect(new URL(gardenAtlasUrl('meadow',extension),'https://example.com/BrainRacer/garden.html').pathname)
        .toBe(`/BrainRacer/garden/atlases/meadow.${extension}`);
    }
  });
});
