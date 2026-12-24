/** Button prompts for a device action (null on touch). The key names match KB_LAYOUT_KEYS. */
import type { DeviceAction, DeviceId } from '../../../shared/input/deviceInput';
import { faceLetter, identifyController, type ControllerFamily, type FacePosition } from '../../../shared/ui/menu/promptMapping';
import type { PromptChip } from '../../workshop/ui/input';

/** Where each face action sits on the pad; the letter printed there depends on the controller family. */
const FACE: Partial<Record<DeviceAction, FacePosition>> = { confirm: 'bottom', back: 'right', topFace: 'top', leftFace: 'left' };
const ARROWS: Partial<Record<DeviceAction, string>> = { up: '↑', down: '↓', left: '←', right: '→' };
const KB: Record<1 | 2, Record<DeviceAction, string>> = {
  1: { confirm: 'Space', back: 'Q', topFace: '1', leftFace: '2', menu: 'Tab', up: 'W', down: 'S', left: 'A', right: 'D' },
  2: { confirm: 'Enter', back: 'Bksp', topFace: '0', leftFace: '9', menu: 'RShift', up: '↑', down: '↓', left: '←', right: '→' },
};

/** The family of a connected pad, read live ('other' = Xbox letters, also for anything that is not a pad). */
export function deviceFamily(device: DeviceId | undefined): ControllerFamily {
  if (device?.kind !== 'pad') return 'other';
  try { return identifyController(navigator.getGamepads?.()[device.index]?.id ?? ''); } catch { return 'other'; }
}

/** Prompt text for sentences such as "Press A". */
export function actionLabel(device: DeviceId, action: DeviceAction, family = deviceFamily(device)): string | null {
  if (device.kind === 'kb') return KB[device.layout][action];
  if (device.kind !== 'pad') return null;
  const face = FACE[action];
  if (face) return faceLetter(family, face);
  return ARROWS[action] ?? (family === 'nintendo' ? '+' : 'Start');
}

/** Prompt badge for a Button. On a pad the colour follows the action, so confirm stays green when it is printed B. */
export function actionBadge(device: DeviceId, action: DeviceAction, family = deviceFamily(device)): PromptChip | null {
  const label = actionLabel(device, action, family);
  if (label === null) return null;
  const tone = device.kind !== 'pad' ? 'plain' : action === 'confirm' ? 'go' : action === 'back' ? 'stop' : 'plain';
  return { label, tone };
}
