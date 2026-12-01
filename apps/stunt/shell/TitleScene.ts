import Phaser from 'phaser';
import { goToHub } from '../../../shared/hub';
import { reduceJoin, emptyJoin, goButtonLabel, type JoinState } from '../../workshop/shell/joinLogic';
import { Button } from '../../workshop/ui/Button';
import type { DeviceId, DeviceInput } from '../../../shared/input/deviceInput';
import { bigText, FONT_HEAD, MENU } from '../../../shared/ui/menu/style';
import { getStuntMusic, preloadStuntMusic } from '../audio/music';
import { STUNT, STUNT_MUSIC } from '../config';
import { quickStartPlayers, type QuickStart } from './quickStart';

const SKY = 0x8fd3ff;
const GROUND = 0x4fbf5a;
const RAMP = 0xff8a3d;
const CARD_P1 = 0xff7a33;
const CARD_P2 = 0x3dbf6a;

/** Device join screen (same rules as Adventure World). Dev quick start skips it once. */
export class TitleScene extends Phaser.Scene {
  private join: JoinState = emptyJoin;
  private leaving = false;
  private statusText?: Phaser.GameObjects.Text;
  private cards: Phaser.GameObjects.Text[] = [];

  /** `quick`: dev-only `?play=` start; used once, then the normal title shows again. */
  constructor(private readonly devices: DeviceInput, private readonly mobile: boolean, private quick: QuickStart | null = null) { super('Title'); }

  preload(): void { preloadStuntMusic(this); }

  create(): void {
    if (this.quick) {
      const quick = this.quick;
      this.quick = null;
      this.leaving = true;
      this.scene.start('Stunt', { players: quickStartPlayers(quick), level: quick.level ?? undefined, seed: quick.seed ?? undefined });
      return;
    }
    getStuntMusic(this.game).play(STUNT_MUSIC.menu);
    this.join = emptyJoin;
    this.leaving = false;
    this.cards = [];
    const { width: w, height: h } = STUNT;
    this.paintBackground();
    bigText(this, w / 2, 150, 'MATH STUNT RACER', 104, MENU.yellow, { font: FONT_HEAD, stroke: 12 });
    if (this.mobile) {
      new Button(this, { x: w / 2 - 200, y: 580, w: 620, h: 160, label: 'Tap to play', color: 0xffc35d,
        onClick: () => this.begin([{ kind: 'touch' }]) });
    } else {
      this.cards = [this.card(w / 2 - 430, CARD_P1), this.card(w / 2 + 430, CARD_P2)];
      this.statusText = bigText(this, w / 2, 805, '', 48, MENU.white, { stroke: 8 });
      this.showJoined();
    }
    new Button(this, { x: 245, y: h - 90, w: 390, h: 82, label: 'Back to games', fontSize: 42,
      badge: this.mobile ? undefined : 'B / Q / Bksp', onClick: () => this.leave() });
  }

  /** Static sky, hills, a toy stunt ramp and a few clouds. Drawn once; nothing redraws per frame. */
  private paintBackground(): void {
    const { width: w, height: h } = STUNT;
    this.add.rectangle(w / 2, h / 2, w, h, SKY);
    this.add.ellipse(260, 170, 300, 110, 0xffffff).setAlpha(0.9);
    this.add.ellipse(1640, 250, 360, 120, 0xffffff).setAlpha(0.9);
    this.add.ellipse(300, 1000, 900, 260, GROUND).setAlpha(0.6);
    this.add.rectangle(w / 2, h - 40, w, 80, GROUND);

    const ramp = this.add.graphics();
    ramp.fillStyle(RAMP, 1).fillTriangle(1120, h - 80, 1800, h - 80, 1800, 700);
    ramp.fillStyle(0xd9662a, 1).fillRect(1690, 668, 140, 36); // launch lip
    ramp.fillStyle(0x2d3a5c, 1).fillRect(1180, h - 80, 620, 14); // ground line under the ramp
    ramp.fillStyle(0x2d3a5c, 1).fillCircle(1330, h - 80, 26).fillCircle(1620, h - 80, 26);
    ramp.fillStyle(0xffd43b, 1).fillRect(1080, 880, 36, 110); // a bonus flag post
    ramp.fillStyle(0xe63946, 1).fillTriangle(1116, 880, 1116, 920, 1160, 900);
  }

  private card(x: number, color: number): Phaser.GameObjects.Text {
    this.add.rectangle(x, 500, 660, 245, color).setStrokeStyle(8, 0xfff0b0);
    return bigText(this, x, 500, '', 48, MENU.white, { font: FONT_HEAD, stroke: 5, wrap: 570 });
  }

  private leave(): void {
    if (this.leaving) return;
    this.leaving = true;
    goToHub();
  }

  private begin(devices: readonly DeviceId[]): void {
    if (this.leaving || !devices.length) return;
    this.leaving = true;
    this.scene.start('Profiles', { devices });
  }

  update(): void {
    const events = this.devices.poll();
    if (this.mobile || this.leaving) return;
    for (const event of events) {
      if (event.type !== 'action') continue;
      const reduced = reduceJoin(this.join, event.device, event.action, 2);
      this.join = reduced.state;
      if (reduced.result === 'hub') { this.leave(); return; }
      if (reduced.result === 'start') { this.begin(this.join.slots); return; }
      if (reduced.result !== 'none') this.showJoined();
    }
  }

  private showJoined(): void {
    const [first, second] = this.join.slots;
    const deviceName = (d: DeviceId) => d.kind === 'pad' ? `Controller ${d.index + 1}` : d.kind === 'kb' ? `Keyboard ${d.layout}` : 'Touch';
    this.cards[0].setText(`Player 1\n${first ? deviceName(first) : 'Press A, Space or Enter to join'}`);
    this.cards[1].setText(`Player 2\n${second ? deviceName(second) : 'Press A, Space or Enter to join'}`);
    this.statusText?.setText(first ? `Player 1, press ${goButtonLabel(first)} to pick profiles` : '');
  }
}
