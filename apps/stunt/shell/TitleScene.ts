import Phaser from 'phaser';
import { goToHub } from '../../../shared/hub';
import { sameDevice, type DeviceId, type DeviceInput } from '../../../shared/input/deviceInput';
import { listProfiles, resolveProfileId, type PlayerProfile } from '../../../shared/profiles';
import { familySync } from '../../../shared/sync/runtime';
import { ConfirmPrompt } from '../../../shared/ui/menu/FaceButtonBadge';
import { JoinCard } from '../../../shared/ui/menu/JoinCard';
import { bigText, FONT_HEAD, MENU } from '../../../shared/ui/menu/style';
import { goButtonLabel } from '../../workshop/shell/joinLogic';
import { carIconTexture } from '../../workshop/ui/icons';
import { ProfileMenuButton } from '../../workshop/ui/ProfileMenuButton';
import { menuBackground, playerMenuColor } from '../../workshop/ui/profileMenu';
import { getStuntMusic, preloadStuntMusic } from '../audio/music';
import { STUNT, STUNT_MUSIC } from '../config';
import type { StuntSelection } from '../core/runtime';
import { deviceFamily } from '../hud/badges';
import { SetupPlayerPanel } from './SetupPlayerPanel';
import { quickStartPlayers, type QuickStart } from './quickStart';
import type { StuntSceneData } from './StuntScene';

const CENTER = STUNT.width / 2;
const SIDE_OFFSET = 425;

/** A single lobby for joining, choosing or creating profiles, and starting the game. */
export class TitleScene extends Phaser.Scene {
  private players: SetupPlayerPanel[] = [];
  private joinCards: { card: JoinCard; tap: Phaser.GameObjects.Zone }[] = [];
  private joinPrompt?: ConfirmPrompt;
  private play!: ProfileMenuButton;
  private leaving = false;

  constructor(private readonly devices: DeviceInput, private readonly mobile: boolean, private quick: QuickStart | null = null) {
    super('Title');
  }

  preload(): void { preloadStuntMusic(this); }

