/** Pure cursor/cycle rules for the Number Ranch Options menu (docs/NUMBER_RANCH.md, decision 19). Phaser-free. */
import { DIFFICULTIES, OPS, type RideDifficulty } from '../config';
import type { Op } from '../logic/types';

/** 0 = rider, 1 = operation, 2 = difficulty, 3 = the Back button. */
export type OptionsRow = 0 | 1 | 2 | 3;
export const OPTIONS_ROW_COUNT = 4;

export function moveOptionsRow(row: OptionsRow, dir: 1 | -1, rowCount: number = OPTIONS_ROW_COUNT): OptionsRow {
  return ((((row + dir) % rowCount) + rowCount) % rowCount) as OptionsRow;
}

export function cycleOp(current: Op, dir: 1 | -1): Op {
  return OPS[(OPS.indexOf(current) + dir + OPS.length) % OPS.length];
}

export function cycleDifficulty(current: RideDifficulty, dir: 1 | -1): RideDifficulty {
  return DIFFICULTIES[(DIFFICULTIES.indexOf(current) + dir + DIFFICULTIES.length) % DIFFICULTIES.length];
}

/** Wraps a rider index within the current profile count; 0 when there are none to pick. */
export function cycleRiderIndex(current: number, dir: 1 | -1, count: number): number {
  if (count <= 0) return 0;
  return ((current + dir) % count + count) % count;
}
