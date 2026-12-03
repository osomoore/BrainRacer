import Phaser from 'phaser';
import type { DeviceAction, DeviceId } from '../../../shared/input/deviceInput';
import { createProfile, listProfiles, PROFILE_NAME, type PlayerProfile } from '../../../shared/profiles';
import { LetterPicker } from '../../../shared/ui/menu/LetterPicker';
import { bigText, drawJoinPanelFrame, FONT_HEAD, MENU } from '../../../shared/ui/menu/style';
import { FocusGroup } from '../../workshop/ui/FocusGroup';
import { ProfileMenuButton } from '../../workshop/ui/ProfileMenuButton';
import { checkName, NAME_MESSAGES } from '../../workshop/ui/profileName';
import { playerMenuColor } from '../../workshop/ui/profileMenu';
import { actionBadge } from '../hud/badges';

const PER_PAGE = 6;
const NO_INPUT = { navX: 0, navY: 0, confirm: false, back: false };

interface PanelCallbacks {
  choose(profile: PlayerProfile): void;
  change(): void;
  leave(): void;
}

/** One player's profile chooser and name entry. Both panels stay active on the title screen. */
export class SetupPlayerPanel extends Phaser.GameObjects.Container {
  private readonly frame: Phaser.GameObjects.Graphics;
  private readonly heading: Phaser.GameObjects.Text;
  private readonly content: Phaser.GameObjects.Container;
  private readonly group: FocusGroup<ProfileMenuButton>;
  private color: number;
  private available: readonly PlayerProfile[] = [];
  private taken = new Set<string>();
  private page = 0;
  private buttons = new Map<string | null, ProfileMenuButton>();
  private picker?: LetterPicker;
  private message?: Phaser.GameObjects.Text;
  private typing = false;
  profile?: PlayerProfile;

  constructor(scene: Phaser.Scene, slot: number, readonly device: DeviceId, private readonly callbacks: PanelCallbacks) {
    super(scene);
    this.color = playerMenuColor(slot);
    this.frame = scene.add.graphics().setY(570);
    this.heading = bigText(scene, 0, 255, '', 56, MENU.white, { font: FONT_HEAD });
    const name = device.kind === 'pad' ? `Controller ${device.index + 1}`
      : device.kind === 'kb' ? `Keyboard ${device.layout}` : 'Touch';
    const deviceText = bigText(scene, 0, 322, name, 40, MENU.dim);
    this.content = scene.add.container();
    this.add([this.frame, this.heading, deviceText, this.content]);
    this.group = new FocusGroup({ touch: device.kind === 'touch' });
    this.setSlot(slot);
    scene.add.existing(this);
  }

  get acceptsTyping(): boolean { return this.device.kind === 'kb' && !!this.picker; }

  setSlot(slot: number): void {
    const color = playerMenuColor(slot);
    this.heading.setText(`PLAYER ${slot + 1}`).setColor(`#${color.toString(16)}`);
    if (color === this.color) return;
    this.color = color;
    if (this.picker) {
      this.picker.setColor(color);
      this.drawFrame();
    } else {
      this.draw();
    }
  }

  setProfiles(profiles: readonly PlayerProfile[], taken: Set<string>): void {
    const changed = profiles.length !== this.available.length || profiles.some((profile, i) =>
      profile.id !== this.available[i]?.id || profile.name !== this.available[i]?.name);
    const locksChanged = taken.size !== this.taken.size || [...taken].some(id => !this.taken.has(id));
    this.available = profiles;
    this.taken = taken;
    if (!this.picker && (changed || locksChanged || !this.content.length)) this.draw();
  }

  setProfile(profile: PlayerProfile | undefined): void {
    if (this.profile?.id === profile?.id && this.profile?.name === profile?.name) return;
    this.profile = profile;
    this.draw();
  }

  private drawFrame(): void {
    this.frame.clear();
    drawJoinPanelFrame(this.frame, 790, 744, this.color, true, !!this.profile);
  }

  private clear(): void {
    this.group.set([]);
    this.content.removeAll(true);
    this.buttons.clear();
    this.picker = undefined;
    this.message = undefined;
    this.typing = false;
  }

