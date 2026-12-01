/**
 * Stunt Racer save (per profile) in localStorage, tolerant of garbage; in-memory fallback. Save v3: v2 saves load with default
 * settings; anything older loads as the fresh default (early beta).
 */
import { STUNT, STUNT_SETTINGS } from '../config';
import { ALL_LEVEL_IDS, type Answer, type CompletedTrack, type FreestyleOp, type FreestyleSetup, type LevelId, type StuntPlayerSave, type StuntSettings } from '../core/types';

export const BODY_VAN = 'body.van';
export const BODY_SPORTS = 'body.sports';
export const BODY_TRUCK = 'body.truck';
/** Vehicle bodies in garage order. */
export const VEHICLE_ORDER: readonly string[] = [BODY_VAN, BODY_SPORTS, BODY_TRUCK];
/** Level whose first finished track unlocks a vehicle. */
export const VEHICLE_UNLOCKS: Readonly<Partial<Record<LevelId, string>>> = { mid: BODY_SPORTS, advanced: BODY_TRUCK };

/** What the player starts with (cosmetic aspects only: no body, size is always medium). */
export const DEFAULT_CAR: Readonly<Record<string, string>> = {
  wheels: 'wheels.road', engine: 'engine.small', springs: 'springs.soft', bumpers: 'bumpers.small',
  paint: 'paint.blue', shape: 'shape.boxy', extra: 'extra.roofRack',
};

/** Invisible or fixed Race Shop aspects of every stunt car. */
const FIXED_MODEL: Readonly<Record<string, string>> = { gears: 'gears.easy', size: 'size.medium' };

/**
 * Cosmetics awarded one per finished track, in this friendly order (colour, wheels, extras, bumpers, engine...,
 * alternating aspects). Only parts that show on the side-view rig and look right on van, sports car and pickup.
 * Left out: bodies (earned as vehicles), gears (never drawn), `extra.floats` (a striped band that hides the wheel bottoms), `springs.lifted` and
 * `wheels.monster` (the car would grow taller than the gate opening), `shape.sleek` / `shape.wedge` (turn a van or pickup into something else; only
 * `shape.round` keeps every body recognisable), `engine.efficient` / `engine.electric` (tiny hood part, look like
 * the default).
 */
export const UNLOCK_ORDER: readonly string[] = [
  'paint.yellow', 'extra.rocket', 'wheels.racing', 'paint.red', 'extra.spoiler', 'bumpers.big', 'paint.green',
  'wheels.snow', 'extra.rallyLights', 'engine.turbo', 'paint.rainbow', 'springs.sport', 'wheels.mud',
  'bumpers.rubber', 'extra.snorkel', 'paint.black', 'shape.round', 'engine.big', 'springs.bouncy', 'extra.radiator',
  'extra.winch', 'bumpers.pusher',
];

export const FREESTYLE_OPS: readonly FreestyleOp[] = ['add', 'sub', 'both'];

export function defaultSettings(): StuntSettings { return { ...STUNT_SETTINGS.defaults }; }

/** Snap a Freestyle range to a step of 10 inside the allowed span. */
export function clampFreestyleMax(v: number): number {
  const { min, max, step } = STUNT_SETTINGS.freestyle;
  if (!Number.isFinite(v)) return STUNT_SETTINGS.defaults.freestyleMax;
  return Math.max(min, Math.min(max, Math.round(v / step) * step));
}

/** Repair a stored settings object (missing or bad fields take the defaults). */
export function sanitizeSettings(v: unknown): StuntSettings {
  const d = defaultSettings();
  if (!v || typeof v !== 'object') return d;
  const o = v as Record<string, unknown>;
  return {
    independent: typeof o.independent === 'boolean' ? o.independent : d.independent,
    showCalc: typeof o.showCalc === 'boolean' ? o.showCalc : d.showCalc,
    freestyleMax: typeof o.freestyleMax === 'number' ? clampFreestyleMax(o.freestyleMax) : d.freestyleMax,
    freestyleOp: FREESTYLE_OPS.includes(o.freestyleOp as FreestyleOp) ? (o.freestyleOp as FreestyleOp) : d.freestyleOp,
  };
}

