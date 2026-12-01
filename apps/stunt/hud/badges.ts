/** Prompt-badge text for a device action (null on touch). Pure; the key names match KB_LAYOUT_KEYS. */
import type { DeviceAction, DeviceId } from '../../../shared/input/deviceInput';

const PAD: Record<DeviceAction, string> = {
  confirm: 'A', back: 'B', topFace: 'Y', leftFace: 'X', menu: 'Start', up: '↑', down: '↓', left: '←', right: '→',
};
const KB: Record<1 | 2, Record<DeviceAction, string>> = {
  1: { confirm: 'Space', back: 'Q', topFace: '1', leftFace: '2', menu: 'Tab', up: 'W', down: 'S', left: 'A', right: 'D' },
  2: { confirm: 'Enter', back: 'Bksp', topFace: '0', leftFace: '9', menu: 'RShift', up: '↑', down: '↓', left: '←', right: '→' },
};

export function actionBadge(device: DeviceId, action: DeviceAction): string | null {
  if (device.kind === 'pad') return PAD[action];
  if (device.kind === 'kb') return KB[device.layout][action];
  return null;
}
