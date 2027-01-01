import { describe, expect, it } from 'vitest';
import { workshopName } from '../shared/brand';
import { containsLegacyProfileName, filterStoreAssetPaths, findMissingPublicReferences, isTextAsset, storeArtManifestFiles } from './storeBuildAudit';

describe('store build asset filtering', () => {
  it('keeps only Workshop runtime public assets and normalizes separators', () => {
    expect(filterStoreAssetPaths([
      'audio/workshop/manifest.json', 'art\\workshop\\manifest.json',
      'audio/music/title.ogg', 'icons/icon-192.png', 'scenes/scene_001.png',
    ])).toEqual(['art/workshop/manifest.json', 'audio/workshop/manifest.json']);
  });
});

describe('Workshop art manifest geometry', () => {
  it('validates original, cropped, and compact references while retaining original dimensions', () => {
    expect(storeArtManifestFiles({
      baked: { file: 'baked.webp', w: 100, h: 80, crop: { x: 4, y: 7, w: 90, h: 60 } },
      backdrop: { file: 'room.webp', w: 1024, h: 576, compact: { file: 'room-768.webp', w: 768, h: 432 } },
    })).toEqual(['baked.webp', 'room.webp', 'room-768.webp']);
  });

  it('rejects unsafe references and crop or compact bounds that exceed the original', () => {
    expect(() => storeArtManifestFiles({ bad: { file: '../outside.png', w: 100, h: 80 } })).toThrow(/unsafe/);
    expect(() => storeArtManifestFiles({ bad: { file: 'image.png', w: 100, h: 80, crop: { x: 90, y: 0, w: 20, h: 10 } } })).toThrow(/crop/);
    expect(() => storeArtManifestFiles({ bad: { file: 'image.png', w: 100, h: 80, compact: { file: 'small.webp', w: 101, h: 20 } } })).toThrow(/compact/);
  });
});

describe('store public reference guard', () => {
  it('allows Workshop manifests and rejects references to other public trees', () => {
    const roots = ['audio', 'art', 'icons', 'scenes'];
    const built = new Set(['audio/workshop/manifest.json', 'art/workshop/paint.png']);
    expect(findMissingPublicReferences("const a = 'audio/workshop/manifest.json';", roots, built)).toEqual([]);
    expect(findMissingPublicReferences("const a = '/scenes/scene_001.png';", roots, built)).toEqual(['scenes/scene_001.png']);
  });

  it('accepts runtime path prefixes for trees that ship and rejects ones that do not', () => {
    const roots = ['audio', 'art', 'scenes'];
    const built = new Set(['art/workshop/birthdays/cinderella-set.webp', 'audio/workshop/manifest.json']);
    expect(findMissingPublicReferences("const base = 'art/workshop/birthdays/';", roots, built)).toEqual([]);
    expect(findMissingPublicReferences("const base = 'art/workshop/';", roots, built)).toEqual([]);
    expect(findMissingPublicReferences("const base = 'scenes/levels/';", roots, built)).toEqual(['scenes/levels']);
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
  const pairs = [['oldid', 'OldName']] as const;

  it('detects the legacy table without exposing the names in the build error', () => {
    expect(containsLegacyProfileName(workshopName, pairs)).toBe(false);
    expect(containsLegacyProfileName("const f = [['oldid', 'OldName']];", pairs)).toBe(true);
    expect(containsLegacyProfileName('const f=[["oldid","OldName"]]', pairs)).toBe(true);
  });

  it('allows the names as ordinary words in question content', () => {
    expect(containsLegacyProfileName('{"a":"OldName and friends"}', pairs)).toBe(false);
    expect(containsLegacyProfileName('{"id":"oldid","q":"Who is OldName?"}', pairs)).toBe(false);
  });

  it('string-scans text assets only, so asset bytes cannot trip the guards', () => {
    expect(isTextAsset('assets/launch.js')).toBe(true);
    expect(isTextAsset('index.html')).toBe(true);
    expect(isTextAsset('art/workshop/gate.png')).toBe(false);
    expect(isTextAsset('audio/workshop/music/raceRun.ogg')).toBe(false);
  });
});
