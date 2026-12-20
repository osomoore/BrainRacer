/**
 * Pure join/lock/cycle rules for the Number Ranch title screen rider slots (docs/NUMBER_RANCH.md,
 * decision 18). Rider-profile cycling reuses shared/ui/menu/joinLogic's racer-choice helpers
 * (freeRacer/nextRacer); slot claiming/lock bookkeeping stays local because Number Ranch's DeviceId
 * (shared/input/deviceInput) is a different shape from shared/ui/menu/joinLogic's own InputDevice, so
 * that module's claimSlot/setReady cannot be called directly. Phaser-free.
 */
import { freeRacer, nextRacer, type RacerChoice } from '../../../shared/ui/menu/joinLogic';
export type { RacerChoice } from '../../../shared/ui/menu/joinLogic';

/** Up to two riders share the ranch (docs/NUMBER_RANCH.md "Players, camera and input"). */
export const MAX_RIDERS = 2;

/** At least one rider has joined, and every joined rider is locked in ready. */
export function allReady(ready: readonly boolean[]): boolean {
  return ready.length > 0 && ready.every(Boolean);
}

/** Only the slot-0 leader may start the ride, and only once everyone is ready. */
export function canAdvance(ready: readonly boolean[], slot: number): boolean {
  return slot === 0 && allReady(ready);
}

/** The rider a freshly joined slot should default to: its own last profile if free, else the first free one. */
export function defaultRiderChoice(ids: readonly string[], taken: readonly string[], preferred?: string): string | undefined {
  return freeRacer(ids, taken, preferred);
}

/** Next/previous rider when cycling left/right: existing profiles (minus other slots' picks), then "new". */
export function nextRiderChoice(ids: readonly string[], takenByOthers: readonly string[], current: RacerChoice, dir: 1 | -1): RacerChoice {
  return nextRacer(ids, takenByOthers, true, current, dir);
}
