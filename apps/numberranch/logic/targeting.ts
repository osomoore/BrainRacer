/** Touch-only horse selection: tap a horse to chase it (docs/NUMBER_RANCH.md, decision 21). A
 *  phone has no visible heading to aim a throw-ahead rope with, so touch keeps tap-to-select while
 *  pads and keyboards throw straight ahead instead (see logic/lasso.ts). */
import { TOUCH } from '../config';
import type { Horse } from './horse';
import type { Vec2 } from './types';

export function tappedHorse(horses: readonly Horse[], point: Vec2, eligible: (horse: Horse) => boolean): Horse | undefined {
  let best: Horse | undefined;
  let bestDistance = Infinity;
  for (const horse of horses) {
    if (!eligible(horse)) continue;
    const distance = Math.hypot(horse.x - point.x, horse.y - point.y);
    if (distance <= horse.radius + TOUCH.tapSlop && distance < bestDistance) {
      best = horse;
      bestDistance = distance;
    }
  }
  return best;
}
