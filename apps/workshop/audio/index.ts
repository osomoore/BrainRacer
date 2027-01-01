import type Phaser from 'phaser';
import { WS_AUDIO } from '../config';
import type { WorkshopAudio, WsMusic, WsSfx } from '../core/runtime';
import {
  copyStartSec, wsAudioKey,
  type WsAudioEntry, type WsAudioExtras, type WsAudioKind, type WsAudioManifest, type WsAudioSting,
} from './manifest';

export { playWorkshopSfx, playWorkshopSting, type WsAudioExtras } from './manifest';
export { SONG_CUE_BY_VARIANT, songCueName, playSongCue, SongCueGate, resetSongCueGate } from './songCues';

const BASE = 'audio/workshop/';
const MANIFEST_KEY = 'ws-audio-manifest';
const binKey = (kind: WsAudioKind, name: string): string => `ws-audio-${kind}-${name}`;
const STARTUP_FILES = [wsAudioKey('music', 'title'), ...(['click', 'select', 'back'] as const).map((n) => wsAudioKey('sfx', n))];

/** Boot only needs the title loop and the tiny sounds used by title and navigation menus. */
export function preloadWorkshopAudio(scene: Phaser.Scene): void {
  const load = scene.load;
  const prev = load.path;
  load.setPath('');
  load.json(MANIFEST_KEY, `${BASE}manifest.json`);
  for (const key of STARTUP_FILES) {
    const split = key.indexOf(':');
    const kind = key.slice(0, split) as WsAudioKind;
    const name = key.slice(split + 1);
    load.binary(binKey(kind, name), `${BASE}${kind}/${name}.ogg`);
  }
  load.setPath(prev);
}

const silent: WorkshopAudio & WsAudioExtras = { music() {}, sfx() {}, sting() {}, stingAt() {}, loop: () => () => {} };

interface Clip { buffer: AudioBuffer; entry: WsAudioEntry }
interface Playing { src: AudioBufferSourceNode; gain: GainNode }
const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

