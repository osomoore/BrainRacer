import { afterEach, describe, expect, it, vi } from 'vitest';
import { createWorkshopAudio, preloadWorkshopAudio } from './index';
import type { WsAudioEntry, WsAudioManifest } from './manifest';

describe('preloadWorkshopAudio', () => {
  it('queues only the manifest, title loop, and tiny shared navigation set', () => {
    const json: string[] = [];
    const binary: string[] = [];
    const paths: string[] = [];
    const scene = {
      load: {
        path: 'initial/',
        setPath(path: string) { this.path = path; paths.push(path); },
        json(_key: string, path: string) { json.push(path); },
        binary(_key: string, path: string) { binary.push(path); },
      },
    } as unknown as Phaser.Scene;

    preloadWorkshopAudio(scene);

    expect(json).toEqual(['audio/workshop/manifest.json']);
    expect(binary).toEqual([
      'audio/workshop/music/title.ogg',
      'audio/workshop/sfx/click.ogg',
      'audio/workshop/sfx/select.ogg',
      'audio/workshop/sfx/back.ogg',
    ]);
    expect(paths).toEqual(['', 'initial/']);
  });
});

const entry = (kind: WsAudioEntry['kind'], file: string): WsAudioEntry => ({
  kind, file, sampleRate: 32_000, length: 32_000, channels: 1, copies: 1, loop: kind === 'music', seconds: 1,
});
const testManifest: WsAudioManifest = {
  version: 1, sourceHash: 'test', files: {
    'music:title': entry('music', 'music/title.ogg'),
    'music:raceShop': entry('music', 'music/raceShop.ogg'),
    'music:dinoLab': entry('music', 'music/dinoLab.ogg'),
    'sfx:click': entry('sfx', 'sfx/click.ogg'),
    'sfx:select': entry('sfx', 'sfx/select.ogg'),
    'sfx:back': entry('sfx', 'sfx/back.ogg'),
    'sfx:roar': entry('sfx', 'sfx/roar.ogg'),
    'sting:success': entry('sting', 'sting/success.ogg'),
  },
};

function fakeAudioGame(fetchImpl: typeof fetch) {
  vi.stubGlobal('window', { addEventListener() {}, removeEventListener() {} });
  vi.stubGlobal('fetch', fetchImpl);
  const decoded: number[] = [];
  const starts: number[] = [];
  const stops: number[] = [];
  const raw = (id: number): ArrayBuffer => new Uint8Array([id]).buffer;
  const context = {
    state: 'running', currentTime: 1, destination: {},
    createGain: () => ({ gain: { value: 1, setValueAtTime() {}, linearRampToValueAtTime() {}, cancelScheduledValues() {} }, connect() {}, disconnect() {} }),
    createBufferSource: () => {
      let buffer: { marker: number } | null = null;
      return {
        playbackRate: { value: 1 }, loop: false, loopStart: 0, loopEnd: 0,
        set buffer(value: { marker: number }) { buffer = value; }, get buffer(): { marker: number } | null { return buffer; },
        connect() {}, disconnect() {}, stop() { stops.push(buffer?.marker ?? -1); }, start() { starts.push(buffer?.marker ?? -1); }, onended: null as ((ev: unknown) => void) | null,
      };
    },
    decodeAudioData: async (data: ArrayBuffer) => {
      const marker = new Uint8Array(data)[0];
      decoded.push(marker);
      return { marker, length: 32_000, numberOfChannels: 1 } as unknown as AudioBuffer;
    },
    resume: async () => {},
  };
  const binaries = new Map<string, ArrayBuffer>([
    ['ws-audio-music-title', raw(10)], ['ws-audio-sfx-click', raw(11)],
    ['ws-audio-sfx-select', raw(12)], ['ws-audio-sfx-back', raw(13)],
  ]);
  const game = {
    sound: { context, masterVolumeNode: {} },
    cache: { json: { get: () => testManifest }, binary: { get: (key: string) => binaries.get(key), remove: (key: string) => binaries.delete(key) } },
    events: { once() {} },
  } as unknown as Phaser.Game;
  return { game, decoded, starts, stops, raw, context };
}

const settle = async (): Promise<void> => { await new Promise((resolve) => setTimeout(resolve, 0)); };
afterEach(() => vi.unstubAllGlobals());

describe('createWorkshopAudio lazy cache', () => {
  it('reuses decoded startup effects and fetched effects and stings', async () => {
    const fetchMock = vi.fn(async () => ({ ok: true, arrayBuffer: async () => new Uint8Array([21]).buffer }) as Response);
    const { game, decoded, starts, context } = fakeAudioGame(fetchMock as unknown as typeof fetch);
    const audio = createWorkshopAudio(game);
    await settle();
    audio.sfx('click'); context.currentTime += 0.1; audio.sfx('click');
    audio.sfx('roar');
    await settle();
    audio.sfx('roar'); context.currentTime += 0.1; audio.sfx('roar');
    audio.sting('success');
    await settle();
    audio.sting('success');
    await settle();
    expect(decoded.filter((id) => id === 11)).toHaveLength(1);
    expect(decoded.filter((id) => id === 21)).toHaveLength(2);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(starts.filter((id) => id === 11)).toHaveLength(2);
  });

  it('ignores the late first A completion in an A-B-A music request', async () => {
    const pending: { resolve: (response: Response) => void; id: number }[] = [];
    let id = 30;
    const fetchMock = vi.fn((_input: RequestInfo | URL, _init?: RequestInit) => new Promise<Response>((resolve) => {
      pending.push({ resolve, id: id++ });
    }));
    const { game, starts, raw } = fakeAudioGame(fetchMock as unknown as typeof fetch);
    const audio = createWorkshopAudio(game);
    await settle();
    audio.music('raceShop');
    audio.music('dinoLab');
    audio.music('raceShop');
    expect(pending).toHaveLength(3);
    for (const item of [pending[0], pending[1]]) {
      item.resolve({ ok: true, arrayBuffer: async () => raw(item.id) } as Response);
    }
    await settle();
    expect(starts).toHaveLength(0);
    pending[2].resolve({ ok: true, arrayBuffer: async () => raw(pending[2].id) } as Response);
    await settle();
    expect(starts).toEqual([pending[2].id]);
  });

  it('keeps the current track playing until the next track is decoded', async () => {
    const pending: { resolve: (response: Response) => void; id: number }[] = [];
    let id = 40;
    const fetchMock = vi.fn(() => new Promise<Response>((resolve) => pending.push({ resolve, id: id++ })));
    const { game, starts, stops, raw } = fakeAudioGame(fetchMock as unknown as typeof fetch);
    const audio = createWorkshopAudio(game);
    await settle();
    audio.music('raceShop');
    pending[0].resolve({ ok: true, arrayBuffer: async () => raw(pending[0].id) } as Response);
    await settle();
    audio.music('dinoLab');
    expect(starts).toEqual([pending[0].id]);
    expect(stops).toHaveLength(0);
    pending[1].resolve({ ok: true, arrayBuffer: async () => raw(pending[1].id) } as Response);
    await settle();
    expect(starts).toEqual([pending[0].id, pending[1].id]);
    expect(stops).toEqual([pending[0].id]);
  });
});
