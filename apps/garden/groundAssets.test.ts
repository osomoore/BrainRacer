import { describe, expect, it } from 'vitest';
import { groundArtKey, groundArtUrl, groundHexRow, groundVariant, illustrationBakeKey, GROUND_ART_VARIANTS } from './groundAssets';

describe('garden ground art', () => {
  it('builds bounded theme/state asset paths', () => {
    expect(groundArtKey('meadow','wild',2)).toBe('garden/ground/meadow/wild/v2');
    expect(groundArtUrl('woodland','cleared',4)).toBe('/garden/ground/woodland/cleared/v4.png');
    expect(GROUND_ART_VARIANTS).toEqual([1,2,3,4]);
  });

  it('chooses a stable variant for each seed and plot', () => {
    expect(groundVariant(71,'2,-4')).toBe(groundVariant(71,'2,-4'));
    expect(groundVariant(71,'2,-4')).not.toBe(groundVariant(72,'2,-4'));
    for (let seed=0;seed<100;seed++) expect(groundVariant(seed,'2,-4')).toBeGreaterThanOrEqual(1);
    for (let seed=0;seed<100;seed++) expect(groundVariant(seed,'2,-4')).toBeLessThanOrEqual(4);
  });

  it('matches the flat-sided 48 by 32 hex silhouette with integer row bounds', () => {
    expect(groundHexRow(15)).toEqual([0,48]);
    expect(groundHexRow(0)).toEqual([23,25]);
    expect(groundHexRow(7)).toEqual([2,46]);
    expect(groundHexRow(8)).toEqual([0,48]);
    expect(groundHexRow(31)).toEqual([23,25]);
  });

  describe('illustrationBakeKey', () => {
    const base = {
      theme: 'meadow' as const, artState: 'cleared' as const, variant: 2, useAsset: true,
      points: 3, state: 'mature', stage: 'mature', variety: 'daisy', color: 0xff00ff,
      seedReady: false, detail: 11,
    };

    it('differs when the per-tile wilt/plant detail hash differs, so plots do not share a cache entry', () => {
      expect(illustrationBakeKey(base)).not.toBe(illustrationBakeKey({ ...base, detail: 12 }));
    });

    it('differs when the resolved generated art key differs, even if every other field matches', () => {
      const withArt = illustrationBakeKey({ ...base, generatedKey: 'garden/plant/mature/map/meadow/daisy/v1' });
      const withOtherArt = illustrationBakeKey({ ...base, generatedKey: 'garden/plant/mature/map/meadow/daisy/v2' });
      const withoutArt = illustrationBakeKey(base);
      expect(withArt).not.toBe(withOtherArt);
      expect(withArt).not.toBe(withoutArt);
    });

    it('embeds the generated mature art key verbatim, so the HUD can detect it for the larger panel slot', () => {
      const key = illustrationBakeKey({ ...base, generatedKey: 'garden/plant/mature/map/meadow/daisy/v1' });
      expect(key).toContain('garden/plant/mature/map/meadow/daisy/v1');
    });

    it('is stable for identical input', () => {
      expect(illustrationBakeKey(base)).toBe(illustrationBakeKey({ ...base }));
    });
  });
});