export function createWorkshopAudio(game: Phaser.Game): WorkshopAudio & WsAudioExtras {
  const sm = game.sound as unknown as { context?: AudioContext; masterVolumeNode?: GainNode };
  const ctx = sm.context;
  if (!ctx || typeof ctx.createGain !== 'function') return silent;
  const manifest = game.cache.json.get(MANIFEST_KEY) as WsAudioManifest | undefined;
  if (!manifest || manifest.version !== 1) return silent;

  const out = ctx.createGain();
  out.connect(sm.masterVolumeNode ?? ctx.destination);
  const musicBus = ctx.createGain();
  musicBus.gain.value = WS_AUDIO.musicVolume;
  musicBus.connect(out);
  const sfxBus = ctx.createGain();
  sfxBus.gain.value = WS_AUDIO.sfxVolume;
  sfxBus.connect(out);

  const events = ['pointerup', 'touchend', 'keydown', 'mouseup'] as const;
  const tryResume = (): void => {
    if (ctx.state === 'running') { detach(); return; }
    void ctx.resume().then(() => { if (ctx.state === 'running') detach(); }).catch(() => {});
  };
  const detach = (): void => { for (const e of events) window.removeEventListener(e, tryResume, true); };
  for (const e of events) window.addEventListener(e, tryResume, true);

  const clips = new Map<string, Clip>();
  interface Load { token: number; promise: Promise<Clip | null>; controller?: AbortController }
  const loading = new Map<string, Load>();
  const loadTokens = new Map<string, number>();
  const effectKeys = new Set<string>();
  let effectBytes = 0;
  const MAX_EFFECT_BYTES = 8 * 1024 * 1024;
  let disposed = false;
  let wantedMusic: WsMusic | null = null;
  let musicRequest = 0;
  const getEntry = (key: string): WsAudioEntry | undefined => manifest.files[key];
  const effectSize = (clip: Clip): number => clip.buffer.length * clip.buffer.numberOfChannels * 4;
  const remember = (key: string, clip: Clip): void => {
    if (clip.entry.kind === 'music') {
      clips.set(key, clip);
      trimMusic();
      return;
    }
    const bytes = effectSize(clip);
    if (bytes > MAX_EFFECT_BYTES) return;
    const old = clips.get(key);
    if (old && effectKeys.has(key)) {
      effectBytes -= effectSize(old);
      effectKeys.delete(key);
    }
    while (effectBytes + bytes > MAX_EFFECT_BYTES) {
      const oldest = effectKeys.values().next().value as string | undefined;
      if (!oldest) break;
      const removed = clips.get(oldest);
      if (removed) effectBytes -= effectSize(removed);
      clips.delete(oldest);
      effectKeys.delete(oldest);
    }
    clips.set(key, clip);
    effectKeys.add(key);
    effectBytes += bytes;
  };
  const touch = (key: string, clip: Clip): Clip => {
    if (effectKeys.has(key)) {
      effectKeys.delete(key);
      effectKeys.add(key);
    }
    return clip;
  };
  function trimMusic(): void {
    const keep = new Set<string>();
    if (currentMusic) keep.add(wsAudioKey('music', currentMusic));
    if (wantedMusic) keep.add(wsAudioKey('music', wantedMusic));
    for (const [key, clip] of clips) {
      if (clip.entry.kind === 'music' && !keep.has(key)) clips.delete(key);
    }
  };
  const decode = async (key: string, entry: WsAudioEntry, raw: ArrayBuffer, token: number): Promise<Clip | null> => {
    try {
      const buffer = await ctx.decodeAudioData(raw);
      if (disposed) return null;
      const clip = { buffer, entry };
      if (loadTokens.get(key) === token && (entry.kind !== 'music' || key === wsAudioKey('music', wantedMusic ?? ''))) remember(key, clip);
      return clip;
    } catch { return null; }
  };
  const getClip = (key: string): Promise<Clip | null> => {
    if (disposed) return Promise.resolve(null);
    const cached = clips.get(key);
    if (cached) return Promise.resolve(touch(key, cached));
    const pending = loading.get(key);
    if (pending) return pending.promise;
    const entry = getEntry(key);
    if (!entry) return Promise.resolve(null);
    const [kind, name] = key.split(':') as [WsAudioKind, string];
    const cacheKey = binKey(kind, name);
    const cachedRaw = game.cache.binary.get(cacheKey) as ArrayBuffer | undefined;
    const token = (loadTokens.get(key) ?? 0) + 1;
    loadTokens.set(key, token);
    const load: Load = { token, promise: Promise.resolve(null) };
    loading.set(key, load);
    if (cachedRaw) {
      game.cache.binary.remove(cacheKey);
      load.promise = decode(key, entry, cachedRaw, token).finally(() => {
        if (loading.get(key) === load) loading.delete(key);
      });
      return load.promise;
    }
    const controller = new AbortController();
    load.controller = controller;
    const promise = fetch(`${BASE}${entry.file}`, { signal: controller.signal })
      .then((response) => response.ok ? response.arrayBuffer() : null)
      .then((raw) => raw ? decode(key, entry, raw, token) : null)
      .catch(() => null)
      .finally(() => { if (loading.get(key) === load) loading.delete(key); });
    load.promise = promise;
    return load.promise;
  };

  // Keep menu effects ready. Decode the preloaded title track once a scene requests it.
  for (const key of STARTUP_FILES) if (key.startsWith('sfx:')) void getClip(key);

  const now = (): number => ctx!.currentTime;
  function play(clip: Clip, dest: AudioNode, opts: { volume?: number; rate?: number; pan?: number; loop?: boolean; fadeIn?: number }): Playing {
    const src = ctx!.createBufferSource();
    src.buffer = clip.buffer;
    src.playbackRate.value = clamp(opts.rate ?? 1, 0.25, 4);
    const start = copyStartSec(clip.entry);
    const secs = clip.entry.seconds;
    if (opts.loop) { src.loop = true; src.loopStart = start; src.loopEnd = start + secs; }
    const gain = ctx!.createGain();
    const vol = clamp(opts.volume ?? 1, 0, 2);
    if (opts.fadeIn) {
      gain.gain.setValueAtTime(0, now());
      gain.gain.linearRampToValueAtTime(vol, now() + opts.fadeIn);
    } else gain.gain.value = vol;
    src.connect(gain);
    let tail: AudioNode = gain;
    if (opts.pan && typeof ctx!.createStereoPanner === 'function') {
      const p = ctx!.createStereoPanner(); p.pan.value = clamp(opts.pan, -1, 1); gain.connect(p); tail = p;
    }
    tail.connect(dest);
    if (opts.loop) src.start(0, start); else src.start(0, start, secs);
    src.onended = () => { try { src.disconnect(); gain.disconnect(); tail.disconnect(); } catch { /* gone */ } };
    return { src, gain };
  }

  let currentMusic: WsMusic | null = null;
  let musicNow: Playing | null = null;
  function fadeOutAndStop(p: Playing, sec: number): void {
    const t = now();
    try {
      p.gain.gain.cancelScheduledValues(t);
      p.gain.gain.setValueAtTime(p.gain.gain.value, t);
      p.gain.gain.linearRampToValueAtTime(0, t + sec);
      p.src.stop(t + sec + 0.05);
    } catch { /* already stopped */ }
  }
  function startMusic(track: WsMusic, clip: Clip): void {
    if (disposed || track !== wantedMusic) return;
    if (musicNow) fadeOutAndStop(musicNow, WS_AUDIO.musicFadeSec);
    currentMusic = track;
    musicNow = play(clip, musicBus, { loop: true, fadeIn: WS_AUDIO.musicFadeSec });
    trimMusic();
  }
  function requestMusic(track: WsMusic): void {
    const request = musicRequest;
    void getClip(wsAudioKey('music', track)).then((clip) => {
      if (clip && request === musicRequest && wantedMusic === track) startMusic(track, clip);
    });
  }
  const active = new Map<string, number>();
  const lastStart = new Map<string, number>();
  let activeTotal = 0;
  function playSfxClip(name: WsSfx, clip: Clip, opts: { volume?: number; rate?: number; pan?: number; loop?: boolean }): Playing | null {
    const t = now();
    if (!opts.loop) {
      if (t - (lastStart.get(name) ?? -1) < WS_AUDIO.minReplayGapSec) return null;
      if ((active.get(name) ?? 0) >= WS_AUDIO.maxVoicesPerSfx || activeTotal >= WS_AUDIO.maxVoicesTotal) return null;
    }
    lastStart.set(name, t);
    const p = play(clip, sfxBus, opts);
    active.set(name, (active.get(name) ?? 0) + 1);
    activeTotal++;
    const prevEnd = p.src.onended;
    p.src.onended = (ev) => {
      active.set(name, Math.max(0, (active.get(name) ?? 1) - 1));
      activeTotal = Math.max(0, activeTotal - 1);
      prevEnd?.call(p.src, ev);
    };
    return p;
  }
  function playSfx(name: WsSfx, opts: { volume?: number; rate?: number; pan?: number; loop?: boolean }): Playing | null {
    const key = wsAudioKey('sfx', name);
    const cached = clips.get(key);
    if (cached) return playSfxClip(name, touch(key, cached), opts);
    const generation = musicRequest;
    void getClip(key).then((clip) => { if (clip && !disposed && generation === musicRequest) playSfxClip(name, clip, opts); });
    return null;
  }
  function duck(seconds: number): void {
    const t = now();
    const g = musicBus.gain;
    const full = WS_AUDIO.musicVolume;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(full * WS_AUDIO.duckLevel, t + WS_AUDIO.duckAttackSec);
    g.setValueAtTime(full * WS_AUDIO.duckLevel, t + seconds);
    g.linearRampToValueAtTime(full, t + seconds + WS_AUDIO.duckReleaseSec);
  }
  function playSting(name: WsAudioSting, volume: number): void {
    const generation = musicRequest;
    void getClip(wsAudioKey('sting', name)).then((clip) => {
      if (!clip || disposed || generation !== musicRequest) return;
      duck(clip.entry.seconds);
      play(clip, sfxBus, { volume });
    });
  }
  const onDestroy = (): void => {
    disposed = true;
    musicRequest++;
    for (const load of loading.values()) load.controller?.abort();
    loading.clear();
    loadTokens.clear();
    clips.clear();
    effectKeys.clear();
    effectBytes = 0;
    detach();
  };
  game.events.once('destroy', onDestroy);
  return {
    music(track) {
      if (track === wantedMusic && (track === null || track === currentMusic || loading.has(wsAudioKey('music', track)))) return;
      wantedMusic = track;
      musicRequest++;
      for (const [key, load] of loading) {
        if (key.startsWith('music:') && key !== (track ? wsAudioKey('music', track) : '')) {
          load.controller?.abort();
          loading.delete(key);
          loadTokens.set(key, load.token + 1);
        }
      }
      if (track === null) {
        if (musicNow) fadeOutAndStop(musicNow, WS_AUDIO.musicFadeSec);
        musicNow = null;
        currentMusic = null;
        trimMusic();
        return;
      }
      if (currentMusic === track && musicNow) return;
      requestMusic(track);
    },
    sfx(name, opts) { playSfx(name, opts ?? {}); },
    sting(name) { playSting(name, 1); },
    stingAt: playSting,
    loop(name, opts) {
      let stopped = false;
      let p: Playing | null = null;
      const generation = musicRequest;
      const key = wsAudioKey('sfx', name);
      const cached = clips.get(key);
      if (cached) p = playSfxClip(name, touch(key, cached), { ...opts, loop: true });
      else void getClip(key).then((clip) => {
        if (clip && !stopped && !disposed && generation === musicRequest) p = playSfxClip(name, clip, { ...opts, loop: true });
      });
      return () => {
        if (stopped) return;
        stopped = true;
        if (p) fadeOutAndStop(p, 0.06);
      };
    },
  };
}
