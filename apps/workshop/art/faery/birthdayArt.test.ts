import { describe, expect, it } from 'vitest';
import { birthdayArtCandidate, birthdayArtUrl } from './birthdayArt';
import manifest from './birthdayArtManifest.json';

describe('Birthday art candidates', () => {
  it('uses manifest defaults and resolves Vite-base URLs for scene and both wearable views', () => {
    const chosen = birthdayArtCandidate('cinderella', 'scene');
    expect(birthdayArtUrl('cinderella', 'scene')).toContain('art/workshop/birthdays/cinderella-scene-' + chosen + '.webp');
    expect(birthdayArtUrl('cinderella', 'wearable', 4, 'front')).toContain('cinderella-wearable-front-4.webp');
    expect(birthdayArtUrl('cinderella', 'wearable', 4, 'side')).toContain('cinderella-wearable-side-4.webp');
  });

  it('uses scene and wearable votes independently and falls back for cleared or non-numeric votes', () => {
    const reviews = { 'rapunzel:scene': { pick: 1 }, 'rapunzel:wearable': { pick: 4 } };
    expect(birthdayArtCandidate('rapunzel', 'scene', reviews)).toBe(1);
    expect(birthdayArtCandidate('rapunzel', 'wearable', reviews)).toBe(4);
    expect(birthdayArtCandidate('rapunzel', 'wearable', {})).toBe(manifest.rapunzel.wearable);
    expect(birthdayArtCandidate('rapunzel', 'scene', { 'rapunzel:scene': { pick: 'more' } })).toBe(manifest.rapunzel.scene);
  });

  it('supports future story IDs using candidate one until a manifest entry is added', () => {
    expect(birthdayArtUrl('future-story', 'scene')).toContain('future-story-scene-1.webp');
  });

  it('keeps retired appearances on their original art and ignores votes from the earlier edition', () => {
    expect(birthdayArtUrl('beauty-beast:legacy', 'wearable', undefined, 'side')).toContain('beauty-beast-wearable-side-3.webp');
    expect(birthdayArtUrl('beauty-beast', 'wearable', 2, 'side')).toContain('beauty-beast-wearable-v2-side-2.webp');
    expect(birthdayArtCandidate('beauty-beast', 'wearable', { 'beauty-beast:wearable': { pick: 4 } })).toBe(manifest['beauty-beast'].wearable);
  });
});
