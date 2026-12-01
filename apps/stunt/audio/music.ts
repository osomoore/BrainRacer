/** Stunt music: Brain Racer's rendered loops (public/audio/music), decoded once and shared by every pane. Silent when audio is unavailable. */
import type Phaser from 'phaser';
import { STUNT_MUSIC, type StuntMusicName } from '../config';

const NAMES: readonly StuntMusicName[] = ['title', 'candy', 'race', 'volcano', 'underground', 'industrial'];
const KEY = 'stunt.music';
const binKey = (n: string): string => `stunt-music-${n}`;

export interface StuntMusic {
  play(name: StuntMusicName | null): void;
  /** Playback-rate factor for the current and following loops (1 = normal). */
  setRate(rate: number): void;
}

export function preloadStuntMusic(scene: Phaser.Scene): void {
  if (scene.game.registry.get(KEY)) return;
  const prev = scene.load.path;
  scene.load.setPath('');
  for (const n of NAMES) scene.load.binary(binKey(n), `audio/music/${n}.ogg`);
  scene.load.setPath(prev);
}

export function getStuntMusic(game: Phaser.Game): StuntMusic {
  const have = game.registry.get(KEY) as StuntMusic | undefined;
  if (have) return have;
  const m = create(game);
  game.registry.set(KEY, m);
  return m;
}

function create(game: Phaser.Game): StuntMusic {
  const sm = game.sound as unknown as { context?: AudioContext; masterVolumeNode?: GainNode };
  const ctx = sm.context;
  if (!ctx || typeof ctx.createGain !== 'function') return { play() {}, setRate() {} };
  const bus = ctx.createGain();
  bus.gain.value = STUNT_MUSIC.volume;
  bus.connect(sm.masterVolumeNode ?? ctx.destination);
  const buffers = new Map<string, AudioBuffer>();
  let wanted: StuntMusicName | null = null;
  let current: StuntMusicName | null = null;
  let playing: { src: AudioBufferSourceNode; gain: GainNode } | null = null;
  let rate = 1;
  const resume = (): void => { if (ctx.state !== 'running') void ctx.resume().catch(() => {}); };
  for (const e of ['pointerup', 'touchend', 'keydown', 'mouseup'] as const) window.addEventListener(e, resume, true);
  (window as Window & { __stuntMusic?: unknown }).__stuntMusic = { buffers, get current() { return current; }, get rate() { return rate; } };

  const stop = (p: { src: AudioBufferSourceNode; gain: GainNode }): void => {
    const t = ctx.currentTime;
    try {
      p.gain.gain.cancelScheduledValues(t);
      p.gain.gain.setValueAtTime(p.gain.gain.value, t);
      p.gain.gain.linearRampToValueAtTime(0, t + STUNT_MUSIC.fadeSec);
      p.src.stop(t + STUNT_MUSIC.fadeSec + 0.05);
    } catch { /* already stopped */ }
  };
  const start = (name: StuntMusicName): void => {
    const buffer = buffers.get(name);
    if (!buffer) return;
    if (playing) stop(playing);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    src.playbackRate.value = rate;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(1, ctx.currentTime + STUNT_MUSIC.fadeSec);
    src.connect(gain); gain.connect(bus);
    src.start(0);
    src.onended = () => { try { src.disconnect(); gain.disconnect(); } catch { /* gone */ } };
    playing = { src, gain };
    current = name;
  };

  void (async () => {
    for (const n of NAMES) {
      const raw = game.cache.binary.get(binKey(n)) as ArrayBuffer | undefined;
      if (!raw) continue;
      try { buffers.set(n, await ctx.decodeAudioData(raw.slice(0))); } catch { continue; }
      if (wanted === n && current !== n) start(n);
    }
  })();

  return {
    play(name) {
      wanted = name;
      if (name === current && (name === null || playing)) return;
      if (name === null) { if (playing) stop(playing); playing = null; current = null; return; }
      if (buffers.has(name)) start(name);
    },
    setRate(r) {
      rate = r;
      if (playing) playing.src.playbackRate.setValueAtTime(r, ctx.currentTime);
    },
  };
}
