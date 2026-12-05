import Phaser from 'phaser';
import { GARDEN } from '../../src/config/gardenConfig';

const PLAYLIST = ['morning', 'beauty', 'waly', 'terra', 'slane', 'joyful', 'creatures']
  .map(name => ({key: `garden-music-${name}`, url: `audio/garden/music/${name}_harp.ogg`}));

/** Owns one Garden Play scene's music and queues the next file while the current one plays. */
export class GardenMusic {
  private index = 0;
  private current?: Phaser.Sound.WebAudioSound | Phaser.Sound.HTML5AudioSound | Phaser.Sound.NoAudioSound;
  private readonly requested = new Set<string>();
  private readonly failed = new Set<string>();

  constructor(private readonly scene: Phaser.Scene, private volume: number) {
    scene.load.on(Phaser.Loader.Events.FILE_COMPLETE, this.fileComplete, this);
    scene.load.on(Phaser.Loader.Events.FILE_LOAD_ERROR, this.fileError, this);
    scene.sound.on(Phaser.Sound.Events.UNLOCKED, this.play, this);
    this.play();
  }

  setVolume(volume: number) {
    this.volume = volume;
    this.current?.setVolume(volume * GARDEN.musicVolume / 100);
    this.play();
  }

  destroy() {
    const { cache, load, sound } = this.scene;
    load.off(Phaser.Loader.Events.FILE_COMPLETE, this.fileComplete, this);
    load.off(Phaser.Loader.Events.FILE_LOAD_ERROR, this.fileError, this);
    sound.off(Phaser.Sound.Events.UNLOCKED, this.play, this);
    this.current?.destroy();
    this.current = undefined;
    for (const { key } of PLAYLIST) cache.audio.remove(key);
  }

  private request(index: number) {
    const { key, url } = PLAYLIST[index];
    const { cache, load } = this.scene;
    if (cache.audio.exists(key) || this.requested.has(key) || this.failed.has(key)) return;
    this.requested.add(key);
    load.audio(key, url);
    if (!load.isLoading()) load.start();
  }

  private fileComplete(key: string) {
    this.requested.delete(key);
    if (key === PLAYLIST[this.index].key) this.play();
  }

  private fileError(file: Phaser.Loader.File) {
    if (!this.requested.delete(file.key)) return;
    this.failed.add(file.key);
    this.play();
  }

  private play() {
    const { cache, sound } = this.scene;
    if (this.current || this.volume === 0 || this.failed.size === PLAYLIST.length) return;
    while (this.failed.has(PLAYLIST[this.index].key)) this.advance();
    this.request(this.index);
    const { key } = PLAYLIST[this.index];
    if (sound.locked || !cache.audio.exists(key)) return;

    const track = sound.add(key);
    this.current = track;
    track.once(Phaser.Sound.Events.COMPLETE, () => {
      track.destroy();
      // Keep only the current and upcoming decoded songs in memory.
      cache.audio.remove(key);
      this.current = undefined;
      this.advance();
      this.play();
    });
    if (track.play({ volume: this.volume * GARDEN.musicVolume / 100 })) {
      this.request((this.index + 1) % PLAYLIST.length);
    } else {
      track.destroy();
      this.current = undefined;
    }
  }

  private advance() {
    this.index = (this.index + 1) % PLAYLIST.length;
  }
}
