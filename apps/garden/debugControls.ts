/** Pure metadata and runtime overrides for Garden's developer controls. */
import { GARDEN } from '../../src/config/gardenConfig';

export interface DebugControl {
  id: string;
  label: string;
  min: number;
  max: number;
  step: number;
  defaultValue: number;
  format: (value: number) => string;
}

export const DEBUG_CONTROLS: readonly DebugControl[] = [
  {
    id: 'ghostAlpha',
    label: 'Ghost alpha',
    min: 0.05,
    max: 1,
    step: 0.01,
    defaultValue: GARDEN.regionGhosting.alpha,
    format: value => value.toFixed(2),
  },
];

/** Convert normalized slider progress to a bounded, step-aligned control value. */
export function fractionToControlValue(control: Pick<DebugControl, 'min' | 'max' | 'step'>, fraction: number): number {
  const t = clamp(Number.isFinite(fraction) ? fraction : 0, 0, 1);
  return snapControlValue(control, control.min + (control.max - control.min) * t);
}

/** Convert a control value to normalized slider progress after clamping/snapping. */
export function controlValueToFraction(control: Pick<DebugControl, 'min' | 'max' | 'step'>, value: number): number {
  if (control.max <= control.min) return 0;
  const snapped = snapControlValue(control, value);
  return clamp((snapped - control.min) / (control.max - control.min), 0, 1);
}

/** Clamp to the declared range and snap to the nearest step from the minimum. */
export function snapControlValue(control: Pick<DebugControl, 'min' | 'max' | 'step'>, value: number): number {
  const bounded = clamp(Number.isFinite(value) ? value : control.min, control.min, control.max);
  const step = control.step > 0 && Number.isFinite(control.step) ? control.step : control.max - control.min;
  if (!(step > 0)) return control.min;
  const snapped = control.min + Math.round((bounded - control.min) / step) * step;
  const precision = decimalPlaces(step);
  return Number(clamp(snapped, control.min, control.max).toFixed(precision));
}

const GHOST_ALPHA = DEBUG_CONTROLS[0];
let ghostAlphaOverride = GHOST_ALPHA.defaultValue;

/** Current developer override for the region ghost opacity. */
export function ghostAlpha(): number {
  return ghostAlphaOverride;
}

/** Set the developer override, returning the bounded and step-aligned value. */
export function setGhostAlpha(value: number): number {
  ghostAlphaOverride = snapControlValue(GHOST_ALPHA, value);
  return ghostAlphaOverride;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function decimalPlaces(value: number): number {
  const text = String(value);
  return text.includes('.') ? text.length - text.indexOf('.') - 1 : 0;
}
