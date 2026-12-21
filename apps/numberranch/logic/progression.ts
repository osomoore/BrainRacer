/** Pure town progression rules. No rendering or storage dependencies. */
import { catalogHorse } from '../catalog/catalog';
import { CATALOG_HORSE_MOVEMENT, MATH } from '../config';
import { catalogGallopScale } from './horse';
export type StatKey = 'speed' | 'acceleration' | 'turning' | 'stamina';
export type GearSlot = 'saddle' | 'lasso' | 'blanket' | 'hat';
export interface CaughtMount { number: number; lookId: number; seed: number }
export interface Mount extends CaughtMount {
  id: string;
  /** Natural catalog values are immutable; training is stored separately as bonuses. */
  baseStats?: Record<StatKey, number>;
  bonuses?: Record<StatKey, number>;
  stats: Record<StatKey, number>;
  maxStats: Record<StatKey, number>;
  training: number;
  trainingDistance: number;
}
export interface TownProgress {
  score: number; points: number; stable: Mount[]; mountId: string | null;
  gear: Partial<Record<string, number>>; equipped: Partial<Record<GearSlot, string>>;
  pending: Mount[][]; nextId: number;
  caughtNumbers?: number[];
}
export type TownAction =
  | { type: 'recordCatch'; number: number }
  | { type: 'deposit'; points: number; horses: readonly CaughtMount[] }
  | { type: 'keep'; id: string } | { type: 'skip'; id: string } | { type: 'mount'; id: string | null }
  | { type: 'ride'; id: string; distance: number } | { type: 'train'; id: string; stat: StatKey }
  | { type: 'buy' | 'equip' | 'upgrade'; id: string } | { type: 'unequip'; slot: GearSlot };
export interface Gear { id: string; slot: GearSlot; name: string; description: string; price: number; maxLevel: number; color: number }

// Saddles favor speed or stamina; ropes favor turning or acceleration. Palette gear stays level 1.
export const GEAR: readonly Gear[] = [
  { id: 'trail-saddle', slot: 'saddle', name: 'Trail saddle', description: 'Turns and brakes more responsively.', price: 5, maxLevel: 3, color: 0x9b5d36 },
  { id: 'endurance-saddle', slot: 'saddle', name: 'Endurance saddle', description: 'Builds acceleration and sustained pace.', price: 5, maxLevel: 3, color: 0x6c4938 },
  { id: 'long-rope', slot: 'lasso', name: 'Long rope', description: 'Lassos from a little farther away.', price: 5, maxLevel: 3, color: 0xd9b56d },
  { id: 'braided-lasso', slot: 'lasso', name: 'Braided rope', description: 'Makes tugging more forgiving.', price: 5, maxLevel: 3, color: 0xc88749 },
  { id: 'wide-loop', slot: 'lasso', name: 'Wide loop', description: 'A larger lasso loop.', price: 5, maxLevel: 3, color: 0xd2a84f },
  { id: 'quick-throw', slot: 'lasso', name: 'Quick throw', description: 'Throws the lasso faster.', price: 5, maxLevel: 3, color: 0xe0c47c },
  { id: 'blue-blanket', slot: 'blanket', name: 'Blue blanket', description: 'A bright blue coat accent.', price: 2, maxLevel: 1, color: 0x438ac6 },
  { id: 'red-blanket', slot: 'blanket', name: 'Red blanket', description: 'A warm red coat accent.', price: 2, maxLevel: 1, color: 0xb84b3f },
  { id: 'sun-hat', slot: 'hat', name: 'Sun hat', description: 'A golden trail hat.', price: 3, maxLevel: 1, color: 0xe5b84c },
  { id: 'dark-hat', slot: 'hat', name: 'Dark hat', description: 'A midnight trail hat.', price: 3, maxLevel: 1, color: 0x554c47 },
];
export interface GearEffects { loop: number; throwSpeed: number; reach: number; grip: number; saddleTurning: number }
export function gearEffects(gear: Gear, level: number): GearEffects {
  const scale = Math.max(0, Math.min(gear.maxLevel, Math.floor(level)));
  const out: GearEffects = { loop: 1, throwSpeed: 1, reach: 1, grip: 1, saddleTurning: 1 };
  if (gear.id === 'wide-loop') out.loop += 0.08 * scale;
  if (gear.id === 'quick-throw') out.throwSpeed += 0.08 * scale;
  if (gear.id === 'long-rope') out.reach += 0.08 * scale;
  if (gear.id === 'braided-lasso') out.grip += 0.08 * scale;
  if (gear.id === 'trail-saddle') out.saddleTurning += 0.04 * scale;
  return out;
}
const stats: readonly StatKey[] = ['speed', 'acceleration', 'turning', 'stamina'];
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
const gearById = (id: string) => GEAR.find(g => g.id === id);
function applyCatalogMovement(out: { speed: number; acceleration: number; turning: number; stamina: number }, values: Record<StatKey, number>, number: number) {
  const { mountedBase, mountedPerPoint, mountedMaxStat } = CATALOG_HORSE_MOVEMENT;
  const scale = (value: number) => mountedBase + clamp(value, 0, mountedMaxStat) * mountedPerPoint;
  const curve = CATALOG_HORSE_MOVEMENT;
  out.speed = catalogGallopScale(number, values.speed);
  out.acceleration = curve.accelerationBase + curve.accelerationPerNumber * number + curve.accelerationPerStat * values.acceleration;
  out.turning = scale(values.turning);
  out.stamina = curve.staminaBase + curve.staminaPerStat * values.stamina;
}
export function upgradePrice(gear: Gear, currentLevel: number): number { return gear.price * (currentLevel + 1); }

