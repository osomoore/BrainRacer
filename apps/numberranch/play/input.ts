/**
 * Continuous (analog) movement input for riding: left stick on a pad, WASD/arrows on a keyboard,
 * a touch joystick on mobile. This is deliberately separate from `shared/input/deviceInput.ts`
 * (edge-triggered menu actions) — riding needs a per-frame turn/throttle command, not discrete events.
 * Reuses `applyDeadzone` and the `PadMap` axis abstraction from src/input/, per the design doc.
 */
import Phaser from 'phaser';
import { applyDeadzone } from '../../../src/input/mapping';
import { resolvePadMap } from '../../../shared/input/padMaps';
import type { DeviceId } from '../../../shared/input/deviceInput';
import type { RideCommand } from '../logic/rider';
import type { RanchCommand } from '../logic/ranch';
import type { Vec2 } from '../logic/types';
import { NUMBERRANCH, TARGET, TOUCH_STICK } from '../config';

const STILL: RideCommand = { turn: 0, throttle: 0 };

const KB_KEYS = {
  1: { left: 'A', right: 'D', up: 'W', down: 'S', lasso: 'SPACE', release: 'Q', cycle: 'TAB' },
  2: { left: 'LEFT', right: 'RIGHT', up: 'UP', down: 'DOWN', lasso: 'ENTER', release: 'BACKSPACE', cycle: 'NINE' },
} as const;
const CENTER: Vec2 = { x: 0, y: 0 };
const IDLE: RanchCommand = {
  move: STILL, stick: CENTER, lasso: false, release: false, cycle: false,
};

/** A simple on-screen joystick: drag from the base to steer; released snaps back to center. */
export class TouchStick {
  private pointerId: number | null = null;
  private dx = 0;
  private dy = 0;
  private readonly zone: Phaser.GameObjects.Zone;
  private readonly base: Phaser.GameObjects.Arc;
  private readonly cap: Phaser.GameObjects.Arc;

  constructor(scene: Phaser.Scene, showOnScreen: (objects: Phaser.GameObjects.GameObject[]) => void) {
    const { baseX, baseY, baseRadius, capRadius } = TOUCH_STICK;
    this.base = scene.add.circle(baseX, baseY, baseRadius, 0xffffff, 0.18).setDepth(900);
    this.cap = scene.add.circle(baseX, baseY, capRadius, 0xffffff, 0.4).setDepth(901);
    this.zone = scene.add.zone(baseX, baseY, baseRadius * 2.4, baseRadius * 2.4).setScrollFactor(0).setDepth(899).setInteractive();
    this.zone.on('pointerdown', (p: Phaser.Input.Pointer) => this.start(p));
    this.zone.on('pointermove', (p: Phaser.Input.Pointer) => this.move(p));
    this.zone.on('pointerup', (p: Phaser.Input.Pointer) => this.end(p));
    this.zone.on('pointerupoutside', (p: Phaser.Input.Pointer) => this.end(p));
    showOnScreen([this.zone, this.base, this.cap]);
  }

  private start(p: Phaser.Input.Pointer): void {
    if (this.pointerId !== null) return;
    this.pointerId = p.id;
    this.move(p);
  }

  private move(p: Phaser.Input.Pointer): void {
    if (p.id !== this.pointerId) return;
    const { baseX, baseY, baseRadius } = TOUCH_STICK;
    const dx = p.x - baseX, dy = p.y - baseY;
    const mag = Math.hypot(dx, dy);
    const clamped = Math.min(mag, baseRadius);
    const nx = mag > 0 ? dx / mag : 0, ny = mag > 0 ? dy / mag : 0;
    this.cap.setPosition(baseX + nx * clamped, baseY + ny * clamped);
    this.dx = mag > 0 ? (nx * clamped) / baseRadius : 0;
    this.dy = mag > 0 ? (ny * clamped) / baseRadius : 0;
  }

  private end(p: Phaser.Input.Pointer): void {
    if (p.id !== this.pointerId) return;
    this.pointerId = null;
    this.dx = 0;
    this.dy = 0;
    this.cap.setPosition(TOUCH_STICK.baseX, TOUCH_STICK.baseY);
  }

