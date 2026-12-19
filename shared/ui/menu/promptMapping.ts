export type FacePosition = 'left' | 'top' | 'right' | 'bottom';
export type ControllerFamily = 'nintendo' | 'xbox' | 'other';
export const ANSWER_POSITIONS: readonly FacePosition[] = ['left', 'top', 'right', 'bottom'];
const SWITCH_LABELS = ['Y', 'X', 'A', 'B'] as const;
const ANSWER_LABELS = ['X', 'Y', 'B', 'A'] as const;
const ANSWER_COLORS = ['#1e6fff', '#ffcc00', '#ff3b30', '#2ecc40'] as const;
export function faceButton(family: ControllerFamily, position: FacePosition): { label: string; color: string } {
  const slot = ANSWER_POSITIONS.indexOf(position);
  if (family === 'nintendo') return { label: SWITCH_LABELS[slot], color: '#343846' };
  if (family === 'xbox') return { label: '', color: ANSWER_COLORS[slot] };
  return { label: '', color: '#485c85' };
}

/**
 * The letter printed on a face button of this family. Nintendo swaps A/B and X/Y against everyone else, so a
 * prompt for the BOTTOM button (gamepad index 0, our "confirm") reads "A" on an Xbox pad and "B" on a Switch pad.
 * Unknown pads get the Xbox letters: that is the common PC convention.
 */
export const faceLetter = (family: ControllerFamily, position: FacePosition): string =>
  (family === 'nintendo' ? SWITCH_LABELS : ANSWER_LABELS)[ANSWER_POSITIONS.indexOf(position)];

export const xboxFaceLetter = (position: FacePosition): string => faceLetter('xbox', position);

/**
 * Gamepad.id generally has a product name and, on desktop Chromium, vendor and product IDs.
 * Android WebView gives only InputDevice.getName(), often "<USB manufacturer> <product>",
 * e.g. "Nintendo Co., Ltd. Pro Controller" or "Microsoft Controller".
 */
export function identifyController(id: string): ControllerFamily {
  if (/\bninten|\bswitch pro\b|^pro controller(?:\s+\(|$)|\bvendor:\s*057e\b|\b057e[:-][\da-f]{4}\b/i.test(id)) return 'nintendo';
  if (/\bx-?box\b|\bmicros|\bvendor:\s*045e\b|\b045e[:-][\da-f]{4}\b/i.test(id)) return 'xbox';
  return 'other';
}
