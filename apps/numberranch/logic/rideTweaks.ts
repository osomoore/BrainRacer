import { readShared, writeShared } from '../../../shared/storage';
import { LASSO, PASTURE_VIEW, PROCEDURAL_HORSE, RIDE, WORLD_STREAM } from '../config';

export interface RideTweaks {
  separateScreens: boolean;
  throwDurationSec: number;
  spinRad: number;
  loopRadius: number;
  riderMaxSpeed: number;
  normalSpeedPercent: number;
  wildGallopPercent: number;
  riderAccel: number;
  riderBrake: number;
  turnRateRad: number;
  cornerSpeedFloorPercent: number;
  gallopDurationSec: number;
  staminaRecoverySec: number;
  wildGallopResumePercent: number;
  jerkCost: number;
  zoomAtRest: number;
  zoomAtSpeed: number;
  steepTerrainCameraLiftPercent: number;
  renderRadius: number;
  buildsPerFrame: number;
  horseRange: number;
  swimSpeedPercent: number;
  swimStaminaSeconds: number;
  regionAreaPercent: number;
  riverWidth: number;
  waterCoverage: number;
}

export const DEFAULT_RIDE_TWEAKS: Readonly<RideTweaks> = {
  separateScreens: false,
  throwDurationSec: LASSO.throwDurationSec,
  spinRad: RIDE.lariatSpinRad,
  loopRadius: LASSO.loopRadius,
  riderMaxSpeed: RIDE.maxSpeed,
  normalSpeedPercent: RIDE.normalSpeedPercent,
  wildGallopPercent: PROCEDURAL_HORSE.wildGallopPercent,
  riderAccel: RIDE.accel,
  riderBrake: RIDE.stopDecel,
  turnRateRad: RIDE.turnRateRad,
  cornerSpeedFloorPercent: RIDE.cornerSpeedFloorPercent,
  gallopDurationSec: RIDE.gallopDurationSec,
  staminaRecoverySec: RIDE.staminaRecoverySec,
  wildGallopResumePercent: PROCEDURAL_HORSE.resumeGallopStamina * 100,
  jerkCost: LASSO.jerkCost,
  zoomAtRest: PASTURE_VIEW.zoomAtRest,
  zoomAtSpeed: PASTURE_VIEW.zoomAtSpeed,
  steepTerrainCameraLiftPercent: PASTURE_VIEW.regionalLiftPercent,
  renderRadius: WORLD_STREAM.renderRadius,
  buildsPerFrame: WORLD_STREAM.buildsPerFrame,
  horseRange: WORLD_STREAM.horseRange,
  swimSpeedPercent: WORLD_STREAM.swimSpeedPercent,
  swimStaminaSeconds: WORLD_STREAM.swimStaminaSeconds,
  regionAreaPercent: Math.round(100 * (WORLD_STREAM.regionSize / WORLD_STREAM.regionSizeRange[0]) ** 2),
  riverWidth: WORLD_STREAM.riverWidth,
  waterCoverage: WORLD_STREAM.waterCoverage,
};

interface TweakField {
  label: string;
  min: number;
  max: number;
  step: number;
  format?: (value: number) => string;
}

const lengths = (value: number) => `${value} horse lengths`;

export const RIDE_TWEAK_FIELDS: Record<Exclude<keyof RideTweaks, 'separateScreens'>, TweakField> = {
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
  riderAccel: { label: 'Horse acceleration', min: 300, max: 3200, step: 50,
    format: value => `${value} px/s²` },
  riderBrake: { label: 'Horse braking', min: 500, max: 3600, step: 50, format: value => `${value} px/s²` },
  turnRateRad: { label: 'Horse turning rate', min: 1.5, max: 9.5, step: 0.1, format: value => `${value.toFixed(1)} rad/s` },
  cornerSpeedFloorPercent: { label: 'Speed through sharp turns (%)', min: 10, max: 70, step: 5, format: value => `${value}%` },
  gallopDurationSec: { label: 'Full stamina gallop time', min: 2, max: 24, step: 0.25, format: value => `${value} s` },
  staminaRecoverySec: { label: 'Full stamina recovery time', min: 1, max: 20, step: 0.25, format: value => `${value} s` },
  wildGallopResumePercent: { label: 'Wild gallop restart stamina (%)', min: 10, max: 90, step: 5,
    format: value => `${value}%` },
  jerkCost: { label: 'Pull bar cost', min: 0, max: 0.75, step: 0.05,
    format: value => `${Math.round(value * 100)}%` },
  zoomAtRest: { label: 'Zoom at rest', min: 5, max: 50, step: 1, format: lengths },
  zoomAtSpeed: { label: 'Zoom at top speed', min: 5, max: 50, step: 1, format: lengths },
  renderRadius: { label: 'Terrain streaming radius', min: 2, max: WORLD_STREAM.maxRenderRadius, step: 1, format: value => `${value} chunks` },
  buildsPerFrame: { label: 'Terrain builds per frame', min: 1, max: 3, step: 1 },
  horseRange: { label: 'Wild horse streaming range', min: 1400, max: 3000, step: 50 },
  swimSpeedPercent: { label: 'Swimming speed', min: 20, max: 70, step: 1, format: value => `${value}%` },
  swimStaminaSeconds: { label: 'Swimming stamina', min: 2, max: 16, step: .25, format: value => `${value} s` },
  regionAreaPercent: { label: 'Region area', min: 100,
    max: 100 * (WORLD_STREAM.regionSizeRange[1] / WORLD_STREAM.regionSizeRange[0]) ** 2,
    step: 5, format: value => `${value}%` },
  riverWidth: { label: 'River width', min: WORLD_STREAM.riverWidthRange[0],
    max: WORLD_STREAM.riverWidthRange[1], step: 0.1, format: value => `${Math.round(value * 100)}%` },
  waterCoverage: { label: 'Lake and sea coverage', min: WORLD_STREAM.waterCoverageRange[0],
    max: WORLD_STREAM.waterCoverageRange[1], step: 0.1, format: value => `${Math.round(value * 100)}%` },
  steepTerrainCameraLiftPercent: { label: 'Steep terrain camera lift', min: 0, max: 100, step: 1,
    format: value => `${value}%` },
};

const SAVE_KEY = 'numberranch.ride-tweaks.v1';

export function loadRideTweaks(): RideTweaks {
  const saved = readShared<Partial<RideTweaks> | null>(SAVE_KEY, null);
  const tweaks = { ...DEFAULT_RIDE_TWEAKS };
  for (const key of Object.keys(RIDE_TWEAK_FIELDS) as (keyof typeof RIDE_TWEAK_FIELDS)[]) {
    const value = saved?.[key];
    const { min, max } = RIDE_TWEAK_FIELDS[key];
    if (typeof value === 'number' && Number.isFinite(value)) {
      tweaks[key] = Math.min(max, Math.max(min, value));
    }
  }
  if (typeof saved?.separateScreens === 'boolean') tweaks.separateScreens = saved.separateScreens;
  tweaks.renderRadius = Math.round(tweaks.renderRadius);
  tweaks.buildsPerFrame = Math.round(tweaks.buildsPerFrame);
  tweaks.zoomAtSpeed = Math.max(tweaks.zoomAtRest, tweaks.zoomAtSpeed);
  return tweaks;
}

export function saveRideTweaks(tweaks: RideTweaks): void {
  writeShared(SAVE_KEY, tweaks);
}
