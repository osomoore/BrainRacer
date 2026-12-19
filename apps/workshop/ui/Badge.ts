/**
 * Button-prompt badge: a small round (letter) or pill (key name) marker such as "A", "B", "Space".
 *
 *   makeBadge(scene, 'A', x, y)                         -> GameObject centered at x,y
 *   makeBadge(scene, { label: 'B', tone: 'go' }, x, y)  -> green badge even though the letter is B (Switch pad)
 *   promptBadge(scene, ctx.input, 'confirm', x, y)      -> badge for the pane's input, or null on touch (hidden)
 *
 * A bare string colours itself from the letter (Xbox convention: A green, B red). Pass a PromptChip wherever the
 * letter comes from the pad's family, so the colour follows the ACTION instead.
 */
import Phaser from 'phaser';
import type { PaneAction, PaneInput } from '../core/runtime';
import { COLORS, circleTexture, makeText, roundedOriginY, roundedTexture } from './style';
import { promptChip, type PromptChip } from './input';

const D = 52;

const TONE_FILL: Record<PromptChip['tone'], number> = { go: COLORS.green, stop: COLORS.red, plain: COLORS.yellow };

export function makeBadge(scene: Phaser.Scene, badge: string | PromptChip, x: number, y: number): Phaser.GameObjects.Container {
  const label = typeof badge === 'string' ? badge : badge.label;
  const tone: PromptChip['tone'] | null = typeof badge === 'string'
    ? (label === 'A' ? 'go' : label === 'B' ? 'stop' : null)
    : badge.tone;
  const c = scene.add.container(x, y);
  const fill = tone === null ? COLORS.yellow : TONE_FILL[tone];
  const txtColor = tone === 'go' || tone === 'stop' ? COLORS.paper : COLORS.ink;
  const t = makeText(scene, 0, 0, label, { size: 28, color: txtColor, small: true });
  if (label.length <= 1) {
    c.add(scene.add.image(0, 0, circleTexture(scene, D, fill)));
  } else {
    const w = Math.max(D, Math.ceil(t.width) + 28);
    c.add(scene.add.image(0, 0, roundedTexture(scene, w, D, fill, { radius: D / 2, shadow: 0, strokeW: 5, gloss: false })).setOrigin(0.5, roundedOriginY(D, 0)));
  }
  c.add(t);
  return c;
}

export function promptBadge(scene: Phaser.Scene, input: PaneInput, action: PaneAction, x: number, y: number): Phaser.GameObjects.Container | null {
  const chip = promptChip(input, action);
  return chip ? makeBadge(scene, chip, x, y) : null;
}
