/** Stable, persisted ambient horse identities for Number Ranch habitat slots. */

import { HORSE } from '../config';

export type HabitatRegion = 'scrubland' | 'canyonlands';
export interface HabitatSlot { id: string; region: HabitatRegion; x: number; y: number }
export interface HabitatEntry { generation: number; readyAt: number; number?: number }
export interface HerdLedger { elapsed: number; slots: Record<string, HabitatEntry> }

function hash(seed: number, text: string): number {
  let value = (seed | 0) ^ 0x9e3779b9;
  for (let i = 0; i < text.length; i++) {
    value ^= text.charCodeAt(i);
    value = Math.imul(value, 0x85ebca6b);
    value ^= value >>> 13;
  }
  value ^= value >>> 16;
  value = Math.imul(value, 0x7feb352d);
  value ^= value >>> 15;
  return value >>> 0;
}

/** Every catalog number is possible. Habitat preference favors local breeds within the overall rarity curve. */
export function habitatWeight(number: number, region: HabitatRegion): number {
  if (!Number.isInteger(number) || number < 1 || number > 100) return 0;
  const weight = 100 / (1 + (number - 1) / 14) ** 2;
  if ((number === 20 || number === 32) && region === 'scrubland') return weight * 3.8;
  if (number >= 51 && number <= 54 && region === 'canyonlands') return weight * 5;
  return weight;
}

const regionalWeights = {
  scrubland: Array.from({ length: 100 }, (_, i) => habitatWeight(i + 1, 'scrubland')),
  canyonlands: Array.from({ length: 100 }, (_, i) => habitatWeight(i + 1, 'canyonlands')),
};

/** Number assigned to a slot generation. Slot geometry and generation prevent rerolls on reload. */
export function habitatHorse(seed: number, slot: HabitatSlot, generation: number, mounts: readonly number[] = [1]): number {
  const mount = Math.max(1, Math.min(100, mounts[hash(seed, slot.id) % mounts.length] ?? 1));
  const end = Math.min(100, mount + HORSE.nearbyMountLevels);
  const ranges = [[1, mount - 1], [mount, end], [end + 1, 100]];
  const bands = ranges.map(([first, last], index) => ({
    first, last, weight: first <= last ? HORSE.encounterBandWeights[index] : 0,
  }));
  const total = bands.reduce((sum, band) => sum + band.weight, 0);
  const base = regionalWeights[slot.region];
  const key = `${slot.id}|${slot.region}|${slot.x}|${slot.y}|${Math.max(0, Math.floor(generation))}`;
  let roll = (hash(seed, key) / 0x100000000) * total;
  for (const band of bands) {
    roll -= band.weight;
    if (roll >= 0) continue;
    const weights = base.slice(band.first - 1, band.last).map((weight, index) => {
      const number = band.first + index;
      const gap = Math.max(0, mount - number, number - end);
      return weight / (1 + gap / HORSE.nearbyMountLevels) ** 2;
    });
    let within = (hash(seed, key + '|number') / 0x100000000) * weights.reduce((sum, weight) => sum + weight, 0);
    for (const [index, weight] of weights.entries()) {
      within -= weight;
      if (within < 0) return band.first + index;
    }
    return band.last;
  }
  return mount;
}

export function emptyHerdLedger(): HerdLedger { return { elapsed: 0, slots: {} }; }

/** Persist a vacancy until its active-play cooldown expires. */
export function consumeHabitatSlot(ledger: HerdLedger, slotId: string, cooldown: number, limit = Infinity): HerdLedger {
  const prior = ledger.slots[slotId] ?? { generation: 0, readyAt: 0 };
  const slots = { ...ledger.slots };
  delete slots[slotId];
  slots[slotId] = { ...prior, readyAt: ledger.elapsed + Math.max(0, finite(cooldown)) };
  const keys = Object.keys(slots);
  for (let i = 0; i < keys.length - limit; i++) delete slots[keys[i]];
  return { elapsed: ledger.elapsed, slots };
}

/** Advance active-play time and increment generations only for elapsed vacancies. */
export function settleHabitatSlots(ledger: HerdLedger, dt: number): HerdLedger {
  const elapsed = ledger.elapsed + Math.max(0, finite(dt));
  let slots = ledger.slots;
  for (const [id, entry] of Object.entries(ledger.slots)) {
    if (entry.readyAt <= 0 || entry.readyAt > elapsed) continue;
    if (slots === ledger.slots) slots = { ...slots };
    slots[id] = { generation: entry.generation + 1, readyAt: 0 };
  }
  return { elapsed, slots };
}

/** Defensively clean persisted values and retain only the currently defined stable slot ids. */
export function sanitizeHerdLedger(value: unknown, definedSlots: readonly HabitatSlot[]): HerdLedger {
  const raw = value && typeof value === 'object' && !Array.isArray(value) ? value as Partial<HerdLedger> : {};
  const elapsed = Math.max(0, finite(raw.elapsed ?? 0));
  const rawSlots: Record<string, unknown> = raw.slots && typeof raw.slots === 'object' && !Array.isArray(raw.slots)
    ? raw.slots as Record<string, unknown> : {};
  const slots: Record<string, HabitatEntry> = {};
  for (const slot of definedSlots) {
    const candidate = rawSlots[slot.id];
    const item = candidate && typeof candidate === 'object' && !Array.isArray(candidate) ? candidate as Partial<HabitatEntry> : {};
    const generation = Number.isSafeInteger(item.generation) ? Math.max(0, item.generation ?? 0) : 0;
    const readyAt = Number.isFinite(item.readyAt) ? Math.max(0, item.readyAt ?? 0) : 0;
    const number = item.number;
    slots[slot.id] = { generation, readyAt, ...(typeof number === 'number' && Number.isInteger(number) && number >= 1 && number <= 100 ? { number } : {}) };
  }
  return { elapsed, slots };
}

function finite(value: number): number { return Number.isFinite(value) ? value : 0; }