function derivedStats(baseStats: Record<StatKey, number>, bonuses: Record<StatKey, number>, number: number) {
  const cap = Math.floor(number / 10) + 1;
  const maxStats = {} as Record<StatKey, number>;
  const current = {} as Record<StatKey, number>;
  for (const key of stats) {
    maxStats[key] = baseStats[key] + cap;
    current[key] = baseStats[key] + Math.min(cap, bonuses[key]);
  }
  return { maxStats, stats: current };
}

/** New mounts start at their catalog's natural values, with no training bonuses. */
export function createMount(caught: CaughtMount, id: string): Mount {
  const n = caught.number;
  const seed = Math.abs(Math.floor(caught.seed)) >>> 0;
  const natural = catalogHorse(n)?.stats;
  if (!natural) throw new RangeError(`No catalog horse for number ${n}`);
  const baseStats = Object.fromEntries(stats.map(key => [key, natural[key]])) as Record<StatKey, number>;
  const bonuses = { speed: 0, acceleration: 0, turning: 0, stamina: 0 };
  return { number: n, lookId: caught.lookId, seed, id, baseStats, bonuses, ...derivedStats(baseStats, bonuses, n), training: 0, trainingDistance: 0 };
}

/** Convert an old saved mount, preserving earned increases and turning capped overflow into credits. */
export function migrateMount(m: Mount): Mount {
  const natural = catalogHorse(m.number)?.stats;
  if (!natural) return m;
  const baseStats = { ...natural };
  if (m.bonuses && stats.every(key => Number.isInteger(m.bonuses?.[key]) && m.bonuses![key] >= 0)) {
    const values = derivedStats(baseStats, m.bonuses, m.number);
    if (stats.every(key => m.baseStats?.[key] === baseStats[key] && m.stats[key] === values.stats[key]
      && m.maxStats[key] === values.maxStats[key])) return m;
    return { ...m, baseStats, ...values };
  }
  const legacyBase: Record<StatKey, number> = {} as Record<StatKey, number>;
  stats.forEach((key, i) => {
    const variation = ((m.seed >>> (i * 5)) + m.number * (i + 3)) % 3;
    legacyBase[key] = 6 + Math.floor(Math.log2(m.number + 1) / 2) + (variation === 2 ? 1 : 0);
  });
  const cap = Math.floor(m.number / 10) + 1;
  const bonuses = {} as Record<StatKey, number>;
  let overflow = 0;
  stats.forEach(key => {
    const earned = Math.max(0, Math.round(m.stats[key] - legacyBase[key]));
    bonuses[key] = Math.min(cap, earned);
    overflow += Math.max(0, earned - cap);
  });
  return { ...m, baseStats, bonuses, ...derivedStats(baseStats, bonuses, m.number), training: m.training + overflow };
}
export function emptyTownProgress(): TownProgress {
  return { score: 0, points: 0, stable: [], mountId: null, gear: {}, equipped: {}, pending: [], nextId: 1 };
}
export function trainingPrice(mount: Mount, stat: StatKey): number | null {
  if (mount.stats[stat] >= mount.maxStats[stat]) return null;
  const tier = (mount.bonuses?.[stat] ?? 0) + 1;
  return 2 * tier * Math.ceil(mount.number / 10);
}
function trainMount(m: Mount, stat: StatKey, steps: number): Mount {
  const amount = Math.max(0, Math.floor(steps));
  if (m.number < 1 || m.number > 100) {
    return { ...m, training: m.training + amount, stats: { ...m.stats, [stat]: Math.min(m.maxStats[stat], m.stats[stat] + amount) } };
  }
  const baseStats = m.baseStats ?? { ...m.stats };
  const currentBonuses = m.bonuses ?? { speed: 0, acceleration: 0, turning: 0, stamina: 0 };
  const bonuses = { ...currentBonuses, [stat]: Math.min(Math.floor(m.number / 10) + 1, currentBonuses[stat] + amount) };
  return { ...m, training: m.training + amount, baseStats, bonuses, ...derivedStats(baseStats, bonuses, m.number) };
}
export function hasCaughtNumber(progress: TownProgress, number: number): boolean {
  return (Array.isArray(progress.caughtNumbers) && progress.caughtNumbers.includes(number))
    || progress.stable.some(mount => mount.number === number)
    || progress.pending.some(trip => trip.some(mount => mount.number === number));
}

