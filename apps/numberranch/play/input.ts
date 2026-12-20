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
import { TOUCH_STICK } from '../config';

const STILL: RideCommand = { turn: 0, throttle: 0 };

const KB_KEYS: Readonly<Record<1 | 2, { left: string; right: string; up: string; down: string }>> = {
  1: { left: 'A', right: 'D', up: 'W', down: 'S' },
  2: { left: 'LEFT', right: 'RIGHT', up: 'UP', down: 'DOWN' },
};

/** A simple on-screen joystick: drag from the base to steer; released snaps back to center. */
export class TouchStick {
  private pointerId: number | null = null;
  private dx = 0;
  private dy = 0;
  private readonly zone: Phaser.GameObjects.Zone;
  private readonly base: Phaser.GameObjects.Graphics;
  private readonly cap: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene) {
    const { baseX, baseY, baseRadius, capRadius } = TOUCH_STICK;
    this.base = scene.add.graphics({ x: baseX, y: baseY }).setScrollFactor(0).setDepth(900);
    this.base.fillStyle(0xffffff, 0.18).fillCircle(0, 0, baseRadius);
    this.cap = scene.add.graphics({ x: baseX, y: baseY }).setScrollFactor(0).setDepth(901);
    this.cap.fillStyle(0xffffff, 0.4).fillCircle(0, 0, capRadius);
    this.zone = scene.add.zone(baseX, baseY, baseRadius * 2.4, baseRadius * 2.4).setScrollFactor(0).setDepth(899).setInteractive();
    this.zone.on('pointerdown', (p: Phaser.Input.Pointer) => this.start(p));
    this.zone.on('pointermove', (p: Phaser.Input.Pointer) => this.move(p));
    this.zone.on('pointerup', (p: Phaser.Input.Pointer) => this.end(p));
    this.zone.on('pointerupoutside', (p: Phaser.Input.Pointer) => this.end(p));
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.destroy());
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
  private keys?: Record<'left' | 'right' | 'up' | 'down', Phaser.Input.Keyboard.Key>;
  private touch?: TouchStick;

  constructor(scene: Phaser.Scene, private readonly device: DeviceId) {
    if (device.kind === 'kb' && scene.input.keyboard) {
      const codes = KB_KEYS[device.layout];
      this.keys = {
        left: scene.input.keyboard.addKey(codes.left),
        right: scene.input.keyboard.addKey(codes.right),
        up: scene.input.keyboard.addKey(codes.up),
        down: scene.input.keyboard.addKey(codes.down),
      };
    } else if (device.kind === 'touch') {
      this.touch = new TouchStick(scene);
    }
  }

  read(): RideCommand {
    if (this.keys) {
      // Not normalized: holding W+D must give full throttle AND a full turn, unlike a direction vector.
      return {
        turn: Number(this.keys.right.isDown) - Number(this.keys.left.isDown),
        throttle: Number(this.keys.up.isDown) - Number(this.keys.down.isDown),
      };
    }
    if (this.touch) return this.touch.read();
    if (this.device.kind === 'pad') {
      let pad: Gamepad | null = null;
      try { pad = navigator.getGamepads?.()[this.device.index] ?? null; } catch { pad = null; }
      if (!pad) return STILL;
      const map = resolvePadMap(pad.id, pad.mapping);
      const [x, y] = applyDeadzone(pad.axes[map.axisX] ?? 0, pad.axes[map.axisY] ?? 0);
      // Stick up reads negative on a gamepad, so forward throttle is the negated Y.
      return { turn: x, throttle: -y };
    }
    return STILL;
  }

  destroy(): void { this.touch?.destroy(); }
}
