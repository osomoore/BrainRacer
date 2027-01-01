import { describe, expect, it } from 'vitest';
import { preloadWorkshopAudio } from './index';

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
