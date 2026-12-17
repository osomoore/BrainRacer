import { describe, expect, it } from 'vitest';
import { WS_SONG_AUDIO } from '../../config';
import { WS_MUSIC_NAMES, WS_STING_NAMES } from '../manifest';
import { SCORES, SONG_CUES, STINGS, STING_CUES, loopBeats, loopSeconds } from './scores';

describe('workshop music scores', () => {
  for (const name of WS_MUSIC_NAMES) {
    const score = SCORES[name]();
    it(`${name}: 30-60 s, whole bars, events inside the loop`, () => {
      expect(score.name).toBe(name);
      expect(loopSeconds(score)).toBeGreaterThanOrEqual(30);
      expect(loopSeconds(score)).toBeLessThanOrEqual(60);
      expect(loopBeats(score) % 4).toBe(0);
      for (const e of score.events) {
        expect(e.t).toBeGreaterThanOrEqual(0);
        expect(e.t + e.d).toBeLessThanOrEqual(loopBeats(score) + 0.01);
        expect(e.d).toBeGreaterThan(0);
        expect(e.p).toBeGreaterThanOrEqual(0);
        expect(e.p).toBeLessThanOrEqual(127);
        expect(e.v).toBeGreaterThan(0);
        expect(e.v).toBeLessThanOrEqual(1);
      }
    });
  }

  it.each(['raceRun', 'dinoRun'] as const)('%s introduces its hook in the first bar', (name) => {
    const score = SCORES[name]();
    expect(score.events.some((e) => e.t < 1 && (e.inst === 'drive' || e.inst === 'reed'))).toBe(true);
    expect(score.events.some((e) => e.t < 1 && (e.inst === 'kick' || e.inst === 'tom'))).toBe(true);
  });
});

const cueEndSec = (cue: { bpm: number; events: { t: number; d: number }[] }): number =>
  Math.max(...cue.events.map((e) => e.t + e.d)) * 60 / cue.bpm;

describe('workshop stings', () => {
  it('registers exactly the feedback stings and the song cues', () => {
    expect([...WS_STING_NAMES].sort()).toEqual(Object.keys(STING_CUES).sort());
  });

  it.each(WS_STING_NAMES)('%s starts immediately with usable gates and velocities', (name) => {
    const cue = STING_CUES[name];
    expect(Math.min(...cue.events.map((e) => e.t))).toBe(0);
    expect(cue.events.every((e) => e.d > 0 && e.v > 0 && e.v <= 1)).toBe(true);
    expect(cue.events.every((e) => e.p >= 0 && e.p <= 127)).toBe(true);
  });

  it.each(Object.keys(STINGS))('%s resolves within 1.4 s before release', (name) => {
    expect(cueEndSec(STINGS[name as keyof typeof STINGS])).toBeLessThan(1.4);
  });

  // Song cues are previews under the station bed, not feedback, so they get the full WS_SONG_AUDIO budget
  // (the rendered file adds the release tail and the room reflections on top of this).
  it.each(Object.keys(SONG_CUES))('%s fits the song preview budget', (name) => {
    expect(cueEndSec(SONG_CUES[name as keyof typeof SONG_CUES]) * 1000).toBeLessThan(WS_SONG_AUDIO.maxMs * 0.75);
  });
});
