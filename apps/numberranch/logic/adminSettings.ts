import { readShared, writeShared } from '../../../shared/storage';
import { MATH, NUMBERRANCH } from '../config';

export interface AdminSettings {
  corralEquations: number;
}

export function clampCorralEquations(value: unknown): number {
  const [min, max] = MATH.corralEquationsRange;
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.max(min, Math.min(max, Math.round(value)))
    : MATH.corralEquations;
}

/** Loads the device-wide adult settings, falling back safely for absent or malformed storage. */
export function loadAdminSettings(): AdminSettings {
  const stored = readShared<Partial<AdminSettings>>(NUMBERRANCH.adminKey, {});
  return { corralEquations: clampCorralEquations(stored?.corralEquations) };
}

/** Saves only validated settings so malformed values can never change gameplay capacity. */
export function saveAdminSettings(settings: AdminSettings): AdminSettings {
  const safe = { corralEquations: clampCorralEquations(settings.corralEquations) };
  writeShared(NUMBERRANCH.adminKey, safe);
  return safe;
}

/** Pure adjustment rule shared by slider, buttons, and controller input. */
export function adjustCorralEquations(value: unknown, delta: number): number {
  return clampCorralEquations(clampCorralEquations(value) + (Number.isFinite(delta) ? delta : 0));
}
