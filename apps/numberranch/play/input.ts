/** Native browser input for the Three.js pasture. Menus have their own edge-triggered adapter. */
import { applyDeadzone } from '../../../src/input/mapping';
import { resolvePadMap } from '../../../shared/input/padMaps';
import type { DeviceId } from '../../../shared/input/deviceInput';
import { TARGET } from '../config';
import type { RanchCommand } from '../logic/ranch';

const IDLE: RanchCommand = {
  move: { turn: 0, throttle: 0 }, stick: { x: 0, y: 0 }, lasso: false, release: false, cycle: false,
};

function boundedDirection(x: number, y: number): { x: number; y: number } {
  const length = Math.hypot(x, y);
  return length > 1 ? { x: x / length, y: y / length } : { x, y };
}

const KEY_CODES = {
  1: { left: 'KeyA', right: 'KeyD', up: 'KeyW', down: 'KeyS', lasso: 'Space', release: 'KeyQ', cycle: 'Tab' },
  2: { left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown', lasso: 'Enter', release: 'Backspace', cycle: 'Digit9' },
} as const;

const isNativeControl = (target: EventTarget | null): boolean => typeof Element !== 'undefined'
  && target instanceof Element && !target.closest('.nr-town-panel button')
  && !!target.closest('input, button, select, textarea, summary, details, [contenteditable="true"]');

/** Reads a player's held movement, aim, lasso and release controls once per frame. */
export class RideInput {
  private readonly held = new Set<string>();
  private readonly armed = new Map<number, { lasso: boolean; release: boolean }>();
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
      return {
        ...IDLE,
        move: { turn: 0, throttle: 0 },
        direction: boundedDirection(Number(this.held.has(k.right)) - Number(this.held.has(k.left)),
          Number(this.held.has(k.down)) - Number(this.held.has(k.up))),
        lasso: this.held.has(k.lasso), release: this.held.has(k.release), cycle: this.held.has(k.cycle),
      };
    }
    if (this.device.kind !== 'pad') return IDLE;
    let pad: Gamepad | null = null;
    try { pad = this.target.navigator.getGamepads?.()[this.device.index] ?? null; } catch { /* pad API can be unavailable */ }
    if (!pad?.connected) { this.armed.delete(this.device.index); return IDLE; }
    const map = resolvePadMap(pad.id, pad.mapping);
    const [x, y] = applyDeadzone(pad.axes[map.axisX] ?? 0, pad.axes[map.axisY] ?? 0);
    const [aimX, aimY] = applyDeadzone(pad.axes[TARGET.rightStickX] ?? 0, pad.axes[TARGET.rightStickY] ?? 0);
    const lassoDown = !!pad.buttons[map.a]?.pressed;
    const releaseDown = !!pad.buttons[map.x]?.pressed;
    let armed = this.armed.get(this.device.index);
    if (!armed) {
      // Ignore buttons already held when a pad is first seen; each control arms on its first release.
      armed = { lasso: !lassoDown, release: !releaseDown };
      this.armed.set(this.device.index, armed);
    } else {
      if (!lassoDown) armed.lasso = true;
      if (!releaseDown) armed.release = true;
    }
    return {
      move: { turn: 0, throttle: 0 }, direction: boundedDirection(x, y), stick: { x: aimX, y: aimY },
      lasso: lassoDown && armed.lasso, release: releaseDown && armed.release, cycle: false,
    };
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