  read(): RideCommand {
    const [x, y] = applyDeadzone(this.dx, this.dy, TOUCH_STICK.deadzone);
    // Screen-up on the pad means "drive forward", so throttle is the negated Y.
    return { turn: x, throttle: -y };
  }

  destroy(): void {
    this.zone.destroy();
    this.base.destroy();
    this.cap.destroy();
  }
}

/** Reads one player's analog move direction every frame (keyboard layout, pad index, or touch stick). */
export class RideInput {
  private keys?: Record<keyof typeof KB_KEYS[1], Phaser.Input.Keyboard.Key>;
  private touch?: TouchStick;
  private touchObjects: Phaser.GameObjects.GameObject[] = [];
  private touchTap?: Vec2;
  private queuedLasso = false;
  private queuedRelease = false;

  constructor(private readonly scene: Phaser.Scene, private readonly device: DeviceId,
    showOnScreen: (objects: Phaser.GameObjects.GameObject[]) => void) {
    if (device.kind === 'kb' && scene.input.keyboard) {
      const codes = KB_KEYS[device.layout];
      this.keys = scene.input.keyboard.addKeys(codes) as typeof this.keys;
    } else if (device.kind === 'touch') {
      this.touch = new TouchStick(scene, showOnScreen);
      if (scene.input.manager.pointers.length < 3) scene.input.addPointer(2);
      this.touchButton('Lasso', NUMBERRANCH.height - 188, () => { this.queuedLasso = true; });
      this.touchButton('Release', NUMBERRANCH.height - 78, () => { this.queuedRelease = true; });
      showOnScreen(this.touchObjects);
      scene.input.on('pointerdown', this.onTap);
    }
  }

  private readonly onTap = (pointer: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]): void => {
    if (!over.length) this.touchTap = { x: pointer.x, y: pointer.y };
  };

  private touchButton(label: string, y: number, action: () => void): void {
    const x = NUMBERRANCH.width - 160;
    const button = this.scene.add.rectangle(x, y, 254, 90, 0x15344d, 0.9).setDepth(901)
      .setStrokeStyle(4, 0xffedb9).setInteractive();
    button.on('pointerdown', action);
    const text = this.scene.add.text(x, y, label, {
      color: '#fff8df', fontFamily: 'Arial, sans-serif', fontStyle: 'bold', fontSize: NUMBERRANCH.minTextPx,
    }).setOrigin(0.5).setDepth(902);
    this.touchObjects.push(button, text);
  }

  read(toWorld: (screen: Vec2) => Vec2): RanchCommand {
    if (this.keys) {
      return {
        ...IDLE,
        move: {
          turn: Number(this.keys.right.isDown) - Number(this.keys.left.isDown),
          throttle: Number(this.keys.up.isDown) - Number(this.keys.down.isDown),
        },
        lasso: this.keys.lasso.isDown, release: this.keys.release.isDown, cycle: this.keys.cycle.isDown,
      };
    }
    if (this.touch) {
      const command = { ...IDLE, move: this.touch.read(), lasso: this.queuedLasso, release: this.queuedRelease,
        tap: this.touchTap && toWorld(this.touchTap) };
      this.queuedLasso = this.queuedRelease = false;
      this.touchTap = undefined;
      return command;
    }
    if (this.device.kind === 'pad') {
      let pad: Gamepad | null = null;
      try { pad = navigator.getGamepads?.()[this.device.index] ?? null; } catch { pad = null; }
      if (!pad) return IDLE;
      const map = resolvePadMap(pad.id, pad.mapping);
      const [x, y] = applyDeadzone(pad.axes[map.axisX] ?? 0, pad.axes[map.axisY] ?? 0);
      const [aimX, aimY] = applyDeadzone(pad.axes[TARGET.rightStickX] ?? 0, pad.axes[TARGET.rightStickY] ?? 0);
      return {
        move: { turn: x, throttle: -y }, stick: { x: aimX, y: aimY },
        lasso: !!pad.buttons[map.a]?.pressed, release: !!pad.buttons[map.x]?.pressed, cycle: false,
      };
    }
    return IDLE;
  }

  destroy(): void {
    this.scene.input.off('pointerdown', this.onTap);
    this.touchObjects.forEach((object) => object.destroy());
    this.touch?.destroy();
  }
}
