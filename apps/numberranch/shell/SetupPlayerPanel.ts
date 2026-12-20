/**
 * One joined player's setup: pick a profile, then an operation and a difficulty, then lock in ready.
 * Simplified sibling of apps/stunt/shell/SetupPlayerPanel.ts (no typing/letter-picker UI yet — a
 * new profile gets an auto name; renaming stays a grown-up Settings job for later).
 */
import Phaser from 'phaser';
import type { DeviceAction, DeviceId } from '../../../shared/input/deviceInput';
import { createProfile, listProfiles, type PlayerProfile } from '../../../shared/profiles';
import { bigText, FONT_HEAD } from '../../../shared/ui/menu/style';
import { DIFFICULTIES, DIFFICULTY_LABEL, OP_LABEL, OPS, type RideDifficulty } from '../config';
import { loadPlayerSetup, savePlayerSetup } from '../logic/save';
import { nextAutoRiderName } from './autoRiderName';
import type { Op } from '../logic/types';

type Row = 0 | 1 | 2 | 3; // profile, operation, difficulty, ready

const PANEL_W = 700, PANEL_H = 640;
const SLOT_COLORS: readonly number[] = [0xffd43b, 0x4dabf7];

export class SetupPlayerPanel extends Phaser.GameObjects.Container {
  private readonly frame: Phaser.GameObjects.Graphics;
  private readonly heading: Phaser.GameObjects.Text;
  private readonly rows: Phaser.GameObjects.Text[] = [];
  private color: number;
  private available: readonly PlayerProfile[] = [];
  private row: Row = 0;
  private locked = false;
  profile?: PlayerProfile;
  op: Op = 'add';
  difficulty: RideDifficulty = 'easy';

  constructor(scene: Phaser.Scene, slot: number, readonly device: DeviceId, private readonly onLeave: () => void) {
    super(scene);
    this.color = SLOT_COLORS[slot] ?? SLOT_COLORS[0];
    this.frame = scene.add.graphics();
    this.heading = bigText(scene, 0, -PANEL_H / 2 + 50, `PLAYER ${slot + 1}`, 56, '#ffffff', { font: FONT_HEAD });
    for (let i = 0; i < 4; i++) this.rows.push(bigText(scene, 0, this.rowY(i), '', 44));
    this.add([this.frame, this.heading, ...this.rows]);
    scene.add.existing(this);
    this.redraw();
  }

  private rowY(i: number): number { return -140 + i * 130; }

  setProfiles(profiles: readonly PlayerProfile[]): void { this.available = profiles; this.redraw(); }

  setSlot(slot: number): void {
    this.color = SLOT_COLORS[slot] ?? SLOT_COLORS[0];
    this.heading.setText(`PLAYER ${slot + 1}`);
    this.redraw();
  }

  get isLocked(): boolean { return this.locked; }
  get isReady(): boolean { return !!this.profile; }

  /** Locks the panel in as ready without going through the row-by-row UI (e.g. the touch quick-join). */
  lock(): void {
    if (!this.profile) return;
    savePlayerSetup(this.profile.id, { op: this.op, difficulty: this.difficulty });
    this.locked = true;
    this.redraw();
  }

  handle(action: DeviceAction): void {
    if (this.locked) {
      if (action === 'back') this.locked = false;
      this.redraw();
      return;
    }
    if (action === 'up') this.row = ((this.row + 3) % 4) as Row;
    else if (action === 'down') this.row = ((this.row + 1) % 4) as Row;
    else if (action === 'left') this.adjust(-1);
    else if (action === 'right') this.adjust(1);
    else if (action === 'confirm' || action === 'menu') this.confirmRow();
    else if (action === 'back') this.onLeave();
    this.redraw();
  }

  private confirmRow(): void {
    if (this.row === 0) { this.cycleProfile(1); return; }
    if (this.row === 3 && this.profile) {
      savePlayerSetup(this.profile.id, { op: this.op, difficulty: this.difficulty });
      this.locked = true;
    }
  }

  private adjust(dir: 1 | -1): void {
    if (this.row === 0) this.cycleProfile(dir);
    else if (this.row === 1) this.op = OPS[(OPS.indexOf(this.op) + dir + OPS.length) % OPS.length];
    else if (this.row === 2) this.difficulty = DIFFICULTIES[(DIFFICULTIES.indexOf(this.difficulty) + dir + DIFFICULTIES.length) % DIFFICULTIES.length];
  }

  /** Cycles through existing profiles, then "+ New" (creates one with an auto name). */
  private cycleProfile(dir: 1 | -1): void {
    const choices: (PlayerProfile | null)[] = [...this.available, null];
    const curIndex = this.profile ? choices.findIndex((c) => c?.id === this.profile!.id) : choices.length - 1;
    const next = choices[(curIndex + dir + choices.length) % choices.length];
    if (next === null) {
      const created = createProfile(nextAutoRiderName(listProfiles().map((profile) => profile.name)));
      if (created) this.setProfile(created);
    } else {
      this.setProfile(next);
    }
  }

  setProfile(profile: PlayerProfile): void {
    this.profile = profile;
    const saved = loadPlayerSetup(profile.id);
    this.op = saved.op;
    this.difficulty = saved.difficulty;
  }

  private redraw(): void {
    this.frame.clear();
    const w = PANEL_W, h = PANEL_H;
    this.frame.fillStyle(this.locked ? 0x1d5a3c : 0x14213d, 0.88).fillRoundedRect(-w / 2, -h / 2, w, h, 36);
    this.frame.lineStyle(this.locked ? 10 : 6, this.color, this.locked ? 1 : 0.6).strokeRoundedRect(-w / 2, -h / 2, w, h, 36);

    const labels: [string, string][] = [
      ['Rider', this.profile?.name ?? '— pick a name —'],
      ['Practicing', OP_LABEL[this.op]],
      ['Difficulty', DIFFICULTY_LABEL[this.difficulty]],
      ['', this.locked ? 'READY!' : this.profile ? 'Press confirm when ready' : 'Pick a rider first'],
    ];
    labels.forEach(([prefix, value], i) => {
      const focused = !this.locked && this.row === i;
      const text = !prefix ? value : focused ? `${prefix}: < ${value} >` : `${prefix}: ${value}`;
      this.rows[i].setText(text).setColor(focused ? '#ffd43b' : '#ffffff');
    });
  }

  override destroy(fromScene?: boolean): void {
    super.destroy(fromScene);
  }
}
