/**
 * Dev-only quick start: `stunt.html?play=1|2&level=easy&seed=3` skips the Title and Profiles screens.
 * Pure (no Phaser): the parser is tested in quickStart.test.ts.
 */
import type { PlayerProfile } from '../../../shared/profiles';
import type { LevelId } from '../core/types';
import { ALL_LEVEL_IDS } from '../core/types';
import type { StuntSelection } from '../core/runtime';

export interface QuickStart {
  players: 1 | 2;
  /** Null when absent or not a known level (the scene picks its default). */
  level: LevelId | null;
  /** Null when absent or not a non-negative integer. */
  seed: number | null;
}

/** Returns null unless `dev` is true and `play` is 1 or 2. Invalid `level` / `seed` only null their own field. */
export function parseQuickStart(search: string, dev: boolean): QuickStart | null {
  if (!dev) return null;
  const params = new URLSearchParams(search);
  const play = params.get('play');
  if (play !== '1' && play !== '2') return null;
  const levelRaw = params.get('level');
  const level = ALL_LEVEL_IDS.find(id => id === levelRaw) ?? null;
  const seedRaw = params.get('seed');
  const seedNum = seedRaw !== null && /^\d+$/.test(seedRaw) ? Number(seedRaw) : NaN;
  const seed = Number.isSafeInteger(seedNum) ? seedNum : null;
  return { players: play === '2' ? 2 : 1, level, seed };
}

/** Fake profiles and keyboard devices for a quick start: Player 1 on keyboard layout 1, Player 2 on layout 2. */
export function quickStartPlayers(quick: QuickStart): StuntSelection[] {
  return Array.from({ length: quick.players }, (_, i) => {
    const profile: PlayerProfile = { id: `stunt-quick-${i + 1}`, name: `Player ${i + 1}`, createdAt: 0 };
    return { profile, device: { kind: 'kb', layout: i === 0 ? 1 : 2 } };
  });
}
