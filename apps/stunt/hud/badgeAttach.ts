/** Put (or clear) a prompt badge on a Button's top-left corner after it was built, e.g. on the focused one. */
import type Phaser from 'phaser';
import type { Button } from '../../workshop/ui/Button';
import { makeBadge } from '../../workshop/ui/Badge';
import type { PromptChip } from '../../workshop/ui/input';

const NAME = 'stuntBadge';

export function setButtonBadge(scene: Phaser.Scene, button: Button, badge: PromptChip | null): void {
  button.getByName(NAME)?.destroy();
  if (!badge) return;
  button.add(makeBadge(scene, badge, -button.w / 2 + 12, -button.h / 2 + 12).setName(NAME));
}
