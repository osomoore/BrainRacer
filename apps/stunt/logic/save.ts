/** Stunt Racer save (per profile) in localStorage, tolerant of garbage; in-memory fallback. */
import { STUNT } from '../config';
import { LEVEL_IDS, type LevelId, type StuntPlayerSave } from '../core/types';

export const DEFAULT_CAR: Readonly<Record<string, string>> = {
  wheels: 'wheels.racing', engine: 'engine.turbo', gears: 'gears.speedy', springs: 'springs.sport',
  bumpers: 'bumpers.small', paint: 'paint.red', body: 'body.sports', shape: 'shape.sleek', size: 'size.medium',
  extra: 'extra.spoiler',
};

/** Cosmetic Race Shop variants unlocked by stars, in order (never contains the default car's parts). */
export const UNLOCK_ORDER: readonly string[] = [
  'paint.yellow', 'extra.rocket', 'wheels.road', 'paint.blue', 'shape.round', 'paint.green', 'extra.floats',
  'body.car', 'wheels.snow', 'paint.rainbow', 'shape.boxy', 'extra.roofRack', 'body.jeep', 'wheels.monster',
  'paint.black', 'body.truck', 'shape.wedge', 'body.van', 'wheels.mud', 'extra.snorkel', 'extra.rallyLights',
];

export function defaultStuntSave(): StuntPlayerSave {
  return { version: 1, stars: 0, level: 'starter', unlocked: Object.values(DEFAULT_CAR), car: { ...DEFAULT_CAR }, tracksDone: 0 };
}

/** One star per first-try pass, at least 1 (and at most one per panel). */
export function starsForTrack(firstTryPasses: number, panels: number): number {
  return Math.max(1, Math.min(Math.max(0, Math.floor(firstTryPasses)), Math.max(1, panels)));
}

export function nextUnlock(save: StuntPlayerSave): string | null {
  return UNLOCK_ORDER.find((id) => !save.unlocked.includes(id)) ?? null;
}

// ---------------------------------------------------------------- storage

export interface StorageLike { getItem(k: string): string | null; setItem(k: string, v: string): void }

let memory: string | null = null;
let override: StorageLike | null | undefined;

/** Test hook: replace the storage (null = force the in-memory fallback). */
export function setStuntStorage(s: StorageLike | null | undefined): void { override = s; memory = null; }

function storage(): StorageLike | null {
  if (override !== undefined) return override;
  try {
    const ls = (globalThis as { localStorage?: StorageLike }).localStorage;
    return ls ?? null;
  } catch { return null; }
}

function readAll(): Record<string, unknown> {
  let raw: string | null = memory;
  try { const s = storage(); if (s) raw = s.getItem(STUNT.saveKey) ?? memory; } catch { /* use memory */ }
  if (!raw) return {};
  try {
    const v: unknown = JSON.parse(raw);
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
  } catch { return {}; }
}

function writeAll(all: Record<string, unknown>): void {
  const raw = JSON.stringify(all);
  memory = raw;
  try { storage()?.setItem(STUNT.saveKey, raw); } catch { /* memory only */ }
}

const nonNegInt = (v: unknown, d: number): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : d);

function sanitize(v: unknown): StuntPlayerSave {
  const d = defaultStuntSave();
  if (!v || typeof v !== 'object') return d;
  const o = v as Record<string, unknown>;
  const level = LEVEL_IDS.includes(o.level as LevelId) ? (o.level as LevelId) : d.level;
  const unlocked = Array.isArray(o.unlocked) ? o.unlocked.filter((x): x is string => typeof x === 'string') : d.unlocked;
  const car: Record<string, string> = { ...d.car };
  if (o.car && typeof o.car === 'object' && !Array.isArray(o.car)) {
    for (const [k, val] of Object.entries(o.car as Record<string, unknown>)) if (typeof val === 'string') car[k] = val;
  }
  return { version: 1, stars: nonNegInt(o.stars, 0), level, unlocked: [...new Set([...unlocked])], car, tracksDone: nonNegInt(o.tracksDone, 0) };
}

export function loadStuntSave(profileId: string): StuntPlayerSave {
  return sanitize(readAll()[profileId]);
}

export function saveStuntSave(profileId: string, save: StuntPlayerSave): void {
  const all = readAll();
  all[profileId] = save;
  writeAll(all);
}
