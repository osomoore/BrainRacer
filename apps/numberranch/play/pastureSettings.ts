import { readShared, writeShared } from '../../../shared/storage';
import { HORSE, PASTURE_SETTINGS } from '../config';

export interface NextPasture {
  herdSize: number;
  seed?: number;
}

export function validWorldSeed(value: number): boolean {
  return Number.isInteger(value) && value >= 0 && value <= PASTURE_SETTINGS.maxSeed;
}

export function loadNextPasture(playerCount: number): NextPasture {
  const saved = readShared<Partial<NextPasture>>(PASTURE_SETTINGS.saveKey, {});
  const count = saved?.herdSize;
  const seed = saved?.seed;
  const [min, max] = PASTURE_SETTINGS.herdRange;
  return {
    herdSize: typeof count === 'number' && Number.isInteger(count) && count >= min && count <= max
      ? count : HORSE.sharedHerdBudget[playerCount > 1 ? 1 : 0],
    seed: typeof seed === 'number' && validWorldSeed(seed) ? seed : undefined,
  };
}

export function saveNextPasture(settings: NextPasture): void {
  writeShared(PASTURE_SETTINGS.saveKey, settings);
}
