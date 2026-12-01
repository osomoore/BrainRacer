import Phaser from 'phaser';
import { sameDevice, type DeviceInput } from '../../../shared/input/deviceInput';
import { createWorkshopAudio, preloadWorkshopAudio } from '../../workshop/audio';
import type { WorkshopAudio } from '../../workshop/core/runtime';
import { STUNT } from '../config';
import type { StuntSelection } from '../core/runtime';
import type { LevelId } from '../core/types';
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
