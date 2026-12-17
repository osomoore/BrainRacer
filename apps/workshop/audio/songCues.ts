/**
 * Faery Song cues: which musical cue belongs to which Song variant, and the guard that stops a kid
 * mashing the station arrows from stacking six cues on top of each other.
 *
 * Pure: no Phaser, no Tone, no DOM. The cues themselves are composed in synth/scores.ts (SONG_CUES)
 * and ship as stings in public/audio/workshop/sting/, so playing one also ducks the station music.
 */
import { WS_SONG_AUDIO } from '../config';
import type { WorkshopAudio } from '../core/runtime';
import { playWorkshopSting, type WsSongCue } from './manifest';

/** Song variant id (as in apps/workshop/content/faery/variants.ts) -> its rendered cue. */
export const SONG_CUE_BY_VARIANT: Readonly<Record<string, WsSongCue>> = {
  'song.morning': 'songMorning',
  'song.love': 'songLove',
  'song.lullaby': 'songLullaby',
  'song.wish': 'songWish',
  'song.working': 'songWorking',
  'song.humming': 'songHumming',
};

/** The cue for a variant id, or null when the aspect/variant has no song cue (any non-song variant). */
export function songCueName(variantId: string): WsSongCue | null {
  return SONG_CUE_BY_VARIANT[variantId] ?? null;
}

/**
 * Rate limit for song previews: one cue per `gapMs`, whichever song it is. Holding or mashing an arrow
 * walks through variants far faster than a cue lasts, and every extra voice makes the station a mush.
 */
export class SongCueGate {
  private last = -Infinity;

  constructor(private readonly gapMs: number = WS_SONG_AUDIO.retriggerMs) {}

  /** True when a cue may start now (and then counts `nowMs` as the last start); false to drop it. */
  allow(nowMs: number): boolean {
    if (nowMs - this.last < this.gapMs) return false;
    this.last = nowMs;
    return true;
  }

  reset(): void {
    this.last = -Infinity;
  }
}

const gate = new SongCueGate();

/** Clears the shared gate (screen teardown, tests). */
export function resetSongCueGate(): void {
  gate.reset();
}

/**
 * Play the cue for one faery Song variant. THIS IS THE ENTRY POINT for the station screen:
 *
 *   import { playSongCue } from '../audio';
 *   playSongCue(ctx.audio, variantId);                                  // arrow moved onto a song
 *   playSongCue(ctx.audio, variantId, { volume: WS_SONG_AUDIO.winVolume }); // song won / equipped
 *
 * Defaults to WS_SONG_AUDIO.previewVolume and enforces the WS_SONG_AUDIO.retriggerMs guard, so it is
 * safe to call on every arrow move. Returns true when a cue actually started: false means the variant
 * has no cue, or the guard swallowed this one (both are normal, neither is an error).
 */
export function playSongCue(
  audio: WorkshopAudio,
  songVariantId: string,
  opts: { volume?: number; nowMs?: number } = {},
): boolean {
  const cue = songCueName(songVariantId);
  if (!cue) return false;
  if (!gate.allow(opts.nowMs ?? Date.now())) return false;
  playWorkshopSting(audio, cue, opts.volume ?? WS_SONG_AUDIO.previewVolume);
  return true;
}
