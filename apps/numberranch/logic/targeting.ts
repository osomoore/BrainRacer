import { TARGET } from '../config';
import type { SpatialGrid } from './collision';
import type { Horse } from './horse';
import type { Vec2 } from './types';
import { inView, project, type Viewport } from './view';

export interface Flick {
  armed: boolean;
  direction: Vec2 | null;
}

/** A held stick produces one choice. Center it before flicking again. */
export function readFlick(armed: boolean, stick: Vec2): Flick {
  const magnitude = Math.hypot(stick.x, stick.y);
  if (magnitude <= TARGET.flickReset) return { armed: true, direction: null };
  if (armed && magnitude >= TARGET.flickEnter) {
    return { armed: false, direction: { x: stick.x / magnitude, y: stick.y / magnitude } };
  }
  return { armed, direction: null };
}

export function nearestTargets(
  rider: Vec2, grid: SpatialGrid<Horse>, horseCount: number, cellSize: number,
  view: Viewport, eligible: (horse: Horse) => boolean,
): Horse[] {
  return grid.nearestN(rider.x, rider.y, horseCount, Math.ceil(TARGET.searchDistance / cellSize))
    .filter((horse) => isCandidate(rider, horse, view, eligible))
    .slice(0, TARGET.candidates);
}

export function isCandidate(rider: Vec2, horse: Horse, view: Viewport, eligible: (horse: Horse) => boolean): boolean {
  return Math.hypot(horse.x - rider.x, horse.y - rider.y) <= TARGET.searchDistance
    && eligible(horse) && inView(view, horse);
}

/** Choose in screen space so a right flick still goes right while the track-up camera turns. */
export function flickTarget(candidates: readonly Horse[], current: Horse | undefined, rider: Vec2,
  view: Viewport, direction: Vec2): Horse | undefined {
  const origin = project(view, current ?? rider);
  let best: Horse | undefined;
  let bestScore = 0;
  for (const candidate of candidates) {
    if (candidate === current) continue;
    const point = project(view, candidate);
    const dx = point.x - origin.x;
    const dy = point.y - origin.y;
    const distance = Math.hypot(dx, dy);
    if (distance === 0) continue;
    // Favor candidates along the flick direction, with distance breaking equal alignments.
    const score = (dx * direction.x + dy * direction.y) / (distance * distance);
    if (score > bestScore) { bestScore = score; best = candidate; }
  }
  return best ?? current;
}

export function tappedHorse(horses: readonly Horse[], point: Vec2, eligible: (horse: Horse) => boolean): Horse | undefined {
  let best: Horse | undefined;
  let bestDistance = Infinity;
  for (const horse of horses) {
    if (!eligible(horse)) continue;
    const distance = Math.hypot(horse.x - point.x, horse.y - point.y);
    if (distance <= horse.radius + TARGET.tapSlop && distance < bestDistance) {
      best = horse;
      bestDistance = distance;
    }
  }
  return best;
}