  private draw(): void {
    const current = [...this.buttons].find(([, button]) => button === this.group.focused)?.[0];
    this.clear();
    this.drawFrame();
    this.button(280, 254, 142, 'Leave', this.callbacks.leave);
    if (this.profile) {
      this.label(498, this.profile.name, 66);
      this.label(615, 'READY!', 78);
      const back = actionBadge(this.device, 'back');
      this.button(0, 780, 350, back ? `Change (${back})` : 'Change', this.callbacks.change);
      return;
    }

    this.label(401, 'WHO IS PLAYING?', 52);
    const items = [...this.available, null];
    const pages = Math.ceil(items.length / PER_PAGE);
    this.page = Math.min(this.page, pages - 1);
    const visible = items.slice(this.page * PER_PAGE, (this.page + 1) * PER_PAGE);
    const buttons = visible.map((profile, i) => {
      const x = i === visible.length - 1 && i % 2 === 0 ? 0 : i % 2 === 0 ? -178 : 178;
      const button = this.button(x, 502 + Math.floor(i / 2) * 116, 270, profile?.name ?? '+ New',
        () => profile ? this.callbacks.choose(profile) : this.openName());
      if (profile && this.taken.has(profile.id)) button.setEnabled(false);
      this.buttons.set(profile?.id ?? null, button);
      return button;
    });
    if (pages > 1) {
      this.label(852, `${this.page + 1} / ${pages}`, 44);
      buttons.push(
        this.button(-222, 852, 130, '<', () => this.changePage(-1)).setEnabled(this.page > 0),
        this.button(222, 852, 130, '>', () => this.changePage(1)).setEnabled(this.page < pages - 1),
      );
    }
    this.group.set(buttons);
    const focused = current === undefined ? undefined : this.buttons.get(current);
    if (focused?.isEnabled) this.group.focus(focused);
    else this.group.focusFirst();
  }

  private changePage(delta: number): void {
    this.page += delta;
    this.draw();
  }

  private button(x: number, y: number, width: number, label: string, activate: () => void): ProfileMenuButton {
    const button = new ProfileMenuButton(this.scene, x, y, width, 88, label, this.color, 46, activate);
    this.content.add(button);
    return button;
  }

  private label(y: number, text: string, size: number): Phaser.GameObjects.Text {
    const label = bigText(this.scene, 0, y, text, size, MENU.yellow, { font: FONT_HEAD });
    this.content.add(label);
    return label;
  }

  private openName(): void {
    this.clear();
    this.label(368, "WHAT'S YOUR NAME?", 48);
    this.picker = new LetterPicker(this.scene, 0, 405, {
      maxLen: PROFILE_NAME.maxLen, color: this.color, keyboardTyping: false,
    }).setScale(0.62);
    this.content.add(this.picker);
    this.button(280, 254, 142, 'Back', () => this.draw());
    this.message = this.label(916, '', 40);
  }

  typeText(text: string): void {
    if (!this.picker || text === '\n') return;
    this.typing = true;
    this.message?.setText('');
    this.picker.typeText(text);
  }

  action(action: DeviceAction): 'start' | undefined {
    if (this.picker) {
      if (this.typing && this.device.kind === 'kb' &&
        (this.device.layout === 2 ? action === 'confirm' : action === 'menu')) {
        this.saveName();
        return;
      }
      if (action !== 'back') this.typing = false;
      this.message?.setText('');
      this.updateName({
        navX: Number(action === 'right') - Number(action === 'left'),
        navY: Number(action === 'down') - Number(action === 'up'),
        confirm: action === 'confirm', back: action === 'back',
      });
      return;
    }
    if (action === 'back') {
      if (this.profile) this.callbacks.change();
      else this.callbacks.leave();
      return;
    }
    if (this.profile) return action === 'confirm' || action === 'menu' ? 'start' : undefined;
    if (action !== 'leftFace') this.group.handle(action);
  }

  updateName(input = NO_INPUT): void {
    const result = this.picker?.handle(input);
    if (result === 'done') this.saveName();
    if (result === 'cancel') this.draw();
  }

  private saveName(): void {
    if (!this.picker) return;
    const checked = checkName(this.picker.value, listProfiles().map(profile => profile.name));
    const profile = checked.ok ? createProfile(checked.name) : null;
    if (profile) this.callbacks.choose(profile);
    else this.message?.setText(NAME_MESSAGES[checked.ok ? 'empty' : checked.reason]);
  }

  override destroy(fromScene?: boolean): void {
    this.group.destroy();
    super.destroy(fromScene);
  }
}
