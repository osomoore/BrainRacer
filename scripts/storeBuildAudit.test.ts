import { describe, expect, it } from 'vitest';
import { workshopName } from '../shared/brand';
import { containsLegacyProfileName, filterStoreAssetPaths, findMissingPublicReferences } from './storeBuildAudit';

describe('store build asset filtering', () => {
  it('keeps only Workshop runtime public assets and normalizes separators', () => {
    expect(filterStoreAssetPaths([
      'audio/workshop/manifest.json', 'art\\workshop\\manifest.json',
      'audio/music/title.ogg', 'icons/icon-192.png', 'scenes/scene_001.png',
    ])).toEqual(['art/workshop/manifest.json', 'audio/workshop/manifest.json']);
  });
});

describe('store public reference guard', () => {
  it('allows Workshop manifests and rejects references to other public trees', () => {
    const roots = ['audio', 'art', 'icons', 'scenes'];
    const built = new Set(['audio/workshop/manifest.json', 'art/workshop/paint.png']);
    expect(findMissingPublicReferences("const a = 'audio/workshop/manifest.json';", roots, built)).toEqual([]);
    expect(findMissingPublicReferences("const a = '/scenes/scene_001.png';", roots, built)).toEqual(['scenes/scene_001.png']);
  });

  it('checks document-relative public URLs from built chunks', () => {
    expect(findMissingPublicReferences("fetch('audio/music/unused.ogg');", ['audio'], new Set(), 'assets/game.js'))
      .toContain('audio/music/unused.ogg');
  });

  it('rejects references that traverse outside the built output', () => {
    expect(findMissingPublicReferences("const a = '../../audio/workshop/x.ogg';", ['audio'], new Set())).toEqual(['[unsafe traversal]']);
    expect(filterStoreAssetPaths(['audio/workshop/../../outside.png', '/art/workshop/no.png'])).toEqual([]);
  });
});

describe('legacy profile output guard', () => {
  it('detects blocked names without exposing them in the build error', () => {
    expect(containsLegacyProfileName(workshopName, ['OldName'])).toBe(false);
    expect(containsLegacyProfileName('profile: OldName', ['OldName'])).toBe(true);
  });
});
