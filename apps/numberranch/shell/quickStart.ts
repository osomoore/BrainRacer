/**
 * Dev-only quick start: `numberranch.html?play=1|2` skips the Title/Setup screens and drops straight
 * into the world with default profiles and defaults (add / easy). Pure (no Phaser).
 */
import type { RidePlayer } from './types';

export interface QuickStart { players: 1 | 2 }

export type QuickStartPlayer = RidePlayer;

/** Returns null unless `dev` is true and `play` is 1 or 2. */
export function parseQuickStart(search: string, dev: boolean): QuickStart | null {
  if (!dev) return null;
  const play = new URLSearchParams(search).get('play');
  if (play !== '1' && play !== '2') return null;
  return { players: play === '2' ? 2 : 1 };
}

/** Fake profiles on keyboard layout 1 / 2, each with the add/easy default. */
export function quickStartPlayers(quick: QuickStart): QuickStartPlayer[] {
  return Array.from({ length: quick.players }, (_, i) => ({
    profile: { id: `numberranch-quick-${i + 1}`, name: `Player ${i + 1}`, createdAt: 0 },
    device: { kind: 'kb', layout: i === 0 ? 1 : 2 },
    setup: { op: 'add', difficulty: 'easy' },
  }));
}