/** The save with some settings changed (values repaired). */
export function withSettings(save: StuntPlayerSave, patch: Partial<StuntSettings>): StuntPlayerSave {
  return { ...save, settings: sanitizeSettings({ ...save.settings, ...patch }) };
}

export function defaultStuntSave(): StuntPlayerSave {
  return {
    version: 3, stars: 0, level: 'starting', vehicles: [BODY_VAN], vehicle: BODY_VAN,
    unlocked: Object.values(DEFAULT_CAR), car: { ...DEFAULT_CAR }, tracksDone: 0, completed: {}, lastTrack: null,
    settings: defaultSettings(),
  };
}

/** One star per first-try pass, at least 1 (and at most one per panel). */
export function starsForTrack(firstTryPasses: number, panels: number): number {
  return Math.max(1, Math.min(Math.max(0, Math.floor(firstTryPasses)), Math.max(1, panels)));
}

/** Next cosmetic the player has not unlocked yet (null when all are out). */
export function nextUnlock(save: StuntPlayerSave): string | null {
  return UNLOCK_ORDER.find((id) => !save.unlocked.includes(id)) ?? null;
}

const aspectOf = (id: string): string => id.split('.')[0];

/** The full Race Shop model to build: gears/size fixed, equipped cosmetics, and the driven body. */
export function carModel(save: StuntPlayerSave): Record<string, string> {
  return { ...FIXED_MODEL, ...save.car, body: save.vehicle, size: 'size.medium' };
}

/** Equip an unlocked cosmetic (replaces the one of its aspect). Returns the same save when not allowed. */
export function equip(save: StuntPlayerSave, partId: string): StuntPlayerSave {
  const a = aspectOf(partId);
  if (!save.unlocked.includes(partId) || !(a in DEFAULT_CAR) || save.car[a] === partId) return save;
  return { ...save, car: { ...save.car, [a]: partId } };
}

/** Drive an owned vehicle. Returns the same save when not owned. */
export function selectVehicle(save: StuntPlayerSave, bodyId: string): StuntPlayerSave {
  if (!save.vehicles.includes(bodyId) || save.vehicle === bodyId) return save;
  return { ...save, vehicle: bodyId };
}

export interface FinishInfo { level: LevelId; seed: number; tricks: number; answers: Answer[]; stars: number; independent?: boolean; freestyle?: FreestyleSetup }
export interface FinishResult { save: StuntPlayerSave; unlockedPart: string | null; unlockedVehicle: string | null }

/**
 * A track was finished: +stars, counts, `lastTrack` replaced, the next cosmetic unlocked (and put on the car when its
 * aspect is still the default), and the vehicle for a first Mid Math / Advanced Tricks completion.
 */
