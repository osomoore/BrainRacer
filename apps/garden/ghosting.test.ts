import { describe, expect, it } from 'vitest';
import { ghostTap, regionTileIds } from './ghosting';

describe('regionTileIds', () => {
  it('groups coordinate ids by region and skips tiles without one', () => {
    expect(regionTileIds([
      { q: 1, r: 2, kind: 'land', territory: 0, region: 'north' },
      { q: -1, r: 0, kind: 'question', territory: 1, region: 'south' },
      { q: 3, r: 4, kind: 'decoration', territory: 0, region: 'north' },
      { q: 0, r: 0, kind: 'house', territory: 0 },
    ])).toEqual(new Map([
      ['north', ['1,2', '3,4']],
      ['south', ['-1,0']],
    ]));
  });
});

describe('ghostTap', () => {
  it('ghosts a region on the first tap', () => {
    expect(ghostTap({ tileRegion: 'north' })).toEqual({ type: 'ghost', region: 'north' });
  });

  it('opens a region when tapped again and ghosts a newly tapped region', () => {
    expect(ghostTap({ tileRegion: 'north', ghostedRegion: 'north' })).toEqual({ type: 'open', region: 'north' });
    expect(ghostTap({ tileRegion: 'south', ghostedRegion: 'north' })).toEqual({ type: 'ghost', region: 'south' });
  });

  it('opens unregional tiles directly when no region is ghosted', () => {
    expect(ghostTap({})).toEqual({ type: 'open-direct' });
  });

  it('dismisses a ghost when an unregional tile is tapped', () => {
    expect(ghostTap({ tileRegion: undefined, ghostedRegion: 'north' })).toEqual({ type: 'dismiss' });
  });
});
