/**
 * Shell extensions of the PaneInput contract (core/runtime.ts), plus button-prompt labels.
 *
 * `ctx.input` is really a ShellPaneInput. Screens that need typed letters call `typedText(ctx.input)`
 * (physical keyboards only; returns [] elsewhere). `promptLabel(ctx.input, 'confirm')` gives the text for a
 * button badge: 'A' / 'B' / 'Start' on a pad, 'Space' / 'Enter' / 'Esc' / 'Back' on a keyboard, null on touch.
 *
 * A Switch pad prints A/B and X/Y swapped against Xbox, so the pad letters come from `faceLetter(family, ...)`
 * and the badge colour comes from the ACTION (`tone`), never from the letter: "go" stays green even when the
 * confirm button is called B. Pass `promptChip(...)` to a Button's `badge` so both travel together.
 */
import type { PaneAction, PaneInput } from '../core/runtime';
import type { DeviceId } from '../../../shared/input/deviceInput';
import { faceLetter, type ControllerFamily } from '../../../shared/ui/menu/promptMapping';

export interface ShellPaneInput extends PaneInput {
  /** Letters (and "\n" for Enter) typed on a physical keyboard since the last call. Call once per frame, like poll(). */
  text(): string[];
  /** The device this pane was joined with (null: touch). In 1P any device is accepted, this one decides the prompts. */
  readonly device: DeviceId | null;
  /** Face-button letters of the joined pad ('other' = Xbox letters, the PC convention). */
  readonly padFamily: ControllerFamily;
}

/** A prompt badge: what it says, and which role it plays (go / stop / neutral) for its colour. */
export interface PromptChip { label: string; tone: 'go' | 'stop' | 'plain' }

export function typedText(input: PaneInput): string[] {
  return (input as Partial<ShellPaneInput>).text?.() ?? [];
}

const toneOf = (action: PaneAction): PromptChip['tone'] =>
  action === 'confirm' ? 'go' : action === 'back' ? 'stop' : 'plain';

/** Badge text for an action, or null when no badge should show (touch). */
export function promptLabel(input: PaneInput, action: PaneAction): string | null {
  if (input.prompts === 'none') return null;
  const device = (input as Partial<ShellPaneInput>).device;
  if (input.prompts === 'pad') {
    const family = (input as Partial<ShellPaneInput>).padFamily ?? 'other';
    if (action === 'confirm') return faceLetter(family, 'bottom');
    if (action === 'back') return faceLetter(family, 'right');
    if (action === 'menu') return family === 'nintendo' ? '+' : 'Start';
    return null;
  }
  const layout = device && device.kind === 'kb' ? device.layout : 1;
  if (action === 'confirm') return layout === 1 ? 'Space' : 'Enter';
  if (action === 'back') return layout === 1 ? 'Esc' : 'Back';
  if (action === 'menu') return layout === 1 ? 'Tab' : 'Shift';
  return null;
}

/** Badge text plus its colour role, or null when no badge should show (touch). */
export function promptChip(input: PaneInput, action: PaneAction): PromptChip | null {
  const label = promptLabel(input, action);
  return label === null ? null : { label, tone: toneOf(action) };
}
