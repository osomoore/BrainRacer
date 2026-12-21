import { describe, expect, it, vi } from 'vitest';
import type { DeviceId } from '../../../shared/input/deviceInput';
import { RideInput } from './input';

class FakeWindow extends EventTarget {
  pad: Gamepad | null = null;
  get navigator(): Pick<Window['navigator'], 'getGamepads'> {
    return { getGamepads: () => [this.pad] };
  }
}

function key(target: FakeWindow, type: 'keydown' | 'keyup', code: string, repeat = false): void {
  const event = Object.assign(new Event(type, { cancelable: true }), {
    code, repeat, ctrlKey: false, metaKey: false, altKey: false,
  });
  target.dispatchEvent(event);
}

function makePad(axes: number[], pressed: number[] = [], connected = true): Gamepad {
  return {
    id: 'Standard pad', mapping: 'standard', index: 0, connected, timestamp: 0,
    axes, buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: pressed.includes(i), value: pressed.includes(i) ? 1 : 0 })),
    vibrationActuator: null, hapticActuators: [],
  } as unknown as Gamepad;
}

describe('native Number Ranch input', () => {
  it('taps B to release and emits one completed hold for dropping the last operand', () => {
    vi.useFakeTimers();
    try {
      const target = new FakeWindow();
      const input = new RideInput({ kind: 'kb', layout: 1 }, target as unknown as Window);
      key(target, 'keydown', 'KeyB');
      expect(input.read()).toMatchObject({ release: true, drop: false });
      vi.advanceTimersByTime(701);
      expect(input.read()).toMatchObject({ release: true, drop: true, releaseProgress: 1 });
      expect(input.read().drop).toBe(false);
      key(target, 'keyup', 'KeyB');
      expect(input.read()).toMatchObject({ release: false, drop: false, releaseProgress: 0 });
      input.destroy();
    } finally { vi.useRealTimers(); }
  });

  it('keeps both keyboard seat bindings and clears held controls on keyup/blur', () => {
    const target = new FakeWindow();
    const one = new RideInput({ kind: 'kb', layout: 1 }, target as unknown as Window);
    const two = new RideInput({ kind: 'kb', layout: 2 }, target as unknown as Window);

    key(target, 'keydown', 'KeyA');
    key(target, 'keydown', 'KeyW');
    key(target, 'keydown', 'Space');
    key(target, 'keydown', 'KeyB');
    key(target, 'keydown', 'ShiftLeft');
    const oneCommand = one.read();
    expect(oneCommand.move).toEqual({ turn: 0, throttle: 0 });
    expect(oneCommand.direction?.x).toBeCloseTo(-Math.SQRT1_2);
    expect(oneCommand.direction?.y).toBeCloseTo(-Math.SQRT1_2);
    expect(oneCommand).toMatchObject({ lasso: true, release: true, gallop: true });
    expect(two.read()).toMatchObject({ move: { turn: 0, throttle: 0 }, lasso: false, gallop: false });

    key(target, 'keyup', 'Space');
    key(target, 'keydown', 'ArrowRight');
    key(target, 'keydown', 'ArrowRight', true);
    key(target, 'keydown', 'ArrowUp');
    key(target, 'keydown', 'Enter');
    key(target, 'keydown', 'Backspace');
    key(target, 'keydown', 'ShiftRight');
    const twoCommand = two.read();
    expect(twoCommand.move).toEqual({ turn: 0, throttle: 0 });
    expect(twoCommand.direction?.x).toBeCloseTo(Math.SQRT1_2);
    expect(twoCommand.direction?.y).toBeCloseTo(-Math.SQRT1_2);
    expect(twoCommand).toMatchObject({ lasso: true, release: true, gallop: true });
    expect(one.read().lasso).toBe(false);

    target.dispatchEvent(new Event('blur'));
    expect(one.read()).toMatchObject({ move: { turn: 0, throttle: 0 } });
    expect(two.read()).toMatchObject({ move: { turn: 0, throttle: 0 }, lasso: false, release: false });
    one.destroy();
    two.destroy();
  });

  it('requires release after a pad joins with A/B held and applies stick deadzones', () => {
    const target = new FakeWindow();
    const input = new RideInput({ kind: 'pad', index: 0 } satisfies DeviceId, target as unknown as Window);
    target.pad = makePad([0.06, 0.06, 0.05, 0], [0, 1]);
    const joined = input.read();
    expect(joined).toMatchObject({ lasso: false, release: false, direction: { x: 0, y: 0 } });
    expect(joined.move.throttle).toBeCloseTo(0);

    target.pad = makePad([0.5, 0, 0, 0.8]);
    input.read(); // Observe release to arm each button.
    target.pad = makePad([0.5, 0, 0, 0.8], [0, 1]);
    expect(input.read()).toMatchObject({ lasso: true, release: true });
    expect(input.read().direction?.x).toBeCloseTo((0.5 - 0.18) / 0.82);

    target.pad = makePad([1, 0], [], false);
    const disconnected = input.read();
    expect(disconnected).toMatchObject({ lasso: false, release: false });
    expect(disconnected.move.throttle).toBeCloseTo(0);
    input.destroy();
  });
});
