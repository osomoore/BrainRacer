/**
 * Hold-to-repeat for the up/down answer buttons. The shared device input only reports presses, so this module keeps
 * its own view of what is HELD: keyboard keys (keydown/keyup), pad d-pad/stick (polled), touch (the HUD reports
 * pointer down/up). `RepeatTimer` is pure: first step on press, a pause, then steady steps that speed up.
 */
import { KB_LAYOUT_KEYS, type DeviceId } from '../../../shared/input/deviceInput';
import { MENU_STICK_THRESHOLD } from '../../../shared/input/menuInput';
import { resolvePadMap } from '../../../shared/input/padMaps';
import { STUNT_HUD } from '../config';

export type HoldDir = 'up' | 'down';

/** Pure repeat clock: `tick(dt)` returns how many extra steps to apply now. */
export class RepeatTimer {
  private held = 0;
  private next: number = STUNT_HUD.hold.delay;

  reset(): void { this.held = 0; this.next = STUNT_HUD.hold.delay; }

  tick(dt: number): number {
    const H = STUNT_HUD.hold;
    this.held += dt;
    let n = 0;
    while (this.held >= this.next && n < 8) {
      n++;
      this.next += this.held >= H.fastAfter ? H.fast : H.every;
    }
    return n;
  }
}

/** Which direction a device is holding right now (null = none). */
export class HeldInput {
  private readonly keys = new Set<string>();
  private readonly onDown = (e: KeyboardEvent): void => { this.keys.add(e.code); };
  private readonly onUp = (e: KeyboardEvent): void => { this.keys.delete(e.code); };
  private readonly onBlur = (): void => { this.keys.clear(); };

  constructor(private readonly target: Window | null = typeof window === 'undefined' ? null : window) {
    this.target?.addEventListener('keydown', this.onDown);
    this.target?.addEventListener('keyup', this.onUp);
    this.target?.addEventListener('blur', this.onBlur);
  }

  held(device: DeviceId): HoldDir | null {
    if (device.kind === 'kb') {
      const map = KB_LAYOUT_KEYS[device.layout];
      for (const [code, action] of Object.entries(map)) {
        if ((action === 'up' || action === 'down') && this.keys.has(code)) return action;
      }
      return null;
    }
    if (device.kind === 'pad') {
      let g: Gamepad | null = null;
      try { g = navigator.getGamepads?.()[device.index] ?? null; } catch { g = null; }
      if (!g || !g.connected) return null;
      const m = resolvePadMap(g.id, g.mapping);
      const btn = (i: number): boolean => !!g!.buttons[i]?.pressed;
      const ay = g.axes[m.axisY] ?? 0;
      if (btn(m.dUp) || ay <= -MENU_STICK_THRESHOLD) return 'up';
      if (btn(m.dDown) || ay >= MENU_STICK_THRESHOLD) return 'down';
      return null;
    }
    return null;
  }

  dispose(): void {
    this.target?.removeEventListener('keydown', this.onDown);
    this.target?.removeEventListener('keyup', this.onUp);
    this.target?.removeEventListener('blur', this.onBlur);
  }
}
