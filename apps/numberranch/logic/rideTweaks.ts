import { readShared, writeShared } from '../../../shared/storage';
import { LASSO, PASTURE_VIEW, PROCEDURAL_HORSE, RIDE } from '../config';

export interface RideTweaks {
  throwDurationSec: number;
  spinRad: number;
  loopRadius: number;
  riderMaxSpeed: number;
  normalSpeedPercent: number;
  wildGallopPercent: number;
  riderAccel: number;
  jerkCost: number;
  zoomAtRest: number;
  zoomAtSpeed: number;
}

export const DEFAULT_RIDE_TWEAKS: Readonly<RideTweaks> = {
  throwDurationSec: LASSO.throwDurationSec,
  spinRad: RIDE.lariatSpinRad,
  loopRadius: LASSO.loopRadius,
  riderMaxSpeed: RIDE.maxSpeed,
  normalSpeedPercent: RIDE.normalSpeedPercent,
  wildGallopPercent: PROCEDURAL_HORSE.wildGallopPercent,
  riderAccel: RIDE.accel,
  jerkCost: LASSO.jerkCost,
  zoomAtRest: PASTURE_VIEW.zoomAtRest,
  zoomAtSpeed: PASTURE_VIEW.zoomAtSpeed,
};

interface TweakField {
  label: string;
  min: number;
  max: number;
  step: number;
  format?: (value: number) => string;
}

const lengths = (value: number) => `${value} horse lengths`;

export const RIDE_TWEAK_FIELDS: Record<keyof RideTweaks, TweakField> = {
  throwDurationSec: { label: 'Lasso toss duration', min: 0.15, max: 1.25, step: 0.05,
    format: value => `${value.toFixed(2)} s` },
  spinRad: { label: 'Lasso whirl speed', min: 0, max: 30, step: 1,
    format: value => `${(value / (2 * Math.PI)).toFixed(1)} turns/s` },
  loopRadius: { label: 'Lasso width', min: 5, max: 85, step: 1,
    format: value => `${value * 2} px` },
  riderMaxSpeed: { label: 'Mount top speed', min: 300, max: 1100, step: 10,
    format: value => `${value} px/s` },
  normalSpeedPercent: { label: 'Normal riding speed (%)', min: 40, max: 100, step: 5,
    format: value => `${value}%` },
  wildGallopPercent: { label: 'Wild horse gallop speed (%)', min: 50, max: 150, step: 1,
    format: value => `${value}%` },
  riderAccel: { label: 'Mount acceleration', min: 300, max: 3200, step: 50,
    format: value => `${value} px/s²` },
  jerkCost: { label: 'Pull bar cost', min: 0, max: 0.75, step: 0.05,
    format: value => `${Math.round(value * 100)}%` },
  zoomAtRest: { label: 'Zoom at rest', min: 5, max: 50, step: 1, format: lengths },
  zoomAtSpeed: { label: 'Zoom at top speed', min: 5, max: 50, step: 1, format: lengths },
};

const SAVE_KEY = 'numberranch.ride-tweaks.v1';

export function loadRideTweaks(): RideTweaks {
  const saved = readShared<Partial<RideTweaks> | null>(SAVE_KEY, null);
  const tweaks = { ...DEFAULT_RIDE_TWEAKS };
  for (const key of Object.keys(RIDE_TWEAK_FIELDS) as (keyof RideTweaks)[]) {
    const value = saved?.[key];
    const { min, max } = RIDE_TWEAK_FIELDS[key];
    if (typeof value === 'number' && Number.isFinite(value)) {
      tweaks[key] = Math.min(max, Math.max(min, value));
    }
  }
  tweaks.zoomAtSpeed = Math.max(tweaks.zoomAtRest, tweaks.zoomAtSpeed);
  return tweaks;
}

export function saveRideTweaks(tweaks: RideTweaks): void {
  writeShared(SAVE_KEY, tweaks);
}
