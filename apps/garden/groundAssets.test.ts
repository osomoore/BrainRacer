import { describe, expect, it } from 'vitest';
import { groundArtKey, groundArtUrl, groundHexRow, groundVariant, GROUND_ART_VARIANTS } from './groundAssets';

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
});
