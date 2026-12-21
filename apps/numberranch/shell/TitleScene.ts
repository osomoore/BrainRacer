/**
 * Title + rider join (docs/NUMBER_RANCH.md, decision 18). Up to 2 riders join (press confirm / tap),
 * cycle through rider profiles with left/right, then lock in; the leader (slot 0) starts the ride once
 * everyone joined is ready. Operation and difficulty show read-only on each panel; a player changes
 * them in the Options menu (OptionsPanel.ts, decision 19), opened from here with the OPTIONS button or
 * the topFace action. The grown-up admin chord (F9 / LT+RT+Start) still opens AdminPanel, unchanged.
 */
import Phaser from 'phaser';
import { isMobile } from '../../../shared/device';
import type { DeviceAction, DeviceId, DeviceInput } from '../../../shared/input/deviceInput';
import { sameDevice } from '../../../shared/input/deviceInput';
import { createProfile, listProfiles, resolveProfileId, type PlayerProfile } from '../../../shared/profiles';
import { MenuButton } from '../../../shared/ui/menu/MenuButton';
import { identifyController } from '../../../shared/ui/menu/promptMapping';
import { bigText, FONT_HEAD, hexNum, MENU } from '../../../shared/ui/menu/style';
import { NUMBERRANCH } from '../config';
import { loadPlayerSetup } from '../logic/save';
import { AdminPanel } from './AdminPanel';
import { nextAutoRiderName } from './autoRiderName';
import { OptionsPanel } from './OptionsPanel';
import { quickStartPlayers, type QuickStart } from './quickStart';
import { allReady, canAdvance, defaultRiderChoice, MAX_RIDERS, nextRiderChoice } from './riderJoin';
import { RiderPanel } from './RiderPanel';
import type { RideSceneData } from './types';

const CENTER = NUMBERRANCH.width / 2;
const SIDE_OFFSET = 420;

interface SlotState { device: DeviceId; profile: PlayerProfile; ready: boolean }