  create(): void {
    if (this.quick) {
      const quick = this.quick;
      this.quick = null;
      this.start({ players: quickStartPlayers(quick), level: quick.level ?? undefined, seed: quick.seed ?? undefined });
      return;
    }
    this.leaving = false;
    this.players = [];
    this.joinCards = [];
    this.joinPrompt = undefined;
    getStuntMusic(this.game).play(STUNT_MUSIC.menu);
    familySync.start();
    menuBackground(this, STUNT.width, STUNT.height);
    bigText(this, CENTER, 114, 'MATH STUNT RACER', 126, MENU.yellow, { font: FONT_HEAD, stroke: 16 });

    this.buildJoinCard(0);
    if (!this.mobile) this.buildJoinCard(1);
    this.play = new ProfileMenuButton(this, CENTER, 1013, 600, 94, 'PLAY', 0x39b86c, 56, () => this.begin());
    new ProfileMenuButton(this, 205, 1013, 334, 88, 'Back to games', playerMenuColor(0), 44, () => this.leave());
    this.refresh();

    const unsubscribe = familySync.subscribeProfiles(() => this.refresh());
    const onStorage = (event: StorageEvent) => {
      if (event.key === 'hub.profiles' || event.key === null) this.refresh();
    };
    window.addEventListener('storage', onStorage);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      unsubscribe();
      window.removeEventListener('storage', onStorage);
    });
  }

  private buildJoinCard(slot: number): void {
    const visual = this.add.container(0, 0, [this.add.image(0, 0, carIconTexture(this)).setScale(0.65)]);
    if (slot === 1) this.joinPrompt = new ConfirmPrompt(this, 0, 0, 'to join', 44);
    const card = new JoinCard(this, CENTER, 531, slot, `#${playerMenuColor(slot).toString(16)}`, {
      visual,
      keyboardHint: this.mobile ? 'Tap to join' : slot === 0 ? 'Press a button or tap to join' : 'Space / Enter or tap',
      showConfirmPrompt: slot === 1,
      confirmPrompt: slot === 1 ? this.joinPrompt : undefined,
    });
    const tap = this.add.zone(CENTER, card.y, card.cardW, card.cardH).setInteractive({ useHandCursor: true });
    tap.on('pointerdown', () => this.join({ kind: 'touch' }));
    this.joinCards.push({ card, tap });
  }

  private join(device: DeviceId): void {
    if (this.leaving || this.players.length >= this.joinCards.length || this.playerFor(device)) return;
    const panel = new SetupPlayerPanel(this, this.players.length, device, {
      choose: (profile) => this.choose(panel, profile),
      change: () => { panel.setProfile(undefined); this.refresh(); },
      leave: () => { this.players = this.players.filter(player => player !== panel); panel.destroy(); this.refresh(); },
    });
    this.players.push(panel);
    this.refresh();
  }

  private playerFor(device: DeviceId): SetupPlayerPanel | undefined {
    return this.players.find(player => sameDevice(player.device, device));
  }

  private choose(panel: SetupPlayerPanel, profile: PlayerProfile): void {
    if (this.leaving || this.players.some(other => other !== panel && other.profile?.id === profile.id)) return;
    const current = listProfiles().find(candidate => candidate.id === profile.id);
    if (!current) { this.refresh(); return; }
    panel.setProfile(current);
    this.refresh();
    familySync.chooseProfile(current.id);
  }

  private refresh(): void {
    if (this.leaving) return;
    const profiles = listProfiles();
    const picked = new Set<string>();
    this.players.forEach(player => {
      if (!player.profile) return;
      const id = resolveProfileId(player.profile.id);
      const profile = profiles.find(candidate => candidate.id === id);
      const current = profile && !picked.has(profile.id) ? profile : undefined;
      player.setProfile(current);
      if (current) picked.add(current.id);
    });
    const solo = this.mobile || !this.players.length;
    const x = (slot: number) => CENTER + (solo ? 0 : slot === 0 ? -SIDE_OFFSET : SIDE_OFFSET);
    this.players.forEach((player, slot) => {
      player.setSlot(slot);
      player.setX(x(slot));
      const taken = new Set(picked);
      if (player.profile) taken.delete(player.profile.id);
      player.setProfiles(profiles, taken);
    });
    this.joinCards.forEach(({ card, tap }, slot) => {
      const visible = !this.players[slot] && (!solo || slot === 0);
      card.setX(x(slot)).setVisible(visible);
      tap.setX(x(slot));
      tap.input!.enabled = visible && !this.playerFor({ kind: 'touch' });
    });
    const leader = this.players[0]?.device;
    const ready = !!leader && this.players.every(player => player.profile);
    const label = leader?.kind === 'touch' ? 'PLAY' : `Press ${goButtonLabel(leader, deviceFamily(leader))} to play`;
    this.play.setLabel(label);
    this.play.setVisible(ready).setEnabled(ready);
  }

  private begin(): void {
    if (this.leaving || !this.players.length) return;
    this.refresh();
    const players: StuntSelection[] = [];
    for (const { device, profile } of this.players) {
      if (!profile) return;
      players.push({ device, profile });
    }
    this.start({ players });
  }

  private start(data: StuntSceneData): void {
    this.leaving = true;
    this.scene.start('Stunt', data);
  }

  private leave(): void {
    if (this.leaving) return;
    this.leaving = true;
    goToHub();
  }

  override update(): void {
    const events = this.devices.poll();
    if (this.leaving) return;
    // The second card names the button of the pad that can still join.
    const free = this.devices.pads().find(index => !this.playerFor({ kind: 'pad', index }));
    this.joinPrompt?.setFamily(free === undefined ? 'other' : deviceFamily({ kind: 'pad', index: free }));
    // Tap events on the letter grid report Done during the next update.
    this.players.forEach(player => player.updateName());
    for (const event of events) {
      if (event.type === 'admin') continue;
      const player = this.playerFor(event.device);
      if (event.type === 'text') {
        // Physical letter keys are shared. When both layouts are editing, each uses its own letter grid.
        const editors = this.players.filter(candidate => candidate.acceptsTyping);
        if (editors.length === 1) editors[0].typeText(event.text);
        continue;
      }
      if (player) {
        if (player.action(event.action) === 'start' && player === this.players[0]) this.begin();
      } else if (event.action === 'back') {
        if (!this.players.length) this.leave();
      } else if (!this.players.length || event.action === 'confirm' || event.action === 'menu') {
        this.join(event.device);
      }
      if (this.leaving) return;
    }
  }
}
