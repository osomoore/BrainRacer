/**
 * Place-value number entry. Tens and ones change INDEPENDENTLY (no carrying between places):
 * left/right select the place, up/down change only the selected digit. Pure and immutable.
 */
import type { EntryAction, NumberEntry, Place } from '../core/types';

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

export function entryValue(e: NumberEntry): number { return e.digits[1] * 10 + e.digits[0]; }

export function createEntry(value: number, min: number, max: number): NumberEntry {
  const places: 1 | 2 = max >= 10 ? 2 : 1;
  const v = clamp(Math.round(value), min, max);
  return { digits: [v % 10, Math.floor(v / 10)], place: 0, places, min, max };
}

/** Same entry with a new value (selected place kept). */
export function setEntryValue(e: NumberEntry, value: number): NumberEntry {
  const v = clamp(Math.round(value), e.min, e.max);
  return { ...e, digits: [v % 10, Math.floor(v / 10)] };
}

/** Gameplay step: value +1 / -1 clamped to [min, max] (selected place unchanged). */
export function stepEntry(e: NumberEntry, dir: 1 | -1): NumberEntry {
  return setEntryValue(e, entryValue(e) + dir);
}

/** Largest digit the place may hold. */
function digitMax(e: NumberEntry, place: Place): number {
  return place === 0 ? 9 : Math.floor(e.max / 10);
}

export function applyEntry(e: NumberEntry, action: EntryAction): NumberEntry {
  if (action === 'left' || action === 'right') {
    const place: Place = action === 'left' ? 1 : 0;
    if (e.places === 1 || place === e.place) return e;
    return { ...e, place };
  }
  const p = e.place;
  const dm = digitMax(e, p);
  const wanted = clamp(e.digits[p] + (action === 'up' ? 1 : -1), 0, dm);
  // The digits that keep the whole value inside [min, max] form an interval; clamp into it.
  let lo = -1;
  let hi = -1;
  for (let d = 0; d <= dm; d++) {
    const v = p === 0 ? e.digits[1] * 10 + d : d * 10 + e.digits[0];
    if (v >= e.min && v <= e.max) { if (lo < 0) lo = d; hi = d; }
  }
  if (lo < 0) return e;
  const nd = clamp(wanted, lo, hi);
  if (nd === e.digits[p]) return e;
  const digits: [number, number] = [e.digits[0], e.digits[1]];
  digits[p] = nd;
  return { ...e, digits };
}