export class TitleScene extends Phaser.Scene {
  private slots: SlotState[] = [];
  private panels: RiderPanel[] = [];
  private prompt?: Phaser.GameObjects.Text;
  private optionsBtn?: MenuButton;
  private catalogBtn?: MenuButton;
  private leaving = false;
  private adminPanel?: AdminPanel;
  private optionsPanel?: OptionsPanel;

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
    this.slots = [];
    this.panels = [];
    this.cameras.main.setBackgroundColor('#2e7d32');
    this.fitMenu();
    this.scale.on(Phaser.Scale.Events.RESIZE, this.fitMenu, this);
    bigText(this, CENTER, 110, 'NUMBER RANCH', 120, MENU.yellow, { font: FONT_HEAD, stroke: 14 });
    bigText(this, CENTER, 210, 'Press confirm or tap to join a rider', 44, MENU.dim);
    this.optionsBtn = new MenuButton(this, 300, 980, 420, 90, 'OPTIONS', hexNum('#4dabf7'), 48);
    this.catalogBtn = new MenuButton(this, 1620, 980, 520, 90, 'HORSE CATALOG', hexNum('#d98b35'), 42);
    const catalogZone = this.add.zone(1620, 980, 540, 110).setInteractive({ useHandCursor: true });
    catalogZone.on('pointerdown', () => this.openCatalog());
    if (!isMobile()) {
      const zone = this.add.zone(300, 980, 440, 110).setInteractive({ useHandCursor: true });
      zone.on('pointerdown', () => { this.optionsBtn?.pulse(); this.openOptions(); });
    }
    this.prompt = bigText(this, CENTER, 860, '', 44, '#ffffff', { font: FONT_HEAD });
    if (isMobile()) this.input.once('pointerdown', (pointer: Phaser.Input.Pointer) => this.handleTouchTap(pointer));
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off(Phaser.Scale.Events.RESIZE, this.fitMenu, this);
      this.adminPanel?.destroy();
      this.adminPanel = undefined;
      this.optionsPanel?.destroy();
      this.optionsPanel = undefined;
    });
    this.layout();
  }

  private fitMenu(): void {
    const camera = this.cameras.main;
    const zoom = Math.min(camera.width / NUMBERRANCH.width, camera.height / NUMBERRANCH.height);
    // Fill the viewport with the camera background and keep the menu art proportional.
    camera.setZoom(zoom).centerOn(CENTER, NUMBERRANCH.height / 2);
    this.adminPanel?.resize();
    this.optionsPanel?.resize();
  }

  /** Mobile is single-player: one tap joins (auto rider, already locked), a second tap starts the ride.
   *  There is no touch row-by-row join UI, same as before (Options is reached by the OPTIONS button,
   *  which is hidden on mobile to avoid double-firing with this tap handler). */
  private handleTouchTap(pointer: Phaser.Input.Pointer): void {
    if (this.leaving) return;
    if (this.adminPanel?.isOpen || this.optionsPanel?.isOpen) {
      this.input.once('pointerdown', (next: Phaser.Input.Pointer) => this.handleTouchTap(next));
      return;
    }
    const point = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
    if (point.x >= 1350 && point.x <= 1890 && point.y >= 925 && point.y <= 1035) {
      this.openCatalog();
      return;
    }
    const device: DeviceId = { kind: 'touch' };
    const existing = this.slotFor(device);
    if (!existing) {
      this.join(device);
      const joined = this.slotFor(device);
      if (joined) joined.ready = true;
      this.layout();
    } else if (existing.ready) {
      this.beginIfReady();
    }
    if (!this.leaving) this.input.once('pointerdown', (next: Phaser.Input.Pointer) => this.handleTouchTap(next));
  }

  private openCatalog(): void {
    if (this.leaving || this.adminPanel?.isOpen || this.optionsPanel?.isOpen) return;
    this.leaving = true;
    const url = new URL(location.href);
    url.searchParams.set('mode', 'catalog');
    location.assign(url);
  }

  private slotFor(device: DeviceId): SlotState | undefined {
    return this.slots.find((s) => sameDevice(s.device, device));
  }

  private join(device: DeviceId): void {
    if (this.leaving || this.slots.length >= MAX_RIDERS || this.slotFor(device)) return;
    const profiles = listProfiles();
    const taken = this.slots.map((s) => s.profile.id);
    const picked = defaultRiderChoice(profiles.map((p) => p.id), taken);
    const profile = picked !== undefined
      ? profiles.find((p) => p.id === picked)
      : createProfile(nextAutoRiderName(profiles.map((p) => p.name)));
    if (!profile) return;
    this.slots.push({ device, profile, ready: false });
    this.panels.push(new RiderPanel(this, this.slots.length - 1));
    this.layout();
  }

  private leaveSlot(i: number): void {
    this.slots.splice(i, 1);
    const [panel] = this.panels.splice(i, 1);
    panel?.destroy();
    this.layout();
  }

  private cycleRider(slotIndex: number, dir: 1 | -1): void {
    const slot = this.slots[slotIndex];
    if (!slot || slot.ready) return;
    const profiles = listProfiles();
    const ids = profiles.map((p) => p.id);
    const takenByOthers = this.slots.filter((_, i) => i !== slotIndex).map((s) => s.profile.id);
    const next = nextRiderChoice(ids, takenByOthers, slot.profile.id, dir);
    if (next === 'new') {
      const created = createProfile(nextAutoRiderName(profiles.map((p) => p.name)));
      if (created) slot.profile = created;
    } else {
      const found = profiles.find((p) => p.id === next);
      if (found) slot.profile = found;
    }
    this.layout();
  }

  private handleSlot(i: number, action: DeviceAction): void {
    const slot = this.slots[i];
    if (!slot) return;
    if (slot.ready) {
      if (action === 'back') slot.ready = false;
      return;
    }
    if (action === 'left') this.cycleRider(i, -1);
    else if (action === 'right') this.cycleRider(i, 1);
    else if (action === 'confirm' || action === 'menu') slot.ready = true;
    else if (action === 'back') this.leaveSlot(i);
  }

  private openOptions(): void {
    if (this.leaving || this.adminPanel?.isOpen) return;
    this.optionsPanel ??= new OptionsPanel(this, () => this.layout());
    this.optionsPanel.open();
  }

  private layout(): void {
    this.panels.forEach((panel, slot) => {
      panel.setSlot(slot);
      const x = this.slots.length === 1 ? CENTER : CENTER + (slot === 0 ? -SIDE_OFFSET : SIDE_OFFSET);
      panel.setX(x).setY(560);
      const s = this.slots[slot];
      if (!s) return;
      const setup = loadPlayerSetup(s.profile.id);
      const family = s.device.kind === 'pad' ? identifyController(this.devices.padId(s.device.index)) : undefined;
      panel.render({ device: s.device, riderName: s.profile.name, op: setup.op, difficulty: setup.difficulty, ready: s.ready, family });
    });
    this.optionsBtn?.setVisible(!this.optionsPanel?.isOpen);
    this.catalogBtn?.setVisible(!this.optionsPanel?.isOpen);
    const leader = this.slots[0]?.device;
    const everyoneReady = allReady(this.slots.map((s) => s.ready));
    this.prompt?.setText(
      this.slots.length === 0 ? 'Press confirm / tap to join  •  X / 2 for Horse Catalog'
        : everyoneReady ? (leader?.kind === 'touch' ? 'Tap to play' : 'Press confirm to ride!')
          : 'Lock in to ride',
    ).setVisible(true);
  }

  private start(data: RideSceneData): void {
    this.leaving = true;
    this.scene.start('Ride', data);
  }

  private beginIfReady(): void {
    if (this.leaving || !allReady(this.slots.map((s) => s.ready))) return;
    const profiles = listProfiles();
    const players: RideSceneData['players'] = this.slots.map((s) => {
      const resolved = profiles.find((p) => p.id === resolveProfileId(s.profile.id)) ?? s.profile;
      return { profile: resolved, device: s.device, setup: loadPlayerSetup(resolved.id) };
    });
    this.start({ players });
  }

  override update(): void {
    if (this.leaving) return;
    for (const event of this.devices.poll()) {
      if (this.optionsPanel?.isOpen) { this.optionsPanel.handle(event); continue; }
      if (this.adminPanel?.isOpen) { this.adminPanel.handle(event); continue; }
      if (event.type === 'admin') {
        this.adminPanel ??= new AdminPanel(this, () => this.layout());
        this.adminPanel.open();
        continue;
      }
      if (event.type !== 'action') continue;
      if (event.action === 'topFace') {
        this.openOptions();
        this.layout();
        continue;
      }
      if (event.action === 'leftFace' && this.slots.length === 0) {
        this.openCatalog();
        return;
      }
      const slotIndex = this.slots.findIndex((s) => sameDevice(s.device, event.device));
      if (slotIndex === -1) {
        if (event.action === 'confirm' || event.action === 'menu') this.join(event.device);
      } else if (canAdvance(this.slots.map((s) => s.ready), slotIndex) && (event.action === 'confirm' || event.action === 'menu')) {
        this.beginIfReady();
      } else {
        this.handleSlot(slotIndex, event.action);
      }
      this.layout();
      if (this.leaving) return;
    }
  }
}
