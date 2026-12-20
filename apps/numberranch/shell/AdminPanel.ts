import Phaser from 'phaser';
import { appendGateDigit, checkGateAnswer, makeGateQuestion, type GateQuestion } from '../../../shared/adminGate';
import type { DeviceEvent } from '../../../shared/input/deviceInput';
import { MATH, NUMBERRANCH } from '../config';
import { adjustCorralEquations, clampCorralEquations, loadAdminSettings, saveAdminSettings, type AdminSettings } from '../logic/adminSettings';

const C = { ink: '#173d32', cream: '#fff2c7', green: 0x214b3c, gold: 0xecc477, edge: 0xffedb9 };

/** Adult-only corral setting panel, hosted by the title or ride scene. */
export class AdminPanel {
  private items: Phaser.GameObjects.GameObject[] = [];
  private openState = false;
  private verified = false;
  private question?: GateQuestion;
  private entered = '';
  private gateFocus = 0;
  private draft: AdminSettings = loadAdminSettings();
  private keyHandler?: (event: KeyboardEvent) => void;
  private backdrop?: Phaser.GameObjects.Rectangle;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly onClose: () => void,
    private readonly onObjects?: (objects: Phaser.GameObjects.GameObject[]) => void,
  ) {}

  get isOpen(): boolean { return this.openState; }

  resize(): void {
    const camera = this.scene.cameras.main;
    this.backdrop?.setDisplaySize(camera.width / camera.zoom, camera.height / camera.zoom);
  }

  open(): void {
    if (this.openState) return;
    this.openState = true;
    this.verified = false;
    this.entered = '';
    this.gateFocus = 0;
    this.question = makeGateQuestion(Math.random, 2, 9);
    this.keyHandler = (event) => {
      if (!this.openState || this.verified) return;
      if (/^Digit\d$/.test(event.code) || /^Numpad\d$/.test(event.code)) {
        this.entered = appendGateDigit(this.entered, Number(event.key), 3);
        this.draw();
      }
    };
    window.addEventListener('keydown', this.keyHandler);
    this.draw();
  }

  /** Routes shared device events while visible. F9 or Back closes; controller/menu navigation works. */
  handle(event: DeviceEvent): void {
    if (!this.openState) return;
    if (event.type === 'admin') { this.close(); return; }
    if (event.type === 'text') {
      if (!this.verified && /^\d$/.test(event.text)) { this.entered = appendGateDigit(this.entered, Number(event.text), 3); this.draw(); }
      return;
    }
    if (event.action === 'back' || event.action === 'menu') { this.close(); return; }
    if (!this.verified) {
      if (event.action === 'left') this.gateFocus = this.gateFocus === 10 ? 9 : Math.floor(this.gateFocus / 5) * 5 + (this.gateFocus % 5 + 4) % 5;
      if (event.action === 'right') this.gateFocus = this.gateFocus === 10 ? 5 : Math.floor(this.gateFocus / 5) * 5 + (this.gateFocus % 5 + 1) % 5;
      if (event.action === 'up') this.gateFocus = this.gateFocus === 10 ? 5 : this.gateFocus < 5 ? this.gateFocus : this.gateFocus - 5;
      if (event.action === 'down') this.gateFocus = this.gateFocus < 5 ? this.gateFocus + 5 : 10;
      if (event.action === 'left' || event.action === 'right' || event.action === 'up' || event.action === 'down') this.draw();
    } else {
      if (event.action === 'left' || event.action === 'down') this.adjust(-1);
      if (event.action === 'right' || event.action === 'up') this.adjust(1);
    }
    if (event.action === 'confirm') {
      if (!this.verified) {
        if (event.device.kind === 'pad' && this.gateFocus < 10) {
          const digit = this.gateFocus;
          this.entered = appendGateDigit(this.entered, digit, 3);
          this.draw();
        } else this.checkGate();
      }
      else this.apply();
    }
  }

  destroy(): void {
    if (this.keyHandler) window.removeEventListener('keydown', this.keyHandler);
    this.keyHandler = undefined;
    this.items.forEach((item) => item.destroy());
    this.items = [];
    this.backdrop = undefined;
    this.openState = false;
  }

  private close(): void { this.destroy(); this.onClose(); }

  private draw(): void {
    this.items.forEach((item) => item.destroy());
    this.items = [];
    const { width, height } = NUMBERRANCH;
    this.backdrop = this.box(width / 2, height / 2, width, height, 0x000000, 0.72).setInteractive()
      .on('pointerdown', (_pointer: Phaser.Input.Pointer, _x: number, _y: number, event: Phaser.Types.Input.EventData) => {
        event.stopPropagation();
      });
    this.resize();
    this.box(960, 540, 900, 650, C.green, 1).setStrokeStyle(6, C.edge);
    this.text(960, 278, this.verified ? 'GROWN-UP SETTINGS' : 'GROWN-UP CHECK', 58, C.cream);
    if (!this.verified) {
      this.text(960, 380, `What is ${this.question!.a} × ${this.question!.b}?`, 48, '#ffffff');
      this.text(960, 458, this.entered || 'Enter the answer', 42, C.cream);
      for (let d = 0; d <= 9; d++) this.button(600 + (d % 5) * 150, 550 + Math.floor(d / 5) * 100, 120, 78, String(d), () => {
        this.entered = appendGateDigit(this.entered, d, 3); this.draw();
      }, 40, this.gateFocus === d);
      this.button(850, 720, 220, 78, 'Check', () => this.checkGate(), 40, this.gateFocus === 10);
      this.button(1100, 720, 220, 78, 'Cancel', () => this.close(), 40);
    } else {
      const [min, max] = MATH.corralEquationsRange;
      this.text(960, 390, 'Equations before town', 46, '#ffffff');
      const valueText = this.text(960, 510, String(this.draft.corralEquations), 100, C.cream);
      this.button(660, 510, 110, 94, '−', () => this.adjust(-1), 58);
      this.button(1260, 510, 110, 94, '+', () => this.adjust(1), 58);
      const left = 810; const width = 300; const y = 650;
      this.box(960, y, width, 18, 0xa7bc87, 1).setStrokeStyle(2, C.edge);
      const track = this.box(960, y, width + 34, 54, 0, 0).setInteractive({ useHandCursor: true, draggable: true });
      const thumbX = () => left + (this.draft.corralEquations - min) / (max - min) * width;
      const thumb = this.box(thumbX(), y, 34, 52, C.gold, 1).setStrokeStyle(4, C.edge);
      const worldPointer = new Phaser.Math.Vector2();
      const setFromPointer = (pointer: Phaser.Input.Pointer) => {
        pointer.positionToCamera(this.scene.cameras.main, worldPointer);
        const value = (worldPointer.x - left) / width * (max - min) + min;
        this.draft = { corralEquations: clampCorralEquations(value) };
        thumb.setX(thumbX());
        valueText.setText(String(this.draft.corralEquations));
      };
      track.on('pointerdown', (pointer: Phaser.Input.Pointer, _x: number, _y: number, event: Phaser.Types.Input.EventData) => {
        event.stopPropagation();
        setFromPointer(pointer);
      });
      track.on('drag', setFromPointer);
      this.text(960, 590, `${min}     to     ${max}`, 34, C.cream);
      this.button(725, 700, 210, 78, 'Cancel', () => this.close(), 34);
      this.button(960, 700, 210, 78, 'Apply', () => this.apply(), 34);
      this.button(1195, 700, 210, 78, 'Close', () => this.close(), 34);
    }
    this.onObjects?.([...this.items]);
  }

  private checkGate(): void {
    if (this.question && checkGateAnswer(this.question, this.entered)) {
      this.verified = true;
      this.draft = loadAdminSettings();
    } else {
      this.entered = '';
      this.question = makeGateQuestion(Math.random, 2, 9);
    }
    this.draw();
  }

  private adjust(delta: number): void {
    if (!this.openState || !this.verified) return;
    this.draft = { corralEquations: adjustCorralEquations(this.draft.corralEquations, delta) };
    this.draw();
  }

  private apply(): void {
    if (!this.verified) return;
    saveAdminSettings(this.draft);
    this.close();
  }

  private box(x: number, y: number, w: number, h: number, color: number, alpha: number): Phaser.GameObjects.Rectangle {
    const obj = this.scene.add.rectangle(x, y, w, h, color, alpha).setDepth(10000);
    this.items.push(obj);
    return obj;
  }

  private text(x: number, y: number, value: string, size: number, color: string): Phaser.GameObjects.Text {
    const obj = this.scene.add.text(x, y, value, { fontFamily: 'Trebuchet MS, Arial, sans-serif', fontSize: size, fontStyle: 'bold', color, stroke: C.ink, strokeThickness: 6, align: 'center' }).setOrigin(.5).setDepth(10001);
    this.items.push(obj);
    return obj;
  }

  private button(x: number, y: number, w: number, h: number, label: string, action: () => void, size: number, focused = false): void {
    const bg = this.box(x, y, w, h, focused ? 0xffd665 : C.gold, 1).setStrokeStyle(focused ? 7 : 4, focused ? 0xffffff : C.edge).setInteractive({ useHandCursor: true });
    bg.on('pointerdown', (_pointer: Phaser.Input.Pointer, _x: number, _y: number, event: Phaser.Types.Input.EventData) => {
      event.stopPropagation();
      action();
    });
    this.text(x, y, label, size, C.ink);
  }
}
