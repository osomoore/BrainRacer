import { afterEach, describe, expect, it } from 'vitest';
import { WS_PARTICLE_QUALITY, WS_SONG_FX } from '../../config';
import { Rng } from '../../core/rng';
import { setParticleQuality } from '../../shell/particleQuality';
import { pickSongSpawnKind, songFxKind, songSpawnIntervalMs } from './songArt';

describe('song spawn mix', () => {
  it('lands close to half theme / half generic over many spawns, without a fixed alternating pattern', () => {
    const rng = new Rng(12345);
    const kinds = Array.from({ length: 2000 }, () => pickSongSpawnKind(rng, true));
    const themeCount = kinds.filter((k) => k === 'theme').length;
    const ratio = themeCount / kinds.length;
    expect(ratio).toBeGreaterThan(0.4);
    expect(ratio).toBeLessThan(0.6);
    // A strict alternating cycle (theme, generic, theme, generic, ...) would make every adjacent pair differ;
    // real variance means runs of the same kind happen sometimes.
    const hasRun = kinds.some((k, i) => i > 0 && k === kinds[i - 1]);
    expect(hasRun).toBe(true);
  });

  it('is always generic when the song has no theme symbol to show', () => {
    const rng = new Rng(1);
    for (let i = 0; i < 50; i++) expect(pickSongSpawnKind(rng, false)).toBe('generic');
  });
});

describe('song spawn cadence', () => {
  it('averages close to WS_SONG_FX.spawnIntervalMs (about 2 spawns/sec) at normal quality', () => {
    const rng = new Rng(777);
    const samples = Array.from({ length: 500 }, () => songSpawnIntervalMs(rng));
    const mean = samples.reduce((a, b) => a + b, 0) / samples.length;
    expect(mean).toBeGreaterThan(WS_SONG_FX.spawnIntervalMs - 20);
    expect(mean).toBeLessThan(WS_SONG_FX.spawnIntervalMs + 20);
    for (const s of samples) {
      expect(s).toBeGreaterThanOrEqual(WS_SONG_FX.spawnIntervalMs - WS_SONG_FX.spawnJitterMs);
      expect(s).toBeLessThanOrEqual(WS_SONG_FX.spawnIntervalMs + WS_SONG_FX.spawnJitterMs);
    }
  });

  it('jitters so back-to-back intervals are not identical (real variance, not a metronome)', () => {
    const rng = new Rng(42);
    const samples = Array.from({ length: 20 }, () => songSpawnIntervalMs(rng));
    expect(new Set(samples).size).toBeGreaterThan(1);
  });

  it('stretches the interval when quality is light, same direction as qualityScaledCount thinning', () => {
    const rng = new Rng(9);
    const normal = songSpawnIntervalMs(new Rng(9));
    const light = songSpawnIntervalMs(rng, WS_PARTICLE_QUALITY.lightScale);
    expect(light).toBeGreaterThan(normal);
  });
});

describe('songFxKind', () => {
  afterEach(() => setParticleQuality('normal'));

  it('uses hearts for the Love Song and notes for everything else', () => {
    expect(songFxKind('song.love')).toBe('hearts');
    for (const id of ['song.humming', 'song.lullaby', 'song.morning', 'song.working', 'song.wish']) {
      expect(songFxKind(id)).toBe('notes');
    }
  });
});
