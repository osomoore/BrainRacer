import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it } from 'vitest';
import { WS_SONG_AUDIO } from '../config';
import { FAERY_VARIANTS } from '../content/faery/variants';
import type { WorkshopAudio } from '../core/runtime';
import { WS_STING_NAMES, wsAudioKey, type WsAudioExtras, type WsAudioManifest, type WsAudioSting } from './manifest';
import { SONG_CUE_BY_VARIANT, SongCueGate, playSongCue, resetSongCueGate, songCueName } from './songCues';
import { SONG_CUES } from './synth/scores';

const songVariants = FAERY_VARIANTS.filter((v) => v.aspect === 'song').map((v) => v.id);

/** Records what was asked of the audio layer; `stingAt` is the extra createWorkshopAudio adds. */
function fakeAudio(): WorkshopAudio & WsAudioExtras & { played: [string, number][] } {
  const played: [string, number][] = [];
  return {
    played,
    music() {},
    sfx() {},
    sting(name) { played.push([name, 1]); },
    stingAt(name: WsAudioSting, volume: number) { played.push([name, volume]); },
    loop: () => () => {},
  };
}

describe('song cue mapping', () => {
  it('gives every faery song variant exactly one cue', () => {
    expect(songVariants.length).toBe(6);
    for (const id of songVariants) expect(songCueName(id), id).not.toBeNull();
    expect(Object.keys(SONG_CUE_BY_VARIANT).sort()).toEqual([...songVariants].sort());
  });

  it('maps each variant to a distinct, registered cue', () => {
    const cues = songVariants.map((id) => songCueName(id)!);
    expect(new Set(cues).size).toBe(cues.length);
    for (const cue of cues) {
      expect(WS_STING_NAMES, cue).toContain(cue);
      expect(SONG_CUES[cue], cue).toBeDefined();
    }
  });

  it('has no cue for other aspects or unknown ids', () => {
    expect(songCueName('wings.leaf')).toBeNull();
    expect(songCueName('song.nope')).toBeNull();
    expect(songCueName('')).toBeNull();
  });
});

describe('SongCueGate', () => {
  it('drops retriggers inside the gap and allows the next one after it', () => {
    const g = new SongCueGate(240);
    expect(g.allow(1000)).toBe(true);
    expect(g.allow(1100)).toBe(false);
    expect(g.allow(1239)).toBe(false);
    expect(g.allow(1240)).toBe(true);
    expect(g.allow(1300)).toBe(false);
  });

  it('allows the very first cue however low the clock starts, and after a reset', () => {
    const g = new SongCueGate(240);
    expect(g.allow(0)).toBe(true);
    expect(g.allow(10)).toBe(false);
    g.reset();
    expect(g.allow(10)).toBe(true);
  });

  it('defaults to the configured retrigger gap', () => {
    const g = new SongCueGate();
    expect(g.allow(0)).toBe(true);
    expect(g.allow(WS_SONG_AUDIO.retriggerMs - 1)).toBe(false);
    expect(g.allow(WS_SONG_AUDIO.retriggerMs)).toBe(true);
  });
});

describe('playSongCue', () => {
  beforeEach(() => resetSongCueGate());

  it('plays the mapped cue at the preview volume by default', () => {
    const a = fakeAudio();
    expect(playSongCue(a, 'song.lullaby', { nowMs: 0 })).toBe(true);
    expect(a.played).toEqual([['songLullaby', WS_SONG_AUDIO.previewVolume]]);
  });

  it('honours an explicit volume', () => {
    const a = fakeAudio();
    playSongCue(a, 'song.wish', { nowMs: 0, volume: WS_SONG_AUDIO.winVolume });
    expect(a.played).toEqual([['songWish', WS_SONG_AUDIO.winVolume]]);
  });

  it('swallows mashed arrows across different songs', () => {
    const a = fakeAudio();
    expect(playSongCue(a, 'song.morning', { nowMs: 0 })).toBe(true);
    expect(playSongCue(a, 'song.love', { nowMs: 60 })).toBe(false);
    expect(playSongCue(a, 'song.working', { nowMs: 120 })).toBe(false);
    expect(playSongCue(a, 'song.humming', { nowMs: WS_SONG_AUDIO.retriggerMs })).toBe(true);
    expect(a.played.map(([n]) => n)).toEqual(['songMorning', 'songHumming']);
  });

  it('plays nothing for a variant without a cue, and does not spend the gap on it', () => {
    const a = fakeAudio();
    expect(playSongCue(a, 'wings.leaf', { nowMs: 0 })).toBe(false);
    expect(a.played).toEqual([]);
    expect(playSongCue(a, 'song.love', { nowMs: 0 })).toBe(true);
  });

  it('falls back to sting() when the audio layer has no stingAt', () => {
    const played: [string, number][] = [];
    const bare: WorkshopAudio = { music() {}, sfx() {}, sting(name) { played.push([name, 1]); }, loop: () => () => {} };
    expect(playSongCue(bare, 'song.morning', { nowMs: 0 })).toBe(true);
    expect(played).toEqual([['songMorning', 1]]);
  });
});

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const audioDir = join(root, 'public', 'audio', 'workshop');

describe('rendered song cue files', () => {
  it('exist and are short enough for a station preview', () => {
    const path = join(audioDir, 'manifest.json');
    expect(existsSync(path), 'run npm run audio:workshop').toBe(true);
    const m = JSON.parse(readFileSync(path, 'utf8')) as WsAudioManifest;
    for (const cue of Object.values(SONG_CUE_BY_VARIANT)) {
      const e = m.files[wsAudioKey('sting', cue)];
      expect(e, cue).toBeDefined();
      expect(existsSync(join(audioDir, e.file)), e.file).toBe(true);
      expect(e.seconds * 1000, cue).toBeLessThanOrEqual(WS_SONG_AUDIO.maxMs);
    }
  });
});
