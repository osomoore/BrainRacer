/** Pure town progression rules. No rendering or storage dependencies. */
export type StatKey = 'speed' | 'acceleration' | 'turning' | 'stamina';
export type GearSlot = 'saddle' | 'lasso' | 'blanket' | 'hat';
export interface CaughtMount { number: number; lookId: number; seed: number }
export interface Mount extends CaughtMount {
  id: string;
  stats: Record<StatKey, number>;
  maxStats: Record<StatKey, number>;
  training: number;
  trainingDistance: number;
}
export interface TownProgress {
  score: number; points: number; stable: Mount[]; mountId: string | null;
  gear: Partial<Record<string, number>>; equipped: Partial<Record<GearSlot, string>>;
  pending: Mount[][]; nextId: number;
}
export type TownAction =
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
  { id: 'blue-blanket', slot: 'blanket', name: 'Blue blanket', description: 'A bright blue coat accent.', price: 2, maxLevel: 1, color: 0x438ac6 },
  { id: 'red-blanket', slot: 'blanket', name: 'Red blanket', description: 'A warm red coat accent.', price: 2, maxLevel: 1, color: 0xb84b3f },
  { id: 'sun-hat', slot: 'hat', name: 'Sun hat', description: 'A golden trail hat.', price: 3, maxLevel: 1, color: 0xe5b84c },
  { id: 'dark-hat', slot: 'hat', name: 'Dark hat', description: 'A midnight trail hat.', price: 3, maxLevel: 1, color: 0x554c47 },
];
const stats: readonly StatKey[] = ['speed', 'acceleration', 'turning', 'stamina'];
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
const gearById = (id: string) => GEAR.find(g => g.id === id);
export function upgradePrice(gear: Gear, currentLevel: number): number { return gear.price * (currentLevel + 1); }

/** Soft number scaling keeps large catches special without making low numbers unviable. */
export function createMount(caught: CaughtMount, id: string): Mount {
  const n = Math.max(0, Math.min(144, Math.floor(caught.number)));
  const seed = Math.abs(Math.floor(caught.seed)) >>> 0;
  const bases = [6, 6, 6, 6];
  const maxStats = {} as Record<StatKey, number>;
  const current = {} as Record<StatKey, number>;
  stats.forEach((key, i) => {
    const variation = ((seed >>> (i * 5)) + n * (i + 3)) % 3;
    const ceiling = clamp(9 + Math.floor(Math.log2(n + 1)) + variation, 10, 17);
    maxStats[key] = ceiling;
    current[key] = Math.min(ceiling, bases[i] + Math.floor(Math.log2(n + 1) / 2) + (variation === 2 ? 1 : 0));
  });
  return { number: n, lookId: caught.lookId, seed, id, stats: current, maxStats, training: 0, trainingDistance: 0 };
}
export function emptyTownProgress(): TownProgress {
  return { score: 0, points: 0, stable: [], mountId: null, gear: {}, equipped: {}, pending: [], nextId: 1 };
}
const validPoints = (n: number) => Number.isSafeInteger(n) && n > 0;
function trainMount(m: Mount, stat: StatKey, steps: number): Mount {
  const amount = Math.max(0, Math.floor(steps));
  return { ...m, training: m.training + amount, stats: { ...m.stats, [stat]: Math.min(m.maxStats[stat], m.stats[stat] + amount) } };
}
function mutateMount(p: TownProgress, id: string, fn: (m: Mount) => Mount): TownProgress {
  if (!p.stable.some(m => m.id === id)) return p;
  return { ...p, stable: p.stable.map(m => m.id === id ? fn(m) : m) };
}
export function reduceTownProgress(progress: TownProgress, action: TownAction): TownProgress {
  switch (action.type) {
    case 'deposit': {
      if (!validPoints(action.points)) return progress;
      let nextId = progress.nextId;
      const caught = action.horses.filter(h => h && Number.isSafeInteger(h.number) && h.number >= 0 && h.number <= 144 && Number.isSafeInteger(h.seed) && Number.isSafeInteger(h.lookId));
      const trip = caught.map(h => createMount(h, `mount-${nextId++}`));
      return { ...progress, score: progress.score + action.points, points: progress.points + action.points, pending: trip.length ? [...progress.pending, trip] : progress.pending, nextId };
    }
    case 'keep': {
      const trip = progress.pending[0];
      if (!trip?.some(m => m.id === action.id)) return progress;
      return { ...progress, stable: [...progress.stable, trip.find(m => m.id === action.id)!], pending: progress.pending.slice(1) };
    }
    case 'skip': return progress.pending[0]?.[0]?.id === action.id ? { ...progress, pending: progress.pending.slice(1) } : progress;
    case 'mount': return action.id === null || progress.stable.some(m => m.id === action.id) ? { ...progress, mountId: action.id } : progress;
    case 'ride': {
      if (!Number.isFinite(action.distance) || action.distance <= 0) return progress;
      return mutateMount(progress, action.id, m => {
        const total = m.trainingDistance + action.distance;
        const steps = Math.floor(total / 1400) - Math.floor(m.trainingDistance / 1400);
        return { ...m, trainingDistance: total, training: m.training + steps };
      });
    }
    case 'train': return mutateMount(progress, action.id, m => m.training > 0 && m.stats[action.stat] < m.maxStats[action.stat]
      ? { ...trainMount(m, action.stat, 1), training: m.training - 1 } : m);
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
export function mountModifiers(progress: TownProgress): { speed: number; acceleration: number; turning: number; stamina: number; braking: number; reach: number; grip: number } {
  const out = { speed: 1, acceleration: 1, turning: 1, stamina: 1, braking: 1, reach: 1, grip: 1 };
  const active = progress.stable.find(m => m.id === progress.mountId);
  if (active) {
    out.speed *= 1 + (active.stats.speed - 6) * 0.025;
    out.acceleration *= 1 + (active.stats.acceleration - 6) * 0.025;
    out.turning *= 1 + (active.stats.turning - 6) * 0.025;
    out.stamina *= 1 + (active.stats.stamina - 6) * 0.04;
  }
  for (const [slot, id] of Object.entries(progress.equipped)) {
    const level = progress.gear[id ?? ''] ?? 0;
    if (!level) continue;
    const amount = 0.04 * level;
    if (slot === 'saddle' && id === 'trail-saddle') { out.turning += amount; out.braking += amount; }
    if (slot === 'saddle' && id === 'endurance-saddle') { out.acceleration += amount; out.stamina += amount; }
    if (slot === 'lasso' && id === 'long-rope') out.reach += amount;
    if (slot === 'lasso' && id === 'braided-lasso') out.grip += amount;
  }
  return out;
}
