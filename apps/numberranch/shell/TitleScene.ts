/**
 * Title + per-player setup. Up to 2 players join (press confirm / tap), pick a rider profile, an
 * operation and a difficulty, then lock in; the leader (slot 0) starts the ride once everyone joined
 * is ready. Modeled on apps/stunt's TitleScene/SetupPlayerPanel, simplified for stage 1 (no family
 * sync / letter-picker typing yet).
 */
import Phaser from 'phaser';
import { isMobile } from '../../../shared/device';
import { createProfile, listProfiles, resolveProfileId } from '../../../shared/profiles';
import type { DeviceId } from '../../../shared/input/deviceInput';
import { sameDevice, type DeviceInput } from '../../../shared/input/deviceInput';
import { bigText, FONT_HEAD, MENU } from '../../../shared/ui/menu/style';
import { NUMBERRANCH } from '../config';
import { SetupPlayerPanel } from './SetupPlayerPanel';
import { quickStartPlayers, type QuickStart } from './quickStart';
import type { RideSceneData } from './types';
import { AdminPanel } from './AdminPanel';
import { nextAutoRiderName } from './autoRiderName';

const CENTER = NUMBERRANCH.width / 2;
const SIDE_OFFSET = 420;
const MAX_PLAYERS = 2;

export class TitleScene extends Phaser.Scene {
  private panels: SetupPlayerPanel[] = [];
  private prompt?: Phaser.GameObjects.Text;
  private leaving = false;
  private adminPanel?: AdminPanel;

  constructor(private readonly devices: DeviceInput, private quick: QuickStart | null = null) {
    super('Title');
  }

  create(): void {
    if (this.quick) {
      const quick = this.quick;
      this.quick = null;
      this.start({ players: quickStartPlayers(quick) });
      return;
    }
    this.leaving = false;
    this.panels = [];
    this.cameras.main.setBackgroundColor('#2e7d32');
    this.fitMenu();
    this.scale.on(Phaser.Scale.Events.RESIZE, this.fitMenu, this);
    bigText(this, CENTER, 110, 'NUMBER RANCH', 120, MENU.yellow, { font: FONT_HEAD, stroke: 14 });
    bigText(this, CENTER, 210, 'Pick a rider, then an operation and difficulty', 44, MENU.dim);
    this.prompt = bigText(this, CENTER, 1016, '', 50, '#ffffff', { font: FONT_HEAD });
    if (isMobile()) this.input.once('pointerdown', () => this.handleTouchTap());
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off(Phaser.Scale.Events.RESIZE, this.fitMenu, this);
      this.adminPanel?.destroy();
      this.adminPanel = undefined;
    });
    this.refresh();
  }

  private fitMenu(): void {
    const camera = this.cameras.main;
    const zoom = Math.min(camera.width / NUMBERRANCH.width, camera.height / NUMBERRANCH.height);
    // Fill the viewport with the camera background and keep the menu art proportional.
    camera.setZoom(zoom).centerOn(CENTER, NUMBERRANCH.height / 2);
    this.adminPanel?.resize();
  }

  /** Mobile is single-player: one tap joins (auto rider + add/easy defaults, already locked), a
   *  second tap starts the ride. There is no touch row-by-row setup UI in stage 1. */
  private handleTouchTap(): void {
    if (this.leaving) return;
    if (this.adminPanel?.isOpen) {
      this.input.once('pointerdown', () => this.handleTouchTap());
      return;
    }
    const device: DeviceId = { kind: 'touch' };
    const existing = this.playerFor(device);
    if (!existing) {
      const profiles = listProfiles();
      const profile = profiles.find(candidate => !this.panels.some(panel => panel.profile?.id === candidate.id)) ?? createProfile(nextAutoRiderName(profiles.map((item) => item.name)));
      if (profile) {
        const panel = new SetupPlayerPanel(this, 0, device, () => {
          this.panels = this.panels.filter((p) => p !== panel);
          panel.destroy();
          this.layout();
        });
        panel.setProfile(profile);
        panel.lock();
        this.panels.push(panel);
        this.layout();
      }
    } else if (existing.isLocked) {
      this.beginIfReady();
    }
    if (!this.leaving) this.input.once('pointerdown', () => this.handleTouchTap());
  }

  private playerFor(device: DeviceId): SetupPlayerPanel | undefined {
    return this.panels.find((p) => sameDevice(p.device, device));
  }

  private join(device: DeviceId): void {
    if (this.leaving || this.panels.length >= MAX_PLAYERS || this.playerFor(device)) return;
    const panel = new SetupPlayerPanel(this, this.panels.length, device, () => {
      this.panels = this.panels.filter((p) => p !== panel);
      panel.destroy();
      this.layout();
    });
    this.panels.push(panel);
    this.layout();
  }

  private layout(): void {
    const profiles = listProfiles();
    this.panels.forEach((panel, slot) => {
      panel.setSlot(slot);
      panel.setProfiles(profiles.filter(profile => !this.panels.some(other => other !== panel && other.profile?.id === profile.id)));
      const x = this.panels.length === 1 ? CENTER : CENTER + (slot === 0 ? -SIDE_OFFSET : SIDE_OFFSET);
      panel.setX(x).setY(560);
    });
    const leader = this.panels[0]?.device;
    const everyoneReady = this.panels.length > 0 && this.panels.every((p) => p.isLocked);
    this.prompt?.setText(
      this.panels.length === 0 ? 'Press confirm / tap to join'
        : everyoneReady ? (leader?.kind === 'touch' ? 'Tap to play' : 'Press confirm to ride!')
          : 'Lock in to ride',
    ).setVisible(true);
  }

  private refresh(): void { this.layout(); }

  private start(data: RideSceneData): void {
    this.leaving = true;
    this.scene.start('Ride', data);
  }

  private beginIfReady(): void {
    if (this.leaving || !this.panels.length || !this.panels.every((p) => p.isLocked)) return;
    const profiles = listProfiles();
    const players: RideSceneData['players'] = this.panels.map((p) => {
      const resolved = p.profile ? profiles.find((pr) => pr.id === resolveProfileId(p.profile!.id)) ?? p.profile : p.profile!;
      return { profile: resolved, device: p.device, setup: { op: p.op, difficulty: p.difficulty } };
    });
    this.start({ players });
  }

  override update(): void {
    if (this.leaving) return;
    for (const event of this.devices.poll()) {
      if (this.adminPanel?.isOpen) {
        this.adminPanel.handle(event);
        continue;
      }
      if (event.type === 'admin') {
        this.adminPanel ??= new AdminPanel(this, () => this.layout());
        this.adminPanel.open();
        continue;
      }
      if (event.type !== 'action') continue;
      const panel = this.playerFor(event.device);
      if (panel) {
        panel.handle(event.action);
        this.beginIfReady();
      } else if (event.action === 'confirm' || event.action === 'menu') {
        this.join(event.device);
      }
      this.layout();
      if (this.leaving) return;
    }
  }
}
