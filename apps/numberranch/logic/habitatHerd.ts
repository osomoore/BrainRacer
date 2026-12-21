/** Stable, persisted ambient horse identities for Number Ranch habitat slots. */

export type HabitatRegion = 'scrubland' | 'canyonlands';
export interface HabitatSlot { id: string; region: HabitatRegion; x: number; y: number }
export interface HabitatEntry { generation: number; readyAt: number }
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
export function habitatHorse(seed: number, slot: HabitatSlot, generation: number): number {
  const weights = regionalWeights[slot.region];
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  const key = `${slot.id}|${slot.region}|${slot.x}|${slot.y}|${Math.max(0, Math.floor(generation))}`;
  let roll = (hash(seed, key) / 0x100000000) * total;
  for (let i = 0; i < weights.length; i++) {
    roll -= weights[i];
    if (roll < 0) return i + 1;
  }
  return 100;
}

export function emptyHerdLedger(): HerdLedger { return { elapsed: 0, slots: {} }; }

/** Persist a vacancy until its active-play cooldown expires. */
export function consumeHabitatSlot(ledger: HerdLedger, slotId: string, cooldown: number): HerdLedger {
  const prior = ledger.slots[slotId] ?? { generation: 0, readyAt: 0 };
  return {
    elapsed: ledger.elapsed,
    slots: { ...ledger.slots, [slotId]: { generation: prior.generation, readyAt: ledger.elapsed + Math.max(0, finite(cooldown)) } },
  };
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
    slots[slot.id] = { generation, readyAt };
  }
  return { elapsed, slots };
}

function finite(value: number): number { return Number.isFinite(value) ? value : 0; }
