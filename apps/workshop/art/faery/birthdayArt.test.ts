import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BIRTHDAY_ART_MANIFEST, BIRTHDAY_ART_STORAGE_KEY, birthdayArtCandidate, birthdayArtCandidates,
  birthdayArtUrl, getBirthdayArtSelection, resetBirthdayArtSelection, setBirthdayArtSelection,
} from './birthdayArt';

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { data.set(key, value); },
    removeItem: (key: string) => { data.delete(key); },
    clear: () => data.clear(),
  };
}

describe('Birthday art candidates', () => {
  beforeEach(() => vi.stubGlobal('localStorage', memoryStorage()));
  afterEach(() => vi.unstubAllGlobals());

  it('uses manifest defaults and resolves Vite-base URLs for scene and both wearable views', () => {
    expect(birthdayArtCandidate('cinderella', 'scene')).toBe(BIRTHDAY_ART_MANIFEST.cinderella.scene);
    const defaultScene = BIRTHDAY_ART_MANIFEST.cinderella.scene;
    expect(birthdayArtUrl('cinderella', 'scene')).toMatch(new RegExp('art/workshop/birthdays/cinderella-scene-' + defaultScene + '\\.webp$'));
    expect(birthdayArtUrl('cinderella', 'wearable', 4, 'front')).toContain('cinderella-wearable-front-4.webp');
    expect(birthdayArtUrl('cinderella', 'wearable', 4, 'side')).toContain('cinderella-wearable-side-4.webp');
  });

  it('saves scene and paired wearable choices separately and restores manifest defaults', () => {
    setBirthdayArtSelection('rapunzel', 'scene', 3);
    setBirthdayArtSelection('rapunzel', 'wearable', 4);
    expect(getBirthdayArtSelection().rapunzel).toEqual({ scene: 3, wearable: 4 });
    expect(birthdayArtCandidates('rapunzel', 'wearable', 'side').filter(({ selected }) => selected).map(({ candidate }) => candidate)).toEqual([4]);
    resetBirthdayArtSelection('rapunzel');
    expect(getBirthdayArtSelection().rapunzel).toBeUndefined();
    expect(birthdayArtCandidate('rapunzel', 'wearable')).toBe(BIRTHDAY_ART_MANIFEST.rapunzel.wearable);
    expect(globalThis.localStorage.getItem(BIRTHDAY_ART_STORAGE_KEY)).toBe('{}');
  });

  it('supports future story IDs by convention with candidate 1 until their manifest entry is added', () => {
    expect(birthdayArtCandidate('future-story', 'scene')).toBe(1);
    expect(birthdayArtUrl('future-story', 'scene')).toContain('future-story-scene-1.webp');
  });
});