export function reduceTownProgress(progress: TownProgress, action: TownAction): TownProgress {
  switch (action.type) {
    case 'recordCatch':
      if (!Number.isInteger(action.number) || action.number < 0 || action.number > MATH.maxHorseNumber
        || hasCaughtNumber(progress, action.number)) return progress;
      return { ...progress, caughtNumbers: [...(Array.isArray(progress.caughtNumbers) ? progress.caughtNumbers : []), action.number] };
    case 'deposit': {
      if (!Number.isSafeInteger(action.points) || action.points < 0) return progress;
      let nextId = progress.nextId;
      const caught = action.horses.filter(h => h && Number.isSafeInteger(h.number) && h.number >= 1 && h.number <= 100 && Number.isSafeInteger(h.seed) && Number.isSafeInteger(h.lookId));
      if (action.points === 0 && caught.length === 0) return progress;
      const trip = caught.map(h => createMount(h, `mount-${nextId++}`));
      let wallet = progress.points;
      const owned = new Set(progress.stable.filter(m => m.number >= 1 && m.number <= 100).map(m => m.number));
      const stable = [...progress.stable];
      for (const mount of trip) {
        if (owned.has(mount.number)) wallet = Math.min(Number.MAX_SAFE_INTEGER, wallet + Math.ceil(mount.number / 10));
        else { owned.add(mount.number); stable.push(mount); }
      }
      return { ...progress, score: Math.min(Number.MAX_SAFE_INTEGER, progress.score + action.points), points: wallet, stable, pending: progress.pending, nextId };
    }
    case 'keep': {
      const trip = progress.pending[0];
      if (!trip?.some(m => m.id === action.id)) return progress;
      const owned = new Set(progress.stable.filter(m => m.number >= 1 && m.number <= 100).map(m => m.number));
      let points = progress.points;
      const stable = [...progress.stable];
      for (const mount of trip) if (owned.has(mount.number)) points = Math.min(Number.MAX_SAFE_INTEGER, points + Math.ceil(mount.number / 10)); else { owned.add(mount.number); stable.push(mount); }
      return { ...progress, stable, points, pending: progress.pending.slice(1) };
    }
    case 'skip': return progress.pending[0]?.[0]?.id === action.id ? { ...progress, pending: progress.pending.slice(1) } : progress;
    case 'mount': return action.id === null || progress.stable.some(m => m.id === action.id) ? { ...progress, mountId: action.id } : progress;
    case 'ride': {
      return progress;
    }
    case 'train': {
      const m = progress.stable.find(item => item.id === action.id), price = m && trainingPrice(m, action.stat);
      if (!m || price === null || price === undefined || (m.training <= 0 && progress.points < price)) return progress;
      const trained = trainMount(m, action.stat, 1);
      return { ...progress, points: m.training > 0 ? progress.points : progress.points - price,
        stable: progress.stable.map(item => item.id === action.id ? { ...trained, training: Math.max(0, m.training - 1) } : item) };
    }
    case 'buy': {
      const gear = gearById(action.id);
      if (!gear || progress.gear[action.id] || progress.points < gear.price) return progress;
      return { ...progress, points: progress.points - gear.price, gear: { ...progress.gear, [action.id]: 1 }, equipped: { ...progress.equipped, [gear.slot]: gear.id } };
    }
    case 'equip': {
      const gear = gearById(action.id);
      return gear && progress.gear[action.id] ? { ...progress, equipped: { ...progress.equipped, [gear.slot]: gear.id } } : progress;
    }
    case 'unequip': { const equipped = { ...progress.equipped }; delete equipped[action.slot]; return { ...progress, equipped }; }
    case 'upgrade': {
      const gear = gearById(action.id), level = progress.gear[action.id] ?? 0;
      if (!gear || !level || level >= gear.maxLevel) return progress;
      const price = upgradePrice(gear, level);
      return progress.points < price ? progress : { ...progress, points: progress.points - price, gear: { ...progress.gear, [action.id]: level + 1 } };
    }
  }
}
export function mountModifiers(progress: TownProgress, starterNumber?: number): { speed: number; acceleration: number; turning: number; stamina: number; braking: number; reach: number; grip: number; loop?: number; throwSpeed?: number; dexterity?: number } {
  const out: { speed: number; acceleration: number; turning: number; stamina: number; braking: number; reach: number; grip: number; loop?: number; throwSpeed?: number; dexterity?: number } = { speed: 1, acceleration: 1, turning: 1, stamina: 1, braking: 1, reach: 1, grip: 1 };
  const active = progress.stable.find(m => m.id === progress.mountId);
  const natural = !active && starterNumber !== undefined ? catalogHorse(starterNumber)?.stats : undefined;
  if (active || natural) {
    if (active && catalogHorse(active.number)) {
      applyCatalogMovement(out, active.stats, active.number);
    } else if (active) {
      out.speed = 1 + (active.stats.speed - 6) * 0.025;
      out.acceleration = 1 + (active.stats.acceleration - 6) * 0.025;
      out.turning = 1 + (active.stats.turning - 6) * 0.025;
      out.stamina = 1 + (active.stats.stamina - 6) * 0.04;
    } else if (natural && starterNumber !== undefined) {
      applyCatalogMovement(out, natural, starterNumber);
    }
  }
  // Dexterity is the mount's natural/trained turning multiplier; saddle turning is layered on top.
  out.dexterity = out.turning;
  for (const [slot, id] of Object.entries(progress.equipped)) {
    const level = progress.gear[id ?? ''] ?? 0;
    if (!level) continue;
    const gear = gearById(id ?? '');
    if (gear) {
      const effects = gearEffects(gear, level);
      if (slot === 'lasso') {
        out.loop = (out.loop ?? 1) * effects.loop;
        out.throwSpeed = (out.throwSpeed ?? 1) * effects.throwSpeed;
        out.reach *= effects.reach;
        out.grip *= effects.grip;
      }
      if (slot === 'saddle' && id === 'trail-saddle') { out.turning *= effects.saddleTurning; out.braking *= 1 + 0.04 * level; }
    }
    if (slot === 'saddle' && id === 'endurance-saddle') { out.acceleration += 0.04 * level; out.stamina += 0.04 * level; }
  }
  return out;
}
