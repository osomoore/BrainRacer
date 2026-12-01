import Phaser from 'phaser';
import { sameDevice, type DeviceInput } from '../../../shared/input/deviceInput';
import { createWorkshopAudio, preloadWorkshopAudio } from '../../workshop/audio';
import type { WorkshopAudio } from '../../workshop/core/runtime';
import { STUNT, STUNT_PLAY } from '../config';
import type { StuntSelection } from '../core/runtime';
import type { LevelId } from '../core/types';
import { preloadStuntMusic } from '../audio/music';
import { Pane } from '../play/Pane';

export interface StuntSceneData {
  players: readonly StuntSelection[];
  level?: LevelId;
  seed?: number;
}

const AUDIO_KEY = 'stunt.audio';

/** The play screen: one pane per player (side by side for two), input routed by device. */
export class StuntScene extends Phaser.Scene {
  private panes: Pane[] = [];
  private players: readonly StuntSelection[] = [];
  private leaving = false;

  constructor(private readonly devices: DeviceInput) { super('Stunt'); }

  preload(): void {
    if (!this.game.registry.get(AUDIO_KEY)) preloadWorkshopAudio(this);
    preloadStuntMusic(this);
  }

  create(data?: Partial<StuntSceneData>): void {
    this.players = data?.players ?? [];
    this.leaving = false;
    this.panes = [];
    if (!this.players.length) { this.leaving = true; this.scene.start('Title'); return; }
    let audio = this.game.registry.get(AUDIO_KEY) as WorkshopAudio | undefined;
    if (!audio) { audio = createWorkshopAudio(this.game); this.game.registry.set(AUDIO_KEY, audio); }
    // Panes draw through their own cameras; the default camera shows nothing.
    this.cameras.main.setVisible(false);
    this.routeObjects();
    const n = this.players.length;
    const w = STUNT.width / n;
    this.players.forEach((p, index) => {
      this.panes.push(new Pane(this, {
        index, rect: { x: index * w, y: 0, w, h: STUNT.height }, device: p.device,
        profileId: p.profile.id, name: p.profile.name, level: data?.level, seed: data?.seed, audio: audio!,
        onPlayers: () => this.toTitle(),
      }));
    });
    if (n === 2) {
      const seam = this.cameras.add(w - 4, 0, 8, STUNT.height).setBackgroundColor('#14213d');
      seam.setScroll(-500_000, -500_000);
    }
    (window as Window & { __stuntPanes?: Pane[] }).__stuntPanes = this.panes;
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      for (const p of this.panes) p.destroy();
      this.panes = [];
      audio?.music(null);
    });
  }

  /**
   * Every camera would otherwise walk and batch every object (the other pane's world and HUD too).
   * New top-level objects are queued as they are added and, just before rendering (positions are final
   * by then), routed by where they sit: world space is y = pane * paneWorldOffset, HUD space is
   * x = hudOrigin.x + pane * 4000. Each object renders only in its own pane's world or HUD camera.
   */
  private routeObjects(): void {
    const queue: Phaser.GameObjects.GameObject[] = [];
    const onAdded = (o: Phaser.GameObjects.GameObject): void => { queue.push(o); };
    this.sys.events.on(Phaser.Scenes.Events.ADDED_TO_SCENE, onAdded);
    const flush = (): void => {
      if (!queue.length) return;
      const all = this.cameras.cameras.reduce((m, c) => m | c.id, 0);
      for (const o of queue.splice(0)) {
        const t = o as Phaser.GameObjects.GameObject & { x: number; y: number; cameraFilter: number; parentContainer?: unknown };
        if (t.parentContainer || t.cameraFilter || typeof t.x !== 'number') continue;
        let cam: Phaser.Cameras.Scene2D.Camera | undefined;
        if (t.x < STUNT_PLAY.hudOrigin.x / 2) {
          const i = Math.floor((t.x - STUNT_PLAY.hudOrigin.x + 1000) / 4000);
          cam = this.panes[i]?.hudCam;
        } else {
          const i = Math.round(t.y / STUNT.paneWorldOffset);
          cam = this.panes[i]?.worldCam;
        }
        if (cam) t.cameraFilter = all & ~cam.id;
      }
    };
    this.sys.events.on(Phaser.Scenes.Events.PRE_RENDER, flush);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.sys.events.off(Phaser.Scenes.Events.ADDED_TO_SCENE, onAdded);
      this.sys.events.off(Phaser.Scenes.Events.PRE_RENDER, flush);
    });
  }

  override update(_time: number, delta: number): void {
    const events = this.devices.poll();
    if (this.leaving) return;
    const dt = Math.min(0.05, delta / 1000);
    for (const event of events) {
      if (event.type !== 'action') continue;
      const pane = this.panes.find((p) => sameDevice(p.device, event.device));
      if (!pane) continue;
      if (event.action === 'back' && pane.wantsQuit()) { this.toTitle(); return; }
      pane.action(event.action);
    }
    for (const p of this.panes) p.update(dt);
  }

  toTitle(): void {
    if (this.leaving) return;
    this.leaving = true;
    this.scene.start('Title');
  }
}
