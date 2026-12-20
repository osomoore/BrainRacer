/** Per-profile operation/difficulty picks, persisted via shared/storage.ts under an app-local key. Pure. */
import { readShared, writeShared } from '../../../shared/storage';
import { NUMBERRANCH, type RideDifficulty } from '../config';
import type { Op } from './types';

export interface PlayerSetup { op: Op; difficulty: RideDifficulty }

const DEFAULT_SETUP: PlayerSetup = { op: 'add', difficulty: 'easy' };

type SaveFile = Partial<Record<string, Partial<PlayerSetup>>>;

function isOp(v: unknown): v is Op { return v === 'add' || v === 'subtract' || v === 'multiply'; }
function isDifficulty(v: unknown): v is RideDifficulty { return v === 'easy' || v === 'medium' || v === 'hard'; }

/** Reads a profile's last pick, or the default (add / easy) if never saved or invalid. */
export function loadPlayerSetup(profileId: string): PlayerSetup {
  const file = readShared<SaveFile>(NUMBERRANCH.saveKey, {});
  const entry = file[profileId];
  return {
    op: isOp(entry?.op) ? entry.op : DEFAULT_SETUP.op,
    difficulty: isDifficulty(entry?.difficulty) ? entry.difficulty : DEFAULT_SETUP.difficulty,
  };
}

export function savePlayerSetup(profileId: string, setup: PlayerSetup): void {
  const file = readShared<SaveFile>(NUMBERRANCH.saveKey, {});
  writeShared(NUMBERRANCH.saveKey, { ...file, [profileId]: setup });
}

type ScoreFile = Partial<Record<string, number>>;

export function loadRanchScore(profileId: string): number {
  const file = readShared<ScoreFile>(NUMBERRANCH.scoreKey, {});
  const score = file?.[profileId];
  return typeof score === 'number' && Number.isSafeInteger(score) && score >= 0 ? score : 0;
}

export function saveTownDeposit(profileId: string, points: number): void {
  const file = readShared<ScoreFile>(NUMBERRANCH.scoreKey, {});
  writeShared(NUMBERRANCH.scoreKey, { ...file, [profileId]: loadRanchScore(profileId) + points });
}
