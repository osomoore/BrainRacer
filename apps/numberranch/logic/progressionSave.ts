/** Per-profile town save. A single JSON record keeps score, wallet and queued trips together. */
import { readShared, writeShared } from '../../../shared/storage';
import { NUMBERRANCH } from '../config';
import { emptyTownProgress, migrateMount, reduceTownProgress, type TownAction, type TownProgress } from './progression';

const TOWN_KEY = 'numberranch.town.v1';
type TownFile = Record<string, TownProgress>;
type LegacyScoreFile = Record<string, number>;
function isProgress(value: unknown): value is TownProgress {
  if (!value || typeof value !== 'object') return false;
  const p = value as Partial<TownProgress>;
  const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
  const mount = (v: unknown) => {
    if (!record(v)) return false;
    const m = v;
    const validStats = (s: unknown) => record(s) && ['speed', 'acceleration', 'turning', 'stamina'].every(k => Number.isFinite(s[k]));
    return typeof m.id === 'string' && Number.isSafeInteger(m.number) && (m.number as number) >= 0
      && Number.isSafeInteger(m.lookId) && Number.isSafeInteger(m.seed) && validStats(m.stats) && validStats(m.maxStats)
      && Number.isFinite(m.training) && (m.training as number) >= 0 && Number.isFinite(m.trainingDistance) && (m.trainingDistance as number) >= 0;
  };
  return Number.isSafeInteger(p.score) && (p.score ?? -1) >= 0 && Number.isSafeInteger(p.points) && (p.points ?? -1) >= 0
    && Array.isArray(p.stable) && p.stable.every(mount) && Array.isArray(p.pending) && p.pending.every(t => Array.isArray(t) && t.length > 0 && t.every(mount))
    && record(p.gear) && Object.values(p.gear).every(v => Number.isSafeInteger(v) && (v as number) > 0)
    && record(p.equipped) && Object.entries(p.equipped).every(([slot, id]) => ['saddle', 'lasso', 'blanket', 'hat'].includes(slot) && typeof id === 'string')
    && Number.isSafeInteger(p.nextId) && (p.nextId ?? 0) >= 1 && (p.mountId === null || typeof p.mountId === 'string');
}
function readProfile(profileId: string): { file: TownFile; progress: TownProgress } {
  const rawFile: unknown = readShared<unknown>(TOWN_KEY, {});
  const file = rawFile && typeof rawFile === 'object' && !Array.isArray(rawFile) ? rawFile as TownFile : {};
  const saved = file?.[profileId];
  if (isProgress(saved)) {
    const migrate = (m: TownProgress['stable'][number]) => migrateMount(m);
    const migratedStable = saved.stable.map(migrate);
    const keepActive = migratedStable.findIndex(m => m.id === saved.mountId);
    const seen = new Set<number>();
    const stable: TownProgress['stable'] = [];
    let points = saved.points;
    for (let i = 0; i < migratedStable.length; i++) {
      const mount = migratedStable[i];
      if (mount.number < 1 || mount.number > 100) { stable.push(mount); continue; }
      if (!seen.has(mount.number)) { seen.add(mount.number); stable.push(mount); continue; }
      if (i === keepActive) {
        const prior = stable.findIndex(m => m.number === mount.number);
        if (prior >= 0) stable.splice(prior, 1);
        stable.push(mount);
      }
      points = Math.min(Number.MAX_SAFE_INTEGER, points + Math.ceil(mount.number / 10));
    }
    const migratedPending = saved.pending.map(trip => trip.map(migrate));
    // Old town batches were already paid for when deposited. Resolve only their catalog horses
    // here; retain out-of-range records so legacy arithmetic mounts remain available to callers.
    const owned = new Set(stable.filter(m => m.number >= 1 && m.number <= 100).map(m => m.number));
    const pending: TownProgress['pending'] = [];
    for (const trip of migratedPending) {
      const remaining: typeof trip = [];
      for (const mount of trip) {
        if (mount.number < 1 || mount.number > 100) { remaining.push(mount); continue; }
        if (owned.has(mount.number)) points = Math.min(Number.MAX_SAFE_INTEGER, points + Math.ceil(mount.number / 10));
        else { owned.add(mount.number); stable.push(mount); }
      }
      if (remaining.length) pending.push(remaining);
    }
    const progress = points !== saved.points || stable.length !== saved.stable.length || stable.some((m, i) => m !== saved.stable[i])
      || pending.length !== saved.pending.length || pending.some((trip, i) => trip.length !== saved.pending[i]?.length || trip.some((m, j) => m !== saved.pending[i]?.[j]))
      ? { ...saved, points, stable, pending } : saved;
    if (progress !== saved) writeShared(TOWN_KEY, { ...file, [profileId]: progress });
    return { file, progress };
  }
  // Legacy score is copied into lifetime score and wallet once, on the first town read.
  const rawLegacy: unknown = readShared<unknown>(NUMBERRANCH.scoreKey, {});
  const legacy = rawLegacy && typeof rawLegacy === 'object' && !Array.isArray(rawLegacy) ? rawLegacy as LegacyScoreFile : {};
  const score = Number.isSafeInteger(legacy?.[profileId]) && (legacy[profileId] ?? -1) >= 0 ? legacy[profileId] : 0;
  const progress = { ...emptyTownProgress(), score, points: score };
  file[profileId] = progress;
  writeShared(TOWN_KEY, file);
  return { file, progress };
}
export function loadTownProgress(profileId: string): TownProgress { return readProfile(profileId).progress; }
export function updateTownProgress(profileId: string, action: TownAction): TownProgress {
  const { file, progress } = readProfile(profileId);
  const updated = reduceTownProgress(progress, action);
  if (updated !== progress) writeShared(TOWN_KEY, { ...file, [profileId]: updated });
  return updated;
}
