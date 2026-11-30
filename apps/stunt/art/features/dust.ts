/** Shared by feature views: dust (and a few sparkles) where the car lands (`PathSample.land` = impact 0..1). */
import type { PathSample } from '../../core/types';
import type { Fx } from '../panel/fx';

export function landDust(fx: Fx, s: PathSample): void {
  if (s.land && s.land > 0.04) { fx.burst('dust', s.x, s.y - 6, Math.round(4 + s.land * 10)); if (s.land > 0.4) fx.burst('sparkle', s.x, s.y - 20, 3); }
}
