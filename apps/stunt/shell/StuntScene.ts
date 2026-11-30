import Phaser from 'phaser';
import { sameDevice, type DeviceInput } from '../../../shared/input/deviceInput';
import { bigText, FONT_HEAD, MENU } from '../../../shared/ui/menu/style';
import { Button } from '../../workshop/ui/Button';
import { STUNT } from '../config';
import type { LevelId } from '../core/types';
import type { StuntSelection } from '../core/runtime';

export interface StuntSceneData {
  players: readonly StuntSelection[];
  level?: LevelId;
  seed?: number;
}

/**
 * PLACEHOLDER: the orchestrator replaces this with the real panes and flow. It shows who is playing and returns
 * to Title on back / menu from any joined device (or the Back button, for touch).
 */
export class StuntScene extends Phaser.Scene {
  private players: readonly StuntSelection[] = [];
  private leaving = false;

  constructor(private readonly devices: DeviceInput) { super('Stunt'); }

  create(data?: Partial<StuntSceneData>): void {
    this.players = data?.players ?? [];
    this.leaving = false;
    if (!this.players.length) {
      this.leaving = true;
      this.scene.start('Title');
      return;
    }
    const { width, height } = STUNT;
    this.add.rectangle(width / 2, height / 2, width, height, 0x8fd3ff);
    bigText(this, width / 2, 280, 'Math Stunt Racer', 96, MENU.yellow, { font: FONT_HEAD, stroke: 12 });
    this.players.forEach((player, i) => {
      bigText(this, width / 2, 480 + i * 110, `Player ${i + 1}: ${player.profile.name}`, 64);
    });
    bigText(this, width / 2, 800, 'Stunt track coming soon', 48, MENU.white, { stroke: 8 });
    new Button(this, { x: 245, y: height - 90, w: 390, h: 82, label: 'Back', fontSize: 42,
      badge: null, onClick: () => this.toTitle() });
  }

  override update(): void {
    const events = this.devices.poll();
    if (this.leaving) return;
    for (const event of events) {
      if (event.type !== 'action') continue;
      if (event.action !== 'back' && event.action !== 'menu') continue;
      if (this.players.some(p => sameDevice(p.device, event.device))) { this.toTitle(); return; }
    }
  }

  private toTitle(): void {
    if (this.leaving) return;
    this.leaving = true;
    this.scene.start('Title');
  }
}