export function finishTrack(save: StuntPlayerSave, info: FinishInfo): FinishResult {
  const part = nextUnlock(save);
  const veh = VEHICLE_UNLOCKS[info.level] ?? null;
  const newVehicle = veh && !save.vehicles.includes(veh) ? veh : null;
  const next: StuntPlayerSave = {
    ...save,
    stars: save.stars + Math.max(0, Math.floor(info.stars)),
    level: info.level,
    tracksDone: save.tracksDone + 1,
    completed: { ...save.completed, [info.level]: (save.completed[info.level] ?? 0) + 1 },
    unlocked: part ? [...save.unlocked, part] : save.unlocked,
    vehicles: newVehicle ? VEHICLE_ORDER.filter((b) => b === newVehicle || save.vehicles.includes(b)) : save.vehicles,
    lastTrack: { level: info.level, seed: info.seed, tricks: info.tricks, answers: info.answers.map((a) => ({ ...a })), ...(info.independent ? { independent: true } : {}), ...(info.freestyle ? { freestyle: { ...info.freestyle } } : {}) },
  };
  // Unlock only: a new part or vehicle is not put on the car (the finish card says to pick it in the Garage).
  return { save: next, unlockedPart: part, unlockedVehicle: newVehicle };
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
const isStr = (x: unknown): x is string => typeof x === 'string';

function sanitizeAnswers(v: unknown): Answer[] | null {
  if (!Array.isArray(v)) return null;
  const out: Answer[] = [];
  for (const a of v) {
    const o = a as Record<string, unknown> | null;
    if (o && o.kind === 'number' && typeof o.value === 'number' && Number.isFinite(o.value)) out.push({ kind: 'number', value: o.value });
    else if (o && o.kind === 'operator' && (o.op === '+' || o.op === '-')) out.push({ kind: 'operator', op: o.op });
    else return null;
  }
  return out;
}

function sanitizeLast(v: unknown): CompletedTrack | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  const answers = sanitizeAnswers(o.answers);
  if (!ALL_LEVEL_IDS.includes(o.level as LevelId) || typeof o.seed !== 'number' || !Number.isFinite(o.seed) || !answers) return null;
  const tricks = nonNegInt(o.tricks, 3);
  const fs = o.freestyle as Record<string, unknown> | undefined;
  const freestyle: FreestyleSetup | null = o.level === 'freestyle' && fs && typeof fs === 'object' && FREESTYLE_OPS.includes(fs.op as FreestyleOp)
    ? { max: clampFreestyleMax(typeof fs.max === 'number' ? fs.max : NaN), op: fs.op as FreestyleOp } : null;
  if (o.level === 'freestyle' && !freestyle) return null;
  return { level: o.level as LevelId, seed: o.seed, tricks: tricks > 0 ? tricks : 3, answers, ...(o.independent === true ? { independent: true } : {}), ...(freestyle ? { freestyle } : {}) };
}

/** Anything that is not a v2 / v3 save is the fresh default; fields inside are repaired. */
function sanitize(v: unknown): StuntPlayerSave {
  const d = defaultStuntSave();
  if (!v || typeof v !== 'object') return d;
  const o = v as Record<string, unknown>;
  if (o.version !== 2 && o.version !== 3) return d;
  const vehicles = Array.isArray(o.vehicles) ? VEHICLE_ORDER.filter((b) => (o.vehicles as unknown[]).includes(b)) : [];
  if (!vehicles.includes(BODY_VAN)) vehicles.unshift(BODY_VAN);
  const vehicle = isStr(o.vehicle) && vehicles.includes(o.vehicle) ? o.vehicle : BODY_VAN;
  const known = new Set([...Object.values(DEFAULT_CAR), ...UNLOCK_ORDER]);
  const unlocked = [...new Set([...Object.values(DEFAULT_CAR), ...(Array.isArray(o.unlocked) ? o.unlocked.filter(isStr) : []).filter((x) => known.has(x))])];
  const car: Record<string, string> = { ...d.car };
  if (o.car && typeof o.car === 'object' && !Array.isArray(o.car)) {
    for (const [k, val] of Object.entries(o.car as Record<string, unknown>)) if (k in DEFAULT_CAR && isStr(val) && aspectOf(val) === k && unlocked.includes(val)) car[k] = val;
  }
  const completed: Partial<Record<LevelId, number>> = {};
  if (o.completed && typeof o.completed === 'object') {
    for (const id of ALL_LEVEL_IDS) { const n = nonNegInt((o.completed as Record<string, unknown>)[id], 0); if (n > 0) completed[id] = n; }
  }
  const level = ALL_LEVEL_IDS.includes(o.level as LevelId) ? (o.level as LevelId) : d.level;
  return { version: 3, stars: nonNegInt(o.stars, 0), level, vehicles, vehicle, unlocked, car, tracksDone: nonNegInt(o.tracksDone, 0), completed, lastTrack: sanitizeLast(o.lastTrack), settings: sanitizeSettings(o.settings) };
}

export function loadStuntSave(profileId: string): StuntPlayerSave {
  return sanitize(readAll()[profileId]);
}

export function saveStuntSave(profileId: string, save: StuntPlayerSave): void {
  const all = readAll();
  all[profileId] = save;
  writeAll(all);
}
