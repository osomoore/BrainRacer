/** Native browser input for the Three.js pasture. Menus have their own edge-triggered adapter. */
import { applyDeadzone } from '../../../src/input/mapping';
import { resolvePadMap } from '../../../shared/input/padMaps';
import type { DeviceId } from '../../../shared/input/deviceInput';
import type { RanchCommand } from '../logic/ranch';

const IDLE: RanchCommand = {
  move: { turn: 0, throttle: 0 }, lasso: false, release: false,
};

function boundedDirection(x: number, y: number): { x: number; y: number } {
  const length = Math.hypot(x, y);
  return length > 1 ? { x: x / length, y: y / length } : { x, y };
}

const KEY_CODES = {
  1: { left: 'KeyA', right: 'KeyD', up: 'KeyW', down: 'KeyS', lasso: 'Space', release: 'KeyB', gallop: 'ShiftLeft' },
  2: { left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown', lasso: 'Enter', release: 'Backspace', gallop: 'ShiftRight' },
} as const;
const LEFT_STICK_BUTTON = 10;
const DROP_HOLD_MS = 700;

const isNativeControl = (target: EventTarget | null): boolean => typeof Element !== 'undefined'
  && target instanceof Element && !target.closest('.nr-town-panel button')
  && !!target.closest('input, button, select, textarea, summary, details, [contenteditable="true"]');

/** Reads a player's held movement, aim, lasso and release controls once per frame. */
export class RideInput {
  private readonly held = new Set<string>();
  private readonly armed = new Map<number, { lasso: boolean; release: boolean; gallop: boolean }>();
  private releaseStartedAt: number | null = null;
  private dropSent = false;
  private readonly onDown = (event: KeyboardEvent): void => {
    if (isNativeControl(event.target) || event.ctrlKey || event.metaKey || event.altKey) return;
    const keys = KEY_CODES[this.layout];
    if (!Object.values(keys).includes(event.code as never)) return;
    event.preventDefault();
    if (!event.repeat) this.held.add(event.code);
  };
  private readonly onUp = (event: KeyboardEvent): void => { this.held.delete(event.code); };
  private readonly onBlur = (): void => { this.held.clear(); this.armed.clear(); };
  private readonly layout: 1 | 2;

  constructor(private readonly device: DeviceId, private readonly target: Window = window) {
    this.layout = device.kind === 'kb' ? device.layout : 1;
    if (device.kind === 'kb') {
      target.addEventListener('keydown', this.onDown);
      target.addEventListener('keyup', this.onUp);
      target.addEventListener('blur', this.onBlur);
    }
  }

  read(): RanchCommand {
    if (this.device.kind === 'kb') {
      const k = KEY_CODES[this.device.layout];
      const release = this.held.has(k.release);
      const drop = this.readDrop(release);
      return {
        ...IDLE,
        move: { turn: 0, throttle: 0 },
        direction: boundedDirection(Number(this.held.has(k.right)) - Number(this.held.has(k.left)),
          Number(this.held.has(k.down)) - Number(this.held.has(k.up))),
        lasso: this.held.has(k.lasso), gallop: this.held.has(k.gallop), release, drop, releaseProgress: this.releaseProgress(release),
      };
    }
    if (this.device.kind !== 'pad') return IDLE;
    let pad: Gamepad | null = null;
    try { pad = this.target.navigator.getGamepads?.()[this.device.index] ?? null; } catch { /* pad API can be unavailable */ }
    if (!pad?.connected) { this.armed.delete(this.device.index); return IDLE; }
    const map = resolvePadMap(pad.id, pad.mapping);
    const [x, y] = applyDeadzone(pad.axes[map.axisX] ?? 0, pad.axes[map.axisY] ?? 0);
    const lassoDown = !!pad.buttons[map.a]?.pressed;
    const releaseDown = !!pad.buttons[map.b]?.pressed;
    const gallopDown = !!pad.buttons[LEFT_STICK_BUTTON]?.pressed;
    let armed = this.armed.get(this.device.index);
    if (!armed) {
      // Ignore buttons already held when a pad is first seen; each control arms on its first release.
      armed = { lasso: !lassoDown, release: !releaseDown, gallop: !gallopDown };
      this.armed.set(this.device.index, armed);
    } else {
      if (!lassoDown) armed.lasso = true;
      if (!releaseDown) armed.release = true;
      if (!gallopDown) armed.gallop = true;
    }
    // The right stick is free (decision 21): throwing is aimed by the rider's heading, not a flick.
    const release = releaseDown && armed.release;
    const drop = this.readDrop(release);
    return {
      move: { turn: 0, throttle: 0 }, direction: boundedDirection(x, y),
      lasso: lassoDown && armed.lasso, gallop: gallopDown && armed.gallop, release, drop, releaseProgress: this.releaseProgress(release),
    };
  }

  private readDrop(held: boolean): boolean {
    if (!held) { this.releaseStartedAt = null; this.dropSent = false; return false; }
    const now = this.target.performance?.now?.() ?? Date.now();
    this.releaseStartedAt ??= now;
    if (this.dropSent || now - this.releaseStartedAt < DROP_HOLD_MS) return false;
    this.dropSent = true;
    return true;
  }

  private releaseProgress(held: boolean): number {
    if (!held || this.releaseStartedAt === null) return 0;
    const now = this.target.performance?.now?.() ?? Date.now();
    return Math.min(1, Math.max(0, (now - this.releaseStartedAt) / DROP_HOLD_MS));
  }

  destroy(): void {
    if (this.device.kind === 'kb') {
      this.target.removeEventListener('keydown', this.onDown);
      this.target.removeEventListener('keyup', this.onUp);
      this.target.removeEventListener('blur', this.onBlur);
    }
    this.held.clear();
    this.armed.clear();
  }
}
